/* Home's ride (src/ride.ts): the lesson first, then the reviews due, in the pieces of the day's plan (src/day.ts); what is done after.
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
/** the made-up lesson as number n, with its own ids */
const lesson = (n) => {
  const l = JSON.parse(JSON.stringify({ ...LESSON, n, en: "Test lesson " + n }).replaceAll("b1.l01.", `b1.l0${n}.`).replaceAll("w.1", `w${n}.1`));
  // its word lists are its own cards'
  const ws = cards.filter((c) => c.g === "B1L0" + n);
  if (n > 1 && ws.length) {
    Object.assign(l.words, Object.fromEntries(ws.map((c) => [c.h, [c.p, c.e, "N"]])));
    [l.parts[1].words, l.parts[3].words] = [ws.slice(0, 2), ws.slice(2)].map((x) => x.map((c) => c.h));
  }
  return l;
};
/** Home with lessons 1 to n open, and the words each one has done typed or not (h) */
async function many(n, h = {}, local = {}) {
  const o = await open(h, local);
  await o.page.evaluate((ls_) => {
    window.bpVols = () => ({ b1m: { rev: "a", pages: ls_.length, sections: ls_.map((l) => ({ n: l.n, from: l.n, to: l.n })) } });
    window.lsPage = async (_, k) => new Blob([JSON.stringify(ls_.find((l) => l.n === k))]);
    return home();
  }, Array.from({ length: n }, (_, i) => lesson(i + 1)));
  return o;
}
const parts = (n, ...ids) => Object.fromEntries(ids.map((x) => [`b1.l0${n}.${x}`, 1]));
/** what Depart says it opens, and the first stop */
const says = async (page) => [await page.innerText("#allbtn"), (await stops(page))[0]];
const why = (page) => page.evaluate(() => $("rdwhy").classList.contains("hid") ? "" : $("rdwhy").textContent.trim());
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
  [cur, ...queue].forEach((x) => dayAns(x.i, true));
  right = total = n;
  queue = [];
  checked = false;
  next();
}, OK);

/** the end of a ride or of practice is shown */
const ended = (page) => page.waitForFunction(() => cur_() === "ls" && ls.end && $("lsm").querySelector(".ls-el"));

/* a first day is five minutes of lesson: here Words 1 and Dialogue 1 */
const FIRST = ["生詞一 Words 1", "對話一 Dialogue 1"];
test("Depart opens today's pieces of the lesson, then the reviews; then today is done, and one more piece is there to take", async () => {
  const { page, errors } = await open({ 3: DUE });
  assert.deepEqual(await stops(page), [...FIRST, "複習 Reviews"]);
  assert.match(await page.innerText("#tkln"), /歡迎你來臺灣！\s+Lesson 1/);
  assert.equal(await page.innerText("#allbtn"), "Depart · Words 1");
  await page.click("#allbtn");
  await page.waitForSelector("#lsm h2");
  assert.equal(await page.getAttribute("#lsn [aria-current]", "aria-label"), "1. 生詞一 Words 1");
  assert.equal(await page.innerText("#lsnx"), "Next word");
  await page.evaluate(() => lsPast());
  assert.match(await page.innerText("#lsm"), /Words 1 is done完成\s+These 2 come back tomorrow\. You won’t meet them as new words again\./);
  assert.deepEqual(await page.$$eval("#lsm .ls-tile", (e) => e.length), 2, "its words, to hear again");
  assert.equal(await page.innerText("#lsnx"), "Next: Dialogue 1");
  assert.equal(await page.innerText("#lsq"), "Stop for today");
  await page.click("#lsnx");
  assert.equal(await page.getAttribute("#lsn [aria-current]", "aria-label"), "2. 對話一 Dialogue 1");
  await page.evaluate(() => lsPast());
  assert.match(await page.innerText("#lsm"), /Today’s lesson is done\s+1 word is due, about 1 min\./);
  assert.equal(await page.innerText("#lsnx"), "Next: 1 review");
  await page.click("#lsnx");
  await page.waitForFunction(() => cur_() === "quiz" && cur);
  assert.deepEqual(await page.evaluate(() => [cur, ...queue].map((x) => x.i)), [3], "the word due");
  await finish(page);
  await ended(page);
  assert.match(await page.innerText("#lsm"), /終點 Done for today\s*\d+ min\s+2 new words, 1 dialogue\s+Lesson 1: 2 of 5 stops done\s+1 of 1 words kept\s+Every one, first try/);
  await page.waitForFunction(() => /Tomorrow: Words 2/.test($("lsm").textContent));
  assert.equal(await page.innerText("#lsq"), "One more piece");
  await page.click("#lsnx");
  await page.waitForSelector("#tdx");
  await page.waitForFunction(() => /Tomorrow/.test($("tdw").textContent));
  assert.match(await page.innerText("#tdw"), /Done for today\s+2 new words, 1 dialogue, 1 review\.\s+Tomorrow: Words 2/);
  assert.equal(await page.isVisible("#allbtn"), false);
  assert.equal(await page.innerText("#tdx"), "One more piece");
  await page.click("#tdx");
  await page.waitForFunction(() => cur_() === "ls" && ls.l);
  assert.equal(await page.getAttribute("#lsn [aria-current]", "aria-label"), "3. 生詞二 Words 2");
  assert.deepEqual(errors, []);
});

