/* The app's storage (IndexedDB): upgrading keeps everything, and a future version that adds a store opens too. */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { serveApp, openApp, closeBrowser, fixture, seed } from "./helpers/app.mjs";

let app, cards;
before(async () => {
  app = await serveApp();
  cards = (await fixture("cards.json")).slice(0, 4);
});
after(async () => {
  await closeBrowser();
  await app.close();
});

const stores = (page) => page.evaluate(async () => {
  const d = await dbp;
  const ix = {};
  for (const s of d.objectStoreNames) {
    ix[s] = [...d.transaction(s).objectStore(s).indexNames].sort();
  }
  return { version: d.version, stores: [...d.objectStoreNames].sort(), ix, deck: (await dbGet("decks", "d1"))?.cards.length, day: await dbGet("log", "2026-12-01") };
});

test("a v1 database (before the review log) upgrades: the review log store is added and nothing is lost", async () => {
  const { page, context, errors } = await openApp(app);
  const src = await (await fetch(app.url + "js/db.js")).text();
  assert.match(src, /const DB_VERSION = 3;/);
  /* the db.js of v74: version 1, four stores, no indexes */
  const v1 = src.replace("const DB_VERSION = 3;", "const DB_VERSION = 1;").replace('const STORES = ["decks", "media", "prog", "log", "revs", "marks"];', 'const STORES = ["decks", "media", "prog", "log"];').replace("const INDEXES = { revs: [\"q\", \"t\"], marks: [\"q\"] };", "const INDEXES = {};");
  await context.route("**/js/db.js*", (route) => route.fulfill({ contentType: "text/javascript", body: v1 }));
  /* start from no database at all, as on a phone that had v74 */
  await page.evaluate(async () => {
    (await dbp).close();
    await new Promise((ok, no) => {
      const r = indexedDB.deleteDatabase("typein-practice");
      r.onsuccess = ok;
      r.onerror = no;
    });
  });
  await page.reload();
  await page.waitForFunction(() => typeof home === "function");
  /* closing the database under the running page can fail its last writes (WebKit says so): not part of the test */
  errors.length = 0;
  await seed(page, { cards, logs: [{ id: "2026-12-01", n: 5, ok: 4 }] });
  assert.equal((await stores(page)).version, 1);
  await context.unroute("**/js/db.js*");
  await page.reload();
  await page.waitForFunction(() => typeof home === "function");
  const got = await stores(page);
  assert.equal(got.version, 3);
  assert.deepEqual(got.stores, ["decks", "log", "marks", "media", "prog", "revs"]);
  assert.deepEqual(got.ix.revs, ["q", "t"]);
  assert.equal(got.deck, cards.length);
  assert.equal(got.day.n, 5);
  assert.deepEqual(errors, []);
});

test("upgrading the storage to a new version keeps the existing stores and their data", async () => {
  const { page, context, errors } = await openApp(app);
  await seed(page, { cards, logs: [{ id: "2026-12-01", n: 5, ok: 4 }] });
  await page.evaluate(() => revPut({ id: "rev-keep-0001", deck: "ACICC_Book1", card: "k", mode: "h", t: 5, g: 3, v: 0, el: 0, iv: 1, q: 1 }));
  /* the next version of db.js: one version up, with one more store */
  const src = await (await fetch(app.url + "js/db.js")).text();
  const next = src.replace("const DB_VERSION = 3;", "const DB_VERSION = 4;").replace('const STORES = ["decks", "media", "prog", "log", "revs", "marks"];', 'const STORES = ["decks", "media", "prog", "log", "revs", "marks", "extra"];');
  await context.route("**/js/db.js*", (route) => route.fulfill({ contentType: "text/javascript", body: next }));
  await page.reload();
  await page.waitForFunction(() => typeof home === "function");
  const got = await stores(page);
  assert.equal(got.version, 4);
  assert.deepEqual(got.stores, ["decks", "extra", "log", "marks", "media", "prog", "revs"]);
  assert.equal(got.deck, cards.length);
  assert.equal(got.day.n, 5);
  assert.equal((await page.evaluate(() => revsQueued())).length, 1, "the review log and its index are kept");
  assert.deepEqual(errors, []);
});
