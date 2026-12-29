/* End to end, on the site as it is published: the service worker installs, the app works offline, an installed copy
   updates to a new release (with its What's new note), and sign-in and sync work with the service worker running.
   These are the paths that broke live before: a file left out of the deploy kept phones on an old version (v1.4.0). */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { closeBrowser, fixture, seed, sleep, openLinePage } from "./helpers/app.mjs";
import { serveSite, openSite, swList, swConst, cacheNames, waitForCaches } from "./helpers/site.mjs";
import { startApi } from "./helpers/api.mjs";

let cards, VERSION, LIBS, FONTS, cached;
before(async () => {
  cards = await fixture("cards.json");
  VERSION = await swConst("VERSION");
  LIBS = await swConst("LIBS");
  FONTS = await swConst("FONTS");
  cached = [...(await swList("CORE")), ...(await swList("STATIC")), ...(await swList("FONT_SET"))];
});
after(closeBrowser);

const appVersion = (page) => page.textContent("#ver");

/* opens the book, starts a session in pinyin mode and types the right answer, by tapping like a person would */
async function studyOneCard(page) {
  await page.evaluate(() => localStorage.setItem("mode@d1", "p"));
  await page.click("#tbtrip");
  await openLinePage(page);
  await page.click("#start");
  await page.waitForSelector("#ansbox input");
  await page.fill("#ansbox input", await page.evaluate(() => cur.c.p));
  await page.click("#go");
  await page.waitForSelector("#fb.ok");
  return page.evaluate(() => dbGet("prog", "d1").then((p) => Object.keys((p.m || {}).p || {}).length));
}

test("the published site installs: every file the service worker caches is there, and it takes over", async () => {
  const site = await serveSite();
  try {
    const { page, context, errors } = await openSite(site);
    const missing = site.log.filter((r) => r.status !== 200).map((r) => r.path);
    assert.deepEqual(missing, [], "files the app asked for that the published site doesn't have");
    assert.deepEqual(await cacheNames(page), [FONTS, LIBS, VERSION].sort());
    const notCached = await page.evaluate(async (list) => {
      const out = [];
      for (const f of list) {
        if (!(await caches.match(new URL(f, location.href).href))) {
          out.push(f);
        }
      }
      return out;
    }, cached);
    assert.deepEqual(notCached, []);
    assert.equal(await appVersion(page), VERSION.replace("learntw-", ""));
    assert.deepEqual(errors, []);
    await context.close();
  } finally {
    await site.close();
  }
});

test("after the first visit the app works offline: it starts, opens a book and records an answer", async () => {
  const site = await serveSite();
  try {
    const { page, context, errors } = await openSite(site);
    await seed(page, { cards, local: { si: "0", aa: "0" } });
    site.down = true;
    await context.setOffline(true);
    await page.reload();
    await page.waitForFunction(() => typeof home === "function");
    assert.equal(await appVersion(page), VERSION.replace("learntw-", ""));
    assert.equal(await studyOneCard(page), 1, "the answer is saved");
    assert.deepEqual(errors, []);
    await context.close();
  } finally {
    await site.close();
  }
});

test("an installed copy updates to a new release: Update ready, old caches gone, What's new once, then offline on the new version", async () => {
  const site = await serveSite();
  try {
    const { page, context, errors } = await openSite(site);
    await seed(page, { cards, local: { si: "0", aa: "0" } });
    await page.evaluate((v) => localStorage.setItem("seenV", v), VERSION.replace("learntw-", ""));
    await site.release("v99.0.0", "Pretend change for the update test.");

    // the person opens the app again: the page comes from the network, the new service worker installs behind it
    await page.reload();
    await page.waitForFunction(() => typeof home === "function");
    await page.waitForFunction(() => document.getElementById("ver").textContent === "Update ready", null, { timeout: 20000 });
    // the old version's cache is removed; fonts and libraries are kept, not downloaded again
    await waitForCaches(page, [FONTS, LIBS, "learntw-v99.0.0"]);
    assert.equal(await page.textContent("#wnt"), "Updated to v99.0.0");
    assert.match(await page.textContent("#wnb"), /Pretend change for the update test\./);

    // a phone: nothing in the header, a dot on Settings; tapping Update ready at the top of Settings loads the new version
    assert.ok(await page.isHidden("#ver"), "no pill in the header");
    assert.equal(await page.$eval("#tbset", (b) => b.classList.contains("dot")), true, "a dot on the Settings tab");
    await page.click("#tbset");
    await page.click("#updr");
    await page.waitForFunction(() => document.getElementById("ver").textContent === "v99.0.0");
    assert.ok(await page.isHidden("#wn"), "What's new shows once");

    // the new version's files were all saved: it starts offline
    site.down = true;
    await context.setOffline(true);
    await page.reload();
    await page.waitForFunction(() => typeof home === "function");
    assert.equal(await appVersion(page), "v99.0.0");
    assert.equal(await studyOneCard(page), 1);
    assert.deepEqual(errors, []);
    await context.close();
  } finally {
    await site.close();
  }
});