test("a stop tapped on Home is ridden first; the ones before it come after, and a done one is only looked at", async () => {
  const { page, errors } = await open({ 3: DUE });
  await page.click(".rl-rv button");
  await page.waitForFunction(() => cur_() === "quiz" && cur);
  await finish(page);
  await ended(page);
  assert.equal(await page.innerText("#lsnx"), "Next: Words 1");
  await page.click("#lsnx");
  await page.waitForFunction(() => cur_() === "ls" && ls.l && lsw.v === "part");
  await page.evaluate(() => lsPast());
  await page.click("#lsq");
  await ended(page);
  assert.match(await page.innerText("#lsm"), /A short one[\s\S]*2 new words\s+Lesson 1: 1 of 5 stops done[\s\S]*Dialogue 1 is next/, "left early: what it came to");
  assert.equal(await page.innerText("#lsq"), "Go on: Dialogue 1");
  await page.click("#lsnx");
  await page.waitForFunction(() => cur_() === "home" && !ride?.on && $("tdl").querySelectorAll(".dn").length === 2);
  assert.deepEqual(await page.$$eval("#tdl .dn .rl-m", (e) => e.map((x) => x.textContent)), ["Done", "Done"]);
  await page.click("#tdl button");
  await page.waitForFunction(() => cur_() === "ls" && ls.l);
  assert.deepEqual(await page.evaluate(() => [ls.at, ride.on]), [1, false]);
  assert.deepEqual(errors, []);
});

test("nothing due: the lesson's pieces, then the ride arrives", async () => {
  const { page, errors } = await open({}, { ln: "0" });
  assert.deepEqual(await stops(page), FIRST);
  await page.click("#allbtn");
  await page.waitForSelector("#lsm h2");
  await page.evaluate(() => lsPast());
  await page.click("#lsnx");
  await page.evaluate(() => lsPast());
  await ended(page);
  assert.match(await page.innerText("#lsm"), /Done for today/, "nothing else to ride: straight to its end");
  await page.click("#lsnx");
  await page.waitForSelector("#tdx");
  assert.match(await page.innerText("#tdw"), /Done for today/);
  assert.deepEqual(errors, []);
});

test("the end of a lesson: the reviews, the stamp, and the next lesson for one more piece", async () => {
  const got = { ...parts(1, "v1", "t1", "v2", "t2"), "w1.1": 1 };
  const { page, errors } = await many(2, { 3: DUE }, { lsOk: JSON.stringify({ ...got, "w1.1": undefined }) });
  assert.deepEqual(await says(page), ["Depart · Practice", "練習 Practice"]);
  await page.click("#allbtn");
  await page.waitForSelector("#lsm h2");
  await page.evaluate(() => {
    lsMark("w1.1");
    lsPast();
  });
  // its two dialogues once more, without pinyin or English, then the stamp
  for (const zh of ["你來。", "是你。"]) {
    assert.match(await page.innerText("#lsm"), /Once more, now without pinyin or English/);
    assert.equal((await page.$eval("#lsm .ls-zh", (e) => e.textContent)).replace(/\s/g, ""), zh);
    await page.click("#lsnx");
  }
  assert.match(await page.innerText("#lsm"), /Lesson 1 is done/);
  assert.equal(await page.innerText("#lsnx"), "Next: 1 review");
  assert.equal(await page.innerText("#lsq"), "Stop for today");
  await page.click("#lsnx");
  await page.waitForFunction(() => cur_() === "quiz" && cur);
  await finish(page);
  await ended(page);
  assert.match(await page.innerText("#lsm"), /Lesson 1 is done/);
  assert.equal(await page.locator("#lsm .ls-st .scell").count(), 1, "the station's new stamp");
  await page.click("#lsnx");
  await page.waitForSelector("#tdx");
  assert.ok(await page.evaluate(() => stampsGot()["L:ACICC_Book1:B1L01"]), "its station is stamped");
  assert.match(await page.innerText("#tkln"), /Lesson 2/, "a finished lesson moves Home on");
  await page.click("#tdx");
  await page.waitForFunction(() => ls.g === "B1L02" && ls.l);
  assert.deepEqual(errors, []);
});

