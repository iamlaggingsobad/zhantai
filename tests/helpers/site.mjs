/* The site as GitHub Pages publishes it, for end-to-end tests of installing, updating and working offline.
   - Only the built site is served (dist/, what CI publishes, plus decks/ that CI adds with --decks): a file the app
     needs but the build leaves out is a 404 here too, as it was live in v1.4.0.
   - Files carry `Cache-Control: max-age=600`, like GitHub Pages, so an update has to get past the browser's cache.
   - release() serves a new version (sw.js, index.html and the What's new list changed), like a push to main.
   - down = true refuses every connection, like a phone with no signal (more certain than the browser's offline
     switch, which a service worker's own downloads don't always respect).
   Unlike openApp() in app.mjs, the service worker runs and nothing is routed: routing would turn off the cache. */
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { join, extname } from "node:path";
import { DIST, launch, contextOptions, siteFile, builtSite, hush } from "./app.mjs";

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".md": "text/markdown" };

/** a list such as CORE from the built sw.js */
export async function swList(name) {
  const sw = await readFile(join(DIST, "sw.js"), "utf8");
  return JSON.parse(new RegExp(`const ${name} = (\\[[^\\]]*\\]);`).exec(sw)[1]);
}
export async function swConst(name) {
  const sw = await readFile(join(DIST, "sw.js"), "utf8");
  return new RegExp(`const ${name} = "([^"]+)";`).exec(sw)[1];
}

/**
 * Serves the published site on a random port.
 * cloud: { api, googleClientId } for js/config.js; omitted = accounts off (nothing leaves the machine)
 */
