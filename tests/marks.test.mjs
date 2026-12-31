/* Marks on the book pages (src/marks.ts, src/mark-tools.ts): the marker, the eraser and undo, and that what is written is
   kept, synced, backed up, reset and apart for each account. The real server code answers. */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { serveApp, openApp, closeBrowser, PHONE } from "./helpers/app.mjs";
import { startApi } from "./helpers/api.mjs";
import { fillBooks, reader, signIn, openBook, drag, tapAt, marks, sync } from "./helpers/books.mjs";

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
const near = (a, b, d = 0.01) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) < d);
const boxes = async (page) => (await marks(page)).map((m) => m.look.b);
const onPage = (page) => page.locator(`#bps .mk-w`).count();

test("the marker: straight where the lines aren't known, over whole lines where they are; closed, nothing is drawn and marks stay", async () => {
  const { page, context, errors } = await reader(app, api, "marker", { device: "desktop" });
  await openBook(page);
  await drag(page, [[0.25, 0.3], [0.75, 0.3]]);
  assert.equal(await onPage(page), 0, "nothing without the tools");
  assert.equal(await page.isVisible("#mkt"), false);
  await page.click("#bph");
  assert.match(await page.innerText("#toast"), /all your devices/);
  assert.equal(await page.isVisible("#mkt"), true);
  await drag(page, [[0.25, 0.3], [0.75, 0.32]]);
  assert.ok(near((await boxes(page))[0][0], [0.25, 0.288, 0.5, 0.024]), "a line high, however shaky: " + JSON.stringify(await boxes(page)));
  await tapAt(page, 0.5, 0.6);
  assert.equal((await marks(page)).length, 1, "a tap marks nothing");
  await page.click('#mkt [data-a="hc2"]');
  await page.keyboard.press("ArrowRight");
  await page.waitForFunction(() => bp.at === 3);
  // while the page still turns
  await drag(page, [[0.4, 0.21], [0.3, 0.29]]);
  const [, m] = await marks(page);
  assert.equal(m.page, "b1t/3");
  assert.equal(m.look.c, 2);
  assert.ok(near(m.look.b.flat(), [0.4, 0.2, 0.304, 0.02, 0.096, 0.24, 0.608, 0.02, 0.096, 0.28, 0.204, 0.02], 0.002), "from there to the end of the line, the next, and up to here: " + JSON.stringify(m.look.b));
  // two halves of a page under one wide line are one column: a mark on the left leaves the right alone
  assert.deepEqual(await page.evaluate(() => {
    const L = [[0.1, 0.1, 0.8, 0.02, 0], [0.1, 0.2, 0.3, 0.02, 0], [0.6, 0.2, 0.3, 0.02, 0], [0.1, 0.3, 0.3, 0.02, 0], [0.6, 0.3, 0.3, 0.02, 0]];
    const to = mkLineAt(L, 0.3, 0.31, 0);
    return [to, mkLineAt(L, 0.7, 0.31, 0), mkBoxes(L, 1, 0.2, to, 0.3).map((b) => b[0])];
  }), [3, 4, [0.2, 0.096]]);
  await page.keyboard.press("Escape");
  assert.equal(await page.isVisible("#mkt"), false);
  assert.equal(await page.isVisible("#bp"), true, "Esc puts the tools away before it closes the book");
  assert.equal(await page.locator(`[data-k="3"] .mk-w`).count(), 3);
  await page.click("#bpb");
  await openBook(page, 1);
  assert.equal(await page.locator(`[data-k="3"] .mk-w`).count(), 3, "still there");
  assert.deepEqual(errors, []);
  await context.close();
});

test("a phone: a finger that starts a little before a line, or under it, still means that line; along a row it takes the number too", async () => {
  const { page, context, errors } = await reader(app, api, "finger", { device: PHONE });
  await openBook(page, 1);
  await page.click("#bph");
  await page.waitForFunction(() => mkLinesOf("b1t/3").length === 4);
  const w = await page.evaluate(() => bpCell(bp.at).getBoundingClientRect().width);
  const h = await page.evaluate(() => bpCell(bp.at).getBoundingClientRect().height);
  // 20 px before the first line and 8 px above it
  await drag(page, [[0.1 - 20 / w, 0.2 - 8 / h], [0.5, 0.2]]);
  assert.ok(near((await marks(page))[0].look.b.flat(), [0.096, 0.2, 0.404, 0.02], 0.004), JSON.stringify(await marks(page)));
  // between two columns: the one it goes to, not the one it leaves
  await drag(page, [[0.725, 0.25], [0.85, 0.25]]);
  assert.ok(near((await marks(page))[1].look.b.flat(), [0.746, 0.24, 0.104, 0.02], 0.004), JSON.stringify(await marks(page)));
  assert.deepEqual(await page.evaluate(() => {
    const L = [[0.1, 0.2, 0.02, 0.02, 0], [0.2, 0.201, 0.5, 0.02, 1], [0.2, 0.24, 0.5, 0.02, 1], [0.8, 0.2, 0.1, 0.02, 2]];
    // the number and its sentence; a little over the end of a line isn't the next column yet
    return [mkBoxes(L, 0, 0.1, 0, 0.5).length, mkBoxes(L, 1, 0.3, 1, 0.82).length];
  }), [2, 1]);
  assert.deepEqual(errors, []);
  await context.close();
});

