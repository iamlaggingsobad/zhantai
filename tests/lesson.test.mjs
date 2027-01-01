/* Lesson (src/lesson.ts, src/lesson-steps.ts): a book lesson one thing at a time, only for accounts the admin allowed. The real server code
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
        { id: "w.4", k: "type", q: "你 來 。", a: ["你 來"], hz: 1 }] },
      { en: "About you", opt: 1, vid: "3TZC4Uid45E", items: [{ id: "w.5", k: "free", q: "你 來 不 來 臺灣 ？" }] }] },
  ],
};

/* lesson 2 has recordings: track 1 is its dialogue and questions, track 2 is missing on the server */
const LESSON2 = {
  ...LESSON, n: 2,
  parts: [
    { id: "b1.l02.t1", type: "text", zh: "對話一", en: "Dialogue 1", nopic: 1, lines: [{ who: "甲", zh: "你 來 。", en: "Come.", au: [1, 0.5, 1.2] }, { who: "乙", zh: "不 來 。", en: "No.", au: [1, 1.5, 2.2] }, { who: "甲", zh: "你 。", en: "You.", au: [2, 1, 2] }] },
    { id: "b1.l02.h", type: "sets", zh: "聽力", en: "Listening", sets: [
      { en: "Pictures", au: [1, 3, 6], say: ["你 來 。"], items: [{ id: "h1.1", k: "pick", o: ["blue", "white"], op: [pic, { ...pic, page: 4 }] }] },
      { en: "Each one", items: [{ id: "h2.1", k: "pick", q: "你 來 。", au: [1, 0.5, 1.2], say: ["你 不 來 。"], o: ["False", "True"] }] }] },
  ],
};
/** 8 s of a quiet tone, as a WAV: browsers tell what it is from the file itself */
function tone() {
  const rate = 8000;
  const n = rate * 8;
  const b = Buffer.alloc(44 + n, 128);
  b.write("RIFF", 0);
  b.writeUInt32LE(36 + n, 4);
  b.write("WAVEfmt ", 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24);
  b.writeUInt32LE(rate, 28);
  b.writeUInt16LE(1, 32);
  b.writeUInt16LE(8, 34);
  b.write("data", 36);
  b.writeUInt32LE(n, 40);
  for (let i = 0; i < n; i++) {
    b[44 + i] = 128 + Math.round(8 * Math.sin(i / 4));
  }
  return b.toString("base64");
}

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
  const vols = { b1t: { pages: 4, sections: [{ n: 1, from: 1, to: 4 }] }, b1w: { pages: 2, sections: [{ n: 1, from: 1, to: 2 }] }, b1m: { pages: 2, sections: [{ n: 1, from: 1, to: 1 }, { n: 2, from: 2, to: 2 }] } };
  for (const [vol, v] of Object.entries(vols)) {
    for (let n = 1; n <= v.pages; n++) {
      api.execBooks("INSERT INTO page_parts VALUES (?, 0, ?)", `${vol}/${String(n).padStart(3, "0")}`, vol === "b1m" ? Buffer.from(JSON.stringify(n === 2 ? LESSON2 : LESSON)).toString("base64") : img);
    }
    api.execBooks("INSERT INTO volumes VALUES (?, 'aaa', ?)", vol, JSON.stringify(v));
  }
  // in 40 parts, so the app has to ask for its two pieces
  const t = tone();
  const step = Math.ceil(t.length / 160) * 4;
  for (let i = 0; i * step < t.length; i++) {
    api.execAudio("INSERT INTO page_parts VALUES ('b1a/001', ?, ?)", i, t.slice(i * step, (i + 1) * step));
  }
  api.execAudio("INSERT INTO volumes VALUES ('b1a', 'aaa', ?)", JSON.stringify({ pages: 2, sections: [{ n: 2, from: 1, to: 2 }], mime: "audio/wav" }));
  await context.close();
});
after(async () => {
  await closeBrowser();
  await api.close();
  await app.close();
});

