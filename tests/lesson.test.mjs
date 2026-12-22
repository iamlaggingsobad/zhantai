/* Lesson (src/lesson.ts): a book lesson one part at a time, only for accounts the admin allowed. The real server code
   answers; the lesson here is made up, never the book's own. */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { serveApp, openApp, closeBrowser, fixture, seed, PHONE } from "./helpers/app.mjs";
import { startApi } from "./helpers/api.mjs";
import { checkLesson, lessonVols } from "../scripts/books/lessons.mjs";

const pic = { vol: "b1t", page: 3, box: [0.1, 0.1, 0.5, 0.3], alt: "A test picture" };
const LESSON = {
  v: 1, book: 1, n: 1, zh: "測試", en: "Test lesson",
  words: { 你: ["nǐ", "you", "N"], 來: ["lái", "to come", "V"], 是: ["shì", "to be", "Vst"], 不: ["bù", "not", "Adv"], 小姐: ["xiǎojiě", "Miss", "N"], 台灣: ["Táiwān", "Taiwan", "Name"], 臺灣: ["Táiwān", "Taiwan", "Name"] },
  parts: [
    { id: "t1", type: "text", zh: "對話一", en: "Dialogue 1", vol: "b1t", page: 3, pic, lines: [{ who: "甲", zh: "你 不 是 小姐 。", en: "You are not a Miss." }, { who: "乙", zh: "你 不 來 臺灣 。", en: "You don’t come to Taiwan." }] },
    { id: "v1", type: "vocab", zh: "生詞一", en: "Words 1", vol: "b1t", page: 3, words: ["你", "來"] },
    { id: "w", type: "sets", zh: "練習", en: "Practice", sets: [
      { en: "Type and pick", vol: "b1w", page: 2, items: [
        { id: "w.1", k: "type", q: "你 來 臺灣 。", a: ["你 來 不 來 臺灣"] },
        { id: "w.2", k: "pick", q: "你 來 。", o: ["來", "不 來"] }] },
      { en: "Order and characters", vol: "b1w", page: 2, items: [
        { id: "w.3", k: "order", a: ["你 來 臺灣"], end: "。" },
        { id: "w.4", k: "type", q: "你 來 。", a: ["你 來"], hz: 1 }] }] },
  ],
};

let app, api, cards;
before(async () => {
  app = await serveApp();
  api = await startApi(app.url);
  cards = await fixture("cards.json");
  const { page, context } = await openApp(app);
  const img = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 700;
    c.height = 990;
    const x = c.getContext("2d");
    x.fillStyle = "#08f";
    x.fillRect(0, 0, 700, 990);
    return c.toDataURL("image/png").split(",")[1];
  });
  const vols = { b1t: { pages: 4, sections: [{ n: 1, from: 1, to: 4 }] }, b1w: { pages: 2, sections: [{ n: 1, from: 1, to: 2 }] }, b1m: { pages: 1, sections: [{ n: 1, from: 1, to: 1 }] } };
  for (const [vol, v] of Object.entries(vols)) {
    for (let n = 1; n <= v.pages; n++) {
      api.execBooks("INSERT INTO page_parts VALUES (?, 0, ?)", `${vol}/${String(n).padStart(3, "0")}`, vol === "b1m" ? Buffer.from(JSON.stringify(LESSON)).toString("base64") : img);
    }
    api.execBooks("INSERT INTO volumes VALUES (?, 'aaa', ?)", vol, JSON.stringify(v));
  }
  await context.close();
});
after(async () => {
  await closeBrowser();
  await api.close();
  await app.close();
});

async function open(sub, allow = true, device = PHONE) {
  const o = await openApp(app, { cloud: { api: api.url, googleClientId: api.clientId }, device });
  await seed(o.page, { cards });
  await o.page.evaluate((c) => onGoogle({ credential: c }), await api.googleToken(sub));
  if (allow) {
    api.exec("UPDATE users SET books_at = 1 WHERE email = ?", sub + "@example.com");
  }
  await o.page.evaluate(() => { bpTried = ""; return bpSync(); });
  await o.page.evaluate(() => openDeck("d1"));
  if (allow) {
    await o.page.click("#lsgo");
    await o.page.waitForSelector("#lsm h2");
  }
  return o;
}
const part = (page) => page.innerText("#lsn [aria-current]");
const item = (page, id) => page.locator(`[data-id="${id}"]`);

