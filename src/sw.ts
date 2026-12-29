/* LearnTW service worker: keeps the app working offline.
   VERSION, BUILD, LIBS, CORE and STATIC are filled in by the build (scripts/build.mjs) from what it built: VERSION from
   app-version in index.html, so a new version is a new cache; BUILD, the commit, so every deploy is a new service worker
   that the browser installs and the page offers as an update (before, a deploy between versions left this file the
   same, so the browser kept the old one and only reinstalling the app brought the new files); LIBS from what the
   libraries, icons and sounds hold, so a changed icon is a new cache and the same files are kept across updates; CORE
   and STATIC from the files themselves, so no file is ever missing. Bump FONTS only when fonts/ changes (after `npm
   run fonts`). */
/* TypeScript's lib types `self` as any kind of worker; this file only ever runs as a service worker */
interface WorkerGlobalScope {
  readonly clients: Clients;
  skipWaiting(): Promise<void>;
  addEventListener<K extends keyof ServiceWorkerGlobalScopeEventMap>(type: K, listener: (this: ServiceWorkerGlobalScope, ev: ServiceWorkerGlobalScopeEventMap[K]) => unknown): void;
}
declare const VERSION: string; /* "learntw-v1.2.3" */
declare const BUILD: string; /* "f5f76f0" */
declare const LIBS: string; /* "learntw-libs-" and a hash of vendor/ and icons/ */
/* a book's files while it downloads (deck-install.ts), kept across app updates so a download carries on */
const DL = "learntw-dl-1";
const FONTS = "learntw-fonts-3";
/* the app itself (index.html, its styles and scripts, data/): cached on install */
declare const CORE: string[];
/* icons, the stamp sounds, and the import and stroke-order libraries (so adding a deck works offline): cached on install, kept in LIBS */
declare const STATIC: string[];
/* the fonts (self-hosted in fonts/): the style sheet and the Latin slices are cached on install, kept in FONTS. Hanzi
   slices are cached as they are used: all of them would be several MB, and a phone only needs the ones its decks use. */
const FONT_SET = ["fonts/fonts.css", "fonts/files/source-serif-4-latin.woff2", "fonts/files/source-serif-4-latin-ext.woff2", "fonts/files/source-sans-3-latin.woff2", "fonts/files/source-sans-3-latin-ext.woff2"];
/* how long to wait for the network before using the saved copy (a weak signal shouldn't stall the start) */
const NET_WAIT = 3000;

/* "reload" skips the browser's HTTP cache, which may keep a file for a while (GitHub Pages, the old address, says 10
   minutes): without it a new version could save copies of the old files. */
const fresh = (u: string) => new Request(u, { cache: "reload" });

/* fills a cache that is kept across app updates: files already in it are skipped; a file that fails to download keeps
   the copy an older version saved, if any (offline: importing still works, the fonts still show) */
async function fill(name: string, list: string[]): Promise<void> {
  const c = await caches.open(name);
  await Promise.all(list.map(async u => {
    if (await c.match(u)) {
      return;
    }
    try {
      const x = await fetch(fresh(u));
      if (x.ok) {
        await c.put(u, x);
        return;
      }
    }
    catch (e) {
    }
    const old = await caches.match(u);
    if (old) {
      await c.put(u, old);
    }
  }));
}

/* If the app's own files can't all be downloaded (a weak connection), the install fails and the working version
   stays. Libraries, icons and fonts never fail the install. */
async function install(): Promise<void> {
  const had = await caches.has(VERSION);
  const app = await caches.open(VERSION);
  try {
    await app.addAll(CORE.map(fresh));
  }
  catch (e) {
    /* a half-saved new version would sit in storage until the next update */
    if (!had) {
      await caches.delete(VERSION);
    }
    throw e;
  }
  await fill(LIBS, STATIC);
  await fill(FONTS, FONT_SET);
}
self.addEventListener("install", (e: ExtendableEvent) => {
  e.waitUntil(install().then(() => self.skipWaiting()));
});
/* Settings > Update app > Reload app files: the app's files and libraries again from the site, over the saved copies.
   addAll saves all of them or none, so a dropped connection keeps the working copies; fonts and books stay. */
async function refresh(): Promise<void> {
  await (await caches.open(VERSION)).addAll(CORE.map(fresh));
  const libs = await caches.open(LIBS);
  await Promise.all(STATIC.map(async u => {
    try {
      const x = await fetch(fresh(u));
      if (x.ok) {
        await libs.put(u, x);
      }
    }
    catch (e) {
    }
  }));
}
/* the page asks which build is running, or for its files again (Settings > Update app) */
self.addEventListener("message", (e: ExtendableMessageEvent) => {
  if (e.data === "build" && e.source) {
    e.source.postMessage({ build: BUILD });
  }
  if (e.data === "refresh" && e.ports[0]) {
    const port = e.ports[0];
    e.waitUntil(refresh().then(() => port.postMessage({ refreshed: true }), () => port.postMessage({ refreshed: false })));
  }
});
self.addEventListener("activate", (e: ExtendableEvent) => {
  // zt-art: the real station stamps (stamp-art.ts), zt-books: book pages (book-pages.ts), kept by the page across versions
  const keep = [VERSION, LIBS, FONTS, DL, "zt-art", "zt-books"];
  e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => !keep.includes(x)).map(x => caches.delete(x)))).then(prune));
  self.clients.claim();
});

/* a deploy between releases shares the version's cache: drop the styles and scripts this build no longer asks for */
async function prune(): Promise<void> {
  const c = await caches.open(VERSION);
  const want = new Set(CORE.map(u => new URL(u, location.href).href));
  await Promise.all((await c.keys()).filter(r => new URL(r.url).searchParams.has("h") && !want.has(r.url)).map(r => c.delete(r)));
}

