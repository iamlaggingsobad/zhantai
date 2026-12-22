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
  await page.evaluate(() => $("pfc").click());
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

test("a finished lesson moves the Today ticket on to the next lesson", async () => {
  const done = Object.fromEntries([...Array(7).keys()].map((i) => [i, { b: 2, d: 9e12, s: 2, r: 2, w: 0, t: 1 }]));
  const { page, errors } = await fresh({ "lr_d1": "B1L01|B1L01", "mode@d1": "h" }, { m: { h: done } });
  assert.match(await page.innerText("#tkt"), /^紅樹林$/);
  assert.match(await page.innerText("#tks"), /^7 new words$/);
  assert.equal(await page.textContent("#tkm"), "7min", "the minutes on the stub");
  /* the ticket runs from the station before (淡水, lesson 1) to the next (紅樹林); its stub carries the QR code */
  assert.match(await page.innerText("#tkfr"), /淡水/);
  assert.match(await page.innerText("#tklk"), /紅02/i);
  assert.equal(await page.locator("#ticket .tk-qr").count(), 1);
  await page.click("#allbtn");
  await page.waitForTimeout(600);
  assert.equal(await page.evaluate(() => localStorage.getItem("lr_d1")), "B1L02|B1L02");
  assert.equal(await page.evaluate(() => cur.c.g), "B1L02");
  assert.deepEqual(errors, []);
});

/* the longest names (台北101/世貿, Chiang Kai-shek Memorial Hall) stay on their own side of the ticket and clear of the stub:
   both keep From on the left and the next station on the right, like the review ticket, with the English wrapping */