test("not allowed: no Lesson button, and it can't be opened", async () => {
  const { page, context, errors } = await open("nobody", false);
  assert.equal(await page.isVisible("#lsgo"), false);
  await page.evaluate(() => openLesson("B1L01", "d1"));
  assert.equal(await page.isVisible("#ls"), false);
  assert.deepEqual(errors, []);
  await context.close();
});

test("dialogue: pinyin above words with 不's tone, toggles, a tapped word, the picture, the book page and back", async () => {
  const { page, context, errors } = await open("reader");
  assert.equal(await part(page), "對話一");
  assert.deepEqual((await page.locator(".ls-ln").first().locator(".ls-py").allInnerTexts()).map((x) => x.trim()), ["nǐ", "bú", "shì", "xiǎojiě"]);
  assert.equal((await page.locator(".ls-ln").nth(1).locator(".ls-py").allInnerTexts())[1].trim(), "bù");
  await page.waitForFunction(() => document.querySelector(".ls-pic").getContext("2d").getImageData(5, 5, 1, 1).data[2] === 255);
  assert.equal(await page.locator(".ls-en").count(), 0);
  await page.click('[data-k="lsEn"]');
  assert.equal(await page.locator(".ls-en").count(), 2);
  await page.click('[data-k="lsPy"]');
  assert.equal(await page.locator(".ls-ln .ls-py").count(), 0);
  await page.locator(".ls-c", { hasText: "小姐" }).click();
  assert.match(await page.innerText("#lss"), /xiǎojiě[\s\S]*Miss/);
  await page.evaluate(() => appBack());
  assert.equal(await page.isVisible("#lss"), false, "back closes the word first");
  assert.equal(await page.isVisible("#ls"), true);
  await page.click(".ls-bk");
  assert.equal(await page.innerText("#bpn"), "3 / 4", "opens at the page itself");
  await page.click("#bpb");
  assert.equal(await part(page), "對話一");
  await page.click("#lsb");
  assert.equal(await page.isVisible("#dk"), true);
  assert.deepEqual(errors, []);
  await context.close();
});

test("words: the quiz keeps to them and comes back to the lesson", async () => {
  const { page, context, errors } = await open("quizzer");
  await page.click("#lsnx");
  assert.equal(await part(page), "生詞一");
  await page.click(".ls-q");
  await page.waitForSelector("#quiz", { state: "visible" });
  assert.deepEqual(await page.evaluate(() => [cur, ...queue].map((x) => x.c.h).filter((h, i, a) => a.indexOf(h) === i).sort()), ["來", "你"].sort());
  await page.evaluate(() => $("quit").click());
  await page.waitForSelector("#lsm h2");
  assert.equal(await part(page), "生詞一");
  await page.click("#lsb");
  await page.evaluate(() => start());
  assert.ok(await page.evaluate(() => queue.length + 1) > 2, "the next session is the whole lesson again");
  assert.deepEqual(errors, []);
  await context.close();
});

