/* The finish screen: the ticket gets its stamp, the 滿分 seal on a perfect ride, the words that come back tomorrow,
   and the stamp sounds (recorded, cached with the icons). */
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

/* a ride on Lesson 1; arrive: every word of the lesson learned (its stamp is earned now); back: how many of them come
   back tomorrow (the rest in 4 days) */
async function ride({ arrive = true, right = 7, total = 7, back = 3, reducedMotion } = {}) {
  const o = await openApp(app, { reducedMotion });
  await seed(o.page, { cards, local: { si: "0", aa: "0", ob: "1" } });
  await startSession(o.page, "p");
  await o.page.evaluate(async ([arrive, right, total, back]) => {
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
    fromHome = true;
    await finishSession({ right, total, missed: [] });
  }, [arrive, right, total, back]);
  await o.page.waitForTimeout(200);
  return o;
}

test("arriving: the ticket is stamped, 滿分 on a perfect ride, the next station and tomorrow's words", async () => {
  const { page, errors } = await ride();
  assert.match(await page.innerText("#dm"), /到站 You made it/);
  assert.match(await page.innerText("#dtk"), /Arrived/);
  assert.match(await page.innerText("#dtt"), /^淡水\s+Tamsui$/, "Book 1 lesson 1 is 淡水");
  assert.equal(await page.getAttribute("#dstamp", "aria-label"), "Stamp: 淡水 Tamsui");
  assert.equal(await page.locator("#dstamp .fin-seal").count(), 1, "滿分 seal");
  assert.match(await page.innerText("#dnext"), /Next station\s+紅樹林\s+Hongshulin\s+紅02/);
  assert.match(await page.innerText("#dln"), /淡水信義線\s*Tamsui-Xinyi Line\s*紅01/);
  assert.match(await page.innerText("#dback"), /These 3 come back tomorrow/);
  assert.equal(await page.locator("#dback .fin-w span").count(), 3);
  assert.match(await page.innerText("#dstats"), /7\/7\s+right/);
  assert.equal(await page.locator("#dnew .scell").count(), 0, "the station's stamp isn't repeated below");
  assert.equal(await page.isVisible("#dgo"), true);
  assert.equal(await page.innerText("#dgo"), "Ride to 紅樹林");
  assert.equal(await page.innerText("#again"), "Home");
  assert.deepEqual(errors, []);
});

test("a ride that doesn't reach the station: the day's ride stamp, no seal when a word was missed", async () => {
  const { page, errors } = await ride({ arrive: false, right: 5, back: 1 });
  assert.match(await page.innerText("#dtk"), /Toward/);
  assert.match(await page.innerText("#dts"), /of 7 words learned/);
  assert.match(await page.getAttribute("#dstamp", "aria-label"), /^Ride stamp/);
  assert.equal(await page.locator("#dstamp .fin-seal").count(), 0);
  assert.equal(await page.isVisible("#dnext"), false);
  assert.match(await page.innerText("#dback"), /This one comes back tomorrow/);
  assert.deepEqual(errors, []);
});

test("nothing due tomorrow: no line for it; reduced motion: the stamps fade in, nothing moves", async () => {
  const { page, errors } = await ride({ back: 0, reducedMotion: "reduce" });
  assert.equal(await page.isVisible("#dback"), false);
  assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector("#dstamp svg")).animationName), "fade");
  assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector("#dtix")).animationName), "none");
  assert.deepEqual(errors, []);
});

test("drills get no 滿分 seal and no Next station", async () => {
  const { page, errors } = await ride();
  await page.evaluate(() => finishSession({ right: 6, total: 6, kind: "mw", title: "Measure words" }));
  await page.waitForTimeout(200);
  assert.equal(await page.locator("#dstamp .fin-seal").count(), 0);
  assert.equal(await page.isVisible("#dgo"), false);
  assert.match(await page.innerText("#dsub"), /6 of 6 right/);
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