test("after a deploy, a page served from the saved copy still gets the scripts it was built with", async () => {
  const site = await serveSite();
  try {
    const { page, context, errors } = await openSite(site);
    await seed(page, { cards, local: { si: "0", aa: "0" } });
    /* the site now has a newer build, and on a weak signal the page itself doesn't arrive: the saved page starts */
    site.set("js/settings-sheet.js", "window.newer = true;");
    site.lost = new Set(["index.html", "sw.js"]);
    await page.reload();
    await page.waitForFunction(() => typeof openSettings === "function" && !window.newer);
    await page.click("#tbset");
    await page.waitForSelector("#set:not(.hid)");
    assert.deepEqual(errors, []);
    await context.close();
  } finally {
    await site.close();
  }
});

/** runs a check again when a navigation cut it short (WebKit may load the page twice after an update) */
async function settled(page, fn) {
  for (let i = 0; ; i++) {
    try {
      return await fn();
    } catch (e) {
      if (i > 4 || !/context was destroyed|navigat/i.test(String(e))) {
        throw e;
      }
      await page.waitForLoadState("load").catch(() => {});
    }
  }
}

test("a deploy between releases (same version, new build) is found by itself: Update ready, and the reload brings it", async () => {
  const site = await serveSite();
  try {
    const { page, context, errors } = await openSite(site);
    await seed(page, { cards, local: { si: "0", aa: "0" } });
    // the same app-version, another commit: before, sw.js stayed the same, so the browser kept the old app until it was reinstalled
    site.set("sw.js", (await site.get("sw.js")).replace(/const BUILD = "[^"]*";/, 'const BUILD = "nextbld";'));
    site.set("index.html", (await site.get("index.html")).replace(/<meta name="app-build" content="[^"]*">/, '<meta name="app-build" content="nextbld">'));
    await page.reload();
    await page.waitForFunction(() => typeof home === "function");
    await page.waitForFunction(() => document.getElementById("ver").textContent === "Update ready", null, { timeout: 20000 });
    await waitForCaches(page, [FONTS, LIBS, VERSION]);
    /* on a computer the card under the sidebar's name says it, not the header's pill */
    await page.setViewportSize({ width: 1280, height: 860 });
    await page.waitForSelector("#updc", { state: "visible" });
    assert.ok(await page.isHidden("#ver"), "no pill in the header beside it");
    assert.match(await page.innerText("#updc"), /新版\s*Update ready\s*Tap to reload/);
    /* it fits the sidebar: its title is the card's own 14px, not the sidebar name's 22px (2026-12-15 bug) */
    assert.deepEqual(await page.evaluate(() => {
      // layout sizes, not the box on screen: the card arrives with a stamp's little bounce
      const c = $("updc"), t = document.querySelector(".tb-brand");
      return [getComputedStyle(document.querySelector("#updc b")).fontSize, c.offsetWidth <= t.clientWidth + 1, c.scrollWidth <= c.clientWidth + 1];
    }), ["14px", true, true]);
    assert.equal(await page.isHidden("#updr"), true, "on a computer Settings doesn't show it again: the sidebar has it");
    await page.click("#updc");
    // WebKit can load the page more than once here (the reload, then the new worker taking over), so retry across a navigation
    await settled(page, () => page.waitForFunction(() => typeof home === "function" && APP_BUILD === "nextbld"));
    assert.equal(await settled(page, () => page.evaluate(() => dbAll("decks").then((d) => d.length))), 1, "the book stays");
    assert.deepEqual(errors, []);
    await context.close();
  } finally {
    await site.close();
  }
});

test("Settings > Update app: up to date says so; Reload app files saves the app again from the site, books and progress kept", async () => {
  const site = await serveSite();
  try {
    const { page, context, errors } = await openSite(site);
    await seed(page, { cards, local: { si: "0", aa: "0" } });
    assert.equal(await studyOneCard(page), 1);
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    await page.evaluate(() => home());
    await page.evaluate(() => {
      updateApp();
    });
    await page.waitForSelector("#dlg:not(.hid)");
    assert.equal(await page.textContent("#dlgt"), "Zhàntái is up to date");
    const n0 = site.log.filter((r) => r.path === "css/base.css").length;
    const fontsSaved = () => page.evaluate((f) => caches.open(f).then((c) => c.match("fonts/fonts.css")).then(Boolean), FONTS);
    const f0 = await fontsSaved();
    await Promise.all([page.waitForEvent("load", { timeout: 60000 }), page.click("#dlgo")]);
    await page.waitForFunction(() => typeof home === "function");
    await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 20000 });
    // the app's files came from the site again (more than once: the save, then the reload)
    assert.ok(site.log.filter((r) => r.path === "css/base.css").length > n0, "the files came from the site again");
    assert.equal(await page.evaluate(() => dbGet("prog", "d1").then((p) => Object.keys((p.m || {}).p || {}).length)), 1, "progress stays");
    assert.equal(await page.evaluate(() => dbAll("decks").then((d) => d.length)), 1, "the book stays");
    // and it works offline again
    site.down = true;
    await context.setOffline(true);
    await page.reload();
    await page.waitForFunction(() => typeof home === "function");
    assert.ok((await studyOneCard(page)) >= 1, "offline, an answer is saved");
    assert.ok(f0 && (await fontsSaved()), "the saved fonts are kept");
    assert.deepEqual(errors, []);
    await context.close();
  } finally {
    await site.close();
  }
});

