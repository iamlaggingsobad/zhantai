/* Studying: sessions, scheduling, undo, looking back, flashcards, the daily limit and the writing step. */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { serveApp, openApp, closeBrowser, fixture, seed, startSession } from "./helpers/app.mjs";

let app, cards;
before(async () => {
  app = await serveApp();
  cards = await fixture("cards.json");
});
after(async () => {
  await closeBrowser();
  await app.close();
});

const DAY = 86400000;
async function fresh(local = {}, prog = null) {
  const o = await openApp(app);
  await seed(o.page, { cards, local: { si: "0", aa: "0", ...local }, prog });
  return o;
}
const answer = async (page, v) => {
  await page.fill("#ansbox input", v);
  await page.click("#go");
  await page.waitForTimeout(350);
};
/** the stops of Home's ride, but its end */
const stops = async (page) => {
  // Home draws its ride a moment after it opens, later on a slow machine
  await page.waitForSelector("#tdl button");
  return page.$$eval("#tdl button", (bs) => bs.map((b) => b.innerText.replace(/\s+/g, " ").trim()));
};
const rec = (page) => page.evaluate(() => JSON.stringify(getRec(prog, sess.mk, cur.i)));
const daysUntilDue = (page) => page.evaluate(() => Math.round((getRec(prog, sess.mk, cur.i).d - sod()) / DAY));

test("a right answer is recorded and scheduled by FSRS; Simple uses the step ladder", async () => {
  const { page, errors } = await fresh();
  await startSession(page, "p");
  await answer(page, await page.evaluate(() => cur.c.p));
  assert.match(await page.getAttribute("#fb", "class"), /\bok\b/);
  const r = JSON.parse(await rec(page));
  assert.equal(r.s, 1);
  assert.ok(r.S > 0 && r.D > 0, "FSRS state saved");
  assert.equal(await daysUntilDue(page), 3, "first good answer: about 3 days");

  await page.evaluate(() => localStorage.setItem("sched", "simple"));
  await page.click("#go");
  await page.waitForTimeout(300);
  await answer(page, await page.evaluate(() => cur.c.p));
  assert.equal(await daysUntilDue(page), 1, "Simple ladder: first step is 1 day");
  assert.deepEqual(errors, []);
});

test("the recall target spaces FSRS reviews: lower comes back later, higher sooner", async () => {
  // S 10 days: due in 10 days at 90%, about 2.4 times later at 80%, about half at 95%
  const a = await fresh();
  assert.deepEqual(await a.page.evaluate(() => [FSRS.ivl(10), FSRS.ivl(10, 0.8), FSRS.ivl(10, 0.95)]), [10, 24, 5]);
  // a value out of range or not a number falls back inside 80–95% (or to 90%)
  assert.deepEqual(await a.page.evaluate(() => [retPct("70"), retPct("99"), retPct("abc"), retPct(null), retPct("85")]), [80, 95, 90, 90, 85]);
  assert.deepEqual(a.errors, []);

  // first good answer: about 3 days at 90% (the test above); at 95% the next day; at 80% about 8 days (±10% jitter)
  for (const [ret, lo, hi] of [["95", 1, 1], ["80", 7, 9]]) {
    const { page, errors } = await fresh({ ret });
    await startSession(page, "p");
    await answer(page, await page.evaluate(() => cur.c.p));
    const d = await daysUntilDue(page);
    assert.ok(d >= lo && d <= hi, `at ${ret}%: due in ${d} days, expected ${lo}–${hi}`);
    assert.deepEqual(errors, []);
  }
});