test("a lesson opened from its station offers the reviews after a part too", async () => {
  const { page, errors } = await open({ 3: DUE });
  await page.evaluate(() => openDeck("d1").then(() => openLesson("B1L01", "d1")));
  await page.waitForFunction(() => ls.l && lsw.due.length);
  await page.click("#lsnx");
  await page.evaluate(() => lsPast());
  assert.equal(await page.innerText("#lsnx"), "Next: 1 review");
  await page.click("#lsnx");
  await page.waitForFunction(() => cur_() === "quiz" && cur);
  await finish(page);
  await ended(page);
  assert.equal(await page.innerText("#lsnx"), "Home");
  assert.deepEqual(errors, []);
});

test("leaving midway: back Home, with the ride where you stopped", async () => {
  const { page, errors } = await open();
  assert.deepEqual(await stops(page), FIRST, "nothing due: no stop for it");
  assert.equal(await page.innerText("#tdrv"), "No reviews due now.", "but Home says so");
  await page.click("#allbtn");
  await page.waitForSelector("#lsm h2");
  await page.click("#lsnx");
  await page.click("#lsb");
  await page.waitForFunction(() => cur_() === "home");
  await page.waitForFunction(() => !ride?.on && ride?.stops.length);
  assert.match(await page.textContent("#tdl li:first-child small"), /^2 words$/);
  await page.click("#allbtn");
  await page.waitForSelector("#lsm h2");
  assert.equal(await page.evaluate(() => lsw.s), 1, "at the same word");
  /* another part picked by hand: today's own piece of the ride when it is one, else just that part */
  await page.click("#lsn button:nth-child(2)");
  assert.equal(await page.innerText("#lsnx"), "Next");
  assert.deepEqual(await page.evaluate(() => [ride.at, !!rideHere()]), [1, true]);
  await page.click("#lsn button:nth-child(5)");
  assert.deepEqual(await page.evaluate(() => [ride.at, !!rideHere()]), [1, false]);
  assert.deepEqual(errors, []);
});

test("which lesson: the one stopped in, else the next one, also when its words were never reviewed", async () => {
  const at = (o) => ({ lsAt: JSON.stringify(Object.fromEntries(Object.keys(o).map((g) => [g, 0]))), pickT: JSON.stringify(Object.fromEntries(Object.entries(o).map(([g, t]) => ["at:" + g, t]))) });
  const all = ["t1", "v1", "t2", "v2"];
  // lesson 1 finished, none of its words reviewed: on to lesson 2
  const a = await many(3, {}, { ...at({ B1L01: 5 }), lsOk: JSON.stringify({ ...parts(1, ...all), "w1.1": 1 }) });
  assert.deepEqual(await says(a.page), ["Depart · Words 1", "生詞一 Words 1"]);
  // stopped in lesson 2 after a look at lesson 3 that did nothing
  const b = await many(3, {}, { ...at({ B1L01: 5, B1L02: 6, B1L03: 7 }), lsOk: JSON.stringify({ ...parts(1, ...all), "w1.1": 1, ...parts(2, "v1") }) });
  assert.deepEqual(await says(b.page), ["Depart · Dialogue 1", "對話一 Dialogue 1"]);
  // the last one done, an earlier one not
  const c = await many(2, {}, { ...at({ B1L02: 6 }), lsOk: JSON.stringify({ ...parts(2, ...all), "w2.1": 1 }) });
  assert.deepEqual(await says(c.page), ["Depart · Words 1", "生詞一 Words 1"]);
  assert.deepEqual(await Promise.all([a, b, c].map(async (o) => /Lesson \d/.exec(await o.page.innerText("#tkln"))[0])), ["Lesson 2", "Lesson 2", "Lesson 1"]);
  // words typed ahead of the lessons, before lessons came first: on from there, as before
  const typed = Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((i) => [i, OK]));
  const d = await many(3, typed);
  assert.match(await d.page.innerText("#tkln"), /Lesson 2/);
  assert.deepEqual([...a.errors, ...b.errors, ...c.errors, ...d.errors], []);
});

