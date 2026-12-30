/* Text boxes on the book pages (src/mark-text.ts). The real server code answers. */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { serveApp, closeBrowser, PHONE } from "./helpers/app.mjs";
import { startApi } from "./helpers/api.mjs";
import { fillBooks, reader, openBook, drag, tapAt, marks, sync } from "./helpers/books.mjs";

let app, api;
before(async () => {
  app = await serveApp();
  api = await startApi(app.url);
  await fillBooks(app, api);
});
after(async () => {
  await closeBrowser();
  await api.close();
  await app.close();
});
const near = (a, b, d = 0.012) => Math.abs(a - b) < d;
const type = (page, text) => page.evaluate((text) => {
  const t = document.querySelector(".mk-x.on [contenteditable]");
  t.textContent = text;
  t.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText" }));
}, text);

test("on a computer: tapped in and written on the page; larger, wider, moved; what is done while writing is one step", async () => {
  const { page, context, errors } = await reader(app, api, "text", { device: "desktop" });
  await openBook(page);
  await page.click("#bph");
  await page.click('#mkt [data-a="x"]');
  await tapAt(page, 0.3, 0.4);
  assert.equal(await page.evaluate(() => document.activeElement.closest(".mk-x")?.classList.contains("on")), true, "ready to type");
  assert.equal(await page.isVisible("#mke"), false);
  await type(page, "捷運\n");
  await page.click('.mk-xb [data-by="1"]');
  assert.equal(await page.evaluate(() => document.activeElement.textContent), "捷運\n", "still being written");
  await tapAt(page, 0.7, 0.8);
  let [t] = await marks(page);
  assert.deepEqual([t.k, t.text, t.look.s, t.look.c], ["x", "捷運", 4.8, 0]);
  assert.ok(near(t.look.x, 0.3) && t.look.y < 0.4 && t.look.y > 0.35, JSON.stringify(t.look));
  assert.equal((await marks(page)).length, 1, "the tap beside it only ends the writing");
  assert.equal(await page.locator(".mk-x.on,.mk-xb").count(), 0, "and the box is closed");

  // at the page's edges its buttons turn inward
  await tapAt(page, 0.75, 0.05);
  assert.equal(await page.evaluate(() => document.querySelector(".mk-xb").className), "mk-xb dn rt");
  await tapAt(page, 0.7, 0.8);
  assert.equal((await marks(page)).length, 1, "a box with nothing in it is not kept");

  await drag(page, [[t.look.x + 0.02, t.look.y + 0.02], [t.look.x + 0.22, t.look.y + 0.12]]);
  const [m] = await marks(page);
  assert.ok(near(m.look.x, t.look.x + 0.2) && near(m.look.y, t.look.y + 0.1));
  await tapAt(page, m.look.x + 0.02, m.look.y + 0.02);
  const g = await page.evaluate(() => {
    const r = document.querySelector(".mk-gr").getBoundingClientRect(), c = bpCell(bp.at).getBoundingClientRect();
    return [(r.left + r.width / 2 - c.left) / c.width, (r.top + r.height / 2 - c.top) / c.height];
  });
  await drag(page, [g, [g[0] - 0.1, g[1]]]);
  await page.keyboard.press("Escape");
  [t] = await marks(page);
  assert.ok(near(t.look.w, m.look.w - 0.1), t.look.w + " from " + m.look.w);
  await page.click("#mku");
  assert.ok(near((await marks(page))[0].look.w, m.look.w));
  await page.click("#mku");
  await page.click("#mku");
  assert.equal((await marks(page)).length, 0);
  for (let i = 0; i < 3; i++) {
    await page.click("#mkr");
  }
  assert.deepEqual((await marks(page))[0], t);

  // the next one starts with the size last used; one left empty is gone
  await tapAt(page, 0.2, 0.7);
  assert.match(await page.evaluate(() => document.querySelector(".mk-x.on").style.fontSize), /^4\.8/);
  await page.keyboard.press("Escape");
  assert.equal((await marks(page)).length, 1);
  assert.deepEqual(errors, []);
  await context.close();
});

test("on a phone: written on the sheet, and shown on the page while it is; the marker goes through it", async () => {
  const { page, context, errors } = await reader(app, api, "textp", { device: PHONE });
  await openBook(page);
  await page.click("#bph");
  await page.click('#mkt [data-a="x"]');
  await tapAt(page, 0.3, 0.4);
  assert.equal(await page.innerText("#mket"), "Text box");
  await page.fill("#mkei", "晚上");
  assert.equal(await page.innerText("#bps .mk-x span"), "晚上");
  await page.click('#mkez [data-by="-1"]');
  assert.equal(await page.inputValue("#mkei"), "晚上");
  await page.click("#mkeo");
  const [t] = await marks(page);
  assert.deepEqual([t.text, t.look.s], ["晚上", 3]);
  await page.click('#mkt [data-a="h"]');
  await drag(page, [[t.look.x + 0.02, t.look.y + 0.01], [t.look.x + 0.2, t.look.y + 0.01]]);
  assert.deepEqual((await marks(page)).map((m) => m.k), ["x", "h"], "marked over, not moved");
  await sync(page);
  assert.equal(await page.evaluate(async () => (await mkQueued()).length), 0);
  await page.click("#mkl");
  await page.click('#mkp [data-k="x"]');
  assert.equal(await page.locator("#mkp .mk-r").count(), 1);
  assert.deepEqual(errors, []);
  await context.close();
});
