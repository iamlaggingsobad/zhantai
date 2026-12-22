/* Book pages (src/book-pages.ts): the scanned lessons, only for accounts the admin allowed. The real server code answers;
   the pages are made here (a number on white), never the books' own. */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { serveApp, openApp, closeBrowser, fixture, seed, PHONE } from "./helpers/app.mjs";
import { startApi } from "./helpers/api.mjs";

let app, api, cards;
before(async () => {
  app = await serveApp();
  api = await startApi(app.url);
  cards = await fixture("cards.json");
  const { page, context } = await openApp(app);
  const draw = (vol, n) => page.evaluate(([vol, n]) => {
    const c = document.createElement("canvas");
    c.width = 700;
    c.height = 990;
    const x = c.getContext("2d");
    x.fillStyle = "#fff";
    x.fillRect(0, 0, 700, 990);
    x.fillStyle = "#000";
    x.font = "80px sans-serif";
    x.fillText(vol + " " + n, 200, 500);
    return c.toDataURL("image/png").split(",")[1];
  }, [vol, n]);
  // textbook: contents, lesson 1 (pages 2-9), lesson 2 (10-12); workbook: lesson 1 (1-2), lesson 2 (3-4)
  const vols = {
    b1t: { pages: 12, sections: [{ zh: "目次", en: "Contents", from: 1, to: 1 }, { n: 1, from: 2, to: 9 }, { n: 2, from: 10, to: 12 }] },
    b1w: { pages: 4, sections: [{ n: 1, from: 1, to: 2 }, { n: 2, from: 3, to: 4 }] },
  };
  for (const [vol, v] of Object.entries(vols)) {
    for (let n = 1; n <= v.pages; n++) {
      api.execBooks("INSERT INTO page_parts VALUES (?, 0, ?)", `${vol}/${String(n).padStart(3, "0")}`, await draw(vol, n));
    }
    api.execBooks("INSERT INTO volumes VALUES (?, 'aaa', ?)", vol, JSON.stringify(v));
  }
  await context.close();
});
after(async () => {
  await closeBrowser();
  await api.close();
  await app.close();
});

async function signedIn(sub, allow, opts = {}) {
  const o = await openApp(app, { cloud: { api: api.url, googleClientId: api.clientId }, ...opts });
  await seed(o.page, { cards });
  const token = await api.googleToken(sub);
  if (allow) {
    await o.page.evaluate((c) => onGoogle({ credential: c }), token);
    api.exec("UPDATE users SET books_at = 1 WHERE email = ?", sub + "@example.com");
    await o.page.evaluate(() => { bpTried = false; return bpSync(); });
  } else {
    await o.page.evaluate((c) => onGoogle({ credential: c }).then(() => bpSync()), token);
  }
  await o.page.evaluate(() => openDeck("d1"));
  return o;
}
const count = (page) => page.innerText("#bpn");
const shown = (page) => page.waitForFunction(() => {
  const i = document.querySelector("#bps").children[bp.at]?.querySelector("img");
  return i && i.complete && i.naturalWidth > 0;
});
const cached = (page) => page.evaluate(async () => (await caches.has("zt-books")) ? (await (await caches.open("zt-books")).keys()).length : 0);

test("signed out, or not allowed: no Book pages button, and the pages can't be opened", async () => {
  const o = await signedIn("stranger", false, { device: PHONE });
  assert.equal(await o.page.isVisible("#bpgo"), false);
  await o.page.evaluate(() => openPages("B1L01"));
  assert.equal(await o.page.isVisible("#bp"), false);
  assert.deepEqual(o.errors, []);
  await o.context.close();
});

test("allowed: the lesson opens on its first page; next, swipe, workbook, lesson list, and back", async () => {
  const { page, context, errors } = await signedIn("reader", true, { device: PHONE });
  await page.click("#bpgo");
  assert.equal(await count(page), "1 / 8");
  await shown(page);
  assert.equal(await page.isVisible("#tabs"), false, "the page has the whole screen");
  assert.equal(await page.isDisabled("#bpp"), true);
  await page.click("#bpx");
  assert.equal(await count(page), "2 / 8");
  await page.evaluate(() => $("bps").scrollTo({ left: $("bps").clientWidth * 4, behavior: "instant" }));
  await page.waitForFunction(() => $("bpn").textContent === "5 / 8");
  await shown(page);
  assert.ok((await page.locator("#bps img").count()) <= 5, "only the pages nearby are decoded");

  await page.click("#bpw");
  assert.equal(await count(page), "1 / 2", "the workbook's same lesson");
  await page.selectOption("#bpl", { label: "Lesson 2 · 我的家人" });
  assert.equal(await count(page), "1 / 2");
  await page.click("#bpt");
  assert.equal(await count(page), "1 / 3", "the textbook follows to lesson 2");
  await page.selectOption("#bpl", { index: 1 });
  assert.equal(await count(page), "5 / 8", "back at the page last read");

  await page.evaluate(() => appBack());
  assert.equal(await page.isVisible("#dk"), true, "back on the line page");
  assert.deepEqual(errors, []);
  await context.close();
});