export async function serveSite({ cloud = { api: "", googleClientId: "" } } = {}) {
  await builtSite();
  const over = new Map();
  const log = [];
  const sockets = new Set();
  const site = {
    url: "",
    /** every request: { path, status } */
    log,
    /** points js/config.js (and the page's CSP) at an account server */
    setCloud: async (c) => {
      over.set("js/config.js", `const CLOUD=${JSON.stringify(c)};`);
      over.delete("index.html");
      if (c.api) {
        // the test API runs on a random local port: let the page's CSP reach it, as it reaches the live API
        const html = await readFile(join(DIST, "index.html"), "utf8");
        over.set("index.html", html.replace("connect-src 'self'", "connect-src 'self' " + new URL(c.api).origin));
      }
    },
    /** serves `text` at `path` instead of the built file */
    set: (path, text) => over.set(path, text),
    /** the current text of a file, as served */
    get: async (path) => over.get(path) ?? (await readFile(siteFile(path), "utf8")),
    close: () => new Promise((ok) => {
      for (const s of sockets) {
        s.destroy();
      }
      server.close(ok);
    }),
  };

  /** publishes version `v` ("v99.0.0"): new VERSION in sw.js, app-version in index.html, and a What's new entry */
  site.release = async (v, line = "A change in " + v + ".") => {
    site.set("sw.js", (await site.get("sw.js")).replace(/const VERSION = "[^"]+";/, `const VERSION = "learntw-${v}";`));
    site.set("index.html", (await site.get("index.html")).replace(/<meta name="app-version" content="[^"]+">/, `<meta name="app-version" content="${v}">`));
    const entry = { v, d: "2099-01-01", s: [["Added", [line]]] };
    site.set("js/changelog.js", (await site.get("js/changelog.js")).replace("const CHANGES = [", "const CHANGES = [" + JSON.stringify(entry) + ","));
    /* a changed file has a new address, as the build's hash gives it */
    for (const f of ["index.html", "sw.js"]) {
      site.set(f, (await site.get(f)).replace(/js\/changelog\.js\?h=\w+/, "js/changelog.js?h=" + v.replace(/\W/g, "")));
    }
  };

  await site.setCloud(cloud);

  const server = createServer(async (req, res) => {
    if (site.down) {
      req.socket.destroy();
      return;
    }
    let path = decodeURIComponent(new URL(req.url, "http://x").pathname).replace(/^\/+/, "");
    if (path === "" || path.endsWith("/")) {
      path += "index.html";
    }
    if (site.lost?.has(path)) {
      req.socket.destroy();
      return;
    }
    const ok = !path.includes("..");
    let body = null;
    if (ok && over.has(path)) {
      body = over.get(path);
    } else if (ok) {
      try {
        const file = siteFile(path);
        if ((await stat(file)).isFile()) {
          body = await readFile(file);
        }
      } catch {
        body = null;
      }
    }
    log.push({ path, status: body === null ? 404 : 200 });
    if (body === null) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { "Content-Type": TYPES[extname(path)] ?? "application/octet-stream", "Cache-Control": "max-age=600" });
    res.end(body);
  });
  server.on("connection", (s) => {
    sockets.add(s);
    s.on("close", () => sockets.delete(s));
  });
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  site.url = `http://127.0.0.1:${server.address().port}/`;
  // like a phone losing its signal: open connections drop too
  const goDown = () => {
    for (const s of sockets) {
      s.destroy();
    }
  };
  let down = false;
  Object.defineProperty(site, "down", {
    get: () => down,
    set: (v) => {
      down = v;
      if (v) {
        goDown();
      }
    },
  });
  return site;
}

/** Opens the site in a new browser context with the service worker on, and waits until it controls the page.
    onlyFrom: other addresses the page may reach (the test API); with it, everything else (Google's sign-in script) is
    cut off, so no test depends on the internet. That needs routing, which turns off the browser's cache.
    init: a script that runs before the app's own (the preview smoke test uses it to skip first-run notes). */
export async function openSite(site, { device = null, onlyFrom = null, init = null } = {}) {
  const b = await launch();
  const context = await b.newContext({ ...contextOptions(device), serviceWorkers: "allow" });
  await context.addInitScript(hush);
  /* beginner tips off, as in openApp */
  await context.addInitScript(() => {
    try {
      if (localStorage.getItem("tipx") == null) localStorage.setItem("tipx", "1");
    } catch (e) {}
  });
  if (init) {
    await context.addInitScript(init);
  }
  if (onlyFrom) {
    await context.route("**/*", (route) => {
      const u = route.request().url();
      return [site.url, ...onlyFrom].some((x) => u.startsWith(x)) ? route.continue() : route.abort();
    });
  }
  const page = await context.newPage();
  const errors = [];
  /* WebKit also reports, as page errors, a font the service worker couldn't fetch offline (only the common hanzi
     subsets are cached; the rest fall back to a system font, as in Chromium, which doesn't report it) */
  /* and, when a reload starts while the fonts' style sheet is still loading (Reload app files), that style sheet; the
     test then checks the fonts are still saved */
  /* It also reports a download that a reload cut short (the list of books, while an update reloads the page) as
     "cannot load … due to access control checks": the app catches it, nothing is wrong */
  /* And "Service Worker context closed", when the old worker is stopped as the new one takes over after an update */
  page.on("pageerror", (e) => {
    if (!/FetchEvent\.respondWith received an error: TypeError: Load failed|^(Error: )?Cannot load .*(\.woff2|fonts\.css)|Response served by service worker is an error|cannot load .* due to access control checks|Service Worker context closed/.test(String(e))) {
      errors.push(String(e));
    }
  });
  page.on("console", (m) => {
    /* a file that can't be fetched while offline is expected; WebKit words it "Load failed" / "Cannot load" /
       "Response served by service worker is an error", and it
       warns about a viewport setting it doesn't know (interactive-widget, for Android's keyboard) */
    if (m.type() === "error" && !/Failed to load resource|ERR_CONNECTION|ERR_INTERNET_DISCONNECTED|ERR_EMPTY_RESPONSE|Load failed|Cannot load |Response served by service worker is an error|due to access control checks|interactive-widget/.test(m.text())) {
      errors.push(m.text());
    }
  });
  await page.goto(site.url);
  await page.waitForFunction(() => typeof home === "function");
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 20000 });
  return { page, context, errors };
}

/** the names of the page's caches, sorted */
/* the page's own stamp cache (zt-art, stamp-art.ts) is left out: it is no version's and the service worker keeps it */
export const cacheNames = (page) => page.evaluate(async () => (await caches.keys()).filter((k) => k !== "zt-art").sort());

/** waits until `names` are exactly the page's caches (removing old ones finishes a little after the new version takes over) */
export async function waitForCaches(page, names, ms = 10000) {
  const want = JSON.stringify([...names].sort());
  const end = Date.now() + ms;
  let got = "";
  while (Date.now() < end) {
    got = JSON.stringify(await cacheNames(page));
    if (got === want) {
      return;
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`caches are ${got}, expected ${want}`);
}