test("a wrong answer comes back in the same session and can be undone", async () => {
  const { page, errors } = await fresh();
  await startSession(page, "p");
  const word = await page.evaluate(() => cur.c.h);
  await answer(page, "wrong");
  assert.match(await page.getAttribute("#fb", "class"), /\bbad\b/);
  assert.ok(await page.evaluate((w) => queue.slice(0, 4).some((x) => x.c.h === w), word), "it's queued again");
  assert.ok(await page.isVisible("#undo"));

  await page.keyboard.press("u");
  await page.waitForTimeout(350);
  assert.equal(await page.evaluate(() => cur.c.h), word, "back on the same card");
  assert.equal(await page.evaluate(() => checked), false, "ready to answer again");
  assert.equal(await rec(page), "null", "its record is gone");
  assert.equal(await page.evaluate(() => total), 0);
  assert.equal(await page.evaluate(() => dbGet("log", today()).then((l) => l.n)), 0, "today's count went back");
  assert.deepEqual(errors, []);
});

test("Back shows the card before without changing anything", async () => {
  const { page, errors } = await fresh();
  await startSession(page, "p");
  const first = await page.evaluate(() => cur.c.h);
  const meaning = await page.evaluate(() => cur.c.e);
  await answer(page, await page.evaluate(() => cur.c.p));
  await page.click("#go");
  await page.waitForTimeout(300);
  await page.click("#bk");
  await page.waitForTimeout(300);
  assert.equal(await page.isVisible("#peek"), true);
  assert.ok((await page.innerText("#peek")).includes(meaning), "shows that card");
  assert.match(await page.innerText(".pk-tag"), /The card before/);
  await page.click("#pret");
  await page.waitForTimeout(200);
  assert.equal(await page.isVisible("#peek"), false);
  assert.notEqual(await page.evaluate(() => cur.c.h), first, "still on the current card");
  assert.deepEqual(errors, []);
});

test("Back covers a word that is still to come in the ride; answered, it shows again", async () => {
  const { page, errors } = await fresh();
  await startSession(page, "p");
  const [h, p] = await page.evaluate(() => [cur.c.h, cur.c.p]);
  await answer(page, "wrong");
  await page.click("#go");
  await page.waitForTimeout(300);
  await page.click("#bk");
  let t = await page.textContent("#peek");
  assert.ok(t.includes(h + " is still to come in this ride. Its answer stays covered"), t);
  assert.ok(!t.includes(p));
  await page.click("#pret");
  // up to its second time, and answered then
  while (await page.evaluate((h) => cur.c.h !== h, h)) {
    await answer(page, await page.evaluate(() => cur.c.p));
    await page.click("#go");
  }
  await answer(page, p);
  await page.click("#bk");
  await page.evaluate(() => { while (peekAt > 0) openPeek(peekAt - 1); });
  t = await page.textContent("#peek");
  assert.doesNotMatch(t, /still to come/);
  assert.deepEqual(errors, []);
});

test("new words are tagged with their lesson; the daily limit caps new words", async () => {
  const { page, errors } = await fresh({ nwcap: "3" });
  await startSession(page, "h");
  assert.match(await page.innerText("#qtag"), /New word/);
  assert.match(await page.innerText("#qtag"), /Lesson 1/);
  assert.equal(await page.evaluate(() => queue.length + 1), 3, "only 3 new words today");
  assert.deepEqual(errors, []);
});

test("flashcards: flip, rate, and Again brings the card back", async () => {
  const prog = { m: { e: { 0: { b: 3, d: 1, s: 3, r: 3, w: 0, t: Date.now() - 5 * DAY } } } };
  const { page, errors } = await fresh({ "mode@d1": "e" }, prog);
  await page.evaluate(() => openDeck("d1"));
  await page.waitForTimeout(250);
  await page.evaluate(() => flashcards());
  await page.waitForTimeout(400);
  assert.equal(await page.evaluate(() => sess.fc), true);
  assert.equal(await page.locator("#ansbox input").count(), 0, "nothing to type");
  await page.keyboard.press("Space");
  await page.waitForTimeout(300);
  assert.equal(await page.isVisible("#fcr"), true, "rating buttons after flipping");
  const word = await page.evaluate(() => cur.c.h);
  await page.click("#fcr .g1");
  await page.waitForTimeout(300);
  assert.ok(await page.evaluate((w) => queue.slice(0, 4).some((x) => x.c.h === w), word), "Again: back in a few cards");
  await page.click("#go");
  await page.waitForTimeout(250);
  await page.keyboard.press("3");
  await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => right), 1);
  assert.deepEqual(errors, []);
});

