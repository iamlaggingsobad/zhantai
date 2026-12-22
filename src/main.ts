/* LearnTW · Start-up */

/* version stamp on the home header; turns into "Update ready" when a newer version has been downloaded */
const APPV = (document.querySelector<HTMLMetaElement>('meta[name="app-version"]') || {} as { content?: string }).content || "";
let swReg: ServiceWorkerRegistration | null = null;
let swHad = false;
$("ver").textContent = APP_LABEL;
if ("serviceWorker" in navigator && /^https?:/.test(location.protocol)) {
  swHad = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register("sw.js").then(r => {
    swReg = r;
    r.update().catch(() => {
    });
  }).catch(() => {
  });
  /* a phone app often stays open for days and a phone browser checks for a new version less often than a computer's,
     so the app asks itself: on coming back to it, on focus, back online, on opening Settings, and every 15 minutes
     while on screen */
  document.addEventListener("visibilitychange", () => swCheck());
  addEventListener("focus", () => swCheck());
  addEventListener("pageshow", () => swCheck());
  addEventListener("online", () => swCheck());
  setInterval(() => swCheck(), 15 * 60e3);
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!swHad) {
      swHad = true;
      return;
    }
    const v = $("ver");
    v.textContent = "Update ready";
    v.classList.add("upd");
    v.title = "Tap to load the new version";
    /* the card under the sidebar's name (a computer), and on a phone a dot on Settings and the card at its top;
       nothing in the header */
    $("updc").classList.remove("hid");
    $("updr").classList.remove("hid");
    $("tbset").classList.add("dot");
  });
}
/* asks the server for a newer sw.js, at most once a minute; a new one installs in the background, then controllerchange
   shows Update ready */
let swLast = 0;
function swCheck() {
  if (!swReg || document.visibilityState !== "visible" || Date.now() - swLast < 60e3) {
    return;
  }
  swLast = Date.now();
  swReg.update().catch(() => {
  });
}
$("updc").onclick = $("updr").onclick = () => location.reload();
$("ver").onclick = async () => {
  const v = $("ver");
  if (v.classList.contains("upd")) {
    location.reload();
    return;
  }
  v.classList.add("chk");
  try {
    if (swReg) {
      await swReg.update();
    }
  }
  catch (e) {
  }
  setTimeout(() => {
    v.classList.remove("chk");
    if (!v.classList.contains("upd")) {
      toast("Zhàntái " + APPV + (swReg ? " · up to date" : ""));
    }
  }, 700);
};

/* Settings > Update app: the newest copy of the app, without reinstalling it. A new deploy is normally found by
   itself (the service worker changes with every build, and the browser looks when the app comes back to the
   screen): then it's "Update ready" and this reloads. Otherwise it asks the site which build is newest; when it's
   newer, or when you ask for it anyway, it removes the saved copy of the app's files and the service worker and
   reloads, which saves them again from the site. Books, progress and settings live in the browser's database and
   localStorage, which this doesn't touch; the fonts are kept too. */
