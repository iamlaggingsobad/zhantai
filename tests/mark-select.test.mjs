/* Selecting what is on the book pages (src/mark-select.ts). The real server code answers. */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { serveApp, closeBrowser } from "./helpers/app.mjs";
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
const near = (a, b, d = 0.006) => assert.ok(Math.abs(a - b) < d, a + " should be about " + b);
const M = (id, k, look, o = {}) => ({ id, page: "b1t/2", k, look, t: 0, p: 0, ...o });
const loop = (page, x0, y0, x1, y1) => drag(page, [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0 + 0.01]]);
const get = async (page, k) => (await marks(page)).filter((m) => m.k === k);
const picked = (page) => page.evaluate(() => mkSel.size);
/** the middle of a handle of the frame, in parts of the page */
const grip = (page, g) => page.evaluate((g) => {
  const r = document.querySelector(`.mk-sf [data-g="${g}"]`).getBoundingClientRect(), c = bpCell(bp.at).getBoundingClientRect();
  return [(r.left + r.width / 2 - c.left) / c.width, (r.top + r.height / 2 - c.top) / c.height];
}, g);
async function open(sub, list) {
  const o = await reader(app, api, sub, { device: "desktop" });
  await o.page.evaluate((list) => mkLoad().then(() => mkPut(list)), list);
  await openBook(o.page);
  await o.page.click("#bph");
  await o.page.click('#mkt [data-a="s"]');
  return o;
}

test("a text box: pressed, moved, made larger by its corner and wider at its side; pressed again it is written in", async () => {
  const { page, context, errors } = await open("sel1", [M("text-0001", "x", { x: 0.2, y: 0.3, w: 0.2, s: 3.8, c: 0 }, { text: "捷運" })]);
  await tapAt(page, 0.25, 0.31);
  assert.equal(await picked(page), 1);
  await drag(page, [[0.25, 0.31], [0.35, 0.41]]);
  let [t] = await marks(page);
  near(t.look.x, 0.3);
  near(t.look.y, 0.4);
  assert.equal(await picked(page), 1, "still selected");
  let g = await grip(page, "s");
  await drag(page, [g, [g[0] + 0.2, g[1]]]);
  [t] = await marks(page);
  near(t.look.w, 0.4, 0.03);
  near(t.look.s, 7.6, 0.6);
  near(t.look.x, 0.3);
  g = await grip(page, "w");
  await drag(page, [g, [g[0] - 0.1, g[1]]]);
  const [n] = await marks(page);
  near(n.look.w, t.look.w - 0.1, 0.02);
  assert.equal(n.look.s, t.look.s, "the side leaves the letters as they are");
  await page.click('.mk-sb [data-by="-1"]');
  assert.equal((await marks(page))[0].look.s, 6);
  await tapAt(page, 0.32, 0.41);
  assert.equal(await page.evaluate(() => mkW.id), "text-0001");
  await page.keyboard.press("Escape");
  for (let i = 0; i < 4; i++) await page.click("#mku");
  assert.deepEqual((await marks(page))[0].look, { x: 0.2, y: 0.3, w: 0.2, s: 3.8, c: 0 });
  assert.deepEqual(errors, []);
  await context.close();
});

test("however often it is made smaller or larger, writing and text stay within what the account takes", async () => {
  const { page, context, errors } = await open("sel5", [
    M("text-0002", "x", { x: 0.1, y: 0.6, w: 0.2, s: 3, c: 0 }, { text: "小" }),
    M("inkk-0003", "i", { c: 0, n: 0, x: 0.1, y: 0.1 }, { ink: [[0, 0]] }),
  ]);
  const size = async (id, by) => {
    await page.evaluate((id) => mkSelect([[id, null]]), id);
    const g = await grip(page, "s");
    await drag(page, [g, [g[0] + by, g[1] + by]]);
    await page.keyboard.press("Escape");
  };
  for (let i = 0; i < 4; i++) await size("text-0002", -0.5);
  for (let i = 0; i < 3; i++) await size("inkk-0003", 0.6);
  const [s, f] = [(await get(page, "x"))[0].look.s, (await get(page, "i"))[0].look.f];
  assert.ok(s < 1.1 && s >= 0.99, "text " + s);
  assert.ok(f > 5 && f <= 50, "writing " + f);
  await sync(page);
  assert.equal(await page.evaluate(async () => (await mkQueued()).length), 0, "the account took them");
  assert.deepEqual(errors, []);
  await context.close();
});

