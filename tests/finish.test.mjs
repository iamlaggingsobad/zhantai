/* The end of a session (src/session-end.ts): what was done as a line on the lesson's screen, the words missed opened inside it, a stamp
   of its own only for a perfect one; and the stamp sounds (recorded, cached with the icons). Home's ride: ride.test.mjs. */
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

/* a session on Lesson 1 from its book. arrive: every word of the lesson learned (its stamp is earned now); back: how many of them come
   back tomorrow (the rest in 4 days); missed: the cards missed */
async function ride({ arrive = true, right = 7, total = 7, back = 3, missed = [], ...opt } = {}) {
  const o = await openApp(app, opt);
  await seed(o.page, { cards, local: { si: "0", aa: "0", ob: "1" } });
  await startSession(o.page, "p");
  await o.page.evaluate(async ([arrive, right, total, back, missed]) => {
    const g = cur.c.g;
    const m = sess.mk || sess.a;
    prog.m = prog.m || {};
    prog.m[m] = prog.m[m] || {};
    seen = new Set();
    let k = 0;
    // tomorrow at noon: "now + 1.2 days" falls the day after tomorrow once it's past about 7 pm
    const noon1 = new Date(new Date().setHours(36, 0, 0, 0)).getTime();
    deck.cards.forEach((c, i) => {
      if (c.g === g) {
        prog.m[m][i] = { b: arrive || k % 2 ? 2 : 0, d: k < back ? noon1 : Date.now() + 4 * 86400000, s: 1, r: 1, w: 0 };
        seen.add(i);
        k++;
      }
    });
    await dbPut("prog", prog);
    await finishSession({ right, total, missed: missed.map((i) => ({ i, c: deck.cards[i] })) });
  }, [arrive, right, total, back, missed]);
  await o.page.waitForTimeout(200);
  return o;
}
const rows = (page) => page.$$eval("#lsm .ls-el>li", (ls) => ls.map((l) => [l.querySelector(".ls-ec>b").textContent, l.querySelector("small")?.textContent || ""]));

test("every word right: only that gets the teacher's 很棒; new stamps and tomorrow's words are said", async () => {
  const { page, errors } = await ride();
  assert.match(await page.innerText("#lsm h2"), /完成\s+Practice done/);
  const r = await rows(page);
  assert.deepEqual(r[0], ["7 of 7 words kept", "Every one, first try"]);
  assert.equal(await page.getAttribute("#lsm .ls-all .ik", "data-k"), "hen");
  assert.match(r[1][0], /new stamp/);
  assert.ok(await page.locator("#lsm .ls-st .scell").count() >= 1, "the station's stamp is one of them");
  assert.deepEqual(r[2], ["3 words back tomorrow", "The rest later, as well as you knew them"]);
  // every circle sits on the line, which is the line page's
  const off = await page.$$eval("#lsm .ls-el .lp-pt", (ps) => ps.map((p) => { const c = p.querySelector(".lp-ci").getBoundingClientRect(), s = getComputedStyle(p, "::before"); return Math.abs(p.getBoundingClientRect().left + parseFloat(s.left) + parseFloat(s.width) / 2 - (c.left + c.width / 2)); }));
  assert.ok(off.length === 3 && off.every((d) => d < 0.6), "off the line: " + off);
  assert.equal(await page.innerText("#lsnx"), "Back to book");
  assert.equal(await page.innerText("#lsq"), "Again");
  const [main, quiet] = await page.evaluate(() => ["lsnx", "lsq"].map((i) => { const { left, top, bottom, width, height } = $(i).getBoundingClientRect(); return { left, top, bottom, width, height }; }));
  assert.ok(main.bottom <= quiet.top && main.left === quiet.left && main.width === quiet.width && main.height === quiet.height, "the main button on top of the other, the same size: " + JSON.stringify([main, quiet]));
  await page.click("#lsq");
  await page.waitForFunction(() => cur_() === "quiz" && cur);
  assert.deepEqual(errors, []);
});

test("some missed: they open inside the line, four on a phone and the rest a tap away; no stamp", async () => {
  const { page, errors } = await ride({ arrive: false, right: 1, back: 1, missed: [0, 1, 2, 3, 4, 5], device: "android" });
  assert.deepEqual((await rows(page))[0], ["1 of 7 words kept", "6 to look at again"]);
  assert.equal(await page.locator("#lsm .ik").count(), 0);
  assert.equal(await page.locator("#lsm .ls-mr").count(), 4);
  assert.match(await page.innerText("#lsm .ls-mr"), /\S+\s+\S+/);
  assert.equal(await page.innerText("#lsm .ls-more"), "Show 2 more");
  await page.click("#lsm .ls-more");
  assert.equal(await page.locator("#lsm .ls-mr").count(), 6);
  assert.equal(await page.getAttribute("#lsm .ls-more", "aria-expanded"), "true");
  await page.click("#lsm .ls-more");
  assert.equal(await page.locator("#lsm .ls-mr").count(), 4);
  assert.deepEqual(errors, []);
});

test("nothing due tomorrow: no line for it; ×, Escape and back leave like the main button", async () => {
  const { page, errors } = await ride({ back: 0 });
  assert.ok(!(await rows(page)).some((r) => /tomorrow/.test(r[0])));
  await page.click("#lsb");
  await page.waitForFunction(() => cur_() === "dk");
  await page.evaluate(() => finishSession({ right: 1, total: 1 }));
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => cur_() === "dk");
  assert.deepEqual(errors, []);
});

test("a drill: its own words, no stamps of a ride, and once more", async () => {
  const { page, errors } = await ride();
  await page.evaluate(() => finishSession({ right: 6, total: 6, kind: "tone", title: "Tone drill\nNo tone mix-ups" }));
  await page.waitForTimeout(200);
  assert.match(await page.innerText("#lsm"), /Tone drill done\s+No tone mix-ups\s+6 of 6 right/);
  assert.equal(await page.innerText("#lsq"), "Again");
  assert.deepEqual(errors, []);
});

test("every sound plays without errors, and the ride's sounds are there for the lesson header", async () => {
  const { page, errors } = await ride();
  const names = ["right", "wrong", "almost", "deal", "fback", "ffront", "depart", "arrive", "good", "ticket", "seal", "newst", "newtap", "pnext", "pback", "on", "off", "pick", "saved", "sopen", "sclose"];
  await page.evaluate((ns) => {
    ns.forEach((n, i) => sfx(n, i * 0.08));
    rideSfx.depart();
    rideSfx.arrive(0.1);
    rideSfx.good(0.2);
  }, names);
  await page.waitForTimeout(300);
  assert.deepEqual(errors, []);
});
