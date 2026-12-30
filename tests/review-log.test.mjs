/* The review log: every answer is kept on the device (js/db.js "revs"), edited by Undo and "Mark correct", and carried
   in backup files. Syncing it is in sync.test.mjs. */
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
const revs = (page) => page.evaluate(() => dbAll("revs").then((a) => a.sort((x, y) => x.t - y.t)));
const curKey = (page) => page.evaluate(() => kk(cur.c));

test("each answer is logged with its grade, timing and FSRS state before and after", async () => {
  const { page, errors } = await fresh();
  await startSession(page, "p");
  const k1 = await curKey(page);
  await page.waitForTimeout(300);
  const t = Date.now();
  await answer(page, await page.evaluate(() => cur.c.p));
  let log = await revs(page);
  assert.equal(log.length, 1);
  const r = log[0];
  assert.match(r.id, /^[A-Za-z0-9_-]{8,40}$/);
  assert.equal(r.deck, "ACICC_Book1");
  assert.equal(r.card, k1);
  assert.equal(r.mode, "p");
  assert.ok(Math.abs(r.t - t) < 2000, "answer time");
  assert.equal(r.g, 3, "right: Good");
  assert.equal(r.v, 0);
  assert.equal(r.el, 0, "a new card has no time since a previous answer");
  assert.equal(r.iv, 3, "due in 3 days, as the card says");
  assert.ok(r.ms >= 300 && r.ms < 60000, "time to answer: " + r.ms);
  assert.equal(r.S0, undefined, "no memory before the first answer");
  assert.ok(r.S > 0 && r.D > 0, "FSRS state after");
  const card = await page.evaluate(() => getRec(prog, sess.mk, cur.i));
  assert.deepEqual([r.S, r.D], [card.S, card.D], "the same as the card's record");
  assert.equal(r.q, 1, "waiting to sync");

  await page.click("#go");
  await page.waitForTimeout(300);
  await answer(page, "wrong");
  log = await revs(page);
  assert.equal(log.length, 2);
  assert.deepEqual([log[1].g, log[1].iv], [1, 0], "wrong: Again, due today");
  assert.notEqual(log[0].id, log[1].id);
  assert.deepEqual(errors, []);
});

test("a card answered before has its earlier memory and the time since then", async () => {
  const t0 = Date.now() - 5 * DAY;
  const prog = { m: { p: Object.fromEntries([...Array(40).keys()].map((i) => [i, { b: 2, d: Date.now() - DAY, s: 2, r: 2, w: 0, t: t0, S: 4, D: 5, L: t0 }])) } };
  const { page, errors } = await fresh({}, prog);
  await startSession(page, "p");
  await answer(page, await page.evaluate(() => cur.c.p));
  const [r] = await revs(page);
  assert.deepEqual([r.S0, r.D0], [4, 5], "memory before");
  assert.ok(r.S > 4, "memory after grew");
  assert.ok(Math.abs(r.el - 5 * DAY) < 60000, "five days since the last answer");
  assert.deepEqual(errors, []);
});

test("Undo removes the logged answer; once synced, it is marked undone instead", async () => {
  const { page, errors } = await fresh();
  await startSession(page, "p");
  await answer(page, "wrong");
  assert.equal((await revs(page)).length, 1);
  await page.keyboard.press("u");
  await page.waitForTimeout(350);
  for (let i = 0; i < 20 && (await revs(page)).length; i++) await page.waitForTimeout(150); // slow WebKit runners
  assert.equal((await revs(page)).length, 0, "never synced: gone");

  await answer(page, "wrong");
  /* as if a sync ran while the answer was on screen */
  await page.evaluate(() => dbAll("revs").then(([r]) => {
    delete r.q;
    r.sy = 0;
    return revPut(r);
  }));
  await page.keyboard.press("u");
  await page.waitForTimeout(350);
  for (let i = 0; i < 20 && !(await revs(page))[0]?.x; i++) await page.waitForTimeout(150);
  const [r] = await revs(page);
  assert.deepEqual([r.x, r.v, r.q], [1, 1, 1], "kept, marked undone, to sync again");
  assert.equal((await page.evaluate(() => revsQueued())).length, 1);
  assert.deepEqual(errors, []);
});

