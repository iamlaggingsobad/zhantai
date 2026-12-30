/* The order and the pins of Your lines (src/line-order.ts): book order until you move one, pinned lines over the others, the
   automatic pin and its switch, holding with a finger, pulling with a mouse, the menus, the keyboard. */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { serveApp, openApp, closeBrowser, fixture, openLines } from "./helpers/app.mjs";

let app, cards;
before(async () => {
  app = await serveApp();
  cards = await fixture("cards.json");
});
after(async () => {
  await closeBrowser();
  await app.close();
});

/** Trip with Books 1, 2, 3 and 6 and a deck of your own, Book 3 ridden last */
async function lines(opts, local = {}) {
  const o = await openApp(app, opts);
  await o.page.evaluate(async ([cards, local]) => {
    Object.entries({ ob: "1", stampsInit: "1", lastDeck: "b3", ...local }).forEach(([k, v]) => localStorage.setItem(k, v));
    for (const n of [3, 1, 6, 2]) {
      await dbPut("decks", { id: "b" + n, name: "ACICC_Book" + n, src: "ACICC_Book" + n, pre: true, cards: cards.map((c) => ({ ...c, a: "x.mp3" })) });
    }
    await dbPut("decks", { id: "zoo", name: "Zoo", cards });
    await trip();
    await homeNow;
  }, [cards, local]);
  await openLines(o.page);
  if (opts.device !== "desktop") {
    // the whole list, not one row of it
    await o.page.evaluate(() => trlSet(2));
  }
  await o.page.waitForTimeout(500);
  return o;
}
/** the lines as they stand: * the app's pin, ! yours */
const order = (page) => page.evaluate(() => [...document.querySelectorAll("#decks .deck")].map((r) => r.dataset.id.replace("b", "") + (r.querySelector(".lb-pn") ? r.querySelector(".mine") ? "!" : "*" : "")).join(" "));
const row = (page, id) => page.locator(`#decks .deck[data-id="${id}"] .lb-r`);
const again = (page) => page.evaluate(() => trip().then(() => homeNow));
const pull = async (page, id, to, below = false) => {
  const [a, b] = [await row(page, id).boundingBox(), await row(page, to).boundingBox()];
  await page.mouse.move(a.x + 120, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + 120, a.y + a.height / 2 + (b.y > a.y ? 10 : -10));
  await page.mouse.move(a.x + 120, b.y + (below ? b.height - 4 : 4), { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(350);
};
const pick = async (page, id, k) => {
  await row(page, id).click({ button: "right" });
  await page.click(`#lnm [data-k="${k}"]`);
  await page.waitForTimeout(300);
};

test("book order whatever is ridden; a mouse pulls a line within its group only, and it stays where it was put", async () => {
  const { page, context, errors } = await lines({ device: "desktop", viewport: { width: 1280, height: 900 } });
  assert.equal(await order(page), "3* 1 2 6 zoo", "the line you ride is pinned, the others are in book order");
  const open = await page.evaluate(() => rowOpen.id);
  await pull(page, "zoo", "b1");
  assert.equal(await order(page), "3* zoo 1 2 6");
  assert.equal(await page.evaluate(() => rowOpen.id), open, "letting go is not a click");
  await again(page);
  assert.equal(await order(page), "3* zoo 1 2 6", "kept");
  await page.evaluate(() => Promise.all([trip(), trip()]));
  assert.equal(await order(page), "3* zoo 1 2 6", "drawn twice at once (a sync), each line still has one row");
  await pull(page, "b6", "b3");
  assert.equal(await order(page), "3* 6 zoo 1 2", "never over a pinned line");
  /* nothing of the pull is left on the rows */
  assert.equal(await page.evaluate(() => document.querySelectorAll("#decks .mv, #decks.pull").length + [...document.querySelectorAll("#decks .deck")].filter((r) => r.style.transform).length), 0);
  await page.evaluate(() => lineRidden("b1"));
  await again(page);
  assert.equal(await order(page), "1* 6 zoo 2 3", "the pin follows the ride, and Book 3 is back in its place");
  assert.deepEqual(errors, []);
  await context.close();
});

test("pins: as many as you like, over the rest, in their own order; unpinned, a line goes back to its place", async () => {
  const { page, context, errors } = await lines({ device: "desktop", viewport: { width: 1280, height: 900 } });
  await pick(page, "b6", "pin");
  await pick(page, "zoo", "pin");
  assert.equal(await order(page), "3* 6! zoo! 1 2");
  await pull(page, "zoo", "b3");
  assert.equal(await order(page), "3* zoo! 6! 1 2", "under the line the app pins");
  await pull(page, "zoo", "b2", true);
  assert.equal(await order(page), "3* 6! zoo! 1 2", "never under a line that isn't pinned");
  await pick(page, "b3", "down");
  assert.equal(await order(page), "6! 3! zoo! 1 2", "the line you ride, moved among your pins, is one of them");
  await pick(page, "b1", "pin");
  await pick(page, "b2", "pin");
  assert.equal(await order(page), "6! 3! zoo! 1! 2!", "all of them");
  await pick(page, "b6", "pin");
  assert.equal(await order(page), "3! zoo! 1! 2! 6");
  assert.match(await row(page, "zoo").getAttribute("aria-label"), /, pinned$/);
  await page.click("#trlmo");
  await page.click('#lnm [data-k="reset"]');
  assert.equal(await order(page), "1! 2! 3! zoo! 6", "book order in both groups, the pins stay");
  assert.deepEqual(errors, []);
  await context.close();
});

test("the automatic pin's switch: behind ⋯, and in the menu of the line you ride whether it is on or off", async () => {
  const { page, context, errors } = await lines({ device: "desktop", viewport: { width: 1280, height: 900 } });
  await row(page, "b3").click({ button: "right" });
  await page.click("#lnauto");
  assert.equal(await order(page), "1 2 3 6 zoo");
  await row(page, "b3").click({ button: "right" });
  assert.equal(await page.isChecked("#lnauto"), false);
  await page.click("#lnauto");
  assert.equal(await order(page), "3* 1 2 6 zoo");
  await row(page, "b1").click({ button: "right" });
  assert.equal(await page.locator("#lnauto").count(), 0, "not on the others");
  await page.keyboard.press("Escape");
  assert.equal(await page.isVisible("#lnm"), false);
  await page.click("#trlmo");
  await page.click("#lnauto");
  assert.equal(await order(page), "1 2 3 6 zoo");
  assert.equal(await page.isVisible("#lnm"), true, "⋯ stays open");
  assert.deepEqual(errors, []);
  await context.close();
});

test("the keyboard: Alt and the arrows move a line, the menu opens on it, and the focus stays with it", async () => {
  const { page, context, errors } = await lines({ device: "desktop", viewport: { width: 1280, height: 900 } });
  await row(page, "b1").focus();
  await page.keyboard.press("Alt+ArrowDown");
  assert.equal(await order(page), "3* 2 1 6 zoo");
  assert.equal(await page.evaluate(() => document.activeElement.closest(".deck")?.dataset.id), "b1");
  assert.equal(await page.textContent("#lnsay"), "Book 1: 2 of 4 not pinned");
  await row(page, "b3").focus();
  await page.keyboard.press("Alt+ArrowUp");
  await page.keyboard.press("Alt+ArrowDown");
  assert.equal(await order(page), "3* 2 1 6 zoo", "alone in its group it has nowhere to go, and stays the app's pin");
  assert.equal(await page.evaluate(() => LS.get("lnPins", "")), "", "nothing was chosen");
  await page.click("#trlmo");
  await page.keyboard.press("Escape");
  assert.equal(await page.evaluate(() => document.activeElement.id), "trlmo");
  assert.deepEqual(errors, []);
  await context.close();
});

test("a finger: a tap opens, a scroll scrolls, a hold shows the menu and then pulls the line", async () => {
  const { page, context, errors } = await lines({ device: "android" });
  const touch = (type, id, dy) => page.evaluate(([type, id, dy]) => {
    const r = document.querySelector(`#decks .deck[data-id="${id}"] .lb-r`);
    const b = r.closest(".deck").getBoundingClientRect();
    window.ty0 = type === "pointerdown" ? b.top + 20 : window.ty0;
    r.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, isPrimary: true, pointerId: 1, pointerType: "touch", clientX: 100, clientY: window.ty0 + dy }));
  }, [type, id, dy]);
  // a pointer made here can't be captured
  await page.evaluate(() => Element.prototype.setPointerCapture = () => {});
  await touch("pointerdown", "b2", 0);
  await touch("pointermove", "b2", 30);
  await page.waitForTimeout(500);
  assert.equal(await page.isVisible("#lnm"), false, "it moved first: a scroll");
  await touch("pointerup", "b2", 30);
  await touch("pointerdown", "b2", 0);
  await page.waitForTimeout(500);
  assert.equal(await page.isVisible("#lnm"), true, "held");
  const m = await page.locator("#lnm").boundingBox();
  const tabs = await page.locator(".tabs").boundingBox();
  assert.ok(m.x >= 0 && m.x + m.width <= page.viewportSize().width && m.y >= 0 && m.y + m.height <= tabs.y, "whole, over the tabs: " + JSON.stringify([m, tabs]));
  for (const b of await page.locator("#lnm .dm-i").all()) {
    assert.ok((await b.boundingBox()).height >= 44);
  }
  await touch("pointermove", "b2", -10);
  assert.equal(await page.isVisible("#lnm"), false, "it moves: the menu goes");
  await touch("pointermove", "b2", -60);
  await touch("pointerup", "b2", -60);
  assert.equal(await order(page), "3* 2 1 6 zoo");
  await page.waitForTimeout(400);
  await row(page, "b1").tap();
  assert.equal(await page.evaluate(() => rowOpen.id), "b1", "a tap still opens it");
  assert.deepEqual(errors, []);
  await context.close();
});