async function updateApp() {
  const b = $("setupd");
  const label = b.lastChild!;
  if (b.classList.contains("busy")) {
    return;
  }
  if ($("ver").classList.contains("upd")) {
    location.reload();
    return;
  }
  if (!navigator.onLine) {
    toast("You’re offline. Connect to the internet to update.", 2600);
    return;
  }
  b.classList.add("busy");
  label.textContent = "Checking…";
  const done = () => {
    b.classList.remove("busy");
    label.textContent = "Update app";
  };
  let live = "";
  try {
    /* the browser's own check first: a new service worker installs, then "Update ready" */
    if (swReg) {
      await swReg.update().catch(() => {});
      if ($("ver").classList.contains("upd")) {
        location.reload();
        return;
      }
      if (swReg.installing || swReg.waiting) {
        label.textContent = "Updating…";
        await new Promise(ok => {
          navigator.serviceWorker.addEventListener("controllerchange", ok, { once: true });
          setTimeout(ok, 15000);
        });
        location.reload();
        return;
      }
    }
    const r = await fetch("index.html?u=" + Date.now(), { cache: "no-store" });
    live = r.ok ? await r.text() : "";
  }
  catch (e) {
  }
  if (!live) {
    done();
    toast("Couldn’t reach the site. Try again in a moment.", 2600);
    return;
  }
  const meta = (n: string) => (new RegExp('<meta name="' + n + '" content="([^"]*)"').exec(live) || [])[1] || "";
  const newer = meta("app-version") !== APPV || meta("app-build") !== APP_BUILD;
  if (!newer) {
    done();
    const go = await uiDialog({ title: "Zhàntái is up to date", body: "You have " + APP_LABEL + " (" + APP_BUILD + "). If something still looks old or broken, reload the app’s files from the site. Your books, progress and settings stay.", ok: "Reload app files", cancel: "Close", zi: "新" });
    if (!go) {
      return;
    }
    b.classList.add("busy");
  }
  /* a book still downloading would lose its download with the service worker */
  const bg = await bgFetchMgr().then(m => (m ? m.getIds() : [])).catch(() => [] as string[]);
  if (ghInst || bg.length) {
    done();
    toast("A book is still installing. Update once it’s in.", 2600);
    return;
  }
  label.textContent = "Updating…";
  /* up to date: the running service worker saves the app's files again from the site, over the old copies, and keeps
     the fonts and books (unregistering instead made Safari drop the saved fonts) */
  const sw = navigator.serviceWorker && navigator.serviceWorker.controller;
  if (!newer && sw) {
    const ok = await new Promise<boolean>(res => {
      const ch = new MessageChannel();
      ch.port1.onmessage = (e: MessageEvent) => res(!!(e.data && e.data.refreshed));
      sw.postMessage("refresh", [ch.port2]);
      setTimeout(() => res(false), 60000);
    });
    if (!ok) {
      done();
      toast("Couldn’t reload every file. Try again in a moment.", 2600);
      return;
    }
    location.reload();
    return;
  }
  try {
    const ks = await caches.keys();
    await Promise.all(ks.filter(k => /^learntw-(v|libs-)/.test(k)).map(k => caches.delete(k)));
    const rs = await navigator.serviceWorker.getRegistrations();
    await Promise.all(rs.map(x => x.unregister()));
  }
  catch (e) {
  }
  location.reload();
}

void boot();
/* the What's new note, once after an update; then, on an iPhone's browser, the Home Screen tip (once) */
whatsNew(APPV, swHad).catch(() => {
}).then(() => iosTip()).catch(() => {
});
/* word types and people's names for books installed before v1.4.0 */
deckMetaAll().catch(() => {
});
void (async () => {
  try {
    await dbPut("prog", { id: "_selftest", c: {}, m: {} });
    await dbDel("prog", "_selftest");
  }
  catch (e: any) {
    warn("This browser isn’t letting the app save data (" + ((e && e.message) || e) + "), so progress won’t be kept. Try Chrome, Edge or Firefox, or leave private browsing.");
  }
  try {
    const s = await navigator.storage.estimate();
    if (s && s.quota && s.quota - s.usage! < 20e6) {
      banner("store", "warn", "Storage almost full", "Progress may fail to save. Free some space, or delete a book you don’t use.", { label: "Settings", fn: () => openSettings() });
    }
  }
  catch (e) {
  }
})();

/* GitHub progress sync was replaced by accounts: forget its token and settings on this device */
["ghToken", "ghAuto", "ghLast"].forEach(k => {
  try {
    localStorage.removeItem(k);
  }
  catch (e) {
  }
});

/* a sync code link (#code=…) */
void clFromLink();
/* a friend's invite to the book pages (#books=…) */
void bpFromLink();

/* account sync: on start, when coming back to the app (at most once a minute), when leaving it with changes, when back online */
if (clSignedIn()) {
  void cloudSync(true);
}
document.addEventListener("visibilitychange", () => {
  if (!clSignedIn()) {
    return;
  }
  if (document.visibilityState === "hidden") {
    if (clDirty()) {
      void cloudSync(true);
    }
  } else if (Date.now() - (+LS.get("clLast", "0")) > 6e4) {
    void cloudSync(true);
  }
});
addEventListener("online", () => {
  if (clSignedIn()) {
    void cloudSync(true);
  }
});