test("every lesson done: Depart opens words, and Home says why", async () => {
  const { page, errors } = await many(1, { 3: DUE }, { lsFin: JSON.stringify({ B1L01: 1 }) });
  assert.deepEqual(await says(page), ["Depart · 1 review", "複習 Reviews"]);
  assert.equal(await why(page), "Every lesson of Book 1 is done. Get Book 2");
  assert.deepEqual(errors, []);
});

test("a deck of your own: Depart opens its words, and Home says why", async () => {
  const { page, errors } = await open();
  await page.evaluate(async () => {
    const d = await dbGet("decks", "d1");
    await dbDel("decks", "d1");
    await dbPut("decks", { ...d, id: "own", name: "My words", cards: d.cards.map((c) => ({ ...c, g: "" })) });
    localStorage.setItem("lastDeck", "own");
    await home();
  });
  assert.match(await page.innerText("#allbtn"), /^Depart · \d+ new words$/);
  assert.equal(await why(page), "This deck has no lessons, so Depart opens its words.");
  assert.deepEqual(errors, []);
});

test("many reviews piled up: Home says how many and what one ride takes; the lesson still comes first", async () => {
  const due = Object.fromEntries([7, 8, 9].map((i) => [i, DUE]));
  const { page, errors } = await open(due, { "n@d1": "2" });
  assert.deepEqual(await stops(page), [...FIRST, "複習 Reviews"]);
  assert.equal(await page.textContent(".rl-rv small"), "2 of 3, 1 min");
  assert.equal(await page.textContent(".rl-rv .rl-m"), "Review");
  await page.click(".rl-rv button");
  await page.waitForFunction(() => cur_() === "quiz" && cur);
  assert.equal(await page.evaluate(() => queue.length + 1), 2, "straight to the reviews, without the lesson");
  assert.deepEqual(errors, []);
});

test("back after a week: the lesson stopped at first, with everything due beside it", async () => {
  const week = Date.now() - 7 * 864e5;
  const { page, errors } = await many(2, { 0: { ...DUE, d: week }, 1: { ...DUE, d: week } }, { lsOk: JSON.stringify(parts(1, "v1")), lsAt: JSON.stringify({ B1L01: 0 }), pickT: JSON.stringify({ "at:B1L01": week }), rideD: "2020-01-01" });
  assert.deepEqual(await says(page), ["Depart · Dialogue 1", "對話一 Dialogue 1"]);
  assert.match(await page.textContent(".rl-rv small"), /^2 due, 1 min$/);
  assert.deepEqual(errors, []);
});

test("setting up ends in the lesson when there is one to open", async () => {
  const { page, errors } = await open();
  await page.evaluate(async () => {
    obStart();
    await firstRide(await dbGet("decks", "d1"));
  });
  await page.waitForSelector("#lsm h2");
  assert.equal(await page.getAttribute("#lsn [aria-current]", "aria-label"), "1. 生詞一 Words 1");
  await page.click("#lsb");
  await page.waitForFunction(() => cur_() === "home" && !ride?.on);
  assert.deepEqual(errors, []);
});

test("a station and its row in Your lines put the lesson before the words", async () => {
  const { page, errors } = await open();
  await page.evaluate(() => openDeck("d1"));
  assert.equal(await page.innerText("#start"), "Start lesson 1");
  assert.deepEqual((await page.$$eval("#lppts b", (b) => b.map((x) => x.textContent))).slice(0, 2), ["Lesson", "Words"]);
  await page.evaluate(() => trip());
  await page.waitForSelector(".lb-go", { state: "attached" });
  assert.match(await page.textContent(".lb-x"), /Start lesson 1/);
  await page.evaluate(() => document.querySelector(".lb-go").click());
  await page.waitForSelector("#lsm h2");
  assert.deepEqual(errors, []);
});

