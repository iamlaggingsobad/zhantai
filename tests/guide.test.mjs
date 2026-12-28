/* The beginner's guide (UI revamp phase 9): first-ride tips with a spotlight (the card, typing, Hint, then why the word
   comes back), one-time tips on Home's ride and on Change ride, Skip tips, and the guide's 5 chapters in Settings. */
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

async function fresh(opts = {}, local = { tips: "ticket" }) {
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
  assert.deepEqual((await seen(page)).split(",").sort(), ["card", "hint", "next", "ticket", "type"]);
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
  const { page, context, errors } = await fresh({ colorScheme: "dark" }, {});
  assert.equal(await tip(page, "ticket"), "ticket");
  assert.match(await page.innerText("#tipl"), /New: words you haven't seen yet/);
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

test("the guide: two taps from Settings, five chapters on a line, read ones marked, tips can be shown again", async () => {
  const { page, context, errors } = await fresh({ viewport: { width: 1280, height: 860 } }, { tipx: "1" });
  await page.click("#tbset");
  await page.click('#sp-main [data-go="guide"]');
  await page.waitForSelector("#sp-guide:not(.hid)");
  assert.equal(await page.innerText("#sett"), "Beginner’s guide");
  assert.equal(await page.locator("#gdl li").count(), 5);
  assert.match(await page.innerText("#gdgo"), /^Start: How a ride works/);
  await page.click("#gdgo");
  await page.waitForSelector("#sp-g1:not(.hid)");
  await page.click("#sp-g1 [data-gnext]");
  await page.waitForSelector("#sp-g2:not(.hid)");
  assert.equal(await page.locator("#sp-g2 .gd-tn li").count(), 5, "the five tones");
  assert.match(await page.innerText("#sp-g2"), /Type v for ü/);
  await page.click("#setbk");
  await page.waitForSelector("#sp-guide:not(.hid)");
  assert.equal(await page.locator("#gdl li.rd").count(), 2);
  assert.match(await page.innerText("#gdgo"), /^Continue: Why words come back/);
  const w = await page.evaluate(() => document.querySelector("#sp-guide").getBoundingClientRect().width);
  assert.ok(w <= 520, "a centred column on a computer: " + w);
  await page.click("#gdtips");
  assert.equal(await page.evaluate(() => localStorage.getItem("tipx") + "|" + localStorage.getItem("tips")), "0|");
  await page.click("#setbk");
  assert.match(await page.innerText("#sum-guide"), /2 of 5 read/);
  assert.deepEqual(errors, []);
  await context.close();
});