test("the ticket holds the longest station names on a phone and a computer", async () => {
  const done = Object.fromEntries([...Array(7).keys()].map((i) => [i, { b: 2, d: 9e12, s: 2, r: 2, w: 0, t: 1 }]));
  const { page, errors } = await fresh({ "lr_d1": "B1L01|B1L01", "mode@d1": "h" }, { m: { h: done } });
  await page.evaluate(() => {
    $("tkfr").querySelector("b").textContent = "台北101/世貿";
    $("tkfr").querySelector(".tk-e>span:last-child").textContent = "Taipei 101/World Trade Center";
    $("tkt").textContent = "新北產業園區";
    $("tken").lastElementChild.textContent = "Chiang Kai-shek Memorial Hall";
    // sized as the app sizes a name (home.ts sets these when it fills the ticket)
    for (const b of [$("tkfr").querySelector("b"), $("tkt")]) {
      b.style.setProperty("--sz", stopSize(b.textContent));
      b.style.setProperty("--n", nameW(b.textContent));
    }
  });
  const clash = () =>
    page.evaluate(() => {
      /* where an element's text is drawn: a box that cuts its text (…) ends at its edge, any other text where it ends */
      const box = (el) => {
        const leaves = (el.children.length ? [...el.querySelectorAll("*")].filter((e) => !e.children.length) : [el]).filter((e) => e.getClientRects().length);
        const rs = leaves.map((e) => {
          if (getComputedStyle(e).overflow === "hidden") return e.getBoundingClientRect();
          const r = document.createRange();
          r.selectNodeContents(e);
          return r.getBoundingClientRect();
        });
        return { left: Math.min(...rs.map((r) => r.left)), right: Math.max(...rs.map((r) => r.right)), top: Math.min(...rs.map((r) => r.top)), bottom: Math.max(...rs.map((r) => r.bottom)) };
      };
      const fr = box($("tkfr"));
      const to = box(document.querySelector("#ticket .tk-to"));
      const stub = document.querySelector("#ticket .tk-s").getBoundingClientRect().left;
      const a = document.querySelector("#ticket .tk-a").getBoundingClientRect().left;
      const out = [];
      if (fr.right > to.left + 0.5 && fr.bottom > to.top + 0.5 && to.bottom > fr.top + 0.5) out.push("From runs into the next station");
      for (const el of [$("tkfr"), $("tkk"), $("tkt"), $("tken")]) {
        const r = box(el);
        if (r.right > stub + 0.5 || r.left < a - 0.5) out.push("#" + el.id + " leaves its side of the ticket");
      }
      return out;
    });
  assert.deepEqual(await clash(), [], "phone");
  const sides = () => page.evaluate(() => {
    const f = document.querySelector("#tkfr>b").getBoundingClientRect();
    const t = $("tkt").getBoundingClientRect();
    return Math.abs(f.top - t.top) < 12 && f.right < t.left;
  });
  assert.equal(await sides(), true, "a phone keeps From on the left and the next station on the right");
  await page.setViewportSize({ width: 360, height: 800 });
  await page.waitForTimeout(100);
  assert.deepEqual(await clash(), [], "small phone");
  assert.equal(await sides(), true, "a small phone too");
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.waitForTimeout(100);
  assert.deepEqual(await clash(), [], "computer");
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

test("the Today ticket names the station and lesson its reviews come from, and what comes next", async () => {
  const { page, errors } = await fresh({ "lr_d1": "B1L01|B1L01", "mode@d1": "h" }, lessonOneDone({ dueL1: true }));
  assert.equal(await page.innerText("#tkt"), "淡水", "one lesson due: its station");
  assert.match(await page.textContent("#tkk"), /Review/);
  assert.equal(await page.textContent("#tklk"), "Station");
  assert.equal(await page.innerText("#tkl"), "1 · Lesson 1");
  assert.equal(await page.innerText("#tks"), "7 to review");
  assert.equal(await page.textContent("#tkm"), "2min");
  assert.ok(await page.locator("#ticket.no-from").count(), "a review has no From");
  assert.equal(await page.getAttribute("#tks", "title"), "ACICC Book 1, Lesson 1");
  assert.match(await page.innerText("#tkn"), /轉乘\s*Then new words · Lesson 2/);
  assert.ok(await page.locator("#tkn.tk-xf .td-sq").count(), "the next line's square");
  assert.deepEqual(errors, []);
});

/* review ticket A (kleo 2026-12-15): reviews of two or more stations ride as a round trip, From on the left and To on the
   right, on a phone as well as a computer */
test("the Today ticket shows reviews of two stations as a round trip, two-sided on a phone too", async () => {
  const { page, errors } = await fresh({ "lr_d1": "B1L01|B1L01", "mode@d1": "h" }, lessonOneDone({ dueL1: true, dueL2: true }));
  assert.ok(await page.locator("#ticket.tk-rt").count(), "a round trip");
  assert.equal(await page.locator("#ticket.no-from").count(), 0, "with a From");
  assert.equal(await page.isVisible("#tkkt"), true);
  assert.match(await page.innerText("#tkfr"), /淡水/);
  assert.equal(await page.innerText("#tkt"), "紅樹林");
  assert.equal(await page.textContent("#tklk"), "Stations");
  assert.equal(await page.innerText("#tkl"), "2 · Lessons 1–2");
  assert.equal(await page.getAttribute("#tkau", "href"), "#i-rt");
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await page.waitForTimeout(100);
    const r = await page.evaluate(() => {
      const f = document.querySelector("#tkfr>b").getBoundingClientRect();
      const t = $("tkt").getBoundingClientRect();
      const a = document.querySelector("#ticket .tk-a").getBoundingClientRect();
      return { side: Math.abs(f.top - t.top) < 12 && f.right < t.left, left: f.left - a.left < 30, right: a.right - t.right < 30 };
    });
    assert.deepEqual(r, { side: true, left: true, right: true }, "From on the left and To on the right at " + width + "px");
  }
  assert.deepEqual(errors, []);
});

test("Today: the line's route with its stamps, the word of the day, and all done with a few extra words", async () => {
  const stamps = JSON.stringify({ "L:ACICC_Book1:B1L01": "2026-12-01" });
  const { page, errors } = await fresh({ "lr_d1": "B1L01|B1L01", "mode@d1": "h", stamps, stampsInit: "1", nwcap: "5" }, lessonOneDone());
  await page.evaluate(() => {
    localStorage.setItem("nwd", JSON.stringify({ d: today(), n: 5 }));
    return home();
  });
  assert.equal(await page.isVisible("#ticket"), false, "today's limit is reached and nothing is due: no ticket");
  assert.match(await page.innerText("#today"), /All done for today/);
  assert.match(await page.innerText("#tkln"), /淡水信義線/);
  assert.match(await page.innerText("#tkln"), /1\/11/);
  assert.match(await page.getAttribute("#tkln", "aria-label"), /1 of 11 stamped/);
  assert.equal(await page.locator("#tdrl .rs.rs-ok").count(), 1, "Lesson 1 is stamped");
  assert.equal(await page.getAttribute("#tdrl .rs.rs-cur", "aria-current"), "step");
  assert.match(await page.innerText("#tdrl .rs-cur"), /紅樹林/);
  assert.ok((await page.innerText("#tdwd .wd-h")).length > 0, "a word of the day");
  await page.click("#tdx");
  await page.waitForTimeout(600);
  assert.equal(await page.evaluate(() => newCap()), 10, "five more new words today");
  assert.equal(await page.evaluate(() => ["home", "quiz"].find((x) => !$(x).classList.contains("hid"))), "quiz", "and the ride starts");
  assert.deepEqual(errors, []);
});

test("reviews from the Today ticket ignore the book's lesson filter", async () => {
  // only a Lesson 2 card is due, but the book is set to "Just Lesson 1": the old code re-drilled Lesson 1 instead
  const { page, errors } = await fresh({ "lr_d1": "B1L01|B1L01", "mode@d1": "h" }, lessonOneDone({ dueL2: true }));
  assert.equal(await page.innerText("#tkt"), "紅樹林");
  assert.match(await page.innerText("#tks"), /^1 to review/);
  await page.click("#allbtn");
  await page.waitForTimeout(600);
  assert.equal(await page.evaluate(() => cur.c.g), "B1L02");
  assert.equal(await page.evaluate(() => reviewAhead), false);
  assert.equal(await page.evaluate(() => lr && lr.join("|")), "B1L01|B1L01", "the book's own filter is kept");
  assert.deepEqual(errors, []);
});

test("B15: a session from the Today ticket ends back on Home", async () => {
  const { page, errors } = await fresh({ "lr_d1": "B1L01|B1L01", "mode@d1": "h" }, lessonOneDone({ dueL2: true }));
  const screen = () => page.evaluate(() => ["home", "dk", "quiz", "done"].find((x) => !$(x).classList.contains("hid")));
  await page.click("#allbtn");
  await page.waitForTimeout(600);
  assert.equal(await screen(), "quiz");
  await page.evaluate(() => finishSession({ right: 1, total: 1 }));
  await page.waitForTimeout(300);
  assert.equal(await page.innerText("#again"), "Home");
  await page.click("#again");
  await page.waitForTimeout(400);
  assert.equal(await screen(), "home", "Back from a Today session goes Home");
  await page.click("#allbtn");
  await page.waitForTimeout(600);
  await page.click("#quit");
  await page.waitForTimeout(400);
  assert.equal(await screen(), "home", "the X too");
  assert.deepEqual(errors, []);
});

test("B15: a session from the book ends back on the book", async () => {
  const { page, errors } = await fresh();
  const screen = () => page.evaluate(() => ["home", "dk", "quiz", "done"].find((x) => !$(x).classList.contains("hid")));
  await startSession(page, "h");
  assert.equal(await screen(), "quiz");
  await page.evaluate(() => finishSession({ right: 1, total: 1 }));
  await page.waitForTimeout(300);
  assert.equal(await page.innerText("#again"), "Back to book");
  await page.click("#again");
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