test("a finished lesson moves Home's ride on to the next lesson", async () => {
  const done = Object.fromEntries([...Array(7).keys()].map((i) => [i, { b: 2, d: 9e12, s: 2, r: 2, w: 0, t: 1 }]));
  const { page, errors } = await fresh({ "lr_d1": "B1L01|B1L01", "mode@d1": "h" }, { m: { h: done } });
  assert.deepEqual(await stops(page), ["生詞 New words 7 to type 7 min"]);
  assert.match(await page.innerText("#tkln"), /R\s*27[\s\S]*Lesson 2 · 紅樹林 Hongshulin[\s\S]*7 min/);
  await page.click("#allbtn");
  await page.waitForTimeout(600);
  assert.equal(await page.evaluate(() => localStorage.getItem("lr_d1")), "B1L02|B1L02");
  assert.equal(await page.evaluate(() => cur.c.g), "B1L02");
  assert.deepEqual(errors, []);
});

/* Lesson 1 learned (cards 0-6), with "Just Lesson 1" picked on the book. dueL1 / dueL2: which lesson has a review due. */
const lessonOneDone = ({ dueL1 = false, dueL2 = false } = {}) => {
  const m = Object.fromEntries([...Array(7).keys()].map((i) => [i, { b: 2, d: dueL1 ? 1 : 9e12, s: 2, r: 2, w: 0, t: 1 }]));
  if (dueL2) {
    m[7] = { b: 2, d: 1, s: 2, r: 2, w: 0, t: 1 };
  }
  return { m: { h: m } };
};

test("Home's ride without a lesson to open: the reviews, then the next lesson's new words; each stop leads to the next", async () => {
  const { page, errors } = await fresh({ "lr_d1": "B1L01|B1L01", "mode@d1": "h" }, lessonOneDone({ dueL1: true }));
  assert.deepEqual(await stops(page), ["複習 Reviews 7 due, 2 min Review", "生詞 New words 7 to type 7 min"]);
  await page.click("#allbtn");
  await page.waitForTimeout(600);
  assert.deepEqual(await page.evaluate(() => [...new Set(queue.map((x) => x.c.g))]), ["B1L01"], "reviews only");
  await page.evaluate(() => finishSession({ right: 7, total: 7 }));
  await page.waitForTimeout(300);
  assert.equal(await page.innerText("#lsnx"), "Next: 7 new words");
  await page.click("#lsnx");
  await page.waitForTimeout(600);
  assert.equal(await page.evaluate(() => cur.c.g), "B1L02");
  assert.deepEqual(errors, []);
});

test("Home's ride: a tap on a later stop starts there, so the reviews can be skipped", async () => {
  const { page, errors } = await fresh({ "lr_d1": "B1L01|B1L01", "mode@d1": "h" }, lessonOneDone({ dueL1: true }));
  await page.click("#tdl li:nth-child(2) button");
  await page.waitForTimeout(600);
  assert.equal(await page.evaluate(() => cur.c.g), "B1L02");
  assert.deepEqual(errors, []);
});

test("Home: your card, the word of the day, and all done with a few extra words", async () => {
  const stamps = JSON.stringify({ "L:ACICC_Book1:B1L01": "2026-12-01" });
  const { page, errors } = await fresh({ "lr_d1": "B1L01|B1L01", "mode@d1": "h", stamps, stampsInit: "1", nwcap: "5" }, lessonOneDone());
  await page.evaluate(() => {
    localStorage.setItem("nwd", JSON.stringify({ d: today(), n: 5 }));
    return home();
  });
  assert.equal(await page.isVisible("#allbtn"), false, "today's limit is reached and nothing is due: no ride");
  assert.match(await page.innerText("#tdw"), /Done for today/);
  assert.match(await page.textContent("#idc .cd-f"), /憂遊卡.*乘客 Passenger/s);
  assert.match(await page.textContent("#idc .cd-b"), /Streak0 days.*Stamps1 \/ 136/s);
  assert.ok((await page.innerText("#tdwd .wd-h")).length > 0, "a word of the day");
  await page.click("#tdx");
  await page.waitForTimeout(600);
  assert.equal(await page.evaluate(() => newCap()), 10, "five more new words today");
  assert.equal(await page.evaluate(() => ["home", "quiz"].find((x) => !$(x).classList.contains("hid"))), "quiz", "and the ride starts");
  assert.deepEqual(errors, []);
});

