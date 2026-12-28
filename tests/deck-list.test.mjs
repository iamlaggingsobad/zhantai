/* The list of books to install. In v1.7.1 it vanished whenever GitHub's API said 403 (60 requests an hour for each
   network address, shared by everyone on a phone network or campus). The app now reads decks/index.json from the site
   first, and keeps the last list that worked. openApp() cuts off api.github.com, so these tests see GitHub refusing. */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { serveApp, openApp, closeBrowser, fixture, seed, ROOT, openLines } from "./helpers/app.mjs";
import { deckIndex } from "../scripts/deck-index.mjs";

let app, cards;
before(async () => {
  app = await serveApp();
  cards = await fixture("cards.json");
});
after(async () => {
  await closeBrowser();
  await app.close();
});

const BOOKS = ["ACICC Book 2", "ACICC Book 3", "ACICC Book 4", "ACICC Book 5", "ACICC Book 6"];
const RATE_LIMIT = { status: 403, contentType: "application/json", body: '{"message":"API rate limit exceeded"}', headers: { "Access-Control-Allow-Origin": "*" } };

/** the books' names in the "More books" list on the Trip screen (from each row's button: "Install ACICC Book 2"), or null while it is hidden */
async function listed(page) {
  await page.evaluate(async () => {
    ghList = null;
    await ghNewDecks();
  });
  if (await page.locator("#ghnew").evaluate((e) => e.classList.contains("hid"))) {
    return null;
  }
  return (await page.locator("#ghnew .gh-row button").evaluateAll((bs) => bs.map((b) => b.getAttribute("aria-label")))).map((t) => t.replace(/^(Install|Update|Add audio) /, ""));
}

test("decks/index.json lists every book in decks/ (run npm run deck-index after changing one)", async () => {
  assert.equal(await readFile(join(ROOT, "decks", "index.json"), "utf8"), await deckIndex());
});

test("the books not on this device are listed while GitHub's API refuses (rate limit)", async () => {
  const { page, context, errors } = await openApp(app);
  let api = 0;
  await context.route("https://api.github.com/**", (route) => {
    api++;
    return route.fulfill(RATE_LIMIT);
  });
  await seed(page, { cards });
  const names = await listed(page);
  assert.ok(names, "the list is shown");
  for (const b of BOOKS) {
    assert.ok(names.includes(b), b + " is listed");
  }
  assert.equal(api, 0, "GitHub's API isn't needed when the site has the list");
  assert.equal(await page.locator("#ghnew .gh-row .due").first().textContent().then((t) => /MB/.test(t)), true, "sizes come from the index");
  assert.deepEqual(errors, []);
  await context.close();
});

test("More books: each book as the line it opens, as a list or as tiles (kept)", async () => {
  const { page, context, errors } = await openApp(app);
  /* Book 1 here with its audio: nothing to update, so every row is a book not here yet */
  await seed(page, { cards: cards.map((c) => ({ ...c, a: "x.mp3" })) });
  assert.ok(await listed(page));
  assert.match(await page.innerText("#ghnew .gh-h"), /Coming soon\s*即將通車/);
  const row = page.locator('#ghnew .gh-row[data-n="ACICC_Book2.apkg"]');
  assert.equal(await row.locator(".gh-sl").textContent(), "綠");
  assert.equal(await row.locator("b span").textContent(), "松山新店線");
  assert.match(await row.locator(".due").textContent(), /^\d+ MB · Songshan-Xindian Line$/);
  assert.equal(await row.locator("button").getAttribute("aria-label"), "Install ACICC Book 2");
  assert.equal(await page.evaluate(() => $("ghnew").classList.contains("tiles")), false, "a list at first");
  // the list sits on the Trip page
  await page.evaluate(() => trip());
  await listed(page);
  await openLines(page);
  await page.click('#ghnew .gh-vw [data-v="tiles"]');
  assert.equal(await page.evaluate(() => $("ghnew").classList.contains("tiles")), true);
  assert.equal(await page.evaluate(() => localStorage.getItem("ghView")), "tiles");
  await listed(page);
  assert.equal(await page.evaluate(() => $("ghnew").classList.contains("tiles")), true, "still tiles when drawn again");
  assert.equal(await page.getAttribute('#ghnew .gh-vw [data-v="tiles"]', "aria-pressed"), "true");
  assert.deepEqual(errors, []);
  await context.close();
});

test("after restoring six books on a computer: Trip's lists stay under the header, and a book studied in another mode isn't \"not started\"", async () => {
  const { page, context, errors } = await openApp(app, { viewport: { width: 1340, height: 915 } });
  /* the backup: six books without audio, the first one studied in English while the app is set to hanzi */
  const decks = [1, 2, 3, 4, 5, 6].map((b) => {
    const cs = cards.map((c) => ({ h: c.h + b, p: c.p, e: c.e, x: "", g: c.g || "" }));
    const e = b > 1 ? {} : Object.fromEntries(cs.slice(0, 5).map((c, i) => [c.h + "|" + c.p + "|" + c.e, { b: 2, d: 9e12, s: 2, r: 2, w: 0, t: 1_796_300_000_000 + i }]));
    return { name: "ACICC_Book" + b, src: "ACICC_Book" + b, n: cs.length, cards: cs, c: {}, m: { e }, u: {} };
  });
  const res = await page.evaluate((o) => importProgress(o), { v: 3, t: 1_796_300_000_000, mode: "h", modeT: 1, decks });
  assert.match(res, /^Restored: 5 words updated\. Added 6 books without audio/);
  await page.evaluate(() => trip());
  assert.equal((await listed(page)).length, 6);
  await page.waitForTimeout(500);
  const due = await page.locator("#decks .deck .due").allTextContents();
  assert.equal(due.length, 6);
  assert.doesNotMatch(due[0], /not started/);
  assert.ok(due.slice(1).every((x) => /not started/.test(x)), due.join(" / "));
  assert.match(await page.locator("#ghnew .gh-row .due").first().textContent(), /^\d+ MB · audio and strokes missing$/);
  const y = await page.evaluate(() => {
    scrollTo(0, 0);
    const r = (q) => document.querySelector(q).getBoundingClientRect();
    return { hd: r("#trip .hd").bottom, map: r("#tmap").top, lines: r("#trl").top, end: r("#trl").bottom };
  });
  assert.ok(y.end > 915, "the lists are taller than the window: " + JSON.stringify(y));
  assert.ok(y.map >= y.hd && y.lines >= y.hd, "under the header: " + JSON.stringify(y));
  assert.deepEqual(errors, []);
  await context.close();
});