test("practice: typed, picked and ordered answers are checked, kept, and finish the part", async () => {
  const { page, context, errors } = await open("writer");
  await page.click("#lsnx");
  await page.click("#lsnx");
  const a = item(page, "w.1");
  const type = async (i, t) => {
    await i.locator("input").fill(t);
    await i.locator("input").press("Enter");
    return i.locator(".ls-fb").innerText();
  };
  assert.match(await type(a, "你來臺灣嗎"), /Not yet/);
  await a.getByText("Show answer").click();
  assert.match(await a.locator(".ls-best").innerText(), /來/);
  assert.match(await type(a, "ni lai bu lai taiwan"), /Right, tones aside/);
  assert.match(await type(a, "nǐ lái bù lái Táiwān?"), /Right: /);
  assert.match(await type(a, "你來不來台灣？"), /Right: /, "台 as 臺, with punctuation");
  const b = item(page, "w.2");
  await b.locator(".ls-op").filter({ hasText: "不" }).click();
  assert.match(await b.locator(".ls-fb").innerText(), /Not this one/);
  await b.locator(".ls-op").filter({ hasNotText: "不" }).click();
  assert.match(await b.locator(".ls-fb").innerText(), /Right/);
  assert.match(await page.locator(".ls-ct").first().innerText(), /Done/);
  await page.locator("#ls summary").nth(1).click();
  const c = item(page, "w.3");
  for (const w of ["臺灣", "你", "來"]) await c.locator(".ls-o .ls-op", { hasText: w }).click();
  assert.match(await c.locator(".ls-fb").innerText(), /Not yet/);
  await c.locator(".ls-slot .ls-op", { hasText: "臺灣" }).click();
  await c.locator(".ls-o .ls-op", { hasText: "臺灣" }).click();
  assert.match(await c.locator(".ls-fb").innerText(), /Right: 你來臺灣。/);
  const d = item(page, "w.4");
  assert.match(await type(d, "ni lai"), /needs characters/);
  await type(d, "你來");
  assert.equal(await page.locator("#lsn .ls-dn").count(), 3);
  await page.click("#lsnx");
  assert.match(await page.innerText("#toast"), /Lesson 1 finished/);
  await context.setOffline(true);
  await page.click("#lsgo");
  await page.waitForSelector("#lsm h2");
  assert.equal(await part(page), "練習", "opens offline, where you were");
  assert.equal(await page.locator("#lsn .ls-dn").count(), 3);
  assert.deepEqual(errors.filter((e) => !/ERR_INTERNET_DISCONNECTED|offline/i.test(e)), []);
  await context.close();
});

test("answers: 一 and 不 as said or as in the dictionary, 妳 as 你; True and False keep their places", async () => {
  const { page, context, errors } = await open("tones");
  const r = await page.evaluate(() => {
    Object.assign(ls.l.words, { 一: ["yī", "one", "N"], 個: ["ge", "(measure)", "M"], 杯: ["bēi", "cup", "M"], 塊: ["kuài", "dollar", "M"], 樓: ["lóu", "floor", "M"] });
    const it = (...a) => ({ id: "x", k: "type", a });
    const row = (o) => [...lsItem({ id: "y", k: "pick", q: "", o }, () => {}).querySelectorAll(".ls-op")].map((b) => b.textContent);
    return {
      yi: ["個", "杯", "塊", "樓", undefined].map((n) => lsPin("一", n)),
      grade: [["yí kuài", "一 塊"], ["yī kuài", "一 塊"], ["bú shì", "不 是"], ["bù shì", "不 是"], ["妳來", "你 來"], ["yǐ kuài", "一 塊"]].map(([v, a]) => lsGrade(it(a), v)),
      en: lsZh("Where is the pin?").textContent,
      tf: [row(["False", "True"]), row(["True", "False"])],
    };
  });
  assert.deepEqual(r.yi, ["yí", "yì", "yí", "yī", "yī"]);
  assert.deepEqual(r.grade.slice(0, 5), ["ok", "ok", "ok", "ok", "ok"]);
  assert.notEqual(r.grade[5], "ok", "a wrong tone is still wrong");
  assert.equal(r.en, "Where is the pin?");
  assert.deepEqual(r.tf, [["True", "False"], ["True", "False"]]);
  assert.deepEqual(errors, []);
  await context.close();
});

test("the checker finds a word without pinyin and an id used twice; lessons become a volume", async () => {
  assert.deepEqual(checkLesson(LESSON), []);
  const l = structuredClone(LESSON);
  l.parts[0].lines[0].zh = "你 好 。";
  l.parts[2].sets[0].items[1].id = "w.1";
  assert.equal(checkLesson(l).length, 2);
  const o = structuredClone(LESSON);
  o.parts[2].sets[0].read = ["你 來 。", "他 來 。"];
  o.parts[2].sets[1].items[0].a.push("你 不 來");
  assert.equal(checkLesson(o).length, 2, "a word in a reading, and answers from different tiles");
  const dir = await mkdtemp(join(tmpdir(), "zt-les-"));
  assert.deepEqual(lessonVols(dir), {});
  await mkdir(join(dir, "b1"));
  await writeFile(join(dir, "b1", "01.json"), JSON.stringify(LESSON));
  assert.deepEqual(lessonVols(dir).b1m.info, { pages: 1, sections: [{ n: 1, from: 1, to: 1 }] });
  await rm(dir, { recursive: true });
});
