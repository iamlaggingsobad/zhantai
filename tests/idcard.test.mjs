/* Your card on Home (src/idcard.ts): it turns over, earned cards, and Edit card's four pages. */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { runInNewContext } from "node:vm";
import { DIST } from "../scripts/build.mjs";
import { serveApp, openApp, closeBrowser, fixture, seed } from "./helpers/app.mjs";

let app, cards;
before(async () => {
  app = await serveApp();
  cards = await fixture("cards.json");
});
after(async () => {
  await closeBrowser();
  await app.close();
});

async function open({ logs = [], local = {}, ...o } = {}) {
  const x = await openApp(app, o);
  await seed(x.page, { cards, logs, local: { si: "0", ob: "1", stampsInit: "1", ...local } });
  await x.page.waitForSelector("#idc .cd-s");
  return x;
}
const ls = (page, k) => page.evaluate((x) => localStorage.getItem(x), k);
const day = (n) => new Date(Date.now() - n * 864e5).toLocaleDateString("sv", { timeZone: "Asia/Taipei" });
/** Edit card, on one of its pages */
async function edit(page, tab = "Card") {
  await page.click("#idc .cd-f .cd-hit");
  await page.click("#cded");
  await page.click(`#cdtabs [data-t=${tab}]`);
}

test("the card turns over; only the side you see can be reached", async () => {
  const { page, context, errors } = await open();
  const inert = () => page.$$eval("#idc > div", (d) => d.map((x) => x.inert));
  assert.deepEqual(await inert(), [false, true]);
  await page.click("#idc .cd-f .cd-hit");
  assert.deepEqual(await inert(), [true, false]);
  assert.equal(await page.isVisible("#cded"), true);
  assert.equal(await page.evaluate(() => document.activeElement === document.querySelector("#idc .cd-b .cd-hit")), true, "the focus turns with it");
  await page.waitForTimeout(500);
  await page.locator("#idc .cd-b .cd-hit").click({ position: { x: 200, y: 60 } });
  assert.deepEqual(await inert(), [false, true]);
  assert.deepEqual(errors, []);
  await context.close();
});

test("studying earns cards: older days count, each is kept with its day, and said once", async () => {
  // three days in a row long ago, 120 answers in all
  const logs = [40, 41, 42].map((n) => ({ id: day(n), n: 40, ok: 30 }));
  const { page, context, errors } = await open({ logs });
  assert.match(await page.innerText("#toast"), /^2 new cards/);
  const got = JSON.parse(await ls(page, "stamps"));
  assert.deepEqual(Object.keys(got).filter((k) => k.startsWith("card:")).sort(), ["card:icocha", "card:pass"]);
  assert.match(await page.textContent("#idc dl"), /Best3 days.*Right75%/s);
  await page.evaluate(() => {
    $("toast").textContent = "";
    return home();
  });
  assert.equal(await page.textContent("#toast"), "", "not said again");
  assert.deepEqual(errors, []);
  await context.close();
});

test("a card not earned yet can be looked at, not used; a free one is used at once", async () => {
  const { page, context, errors } = await open();
  await edit(page);
  await page.click('#cdpn [data-k="hsr"]');
  assert.match(await page.innerText("#cdds"), /To earn it: Learn a whole book/);
  assert.equal(await ls(page, "idCard"), null);
  await page.click('#cdpn [data-k="oyster"]');
  assert.equal(await ls(page, "idCard"), "oyster");
  await page.keyboard.press("Escape");
  assert.equal(await page.isVisible("#cddlg"), false);
  assert.match(await page.textContent("#idc .cd-f"), /Transport for Lunch/);
  assert.deepEqual(errors, []);
  await context.close();
});

test("the name is safe and cut to fit; a photo is made small and stays on the device", async () => {
  const { page, context, errors } = await open();
  await edit(page, "Name");
  await page.fill("#cdnm", "<b>陳大文 Alexandria M");
  assert.match(await page.textContent("#cdpv"), /<b>陳大文 A.*…/);
  await page.click("#cdtabs [data-t=Picture]");
  const png = await page.screenshot();
  await page.setInputFiles("#cdph", { name: "me.png", mimeType: "image/png", buffer: png });
  await page.waitForSelector("#cdpv .cd-av img");
  const u = await ls(page, "idPhoto");
  assert.ok(u.startsWith("data:image/jpeg;base64,") && u.length < 60000, "small: " + u.length);
  await page.setInputFiles("#cdph", { name: "me.txt", mimeType: "image/png", buffer: Buffer.from("no picture") });
  await page.waitForFunction(() => /couldn’t be used/.test($("toast").textContent));
  assert.equal(await ls(page, "idPhoto"), u, "the old photo stays");
  await page.click('#cdpn [data-k="cat"]');
  assert.equal(await ls(page, "idPhoto"), "", "a picture takes the photo's place");
  assert.deepEqual(errors, []);
  await context.close();
});

