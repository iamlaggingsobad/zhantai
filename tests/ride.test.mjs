/* Home's ride through a lesson (src/ride.ts): the warm-up, the next lesson part, its new words, and what is done after.
   The lesson here is made up, never the book's own; the server's side of lessons is in lesson.test.mjs. */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { serveApp, openApp, closeBrowser, fixture, seed } from "./helpers/app.mjs";

const LESSON = {
  v: 1, book: 1, n: 1, zh: "測試", en: "Test lesson",
  words: {
    你: ["nǐ", "you", "N"], 來: ["lái", "to come", "V"], 是: ["shì", "to be", "Vst"], 陳月美: ["Chén Yuèměi", "a woman", "Name"], 李明華: ["Lǐ Mínghuá", "a man", "Name"],
    王開文: ["Wáng Kāiwén", "a man", "Name"], 小姐: ["xiǎojiě", "Miss", "N"],
  },
  parts: [
    { id: "b1.l01.t1", type: "text", zh: "對話一", en: "Dialogue 1", lines: [{ who: "甲", zh: "你 來 。", en: "Come." }] },
    { id: "b1.l01.v1", type: "vocab", zh: "生詞一", en: "Words 1", words: ["你", "來"] },
    { id: "b1.l01.t2", type: "text", zh: "對話二", en: "Dialogue 2", lines: [{ who: "甲", zh: "是 你 。", en: "It’s you." }] },
    { id: "b1.l01.v2", type: "vocab", zh: "生詞二", en: "Words 2", words: ["是", "陳月美", "李明華", "王開文", "小姐"] },
    { id: "b1.l01.w", type: "sets", zh: "練習", en: "Practice", sets: [{ en: "Pick", items: [{ id: "w.1", k: "pick", q: "你 來 。", o: ["來", "不 來"] }] }] },
  ],
};
const DUE = { b: 2, d: 1, s: 2, r: 2, w: 0, t: 1 };
const OK = { ...DUE, d: 9e12 };

let app, cards;
before(async () => {
  app = await serveApp();
  cards = await fixture("cards.json");
});
after(async () => {
  await closeBrowser();
  await app.close();
});

/** Home with lesson 1 open to this account. h: the hanzi records, by card */
async function open(h = {}, local = {}) {
  const o = await openApp(app);
  await seed(o.page, { cards, prog: { m: { h } }, local: { si: "0", aa: "0", "mode@d1": "h", lsMl: JSON.stringify({ ok: 5, d: new Date().toLocaleDateString("sv"), n: 1 }), ...local } });
  await o.page.evaluate((l) => {
    window.bpVols = () => ({ b1m: { rev: "a", pages: 1, sections: [{ n: 1, from: 1, to: 1 }] } });
    window.lsPage = async () => new Blob([JSON.stringify(l)]);
    return home();
  }, LESSON);
  return o;
}
const stops = (page) => page.$$eval("#tdl button b", (bs) => bs.map((b) => b.innerText.trim()));
const screen = (page) => page.evaluate(() => cur_());
/** every word in the session answered, and its end */
const finish = (page) => page.evaluate(async (ok) => {
  const n = queue.length + (cur ? 1 : 0);
  prog.m = prog.m || {};
  prog.m.h = { ...prog.m.h };
  for (const x of [cur, ...queue]) {
    prog.m.h[x.i] = ok;
  }
  await dbPut("prog", prog);
  await finishSession({ right: n, total: n });
}, OK);

