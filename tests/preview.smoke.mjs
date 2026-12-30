/* Smoke test of a published copy of the site (CI runs it on the preview link before "Make site live" may go ahead).
   Not part of npm test: it needs the internet and a real book download. Run it with
     SITE_URL=https://next.zhantai-app.pages.dev/ npm run test:preview          (BROWSER=webkit for iPhone)
   EXPECT_VERSION (CI sets it from index.html) checks that the link shows the version just pushed.
   Acceptance checks, on a phone (iPhone in WebKit, Android in Chromium):
   - The site opens, shows the expected version, and its service worker takes over.
   - At a preview link (next.…, wip-….zhantai-app.pages.dev, or the old next-learntw.…), the "Preview" strip shows; at the live address it doesn't.
   - Book 1 installs from the site (downloaded in parts, unpacked in the browser).
   - Three cards can be answered right by typing their pinyin, and the answers are saved.
   - With the network off, a reload still opens the app with the book on it.
   - No page errors, and no console errors while online. */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { closeBrowser, PHONE, openLinePage, openLines } from "./helpers/app.mjs";
import { openSite } from "./helpers/site.mjs";

const URL_ = process.env.SITE_URL;
if (!URL_) {
  throw new Error("set SITE_URL to the site to check, such as https://next.zhantai-app.pages.dev/");
}
const BOOK = "ACICC_Book1.apkg";

after(closeBrowser);

test(`${PHONE}: ${URL_} opens, installs Book 1, answers three cards and works offline`, { timeout: 5 * 60_000 }, async (t) => {
  /* no What's new note, iPhone tip, intro step or auto audio in the way; every question typed, not a kind per word */
  const { page, context, errors } = await openSite({ url: URL_ }, {
    device: PHONE,
    init: () => {
      if (!localStorage.getItem("seenV")) {
        Object.entries({ seenV: "v999.0.0", iosTip: "1", ob: "1", tipx: "1", si: "0", aa: "0", rb: "0", ask4: "0" }).forEach(([k, v]) => localStorage.setItem(k, v));
      }
    },
  });

  const version = await page.evaluate(() => document.querySelector('meta[name="app-version"]').content);
  if (process.env.EXPECT_VERSION) {
    assert.equal(version, process.env.EXPECT_VERSION, "the link shows the version just pushed");
  }
  const preview = /^(next|pr-\d+|wip-[a-z0-9-]+)(-learntw\.|\.zhantai-app\.)/.test(new URL(URL_).hostname);
  assert.equal(await page.isVisible("#pvbar"), preview, preview ? "the preview strip shows" : "no preview strip on the live site");

  /* install Book 1 the way a person does: its row under More books, then Install */
  await page.click("#tbtrip");
  const row = page.locator(`#ghnew .gh-row[data-n="${BOOK}"]`);
  await row.locator(".gh-in").click({ timeout: 30_000 });
  /* when it's in, the row leaves More books and the book is under Your books */
  await page.waitForSelector("#decks .deck", { state: "attached", timeout: 4 * 60_000 }).catch(async (e) => {
    /* where it stopped: the book's row under More books, which screen is up, and any errors */
    const where = await page.evaluate(() => JSON.stringify({
      row: document.querySelector("#ghnew .gh-row")?.textContent,
      trip: !document.querySelector("#trip").classList.contains("hid"),
      home: !document.querySelector("#home").classList.contains("hid"),
      decks: document.querySelector("#decks")?.innerHTML.slice(0, 300),
      bm: document.querySelector("#bm")?.textContent,
    }));
    throw new Error(e.message + "\n" + where + "\n" + errors.join("\n"));
  });
  const id = await page.evaluate(async () => (await dbAll("decks"))[0].id);

  /* three cards, right, in pinyin */
  await page.evaluate((id) => localStorage.setItem("mode@" + id, "p"), id);
  /* the home screen redraws once more after an install, once the row's tick has shown and the row has left the list
     (about 1.4 s): let it settle before tapping the book */
  await page.waitForTimeout(2500);
  /* with a book, Your lines sits shut in a bar over the map */
  await openLinePage(page);
  await page.waitForSelector("#start", { state: "visible" });
  await page.click("#start");
  for (let i = 0; i < 3; i++) {
    await page.waitForSelector("#ansbox input", { state: "visible" });
    await page.fill("#ansbox input", await page.evaluate(() => cur.c.p));
    await page.click("#go");
    await page.waitForSelector("#fb.ok");
    if (i < 2) {
      await page.click("#go");
      await page.waitForFunction(() => !document.querySelector("#fb.ok"));
    }
  }
  const saved = await page.evaluate((id) => dbGet("prog", id).then((p) => Object.keys(((p || {}).m || {}).p || {}).length), id);
  assert.equal(saved, 3, "three answers saved");
  assert.deepEqual(errors, [], "no errors while online");

  /* offline: the service worker opens the app, with the book still there */
  await context.setOffline(true);
  await page.reload();
  await page.waitForFunction(() => typeof home === "function");
  await page.click("#tbtrip");
  await openLines(page);
  /* offline, only page errors count: a font slice that was never used can't load (by design) */
  assert.deepEqual(errors.filter((e) => !/Failed to load|Load failed|Cannot load|woff2/.test(e)), []);
  await context.close();
});
