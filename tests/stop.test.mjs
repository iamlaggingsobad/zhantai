/* Stops that aren't lessons (src/stop.ts) and long lessons over two stops: every station of the six books' lines has
   something to do. The book's lesson and test here are made up, never the book's own. */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { serveApp, openApp, closeBrowser, fixture, seed, PHONE } from "./helpers/app.mjs";
import { startApi } from "./helpers/api.mjs";
import { checkLesson } from "../scripts/books/lessons.mjs";

const words = { 你: ["nǐ", "you", "N"], 來: ["lái", "to come", "V"], 是: ["shì", "to be", "Vst"], 不: ["bù", "not", "Adv"] };
const set = (en, items, x = {}) => ({ en, ...x, items });
const TEST = {
  v: 1, book: 1, n: 4, to: 5, zh: "測驗", en: "Test", words,
  parts: [{ id: "t4.l", type: "sets", zh: "聽力", en: "Listening", sets: [
    set("Listen: true or false?", [{ id: "t4.l.1", k: "pick", q: "你 來 。", o: ["True", "False"] }], { hear: "你 來 。" }),
    set("Write the pinyin", [{ id: "t4.l.2", k: "type", q: "你 來 。", a: ["你 來"], py: 1 }]),
    set("Put the words in order", [{ id: "t4.l.3", k: "order", a: ["你 不 來"], end: "。" }]),
    set("Read", [{ id: "t4.l.4", k: "pick", q: "是 ＿＿", o: ["你", "不"] }, { id: "t4.l.5", k: "pick", q: "不 ＿＿", o: ["來", "你"] }], { read: "你 是 你 。" })] },
  // as in the real ones: a picture that comes with the test, and an answer to say aloud
  { id: "t4.s", type: "sets", zh: "口說", en: "Speaking", sets: [
    set("Say it", [{ id: "t4.s.1", k: "free", rec: 1, q: "你 來 不 來 ？", a: ["你 來 。", "你 不 來 。"], own: 1, pic: { vol: "b1m", page: 104, n: "red", wh: [40, 20], alt: "A red box" } }])] }],
  pics: { red: "UklGRkYAAABXRUJQVlA4IDoAAAAwAwCdASooABQAPzmaxVuvKyekJWgB4CcJZwDLpA8KmggAAP7i4LjCaSdH+j/1P+2KcTTLi1FyAAAA" },
};
const it = (id) => ({ id, k: "pick", q: "你 來 。", o: ["來", "不"] });
const LONG = {
  v: 1, book: 1, n: 6, zh: "測試", en: "Long", words,
  parts: [
    ...[1, 2, 3].flatMap((n) => [{ id: "l6.t" + n, type: "text", zh: "對話", en: "Dialogue " + n, lines: [{ who: "甲", zh: "你 來 。", en: "Come." }] }, { id: "l6.v" + n, type: "vocab", zh: "生詞", en: "Words " + n, words: ["你"] }]),
    { id: "l6.g", type: "sets", zh: "文法", en: "Grammar", sets: [set("First", [it("l6.g.1")], { half: 1 }), set("Second", [it("l6.g.2")])] },
    { id: "l6.w", type: "sets", zh: "練習", en: "Practice", sets: [set("Work", [it("l6.w.1")])] }],
};

let app, api, cards;
before(async () => {
  app = await serveApp();
  api = await startApi(app.url);
  cards = await fixture("cards.json");
  const info = { pages: 2, sections: [{ n: 6, from: 6, to: 6 }, { n: 104, from: 104, to: 104 }] };
  for (const [k, l] of [["006", LONG], ["104", TEST]]) {
    api.execBooks("INSERT INTO page_parts VALUES (?, 0, ?)", "b1m/" + k, Buffer.from(JSON.stringify(l)).toString("base64"));
  }
  api.execBooks("INSERT INTO volumes VALUES ('b1m', 'aaa', ?)", JSON.stringify(info));
});
after(async () => {
  await closeBrowser();
  await api.close();
  await app.close();
});