test("zoomed, marks stay on their place; the eraser takes whole marks; undo and redo step through it all", async () => {
  const { page, context, errors } = await reader(app, api, "undo", { device: "desktop" });
  await openBook(page);
  await page.keyboard.press("h");
  await drag(page, [[0.2, 0.3], [0.7, 0.3]]);
  await drag(page, [[0.2, 0.5], [0.7, 0.5]]);
  await page.keyboard.press("+");
  const at = await page.evaluate(() => {
    const c = bpCell(2).getBoundingClientRect(), m = bpCell(2).querySelector(".mk-w").getBoundingClientRect();
    return [(m.left - c.left) / c.width, (m.top - c.top) / c.height, m.width / c.width, m.height / c.height];
  });
  assert.ok(near(at, [0.2, 0.288, 0.5, 0.024]), "" + at);
  await page.keyboard.press("0");
  await page.click('#mkt [data-a="e"]');
  await drag(page, [[0.5, 0.2], [0.5, 0.4]]);
  assert.equal((await marks(page)).length, 1, "only what it went over");
  await page.click("#mku");
  assert.equal((await marks(page)).length, 2);
  await page.click("#mkr");
  assert.equal((await marks(page)).length, 1);
  await page.click("#mku");
  await page.click("#mku");
  await page.click("#mku");
  assert.equal((await marks(page)).length, 0);
  assert.equal(await page.locator("#mku").isDisabled(), true);
  await page.click("#mkr");
  assert.equal((await marks(page)).length, 1);
  await page.click("#bpb");
  await openBook(page);
  await page.click("#bph");
  assert.equal(await page.locator("#mku").isDisabled(), true, "undo is for as long as the book is open");
  assert.deepEqual(errors, []);
  await context.close();
});

test("a phone: the bar has one marker whose second press shows the colours; the tools take the place of the two books", async () => {
  const { page, context, errors } = await reader(app, api, "small", { device: PHONE });
  await openBook(page);
  assert.equal(await page.isVisible("#mku"), false);
  await page.click("#bph");
  await page.click('#mkt [data-a="h"]');
  await page.click('#mkt .mk-po [data-a="hc3"]');
  assert.equal(await page.locator("#mkt .mk-po").count(), 0);
  await drag(page, [[0.2, 0.3], [0.7, 0.3]]);
  assert.equal((await marks(page))[0].look.c, 3);
  await page.click("#bpb");
  await openBook(page);
  await page.click("#bph");
  await drag(page, [[0.2, 0.5], [0.7, 0.5]]);
  assert.equal((await marks(page))[1].look.c, 3, "the colour last used");
  assert.deepEqual(errors, []);
  await context.close();
});

test("synced: marked offline on one device, it is on the other after a sync; deleted there, it goes here too", async () => {
  const a = await reader(app, api, "two", { device: "desktop" });
  const b = await reader(app, api, "two", { device: "desktop" });
  await openBook(a.page);
  await a.page.click("#bph");
  await a.context.setOffline(true);
  await drag(a.page, [[0.2, 0.3], [0.7, 0.3]]);
  await drag(a.page, [[0.2, 0.5], [0.7, 0.5]]);
  assert.equal(await a.page.evaluate(() => acWaiting()), 2, "they wait for the account");
  await a.context.setOffline(false);
  await sync(a.page);
  await openBook(b.page);
  await sync(b.page);
  assert.deepEqual(await marks(b.page), await marks(a.page));
  assert.equal(await onPage(b.page), 2, "drawn in the open book");
  await b.page.click("#bph");
  await b.page.click('#mkt [data-a="e"]');
  await drag(b.page, [[0.5, 0.25], [0.5, 0.35]]);
  await sync(b.page);
  await sync(a.page);
  assert.equal((await marks(a.page)).length, 1);
  assert.equal(await onPage(a.page), 1);
  assert.equal(await a.page.evaluate(async () => (await dbAll("marks")).length), 1, "nothing is left of it here");
  await b.page.click("#mku");
  await sync(b.page);
  await sync(a.page);
  assert.equal((await marks(a.page)).length, 2, "undone after a sync");
  assert.equal(await a.page.evaluate(() => acWaiting()), 0);
  assert.deepEqual([...a.errors, ...b.errors], []);
  await a.context.close();
  await b.context.close();
});

