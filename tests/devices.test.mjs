/* The main path on the screens people use: an iPhone (WebKit), an Android phone (Chromium) and a computer (both).
   Open the app, start a book and answer a card by tapping, with nothing wider than the screen. */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { serveApp, openApp, closeBrowser, fixture, seed, BROWSER, openLinePage } from "./helpers/app.mjs";

let app, cards;
before(async () => {
  app = await serveApp();
  cards = await fixture("cards.json");
});
after(async () => {
  await closeBrowser();
  await app.close();
});

/* what sticks out past the right edge of the screen (makes the page wobble sideways on a phone); the train's scenery is
   long on purpose and its window cuts it off, so only the window counts; the sign cuts off its words' second copy (.two) too */
const tooWide = (page) => page.evaluate(() => {
  const w = document.documentElement.clientWidth;
  if (document.documentElement.scrollWidth > w) {
    return ["the page itself"];
  }
  return [...document.querySelectorAll("body *")]
    .filter((e) => e.offsetParent && !e.closest(".car-win *, .car-b .two") && e.getBoundingClientRect().right > w + 1)
    .map((e) => e.id || e.className || e.tagName)
    .slice(0, 5);
});

for (const device of BROWSER === "webkit" ? ["iphone", "desktop"] : ["android", "desktop"]) {
  test(`${device}: start a book and answer a card by tapping, nothing wider than the screen`, async () => {
    const { page, context, errors } = await openApp(app, { device });
    await seed(page, { cards, local: { si: "0", aa: "0", rb: "0" } });
    assert.deepEqual(await tooWide(page), [], "home");
    const tap = (sel) => (device === "desktop" ? page.click(sel) : page.tap(sel));
    await page.evaluate(() => localStorage.setItem("mode@d1", "p"));
    await tap("#tbtrip");
    await openLinePage(page, device === "desktop" ? "click" : "tap");
    await tap("#start");
    await page.waitForSelector("#ansbox input");
    assert.deepEqual(await tooWide(page), [], "the question");
    await page.fill("#ansbox input", await page.evaluate(() => cur.c.p));
    await tap("#go");
    await page.waitForSelector("#fb.ok");
    assert.deepEqual(await tooWide(page), [], "the answer card");
    const saved = await page.evaluate(() => dbGet("prog", "d1").then((p) => Object.keys(((p || {}).m || {}).p || {}).length));
    assert.equal(saved, 1);
    assert.deepEqual(errors, []);
    await context.close();
  });
}
