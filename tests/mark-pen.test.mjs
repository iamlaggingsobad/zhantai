/* The pen on the book pages (src/mark-pen.ts). The real server code answers. */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { serveApp, closeBrowser, PHONE } from "./helpers/app.mjs";
import { startApi } from "./helpers/api.mjs";
import { fillBooks, reader, openBook, drag, marks, sync } from "./helpers/books.mjs";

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
const drawn = (page) => page.locator("#bps .mk-i path").count();
const pen = async (page) => {
  await page.click("#bph");
  await page.click('#mkt [data-a="i"]');
};

test("strokes close together are one piece, those apart are not; ink and width; the eraser and undo go stroke by stroke", async () => {
  const { page, context, errors } = await reader(app, api, "pen", { device: "desktop" });
  await openBook(page);
  await pen(page);
  await drag(page, [[0.3, 0.3], [0.36, 0.3]]);
  await drag(page, [[0.33, 0.28], [0.33, 0.33]]);
  await drag(page, [[0.7, 0.7], [0.76, 0.7]]);
  let [a, b] = await marks(page);
  assert.deepEqual([a.ink.length, b.ink.length, a.look.c, a.look.n], [2, 1, 0, 1]);
  assert.ok(Math.abs(a.look.x - 0.3) < 0.002 && Math.abs(a.look.y - 0.3) < 0.002);
  assert.deepEqual(a.ink[0].slice(0, 2), [0, 0]);
  assert.ok(Math.abs(a.ink[0].at(-2) - 120) < 4, "in half thousandths of the page: " + a.ink[0]);
  assert.equal(a.ink[0].length, 4, "a straight line needs two points");
  assert.equal(await drawn(page), 3);

  await page.click('#mkt [data-a="i"]');
  await page.click('#mkt [data-a="ic1"]');
  await page.click('#mkt [data-a="iw2"]');
  await drag(page, [[0.3, 0.8], [0.36, 0.8]]);
  assert.deepEqual((await marks(page))[2].look, { ...(await marks(page))[2].look, c: 1, n: 2 });
  await page.click("#mku");
  assert.equal((await marks(page)).length, 2);

  await page.click('#mkt [data-a="e"]');
  await drag(page, [[0.35, 0.29], [0.35, 0.31]]);
  [a] = await marks(page);
  assert.deepEqual(a.off, [0], "only the stroke it went over");
  assert.equal(await drawn(page), 2);
  await page.click("#mku");
  assert.equal(await drawn(page), 3);
  await page.click("#mkr");
  assert.equal(await drawn(page), 2);
  await drag(page, [[0.32, 0.32], [0.34, 0.32]]);
  assert.equal((await marks(page)).length, 1, "with its last stroke the piece is gone");
  await page.click("#mku");
  await page.click("#mku");
  await page.click("#mku");
  assert.equal(await drawn(page), 2);
  await page.click("#mku");
  await page.click("#mku");
  assert.equal(await drawn(page), 0);
  for (let i = 0; i < 3; i++) await page.click("#mkr");
  assert.equal(await drawn(page), 3);
  assert.deepEqual(errors, []);
  await context.close();
});

test("synced: strokes erased on both devices stay erased, and an undone eraser brings its stroke back on both", async () => {
  const a = await reader(app, api, "pen2", { device: "desktop" });
  const b = await reader(app, api, "pen2", { device: "desktop" });
  await openBook(a.page);
  await pen(a.page);
  await drag(a.page, [[0.3, 0.3], [0.36, 0.3]]);
  await drag(a.page, [[0.3, 0.32], [0.36, 0.32]]);
  await drag(a.page, [[0.3, 0.34], [0.36, 0.34]]);
  assert.equal((await marks(a.page)).length, 1);
  await sync(a.page);
  await sync(b.page);
  await openBook(b.page);
  await b.page.click("#bph");
  await b.page.click('#mkt [data-a="e"]');
  await a.page.click('#mkt [data-a="e"]');
  await drag(a.page, [[0.33, 0.295], [0.33, 0.305]]);
  await drag(b.page, [[0.33, 0.335], [0.33, 0.345]]);
  for (const p of [a.page, b.page, a.page]) await sync(p);
  assert.deepEqual([await drawn(a.page), await drawn(b.page)], [1, 1]);
  await a.page.click("#mku");
  for (const p of [a.page, b.page]) await sync(p);
  assert.deepEqual([await drawn(a.page), await drawn(b.page)], [2, 2]);
  assert.deepEqual([...a.errors, ...b.errors], []);
  await a.context.close();
  await b.context.close();
});

test("a stylus: once it has written, a finger moves or turns the page and leaves no ink", async () => {
  const { page, context, errors } = await reader(app, api, "stylus", { device: PHONE });
  await openBook(page);
  await pen(page);
  const stroke = (type, id, x0, x1) => page.evaluate(async ([type, id, x0, x1]) => {
    const c = bpCell(bp.at), r = c.getBoundingClientRect(), t = c.querySelector("img");
    const ev = (n, x) => new PointerEvent(n, { bubbles: true, cancelable: true, pointerId: id, pointerType: type, isPrimary: true, clientX: r.left + r.width * x, clientY: r.top + r.height * 0.5 });
    // a script's pointer can't be captured
    $("bps").setPointerCapture = () => undefined;
    t.dispatchEvent(ev("pointerdown", x0));
    t.dispatchEvent(ev("pointermove", (x0 + x1) / 2));
    t.dispatchEvent(ev("pointermove", x1));
    t.dispatchEvent(ev("pointerup", x1));
  }, [type, id, x0, x1]);
  await stroke("touch", 5, 0.8, 0.3);
  assert.equal((await marks(page)).length, 1, "a finger writes while there is no stylus");
  await stroke("pen", 6, 0.2, 0.3);
  const n = (await marks(page)).flatMap((m) => m.ink).length;
  assert.equal(n, 2);
  await page.waitForTimeout(500);
  await stroke("touch", 7, 0.8, 0.3);
  assert.equal((await marks(page)).flatMap((m) => m.ink).length, 2);
  await page.waitForFunction(() => bp.at === 1);
  assert.deepEqual(errors, []);
  await context.close();
});
