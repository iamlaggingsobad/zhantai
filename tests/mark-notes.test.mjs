/* Notes on the book pages, and the list of everything written in a book (src/mark-notes.ts). The real server code answers. */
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
const texts = async (page) => (await marks(page)).map((m) => m.text);
const pins = (page) => page.locator("#bps .mk-pin").count();
/** a new note at a place, with text */
async function note(page, x, y, text) {
  if (!(await page.evaluate(() => mk.on))) await page.click("#bph");
  await page.click('#mkt [data-a="n"]');
  await tapAt(page, x, y);
  await page.fill("#mkei", text);
}

test("a note: tapped in, typed, closed with a tap beside it; the pin opens it with and without the tools; moved, deleted, undone", async () => {
  const { page, context, errors } = await reader(app, api, "notes", { device: "desktop" });
  await openBook(page);
  await note(page, 0.4, 0.3, "好不好 = is that okay?");
  assert.equal(await page.innerText("#mket"), "Note");
  await tapAt(page, 0.7, 0.7);
  assert.equal(await page.isVisible("#mke"), false);
  assert.equal(await pins(page), 1, "the tap beside it only closed it");
  const [n] = await marks(page);
  assert.deepEqual([n.k, n.page, n.text], ["n", "b1t/2", "好不好 = is that okay?"]);
  assert.ok(Math.abs(n.look.x - 0.4) < 0.01 && Math.abs(n.look.y - 0.3) < 0.01);

  await drag(page, [[0.4, 0.3], [0.6, 0.5]]);
  assert.ok(Math.abs((await marks(page))[0].look.x - 0.6) < 0.01, "a drag moves it");
  assert.equal(await page.isVisible("#mke"), false);
  await page.click("#mku");
  assert.ok(Math.abs((await marks(page))[0].look.x - 0.4) < 0.01);

  await page.keyboard.press("Escape");
  assert.equal(await page.isVisible("#mkt"), false);
  await page.click(".mk-pin");
  assert.equal(await page.inputValue("#mkei"), "好不好 = is that okay?", "without the tools too");
  await page.fill("#mkei", "at the end");
  await page.keyboard.press("Escape");
  assert.equal(await page.isVisible("#mke"), false);
  assert.equal(await page.isVisible("#bp"), true);
  assert.deepEqual(await texts(page), ["at the end"]);
  await page.click("#bph");
  await page.click("#mku");
  assert.deepEqual(await texts(page), ["好不好 = is that okay?"], "what was typed in one go is one step");
  await tapAt(page, 0.4, 0.3);
  await page.click("#mked");
  assert.equal(await pins(page), 0);
  await page.click("#mku");
  assert.equal(await pins(page), 1);
  assert.deepEqual(errors, []);
  await context.close();
});

test("a note left empty is gone, and typing isn't cut off by its keys or its length", async () => {
  const { page, context, errors } = await reader(app, api, "empty", { device: PHONE });
  await openBook(page);
  await note(page, 0.4, 0.3, "");
  await page.click("#mkeo");
  assert.equal((await marks(page)).length, 0);
  assert.equal(await page.evaluate(() => mkRows.size), 0);
  assert.equal(await page.locator("#mku").isDisabled(), true);
  await note(page, 0.4, 0.3, "words");
  await page.keyboard.press("h");
  assert.equal(await page.isVisible("#mkt"), true, "h is a letter here");
  await page.fill("#mkei", "x".repeat(1900));
  assert.match(await page.innerText("#mkec"), /100 characters left/);
  await page.fill("#mkei", "  ");
  await page.click("#mkeo");
  assert.equal((await marks(page)).length, 0);
  assert.deepEqual(errors, []);
  await context.close();
});

test("a finger's tap low on the page: the click that the browser sends after it doesn't press what has opened there", async () => {
  const { page, context, errors } = await reader(app, api, "ghost", PHONE);
  await openBook(page);
  await page.click("#bph");
  await page.click('#mkt [data-a="n"]');
  const kept = await page.evaluate(() => {
    const cell = bpCell(bp.at), r = cell.getBoundingClientRect(), at = { bubbles: true, cancelable: true, clientX: r.left + r.width * 0.3, clientY: r.top + r.height * 0.9 };
    for (const n of ["pointerdown", "pointerup"]) cell.dispatchEvent(new PointerEvent(n, { ...at, pointerId: 9, pointerType: "touch", isPrimary: true }));
    const open = () => !$("mke").classList.contains("hid");
    const was = [open(), document.activeElement.id];
    // the same place: the tap's own. Another place: a real press
    for (const n of ["mousedown", "mouseup", "click"]) $("mkeo").dispatchEvent(new MouseEvent(n, at));
    const now = open();
    $("mkeo").dispatchEvent(new MouseEvent("click", { ...at, clientX: at.clientX + 60 }));
    return [...was, now, open()];
  });
  assert.deepEqual(kept, [true, "mkei", true, false]);
  assert.deepEqual(errors, []);
  await context.close();
});

