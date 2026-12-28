/* The help button: Hint, then More help, then Show answer. In v1.7.1 More help showed the whole card, so it gave the
   answer away just like Show answer. Now it shows the rest of the card with the asked field still half blanked out. */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { serveApp, openApp, closeBrowser, seed, startSession } from "./helpers/app.mjs";

let app;
before(async () => {
  app = await serveApp();
});
after(async () => {
  await closeBrowser();
  await app.close();
});

const cards = [{ h: "蘋果", p: "píng guǒ", e: "apple", x: "我買了一個蘋果。", xp: "wǒ mǎi le yí ge píng guǒ 。", xe: "I bought an apple.", g: "B1L02" }];

for (const [mode, answer, partial] of [["h", "蘋果", "蘋＿"], ["p", "píng guǒ", "pí__ gu_"], ["e", "apple", "app__"]]) {
  test(`More help doesn't show the answer (typing ${mode})`, async () => {
    const { page, context, errors } = await openApp(app);
    await seed(page, { cards, local: { si: "0", aa: "0", rb: "0" } });
    await startSession(page, mode);
    await page.click("#hint");
    assert.match(await page.textContent("#hb"), /Hint/);
    await page.click("#hint");
    const ip = await page.innerText("#ip");
    assert.ok(ip.includes(partial), "half of the answer: " + ip);
    const shown = mode === "h" ? ip.replace("蘋＿", "") : ip;
    assert.ok(!shown.includes(answer), "the answer itself isn't shown: " + ip);
    assert.ok((await page.innerText("#quiz")).includes(mode === "h" ? "píng guǒ" : "蘋果"), "the rest of the card is");
    assert.equal(await page.isVisible("#ip"), true);

    await page.click("#hint");
    assert.ok((await page.innerText("#qp")).includes("蘋"), "Show answer fills in the card");
    assert.equal(await page.isVisible("#ip"), false, "the half-blanked card goes away");
    assert.deepEqual(errors, []);
    await context.close();
  });
}

test("a one-character word isn't given away by Hint or More help", async () => {
  const { page, context, errors } = await openApp(app);
  await seed(page, { cards: [{ h: "個", p: "ge", e: "general measure word", x: "我買了一個蘋果。", g: "B1L02" }], local: { si: "0", aa: "0", rb: "0" } });
  await startSession(page, "h");
  await page.click("#hint");
  const hint = await page.textContent("#hb");
  assert.ok(hint.includes("＿ (g_)"), "the start of the pinyin: " + hint);
  assert.ok(!hint.includes("個"), hint);
  await page.click("#hint");
  const ip = await page.innerText("#ip");
  assert.ok(!ip.includes("個"), "More help hides it too: " + ip);
  assert.ok((await page.innerText("#quiz")).includes("ge"), "the pinyin is on the card");
  assert.deepEqual(errors, []);
  await context.close();
});

/* B12: on an iPhone-sized screen More help repeated the whole question, which pushed the answer box under the bottom
   buttons. Now it adds only what the question doesn't show, and the box stays on screen. */
test("More help adds only what the question doesn't show, and the answer box stays on an iPhone-sized screen", async () => {
  const { page, context, errors } = await openApp(app, { device: "iphone" });
  await seed(page, { cards: [{ h: "李明華", p: "lǐ míng huá", e: "a man from Taiwan", x: "李明華是來自台灣的優秀工程師。", xp: "lǐ míng huá shì lái zì tái wān de yōu xiù gōng chéng shī 。", xe: "Li Minghua is an outstanding engineer from Taiwan.", g: "B1L01" }], local: { si: "0", aa: "0", rb: "0" } });
  await startSession(page, "h");
  await page.click("#hint");
  await page.click("#hint");
  const ip = await page.innerText("#ip");
  assert.ok(ip.includes("李明"), "the half-blanked hanzi: " + ip);
  assert.ok(!ip.includes("a man from Taiwan"), "the English is on the question already: " + ip);
  assert.ok(!ip.includes("是來自台灣"), "so is the example: " + ip);
  // fonts in, small movements done (the LED board's never ends)
  await page.evaluate(() => Promise.all([document.fonts.ready, ...document.getAnimations().filter((x) => x.effect.getTiming().iterations !== Infinity).map((x) => x.finished.catch(() => {}))]));
  await page.evaluate(() => window.scrollTo(0, 0));
  const box = await page.locator("#ansbox input").boundingBox();
  const vh = await page.evaluate(() => innerHeight);
  const bar = await page.evaluate(() => Math.min(...["#hint", "#go"].map((s) => document.querySelector(s).getBoundingClientRect().top)));
  assert.ok(box.y + box.height <= Math.min(vh, bar), `the answer box (bottom ${Math.round(box.y + box.height)}) is above the buttons (${Math.round(bar)}) and on screen (${vh})`);
  assert.deepEqual(errors, []);
  await context.close();
});

/* the hint line sat under the keyboard tip, below the bottom buttons on an iPhone-sized screen (v1.7.4 screenshots) */
test("the hint shows right under the answer box, on screen on an iPhone-sized screen", async () => {
  const { page, context, errors } = await openApp(app, { device: "iphone" });
  await seed(page, { cards, local: { si: "0", aa: "0", rb: "0" } });
  await startSession(page, "h");
  await page.click("#hint");
  // fonts in, small movements done (the LED board's never ends)
  await page.evaluate(() => Promise.all([document.fonts.ready, ...document.getAnimations().filter((x) => x.effect.getTiming().iterations !== Infinity).map((x) => x.finished.catch(() => {}))]));
  await page.evaluate(() => window.scrollTo(0, 0));
  const hb = await page.locator("#hb").boundingBox();
  const bar = await page.evaluate(() => Math.min(innerHeight, ...["#hint", "#go"].map((s) => document.querySelector(s).getBoundingClientRect().top)));
  assert.ok(await page.isVisible("#kbtip"), "the keyboard tip is showing too");
  assert.ok(hb.y + hb.height <= bar, `the hint (bottom ${Math.round(hb.y + hb.height)}) is above the buttons (${Math.round(bar)})`);
  assert.deepEqual(errors, []);
  await context.close();
});