async function open(sub, allow = true, device = PHONE, opts = {}) {
  const o = await openApp(app, { cloud: { api: api.url, googleClientId: api.clientId }, device, ...opts });
  // some right answers already: no milestone comes between the steps of a test that isn't about them
  await seed(o.page, { cards, local: { lsMl: JSON.stringify({ ok: 5, d: new Date().toLocaleDateString("sv"), n: 1 }) } });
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
const part = (page) => page.evaluate(() => ls.l.parts[ls.at]?.zh ?? "");
/** opens a part by its place in the lesson's file, at step s */
const go = (page, i, s = 0) => page.evaluate(([at, n]) => {
  lsGo(at);
  lsw.s = n;
  lsDraw();
}, [i, s]);
/** the answer on screen, put together from its tiles, then checked */
const tiles = async (page, ws) => {
  for (const w of ws) {
    await page.locator(`#lsm .ls-tiles .ls-tile[data-w="${w}"]`).first().click();
  }
  await page.click("#lsnx");
};
const note = (page) => page.innerText("#lsbn");

test("not allowed: no Lesson button, and it can't be opened", async () => {
  const { page, context, errors } = await open("nobody", false);
  assert.equal(await page.isVisible("#lsgo"), false);
  await page.evaluate(() => openLesson("B1L01", "d1"));
  assert.equal(await page.isVisible("#ls"), false);
  assert.deepEqual(errors, []);
  await context.close();
});

test("a new lesson opens at its line of stops, words first; one tap starts, and it can be left between two parts", async () => {
  const { page, context, errors } = await open("walker");
  const stops = () => page.$$eval("#lsm .ls-line li", (e) => e.map((x) => [x.querySelector("b").textContent, x.querySelector("em").textContent, x.className]));
  assert.deepEqual(await stops(), [["生詞一", "2 words", "to next"], ["對話一", "2 lines", "to"], ["練習", "4 questions", "to"]]);
  assert.equal(await page.innerText("#lsnx"), "Start: Words 1");
  assert.equal(await page.innerText("#lsq"), "Skip it with a test", "nothing to stop yet");
  await page.click("#lsnx");
  // two words, then a check of each; a wrong pick comes back at the end
  assert.equal(await page.innerText("#lsnx"), "Next word");
  await page.click("#lsnx");
  assert.equal(await page.innerText("#lsnx"), "Try the two words");
  await page.click("#lsnx");
  const pick = (right) => page.evaluate((ok) => {
    const w = lsw.steps[lsw.s].w;
    const said = [w, ls.l.words[w][1]];
    const text = (b) => [b.querySelector(".ls-c")?.getAttribute("aria-label"), [...b.querySelectorAll(".ls-k")].map((k) => k.lastChild.textContent).join(""), b.firstChild.textContent];
    [...document.querySelectorAll("#lsm .ls-op")].find((b) => text(b).some((t) => said.includes(t)) === ok).click();
  }, right);
  await pick(false);
  assert.match(await note(page), /Not yet/);
  assert.equal(await page.innerText("#lsnx"), "Got it");
  await page.click("#lsnx");
  await pick(true);
  assert.match(await note(page), /Right/);
  await page.click("#lsnx");
  assert.equal(await page.evaluate(() => lsw.steps[lsw.s].again), 1, "the missed one again");
  await pick(true);
  await page.click("#lsnx");
  assert.deepEqual((await stops())[0], ["生詞一", "完成", "done dn"]);
  const mark = page.locator("#lsm .ls-line .ik-dn");
  assert.equal(await mark.getAttribute("aria-label"), "Done");
  assert.equal(await mark.locator(".ik-bk").count(), 1, "stamped as it is finished");
  await page.evaluate(() => lsHub(ls.at));
  assert.equal(await mark.locator(".ik-bk").count(), 0, "once: after that it is only there");
  await page.evaluate(() => { lsGo(1); lsPast(); });
  assert.equal(await mark.locator(".ik-bk").count(), 0, "and not again when it is gone through again");
  assert.equal(await page.innerText("#lsnx"), "Go on: Dialogue 1");
  await page.click("#lsq");
  assert.equal(await page.isVisible("#dk"), true, "stopped for now");
  await page.click("#lsgo");
  await page.waitForSelector("#lsm .ls-say");
  assert.equal(await part(page), "對話一", "and goes on there");
  assert.deepEqual(errors, []);
  await context.close();
});

test("dialogue: pinyin above words with 不's tone, toggles, a tapped word, the picture, the book page and back", async () => {
  const { page, context, errors } = await open("reader");
  await go(page, 0);
  assert.equal(await part(page), "對話一");
  assert.deepEqual((await page.locator(".ls-say").first().locator(".ls-py").allInnerTexts()).map((x) => x.trim()), ["nǐ", "bú", "shì", "xiǎo", "jiě"]);
  assert.equal((await page.locator(".ls-say").nth(1).locator(".ls-py").allInnerTexts())[1].trim(), "bù");
  await page.waitForFunction(() => document.querySelector(".ls-pic").getContext("2d").getImageData(5, 5, 1, 1).data[2] === 255);
  assert.equal(await page.locator(".ls-en").count(), 0);
  await page.click('#lsm [data-k="lsEn"]');
  assert.equal(await page.locator(".ls-en").count(), 2);
  await page.click("#lsmo");
  await page.locator('#carmn [data-k="lsPy"]').evaluate((e) => e.click());
  assert.equal(await page.locator(".ls-say .ls-py").count(), 0);
  await page.keyboard.press("Escape");
  await page.locator('.ls-c[aria-label="小姐"]').first().click();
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

/** the board over a lesson, looked at in the page: its words, the copies going out, and how each one slides (px) */
const signs = () => {
  window.sign = () => {
    const slide = (e) => e.getAnimations().map((a) => {
      const x = a.effect.getKeyframes().map((k) => +/-?[\d.]+/.exec(k.transform)[0]);
      return { ms: a.effect.getComputedTiming().duration, from: x[0], to: x.at(-1), dots: x.every((v) => v % 4 === 0), on: x.every((v, i) => !i || Math.abs(v - x.at(-1)) <= Math.abs(x[i - 1] - x.at(-1))) };
    })[0];
    const say = (e) => e.textContent.replace(/\s+/g, " ").trim();
    return { words: say($("carled")), slide: slide($("carldw")), loop: $("carled").classList.contains("led-run"), old: [...document.querySelectorAll("#car .led-old")].map((e) => ({ words: say(e.querySelector("p:not(.two)")), hidden: e.getAttribute("aria-hidden"), ids: e.querySelectorAll("[id]").length, slide: slide(e) })) };
  };
  window.boxes = () => ["lshd", "lsm"].map((i) => $(i)).concat(document.querySelector(".car-b")).map((e) => JSON.stringify(e.getBoundingClientRect()));
};
const signRests = (page) => page.waitForFunction(() => !document.querySelector("#car .led-old"));

test("the train moves at every step of a lesson, further when a part is finished, and is at the platform only at the end", async () => {
  const { page, context, errors } = await open("way");
  await page.click("#lsnx");
  const now = () => page.evaluate(() => ({ to: car.to, left: car.ride.left, k: parseFloat($("lsn").querySelector(".one")?.style.getPropertyValue("--k")) || 0 }));
  const first = await page.evaluate(() => lsOrder(ls.l.parts)[0]);
  await go(page, first);
  const n = await page.evaluate(() => lsw.steps.length);
  let was = await now();
  assert.equal(was.to, 0);
  for (let i = 1; i < n; i++) {
    await go(page, first, i);
    const is = await now();
    assert.ok(is.to - was.to > .9, `step ${i}: ${was.to} to ${is.to}`);
    assert.ok(is.k > was.k, "and so does the bar");
    was = is;
  }
  await page.waitForFunction(() => !car.raf && car.at === car.to);
  // a missed question comes back at the end: the train never rolls back for it
  const miss = await page.evaluate(() => {
    const at = car.to;
    lsw.steps.push({ ...lsw.steps.at(-1), again: 1 });
    lsNav();
    return car.to - at;
  });
  assert.equal(miss, 0);
  await page.evaluate(() => {
    lsw.s = lsw.steps.length - 1;
    lsw.told = true;
    lsNav();
  });
  const end = await now();
  await page.evaluate(() => lsPast());
  const next = await now();
  assert.equal(next.to - end.to, 2, "a part finished: two steps more");
  assert.ok(next.left > 2, "not there yet");
  await page.evaluate(() => {
    lsw.v = "end";
    lsNav();
  });
  assert.equal((await now()).left, 0, "the platform");
  assert.deepEqual(errors, []);
  await context.close();
});

test("the sign over a lesson: the next part slides the new part's words in from the right, back from the left; the part itself is there at once", async () => {
  const { page, context, errors } = await open("signs");
  await page.evaluate(signs);
  await page.click("#lsnx");
  await signRests(page);
  const rest = await page.evaluate(() => sign());
  assert.match(rest.words, /生詞一 Words 1$/);
  assert.deepEqual([rest.slide, rest.old, rest.loop], [undefined, [], true], "no slide when a lesson opens");
  const on = await page.evaluate(() => {
    const was = boxes();
    $("lsn").children[1].click();
    return { ...sign(), part: document.querySelector("#lsm h2").textContent, next: $("lsnx").textContent, still: JSON.stringify(boxes()) === JSON.stringify(was) };
  });
  assert.match(on.words, /對話一 Dialogue 1$/);
  assert.match(on.part, /對話一/);
  assert.equal(on.next, "Next", "the new part can be used straight away");
  assert.equal(on.still, true, "the header, its board and the lesson under it stay where they are");
  assert.equal(on.loop, false, "its own scrolling waits");
  assert.equal(on.old.length, 1);
  const { slide, ...old } = on.old[0];
  assert.deepEqual(old, { words: rest.words, hidden: "true", ids: 0 });
  assert.deepEqual([on.slide.ms, on.slide.to, slide.from], [400, 0, 0]);
  assert.ok(on.slide.from > 0 && slide.to === -on.slide.from, "one behind the other: " + JSON.stringify([on.slide, slide]));
  assert.ok(on.slide.dots && slide.dots, "whole dots");
  assert.ok(on.slide.on && slide.on, "one way only");
  assert.ok(await page.evaluate(() => Number(/-?[\d.]+/.exec($("carldw").getAnimations()[0].effect.getKeyframes()[0].transform)[0]) - $("carldw").offsetWidth) >= 24, "a small gap");
  await signRests(page);
  const done = await page.evaluate(() => sign());
  assert.deepEqual([done.slide, done.loop], [undefined, true]);
  assert.ok(await page.evaluate(() => $("carled").getAnimations()[0].currentTime) < 5000, "then it scrolls from the start, after its rest");
  await page.click("#lsn button:nth-child(1)");
  const back = await page.evaluate(() => sign());
  assert.match(back.words, /生詞一 Words 1$/);
  assert.ok(back.slide.from < 0 && back.slide.to === 0 && back.old[0].slide.to === -back.slide.from, "back: from the left");
  await page.click("#lsb");
  await page.click("#lsgo");
  await page.waitForSelector("#lsm h2");
  assert.deepEqual(await page.evaluate(() => [!!sign().slide, sign().old, sign().loop]), [false, [], true], "closed half way and opened again: at once");
  assert.deepEqual(errors, []);
  await context.close();
});

test("the sign over a lesson: quick presses go straight to the newest part, a press back half way turns the words round, and less motion changes them at once", async () => {
  const { page, context, errors } = await open("signs2");
  await page.evaluate(signs);
  const two = await page.evaluate(() => {
    $("lsn").children[1].click();
    $("lsn").children[2].click();
    return sign();
  });
  assert.match(two.words, /練習 Practice$/);
  assert.equal(two.old.length, 1, "the part between was never seen, and nothing waits");
  await signRests(page);
  assert.match((await page.evaluate(() => sign())).words, /練習 Practice$/);
  /* half way: 練習 out on the right, 對話一 in; then on again, and the words turn round from where they are */
  const half = await page.evaluate(() => {
    const at = (i) => $("lsn").children[i].click();
    const words = $("carldw");
    at(1);
    const go = Math.abs(sign().slide.from);
    document.querySelectorAll("#carldw,#car .led-old").forEach((e) => e.getAnimations().forEach((x) => {
      x.pause();
      x.currentTime = 200;
    }));
    const x = new DOMMatrix(getComputedStyle(words).transform).m41;
    at(2);
    const round = sign();
    at(0);
    return { go, at: x, round, last: sign() };
  });
  assert.ok(Math.abs(half.at + half.go / 4) <= 8, "three quarters done at half time: " + half.at);
  assert.ok(Math.abs(half.round.slide.from - (half.go + half.at)) <= 8, "from where they were: " + JSON.stringify(half));
  assert.match(half.round.words, /練習 Practice$/);
  assert.equal(half.round.old.length, 1);
  assert.match(half.last.words, /生詞一 Words 1$/);
  await signRests(page);
  assert.match((await page.evaluate(() => sign())).words, /生詞一 Words 1$/);
  assert.deepEqual(errors, []);
  await context.close();
  const calm = await open("signs3", true, PHONE, { reducedMotion: "reduce" });
  await calm.page.evaluate(signs);
  const now = await calm.page.evaluate(() => {
    $("lsn").children[1].click();
    return sign();
  });
  assert.match(now.words, /對話一 Dialogue 1$/);
  assert.deepEqual([now.slide, now.old], [undefined, []]);
  await calm.context.close();
});

const who = (zh, as, g, en) => ({ zh, as, g, en, say: `About ${zh}.`, vol: "b1t", page: 2, fig: [0.1, 0.1, 0.2, 0.4], face: [0.1, 0.1, 0.2, 0.2] });
const PEOPLE = [who("陳月美", ["月美"], "B1L01", "a woman from Vietnam"), who("李明華", ["明華"], "B1L01", "a man from Taiwan"), who("王大中", [], "B1L02", "a man from Japan"), who("白小玉", [], "B1L03", "a woman from the US"), who("張小君", [], "B1L03", "a man from Taiwan")];
test("the books' people: met together after the other words, asked by their faces, and shown in the dialogue, where a tap says who they are", async () => {
  const { page, errors } = await open("people");
  await page.evaluate((people) => {
    Object.assign(ls.l.words, { 陳月美: ["Chén Yuèměi", "a woman from Vietnam", "Name"], 李明華: ["Lǐ Mínghuá", "a man from Taiwan", "Name"] });
    ls.l.people = people;
    ls.l.parts[1].words = ["陳月美", "你", "李明華", "來"];
    ls.l.parts[0].lines[0].who = "明華";
    lsGo(1);
  }, PEOPLE);
  const keys = await page.evaluate(() => lsw.steps.map((s) => s.key));
  assert.deepEqual([keys.slice(0, 2), keys.slice(4, 6)], [["w你", "w來"], ["w陳月美", "w李明華"]], "the people come last, as a group of their own");
  await page.evaluate(() => lsTo(4));
  assert.match(await page.innerText("#lsm"), /Meet the people in the next dialogue[\s\S]*a woman from Vietnam[\s\S]*About 陳月美/);
  assert.equal(await page.innerText("#lsnx"), "Next person");
  await page.click("#lsnx");
  assert.equal(await page.innerText("#lsnx"), "Who is who?");
  await page.click("#lsnx");
  assert.match(await page.innerText("#lsm"), /Who is this\?/);
  await page.waitForFunction(() => document.querySelectorAll("#lsm .ls-op .ppl-f canvas").length === 4);
  const right = await page.evaluate(() => pplOf(ls.l, lsw.steps[lsw.s].w).en);
  const all = await page.locator("#lsm .ppl-o").allInnerTexts();
  assert.equal(new Set(all).size, 4, "no two choices say the same");
  await page.locator("#lsm .ls-op", { hasText: right }).click();
  assert.match(await page.getAttribute("#lsf", "class"), /told ok/);
  // the dialogue: a face for the one who has one, the first character for the other
  await go(page, 0);
  await page.waitForSelector("#lsm .ppl-b .ppl-f.in");
  assert.equal(await page.locator("#lsm .ls-who").count(), 2);
  assert.equal(await page.locator("#lsm .ppl-b").count(), 1);
  await page.click("#lsm .ppl-b");
  assert.match(await page.innerText("#lss"), /李明華[\s\S]*a man from Taiwan About 李明華/);
  await page.click("#lss .ls-x");
  assert.equal(await page.locator("#lsm .ppl-b.on").count(), 0);
  assert.deepEqual(errors, []);
  await page.context().close();
});

test("tones that change: a card and two questions after a part's ordinary words, before its people; a wrong one comes back; other parts have none", async () => {
  const { page, errors } = await open("tones");
  const keys = await page.evaluate((people) => {
    Object.assign(ls.l.words, { 陳月美: ["Chén Yuèměi", "a woman from Vietnam", "Name"] });
    ls.l.people = people;
    Object.assign(ls.l.parts[1], { id: "b1.l01.v1", words: ["陳月美", "你", "來"] });
    lsGo(1);
    return lsw.steps.map((s) => s.key);
  }, PEOPLE);
  assert.deepEqual([keys.slice(0, 2), keys.slice(4)], [["w你", "w來"], ["tone", "tone0", "tone1", "w陳月美", "t陳月美"]]);
  // a day cut after these words takes the card along
  assert.deepEqual(await page.evaluate(() => dayPieces(ls.l, ls.l.parts, () => false, () => false).filter((x) => x.k === "w").map((x) => [x.a, x.z])), [["w你", "w陳月美"], ["w陳月美", ""]]);
  await page.evaluate(() => lsTo(4));
  assert.match(await page.innerText("#lsm"), /Two ˇ together[\s\S]*nǐ hǎo\s*written[\s\S]*ní hǎo\s*said/);
  await page.click("#lsnx");
  assert.match(await page.innerText("#lsm"), /How is it said\?/);
  await page.locator("#lsm .ls-op", { hasText: "xiǎojiě" }).click();
  assert.match(await page.innerText("#lsbn"), /Not yet[\s\S]*小姐 xiáojiě, Miss, Ms\.[\s\S]*Why: Two ˇ together/);
  await page.click("#lsnx");
  await page.locator("#lsm .ls-op", { hasText: "Lǐ xiáojiě" }).click();
  assert.match(await page.getAttribute("#lsf", "class"), /told ok/);
  await page.click("#lsnx");
  await page.locator("#lsm .ls-op", { hasText: "xiáojiě" }).click();
  await page.click("#lsnx");
  assert.match(await page.innerText("#lsm"), /Meet someone in the next dialogue/);
  // every rule: its question has one right answer, and the wrong ones are other tones of the same syllables
  assert.deepEqual(await page.evaluate(() => Object.values(TONE_RULES).filter((r) => !r.sp).flatMap((r) => r.ask).filter((x) => {
    const bare = (p) => pySyls(p).map((s) => pyBase(s.s)).join(" ");
    return x.no.length !== 2 || new Set([x.p, ...x.no]).size !== 3 || x.no.some((p) => bare(p) !== bare(x.p)) || pySyls(x.p).length !== x.h.length;
  }).map((x) => x.h)), []);
  assert.deepEqual(await page.evaluate(() => lsCuts({ id: "b1.l07.v1", type: "vocab", words: ["你", "來"] }).filter((s) => /^tone/.test(s.key))), []);
  assert.deepEqual(errors, []);
  await page.context().close();
});

test("spelling rules: plain letters, also where the app shows zhuyin; the wrong spellings are all different", async () => {
  const { page, errors } = await open("spell");
  await page.evaluate(() => {
    LS.set("py", "z");
    Object.assign(ls.l.parts[1], { id: "b1.l03.v1" });
    lsGo(1);
    lsTo(lsw.steps.findIndex((s) => s.key === "tone"));
  });
  assert.match(await page.innerText("#lsm"), /How pinyin is spelled[\s\S]*iě\s*the sound[\s\S]*yě\s*the spelling/);
  await page.click("#lsnx");
  assert.match(await page.innerText("#lsm"), /How is it spelled\?[\s\S]*to want/);
  assert.deepEqual((await page.locator("#lsm .ls-op span").allInnerTexts()).sort(), ["iào", "yiào", "yào"].sort());
  await page.locator("#lsm .ls-op", { hasText: /^yào/ }).click();
  assert.match(await page.getAttribute("#lsf", "class"), /told ok/);
  assert.deepEqual(await page.evaluate(() => Object.values(TONE_RULES).filter((r) => r.sp).flatMap((r) => r.ask).filter((x) => !x.no.length || new Set([x.p, ...x.no]).size !== x.no.length + 1)), []);
  assert.deepEqual(errors, []);
  await page.context().close();
});

test("a tone card that comes with the lesson: a line in the groups it is said in, played from the recording, also from the answer", async () => {
  const { page, errors } = await open("tonegroups");
  const tone = { t: "Long rows", p: ["Group by group."], two: [["nǐ", "a"], ["ní", "b"]],
    rows: [{ h: "你小姐來", g: [["你", "nǐ"], ["小姐來", "xiáojiě lái"]], p: "nǐ xiáojiě lái", en: "a made up line", au: [1, 0.5, 1.2] }],
    ask: [{ h: "小姐", p: "xiáojiě", en: "Miss", no: ["xiǎojiě", "xiáojié"], why: "It stays", au: [1, 1.5, 2.2] }] };
  const was = checkLesson(LESSON).length;
  const withTone = (t) => checkLesson({ ...LESSON, parts: LESSON.parts.map((p) => p.words ? { ...p, tone: t } : p) }).length - was;
  assert.deepEqual([withTone(tone), withTone({ ...tone, rows: [{ ...tone.rows[0], h: "你來" }] }), withTone({ ...tone, ask: [{ ...tone.ask[0], no: ["xiǎojiě", "xiǎomèi"] }] })], [0, 1, 1]);
  await page.evaluate((t) => {
    window.heard = [];
    lsHear = (_b, x, au) => void heard.push([x, au]);
    ls.l.parts[1].tone = t;
    lsGo(1);
    lsTo(lsw.steps.findIndex((s) => s.key === "tone"));
  }, tone);
  assert.deepEqual(await page.locator("#lsm .tn-ln>span").evaluateAll((a) => a.map((x) => [...x.querySelectorAll(".ls-py")].map((y) => y.textContent).join(" "))), ["nǐ", "xiáo jiě lái"]);
  await page.click("#lsm .tn-row .ls-snd");
  await page.click("#lsnx");
  await page.locator("#lsm .ls-op", { hasText: "xiáojiě" }).click();
  await page.click("#lsbn .ls-rd");
  assert.deepEqual(await page.evaluate(() => heard), [["你小姐來", [1, 0.5, 1.2]], ["小姐", [1, 1.5, 2.2]]]);
  assert.deepEqual(errors, []);
  await page.context().close();
});

test("what the book says not to say: asked after its set's own questions, a wrong one comes back, nothing of it is kept", async () => {
  const { page, errors } = await open("nots");
  await page.evaluate(() => {
    const s = { zh: "你 來", en: "Come", text: ["Come."], not: [["你 來 。", "來 你 。", "You come.", "The person comes first"]], items: [{ id: "n1", k: "pick", q: "你 ＿＿", o: ["來", "你"] }] };
    ls.l.parts.push({ id: "nn", type: "sets", zh: "文法", en: "Grammar", sets: [s, { en: "More", items: [{ id: "n2", k: "pick", q: "＿＿ 來", o: ["你", "來"] }] }] });
    lsGo(ls.l.parts.length - 1);
  });
  assert.deepEqual(await page.evaluate(() => lsw.steps.map((s) => s.key)), ["r0", "n1", "n0.0", "n2"]);
  await page.evaluate(() => lsTo(2));
  assert.match(await page.innerText("#lsm"), /Which one is right\?\s+You come\./);
  const pick = (ok) => page.evaluate((o) => [...document.querySelectorAll("#lsm .ls-op")].find((b) => b.innerText.replace(/[^你來]/g, "") === o).click(), ok ? "你來" : "來你");
  await pick(false);
  assert.match(await page.innerText("#lsf"), /The person comes first/);
  assert.deepEqual(await page.evaluate(() => lsw.steps.map((s) => s.key)), ["r0", "n1", "n0.0", "n0.0", "n2"]);
  await page.click("#lsnx");
  await pick(true);
  assert.match(await page.getAttribute("#lsf", "class"), /told ok/);
  assert.deepEqual(await page.evaluate(() => [lsHave(ls.l.parts.at(-1)), lsDone("n0.0")]), [[0, 2], false]);
  // today's piece: a set answered before stays out whole
  assert.deepEqual(await page.evaluate(() => {
    lsMark("n1");
    const p = ls.l.parts.at(-1);
    lsw.steps = lsCuts(p);
    lsToday(p, { a: "r0", z: "" });
    return lsw.steps.map((s) => s.key);
  }), ["n2"]);
  assert.deepEqual(errors, []);
  await page.context().close();
});

test("an extra card with a metro trip: the two lines with every name, and a question that keeps the drawing", async () => {
  const { page, errors } = await open("mrt");
  await page.evaluate(() => {
    const at = ls.l.parts.findIndex((p) => p.type === "text");
    ls.l.parts[at].cards = [{ id: "m", sub: "Metro", t: "A trip", w: "mrt", trip: ["gongguan", "cks", "taipeimain"],
      ask: [{ q: "On the mainland it’s 车. And here?", o: ["Ten stops", "Two stops"], see: 1 }], cn: 1 }];
    lsGo(at);
    lsTo(lsw.steps.findIndex((s) => s.key === "xm"));
  });
  const says = (await page.locator("#lsm .mt text").allTextContents()).join("");
  for (const x of ["公館", "台電大樓", "古亭", "中正紀念堂", "台大醫院", "台北車站", "往松山", "往新店", "往淡水", "往廣慈/奉天宮"]) {
    assert.ok(says.includes(x), x);
  }
  assert.match(await page.innerText("#lsm .mt-k"), /松山新店線[^]*淡水信義線/);
  await page.click("#lsnx");
  assert.equal(await page.locator("#lsm .mt").count(), 1);
  assert.equal(await page.locator("#lsm .ls-ask [lang=zh-Hans]").innerText(), "车");
  await page.locator("#lsm .ls-op", { hasText: "Two stops" }).click();
  assert.match(await page.innerText("#lsf"), /Ten stops/);
  assert.deepEqual(errors, []);
  await page.context().close();
});

test("extra cards: before and after a dialogue, words, questions; nothing is kept; a lesson's end lists what you can do", async () => {
  const cards = [
    { id: "q", at: "start", sub: "Before you read", t: "Think first", talk: [["你 來 不 來 ？", "Are you coming?"]] },
    { id: "c", sub: "Useful words", t: "Tea", p: ["People drink 茶."], rows: [["你", "nǐ", "you"], ["來", "lái", "to come"], ["是", "shì", "to be"]], more: 2,
      ask: [{ q: "Which one is a person?", o: ["小姐", "來"], why: "小姐 is Miss" }], vol: "b1t", page: 3 },
  ];
  const was = checkLesson(LESSON).length;
  const withCards = (cs, type = "text") => checkLesson({ ...LESSON, parts: LESSON.parts.map((p) => p.type === type ? { ...p, cards: cs } : p) }).length - was;
  assert.deepEqual([withCards(cards), withCards(cards, "sets"), withCards([cards[0], cards[0]]), withCards([{ ...cards[1], ask: [{ q: "?", o: ["來", "來"] }] }]), withCards([{ ...cards[0], talk: [["貓 。", ""]] }])], [0, 1, 1, 1, 1]);
  const { page, errors } = await open("cards");
  await page.evaluate((cs) => {
    ls.l.parts.find((p) => p.type === "text").cards = cs;
    lsGo(ls.l.parts.findIndex((p) => p.type === "text"));
    lsTo(0);
  }, cards);
  assert.deepEqual(await page.evaluate(() => lsw.steps.map((s) => s.key).filter((k) => !/^s/.test(k))), ["xq", "text", "xc", "xc.0"]);
  assert.match(await page.innerText("#lsm"), /Think first/);
  await page.evaluate(() => lsTo(lsw.steps.findIndex((s) => s.key === "xc")));
  assert.equal(await page.locator("#lsm .ls-wd").count(), 2);
  await page.getByText("More words").click();
  assert.equal(await page.locator("#lsm .ls-wd").count(), 3);
  await page.click("#lsnx");
  await page.locator("#lsm .ls-op", { hasText: "姐" }).click();
  assert.match(await page.getAttribute("#lsf", "class"), /told ok/);
  // the day's ride starts at the first card, and a dialogue taken again stops before the ones after it
  assert.deepEqual(await page.evaluate(() => {
    const p = ls.l.parts.find((x) => x.type === "text");
    lsMark(p.id);
    return [dayPieces(ls.l, ls.l.parts, () => false, () => false).find((x) => x.k === "t").a, dayKnown(ls.l, "B1L01", undefined, ls.l.parts).z];
  }), ["xq", "xc"]);
  await page.evaluate(() => {
    ls.l.can = ["order tea", "say who you are"];
    lsw.v = "end";
    lsDraw();
  });
  await page.locator(".xc-can").first().click();
  assert.match(await page.innerText(".xc-cans"), /1 of 2/);
  assert.deepEqual(errors, []);
  await page.context().close();
});

test("how characters are built: a card and two questions, opened alone from Practise; a wrong one comes back; no step of the lesson", async () => {
  const { page, errors } = await open("parts");
  const go = (id, key) => page.evaluate(([i, k]) => {
    const at = ls.l.parts.findIndex((p) => p.type === "text");
    ls.l.parts[at].id = i;
    ls.solo = { id: i, key: "char", kind: "char" };
    lsSolo();
    lsTo(lsw.steps.findIndex((s) => s.key === k));
  }, [id, key]);
  await go("b1.l01.t2", "char");
  assert.equal(await page.locator("#lsm .cp-g.stroke > div").count(), 8);
  await page.click("#lsnx");
  assert.match(await page.innerText("#lsm"), /Which way is it written\?/);
  const n = await page.evaluate(() => lsw.steps.length);
  await page.evaluate(() => {
    const x = PART_CARDS["b1.l01.t2"].ask[0];
    const wrong = STROKES[x.no[0]][3];
    [...document.querySelectorAll("#lsm .ls-op")].find((b) => b.querySelector("path").getAttribute("d") === wrong).click();
  });
  assert.match(await page.getAttribute("#lsf", "class"), /told/);
  assert.equal(await page.evaluate(() => lsw.steps.length), n + 1, "it comes back");
  await go("b1.l04.t1", "char0");
  await page.locator("#lsm .ls-op", { hasText: "mouth" }).click();
  assert.match(await page.getAttribute("#lsf", "class"), /told ok/);
  await go("b1.l06.t2", "char");
  assert.equal(await page.locator("#lsm .cp-k").count(), 6);
  await go("b1.l06.t1", "char");
  assert.equal(await page.locator("#lsm .cp-old .ls-pic, #lsm .cp-old .ls-msg").count(), 5);
  await go("b1.l07.t1", "char");
  assert.equal(await page.locator("#lsm .cp-g.marks > div").count(), 10);
  // every question has one right choice and different wrong ones; the radicals are the book's 35, each once
  assert.deepEqual(await page.evaluate(() => {
    const all = Object.values(PART_CARDS);
    const rads = all.flatMap((c) => c.rads || []).map((r) => r[0]);
    return [all.flatMap((c) => c.ask).filter((x) => new Set([x.ok, ...x.no]).size !== x.no.length + 1).length, rads.length, new Set(rads).size, STROKES.length, LAYOUTS.length];
  }), [0, 35, 35, 8, 12]);
  assert.equal(await page.evaluate(() => lsCuts({ id: "b1.l01.t2", type: "text", lines: [] }).findIndex((s) => s.key === "char")), -1);
  assert.deepEqual(errors, []);
  await page.context().close();
});

test("pinyin: each syllable stands centred over its own character, with room between them", async () => {
  const { page, context, errors } = await open("aligner");
  const r = await page.evaluate(() => {
    Object.assign(ls.l.words, { 裝箱: ["zhuāngxiāng", "", "V"], 差點兒: ["chàdiǎnr", "", "Adv"], 女兒: ["nǚ’ér", "", "N"], 土耳其: ["Tǔěrqí", "", "Name"], 得到5分: ["dédào wǔ fēn", "", "Ph"], 台北101: ["Táiběi 101", "", "Name"], "哪裡，哪裡": ["nǎlǐ, nǎlǐ", "", "Ph"] });
    const line = lsLine("裝箱 差點兒 女兒 土耳其 。 得到5分 台北101 哪裡，哪裡 。", "");
    document.querySelector("#lsm").replaceChildren(line);
    const mid = (b) => (b.left + b.right) / 2;
    const ks = [...line.querySelectorAll(".ls-k")].filter((k) => k.querySelector(".ls-py")).map((k) => {
      const t = document.createRange();
      t.selectNode(k.lastChild);
      const y = k.querySelector(".ls-py").getBoundingClientRect();
      return { s: k.lastChild.data + " " + k.querySelector(".ls-py").textContent, off: Math.abs(mid(y) - mid(t.getBoundingClientRect())), l: y.left, r: y.right, top: y.top };
    });
    return { s: ks.map((k) => k.s), off: Math.max(...ks.map((k) => k.off)), gap: Math.min(...ks.slice(1).map((k, i) => k.top === ks[i].top ? k.l - ks[i].r : 99)), text: line.querySelectorAll(".ls-k").length };
  });
  assert.deepEqual(r.s, ["裝 zhuāng", "箱 xiāng", "差 chà", "點兒 diǎnr", "女 nǚ", "兒 ér", "土 Tǔ", "耳 ěr", "其 qí", "得 dé", "到 dào", "5 wǔ", "分 fēn", "台 Tái", "北 běi", "哪 nǎ", "裡 lǐ", "哪 nǎ", "裡 lǐ"]);
  assert.ok(r.off < 1, "off centre by " + r.off);
  assert.ok(r.gap >= 3.5, "bunched together: " + r.gap);
  assert.deepEqual(errors, []);
  await context.close();
});

test("words: the quiz keeps to them and comes back to the lesson", async () => {
  const { page, context, errors } = await open("quizzer");
  await page.click("#lsnx");
  assert.equal(await part(page), "生詞一");
  await page.click("#lsmo");
  await page.getByText("Quiz me on these words").click();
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

test("Quiz me on an old lesson leaves the lesson picked on the book alone", async () => {
  const { page, context, errors } = await open("quizold");
  await page.click("#lsb");
  const picked = () => page.evaluate(() => [LS.get("lr_d1", ""), $("lf").value, $("lt").value, lr]);
  const to = await page.evaluate(() => { const o = [...$("lf").options].map((x) => x.value).find((x) => x !== "B1L01"); pickLesson(o); return o; });
  const was = await picked();
  assert.equal(was[0], to + "|" + to);
  await page.evaluate(() => openLesson("B1L01", "d1"));
  await page.waitForSelector("#lsm h2");
  await page.click("#lsnx");
  await page.click("#lsmo");
  await page.getByText("Quiz me on these words").click();
  await page.waitForSelector("#quiz", { state: "visible" });
  assert.deepEqual(await page.evaluate(() => [...new Set([cur, ...queue].map((x) => x.c.h))].sort()), ["來", "你"].sort(), "this lesson's words");
  assert.deepEqual(await picked(), was);
  await page.evaluate(() => $("quit").click());
  await page.waitForSelector("#lsm h2");
  await page.click("#lsb");
  assert.deepEqual(await picked(), was, "and after it");
  assert.deepEqual(errors, []);
  await context.close();
});

test("a lesson closed while a recording loads keeps none of it in memory; two taps load it once", async () => {
  const { page, context, errors } = await open("leaky");
  const r = await page.evaluate(async () => {
    const live = new Set();
    const make = URL.createObjectURL, drop = URL.revokeObjectURL;
    URL.createObjectURL = (b) => { const u = make.call(URL, b); if (b.type !== "image/svg+xml") live.add(u); return u; };
    URL.revokeObjectURL = (u) => { live.delete(u); drop.call(URL, u); };
    const page = lsPage;
    const slow = [];
    lsPage = async (v, n) => { if (/a$/.test(v)) await new Promise((ok) => slow.push(ok)); return page(v, n); };
    const go = async () => { while (slow.length) slow.pop()(); await new Promise((ok) => setTimeout(ok, 100)); };
    await openLesson("B1L02", "d1");
    await go();
    live.clear();
    lsPlay([1, 0.5, 1.2], () => {});
    closeLesson();
    await go();
    const closed = live.size;
    await openLesson("B1L02", "d1");
    lsPlay([1, 0.5, 1.2], () => {});
    lsPlay([1, 0.5, 1.2], () => {});
    await go();
    // the window outside is drawn first, so it can take a little longer; then time for a second address, if one came
    for (let i = 0; i < 60 && !live.size; i++) await new Promise((ok) => setTimeout(ok, 50));
    await go();
    const open = live.size;
    closeLesson();
    return { closed, open, end: live.size };
  });
  assert.deepEqual(r, { closed: 0, open: 1, end: 0 });
  assert.deepEqual(errors, []);
  await context.close();
});

test("practice: answers put together, typed and picked are checked and kept; the last one ends the lesson", async () => {
  const { page, context, errors } = await open("writer");
  await page.evaluate(() => {
    lsMark("t1");
    lsMark("v1");
  });
  await go(page, 2);
  const next = () => page.click("#lsnx");
  // tiles: a wrong order shows both, word by word, and comes back later
  assert.equal(await page.isDisabled("#lsnx"), true, "nothing to check yet");
  await tiles(page, ["你", "來", "臺灣"]);
  assert.match(await note(page), /Not yet/);
  assert.equal(await page.locator(".ls-mend .add").count(), 2, "不 來 was missing");
  assert.match((await page.innerText(".ls-was-r")).replace(/\s/g, ""), /你.*來.*不.*來/);
  await next();
  // a choice: the first tap is the answer
  await page.locator("#lsm .ls-op").filter({ hasNotText: "不" }).click();
  assert.match(await note(page), /Right 對了/);
  await next();
  assert.match(await page.innerText("#lsm .ls-top"), /Once more/, "the missed one, before the next set");
  // typed instead: pinyin without tones counts, and says so
  await page.click("#lsq");
  assert.equal(await page.innerText("#lsq"), "Use tiles");
  await page.fill("#lsm .ls-in", "ni lai bu lai taiwan");
  await page.keyboard.press("Enter");
  assert.match(await note(page), /Right[\s\S]*Tones aside/);
  await page.keyboard.press("Enter");
  // order is always tiles
  assert.equal(await page.isVisible("#lsq"), false);
  await tiles(page, ["你", "來", "臺灣"]);
  assert.match(await note(page), /Right/);
  await next();
  await page.fill("#lsm .ls-in", "ni lai");
  await next();
  assert.match(await page.innerText("#toast"), /needs characters/);
  await page.fill("#lsm .ls-in", "你來。");
  await next();
  assert.match(await note(page), /Right/);
  await next();
  // done, without the optional questions
  assert.equal(await page.evaluate(() => $("ls").dataset.v), "end");
  assert.match(await page.innerText("#lsm"), /Lesson 1 is done[\s\S]*words?[\s\S]*1\s*dialogue/);
  assert.equal(await page.locator("#lsn .ls-dn").count(), 3);
  assert.equal(await page.innerText("#lsnx"), "Next: Lesson 2");
  assert.equal(await page.evaluate(() => lsMap("lsFin").B1L01), 1, "finished, also when the next lesson is opened straight away");
  await page.click("#lsq");
  // the line has moved on to the next station: this one is opened by itself
  await page.evaluate(() => openLesson("B1L01", "d1"));
  await page.getByText("Extra: practice").click();
  const a5 = page.locator("#lsm a");
  assert.deepEqual([await a5.getAttribute("href"), await a5.getAttribute("target"), await a5.getAttribute("rel")], ["https://www.youtube.com/watch?v=3TZC4Uid45E", "_blank", "noopener"]);
  await next();
  assert.equal(await page.innerText("#lsnx"), "Done");
  await next();
  assert.equal(await page.evaluate(() => lsDone("w.5")), true);
  await page.click("#lsb");
  await context.setOffline(true);
  await page.evaluate(() => openLesson("B1L01", "d1"));
  await page.waitForSelector("#lsm h2");
  assert.equal(await page.innerText("#lsnx"), "Go through it again", "opens offline");
  assert.equal(await page.locator("#lsn .ls-dn").count(), 3);
  // again: from the first stop to the last, not only its first
  await next();
  assert.equal(await part(page), "生詞一");
  await page.evaluate(() => lsTo(lsw.steps.length));
  assert.equal(await page.innerText("#lsnx"), "Go on: Dialogue 1");
  await next();
  await next();
  // its lines to say aloud can be skipped
  assert.equal(await page.innerText("#lsq"), "Skip speaking");
  await page.click("#lsq");
  assert.equal(await page.innerText("#lsnx"), "Go on: Practice");
  await next();
  assert.equal(await page.evaluate(() => lsTryGet().n), 0, "first tries are counted anew");
  await page.evaluate(() => lsTo(lsw.steps.length));
  assert.equal(await page.evaluate(() => $("ls").dataset.v), "end");
  assert.deepEqual(errors.filter((e) => !/ERR_INTERNET_DISCONNECTED|offline/i.test(e)), []);
  await context.close();
});

test("a question left half way through is there again; its missed words are listed at the end", async () => {
  const { page, context, errors } = await open("leaver");
  await go(page, 2, 1);
  await page.click("#lsb");
  await page.click("#lsgo");
  await page.waitForSelector("#lsm .ls-op");
  assert.equal(await page.getAttribute("#lsm .ls-w", "data-id"), "w.2");
  await page.evaluate(() => {
    ["t1", "v1", "w.1", "w.2", "w.3", "w.4"].forEach(lsMark);
    lsTried("w.2", false, ["來"]);
    lsw.v = "end";
    lsDraw();
  });
  assert.match(await page.innerText("#lsm"), /Missed most\. These come first in your reviews\.[\s\S]*來/);
  assert.deepEqual(errors, []);
  await context.close();
});

test("stamps: another one for each answer, one for a question mended, and each milestone once", async () => {
  const { page, context, errors } = await open("inker");
  const r = await page.evaluate(() => {
    const many = (ok, back) => Array.from({ length: 40 }, () => inkAnswer(ok, back).mark.dataset.k);
    const yes = many(true, false);
    const no = many(false, false);
    const day = (n) => {
      const d = new Date();
      d.setDate(d.getDate() - n);
      return d.toLocaleDateString("sv");
    };
    const count = (was, ok = true) => {
      LS.set("lsMl", JSON.stringify(was));
      return inkCount(ok);
    };
    return {
      twice: [yes, no].some((x) => x.some((k, i) => k === x[i - 1])),
      kinds: [new Set(yes).size, new Set(no).size], shared: yes.some((k) => no.includes(k)),
      back: [...new Set(many(true, true))], missed: many(false, true).includes("jin"),
      first: count({}), hundred: count({ ok: 99, d: day(0), n: 1 }), wrong: count({ ok: 100, d: day(0), n: 1 }, false),
      seven: count({ ok: 50, d: day(1), n: 6 }, false), forgiven: count({ ok: 50, d: day(2), n: 6 }), broken: count({ ok: 50, d: day(3), n: 6 }), eight: count({ ok: 50, d: day(1), n: 7 }),
    };
  });
  assert.deepEqual(r, { twice: false, kinds: [5, 4], shared: false, back: ["jin"], missed: false, first: ["start"], hundred: ["km"], wrong: [], seven: ["seven"], forgiven: ["seven"], broken: [], eight: [] });
  await go(page, 2, 1);
  await page.evaluate(() => LS.set("lsMl", JSON.stringify({ ok: 99, d: today(), n: 1 })));
  await page.locator("#lsm .ls-op").filter({ hasNotText: "不" }).click();
  assert.equal(await page.locator("#lsbn .ik.ok").count(), 1);
  assert.equal(await page.locator("#lsbn .ls-says").count(), 1, "what the stamp says, in words");
  await page.click("#lsnx");
  assert.match(await page.innerText("#lsm"), /100 right answers/);
  assert.equal(await page.getAttribute("#lsm .ik-big", "aria-label"), "Stamp: 100 right answers");
  await page.click("#lsnx");
  assert.equal(await page.getAttribute("#lsm .ls-w", "data-id"), "w.3", "and on");
  // the end of a lesson: its own, all right first time, the whole book
  const end = (set) => page.evaluate((f) => {
    LS.set("lsTry", "{}");
    LS.set("lsFin", "{}");
    if (f === "ten") {
      LS.set("lsTry", JSON.stringify({ B1L01: { n: 12, ok: 12, miss: {} } }));
    }
    const test = lineStops(0).find((s) => s.plan?.k === "book");
    LS.set("stamps", JSON.stringify(f === "test" || f === "again" ? { ["S:" + test.code]: today() } : {}));
    if (["book", "test", "again"].includes(f)) {
      LS.set("lsFin", JSON.stringify(Object.fromEntries(lineStops(0).filter((s) => s.lesson).map((s) => ["B1L" + pad2(s.lesson) + (s.plan.half || ""), 1]).filter((x) => x[0] !== "B1L01"))));
    }
    lsw.fresh = f !== "again";
    lsw.v = "end";
    lsw.pressed = false;
    lsDraw();
    const one = $("lsm").querySelector(".ik-big");
    const out = [one.dataset.k, one.getAttribute("aria-label"), !!one.querySelector(".ik-tl")];
    lsDraw();
    return [...out, !!$("lsm").querySelector(".ik-tl")];
  }, set);
  assert.deepEqual(await end(""), ["lesson", "Stamp: Lesson 1 finished", true, false], "pressed once, then only its ink");
  assert.deepEqual((await end("ten")).slice(0, 2), ["ten", "Stamp: All right first time"]);
  assert.deepEqual((await end("book")).slice(0, 2), ["lesson", "Stamp: Lesson 1 finished"], "the book's test is still to come");
  assert.deepEqual((await end("test")).slice(0, 2), ["lesson", "Stamp: Book 1 finished"]);
  assert.equal((await end("again"))[1], "Stamp: Lesson 1 finished", "a lesson gone through again doesn't finish the book again");
  assert.deepEqual(errors, []);
  await context.close();
  const calm = await open("inker2", true, PHONE, { reducedMotion: "reduce" });
  await go(calm.page, 2, 1);
  await calm.page.locator("#lsm .ls-op").first().click();
  assert.equal(await calm.page.isVisible("#lsbn .ik-bk"), false, "less motion: only the ink");
  await calm.context.close();
});

test("answers: 一 and 不 as said or as in the dictionary, 妳 as 你; True and False keep their places", async () => {
  const { page, context, errors } = await open("tones");
  const r = await page.evaluate(() => {
    Object.assign(ls.l.words, { 一: ["yī", "one", "N"], 個: ["ge", "(measure)", "M"], 杯: ["bēi", "cup", "M"], 塊: ["kuài", "dollar", "M"], 樓: ["lóu", "floor", "M"] });
    const it = (...a) => ({ id: "x", k: "type", a });
    const row = (o) => [...lsItem({ id: "y", k: "pick", q: "", o }, () => {}).querySelectorAll(".ls-op")].map((b) => b.textContent);
    const blank = (q, a, v, x) => lsGrade({ ...it(a), q, ...x }, v);
    // asked on screen: what the footer says of the answer
    const said = (o, act) => {
      const p = { id: "zz", type: "sets", zh: "練習", en: "Practice", sets: [{ en: "Test", items: [{ id: "z", ...o }] }] };
      ls.l.parts[2] = p;
      LS.set("lsType", "1");
      lsGo(2);
      act($("lsm"));
      return $("lsbn").textContent;
    };
    const typed = (v) => said({ k: "type", q: "", a: ["不 是"], re: "^.*是.*$" }, (b) => { const i = b.querySelector("input"); i.value = v; i.oninput(); $("lsnx").click(); });
    return {
      also: ["個", "杯", "塊"].map((w) => said({ k: "pick", q: "", o: ["個", "杯", "塊"], also: ["杯"] }, (b) => [...b.querySelectorAll(".ls-op")].find((x) => x.textContent.includes(w)).click())),
      re: ["不是", "他是"].map(typed),
      blank: [["我 ＿＿ 臺灣 。", "來 不 來", "我來不來"], ["我 ＿＿ 臺灣 。", "我 來 不 來 臺灣", "來不來台灣？"], ["我 ＿＿ 臺灣 。", "來 不 來", "你來不來"], ["我 ＿＿ 臺灣 。", "來", "不來臺灣"], ["你 來 。", "你 來 不 來", "請問你來不來？"], ["你 來 。", "你 來", "請問你來", { hz: 1 }]].map((x) => blank(...x)),
      yi: ["個", "杯", "塊", "樓", undefined].map((n) => lsPin("一", n)),
      grade: [["yí kuài", "一 塊"], ["yī kuài", "一 塊"], ["bú shì", "不 是"], ["bù shì", "不 是"], ["妳來", "你 來"], ["yǐ kuài", "一 塊"]].map(([v, a]) => lsGrade(it(a), v)),
      en: lsZh("Where is the pin?").textContent,
      tf: [row(["False", "True"]), row(["True", "False"])],
    };
  });
  assert.deepEqual(r.blank, ["ok", "ok", "bad", "bad", "ok", "bad"], "a blank with the words beside it, 請問 in front, but not in a dictation");
  assert.deepEqual(r.also.map((t) => /Right too\. The book has/.test(t) ? "also" : t.startsWith("Right") ? "ok" : "bad"), ["ok", "also", "bad"], "another choice that is right too");
  assert.match(r.re[0], /^Right 對了/);
  assert.doesNotMatch(r.re[0], /Compare/);
  assert.match(r.re[1], /Right pattern\. Compare: /, "only the pattern was checked: the book's answer to compare");
  assert.deepEqual(r.yi, ["yí", "yì", "yí", "yī", "yī"]);
  assert.deepEqual(r.grade.slice(0, 5), ["ok", "ok", "ok", "ok", "ok"]);
  assert.notEqual(r.grade[5], "ok", "a wrong tone is still wrong");
  assert.equal(r.en, "Where is the pin?");
  assert.deepEqual(r.tf, [["True", "False"], ["True", "False"]]);
  assert.deepEqual(errors, []);
  await context.close();
});

test("recordings: the dialogue with its line marked, a line again, slower, stopped by a tap, and the voice where one is missing", async () => {
  const { page, context, errors } = await open("listener");
  await page.evaluate(() => {
    window.said = [];
    lsSay = (t) => { window.said.push(t); return Promise.resolve(); };
    return openLesson("B1L02", "d1");
  });
  await page.waitForSelector("#lsm h2");
  await go(page, 0);
  const at = () => page.evaluate(() => ({ t: aud.currentTime, off: aud.paused, rate: aud.playbackRate, blob: aud.src.startsWith("blob:") }));
  const on = () => page.$$eval(".ls-say", (e) => e.map((x) => x.classList.contains("on")));
  await page.waitForFunction(() => document.querySelector(".ls-say.on"));
  assert.deepEqual(await on(), [true, false, false]);
  await page.click("#lspl");
  await page.waitForFunction(() => !aud.paused && aud.currentTime > 0.5);
  assert.equal(await page.getAttribute("#lspl", "aria-label"), "Pause");
  assert.ok((await at()).blob);
  await page.waitForFunction(() => document.querySelectorAll(".ls-say")[1].classList.contains("on"));
  assert.deepEqual(await on(), [false, true, false], "one line at a time");
  await page.waitForFunction(() => window.said.length === 1);
  assert.deepEqual(await page.evaluate(() => window.said), ["你。"], "its track is missing: the voice says it");
  // the line before, again and again, slower
  await page.getByRole("button", { name: "Line before" }).click();
  assert.deepEqual(await on(), [false, true, false]);
  await page.getByRole("button", { name: "Repeat this line" }).click();
  await page.locator(".ls-spd select").selectOption("0.75");
  await page.click("#lspl");
  await page.waitForFunction(() => !aud.paused && aud.currentTime > 1.5);
  assert.equal((await at()).rate, .75);
  await page.waitForFunction(() => aud.currentTime > 2);
  await page.waitForFunction(() => aud.currentTime < 2, null, { timeout: 5000 });
  assert.deepEqual(await on(), [false, true, false], "the same line again");
  await page.click("#lspl");
  assert.equal((await at()).off, true, "a second tap stops it");
  await page.click("#lspl");
  await page.waitForFunction(() => !aud.paused);
  await page.click("#lsnx");
  assert.equal((await at()).off, true, "leaving the part stops it");
  assert.deepEqual(errors, []);
  await context.close();
});

test("a dialogue: each line has its own play button, for that line only; the round buttons' icons are in their middle", async () => {
  const { page, context, errors } = await open("oneline");
  await page.evaluate(() => {
    window.said = [];
    lsSay = (t) => { window.said.push(t); return Promise.resolve(); };
    return openLesson("B1L02", "d1");
  });
  await page.waitForSelector("#lsm h2");
  await go(page, 0);
  const one = page.locator("#lsm .ls-pl");
  assert.equal(await one.count(), 3);
  const names = () => one.evaluateAll((e) => e.map((b) => b.getAttribute("aria-label")));
  const on = () => page.$$eval(".ls-say", (e) => e.findIndex((x) => x.classList.contains("on")));
  await one.nth(0).click();
  await page.waitForFunction(() => !aud.paused);
  assert.deepEqual(await names(), ["Stop", "Play this line", "Play this line"]);
  assert.equal(await page.getAttribute("#lspl", "aria-label"), "Play", "the text itself isn't playing");
  await page.waitForFunction(() => aud.paused && !lsNow);
  assert.ok(await page.evaluate(() => aud.currentTime < 1.5), "it ends with its line");
  assert.equal(await on(), 0);
  await one.nth(1).click();
  await page.waitForFunction(() => !aud.paused && aud.currentTime >= 1.5);
  assert.equal(await on(), 1);
  await one.nth(1).click();
  assert.equal(await page.evaluate(() => aud.paused), true, "a second tap stops it");
  await one.nth(2).click();
  await page.waitForFunction(() => window.said.length === 1);
  assert.deepEqual(await page.evaluate(() => window.said), ["你。"], "its track is missing: the voice says it");
  // the whole text takes over from a line
  await one.nth(0).click();
  await page.waitForFunction(() => !aud.paused);
  await page.click("#lspl");
  assert.deepEqual(await names(), ["Play this line", "Play this line", "Play this line"]);
  assert.equal(await page.getAttribute("#lspl", "aria-label"), "Pause");
  await page.waitForFunction(() => document.querySelectorAll(".ls-say")[1].classList.contains("on"));
  await page.click("#lspl");
  const off = await page.$$eval("#ls .ls-rd,#ls .ls-snd,#ls .ls-pl", (e) => e.filter((b) => b.offsetWidth).map((b) => {
    const r = b.getBoundingClientRect();
    const i = b.querySelector("svg").getBoundingClientRect();
    return Math.max(Math.abs(i.left + i.right - r.left - r.right), Math.abs(i.top + i.bottom - r.top - r.bottom)) / 2;
  }));
  assert.ok(off.length > 5 && off.every((d) => d < .6), "off by " + off);
  assert.deepEqual(errors, []);
  await context.close();
});

test("a dialogue: the word being said is marked, at any speed, again and for one line, with or without pinyin; a line without word times is marked whole", async () => {
  const { page, context, errors } = await open("wordmark");
  await page.evaluate(() => openLesson("B1L02", "d1"));
  await page.waitForSelector("#lsm h2");
  await page.evaluate(() => {
    ls.l.parts[0].lines[0].w = [.5, .9];
    window.seen = [];
    let last = "";
    new MutationObserver(() => {
      const e = [...document.querySelectorAll("#lsm .ls-c.now")];
      const s = e.map((x) => x.getAttribute("aria-label")).join("+");
      if (s !== last) {
        last = s;
        window.seen.push({ s, t: aud.currentTime, line: [...document.querySelectorAll(".ls-say")].indexOf(e[0]?.closest(".ls-say")) });
      }
    }).observe(document.getElementById("lsm"), { subtree: true, attributes: true, attributeFilter: ["class"] });
  });
  await go(page, 0);
  const seen = () => page.evaluate(() => window.seen.splice(0));
  const ended = () => page.waitForFunction(() => window.seen.length > 1 && !lsNow && aud.paused);
  const one = page.locator("#lsm .ls-pl");
  await one.nth(0).click();
  await ended();
  let s = await seen();
  assert.deepEqual(s.map((x) => x.s), ["你", "來", ""], "one after the other, none once it stops");
  assert.ok(s[1].t >= .9 && s[1].t < 1.1, "on time: " + s[1].t);
  // slower, without pinyin
  await page.locator(".ls-spd select").selectOption("0.75");
  await page.locator('#lsm [data-k="lsPy"]').click();
  await one.nth(0).click();
  await ended();
  s = await seen();
  assert.deepEqual(s.map((x) => x.s), ["你", "來", ""]);
  assert.ok(s[1].t >= .9 && s[1].t < 1.1, "on time when slower: " + s[1].t);
  // the same line again and again, then the whole text into a line without word times
  await page.getByRole("button", { name: "Repeat this line" }).click();
  await page.click("#lspl");
  await page.waitForFunction(() => window.seen.filter((x) => x.s === "你").length > 1);
  await page.click("#lspl");
  assert.equal(await page.locator("#lsm .ls-c.now").count(), 0);
  await page.getByRole("button", { name: "Repeat this line" }).click();
  await seen();
  await page.click("#lspl");
  await page.waitForFunction(() => lsw.ln === 1);
  await page.waitForFunction(() => !document.querySelector("#lsm .ls-c.now"));
  assert.ok(await page.evaluate(() => !!lsNow && document.querySelectorAll(".ls-say")[1].classList.contains("on")), "the line is still marked");
  assert.deepEqual((await seen()).map((x) => x.line), [0, 0, -1]);
  // a tapped word opens beside it
  await page.click("#lspl");
  await one.nth(0).click();
  await page.waitForFunction(() => document.querySelector("#lsm .ls-c.now"));
  await page.locator("#lsm .ls-say .ls-c").nth(1).click();
  assert.match(await page.innerText("#lsf"), /lái/);
  assert.equal(await page.evaluate(() => aud.paused), false, "and the line reads on");
  await page.click("#lsnx");
  assert.deepEqual(errors, []);
  await context.close();
});

test("a long text: the word being said stays in view, unless it was scrolled away by hand", async () => {
  const { page, context, errors } = await open("longtext", true, null, { viewport: { width: 390, height: 600 }, reducedMotion: "reduce" });
  await page.evaluate(() => openLesson("B1L02", "d1"));
  await page.waitForSelector("#lsm h2");
  await page.evaluate(() => {
    const x = ls.l.parts[0].lines[0];
    x.zh = Array(120).fill("你 來").join(" ") + " 。";
    x.w = Array.from({ length: 240 }, (_, i) => 1 + i);
    lsGo(0);
  });
  const mark = (t) => page.evaluate((at) => {
    lsMarkWord(0, at, ls.l.parts[0].lines[0].w);
    const r = document.querySelector("#lsm .ls-c.now").getBoundingClientRect();
    const b = document.getElementById("lsm").getBoundingClientRect();
    return r.top >= b.top && r.bottom <= b.bottom;
  }, t);
  for (let t = 1; t <= 240; t++) {
    assert.ok(await mark(t), "word " + t);
  }
  await page.evaluate(() => { document.getElementById("lsm").scrollTop = 0; });
  assert.equal(await mark(239), false, "scrolled up by hand: it stays there");
  assert.equal(await page.evaluate(() => document.getElementById("lsm").scrollTop), 0);
  assert.deepEqual(errors, []);
  await context.close();
});

test("a dialogue: the pinyin can be hidden beside the English, stays hidden, and a tapped word still shows its own", async () => {
  const { page, context, errors } = await open("nopinyin");
  await go(page, 1);
  const py = page.locator('#lsm [data-k="lsPy"]');
  const above = () => page.locator("#lsm .ls-say .ls-py").count();
  await go(page, 0);
  assert.equal(await py.innerText(), "Hide pinyin");
  assert.ok(await above());
  await py.click();
  assert.equal(await py.innerText(), "Show pinyin");
  assert.equal(await above(), 0);
  assert.equal(await page.evaluate(() => LS.get("lsPy", "1")), "0", "the setting the menu has too");
  await page.locator("#lsm .ls-say .ls-c").first().click();
  assert.match(await page.innerText("#lsf"), /nǐ/);
  await go(page, 0);
  assert.equal(await above(), 0);
  await page.evaluate(() => { LS.set("pyMode", "z"); });
  await py.click();
  assert.ok(await above());
  assert.deepEqual(errors, []);
  await context.close();
});

test("the line of parts runs through the middle of every circle, on a phone and beside the lesson on a computer", async () => {
  const off = (page, box) => page.$$eval(box + " .ls-line .lp-pt", (e) => e.map((b) => {
    const c = b.querySelector(".lp-ci").getBoundingClientRect();
    const l = getComputedStyle(b, "::before");
    return Math.abs(c.left + c.width / 2 - b.getBoundingClientRect().left - parseFloat(l.left) - parseFloat(l.width) / 2);
  }));
  const phone = await open("railphone");
  const wide = await open("railwide", true, undefined, { viewport: { width: 1280, height: 800 } });
  await go(wide.page, 1);
  for (const d of [await off(phone.page, "#lsm"), await off(wide.page, "#lsl")]) {
    assert.ok(d.length === 3 && d.every((x) => x < .6), "off by " + d);
  }
  await phone.context.close();
  await wide.context.close();
});

test("the wide train window on a computer: the train that goes by leaves it, and the view is alive to its right edge", async () => {
  const { page, context, errors } = await open("widewindow", true, undefined, { viewport: { width: 1440, height: 900 } });
  await go(page, 1);
  await page.waitForSelector("#carout .car-s", { state: "attached" });
  const seen = await page.evaluate(async () => {
    await carBy();
    const win = $("carwin").getBoundingClientRect();
    const a = $("carlt").getAnimations()[0];
    a.currentTime = 200;
    const from = $("carlt").getBoundingClientRect().left;
    a.finish();
    return { wide: win.width, waits: from > win.right - 60, gone: $("carlt").getBoundingClientRect().right <= win.left + 1 };
  });
  assert.ok(seen.wide > 900, "wider than one drawing: " + seen.wide);
  assert.deepEqual([seen.waits, seen.gone], [true, true]);
  assert.deepEqual(errors, []);
  await context.close();
});

test("listening: a recording for the set or the question, picture choices, and its words after the answer", async () => {
  const { page, context, errors } = await open("hearer");
  await page.evaluate(() => openLesson("B1L02", "d1"));
  await page.waitForSelector("#lsm h2");
  await go(page, 1);
  assert.equal(await part(page), "聽力");
  await page.locator(".ls-hear").first().click();
  await page.waitForFunction(() => !aud.paused && aud.currentTime >= 3);
  assert.equal((await page.locator(".ls-hear").first().innerText()).trim(), "Stop");
  await page.locator(".ls-hear").first().click();
  const pics = page.locator("#lsm .ls-op");
  assert.equal(await pics.count(), 2);
  assert.equal(await pics.locator("canvas").count(), 2);
  assert.equal(await page.locator(".ls-tx").first().locator(".ls-zh").count(), 0, "its words wait");
  await page.evaluate(() => { ls.l.parts[1].sets[0].items[0].op[0].alt = "right one"; lsDraw(); });
  await page.getByRole("button", { name: "right one" }).click();
  assert.match(await page.locator(".ls-tx").first().innerText(), /來/);
  await page.click("#lsnx");
  const q = page.locator("#lsm");
  await q.locator(".ls-op").first().waitFor();
  assert.deepEqual(await page.$$eval("#lsm .ls-op", (e) => e.map((b) => b.firstChild.textContent)), ["True", "False"]);
  await q.getByText("Show the words").click();
  assert.match(await q.locator(".ls-tx").innerText(), /不/);
  assert.deepEqual(errors, []);
  await context.close();
});

test("no recordings on the server: no listening part, no speed, and the voice says a line", async () => {
  const { page, context, errors } = await open("silent");
  await page.evaluate(() => {
    const v = bpVols();
    delete v.b1a;
    LS.set("books", JSON.stringify(v));
    window.said = [];
    lsSay = (t) => { window.said.push(t); return Promise.resolve(); };
    return openLesson("B1L02", "d1");
  });
  await page.waitForSelector("#lsm h2");
  await go(page, 0);
  assert.equal(await page.locator("#lsn button").count(), 1);
  assert.equal(await page.locator(".ls-spd").count(), 0);
  await page.click("#lspl");
  assert.deepEqual(await page.evaluate(() => window.said), ["你來。"]);
  assert.deepEqual(errors, []);
  await context.close();
});

test("a word the deck writes another way plays that card's recording", async () => {
  const { page, context, errors } = await open("cardname");
  await page.click("#lsnx");
  const src = await page.evaluate(async () => {
    ls.l.words["你"][3] = "你（們）";
    ls.cards.delete("你");
    ls.cards.set("你（們）", { h: "你（們）", a: "x.mp3" });
    urls[ls.did + "|x.mp3"] = "blob:card";
    aud.play = () => Promise.resolve();
    await lsSay("你");
    return aud.src;
  });
  assert.equal(src, "blob:card");
  assert.deepEqual(errors, []);
  await context.close();
});

test("a reading has no speaker line; an official test in a lesson is read aloud and shows its words once answered", async () => {
  const { page, context, errors } = await open("official");
  await page.evaluate(() => openLesson("B1L01", "d1"));
  await page.waitForSelector("#lsm h2");
  await page.evaluate(() => {
    window.stVoice = () => true;
    window.lsSay = (t) => { window.saidNow = t; };
    ls.l.parts.push({ id: "t9", type: "text", zh: "短文", en: "Reading", lines: [{ who: "", zh: "你 來 臺灣 。", en: "Come." }] },
      { id: "c9", type: "sets", zh: "測驗", en: "Test", sets: [
        { en: "Listen", hear: "你 不 來 。", items: [{ id: "c9.1", k: "pick", q: "你 來 。", o: ["False", "True"] }] },
        { en: "Reply", items: [{ id: "c9.2", k: "pick", hear: "你 來 不 來 ？", o: ["不 來", "你"] }] }] });
    lsGo(ls.l.parts.length - 2);
  });
  assert.equal(await page.locator("#lsm .ls-who").count(), 0);
  assert.equal(await page.locator("#lsm .ls-say").count(), 1);
  await page.evaluate(() => lsGo(ls.l.parts.length - 1));
  const box = page.locator("#lsm");
  assert.equal(await box.locator(".ls-tx.on").count(), 0, "not shown before the answer");
  await box.locator(".ls-hear").click();
  assert.equal(await page.evaluate(() => window.saidNow), "你不來。");
  await box.getByRole("button", { name: "False" }).click();
  assert.equal(await box.locator(".ls-tx.on").count(), 1);
  await page.click("#lsnx");
  await box.locator(".ls-hear").click();
  assert.equal(await page.evaluate(() => window.saidNow), "你來不來？");
  assert.deepEqual(errors, []);
  await context.close();
});

test("each speaker of a test dialogue has a voice of their own; with one Chinese voice, a pitch", async () => {
  const { page, context, errors } = await open("official");
  const cast = await page.evaluate(() => {
    const v = (name, lang = "zh-TW") => ({ name, lang, localService: true });
    const by = (vs, said) => lsCast(vs, said).map(x => [x.t, x.v?.name, x.pitch].join(" "));
    const two = ["男：你來。", "女：你不來。", "男：來。"];
    return {
      both: by([v("Microsoft Hanhan"), v("Microsoft Zhiwei"), v("Samantha", "en-US")], two),
      one: by([v("Meijia")], two),
      names: by([v("Hanhan"), v("Zhiwei")], ["A：你來。", "B：你不來。"]),
      plain: by([v("Hanhan"), v("Zhiwei")], "你來。"),
      said: by([v("Hanhan")], ["他說：你來。"]),
    };
  });
  assert.deepEqual(cast, {
    both: ["你來。 Microsoft Zhiwei 1", "你不來。 Microsoft Hanhan 1", "來。 Microsoft Zhiwei 1"],
    one: ["你來。 Meijia 0.7", "你不來。 Meijia 1", "來。 Meijia 0.7"],
    names: ["你來。 Zhiwei 1", "你不來。 Hanhan 1"],
    plain: ["你來。 Hanhan 1"],
    said: ["他說：你來。 Hanhan 1"],
  });
  assert.deepEqual(errors, []);
  await context.close();
});

test("an answer can be recorded and played: it stays on the device, and the microphone is let go", async () => {
  const { page, context, errors } = await open("official");
  await page.evaluate(() => openLesson("B1L01", "d1"));
  await page.waitForSelector("#lsm h2");
  await page.evaluate(() => {
    window.off = 0;
    window.asked = 0;
    /* the whole object, not one method on WebKit's own: that one can be thrown away and made anew, without the method */
    Object.defineProperty(navigator, "mediaDevices", { value: { getUserMedia: async () => {
      if (!window.asked++) {
        throw new DOMException("no", "NotAllowedError");
      }
      return { getTracks: () => [{ stop: () => window.off++ }] };
    } } });
    window.MediaRecorder = class {
      state = "inactive";
      mimeType = "audio/webm";
      start() {
        this.state = "recording";
      }
      stop() {
        this.state = "inactive";
        this.ondataavailable({ data: new Blob(["x"]) });
        this.onstop();
      }
    };
    aud.play = async () => {
      window.played = aud.src;
    };
    ls.l.parts.push({ id: "t9", type: "sets", zh: "口說", en: "Speaking", sets: [{ en: "Say it", items: [{ id: "s9.1", k: "free", rec: 1, q: "你 來 不 來 ？", a: ["你 來 。"] }] }] });
    lsGo(ls.l.parts.length - 1);
  });
  const sent = [];
  page.on("request", (r) => sent.push(r.method() + " " + r.url()));
  const box = page.locator("#lsm .ls-mic");
  await box.getByRole("button", { name: "Record" }).click();
  await page.waitForFunction(() => /microphone is off/.test(document.querySelector(".ls-mic").textContent));
  await box.getByRole("button", { name: "Record" }).click();
  await box.getByRole("button", { name: /Stop 0:0/ }).click();
  assert.equal(await page.evaluate(() => window.off), 1);
  await box.getByRole("button", { name: "Play mine" }).click();
  assert.match(await page.evaluate(() => window.played), /^blob:/);
  // leaving while it records lets the microphone go, and the recording with it
  await box.getByRole("button", { name: /Record again/ }).click();
  await box.getByRole("button", { name: /Stop 0:0/ }).waitFor();
  await page.click("#lsb");
  await page.waitForFunction(() => window.off === 2);
  assert.equal(await page.evaluate(() => lsMine), "");
  // a browser that can't record what the microphone gives lets it go too
  await page.evaluate(() => {
    window.MediaRecorder = class {
      constructor() {
        throw new DOMException("no", "NotSupportedError");
      }
    };
    document.querySelector("#lsm").replaceChildren(lsRecord());
    show_("ls");
  });
  await page.locator("#lsm .ls-mic").getByRole("button", { name: "Record" }).click();
  await page.waitForFunction(() => window.off === 3 && /can’t record here/.test(document.querySelector(".ls-mic").textContent));
  assert.deepEqual(sent.filter((x) => x.startsWith("POST")), []);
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
  assert.deepEqual(checkLesson(LESSON2), []);
  const h = structuredClone(LESSON2);
  h.parts[0].lines[0].au = [1, 5, 4];
  h.parts[1].sets[0].items[0].op.pop();
  h.parts[1].sets[1].items[0].say = ["他 來 。"];
  assert.equal(checkLesson(h).length, 3, "a place that ends before it starts, a choice without its picture, a word in what is said");
  const t = structuredClone(LESSON2);
  t.parts[0].lines[0].w = [.5, .9];
  assert.deepEqual(checkLesson(t), []);
  t.parts[0].lines[0].w = [.5];
  t.parts[0].lines[1].w = [1.9, 1.6];
  assert.equal(checkLesson(t).length, 2, "a word without its time, and times out of order");
  const n = structuredClone(LESSON);
  delete n.parts[0].pic;
  assert.match(checkLesson(n).join(), /^t1: no picture/, "a dialogue without its picture");
  n.parts[0].nopic = 1;
  assert.deepEqual(checkLesson(n), [], "the book has none");
  const p = structuredClone(LESSON);
  p.pics = { red: "UklG" };
  p.parts[2].sets[0].items[1] = { ...p.parts[2].sets[0].items[1], hear: ["男 ： 你 來 。", "女 ： 不 來 。"], pic: { vol: "b1m", page: 1, n: "red", wh: [4, 2], alt: "A box" } };
  p.words["男"] = ["nán", "man", "N"];
  p.words["女"] = ["nǚ", "woman", "N"];
  assert.deepEqual(checkLesson(p), []);
  p.parts[2].sets[0].items[1].hear[1] = "女 ： 他 來 。";
  delete p.pics;
  assert.equal(checkLesson(p).length, 2, "a word in the second turn, and a picture that isn’t there");
  const q = structuredClone(LESSON);
  delete q.parts[2].sets[2].opt;
  q.parts[2].sets[2].vid = "https://example.com/";
  assert.equal(checkLesson(q).length, 2, "a question without an answer that isn't optional, and a video that isn't a YouTube id");
  const dir = await mkdtemp(join(tmpdir(), "zt-les-"));
  assert.deepEqual(lessonVols(dir), {});
  await mkdir(join(dir, "b1"));
  await writeFile(join(dir, "b1", "01.json"), JSON.stringify(LESSON));
  assert.deepEqual(lessonVols(dir).b1m.info, { pages: 1, sections: [{ n: 1, from: 1, to: 1 }] });
  // the books' people: only the ones of this book
  const met = { ...PEOPLE[0], as: ["甲"] };
  await writeFile(join(dir, "people.json"), JSON.stringify([met, PEOPLE[1]]));
  assert.deepEqual(JSON.parse(lessonVols(dir).b1m.pages["001"]).people, [met]);
  await writeFile(join(dir, "people.json"), JSON.stringify([{ ...met, face: [0, 0, 2, 1] }]));
  assert.throws(() => lessonVols(dir), /陳月美/);
  await rm(dir, { recursive: true });
});

test("sandbox: a lesson opens one tap before its end, and again, so the arrival can be watched", async () => {
  const { page, context, errors } = await open("arriver");
  for (let i = 0; i < 2; i++) {
    await page.evaluate(async () => sbxArrive(await dbGet("decks", "d1"), "B1L02"));
    await page.waitForFunction(() => document.querySelector("#ls").dataset.v === "again");
    await page.click("#lsnx");
    assert.equal(await page.getAttribute("#ls", "data-v"), "end");
    assert.equal(await page.innerText("#lsm h2"), "Lesson 2 is done");
    await page.waitForFunction(() => document.querySelector("#carled").textContent.includes("到了"));
  }
  assert.deepEqual(errors, []);
  await context.close();
});

test("sandbox: the lessons follow the words a state says are learned", async () => {
  const { page, context, errors } = await open("stater");
  const fin = (n) => page.evaluate(async (n) => {
    const d = await dbGet("decks", "d1");
    await sbxSetBook(d, n === "all" ? d.cards.length : 0, 0);
    return [!!lsMap("lsFin").B1L02, !!lsMap("lsOk")["b1.l02.t1"]];
  }, n);
  assert.deepEqual(await fin("all"), [true, true]);
  assert.deepEqual(await fin("none"), [false, false]);
  assert.deepEqual(errors, []);
  await context.close();
});