test("a release with a file missing from the deploy keeps installed copies working on the old version", async () => {
  const site = await serveSite();
  try {
    const { page, context, errors } = await openSite(site);
    await seed(page, { cards, local: { si: "0", aa: "0" } });
    // v99's service worker caches a file that was never published: its install must fail without harm
    await site.release("v99.0.0");
    site.set("sw.js", (await site.get("sw.js")).replace('"data/deck-meta.json"', '"data/deck-meta.json", "data/not-published.json"'));
    await page.evaluate(() => swReg.update().catch(() => {}));
    await sleep(1500);
    // the working version stays, and the failed one's half-saved files are removed
    await waitForCaches(page, [FONTS, LIBS, VERSION]);
    assert.ok(site.log.some((r) => r.path === "data/not-published.json" && r.status === 404), "the new version did try to install");
    site.down = true;
    await context.setOffline(true);
    await page.reload();
    await page.waitForFunction(() => typeof home === "function");
    assert.equal(await appVersion(page), VERSION.replace("learntw-", ""), "offline it is still the old, complete version");
    assert.equal(await studyOneCard(page), 1);
    assert.deepEqual(errors, []);
    await context.close();
  } finally {
    await site.close();
  }
});

test("sign-in and sync work on the published site with the service worker running", async () => {
  const site = await serveSite();
  const api = await startApi(site.url);
  try {
    await site.setCloud({ api: api.url, googleClientId: api.clientId });
    const signIn = async () => {
      const o = await openSite(site, { onlyFrom: [api.url] });
      await seed(o.page, { cards, local: { si: "0", aa: "0" } });
      await o.page.evaluate((c) => onGoogle({ credential: c }), await api.googleToken("pwa-user"));
      await o.page.waitForFunction(() => clSignedIn());
      return o;
    };
    const A = await signIn();
    assert.equal(await studyOneCard(A.page), 1);
    await A.page.evaluate(() => cloudSync());
    const B = await signIn();
    await B.page.evaluate(() => cloudSync());
    const got = await B.page.evaluate(() => dbGet("prog", "d1").then((p) => Object.keys((p.m || {}).p || {}).length));
    assert.equal(got, 1, "the answer made on A reaches B");
    assert.deepEqual(A.errors, []);
    assert.deepEqual(B.errors, []);
    await A.context.close();
    await B.context.close();
  } finally {
    await api.close();
    await site.close();
  }
});