test("the Sandbox's New user: the lesson first", async () => {
  const { page, errors } = await open({ 3: DUE }, { sbx: "1" });
  await page.evaluate(async () => {
    await sbxWipe();
    const ds = sbxLines(await dbAll("decks"));
    await sbxPreset("newu").run(ds[0], ds);
    await home();
  });
  assert.deepEqual(await says(page), ["Depart · Words 1", "生詞一 Words 1"]);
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
  await page.click("#lsnx");
  await page.click("#lsnx");
  assert.match(await page.innerText("#lsm"), /Lesson 1 is done/);
  assert.equal(await page.innerText("#lsnx"), "Go on");
  await page.click("#lsnx");
  await ended(page);
  await page.click("#lsnx");
  await page.waitForFunction(() => cur_() === "home" && !ride?.on);
  assert.ok(await page.evaluate(() => stampsGot()["L:ACICC_Book1:B1L01"]), "stamped");
  assert.equal(await screen(page), "home");
  assert.deepEqual(errors, []);
});

test("today's limit on new words reached: the lesson goes on, without typing", async () => {
  const { page, errors } = await open({}, { nwcap: "5", nwd: JSON.stringify({ d: new Date().toLocaleDateString("sv"), n: 5 }), lsOk: JSON.stringify({ "b1.l01.t1": 1 }) });
  assert.deepEqual((await stops(page))[0], "生詞一 Words 1", "a lesson's words are met whatever the limit: it is for typing new ones");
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
  assert.equal(await why(page), "The lesson didn’t load, so Depart opens words.");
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
  assert.match(await why(), /Until you sign in, Depart opens words\.\s+Sign in\s+Request full access$/);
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
  await page.waitForFunction(() => /Words 1/.test($("tdl").textContent));
  assert.deepEqual(errors, []);
});

test("Learn new words off: the ride has no stop for new words, nor an offer of extra ones", async () => {
  const { page, errors } = await open({ 3: DUE }, { ln: "0" });
  assert.deepEqual(await stops(page), [...FIRST, "複習 Reviews"]);
  await page.evaluate(() => {
    window.lsPage = async () => {
      throw new Error("offline");
    };
    return dbPut("prog", { id: "d1", c: {}, m: { h: { 3: { b: 2, d: 9e12, s: 2, r: 2, w: 0, t: 1 } } } }).then(() => home());
  });
  assert.match(await page.innerText("#tdw"), /Done for today/);
  assert.equal(await page.evaluate(() => !!$("tdx")), false, "no extra new words");
  assert.deepEqual(errors, []);
});

test("Reviews before new words: no new words while more reviews wait than one ride takes", async () => {
  const due = { 7: DUE, 8: DUE, 9: DUE };
  const { page, errors } = await open(due, { "n@d1": "2" });
  // without lessons to open: that is where Depart brings new words
  await page.evaluate(() => {
    window.bpVols = () => ({});
    return home();
  });
  assert.deepEqual(await stops(page), ["複習 Reviews"]);
  await page.evaluate(() => {
    localStorage.setItem("rf", "0");
    return home();
  });
  assert.deepEqual(await stops(page), ["複習 Reviews", "生詞 New words"], "switched off: both");
  assert.deepEqual(errors, []);
});

test("Depart tapped while Home is drawn again still leaves, and a second tap changes nothing", async () => {
  const { page, errors } = await open({ 3: DUE });
  const r = await page.evaluate(async () => {
    void home();
    await Promise.all([depart(), depart()]);
    return [cur_(), ride?.on, ride?.at, chain.length];
  });
  assert.deepEqual(r, ["ls", true, 0, 0]);
  assert.deepEqual(errors, []);
});

test("the reviews after listening practice still has every review, also words without a recording", async () => {
  const { page, context, errors } = await open({ 0: DUE, 1: DUE, 2: DUE });
  await page.evaluate(async () => {
    const d = await dbGet("decks", "d1");
    d.cards.forEach((c, i) => { c.a = i === 1 ? "x.mp3" : ""; });
    await dbPut("decks", d);
    await openDeck("d1");
    practise("ao");
  });
  assert.deepEqual(await page.evaluate(() => [cur_(), sess.ao, cur.i]), ["quiz", true, 1], "listening: the word with a recording");
  await page.evaluate(() => home());
  await page.waitForSelector(".rl-rv button");
  await page.click(".rl-rv button");
  await page.waitForFunction(() => cur_() === "quiz" && !sess.ao);
  assert.equal(await page.evaluate(() => queue.length + 1), 3);
  assert.deepEqual(errors, []);
  await context.close();
});