test("a closed row says what is due, an open one says it with its lesson; a phone's shut bar shows the lines in their order", async () => {
  const { page, context, errors } = await openApp(app, { device: "android" });
  const past = Date.now() - 1e6;
  await page.evaluate(async ([cards, past]) => {
    Object.entries({ ob: "1", stampsInit: "1", lastDeck: "b2", mode: "h" }).forEach(([k, v]) => localStorage.setItem(k, v));
    for (const n of [1, 2]) {
      await dbPut("decks", { id: "b" + n, name: "ACICC_Book" + n, src: "ACICC_Book" + n, pre: true, cards });
    }
    await dbPut("prog", { id: "b1", c: {}, m: { h: { 0: { b: 2, d: past, s: 2, r: 2, w: 0, t: past }, 1: { b: 2, d: past, s: 2, r: 2, w: 0, t: past } } } });
    await trip();
    await homeNow;
  }, [cards, past]);
  assert.deepEqual(await page.locator("#trlsq .ln-bd").allTextContents(), ["綠", "紅"]);
  await openLines(page);
  const due = page.locator("#decks .deck .lb-n .due");
  assert.deepEqual(await due.allTextContents(), ["2 due"], "nothing where nothing is due");
  await page.evaluate(() => openRow(document.querySelector('#decks .deck[data-id="b1"]'), false));
  assert.equal(await due.isVisible(), false);
  assert.match(await page.locator("#decks .deck.open .lb-le").textContent(), /2 due/);
  assert.deepEqual(errors, []);
  await context.close();
});