test("zoom: buttons, limits, and the next page opens whole-page again only with zoom out", async () => {
  const { page, context, errors } = await signedIn("zoomer", true, { device: "desktop" });
  await page.click("#bpgo");
  await shown(page);
  const w = () => page.evaluate(() => $("bps").children[bp.at].querySelector("img").getBoundingClientRect().width);
  const w1 = await w();
  assert.ok(await page.evaluate(() => { const i = $("bps").children[0].querySelector("img").getBoundingClientRect(); const b = $("bps").getBoundingClientRect(); return i.top >= b.top - 1 && i.bottom <= b.bottom + 1; }), "a whole page fits on a computer");
  assert.equal(await page.isDisabled("#bpzo"), true);
  await page.click("#bpzi");
  await page.click("#bpzi");
  assert.ok(Math.abs((await w()) / w1 - 2) < 0.02, "twice as large");
  assert.ok(await page.evaluate(() => { const d = $("bps").children[0]; return d.scrollTop > 0; }), "zooms on the middle");
  await page.click("#bpzi");
  assert.equal(await page.isDisabled("#bpzi"), true, "3x at most");
  for (let i = 0; i < 3; i++) await page.click("#bpzo");
  assert.ok(Math.abs((await w()) - w1) < 1);
  await page.keyboard.press("ArrowRight");
  assert.equal(await count(page), "2 / 8");
  await page.keyboard.press("Escape");
  assert.equal(await page.isVisible("#dk"), true);
  assert.deepEqual(errors, []);
  await context.close();
});

test("an opened lesson works offline; one never opened says so; signing out removes the pages", async () => {
  const { page, context, errors } = await signedIn("offline", true, { device: PHONE });
  await page.click("#bpgo");
  await page.waitForFunction(() => bp.urls.size === 8);
  assert.equal(await cached(page), 8);
  await page.evaluate(() => appBack());
  await context.setOffline(true);
  await page.click("#bpgo");
  await shown(page);
  await page.selectOption("#bpl", { index: 2 });
  await page.waitForFunction(() => /offline/.test($("bps").textContent));
  await context.setOffline(false);
  await page.locator("#bps button").first().click();
  await shown(page);
  await page.evaluate(() => appBack());

  // the scans were made again: the old copies go, the new ones are fetched
  api.execBooks("UPDATE volumes SET rev = 'bbb' WHERE vol = 'b1t'");
  await page.evaluate(() => { bpTried = false; return bpSync(); });
  assert.equal(await cached(page), 0);
  await page.click("#bpgo");
  await page.waitForFunction(() => bp.urls.size === 8);
  await page.evaluate(() => appBack());

  // taken off the list by the admin: nothing left on the device
  api.exec("UPDATE users SET books_at = NULL WHERE email = 'offline@example.com'");
  await page.evaluate(() => { bpTried = false; return bpSync(); });
  assert.equal(await cached(page), 0);
  assert.equal(await page.isVisible("#bpgo"), false);
  assert.deepEqual(errors.filter((e) => !/ERR_INTERNET_DISCONNECTED|offline/i.test(e)), []);
  await context.close();
});

test("the Trip station card opens its lesson's pages and comes back to the map", async () => {
  const { page, context, errors } = await signedIn("tripper", true, { device: PHONE });
  await page.evaluate(() => trip());
  await page.waitForTimeout(400);
  await page.evaluate(() => openStation("hongshulin"));
  await page.click("#tpan .tp-bp");
  assert.equal(await page.locator("#bpl option:checked").innerText(), "Lesson 2 · 我的家人");
  await shown(page);
  await page.click("#bpb");
  assert.equal(await page.isVisible("#tpan .tp-bp"), true);
  assert.deepEqual(errors, []);
  await context.close();
});