test("the pictures: every id once in a group, the first ones kept, each named in Chinese and English", async () => {
  // no browser: the built file on its own
  const js = await readFile(join(DIST, "js", "card-pics.js"), "utf8");
  const [pics, sets] = runInNewContext(js + ";[CARD_PICS, CARD_PIC_SETS]");
  const ids = sets.flatMap((s) => s[2]);
  assert.deepEqual([...ids].sort(), [...Object.keys(pics), "seal"].sort());
  for (const k of ["bear", "magpie", "cat", "deer", "tea", "bao", "train", "seal"]) {
    assert.ok(ids.includes(k), k + " may be someone's picture: it stays");
  }
  for (const [k, [zh, en, ground, svg]] of Object.entries(pics)) {
    assert.match(zh, /^[\u4e00-\u9fff]{2,5}$/, k);
    assert.match(en, /^[A-Z][a-z -]+$/, k);
    assert.match(ground, /^#[0-9a-f]{6}$/, k);
    assert.doesNotMatch(svg, /undefined|NaN|<(text|image|linearGradient|filter)/, k);
    assert.equal(svg.match(/<g\b/g)?.length ?? 0, svg.match(/<\/g>/g)?.length ?? 0, k);
  }
});

for (const [name, viewport] of [["phone", { width: 390, height: 844 }], ["computer", { width: 1280, height: 800 }]]) {
  test("picking a picture, " + name + ": nothing moves, and no edge cuts its outline", async () => {
    const { page, context, errors } = await open({ viewport });
    await edit(page, "Picture");
    const at = () => page.$$eval("#cdpn [data-k]", (b) => b.map((x) => { const r = x.firstElementChild.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round).join(); }));
    const was = await at();
    for (const k of ["dog", "bear", "giraffe", "tea"]) {
      await page.evaluate((x) => document.querySelector(`#cdpn [data-k="${x}"]`).click(), k);
      assert.equal(await ls(page, "idPic"), k);
      assert.deepEqual(await at(), was, k);
    }
    assert.equal(await page.locator("#cdpn [aria-pressed=true]").count(), 1);
    // scrolled so the picture touches the box's top edge: the outline is inside the picture, so it isn't cut
    const [room, moved, ring] = await page.evaluate(() => {
      const p = $("cdpn");
      const pic = () => document.querySelector('#cdpn [data-k="deer"]').firstElementChild;
      p.scrollTop += pic().getBoundingClientRect().y - p.getBoundingClientRect().y;
      const top = p.scrollTop;
      pic().parentElement.click();
      const [r, b, a] = [pic().getBoundingClientRect(), p.getBoundingClientRect(), getComputedStyle(pic(), "::after")];
      return [[r.x - b.x, r.y - b.y], p.scrollTop - top, [a.position, a.top, a.left, a.right, a.bottom, a.borderTopWidth, a.borderLeftWidth, getComputedStyle(pic()).outlineStyle]];
    });
    assert.ok(room[0] >= 0 && room[1] > -1, "the whole picture shows: " + room);
    assert.equal(moved, 0);
    assert.deepEqual(ring, ["absolute", "0px", "0px", "0px", "0px", "3px", "3px", "none"]);
    assert.deepEqual(errors, []);
    await context.close();
  });
}

test("the back carries the stamp picked, or none", async () => {
  const stamps = JSON.stringify({ "L:ACICC_Book1:B1L01": "2026-12-01" });
  const { page, context, errors } = await open({ local: { stamps } });
  assert.equal(await page.locator("#idc .cd-st svg").count(), 1);
  await edit(page, "Stamp");
  await page.click('#cdpn [data-k="-"]');
  await page.click("#cdok");
  assert.equal(await page.locator("#idc .cd-st svg").count(), 0);
  assert.deepEqual(errors, []);
  await context.close();
});

test("Edit card fits a small phone, with no sideways scroll, and Tab stays in it", async () => {
  const { page, context } = await open({ viewport: { width: 360, height: 600 } });
  await edit(page);
  const b = await page.locator("#cddlg .dlg-p").boundingBox();
  assert.ok(b.y >= 0 && b.y + b.height <= 600, JSON.stringify(b));
  assert.equal(await page.evaluate(() => $("cdpn").scrollWidth > $("cdpn").clientWidth || document.documentElement.scrollWidth > 360), false);
  await page.focus("#cdok");
  await page.keyboard.press("Shift+Tab");
  assert.equal(await page.evaluate(() => $("cddlg").contains(document.activeElement)), true);
  await context.close();
});