/* a style or script named for what it holds (?h=, scripts/build.mjs): the saved copy is always the right one, and a page
   only ever gets the files it was built with */
async function hashed(r: Request): Promise<Response> {
  const saved = await caches.match(r);
  if (saved) {
    return saved;
  }
  const x = await fetch(r);
  if (x.ok) {
    const y = x.clone();
    void caches.open(VERSION).then(c => c.put(r, y));
  }
  return x;
}

/* The page's own memory cache keeps scripts and styles it has loaded, and uses them again without asking the service
   worker while they are fresh (GitHub Pages said 10 minutes). After an update, a reload could then pair the new page
   with old scripts (v1.6.1: no What's new note). Marked no-cache, they always come back through the service worker. */
function noCache(x: Response): Response {
  if (x.type === "error") {
    return x;
  }
  const h = new Headers(x.headers);
  h.set("Cache-Control", "no-cache");
  return new Response(x.body, { status: x.status, statusText: x.statusText, headers: h });
}

/* the page and data/: from the network so updates show up. If the network hasn't answered within NET_WAIT, the saved
   copy is used and the download still finishes in the background. The saved page is only ever replaced by an install,
   together with its styles and scripts, so it never names files that aren't saved. */
function networkFirst(e: FetchEvent, r: Request): Promise<Response> {
  const key = r.mode === "navigate" ? "index.html" : r;
  const net = fetch(r, { cache: "no-cache" }).then(x => {
    if (x.ok && r.mode !== "navigate") {
      const y = x.clone();
      void caches.open(VERSION).then(c => c.put(key, y));
    }
    return x;
  });
  e.waitUntil(net.catch(() => {
  }));
  return new Promise<Response>(ok => {
    let done = false;
    const finish = (x: Response | undefined) => {
      if (!done && x) {
        done = true;
        clearTimeout(t);
        ok(noCache(x));
      }
    };
    const t = setTimeout(() => caches.match(key).then(finish), NET_WAIT);
    net.then(finish).catch(() => caches.match(key).then(x => finish(x || Response.error())));
  });
}

self.addEventListener("fetch", (e: FetchEvent) => {
  const r = e.request;
  if (r.method !== "GET") {
    return;
  }
  const u = new URL(r.url);
  if (u.origin !== location.origin) {
    return;
  }
  /* a book's files go straight to the network: deck-install.ts keeps them itself while it installs */
  if (/\/decks\//.test(u.pathname) && !/\/index\.json$/.test(u.pathname)) {
    return;
  }
  /* fonts: cache first, kept across app updates; a hanzi slice is kept once it loads */
  if (/\/fonts\//.test(u.pathname)) {
    e.respondWith(caches.open(FONTS).then(c => c.match(r).then(x => x || fetch(r).then(y => {
      if (y.ok) {
        void c.put(r, y.clone());
      }
      return y;
    }))));
    return;
  }
  if (u.searchParams.has("h") && /\.(js|css)$/.test(u.pathname)) {
    e.respondWith(hashed(r));
    return;
  }
  const lib = /\/(vendor|icons|train)\//.test(u.pathname);
  if (r.mode === "navigate" || (/\.(js|css|json)$/.test(u.pathname) && !lib)) {
    e.respondWith(networkFirst(e, r));
    return;
  }
  /* everything else (icons, libraries): cache first; one that wasn't cached yet is kept once it loads */
  e.respondWith(caches.match(r).then(x => x || fetch(r).then(y => {
    if (y.ok && lib) {
      const z = y.clone();
      void caches.open(LIBS).then(c => c.put(r, z));
    }
    return y;
  }, (err: unknown) => {
    /* the train window's art, offline and not seen before: the window does without. Said as an answer, since a failed
       one counts as an error of the page in Safari */
    if (/\/train\//.test(u.pathname)) {
      return new Response(null, { status: 504 });
    }
    throw err;
  })));
});

/* Background Fetch (deck-install.ts): the browser downloaded a book's files, with the app in the background or closed.
   Each file that came in is filed in DL, where the page picks it up, also after a fail (it downloads the rest itself).
   Tapping the browser's notification opens the app, which finishes the install. */
interface BgFetchRecord {
  readonly request: Request;
  readonly responseReady: Promise<Response>;
}
interface BgFetchEvent extends ExtendableEvent {
  readonly registration: { matchAll(): Promise<BgFetchRecord[]> };
  updateUI?(o: { title: string }): Promise<void>;
}
async function bgKeep(e: BgFetchEvent, title: string): Promise<void> {
  const c = await caches.open(DL);
  const rs = await e.registration.matchAll();
  await Promise.all(rs.map(async x => {
    try {
      const y = await x.responseReady;
      if (y.ok) {
        await c.put(x.request.url, y);
      }
    }
    catch (err) {
    }
  }));
  if (e.updateUI) {
    await e.updateUI({ title }).catch(() => {});
  }
}
const bgOn = (type: string, fn: (e: BgFetchEvent) => void) => (self as unknown as EventTarget).addEventListener(type, ev => fn(ev as BgFetchEvent));
bgOn("backgroundfetchsuccess", e => e.waitUntil(bgKeep(e, "Downloaded: open Zhàntái to finish")));
bgOn("backgroundfetchfail", e => e.waitUntil(bgKeep(e, "Download stopped: open Zhàntái to carry on")));
bgOn("backgroundfetchclick", e => e.waitUntil(self.clients.openWindow("./").then(() => {})));