test("a server that doesn't know marks yet: the rest syncs, and the marks go when it does", async () => {
  const { page, context, errors } = await reader(app, api, "early", { device: "desktop" });
  await context.route("**/sync/marks**", (r) => r.fulfill({ status: 404, json: { error: "not found" } }));
  await openBook(page);
  await page.click("#bph");
  await drag(page, [[0.2, 0.3], [0.7, 0.3]]);
  await sync(page);
  assert.match(await page.evaluate(() => LS.get("clLast", "")), /^\d+$/, "the rest is synced");
  assert.equal(await page.evaluate(async () => (await mkQueued()).length), 1);
  await context.unroute("**/sync/marks**");
  await sync(page);
  assert.equal(await page.evaluate(async () => (await mkQueued()).length), 0);
  assert.deepEqual(errors, []);
  await context.close();
});

test("access taken away: the book is closed, the marks stay in the account and are there again with it", async () => {
  const { page, context, errors } = await reader(app, api, "away", { device: "desktop" });
  await openBook(page);
  await page.click("#bph");
  await drag(page, [[0.2, 0.3], [0.7, 0.3]]);
  await page.click("#bpb");
  await sync(page);
  api.exec("UPDATE users SET books_at = NULL WHERE email = ?", "away@example.com");
  await page.evaluate(() => { bpTried = ""; return bpSync(); });
  await page.evaluate(() => openPages("B1L01"));
  assert.equal(await page.isVisible("#bp"), false);
  await sync(page);
  assert.equal((await marks(page)).length, 1);
  api.exec("UPDATE users SET books_at = 1 WHERE email = ?", "away@example.com");
  await page.evaluate(() => { bpTried = ""; return bpSync(); });
  await openBook(page);
  assert.equal(await onPage(page), 1);
  assert.deepEqual(errors, []);
  await context.close();
});

test("a backup file has them; restored, what is missing comes back and nothing is doubled or put back to how it was", async () => {
  const { page, context, errors } = await reader(app, api, "backup", { device: "desktop" });
  await openBook(page);
  await page.click("#bph");
  await drag(page, [[0.2, 0.3], [0.7, 0.3]]);
  await drag(page, [[0.2, 0.5], [0.7, 0.5]]);
  const file = await page.evaluate(() => buildExport());
  assert.equal(file.marks.length, 2);
  await page.click('#mkt [data-a="e"]');
  await drag(page, [[0.5, 0.25], [0.5, 0.35]]);
  await sync(page);
  assert.match(await page.evaluate((f) => importProgress(f), file), /1 mark or note in the books/);
  assert.equal((await marks(page)).length, 2);
  await sync(page);
  assert.equal((await marks(page)).length, 2, "the account keeps it");
  await page.evaluate((f) => importProgress(f), { ...file, marks: [...file.marks, { id: "bad" }, { ...file.marks[0], id: "other-0001", page: "../x" }, null] });
  assert.equal((await marks(page)).length, 2, "nothing twice, and nothing that isn't a mark");
  const other = await reader(app, api, "backup2", { device: "desktop" });
  await other.page.evaluate((f) => importProgress(f), file);
  assert.deepEqual(await marks(other.page), await marks(page));
  assert.deepEqual([...errors, ...other.errors], []);
  await context.close();
  await other.context.close();
});

test("Reset all progress takes the marks along, on every device, and putting it back brings them back", async () => {
  const { page, context, errors } = await reader(app, api, "zero", { device: "desktop" });
  await openBook(page);
  await page.click("#bph");
  await drag(page, [[0.2, 0.3], [0.7, 0.3]]);
  await page.click("#bpb");
  await sync(page);
  const other = await reader(app, api, "zero", { device: "desktop" });
  await sync(other.page);
  assert.equal((await marks(other.page)).length, 1);
  assert.equal((await page.evaluate(() => rsCount())).marks, 1);
  const at = await page.evaluate(async () => {
    const r = await api("POST", "/me/reset", { from: rsAt() });
    await rsClear(r.reset);
    return r.reset;
  });
  assert.equal((await marks(page)).length, 0);
  await sync(page);
  assert.equal((await marks(page)).length, 0);
  // the other device hears of it with its next sync, starts over and reloads
  await other.page.evaluate(() => { window.before = 1; void cloudSync(); });
  await other.page.waitForFunction((at) => !window.before && document.readyState === "complete" && typeof rsAt === "function" && rsAt() === at, at);
  assert.equal((await marks(other.page)).length, 0);
  await page.evaluate(async (from) => {
    await api("POST", "/me/reset", { from, back: true });
    await cloudSync(true);
  }, at);
  assert.equal((await marks(page)).length, 1);
  assert.deepEqual(errors, []);
  await context.close();
  await other.context.close();
});