test("the day's end offers the tone drill, whole or stopped early; between two stops there is only the way on, and a drill is no stop of the ride", async () => {
  const { page, context, errors } = await open({ 0: DUE });
  const end = (mark, whole) => page.evaluate(async ([mark, whole]) => {
    await home();
    ride.on = true;
    if (whole) {
      ride.stops.forEach((s) => s.done = true);
    }
    const id = ride.did;
    dayPut({ ...dayGet(), rv: { n: { [id]: 9 }, ok: 5, miss: [3, 4, 5, 6].map((i, k) => k < mark ? [id, i, 1] : [id, i]) } });
    await dayEnd();
    const li = $("lsm").querySelector(".ls-w3").parentElement;
    return [li.querySelector("small").textContent, !!li.querySelector(".ls-dr"), $("lsnx").textContent];
  }, [mark, whole]);
  assert.deepEqual(await end(3, true), ["4 to look at again, 3 for tones", true, "Finish"]);
  assert.deepEqual(await end(2, true), ["4 to look at again", false, "Finish"]);
  assert.deepEqual(await end(4, false), ["4 to look at again, 4 for tones", true, "Finish"]);
  // the reviews first, the lesson still to come
  const mid = await page.evaluate(async () => {
    await home();
    ride.on = fromHome = true;
    ride.at = ride.stops.findIndex((s) => s.k === "rev");
    deck = await dbGet("decks", ride.did);
    await finishSession({ right: 1, total: 4, missed: [3, 4, 5].map((i) => ({ i, c: deck.cards[i], tn: true })) });
    return [$("lsm").querySelector("h2").textContent, !!$("lsm").querySelector(".ls-dr")];
  });
  assert.deepEqual(mid, ["複習完成 Reviews done", false]);
  // the drill, from the day's end: Home's ride is as it was
  await end(3, false);
  const before = await page.evaluate(() => { window.tnStart = () => true; return JSON.stringify(dayGet()); });
  await page.click("#lsm .ls-dr");
  await page.waitForFunction(() => ride === null && fromHome);
  assert.equal(await page.evaluate(() => JSON.stringify(dayGet())), before);
  assert.deepEqual(errors, []);
  await context.close();
});

/* ---------- the lesson a book is started at (src/start-lesson.ts) ---------- */
const FROM = (n) => ({ lsFrom: JSON.stringify({ B1: n }) });

test("started at a later lesson: the ride, the line and the words go on from there; the lessons before stay open and unstamped", async () => {
  const { page, errors } = await many(6, {}, FROM(3));
  assert.match(await page.innerText("#tkln"), /Lesson 3/);
  assert.equal(await page.evaluate(() => nextNew(allDecks[0], { id: "d1", c: {} })?.g), "B1L03", "new words too");
  await page.evaluate(() => openDeck("d1"));
  assert.equal(await page.innerText("#start"), "Start lesson 3");
  assert.deepEqual(await page.evaluate(() => [lr, LS.get("lr_d1", ""), startPicked()]), [["B1L03", "B1L06"], "", false]);
  assert.deepEqual(await page.evaluate(() => lessonStamps(deck, prog).filter((x) => x.ok).length), 0);
  assert.deepEqual(errors, []);
});

test("the end of the book from a later start: the next book and the skipped lessons are offered, not Lesson 1 by itself", async () => {
  const { page, errors } = await many(6, {}, { ...FROM(3), stampsInit: "1", stamps: JSON.stringify(Object.fromEntries(["S:R25", "S:R22"].map((x) => [x, 1]))), lsFin: JSON.stringify({ B1L03: 1, B1L04: 1, B1L05: 1, B1L061: 1, B1L062: 1, B1L06: 1 }) });
  assert.equal(await why(page), "Every lesson from your start to the end of Book 1 is done. Get Book 2 Ride Lessons 1 to 2");
  await page.click("#rdwhy .lnk:last-child");
  await page.waitForFunction(() => /Lesson 1/.test($("tkln").textContent));
  assert.deepEqual(await page.evaluate(() => [pickGet("from:B1"), startLate(allDecks[0])]), ["1", false]);
  assert.deepEqual(errors, []);
});