test("one note changed on two devices: both texts are kept, the other one as a note under it that says so", async () => {
  const a = await reader(app, api, "both", { device: "desktop" });
  const b = await reader(app, api, "both", { device: "desktop" });
  await openBook(a.page);
  await note(a.page, 0.4, 0.3, "first");
  await a.page.click("#mkeo");
  await sync(a.page);
  await sync(b.page);
  await openBook(b.page);
  await b.page.waitForFunction(() => document.querySelector("#bps .mk-pin"));
  const edit = async (page, text) => {
    await page.click(".mk-pin");
    await page.fill("#mkei", text);
    await page.click("#mkeo");
  };
  await b.context.setOffline(true);
  await edit(b.page, "from b");
  await a.page.keyboard.press("Escape");
  await edit(a.page, "from a");
  await sync(a.page);
  await b.context.setOffline(false);
  await sync(b.page);
  await sync(a.page);
  assert.deepEqual(await marks(a.page), await marks(b.page));
  assert.deepEqual((await texts(a.page)).sort(), ["from a", "from b"]);
  const [one, two] = (await marks(a.page)).sort((x, y) => x.look.y - y.look.y);
  assert.deepEqual([one.text, one.dup, two.dup], ["from a", undefined, 1]);
  await a.page.locator(".mk-pin").nth(1).click();
  assert.match(await a.page.innerText("#mkes"), /another device/);
  assert.deepEqual([...a.errors, ...b.errors], []);
  await a.context.close();
  await b.context.close();
});

test("undo takes back what was done here, not what another device changed since", async () => {
  const { page, context, errors } = await reader(app, api, "since", { device: "desktop" });
  await openBook(page);
  await note(page, 0.4, 0.3, "first");
  await page.keyboard.press("Escape");
  await drag(page, [[0.4, 0.3], [0.6, 0.3]]);
  await sync(page);
  const b = await reader(app, api, "since", { device: "desktop" });
  await sync(b.page);
  await b.page.evaluate(async () => mkPut([{ ...[...(await mkLoad()).values()][0], text: "written on the other one" }]));
  await sync(b.page);
  await sync(page);
  await page.click("#mku");
  const [m] = await marks(page);
  assert.equal(m.text, "written on the other one");
  assert.ok(Math.abs(m.look.x - 0.4) < 0.01);
  assert.deepEqual([...errors, ...b.errors], []);
  await context.close();
  await b.context.close();
});

test("a sync that comes in while a note is typed doesn't take a letter away", async () => {
  const { page, context, errors } = await reader(app, api, "typing", { device: "desktop" });
  await openBook(page);
  await note(page, 0.4, 0.3, "one");
  await page.evaluate(() => mkTypedSave());
  await page.evaluate(() => { window.done = cloudSync(true); });
  await page.fill("#mkei", "one two");
  await page.evaluate(() => window.done);
  assert.equal(await page.inputValue("#mkei"), "one two");
  await page.click("#mkeo");
  await sync(page);
  await sync(page);
  assert.deepEqual(await texts(page), ["one two"], "and it isn't taken for another device's");
  assert.deepEqual(errors, []);
  await context.close();
});

test("the list: all that is written in the book, by page, one kind alone, and a press turns to it", async () => {
  const { page, context, errors } = await reader(app, api, "list", { device: "desktop" });
  await page.evaluate(() => mkLoad().then(() => mkPut([
    { id: "list-text-0001", page: "b1t/11", k: "n", look: { x: 0.5, y: 0.5 }, text: "lesson two", t: 0, p: 0 },
    { id: "list-work-0001", page: "b1w/1", k: "n", look: { x: 0.5, y: 0.5 }, text: "in the workbook", t: 0, p: 0 },
    { id: "list-othr-0001", page: "b2t/1", k: "n", look: { x: 0.5, y: 0.5 }, text: "another book", t: 0, p: 0 },
  ])));
  await openBook(page);
  await page.click("#bph");
  await drag(page, [[0.2, 0.3], [0.7, 0.3]]);
  await page.click("#mkl");
  const rows = () => page.evaluate(() => [...document.querySelectorAll("#mkp h3, #mkp .mk-r")].map((e) => e.tagName === "H3" ? e.textContent : e.querySelector(".mk-cr") ? "(marker)" : e.textContent));
  assert.deepEqual(await rows(), ["課本 Page 1", "(marker)", "課本 Page 10", "lesson two", "作業本 Page 1", "in the workbook"]);
  await page.click('#mkp [data-k="n"]');
  assert.deepEqual(await rows(), ["課本 Page 10", "lesson two", "作業本 Page 1", "in the workbook"]);
  await page.click('#mkp [data-id="list-text-0001"]');
  assert.deepEqual(await page.evaluate(() => [bp.kind, bp.sec, bp.at]), ["t", 2, 11]);
  assert.equal(await page.inputValue("#mkei"), "lesson two");
  await page.click('#mkp [data-id="list-work-0001"]');
  assert.deepEqual(await page.evaluate(() => [bp.kind, bp.sec, bp.at]), ["w", 0, 1]);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  assert.equal(await page.isVisible("#mkp"), false);
  assert.equal(await page.isVisible("#mkt"), true, "one thing at a time");
  assert.deepEqual(errors, []);
  await context.close();
});