async function open(books, local = {}) {
  const o = await openApp(app, books ? { cloud: { api: api.url, googleClientId: api.clientId }, device: PHONE } : { device: PHONE });
  await seed(o.page, { cards, local: { si: "0", ob: "1", ...local } });
  if (books) {
    await o.page.evaluate((c) => onGoogle({ credential: c }), await api.googleToken(books));
    api.exec("UPDATE users SET books_at = 1 WHERE email = ?", books + "@example.com");
    await o.page.evaluate(() => { bpTried = ""; return bpSync(); });
  }
  return o;
}
const stop = async (page, code) => {
  await page.evaluate((c) => openStop(c, "d1"), code);
  await page.waitForSelector("#lsnx", { state: "visible" });
};
/** answers what is on screen, right or not */
const answer = (page, ok = true) => page.evaluate((right) => {
  const q = st.qs[st.at].it;
  const box = document.querySelector("#ls .ls-i");
  if (q.k === "pick") {
    const n = [...box.querySelectorAll(".ls-op")];
    const plain = (t) => t.replace(/\s/g, "");
    const want = document.createElement("span");
    want.append(q.py ? pyNode(q.o[0]) : lsZh(q.o[0], false));
    n.find((b) => (plain(b.textContent) === plain(want.textContent)) === right).click();
  } else if (q.k === "order") {
    for (const w of right ? q.a[0].split(" ") : q.a[0].split(" ").reverse()) {
      [...box.querySelectorAll(".ls-o .ls-op")].find((b) => b.dataset.w === w).click();
    }
  } else {
    box.querySelector("input").value = right ? q.py ? "nǐ lái" : q.a[0] : "錯";
    box.querySelector(".ls-o .btn2").click();
  }
}, ok);