test("B6: Undo while a sync is sending the answer marks it undone, so the undo reaches the server too", async () => {
  const { page, errors } = await fresh();
  await startSession(page, "p");
  await answer(page, "wrong");
  /* hold the push open, as on a slow connection */
  await page.evaluate(() => {
    LS.set("clInit", "1");
    window.api = async (m, p, b) => {
      window.sent = b.reviews.map((r) => r.id);
      await new Promise((r) => (window.release = r));
      return { reviews: b.reviews.length, skew: 0, now: Date.now() };
    };
    window.pushing = clPushRevs();
  });
  await page.waitForFunction(() => window.release);
  await page.keyboard.press("u");
  await page.waitForTimeout(350);
  const out = await page.evaluate(async () => {
    window.release();
    await window.pushing;
    return { sent: window.sent.length, log: await dbAll("revs"), queued: (await revsQueued()).length };
  });
  assert.equal(out.sent, 1, "the server got the answer");
  assert.equal(out.log.length, 1, "kept on the device");
  assert.deepEqual([out.log[0].x, out.log[0].v], [1, 1], "marked undone");
  assert.equal(out.queued, 1, "the undo waits to be sent");
  /* with no sync running, Undo of an answer that never left the device still just removes it */
  await answer(page, "wrong");
  await page.keyboard.press("u");
  await page.waitForTimeout(350);
  assert.equal((await revs(page)).length, 1);
  assert.deepEqual(errors, []);
});

test("Mark correct changes the logged answer instead of adding one", async () => {
  const { page, errors } = await fresh();
  await startSession(page, "p");
  await answer(page, "wrong");
  const [before] = await revs(page);
  assert.equal(before.g, 1);
  await page.click("#ov");
  await page.waitForTimeout(350);
  const log = await revs(page);
  assert.equal(log.length, 1);
  assert.equal(log[0].id, before.id);
  assert.equal(log[0].t, before.t, "the answer time stays");
  assert.equal(log[0].ms, before.ms);
  assert.deepEqual([log[0].g, log[0].v], [3, 1]);
  assert.ok(log[0].iv >= 1, "scheduled as a right answer");
  assert.deepEqual(errors, []);
});

test("flashcards log their rating; the Simple scheduler logs no FSRS state", async () => {
  const prog = { m: { e: { 0: { b: 3, d: 1, s: 3, r: 3, w: 0, t: Date.now() - 5 * DAY } } } };
  const { page, errors } = await fresh({ "mode@d1": "e", sched: "simple" }, prog);
  await page.evaluate(() => openDeck("d1"));
  await page.waitForTimeout(250);
  await page.evaluate(() => $("pfc").click());
  await page.waitForTimeout(400);
  await page.keyboard.press("Space");
  await page.waitForTimeout(300);
  await page.keyboard.press("4");
  await page.waitForTimeout(300);
  const [r] = await revs(page);
  assert.equal(r.g, 4, "Easy");
  assert.equal(r.mode, "e");
  assert.equal(r.S, undefined);
  assert.equal(r.S0, undefined);
  assert.ok(r.iv >= 1);
  assert.deepEqual(errors, []);
});

test("a backup carries the review log; restoring it twice adds each answer once", async () => {
  const a = await fresh();
  await startSession(a.page, "p");
  await answer(a.page, await a.page.evaluate(() => cur.c.p));
  await a.page.click("#go");
  await a.page.waitForTimeout(300);
  await answer(a.page, "wrong");
  await a.page.evaluate(() => dbAll("revs").then(([r]) => {
    r.sy = 0;
    delete r.q;
    return revPut(r);
  }));
  const mine = await revs(a.page);
  const file = await a.page.evaluate(() => buildExport());
  assert.equal(file.revs.length, 2);
  assert.ok(file.revs.every((r) => r.q === undefined && r.sy === undefined), "this device's sync state stays out of the file");

  const b = await fresh();
  await b.page.evaluate(async (f) => {
    await importProgress(f);
    await importProgress(f);
  }, file);
  const got = await revs(b.page);
  assert.deepEqual(got.map((r) => r.id), mine.map((r) => r.id));
  assert.ok(got.every((r) => r.q === 1), "restored answers sync from this device too");
  assert.deepEqual(got.map((r) => [r.g, r.S]), mine.map((r) => [r.g, r.S]));
  /* a damaged entry is skipped, the rest still restore */
  await b.page.evaluate(() => importProgress({ v: 3, decks: [], revs: [{ id: "x" }, { id: "rev-from-file-1", deck: "B", card: "k", mode: "h", t: 9, g: 2, v: 0, el: 0, iv: 1 }, "junk"] }));
  assert.equal((await revs(b.page)).length, 3);
  assert.deepEqual([...a.errors, ...b.errors], []);
});