test("a start kept the old way, as a range to the line's end, still counts; a range picked by hand is no start", async () => {
  const { page, errors } = await many(6, {}, { lr_d1: "B1L03|B1L06" });
  assert.match(await page.innerText("#tkln"), /Lesson 3/);
  assert.equal(await page.evaluate(() => startOf(allDecks[0])), "B1L03");
  await page.evaluate(() => LS.set("lr_d1", "B1L02|B1L04"));
  assert.equal(await page.evaluate(() => startOf(allDecks[0])), "B1L01");
  assert.deepEqual(errors, []);
});

test("Change ride: Starting lesson picks another one, and Depart still opens the lesson", async () => {
  const { page, errors } = await many(6);
  await page.evaluate(async () => {
    await openDeck("d1");
    $("dcr").click();
  });
  assert.match(await page.innerText("#rdsts"), /^Lesson 1, /);
  await page.click("#rdst");
  await page.click("#stshl .ob-o:nth-child(4)");
  assert.match(await page.innerText("#stshn"), /Earlier lessons stay open\. Words from the 3 lessons/);
  await page.click("#stshg");
  await page.waitForFunction(() => $("stsh").classList.contains("hid"));
  assert.match(await page.innerText("#rdsts"), /^Lesson 4, /);
  assert.equal(await page.isVisible("#dk"), true, "Change ride is still there");
  assert.deepEqual(await page.evaluate(() => [pickGet("from:B1"), startPicked(), lr]), ["4", false, ["B1L04", "B1L06"]]);
  await page.click("#rdgo");
  await page.waitForFunction(() => cur_() === "ls" && ls.l);
  assert.equal(await page.evaluate(() => ls.l.n), 4);
  assert.deepEqual(errors, []);
});

test("words of the three lessons before the start come up in the reviews, five a day, the nearest lesson first; older ones don't", async () => {
  const { page, errors } = await many(6, {}, FROM(5));
  await page.waitForFunction(async () => Object.keys((await dbGet("prog", "d1"))?.m?.h || {}).length >= 5);
  const where = () => page.evaluate(async () => {
    const d = await dbGet("decks", "d1");
    return Object.keys((await dbGet("prog", "d1")).m.h).map((i) => d.cards[i].g);
  });
  assert.deepEqual(await where(), Array(5).fill("B1L04"));
  for (let i = 1; i < 7; i++) {
    await page.evaluate(async (i) => {
      LS.set("metJ", `2020-01-0${i}|5`);
      await home();
      await metQ;
    }, i);
  }
  assert.deepEqual([...new Set(await where())].sort(), ["B1L02", "B1L03", "B1L04"]);
  assert.deepEqual(errors, []);
});

test("the day's limit on new words: ten more are offered, and the same ride starts with them", async () => {
  const { page, errors } = await open({}, { nwcap: "5", nwd: JSON.stringify({ d: new Date().toLocaleDateString("sv"), n: 5 }) });
  await page.evaluate(async () => {
    await openDeck("d1");
    start();
  });
  await page.waitForSelector("#dlg:not(.hid)");
  assert.match(await page.innerText("#dlg"), /You’ve started 5 new words today/);
  await page.click("#dlg button:has-text('10 more today')");
  await page.waitForFunction(() => cur_() === "quiz" && cur);
  assert.equal(await page.evaluate(() => LS.get("nwx", "").split("|")[1]), "10");
  assert.deepEqual(errors, []);
});

/* ---------- words and lessons known already ---------- */
test("I know this word, in a lesson: no check of it, and its card comes back in about two weeks, not as one of the day's new words", async () => {
  const { page, errors } = await open({}, { rs: "fsrs" });
  await page.click("#allbtn");
  await page.waitForSelector("#lsm h2");
  assert.equal(await page.innerText("#lsq"), "I know this word");
  await page.click("#lsq");
  await page.waitForFunction(() => /comes back in \d+ days/.test($("toast").textContent));
  const r = await page.evaluate(async () => {
    const p = await dbGet("prog", "d1");
    return [Object.entries(p.m.h).map(([i, x]) => [i, x.s, dayDiff(sod(), x.d)]), newCount(), (await dbAll("log")).length, (await dbAll("revs")).map((x) => x.g)];
  });
  assert.deepEqual([r[0].length, r[0][0][0], r[0][0][1], r[1], r[2], r[3]], [1, "3", 1, 0, 0, [4]]);
  assert.ok(r[0][0][2] >= 10 && r[0][0][2] <= 20, `in ${r[0][0][2]} days`);
  assert.equal(await page.innerText("#lsnx"), "Try the word", "only the other one is checked");
  await page.click("#lsnx");
  assert.deepEqual(await page.evaluate(() => [lsw.steps[lsw.s].k, lsw.steps[lsw.s].w]), ["try", "來"]);
  assert.deepEqual(errors, []);
});