test("an installed row shows a tick for about a second, then leaves the list (at once with reduced motion)", async () => {
  const { page, context, errors } = await openApp(app);
  await seed(page, { cards: cards.map((c) => ({ ...c, a: "x.mp3" })) });
  assert.ok(await listed(page));
  const n = await page.locator("#ghnew .gh-row").count();
  const drop = (name) => page.evaluate((name) => ghDrop([...document.querySelectorAll("#ghnew .gh-row")].find((r) => r.dataset.n === name)), name);
  await drop("ACICC_Book2.apkg");
  const row = page.locator('#ghnew .gh-row[data-n="ACICC_Book2.apkg"]');
  assert.equal(await row.locator(".gh-in use").getAttribute("href"), "#i-check", "a tick in place of Install");
  await page.waitForTimeout(400);
  assert.equal(await row.count(), 1, "still there while the tick shows");
  await row.waitFor({ state: "detached", timeout: 3000 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await drop("ACICC_Book3.apkg");
  await page.locator('#ghnew .gh-row[data-n="ACICC_Book3.apkg"]').waitFor({ state: "detached", timeout: 1600 });
  assert.equal(await page.locator("#ghnew .gh-row").count(), n - 2, "the other books stay");
  assert.deepEqual(errors, []);
  await context.close();
});

test("with no index and GitHub refusing, the last list that worked is shown; with neither, the list stays hidden", async () => {
  const { page, context, errors } = await openApp(app);
  await seed(page, { cards });
  assert.ok(await listed(page), "first visit: the list loads and is saved");

  await context.route("**/decks/index.json", (route) => route.fulfill({ status: 404, body: "" }));
  const names = await listed(page);
  assert.ok(names, "the saved list is shown");
  for (const b of BOOKS) {
    assert.ok(names.includes(b), b + " is still listed");
  }

  await page.evaluate(() => localStorage.removeItem("ghDecks"));
  assert.equal(await listed(page), null, "nothing saved and nothing reachable: hidden, no error");
  assert.deepEqual(errors, []);
  await context.close();
});

test("a book installed without the example's pinyin and English is offered as an update", async () => {
  const { page, context, errors } = await openApp(app);
  /* audio present, so it isn't the "Add audio" offer */
  const old = cards.map((c) => ({ ...c, a: "x.mp3", xp: "", xe: "" }));
  await seed(page, { cards: old });
  await listed(page);
  const row = page.locator('#ghnew .gh-row[data-n="ACICC_Book1.apkg"]');
  assert.equal(await row.locator("button span").textContent(), "Update");
  assert.match(await row.locator(".due").textContent(), /pinyin and English to example sentences/);

  await seed(page, { cards: cards.map((c) => ({ ...c, a: "x.mp3" })) });
  await listed(page);
  assert.equal(await row.count(), 0, "a book with them isn't offered");
  assert.deepEqual(errors, []);
  await context.close();
});

/* Cloudflare refuses files over 25 MiB, so the site keeps each book in parts (v1.10.0): the app joins them, with
   progress counted across the parts, at the live address */
const SITE = "https://zhantai-app.pages.dev/";

test("a book the site keeps in parts downloads as one file, without GitHub", async () => {
  const name = "ACICC_Book9.apkg";
  const part = (i) => Buffer.from(Array.from({ length: i === 3 ? 4 : 10 }, (_, j) => i * 10 + j));
  let github = 0;
  const fake = (route, u) => {
    if (u.startsWith("https://api.github.com/")) {
      github++;
      route.abort();
      return true;
    }
    if (u.startsWith(SITE + "decks/index.json")) {
      route.fulfill({ contentType: "application/json", body: JSON.stringify([{ name, size: 24, parts: 3 }]) });
      return true;
    }
    const m = /decks\/ACICC_Book9\.apkg\.(\d)$/.exec(u);
    if (m) {
      route.fulfill({ contentType: "application/octet-stream", body: part(+m[1]) });
      return true;
    }
    return false;
  };
  const { page, context, errors } = await openApp(app, { at: SITE, fake });
  const got = await page.evaluate(async (n) => {
    const seen = [];
    const buf = await fetchDeck(n, (a, t) => seen.push([a, t]));
    return { bytes: [...new Uint8Array(buf)], last: seen[seen.length - 1] };
  }, name);
  assert.deepEqual(got.bytes, [...Buffer.concat([part(1), part(2), part(3)])]);
  assert.deepEqual(got.last, [24, 24], "progress counts across the parts, up to the whole size");
  assert.equal(github, 0, "GitHub isn't needed");
  assert.deepEqual(errors, []);
  await context.close();
});