test("every station of the Red line has a stop, each lesson once or in two halves, each stamp once", async () => {
  const { page, context, errors } = await open();
  const r = await page.evaluate(() => {
    const ps = lineStops(0);
    const d = { id: "x", name: "ACICC_Book1", cards: Array.from({ length: 15 }, (_, i) => Array.from({ length: 40 }, () => ({ h: "字", g: "B1L" + String(i + 1).padStart(2, "0") }))).flat() };
    const s = lineStamps(d, { c: {} });
    return { bare: ps.filter((p) => !p.plan).map((p) => p.code), les: ps.filter((p) => p.lesson).map((p) => p.lesson), ids: s.map((o) => o.id), words: s.reduce((a, o) => a + (o.prog?.n || 0), 0), first: METRO_BOOKS[0].stations.map((x) => ps.find((p) => p.st === x).lesson) };
  });
  assert.deepEqual(r.bare, []);
  assert.deepEqual(r.les, [1, 2, 3, 4, 5, 6, 6, 7, 7, 8, 9, 10, 11, 12, 12, 13, 13, 14, 14, 15, 15]);
  assert.deepEqual(r.first, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
  assert.equal(r.ids.length, 29);
  assert.equal(new Set(r.ids).size, 29);
  assert.equal(r.words, 600, "the halves share out all the words");
  assert.deepEqual(errors, []);
  await context.close();
});

test("every station of the Green line has a stop too: each lesson, Lesson 13 in halves, a review with Book 1 where the lines meet", async () => {
  const { page, context, errors } = await open();
  const r = await page.evaluate(() => {
    const ps = lineStops(1);
    const d = { id: "x", name: "ACICC_Book2", cards: Array.from({ length: 15 }, (_, i) => Array.from({ length: 44 }, () => ({ h: "字", g: "B2L" + String(i + 1).padStart(2, "0") }))).flat() };
    const s = lineStamps(d, { c: {} });
    return { bare: ps.filter((p) => !p.plan).map((p) => p.code), les: ps.filter((p) => p.lesson).map((p) => p.lesson), ids: s.map((o) => o.id), words: s.reduce((a, o) => a + (o.prog?.n || 0), 0), first: METRO_BOOKS[1].stations.map((x) => ps.find((p) => p.st === x).lesson), says: ps.filter((p) => p.plan.k !== "les").map((p) => p.code + " " + stopSpan(p.plan)) };
  });
  assert.deepEqual(r.bare, []);
  assert.deepEqual(r.les, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 13, 14, 15]);
  assert.deepEqual(r.first, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
  assert.equal(new Set(r.ids).size, 20);
  assert.equal(r.words, 660);
  assert.deepEqual(r.says, ["G03A Listening", "G05 Lessons 1–4", "G10 Book 1, Lessons 1–8", "G19 The whole book"]);
  assert.deepEqual(errors, []);
  await context.close();
});

test("every station of the Blue line has a stop too: six lessons in halves, reviews, one with Books 1 and 2", async () => {
  const { page, context, errors } = await open();
  const r = await page.evaluate(() => {
    const ps = lineStops(2);
    const size = [56, 56, 74, 64, 68, 65, 75, 85, 70, 68, 85, 84];
    const d = { id: "x", name: "ACICC_Book3", cards: size.flatMap((n, i) => Array.from({ length: n }, () => ({ h: "字", g: "B3L" + String(i + 1).padStart(2, "0") }))) };
    const s = lineStamps(d, { c: {} });
    return { bare: ps.filter((p) => !p.plan).map((p) => p.code), les: ps.filter((p) => p.lesson).map((p) => p.lesson), ids: s.map((o) => o.id), words: s.reduce((a, o) => a + (o.prog?.n || 0), 0), first: METRO_BOOKS[2].stations.map((x) => ps.find((p) => p.st === x).lesson), says: ps.filter((p) => p.plan.k !== "les").map((p) => p.code + " " + stopSpan(p.plan)) };
  });
  assert.deepEqual(r.bare, []);
  assert.deepEqual(r.les, [1, 2, 3, 3, 4, 5, 5, 6, 6, 7, 8, 9, 10, 10, 11, 11, 12, 12]);
  assert.deepEqual(r.first, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  assert.equal(new Set(r.ids).size, 23);
  assert.equal(r.words, 850);
  assert.deepEqual(r.says, ["BL19 Lessons 1–3", "BL12 Books 1 and 2, Lessons 1–7", "BL09 Lessons 7–9", "BL04 Lessons 10–11", "BL01 The whole book"]);
  assert.deepEqual(errors, []);
  await context.close();
});

test("every station of the Orange line has a stop too: four lessons in halves, five side trips on the branch, reviews with Books 1 to 3", async () => {
  const { page, context, errors } = await open();
  const r = await page.evaluate(() => {
    const ps = lineStops(3);
    const size = Array(12).fill(70);
    const d = { id: "x", name: "ACICC_Book4", cards: size.flatMap((n, i) => Array.from({ length: n }, () => ({ h: "字", g: "B4L" + String(i + 1).padStart(2, "0") }))) };
    const s = lineStamps(d, { c: {} });
    return { bare: ps.filter((p) => !p.plan).map((p) => p.code), les: ps.filter((p) => p.lesson).map((p) => p.lesson), ids: s.map((o) => o.id), words: s.reduce((a, o) => a + (o.prog?.n || 0), 0), first: METRO_BOOKS[3].stations.map((x) => ps.find((p) => p.st === x).lesson), says: ps.filter((p) => p.plan.k !== "les").map((p) => p.code + " " + stopSpan(p.plan)) };
  });
  assert.deepEqual(r.bare, []);
  assert.deepEqual(r.les, [1, 2, 3, 3, 4, 5, 5, 6, 7, 8, 8, 9, 10, 11, 12, 12]);
  assert.deepEqual(r.first, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  assert.equal(new Set(r.ids).size, 26);
  assert.equal(r.words, 840);
  assert.deepEqual(r.says, ["O17 Lessons 1–3", "O50 Listening", "O51 Tones", "O52 Listening", "O53 Tones", "O54 Listening", "O11 Book 1, Lessons 1–7", "O08 Books 2 and 3, Lessons 1–8", "O04 Lessons 9–11", "O01 The whole book"]);
  assert.deepEqual(errors, []);
  await context.close();
});

test("every station of the Yellow line has a stop too: ten lessons, and reviews with Books 2 to 4 from its first station on", async () => {
  const { page, context, errors } = await open();
  const r = await page.evaluate(() => {
    const ps = lineStops(4);
    const d = { id: "x", name: "ACICC_Book5", cards: Array.from({ length: 700 }, (_, i) => ({ h: "字", g: "B5L" + String(1 + Math.floor(i / 70)).padStart(2, "0") })) };
    const s = lineStamps(d, { c: {} });
    return { bare: ps.filter((p) => !p.plan).map((p) => p.code), les: ps.map((p) => p.lesson).filter(Boolean), ids: s.map((o) => o.id), words: s.reduce((a, o) => a + (o.prog?.n || 0), 0), first: METRO_BOOKS[4].stations.map((x) => ps.find((p) => p.st === x).lesson), says: ps.filter((p) => p.plan.k !== "les").map((p) => p.code + " " + stopSpan(p.plan)) };
  });
  const ten = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  assert.deepEqual(r.bare, []);
  assert.deepEqual(r.les, ten);
  assert.deepEqual(r.first, ten);
  assert.equal(new Set(r.ids).size, 14);
  assert.equal(r.words, 700);
  assert.deepEqual(r.says, ["Y07 Book 2", "Y11 Book 4, Lessons 1–3", "Y16 Book 3, Lessons 1–7", "Y20 The whole book"]);
  assert.deepEqual(errors, []);
  await context.close();
});

test("every station of the Brown line has a stop too: ten lessons, nine of them over two stations, and reviews with Books 1 to 3", async () => {
  const { page, context, errors } = await open();
  const r = await page.evaluate(() => {
    const ps = lineStops(5);
    const d = { id: "x", name: "ACICC_Book6", cards: Array.from({ length: 1000 }, (_, i) => ({ h: "字", g: "B6L" + String(1 + Math.floor(i / 100)).padStart(2, "0") })) };
    const s = lineStamps(d, { c: {} });
    return { bare: ps.filter((p) => !p.plan).map((p) => p.code), les: ps.map((p) => p.lesson).filter(Boolean), halves: ps.filter((p) => p.plan.half).map((p) => p.lesson + "/" + p.plan.half), ids: s.map((o) => o.id), words: s.reduce((a, o) => a + (o.prog?.n || 0), 0), first: METRO_BOOKS[5].stations.map((x) => ps.find((p) => p.st === x).lesson), says: ps.filter((p) => p.plan.k !== "les").map((p) => p.code + " " + stopSpan(p.plan)) };
  });
  const ten = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], long = ten.filter((n) => n !== 7);
  assert.deepEqual(r.bare, []);
  assert.deepEqual([...new Set(r.les)], ten);
  assert.deepEqual(r.halves, long.flatMap((n) => [n + "/1", n + "/2"]));
  assert.deepEqual(r.first, ten);
  assert.equal(new Set(r.ids).size, 24);
  assert.equal(r.words, 1000);
  assert.deepEqual(r.says, ["BR24 Book 3", "BR11 Book 2, Lessons 1–6", "BR09 Book 1, Lessons 1–7", "BR02 Lessons 7–10", "BR01 The whole book"]);
  assert.deepEqual(errors, []);
  await context.close();
});

test("Book 2: a listening side trip, and a review that mixes in Book 1's words", async () => {
  const { page, context, errors } = await open();
  await page.evaluate(async () => {
    const d = await dbGet("decks", "d1");
    // Book 2 made of Book 1's cards with other characters, so each word says which book it is from
    const cards = d.cards.filter((c) => c.p && !c.nm).slice(0, 240).map((c, i) => ({ ...c, h: c.h + "二", e: "two " + i, g: "B2L0" + (i % 8 + 1) }));
    await dbPut("decks", { id: "d2", name: "ACICC_Book2", cards });
  });
  const go = async (code) => {
    await page.evaluate((c) => openStop(c, "d2"), code);
    await page.waitForFunction((c) => st?.code === c, code);
    return page.evaluate(() => st.qs.map((q) => ({ ask: q.ask, hear: q.hear, w: q.it.k === "pick" && q.it.q && !/[a-z]/.test(q.it.q) ? q.it.q : q.hear || (q.it.o || q.it.a)[0], n: new Set(q.it.o).size })));
  };
  const side = await go("G03A");
  assert.equal(side.length, 12);
  assert.ok(side.every((q) => q.ask === "Which word do you hear?" && q.hear && q.n === 4));
  const mix = await go("G10");
  assert.equal(mix.length, 15);
  assert.equal(mix.filter((q) => q.w.endsWith("二")).length, 5, JSON.stringify(mix.map((q) => q.w)));
  assert.match(await page.innerText(".ls-h"), /1 \/ 15[\s\S]*中正紀念堂[\s\S]*複習\s*Review/);
  assert.deepEqual(errors, []);
  await context.close();
});

test("a lesson stamped before it had two stops stamps both, on the same day, and isn't news; half its words stamp the first", async () => {
  const { page, context, errors } = await open();
  const r = await page.evaluate(async () => {
    LS.set("stamps", JSON.stringify({ first: "2026-12-01", "L:ACICC_Book1:B1L06": "2026-12-01" }));
    const nw = await checkStamps();
    const had = stampsGot();
    LS.set("stamps", "{}");
    const d = await dbGet("decks", "d1");
    const mine = d.cards.flatMap((c, i) => c.g === "B1L06" ? [i] : []);
    const n = lineStamps(d, { c: {} }).find((o) => o.code === "R21").prog.n;
    const p = { c: Object.fromEntries(mine.slice(0, n).map((i) => [i, { b: 3 }])) };
    const at = metroStop("B1L06").code;
    const ok = lineStamps(d, p).filter((o) => o.num === 6).map((o) => o.ok);
    award("S:R21");
    return { news: nw.map((o) => o.id), a: had["S:R21"], b: had["L:ACICC_Book1:B1L06"], ok, at, then: metroStop("B1L06").code };
  });
  assert.equal(r.news.includes("S:R21"), false);
  assert.equal(r.a, "2026-12-01");
  assert.equal(r.b, "2026-12-01");
  assert.deepEqual(r.ok, [true, false]);
  assert.deepEqual([r.at, r.then], ["R21", "R20"]);
  assert.deepEqual(errors, []);
  await context.close();
});

test("without the books, a review asks the deck's own words; 80% stamps it, less doesn't; a wrong first try counts", async () => {
  const { page, context, errors } = await open();
  await stop(page, "R25");
  // the answers stand one per row, all the same width
  const box = await page.evaluate(() => [...document.querySelectorAll("#lsm .ls-pk .ls-op")].map((b) => b.getBoundingClientRect()).map((b) => [b.top, b.width]));
  assert.equal(box.length, 4);
  assert.equal(new Set(box.map((b) => b[0])).size, 4, "one per row");
  assert.equal(new Set(box.map((b) => b[1])).size, 1, "as wide as each other");
  const n = await page.evaluate(() => st.qs.length);
  assert.equal(n, 15);
  assert.match(await page.innerText(".ls-h"), /1 \/ 15[\s\S]*關渡[\s\S]*複習\s*Review/);
  assert.ok(await page.evaluate(() => st.qs.every((q) => q.it.k !== "pick" || q.it.o.length === 4)));
  await page.click("#lsnx"); // skipped: not right
  for (let i = 1; i < n; i++) {
    if (i <= 3) {
      await answer(page, false);
    }
    await answer(page);
    await page.click("#lsnx");
  }
  assert.match(await page.innerText("#lsm"), /Not yet\s+11 of 15 right first try\. 12 stamps it/);
  assert.equal(await page.locator(".ls-again").count(), 4);
  assert.equal(await page.evaluate(() => stampsGot()["S:R25"]), undefined);
  await page.click(".ls-q");
  await page.waitForFunction(() => st.at === 0 && !st.end);
  for (let i = 0; i < n; i++) {
    await answer(page);
    await page.click("#lsnx");
  }
  assert.match(await page.innerText("#lsm"), /Stamped\s+15 of 15/);
  assert.ok(await page.evaluate(() => stampsGot()["S:R25"]));
  await page.click("#lsnx");
  await page.evaluate(() => openBook("ACICC_Book1"));
  assert.doesNotMatch(await page.locator("#bkb .bkcell").nth(3).getAttribute("class"), / no\b/);
  assert.deepEqual(errors, []);
  await context.close();
});

test("the side trip: the tones first, then words with four spellings", async () => {
  const { page, context, errors } = await open();
  await page.evaluate(() => trip());
  await page.evaluate(() => openStation("xinbeitou", 0));
  assert.match(await page.innerText("#tpan"), /to pass[\s\S]*支線[\s\S]*Start the tone practice/);
  // a press the moment the panel is drawn counts as the second of a double click
  await page.waitForTimeout(400);
  await page.click("#tpan .tp-go");
  await page.waitForSelector("#lsnx", { state: "visible" });
  assert.match(await page.innerText("#lsm"), /Four tones[\s\S]*Tones that change/);
  await page.click("#lsnx");
  assert.equal(await page.innerText("#lsct"), "1 / 12");
  assert.match(await page.innerText("#lsm"), /Which tones are right\?/);
  await answer(page, false);
  assert.match(await page.innerText(".ls-fb"), /Not this one/);
  await answer(page);
  assert.equal(await page.evaluate(() => st.miss.length), 1);
  await page.evaluate(() => appBack());
  assert.equal(await page.isVisible("#trip"), true);
  assert.deepEqual(errors, []);
  await context.close();
});

test("with the books, a review is the official test; it goes on where it was left; words heard show once answered", async () => {
  const { page, context, errors } = await open("reader");
  assert.deepEqual(checkLesson(TEST), []);
  await stop(page, "R22");
  assert.equal(await page.evaluate(() => st.qs.length), 6);
  await answer(page);
  assert.equal(await page.isVisible(".ls-said"), true);
  await page.click("#lsnx");
  const inp = page.locator("#ls .ls-in");
  await inp.fill("你來");
  await inp.press("Enter");
  assert.match(await page.innerText(".ls-fb"), /needs pinyin/);
  assert.equal(await page.evaluate(() => st.said), false, "not counted");
  await page.click("#lsb");
  await stop(page, "R22");
  assert.equal(await page.innerText("#lsct"), "2 / 6");
  for (let i = 1; i < 5; i++) {
    await answer(page, i !== 3);
    await page.click("#lsnx");
  }
  await page.waitForFunction(() => document.querySelector("#ls canvas.ls-pic")?.getContext("2d").getImageData(20, 10, 1, 1).data[0] > 150);
  assert.equal(await page.locator("#ls input, #ls textarea").count(), 0, "nothing to type: it is said");
  await page.getByRole("button", { name: "Show an answer" }).click();
  assert.match((await page.innerText("#ls .ls-i")).replace(/\s/g, ""), /你lái來。.*bù不lái來。/);
  await page.click("#lsnx");
  assert.match(await page.innerText("#lsm"), /Stamped\s+4 of 5/, "saying it doesn’t count");
  assert.match(await page.innerText("#lsm"), /don’t count/);
  assert.deepEqual(await page.evaluate(async () => { const l = await dbGet("log", today()); return [l.n, l.ok]; }), [5, 4], "the graded first tries are the day's answers");
  assert.deepEqual(errors, []);
  await context.close();
});

test("a test left after a wrong answer counts it: it goes on with the next question, or shows the result after the last", async () => {
  const { page, context, errors } = await open("leaver");
  await stop(page, "R22");
  await answer(page, false);
  await page.click("#lsb");
  await stop(page, "R22");
  assert.equal(await page.innerText("#lsct"), "2 / 6");
  assert.deepEqual(await page.evaluate(() => st.miss), [0]);
  for (let i = 1; i < 5; i++) {
    await answer(page);
    await page.click("#lsnx");
  }
  await page.getByRole("button", { name: "Show an answer" }).click();
  await page.click("#lsb");
  await stop(page, "R22");
  assert.match(await page.innerText("#lsm"), /4 of 5/);
  assert.equal(await page.innerText("#lsnx"), "Done");
  assert.deepEqual(errors, []);
  await context.close();
});

test("a test left half way is still there after another stop's test, and one kept by an older version is too", async () => {
  const { page, context, errors } = await open("");
  // left by the version that kept only one: Lesson 1's review, one answered
  await stop(page, "R22");
  await answer(page);
  await page.click("#lsnx");
  const q = await page.evaluate(() => { LS.set("stAt", JSON.stringify(st)); return st.qs[1].it.q; });
  await page.click("#lsb");

  await stop(page, "R22A");
  await page.click("#lsnx");
  await answer(page, false);
  await page.click("#lsb");
  await stop(page, "R22");
  assert.equal(await page.evaluate(() => st.at), 1, "goes on at its second question");
  assert.equal(await page.evaluate(() => st.qs[st.at].it.q), q, "the same questions");
  await page.click("#lsb");
  await stop(page, "R22A");
  assert.equal(await page.evaluate(() => st.at), 1);
  assert.deepEqual(await page.evaluate(() => st.miss), [0], "with its wrong answer");

  // finished: only that one is forgotten
  await page.evaluate(() => stDone());
  assert.deepEqual(await page.evaluate(() => Object.keys(stLeft())), ["R22"]);
  // ten at most, the oldest goes
  await page.evaluate(() => { for (let i = 0; i < 12; i++) { st = { ...st, code: "T" + i, end: false, at: 1 }; stKeep(); } });
  assert.deepEqual(await page.evaluate(() => Object.keys(stLeft())), Array.from({ length: 10 }, (_, i) => "T" + (i + 2)));
  assert.deepEqual(errors, []);
  await context.close();
});

test("a long lesson opens by its half: its dialogue, words and grammar; the practice comes with the second", async () => {
  const { page, context, errors } = await open("halves");
  const parts = async (half) => {
    await page.evaluate((h) => openLesson("B1L06", "d1", h), half);
    await page.waitForSelector("#lsm h2");
    return page.evaluate(() => [ls.stop?.code, ...ls.l.parts.map((p) => p.id.slice(3) + (p.sets ? p.sets.map((s) => s.en).join() : ""))]);
  };
  assert.deepEqual(await parts(1), ["R21", "t1", "v1", "gFirst"]);
  assert.deepEqual(await parts(2), ["R20", "t2", "v2", "t3", "v3", "gSecond", "wWork"]);
  assert.equal((await parts()).length, 9);
  assert.deepEqual(errors, []);
  await context.close();
});