test("a loop takes several: they move together and stay on the page, marker stays on its line; copied, deleted with the key, undone", async () => {
  const { page, context, errors } = await open("sel2", [
    M("mark-0001", "h", { c: 0, b: [[0.2, 0.3, 0.2, 0.02]] }),
    M("note-0001", "n", { x: 0.3, y: 0.36 }, { text: "a note" }),
    M("inkk-0001", "i", { c: 0, n: 1, x: 0.25, y: 0.4 }, { ink: [[0, 0, 100, 0], [0, 40, 100, 40]] }),
    M("note-0002", "n", { x: 0.8, y: 0.8 }, { text: "far away" }),
  ]);
  await loop(page, 0.1, 0.25, 0.5, 0.5);
  assert.equal(await picked(page), 3);
  await drag(page, [[0.3, 0.45], [0.4, 0.45]].map(([x]) => [x, 0.38]));
  near((await get(page, "n"))[0].look.x, 0.8);
  near((await get(page, "n"))[1].look.x, 0.4);
  near((await get(page, "i"))[0].look.x, 0.35);
  assert.deepEqual((await get(page, "h"))[0].look.b, [[0.2, 0.3, 0.2, 0.02]]);
  await drag(page, [[0.4, 0.38], [0.99, 0.38]]);
  assert.ok((await marks(page)).every((m) => m.k === "h" || m.look.x < 1), "not over the edge");
  await page.keyboard.press("Delete");
  assert.deepEqual((await marks(page)).map((m) => m.text), ["far away"]);
  await page.click("#mku");
  assert.equal((await marks(page)).length, 4);
  await tapAt(page, 0.8, 0.8);
  await page.click('.mk-sb [data-a="copy"]');
  assert.deepEqual((await get(page, "n")).map((m) => m.text).filter((t) => t === "far away").length, 2);
  assert.equal(await picked(page), 1);
  await tapAt(page, 0.1, 0.1);
  assert.equal(await picked(page), 0, "a press on nothing lets go");
  assert.deepEqual(errors, []);
  await context.close();
});

test("some strokes of a piece: recoloured they are a piece of their own, undone they are where they were; on both devices", async () => {
  const { page, context, errors } = await open("sel3", [M("inkk-0002", "i", { c: 0, n: 1, x: 0.2, y: 0.3 }, { ink: [[0, 0, 100, 0], [400, 0, 500, 0]] })]);
  const drawn = (p) => p.evaluate(() => [...document.querySelectorAll("#bps .mk-i[data-m]")].map((s) => s.dataset.c + ":" + s.querySelectorAll("path").length).sort());
  await loop(page, 0.35, 0.25, 0.5, 0.35);
  assert.deepEqual(await page.evaluate(() => [...mkSel]), [["inkk-0002", [1]]]);
  await page.click('.mk-sb [data-a="colour"]');
  await page.click('.mk-sb [data-a="c1"]');
  assert.deepEqual(await drawn(page), ["0:1", "1:1"]);
  await sync(page);
  const b = await reader(app, api, "sel3", { device: "desktop" });
  await sync(b.page);
  await openBook(b.page);
  await b.page.waitForFunction(() => document.querySelectorAll("#bps .mk-i[data-m]").length === 2);
  assert.deepEqual(await drawn(b.page), ["0:1", "1:1"]);
  await page.click("#mku");
  assert.deepEqual(await drawn(page), ["0:2"]);
  await sync(page);
  await sync(b.page);
  assert.deepEqual(await drawn(b.page), ["0:2"]);
  await page.click("#mkr");
  assert.deepEqual(await drawn(page), ["0:1", "1:1"]);
  assert.deepEqual([...errors, ...b.errors], []);
  await context.close();
  await b.context.close();
});

test("marker: its corner makes it longer or shorter, along the lines where they are known; turning the page lets go", async () => {
  const { page, context, errors } = await open("sel4", [M("mark-0002", "h", { c: 0, b: [[0.2, 0.3, 0.2, 0.024]] }), { ...M("mark-0003", "h", { c: 2, b: [[0.3, 0.2, 0.2, 0.02]] }), page: "b1t/3" }]);
  await tapAt(page, 0.3, 0.31);
  let g = await grip(page, "e");
  await drag(page, [g, [0.6, g[1]]]);
  near((await marks(page)).find((m) => m.page === "b1t/2").look.b[0][2], 0.4);
  await page.keyboard.press("ArrowRight");
  await page.waitForFunction(() => bp.at === 3);
  assert.equal(await picked(page), 0);
  await page.waitForFunction(() => mkLinesOf("b1t/3").length === 4);
  await tapAt(page, 0.4, 0.21);
  g = await grip(page, "e");
  await drag(page, [g, [0.3, 0.29]]);
  const b = (await marks(page)).find((m) => m.page === "b1t/3").look.b;
  assert.equal(b.length, 3, JSON.stringify(b));
  await page.click('.mk-sb [data-a="colour"]');
  await page.click('.mk-sb [data-a="c3"]');
  assert.equal((await marks(page)).find((m) => m.page === "b1t/3").look.c, 3);
  assert.deepEqual(errors, []);
  await context.close();
});