test("a deck that isn't on this device stays in the list, by the line it was over, a new book goes after the one before it, and only a list of names is taken", async () => {
  const { page, context, errors } = await lines({ device: "desktop", viewport: { width: 1280, height: 900 } }, { lnOrd: '["ACICC_Book6","Gone","ACICC_Book1","ACICC_Book2"]' });
  assert.equal(await order(page), "3* 6 1 2 zoo");
  await pick(page, "b6", "down");
  assert.equal(await order(page), "3* 1 6 2 zoo");
  assert.deepEqual(await page.evaluate(() => JSON.parse(LS.get("lnOrd"))), ["Gone", "ACICC_Book1", "ACICC_Book6", "ACICC_Book2", "ACICC_Book3", "Zoo"]);
  assert.deepEqual(await page.evaluate(() => ['["a","b"]', "[]", '["a","a"]', "[1]", "{}", "x", '["' + "a".repeat(4000) + '"]'].map((v) => pickOk("lnOrd", v))), [true, true, false, false, false, false, false]);
  assert.deepEqual(await page.evaluate(() => ["1", "0", "2", ""].map((v) => pickOk("lnAuto", v))), [true, true, false, false]);
  assert.deepEqual(errors, []);
  await context.close();
});

test("with the calm highlight (trip.ts): a pressed row stays lit, a pull lights nothing it crosses, and a row lights again once the mouse rests", async () => {
  const { page, context, errors } = await lines({ device: "desktop", viewport: { width: 1280, height: 900 } });
  const lit = () => page.evaluate(() => [...document.querySelectorAll("#decks .deck.lit")].map((r) => r.dataset.id).join());
  const [a, b] = [await row(page, "b1").boundingBox(), await row(page, "b6").boundingBox()];
  await page.mouse.move(a.x + 120, a.y + a.height / 2);
  await page.mouse.down();
  assert.equal(await lit(), "b1", "at once");
  const seen = [];
  for (let k = 1; k <= 8; k++) {
    await page.mouse.move(a.x + 120, a.y + a.height / 2 + (b.y - a.y) * k / 8);
    await page.waitForTimeout(60);
    seen.push(await lit());
  }
  assert.deepEqual([...new Set(seen)], ["b1"], "only the line in hand, all the way");
  await page.waitForTimeout(250);
  const [a2, b2] = [await row(page, "b1").boundingBox(), await row(page, "b6").boundingBox()];
  assert.ok(Math.abs(a2.y - b.y) < 3, "the line is under the mouse, the first time too: " + a2.y + ", " + b.y);
  assert.ok(b2.y < b.y - 20, "and the others make room");
  await page.mouse.up();
  await page.waitForTimeout(400);
  assert.equal(await order(page), "3* 2 6 1 zoo");
  assert.equal(await lit(), "", "let go: nothing until the mouse moves");
  await page.mouse.move(a.x + 122, b.y + b.height / 2 + 2);
  await page.waitForFunction(() => document.querySelector("#decks .deck.lit"), null, { timeout: 2000 });
  /* the menu, by a right click: the line it is for stays as it was, and a click beside it only shuts it */
  await row(page, "b2").click({ button: "right" });
  assert.equal(await page.isVisible("#lnm"), true);
  await page.keyboard.press("Escape");
  assert.equal(await page.isVisible("#lnm"), false);
  assert.deepEqual(errors, []);
  await context.close();
});

