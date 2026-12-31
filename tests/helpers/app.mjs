/* Test helpers: serve the app over http, open it in a browser, and seed a deck.
   Every test gets its own browser context, so storage (IndexedDB, localStorage) never leaks between tests.
   BROWSER=webkit runs the tests in WebKit (Safari's engine: every browser on an iPhone uses it); the default is
   Chromium (Chrome on Android, Edge and Chrome on Windows). */
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { createRequire } from "node:module";
import { join, extname, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { watch as closeSelf } from "../../scripts/test-close.mjs";

const require = createRequire(import.meta.url);
const playwright = require("playwright");

export const BROWSER = process.env.BROWSER || "chromium";
if (!["chromium", "webkit"].includes(BROWSER)) {
  throw new Error("BROWSER must be chromium or webkit, not " + BROWSER);
}
/* phone and computer screens the tests use: the owner studies on a phone; iPhone users come first */
export const DEVICES = {
  iphone: { ...playwright.devices["iPhone 13"] },
  android: { ...playwright.devices["Pixel 7"] },
  desktop: { viewport: { width: 1280, height: 800 } },
};
/* the phone of each engine: an iPhone runs WebKit, an Android phone runs Chromium */
export const PHONE = BROWSER === "webkit" ? "iphone" : "android";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
/* the built site (npm run build; npm test builds first): what CI publishes. decks/ isn't copied into it for tests
   (200 MB), so the books are served from the repo, as the site serves them. */
export const DIST = join(ROOT, "dist");
/** fails early, and says why, when the site hasn't been built */
export async function builtSite() {
  const ok = await stat(join(DIST, "sw.js")).then((s) => s.isFile(), () => false);
  if (!ok) {
    throw new Error("dist/ has no built site: run npm run build (npm test does it first)");
  }
}
export const siteFile = (path) => join(/^\/?decks\//.test(path) ? ROOT : DIST, path);
export const fixture = async (name) => JSON.parse(await readFile(join(ROOT, "tests", "fixtures", name), "utf8"));

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml" };

/** A tiny static file server for the built site, on a random free port. extra(url, res): answers a request itself (true). */
export async function serveApp(extra) {
  await builtSite();
  const server = createServer(async (req, res) => {
    if (extra && await extra(new URL(req.url, "http://x"), res)) return;
    const path = decodeURIComponent(new URL(req.url, "http://x").pathname);
    const file = siteFile(path.endsWith("/") ? path + "index.html" : path);
    if (path.includes("..")) return res.writeHead(403).end();
    try {
      if (!(await stat(file)).isFile()) throw new Error();
      res.writeHead(200, { "Content-Type": TYPES[extname(file)] ?? "application/octet-stream" });
      res.end(await readFile(file));
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  return { url: `http://127.0.0.1:${server.address().port}/`, close: () => new Promise((ok) => server.close(ok)) };
}

let browser;
let closing = false;
export async function launch() {
  // The test API runs on its own local port. Newer Chromium (Local Network Access) refuses a page's requests to another
  // local port unless a person allows it, and no one is there to click Allow in a test. Only this test browser is
  // changed; the live site and its CSP are not.
  const args = BROWSER === "chromium" ? ["--disable-features=LocalNetworkAccessChecks,LocalNetworkAccessChecksWebSockets"] : [];
  if (!closing) {
    closing = true;
    closeSelf();
  }
  browser ??= await playwright[BROWSER].launch({ args });
  return browser;
}
export async function closeBrowser() {
  await browser?.close();
  browser = undefined;
}

/** an init script: the computer's voice says nothing in tests. It is the system's own, so the browser's mute misses it */
export function hush() {
  if (window.speechSynthesis) speechSynthesis.speak = () => {};
}

/** the options for a new browser context on `device` (a DEVICES key), or a plain 400×860 window */
export function contextOptions(device) {
  if (!device) {
    return { viewport: { width: 400, height: 860 } };
  }
  const d = { ...DEVICES[device] };
  delete d.defaultBrowserType;
  return d;
}

/**
 * Opens the app in a fresh context.
 * - cloud: { api, googleClientId } to point the app at a test server; omitted = accounts switched off
 * - the network is cut off except the app itself and the test API, so no test depends on GitHub, Google or fonts
 * - device: a DEVICES key ("iphone", "android", "desktop") for that screen size, touch and user agent
 * - fake(route, url): answers a request the test wants to fake (GitHub, a broken server); returns true if it did
 * - init: a script that runs before the app's own (to fix Math.random)
 * - clock: a Date the page's clock stands still at (timers still run; Taipei time), for screens that show dates
 * - at: an address to open the app at instead of the test server's, such as the live https://zhantai-app.pages.dev/
 *   (its files still come from the test server)
 */
/* page.evaluate has no time limit of its own: a frozen page would hold the test until the machine gives up. This one
   fails the test, by name, after FROZEN ms */
const FROZEN = 240_000;
function watch(page) {
  const evaluate = page.evaluate.bind(page);
  page.evaluate = (...args) => {
    let timer;
    const late = new Promise((_, no) => { timer = setTimeout(() => no(new Error("page frozen: no answer in " + FROZEN / 1000 + " s")), FROZEN); });
    return Promise.race([evaluate(...args), late]).finally(() => clearTimeout(timer));
  };
}

export async function openApp(app, { cloud = { api: "", googleClientId: "" }, colorScheme = "light", viewport = null, device = null, fake = null, init = null, clock = null, reducedMotion = "no-preference", at = null, timezoneId = "Asia/Taipei", tips = false } = {}) {
  const b = await launch();
  const opts = contextOptions(device);
  if (viewport) {
    opts.viewport = viewport;
  }
  const context = await b.newContext({ ...opts, colorScheme, reducedMotion, serviceWorkers: "block", acceptDownloads: true, ...(clock ? { timezoneId, locale: "en-US" } : {}) });
  if (clock) {
    await context.clock.setFixedTime(clock);
  }
  await context.addInitScript(hush);
  /* the beginner tips (spotlights over the screen) stay off unless a test asks for them: they'd cover what it taps */
  if (!tips) {
    await context.addInitScript(() => {
      try {
        // each account on the device has its own (src/core.ts)
        const k = (+localStorage.getItem("acctAt") ? "@" + localStorage.getItem("acctAt") + ":" : "") + "tipx";
        if (localStorage.getItem(k) == null) localStorage.setItem(k, "1");
      } catch (e) {}
    });
  }
  if (init) {
    await context.addInitScript(init);
  }
  const errors = [];
  await context.route("**/*", async (route) => {
    const u = route.request().url();
    if (fake && (await fake(route, u))) {
      return;
    }
    if (u.split("?")[0].endsWith("/js/config.js")) {
      return route.fulfill({ contentType: "text/javascript", body: `const CLOUD=${JSON.stringify(cloud)};` });
    }
    // the test API runs on a random local port: let the page's CSP reach it, like the live API
    if (cloud.api && route.request().resourceType() === "document" && u.startsWith(app.url)) {
      const res = await route.fetch();
      const body = (await res.text()).replace("connect-src 'self'", "connect-src 'self' " + new URL(cloud.api).origin);
      return route.fulfill({ response: res, body });
    }
    if (at && u.startsWith(at)) {
      const res = await route.fetch({ url: app.url + u.slice(at.length) });
      return route.fulfill({ response: res });
    }
    // a picked file's blob: address never leaves the browser, but Playwright's WebKit sends it through this route too
    if (u.startsWith("blob:")) {
      return route.continue();
    }
    if (u.startsWith(app.url) || (cloud.api && u.startsWith(cloud.api))) return route.continue();
    return route.abort();
  });
  const page = await context.newPage();
  watch(page);
  page.on("pageerror", (e) => errors.push(String(e)));
  // anything the Content Security Policy blocks shows as a console error: count it as a failure
  page.on("console", (m) => {
    if (/Content Security Policy/i.test(m.text())) errors.push(m.text());
  });
  await page.goto(at || app.url);
  await page.waitForFunction(() => typeof home === "function");
  /* and the first screen is drawn (Today, or the first run): otherwise it can replace a screen the test opened */
  await page.waitForFunction(() => typeof appReady === "undefined" || appReady);
  return { page, context, errors };
}

/** Puts a deck (and optional progress / settings) into the page's storage, then reloads. The app doesn't pick the questions (ask.ts),
    so a review is asked in one kind on the practice screen, unless local has ask4: "1". */
export async function seed(page, { cards, name = "ACICC_Book1", prog = null, logs = [], local = {} }) {
  await page.evaluate(
    async ([cards, name, prog, logs, local]) => {
      localStorage.clear();
      localStorage.setItem("ask4", "0");
      for (const k in local) localStorage.setItem(k, local[k]);
      await dbPut("decks", { id: "d1", name, cards });
      if (prog) await dbPut("prog", { id: "d1", c: {}, ...prog });
      for (const l of logs) await dbPut("log", l);
    },
    [cards, name, prog, logs, local],
  );
  /* WebKit reports a download cut short by the reload (the list of books) as an error: let it finish first. Not for long:
     on a busy machine it now and then never says that all is done, though it is */
  await page.waitForLoadState("networkidle", { timeout: 8000 }).catch(() => {});
  await page.reload();
  await page.waitForFunction(() => typeof home === "function");
  await page.waitForTimeout(300);
}

/** Trip on a phone with a book: Your lines sits shut in a bar over the map (Trip A). Opens it so a line's row can be
    tapped; does nothing where it's already open (no map yet, or a computer) */
export async function openLines(page) {
  await page.waitForSelector("#decks .deck", { state: "attached" });
  if ((await page.evaluate(() => document.querySelector("#trltg")?.getAttribute("aria-expanded"))) === "false") {
    await page.click("#trltg");
    await page.waitForFunction(() => document.querySelector("#trlb").getBoundingClientRect().height > 40 && !document.querySelector("#trlb").inert);
  }
}

/** From Trip to the first book's line page, as a person goes: its row is the one open (the book you ride), a tap on the
    open row brings its card, and Line page goes there. tap: page.click's or page.tap's name */
export async function openLinePage(page, tap = "click") {
  await openLines(page);
  await page.waitForSelector("#decks .deck.open", { state: "attached" });
  await page[tap]("#decks .deck.open .nm");
  await panelLinePage(page, tap);
}

/** presses Line page in a line's panel: a button of its own, or on a phone in the panel's More menu */
export async function panelLinePage(page, tap = "click") {
  await page.waitForSelector("#tpan:not(.hid) .tp-ln", { state: "attached" });
  // the panel comes in first; a press right then counts as a double click's second
  await page.waitForTimeout(400);
  const own = page.locator("#tpan .tp-ln:visible");
  if (await own.count()) {
    await own.first()[tap]();
    return;
  }
  await page[tap]("#tpan .tps-mo");
  await page[tap]("#tpan .tps-mn .tp-ln");
}

/** the map stands still: it isn't moving by itself (src/map-move.ts) */
export const mapStill = (page) => page.waitForFunction(() => !mvTo);

/** Opens the seeded book and starts a session in the given quiz mode ("h" hanzi, "p" pinyin, "e" English). */
export async function startSession(page, mode = "h") {
  await page.evaluate((m) => localStorage.setItem("mode@d1", m), mode);
  await page.evaluate(() => openDeck("d1"));
  await page.waitForTimeout(250);
  await page.evaluate(() => start());
  await page.waitForTimeout(400);
}

/** waits until what sel holds has finished coming in: its animations are over (endless ones don't count) */
export const still = (page, sel) => page.waitForFunction((sel) => {
  const e = document.querySelector(sel);
  return e.getClientRects().length && !document.getAnimations().some((a) => e.contains(a.effect?.target) && a.playState === "running" && a.effect.getComputedTiming().endTime !== Infinity);
}, sel);

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