test("once a week an old dialogue comes after the day's lesson, from a lesson finished before the last one", async () => {
  const all = ["t1", "v1", "t2", "v2"];
  const done = (n) => ({ ...parts(n, ...all), [`w${n}.1`]: 1 });
  const local = { lsFin: JSON.stringify({ B1L01: 1, B1L02: 1 }), lsOk: JSON.stringify({ ...done(1), ...done(2) }), mins: "20" };
  const { page, errors } = await many(3, {}, local);
  const list = await stops(page);
  assert.equal(list.at(-1), "對話二 Dialogue 2 again");
  assert.deepEqual(await page.evaluate(() => [dayGet().stops.at(-1).g, lsMap("lsRe").B1L01 === dayNo(today())]), ["B1L01", true]);
  await page.evaluate(() => home());
  assert.deepEqual(await stops(page), list, "the day's list stays");
  // it is read, and the lesson to go on with stays lesson 3
  await page.evaluate((i) => depart(i), list.length - 1);
  await page.waitForFunction(() => cur_() === "ls" && ls.l && ls.g === "B1L01" && lsw.v === "part");
  await page.evaluate(() => lsPast());
  assert.doesNotMatch(await page.innerText("#lsm"), /Lesson 1 is done/);
  assert.equal(await page.evaluate(() => pickGet("at:B1L01")), "");
  await page.evaluate(() => { ride = null; return home(); });
  assert.match(await page.innerText("#tkln"), /Lesson 3/);
  assert.equal((await stops(page)).filter((x) => /again/.test(x)).length, 1);
  // the next day: none; a week on: the other lesson isn't old enough, so this one again
  const again = (days) => page.evaluate((days) => {
    LS.set("day", "");
    LS.set("lsRe", JSON.stringify({ B1L01: dayNo(today()) - days }));
    return home();
  }, days);
  await again(6);
  assert.equal((await stops(page)).some((x) => /again/.test(x)), false);
  await again(7);
  assert.equal((await stops(page)).some((x) => /again/.test(x)), true);
  assert.deepEqual(errors, []);
});

test("testing out of a lesson: 80% makes it done and stamped, and its words join the reviews five a day; less starts nothing", async () => {
  const { page, errors } = await many(3);
  const test = () => page.evaluate(() => openLesson("B1L01", "d1"));
  await test();
  await page.waitForSelector("#lsq:not(.hid)");
  assert.equal(await page.innerText("#lsq"), "Skip it with a test");
  const run = async (right) => {
    await page.waitForFunction(() => st && !st.end && $("ls").dataset.v === "test" && document.querySelector("#lsm .ls-one"));
    return page.evaluate((right) => {
      const n = st.qs.length;
      for (let i = 0; i < n; i++) {
        if (right) {
          stSaid(true);
        }
        stNext();
      }
      return n;
    }, right);
  };
  await page.click("#lsq");
  assert.ok(await run(false) >= 4);
  assert.match(await page.innerText("#lsm"), /Not yet\s+0 of \d+ right first try\. \d+ is enough to skip it\./);
  assert.deepEqual(await page.evaluate(() => [lsMap("lsFin"), LS.get("stF", "{}")]), [{}, "{}"]);
  assert.equal(await page.innerText("#lsq"), "Start the lesson");
  await page.click("#lsm .ls-q");
  await run(true);
  assert.match(await page.innerText("#lsm"), /Lesson 1 is done[\s\S]*Its words get a quick check in your reviews, 5 a day\./);
  await page.click("#lsnx");
  await page.evaluate(async () => { await home(); await metQ; });
  assert.match(await page.innerText("#tkln"), /Lesson 2/);
  const r = await page.evaluate(async () => {
    const p = await dbGet("prog", "d1");
    const d = await dbGet("decks", "d1");
    return [Object.keys(p.m.h).length, lineStampsOf(d, p)[0].ok, Object.keys(lsMap("lsOk")).length];
  });
  assert.deepEqual(r, [5, true, 0]);
  assert.deepEqual(errors, []);
});