test("a backup carries the order, the pins and the switch; one from before them leaves what is here", async () => {
  const a = await lines({ device: "desktop" });
  await pick(a.page, "b6", "pin");
  await pick(a.page, "b1", "down");
  await a.page.evaluate(() => pickSet("lnAuto", "0"));
  const was = await a.page.evaluate(() => LN_PICKS.map((k) => LS.get(k, "")));
  const file = await a.page.evaluate(async () => JSON.stringify(await buildExport()));
  const b = await lines({ device: "desktop" });
  await b.page.evaluate((x) => importProgress(JSON.parse(x)), file);
  assert.deepEqual(await b.page.evaluate(() => LN_PICKS.map((k) => LS.get(k, ""))), was);
  await again(b.page);
  assert.equal(await order(b.page), "6! 2 1 3 zoo");
  const old = JSON.parse(file);
  ["lnOrd", "lnPins", "lnAuto"].forEach((k) => delete old.picks[k]);
  await b.page.evaluate((x) => importProgress(JSON.parse(x)), JSON.stringify(old));
  assert.deepEqual(await b.page.evaluate(() => LN_PICKS.map((k) => LS.get(k, ""))), was);
  assert.deepEqual([...a.errors, ...b.errors], []);
  await a.context.close();
  await b.context.close();
});