test("reviews from Home ignore the book's lesson filter", async () => {
  // only a Lesson 2 card is due, but the book is set to "Just Lesson 1": the old code re-drilled Lesson 1 instead
  const { page, errors } = await fresh({ "lr_d1": "B1L01|B1L01", "mode@d1": "h" }, lessonOneDone({ dueL2: true }));
  assert.match((await stops(page))[0], /^複習 Reviews 1 due/);
  await page.click("#allbtn");
  await page.waitForTimeout(600);
  assert.equal(await page.evaluate(() => cur.c.g), "B1L02");
  assert.equal(await page.evaluate(() => reviewAhead), false);
  assert.equal(await page.evaluate(() => lr && lr.join("|")), "B1L01|B1L01", "the book's own filter is kept");
  assert.deepEqual(errors, []);
});

test("B15: a session from Home's ride ends back on Home", async () => {
  const { page, errors } = await fresh({ "lr_d1": "B1L01|B1L01", "mode@d1": "h" }, lessonOneDone({ dueL2: true }));
  const screen = () => page.evaluate(() => ["home", "dk", "quiz", "ls"].find((x) => !$(x).classList.contains("hid")));
  await page.click("#allbtn");
  await page.waitForTimeout(600);
  assert.equal(await screen(), "quiz");
  await page.evaluate(() => finishSession({ right: 1, total: 1 }));
  await page.waitForTimeout(300);
  assert.equal(await page.innerText("#lsnx"), "Next: 6 new words", "the ride's next stop");
  await page.click("#lsb");
  await page.waitForTimeout(400);
  assert.equal(await screen(), "home", "Back from its session goes Home");
  await page.click("#allbtn");
  await page.waitForTimeout(600);
  await page.click("#quit");
  await page.waitForTimeout(400);
  assert.equal(await screen(), "home", "the X too");
  assert.deepEqual(errors, []);
});

test("B15: a session from the book ends back on the book", async () => {
  const { page, errors } = await fresh();
  const screen = () => page.evaluate(() => ["home", "dk", "quiz", "ls"].find((x) => !$(x).classList.contains("hid")));
  await startSession(page, "h");
  assert.equal(await screen(), "quiz");
  await page.evaluate(() => finishSession({ right: 1, total: 1 }));
  await page.waitForTimeout(300);
  assert.equal(await page.innerText("#lsnx"), "Back to book");
  await page.click("#lsnx");
  await page.waitForTimeout(400);
  assert.equal(await screen(), "dk", "from the book it stays the book");
  await startSession(page, "h");
  await page.click("#quit");
  await page.waitForTimeout(400);
  assert.equal(await screen(), "dk", "the X too");
  assert.deepEqual(errors, []);
});

test("starting a finished lesson from the book offers the next lesson", async () => {
  const { page, errors } = await fresh({ "lr_d1": "B1L01|B1L01", "mode@d1": "h" }, lessonOneDone());
  await page.evaluate(() => openDeck("d1"));
  await page.waitForTimeout(250);
  await page.evaluate(() => start());
  await page.waitForTimeout(300);
  assert.match(await page.innerText("#dlgt"), /Lesson 1 is done/);
  assert.match(await page.innerText("#dlgo"), /Go to Lesson 2/);
  await page.click("#dlgo");
  await page.waitForTimeout(600);
  assert.equal(await page.evaluate(() => localStorage.getItem("lr_d1")), "B1L02|B1L02");
  assert.equal(await page.evaluate(() => cur.c.g), "B1L02");
  assert.deepEqual(errors, []);
});