test("Depart rides the warm-up, the lesson part and its words; then today is done, and Ride on goes on", async () => {
  const { page, errors } = await open({ 3: DUE });
  assert.deepEqual(await stops(page), ["暖身 Warm-up", "對話一 Dialogue 1", "生詞一 New words 1"]);
  assert.match(await page.innerText("#tkln"), /歡迎你來臺灣！\s+Lesson 1 · Test lesson/);
  await page.click("#allbtn");
  await page.waitForFunction(() => cur_() === "quiz");
  await finish(page);
  assert.equal(await page.innerText("#dgo"), "Next: Dialogue 1");
  await page.click("#dgo");
  await page.waitForSelector("#lsm .ls-say");
  assert.equal(await page.getAttribute("#lsn [aria-current]", "aria-label"), "2. 對話一 Dialogue 1");
  assert.equal(await page.innerText("#lsnx"), "Next: New words 1");
  await page.click("#lsnx");
  await page.waitForFunction(() => cur_() === "quiz" && cur);
  assert.deepEqual(await page.evaluate(() => [cur, ...queue].filter((x, i, a) => a.indexOf(x) === i).map((x) => x.c.h)), ["來"], "only that part's new words");
  await finish(page);
  assert.equal(await page.innerText("#dgo"), "Next station");
  await page.click("#again");
  await page.waitForSelector("#tdx");
  assert.match(await page.innerText("#today"), /All done for today/);
  assert.equal(await page.isVisible("#allbtn"), false);
  assert.equal(await page.innerText("#tdx"), "Ride on: Dialogue 2");
  await page.click("#tdx");
  await page.waitForSelector("#lsm .ls-say");
  assert.equal(await page.getAttribute("#lsn [aria-current]", "aria-label"), "4. 對話二 Dialogue 2");
  assert.deepEqual(errors, []);
});

test("leaving midway: back Home, with the ride at the part not done yet", async () => {
  const { page, errors } = await open();
  assert.deepEqual(await stops(page), ["對話一 Dialogue 1", "生詞一 New words 1"], "nothing due: no warm-up");
  await page.click("#allbtn");
  await page.waitForSelector("#lsm h2");
  await page.click("#lsb");
  await page.waitForFunction(() => cur_() === "home");
  await page.waitForFunction(() => !ride?.on);
  assert.deepEqual(await stops(page), ["對話一 Dialogue 1", "生詞一 New words 1"]);
  /* another part, picked by hand in the lesson, isn't the ride's: its button is the lesson's own */
  await page.click("#allbtn");
  await page.waitForSelector("#lsm h2");
  await page.click("#lsn button:nth-child(4)");
  assert.equal(await page.innerText("#lsnx"), "Next");
  assert.deepEqual(errors, []);
});

test("words already known count: the ride skips their stop; the last part done stamps the station", async () => {
  const all = Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((i) => [i, { ...OK, s: 1, b: 1 }]));
  const { page, errors } = await open(all, { lsOk: JSON.stringify({ "b1.l01.t1": 1, "b1.l01.t2": 1 }), stampsInit: "1", stamps: "{}" });
  assert.deepEqual(await stops(page), ["練習 Practice"]);
  await page.click("#allbtn");
  await page.waitForSelector("#lsm h2");
  await page.locator("#lsm .ls-op").filter({ hasNotText: "不" }).click();
  // nothing of the lesson is left: its stamp first
  await page.click("#lsnx");
  assert.match(await page.innerText("#lsm"), /Lesson 1 is done/);
  assert.equal(await page.innerText("#lsnx"), "Arrive");
  await page.click("#lsnx");
  await page.waitForFunction(() => cur_() === "home" && !ride?.on);
  assert.ok(await page.evaluate(() => stampsGot()["L:ACICC_Book1:B1L01"]), "stamped");
  assert.equal(await screen(page), "home");
  assert.deepEqual(errors, []);
});

test("today's limit on new words reached: the next part to read, without typing", async () => {
  const { page, errors } = await open({}, { nwcap: "5", nwd: JSON.stringify({ d: new Date().toLocaleDateString("sv"), n: 5 }), lsOk: JSON.stringify({ "b1.l01.t1": 1 }) });
  assert.deepEqual(await stops(page), ["對話二 Dialogue 2"]);
  assert.deepEqual(errors, []);
});

test("a lesson that can't be loaded: the ride keeps to words", async () => {
  const { page, errors } = await open();
  await page.evaluate(() => {
    window.lsPage = async () => {
      throw new Error("offline");
    };
    return home();
  });
  assert.deepEqual(await stops(page), ["生詞 New words"]);
  assert.deepEqual(errors, []);
});

