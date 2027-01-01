/* The beginner's guide: the welcome tour (the four tabs and Depart), first-ride tips with a spotlight (the card, typing,
   Hint, then why the word comes back), one-time tips on Home's ride and on Change ride, Skip tips, and the guide's
   8 chapters in Settings, whose Show me buttons ring the real buttons. */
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

/* the tip showing; with want, waits (up to 5 s) for that tip first, since the next tip comes in after the last one goes.
   Also waits for Got it to take the focus (a moment after the tip shows), so a key pressed next reaches the tip. */
const tip = (page, want) => (want ? page.waitForSelector(`#tipl[data-tip="${want}"]`, { timeout: 5000 }).catch(() => {}) : page.waitForSelector("#tipl"))
  .then(() => page.waitForFunction(() => document.activeElement && document.activeElement.id === "tipgo", null, { timeout: 2000 }).catch(() => {}))
  .then(() => page.getAttribute("#tipl", "data-tip"));
const seen = (page) => page.evaluate(() => localStorage.getItem("tips") || "");
/* the welcome tour, seen: so it doesn't come first in tests about the other tips */
const TOUR = "t-home,t-dep,t-trip,t-prac,t-book,t-set";

async function fresh(opts = {}, local = { tips: "ticket," + TOUR }) {
  const o = await openApp(app, { tips: true, ...opts });
  await seed(o.page, { cards: cards.slice(0, 3), local: { si: "0", aa: "0", ob: "1", ...local } });
  return o;
}

test("first ride: card, typing and Hint tips on the first card, then why the word comes back; each only once", async () => {
  const { page, context, errors } = await fresh();
  await startSession(page, "p");
  assert.equal(await tip(page, "card"), "card");
  assert.match(await page.innerText("#tipl"), /First ride, tip 1 of 4/);
  await page.keyboard.press("Enter");
  assert.equal(await tip(page, "type"), "type");
  assert.match(await page.innerText("#tipl"), /lao3 shi1 becomes lǎoshī/);
  await page.click("#tipgo");
  assert.equal(await tip(page, "hint"), "hint");
  await page.keyboard.press("Escape");
  await page.waitForSelector("#tipl", { state: "detached" });
  assert.equal(await page.isVisible("#quiz"), true, "Esc closes the tip, not the ride");
  await page.fill("#ansbox input", await page.evaluate(() => cur.c.p));
  await page.keyboard.press("Enter");
  assert.equal(await tip(page, "next"), "next");
  assert.match(await page.innerText("#tipt"), /^Why (in \d+ days|tomorrow)\?$/);
  await page.click("#tipgo");
  assert.deepEqual((await seen(page)).split(",").sort(), ["card", "hint", "next", "t-book", "t-dep", "t-home", "t-prac", "t-set", "t-trip", "ticket", "type"]);
  await page.click("#go");
  await page.waitForTimeout(700);
  assert.equal(await page.$("#tipl"), null, "no tips on the next card");
  assert.deepEqual(errors, []);
  await context.close();
});

test("Skip tips turns every tip off", async () => {
  const { page, context, errors } = await fresh();
  await startSession(page, "p");
  assert.equal(await tip(page, "card"), "card");
  await page.click("#tipx");
  await page.waitForSelector("#tipl", { state: "detached" });
  assert.equal(await page.evaluate(() => localStorage.getItem("tipx")), "1");
  await page.fill("#ansbox input", await page.evaluate(() => cur.c.p));
  await page.keyboard.press("Enter");
  await page.waitForSelector("#fb.ok");
  await page.waitForTimeout(900);
  assert.equal(await page.$("#tipl"), null);
  assert.deepEqual(errors, []);
  await context.close();
});