test("each account has its own marks, also on one device; signed out they stay for the next sync", async () => {
  const { page, context, errors } = await reader(app, api, "mine", { device: "desktop" });
  await openBook(page);
  await page.click("#bph");
  await drag(page, [[0.2, 0.3], [0.7, 0.3]]);
  await page.click("#bpb");
  await sync(page);
  await page.evaluate(() => { acAdding = true; });
  await page.evaluate((c) => { void onGoogle({ credential: c }); }, await api.googleToken("yours"));
  await page.waitForFunction(() => document.readyState === "complete" && typeof ACCT === "number" && ACCT > 0);
  await page.waitForFunction(() => clUser()?.email === "yours@example.com");
  await sync(page);
  assert.equal((await marks(page)).length, 0);
  const old = await page.evaluate(() => new Promise((ok) => {
    const r = indexedDB.open("typein-practice");
    r.onsuccess = () => {
      const q = r.result.transaction("marks").objectStore("marks").count();
      q.onsuccess = () => ok(q.result);
    };
  }));
  assert.equal(old, 1, "the first account's are where they were");
  assert.deepEqual(errors, []);
  await context.close();
});

test("yellow highlights from before marks come along, once, and reach the account", async () => {
  const { page, context, errors } = await reader(app, api, "old", { device: "desktop" });
  await page.evaluate(() => LS.set("bpHl", JSON.stringify({ "b1t/2": [[0.1, 0.2, 0.3, 0.024], [0.1, 0.4, 0.3, 0.024]], "b1w/1": [[0.1, 0.2, 0.3, 0.024]] })));
  await openBook(page);
  await page.waitForFunction(() => document.querySelectorAll("#bps .mk-w").length === 2);
  assert.deepEqual((await marks(page)).map((m) => [m.page, m.look.c]), [["b1t/2", 0], ["b1t/2", 0], ["b1w/1", 0]]);
  assert.equal(await page.evaluate(() => LS.get("bpHl", null)), null);
  await page.evaluate(async () => {
    LS.set("bpHl", JSON.stringify({ "b2t/2": [[0.1, 0.2, 0.3, 0.024]] }));
    await Promise.all([mkOld(), mkOld()]);
  });
  assert.equal((await marks(page)).filter((m) => m.page === "b2t/2").length, 1, "the reader and a sync at once: not twice");
  await sync(page);
  assert.equal(await page.evaluate(async () => (await mkQueued()).length), 0);
  assert.deepEqual(errors, []);
  await context.close();
});

test("a full phone keeps marks in memory and saves them once there is room; a full account says so", async () => {
  const { page, context, errors } = await reader(app, api, "full", { device: "desktop" });
  await openBook(page);
  await page.click("#bph");
  await page.evaluate(() => {
    window.putWas = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function () {
      throw new DOMException("no room", "QuotaExceededError");
    };
  });
  await drag(page, [[0.2, 0.3], [0.7, 0.3]]);
  assert.equal(await page.evaluate(() => dbHeld.marks.size), 1);
  assert.equal(await onPage(page), 1);
  await page.evaluate(() => {
    IDBObjectStore.prototype.put = window.putWas;
    return saveAgain();
  });
  assert.equal(await page.evaluate(() => dbHeld.marks.size), 0);
  assert.equal((await marks(page)).length, 1);
  await page.evaluate(() => { MARK_MAX.marks = 1; });
  await drag(page, [[0.2, 0.5], [0.7, 0.5]]);
  assert.match(await page.innerText("#toast"), /full/);
  assert.equal((await marks(page)).length, 1);
  assert.deepEqual(errors, []);
  await context.close();
});

test("signed out, marks are kept on this device, and join the account that signs in", async () => {
  const { page, context, errors } = await openApp(app, { cloud: { api: api.url, googleClientId: api.clientId } });
  await page.evaluate(() => mkPut([{ id: newId(), page: "b1t/2", k: "h", look: { c: 1, b: [[0.1, 0.1, 0.2, 0.02]] }, t: 0, p: 0 }]));
  await signIn(page, api, "later");
  await sync(page);
  assert.equal((await marks(page)).length, 1);
  assert.equal(await page.evaluate(async () => (await mkQueued()).length), 0);
  assert.deepEqual(errors, []);
  await context.close();
});