test("a ride without the lesson says why, with Sign in where that helps", async () => {
  const { page, errors } = await open();
  assert.equal(await page.isVisible("#rdwhy"), false, "the lesson is there");
  const why = () => page.evaluate(async () => {
    await home();
    return $("rdwhy").classList.contains("hid") ? "" : $("rdwhy").innerText;
  });
  await page.evaluate(() => {
    window.bpVols = () => ({});
    CL.api = "http://accounts.invalid";
  });
  assert.match(await why(), /Until you sign in, this ride is words only\. Sign in Request full access$/);
  await page.click("#rdwhy button");
  await page.waitForSelector("#sp-sync", { state: "visible" });
  await page.keyboard.press("Escape");
  await page.evaluate(() => {
    localStorage.setItem("clTok", "token");
    localStorage.removeItem("books");
  });
  assert.equal(await why(), "", "not known until the server has listed the books");
  await page.evaluate(() => localStorage.setItem("books", "{}"));
  assert.match(await why(), /this one isn’t/);
  assert.equal(await page.innerText("#rdwhy button"), "Request full access", "signed in: asking is all that helps");
  assert.deepEqual(errors, []);
});

test("a weak signal: words only after the wait, and the lesson once it is here", async () => {
  const { page, errors } = await open();
  await page.evaluate((l) => {
    const text = new Promise((r) => {
      window.arrive = () => r(new Blob([JSON.stringify(l)]));
    });
    window.lsPage = () => text;
    $("tdl").textContent = "";
    void home();
  }, LESSON);
  await page.waitForFunction(() => $("tdl").querySelector("button"), null, { timeout: 9000 });
  assert.deepEqual(await stops(page), ["生詞 New words"], "Home doesn't wait longer than RIDE_WAIT");
  await page.evaluate(() => {
    window.arrive();
  });
  await page.waitForFunction(() => /Dialogue 1/.test($("tdl").textContent));
  assert.deepEqual(errors, []);
});

test("Learn new words off: the ride has no stop for new words, nor an offer of extra ones", async () => {
  const { page, errors } = await open({ 3: DUE }, { ln: "0" });
  assert.deepEqual(await stops(page), ["暖身 Warm-up", "對話一 Dialogue 1"]);
  await page.evaluate(() => {
    window.lsPage = async () => {
      throw new Error("offline");
    };
    return dbPut("prog", { id: "d1", m: { h: { 3: { b: 2, d: 9e12, s: 2, r: 2, w: 0, t: 1 } } } }).then(() => home());
  });
  assert.match(await page.innerText("#today"), /All done for today/);
  assert.equal(await page.evaluate(() => !!$("tdx")), false, "no extra new words");
  assert.deepEqual(errors, []);
});

test("Reviews first: no new words while more reviews wait than the warm-up takes", async () => {
  const due = { 7: DUE, 8: DUE, 9: DUE };
  const { page, errors } = await open(due, { "n@d1": "2" });
  assert.deepEqual(await stops(page), ["暖身 Warm-up", "對話一 Dialogue 1"]);
  await page.evaluate(() => {
    localStorage.setItem("rf", "0");
    return home();
  });
  assert.deepEqual(await stops(page), ["暖身 Warm-up", "對話一 Dialogue 1", "生詞一 New words 1"], "switched off: both");
  assert.deepEqual(errors, []);
});

test("Depart tapped while Home is drawn again still leaves, and a second tap changes nothing", async () => {
  const { page, errors } = await open({ 3: DUE });
  const r = await page.evaluate(async () => {
    void home();
    await Promise.all([depart(), depart()]);
    return [cur_(), ride?.on, ride?.at, chain.length];
  });
  assert.deepEqual(r, ["quiz", true, 0, 0]);
  assert.deepEqual(errors, []);
});

test("a warm-up after listening practice still has every review, also words without a recording", async () => {
  const { page, context, errors } = await open({ 0: DUE, 1: DUE, 2: DUE });
  await page.evaluate(async () => {
    const d = await dbGet("decks", "d1");
    d.cards.forEach((c, i) => { c.a = i === 1 ? "x.mp3" : ""; });
    await dbPut("decks", d);
    await openDeck("d1");
    $("plis").click();
  });
  assert.deepEqual(await page.evaluate(() => [cur_(), sess.ao, cur.i]), ["quiz", true, 1], "listening: the word with a recording");
  await page.evaluate(() => home());
  await page.waitForSelector("#tdl button");
  assert.match((await stops(page))[0], /Warm-up/);
  await page.evaluate(() => depart());
  await page.waitForFunction(() => cur_() === "quiz" && !sess.ao);
  assert.equal(await page.evaluate(() => queue.length + 1), 3);
  assert.deepEqual(errors, []);
  await context.close();
});