test("one-time tips: what the ride holds, and what 字 / 拼 / A mean in Change ride", async () => {
  const { page, context, errors } = await fresh({ colorScheme: "dark" }, { tips: TOUR });
  assert.equal(await tip(page, "ticket"), "ticket");
  assert.match(await page.innerText("#tipl"), /New words: words you haven't seen yet/);
  await page.click("#tipgo");
  await page.reload();
  await page.waitForFunction(() => typeof appReady === "undefined" || appReady);
  await page.waitForTimeout(1000);
  assert.equal(await page.$("#tipl"), null, "shown once");
  await page.evaluate(() => openDeck("d1"));
  await page.waitForTimeout(250);
  await page.evaluate(() => openRide());
  assert.equal(await tip(page, "modes"), "modes");
  const t = await page.innerText("#tipl");
  assert.match(t, /字 Hanzi: see pinyin and meaning, type the characters/);
  assert.match(t, /A English: see 老師, type teacher/);
  await page.click("#tipgo");
  assert.deepEqual(errors, []);
  await context.close();
});

test("the welcome tour: Home, Depart and the tabs, each ringing the real button, then what's on the ride; once", async () => {
  const { page, context, errors } = await fresh({ viewport: { width: 390, height: 844 } }, {});
  assert.equal(await tip(page, "t-home"), "t-home");
  assert.match(await page.innerText("#tipl"), /Welcome tour, 1 of 6/);
  const ring = await page.evaluate(() => {
    const a = document.querySelector(".tip-o").getBoundingClientRect(), b = document.querySelector("#tbhome").getBoundingClientRect();
    return a.left <= b.left && a.right >= b.right && a.top <= b.top && a.bottom >= b.bottom;
  });
  assert.ok(ring, "the ring goes round the real Home tab");
  await page.click("#tipgo");
  assert.equal(await tip(page, "t-dep"), "t-dep");
  await page.click("#tipgo");
  assert.equal(await tip(page, "t-trip"), "t-trip");
  await page.click("#tipgo");
  assert.equal(await tip(page, "t-prac"), "t-prac");
  await page.click("#tipgo");
  assert.equal(await tip(page, "t-book"), "t-book");
  await page.click("#tipgo");
  assert.equal(await tip(page, "t-set"), "t-set");
  assert.equal(await page.innerText("#tipgo"), "Done");
  await page.click("#tipgo");
  assert.equal(await tip(page, "ticket"), "ticket", "then what's on the ride");
  await page.click("#tipgo");
  await page.reload();
  await page.waitForFunction(() => typeof appReady === "undefined" || appReady);
  await page.waitForTimeout(1200);
  assert.equal(await page.$("#tipl"), null, "shown once");
  assert.deepEqual(errors, []);
  await context.close();
});

test("Skip tips in the tour stops it, and Settings can take it again", async () => {
  const { page, context, errors } = await fresh({ viewport: { width: 1280, height: 860 } }, {});
  assert.equal(await tip(page, "t-home"), "t-home");
  await page.click("#tipx");
  await page.waitForSelector("#tipl", { state: "detached" });
  await page.waitForTimeout(900);
  assert.equal(await page.$("#tipl"), null, "no ticket tip after Skip tips");
  await page.click("#tbset");
  await page.click('#sp-main [data-go="guide"]');
  await page.click("#gdtour");
  assert.equal(await tip(page, "t-home"), "t-home");
  assert.match(await page.innerText("#tipl"), /Welcome tour, 1 of 6/);
  assert.equal(await page.isVisible("#set"), false, "Settings closed for the tour");
  await page.keyboard.press("Escape");
  assert.equal(await tip(page, "t-dep"), "t-dep");
  assert.deepEqual(errors, []);
  await context.close();
});

test("the guide: two taps from Settings, eight chapters on a line, read ones marked, Show me rings the real tabs", async () => {
  const { page, context, errors } = await fresh({ viewport: { width: 1280, height: 860 } }, { tipx: "1" });
  await page.click("#tbset");
  await page.click('#sp-main [data-go="guide"]');
  await page.waitForSelector("#sp-guide:not(.hid)");
  assert.equal(await page.innerText("#sett"), "Beginner’s guide");
  assert.equal(await page.locator("#gdl li").count(), 8);
  assert.match(await page.innerText("#gdgo"), /^Start: Install the app/);
  await page.click("#gdgo");
  await page.waitForSelector("#sp-g1:not(.hid)");
  assert.equal(await page.getAttribute("#gdins .gd-dv:first-child", "data-dv"), "pc", "this device's steps first");
  assert.equal(await page.isVisible("#gdins .gd-dv:first-child .gd-me"), true);
  assert.equal(await page.locator("#gdins .gd-me:not(.hid)").count(), 1);
  await page.click("#sp-g1 [data-gnext]");
  await page.waitForSelector("#sp-g2:not(.hid)");
  assert.equal(await page.locator("#sp-g2 .gd-md li").count(), 4, "the four tabs");
  await page.click("#setbk");
  await page.waitForSelector("#sp-guide:not(.hid)");
  assert.equal(await page.locator("#gdl li.rd").count(), 2);
  assert.match(await page.innerText("#gdgo"), /^Continue: Depart, lessons and reviews/);
  const w = await page.evaluate(() => document.querySelector("#gdl").getBoundingClientRect().width);
  assert.ok(w <= 600, "no wider than a page's rows on a computer: " + w);
  await page.click('#gdl [data-go="g5"]');
  await page.waitForSelector("#sp-g5:not(.hid)");
  assert.equal(await page.locator("#sp-g5 .gd-tn li").count(), 5, "the five tones");
  assert.match(await page.innerText("#sp-g5"), /Type v for ü/);
  await page.click("#setbk");
  await page.click("#gdtips");
  assert.equal(await page.evaluate(() => localStorage.getItem("tipx") + "|" + localStorage.getItem("tips")), "0|");
  assert.equal(await page.isVisible("#setbk"), false, "a computer has the list beside it: no way back needed");
  assert.match(await page.innerText("#sum-guide"), /3 of 8 read/);
  await page.click('#sp-main [data-go="guide"]');
  await page.click('#gdl [data-go="g2"]');
  await page.click('#sp-g2 [data-show="tabs"]');
  assert.equal(await tip(page, "t-home"), "t-home");
  assert.match(await page.innerText("#tipl"), /Show me, 1 of 5/);
  assert.deepEqual(errors, []);
  await context.close();
});