test("choosing to stay on a finished lesson reviews it ahead, and says which lesson", async () => {
  const { page, errors } = await fresh({ "lr_d1": "B1L01|B1L01", "mode@d1": "h" }, lessonOneDone());
  await page.evaluate(() => openDeck("d1"));
  await page.waitForTimeout(250);
  await page.evaluate(() => start());
  await page.waitForTimeout(300);
  await page.click("#dlgc");
  await page.waitForTimeout(600);
  assert.equal(await page.evaluate(() => localStorage.getItem("lr_d1")), "B1L01|B1L01");
  assert.equal(await page.evaluate(() => cur.c.g), "B1L01");
  assert.match(await page.innerText("#qn"), /Nothing is due in Lesson 1 right now/);
  assert.deepEqual(errors, []);
});

test("B3: day maths stays on the right date across daylight saving (New York)", async () => {
  // spring forward: 8 March 2026 has 23 hours. Just after midnight on the 9th, "24 h ago" was the 7th, not the 8th.
  const spring = await openApp(app, { clock: new Date("2026-03-09T04:30:00Z"), timezoneId: "America/New_York" });
  const r = await spring.page.evaluate(() => {
    const m = { "2026-03-07": { n: 3 }, "2026-03-08": { n: 2 }, "2026-03-09": { n: 1 } };
    return { now: new Date().toLocaleString("sv"), streak: streak(m), yesterday: new Date(addDays(Date.now(), -1)).toLocaleDateString("sv") };
  });
  assert.equal(r.now, "2026-03-09 00:30:00");
  assert.equal(r.yesterday, "2026-03-08");
  assert.equal(r.streak, 3, "the streak doesn't skip the short day");
  assert.deepEqual(spring.errors, []);
  // fall back: 1 November 2026 has 25 hours. "Due tomorrow" must be the 2nd at midnight, not the 1st at 23:00.
  const fall = await openApp(app, { clock: new Date("2026-11-01T15:00:00Z"), timezoneId: "America/New_York" });
  const f = await fall.page.evaluate(() => ({
    tomorrow: new Date(addDays(sod(), 1)).toLocaleString("sv"),
    in3: new Date(addDays(sod(), 3)).toLocaleString("sv"),
    diff: dayDiff(sod(), addDays(sod(), 1)),
    late: dayDiff(sod(), sod() + 864e5),
  }));
  assert.equal(f.tomorrow, "2026-11-02 00:00:00");
  assert.equal(f.in3, "2026-11-04 00:00:00");
  assert.equal(f.diff, 1);
  assert.equal(f.late, 0, "23:00 the same day (an old due date) still counts as today in the forecast");
  assert.deepEqual(fall.errors, []);
});

test("I know this word, on a new word's card: it leaves the ride with a date two weeks on; not offered in free practice", async () => {
  const { page, errors } = await fresh({ "mode@d1": "h", nn: "3", "nn@d1": "3", si: "1" });
  await page.evaluate(async () => {
    await openDeck("d1");
    start();
  });
  await page.waitForFunction(() => cur_() === "quiz" && cur?.intro);
  const h = await page.evaluate(() => cur.c.h);
  await page.click("#knw");
  await page.waitForFunction((h) => cur?.c.h !== h, h);
  await page.waitForFunction(() => /comes back in/.test($("toast").textContent));
  assert.equal(await page.evaluate((h) => queue.some((x) => x.c.h === h), h), false);
  assert.deepEqual(await page.evaluate(async () => [Object.values(prog.m.h).map((r) => r.s), newCount(), total]), [[1], 0, 0]);
  await page.click("#knw");
  await page.click("#knw");
  await page.waitForFunction(() => cur_() !== "quiz" || !cur?.intro);
  await page.evaluate(async () => {
    await openDeck("d1");
    freeStart = true;
    start();
  });
  await page.waitForFunction(() => cur_() === "quiz" && cur);
  assert.equal(await page.evaluate(() => canKnow()), false);
  assert.deepEqual(errors, []);
});
