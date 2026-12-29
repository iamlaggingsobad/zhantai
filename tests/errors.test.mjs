/* Error reports (js/errors.js → POST /errors): what is sent, what is left out, and how often. Runs the real Worker
   locally (tests/helpers/api.mjs). */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { join } from "node:path";
import { serveApp, openApp, closeBrowser, ROOT, sleep } from "./helpers/app.mjs";
import { startApi } from "./helpers/api.mjs";

let app, api;
before(async () => {
  app = await serveApp();
  api = await startApi(app.url);
});
after(async () => {
  await closeBrowser();
  await api.close();
  await app.close();
});

const open = () => openApp(app, { cloud: { api: api.url, googleClientId: "" } });
const rows = () => api.rows("errors");
/* an error inside one of the app's own files, the way a bug would throw one */
const appBug = (page) => page.evaluate(() => setTimeout(() => showWhatsNew("v1.0.0", null)));
/* sends what was gathered now, instead of after ERR_WAIT, and waits for the server */
async function flush(page) {
  await sleep(100);
  await page.evaluate(() => errFlush());
  await sleep(300);
}

test("an error in the app is reported once, counted, with its file and line and nothing personal", async () => {
  api.exec("DELETE FROM errors");
  const { page, context } = await open();
  for (let i = 0; i < 3; i++) {
    await appBug(page);
  }
  await page.evaluate(() => setTimeout(() => Promise.reject(new Error("sync failed for kleo@example.com with token eyJhbGciOi.eyJzdWIiOi.c2lnbmF0dXJl"))));
  await flush(page);
  const r = rows();
  assert.equal(r.length, 2);
  const bug = r.find((x) => x.kind === "error");
  assert.equal(bug.count, 3, "the same error three times is one row");
  assert.match(bug.source, /^js\/whats-new\.js:\d+:\d+$/, "the file is named without the site's address");
  assert.match(bug.stack, /js\/whats-new\.js/);
  assert.equal(bug.version, await page.evaluate(() => APPV));
  assert.equal(bug.build, await page.evaluate(() => APP_FULL), "the build too, so Next and previews can be told from live");
  assert.match(bug.build, /^v\d+\.\d+\.\d+(\+[0-9a-f]{7})?$/);
  assert.equal(bug.channel, "dev", "a copy on this computer");
  assert.match(bug.browser, /^(Chrome|Safari) \d+ \w+/);
  const rej = r.find((x) => x.kind === "rejection");
  assert.equal(rej.message, "sync failed for <email> with token <token>");
  assert.doesNotMatch(JSON.stringify(r), /example\.com|127\.0\.0\.1/);
  await context.close();
});

test("the same error isn't sent again from this device for a day; at most five errors a visit", async () => {
  api.exec("DELETE FROM errors");
  const { page, context } = await open();
  await appBug(page);
  await flush(page);
  assert.equal(rows()[0].count, 1);
  await page.reload();
  await page.waitForFunction(() => typeof home === "function");
  await appBug(page);
  await flush(page);
  assert.equal(rows()[0].count, 1, "sent yesterday's way: not again today");
  /* eight different errors from a file on the site (code run by the test itself has no file in WebKit, so the app
     would rightly take it for someone else's) */
  await context.route("**/js/test-errors.js*", (route) => route.fulfill({
    contentType: "text/javascript",
    body: 'for (let i = 0; i < 8; i++) { setTimeout(() => { throw new Error("error number " + "abcdefgh"[i]); }); }',
  }));
  await page.addScriptTag({ url: "js/test-errors.js" });
  await flush(page);
  assert.equal(rows().length, 1 + 5);
  await context.close();
});

test("errors from other sites' scripts and browser extensions are ignored; no reports without an account server", async () => {
  api.exec("DELETE FROM errors");
  const { page, context } = await open();
  await page.evaluate(() => {
    errAdd("error", "Script error.", "", 0, 0, "");
    errAdd("error", "gsi broke", "https://accounts.google.com/gsi/client", 1, 1, "");
    errAdd("error", "extension broke", "", 0, 0, "Error\n    at chrome-extension://abc/content.js:1:1");
  });
  await flush(page);
  assert.equal(rows().length, 0);
  await context.close();

  const off = await openApp(app);
  await appBug(off.page);
  await sleep(100);
  assert.equal(await off.page.evaluate(() => errOn()), false);
  await off.page.evaluate(() => errFlush());
  await sleep(200);
  assert.equal(rows().length, 0);
  await off.context.close();
});

test("the app removes the same personal data as the server does", async () => {
  const { scrub } = await import(pathToFileURL(join(ROOT, "server", "src", "errors.ts")).href);
  const samples = [
    "x for kleo.test+1@gmail.com",
    "Bearer abc.def-123",
    "at https://x.test/a.js?key=secret#frag:1:2",
    "id 123456789012345 and 12345",
    "jwt eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiIxIn0.sig",
    "token AbCdEf0123456789AbCdEf0123 and renderMeasureWordDrillAnswer",
    "讀書 couldn’t save",
  ];
  const { page, context } = await openApp(app);
  const inPage = await page.evaluate((list) => list.map(errScrub), samples);
  assert.deepEqual(inPage, samples.map(scrub));
  await context.close();
});
