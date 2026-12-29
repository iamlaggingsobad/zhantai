/* LearnTW · Installing the books: the list from decks/index.json on the site, the files from the site (GitHub as a fallback) */

/* ---------- reading decks from the repo (public, no token needed). Progress syncs through your account (cloud.js). ---------- */
const GH = { owner: "iamlaggingsobad", repo: "learntw", branch: "main", decks: "decks" };
let lastFile: File | null = null;

/** a book in decks/index.json: its file name, size in bytes, and how many parts the site has it in (none: one file) */
interface GhFile {
  name: string;
  size: number;
  parts?: number;
}
const ghUrl = (p: string) => "https://api.github.com/repos/" + GH.owner + "/" + GH.repo + "/contents/" + p.split("/").map(encodeURIComponent).join("/");
const ghHdr = (raw: boolean) => ({ Accept: raw ? "application/vnd.github.raw+json" : "application/vnd.github+json" });
const ghErr = (r: Response, what: string) => {
  const e = new Error("GitHub " + what + " failed (" + r.status + (r.status === 403 ? ", rate limit, try again in a while" : r.status === 404 ? ", not found" : "") + ")") as Error & { status?: number };
  e.status = r.status;
  return e;
};

/* decks: list the decks/ folder, load one into the normal import screen, or upload the file you just chose */

/* The list of books comes from decks/index.json on the site (made by `npm run deck-index`), never from GitHub's
   API: that allows only 60 requests an hour for each network address, and a phone network or a campus shares one
   address among many people, so it often answered 403 and the books vanished from the app (v1.7.1). The last list
   that loaded is kept for when the site can't be reached. */
const DECK_FILE = /\.(apkg|colpkg|txt|csv|tsv)$/i;
const deckFiles = (l: unknown): GhFile[] => (Array.isArray(l) ? l : []).filter((x: any) => x && typeof x.name === "string" && DECK_FILE.test(x.name)).map(x => ({ name: x.name, size: +x.size || 0, parts: Math.min(99, Math.floor(+x.parts || 0)) || undefined }));

async function ghDeckFiles() {
  try {
    const r = await fetch("decks/index.json", { cache: "no-store" });
    if (!r.ok) {
      throw new Error("The list of books couldn’t be loaded (" + r.status + ")");
    }
    const fs = deckFiles(await r.json());
    LS.set("ghDecks", JSON.stringify(fs));
    return fs;
  }
  catch (e) {
    const saved = LS.get("ghDecks", "");
    if (!saved) {
      throw e;
    }
    return deckFiles(JSON.parse(saved));
  }
}

async function ghListDecks() {
  const sel = $("ghd");
  sel.innerHTML = "";
  try {
    const fs = await ghDeckFiles();
    fs.forEach(x => sel.add(new Option(x.name + " (" + Math.max(1, Math.round(x.size / 1024)) + " KB)", x.name)));
    $("ghbox").classList.toggle("hid", !fs.length);
  }
  catch (e) {
    $("ghbox").classList.add("hid");
  }
}
$("ghl").onclick = async () => {
  const n = $("ghd").value;
  if (!n) {
    return;
  }
  $("msg").textContent = "Downloading from GitHub…";
  $("map").classList.add("hid");
  try {
    /* from the site first, like Install: GitHub's API downloads count against the same 60 an hour */
    const buf = await fetchDeck(n);
    await ($("file").onchange as unknown as FilePick)({ target: { files: [new File([buf], n)] } });
  }
  catch (e: any) {
    $("msg").textContent = "Couldn’t load from GitHub: " + e.message;
  }
};

/* on: progress, bytes so far and in all (0 when the server doesn't say) */
async function readStream(r: Response, on?: (n: number, tot: number) => void): Promise<ArrayBuffer> {
  const tot = +r.headers.get("content-length")! || 0;
  if (!r.body || !r.body.getReader || !on) {
    return r.arrayBuffer();
  }
  const rd = r.body.getReader();
  const ch: Uint8Array[] = [];
  let n = 0;
  for (;;) {
    const { done, value } = await rd.read();
    if (done) {
      break;
    }
    ch.push(value);
    n += value.length;
    on(n, tot);
  }
  const out = new Uint8Array(n);
  let o = 0;
  for (const c of ch) {
    out.set(c, o);
    o += c.length;
  }
  return out.buffer as ArrayBuffer;
}

/* Downloads that survive switching away from the app. Each file of a book (the whole book, or each 25 MiB part) is
   kept in the DL cache as soon as it's in, so a download cut off when the phone puts the app aside carries on from the
   last finished file, not from nothing; a dropped connection is tried again once the app is back on screen and online.
   Where the browser has Background Fetch (Chrome on Android), the browser itself downloads the files, with the app in
   the background or closed, under its own progress notification; sw.ts files them in DL when they're in. */
const DL = "learntw-dl-1";
interface BgFetchReg extends EventTarget {
  readonly downloaded: number;
  readonly result: "" | "success" | "failure";
  abort(): Promise<boolean>;
}
interface BgFetchMgr {
  fetch(id: string, urls: string[], opt: { title: string }): Promise<BgFetchReg>;
  get(id: string): Promise<BgFetchReg | undefined>;
  getIds(): Promise<string[]>;
}
const abs = (u: string) => new URL(u, location.href).href;
const onSite = () => /^https?:/.test(location.protocol) && !/^(localhost|127\.)/.test(location.hostname);
/* the site's files for a book: the book, or its parts */
const deckUrls = (f: GhFile) => (f.parts ? [...Array(f.parts)].map((_, i) => "decks/" + encodeURIComponent(f.name) + "." + (i + 1)) : ["decks/" + encodeURIComponent(f.name)]).map(abs);
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

async function bgFetchMgr(): Promise<BgFetchMgr | null> {
  if (!("serviceWorker" in navigator) || !navigator.serviceWorker.controller) {
    return null;
  }
  const r = await navigator.serviceWorker.ready;
  return (r as unknown as { backgroundFetch?: BgFetchMgr }).backgroundFetch || null;
}

/* hands a book's missing files to the browser to download; null where it can't (no Background Fetch, nothing
   missing, or it refused) */
async function bgStart(f: GhFile): Promise<BgFetchReg | null> {
  try {
    const m = await bgFetchMgr();
    if (!m) {
      return null;
    }
    const id = "deck:" + f.name;
    const had = await m.get(id);
    if (had) {
      return had;
    }
    const c = await caches.open(DL);
    const need: string[] = [];
    for (const u of deckUrls(f)) {
      if (!(await c.match(u))) {
        need.push(u);
      }
    }
    if (!need.length) {
      return null;
    }
    return await m.fetch(id, need, { title: prettyDeck(f.name) + " · Zhàntái" });
  }
  catch (e) {
    return null;
  }
}

/* true once the browser has all of them; on: bytes so far. A browser can sit on a Background Fetch without starting it
   (headless Chrome, Data Saver, a phone waiting for Wi-Fi): with the app on screen and nothing coming in for STALL ms,
   it's dropped and the page downloads the book itself (false) */
const STALL = 10_000;
function bgWait(reg: BgFetchReg, on?: (n: number) => void): Promise<boolean> {
  return new Promise(res => {
    let last = -1;
    let at = Date.now();
    let dog = 0;
    const end = (ok: boolean) => {
      reg.removeEventListener("progress", tick);
      document.removeEventListener("visibilitychange", seen);
      clearInterval(dog);
      res(ok);
    };
    const tick = () => {
      if (on) {
        on(reg.downloaded);
      }
      if (reg.downloaded !== last) {
        last = reg.downloaded;
        at = Date.now();
      }
      if (reg.result) {
        end(reg.result === "success");
      }
    };
    /* time in the background doesn't count: that's when the browser is meant to be doing it */
    const seen = () => {
      at = Date.now();
    };
    reg.addEventListener("progress", tick);
    document.addEventListener("visibilitychange", seen);
    dog = setInterval(() => {
      if (document.visibilityState === "visible" && Date.now() - at > STALL) {
        reg.abort().catch(() => false);
        end(false);
      }
    }, 1000);
    tick();
  });
}

/* waits until the app is on screen and online again (a download is cut off when the phone puts the app aside) */
function backOn(): Promise<void> {
  return new Promise(res => {
    const go = () => {
      if (document.visibilityState === "visible" && navigator.onLine) {
        document.removeEventListener("visibilitychange", go);
        removeEventListener("online", go);
        setTimeout(res, 800);
      }
    };
    document.addEventListener("visibilitychange", go);
    addEventListener("online", go);
    go();
  });
}

/* one file from the site, kept in DL; a dropped connection is tried again (5 tries), an error from the site isn't */
async function fetchKeep(c: Cache, u: string, on?: (n: number) => void): Promise<ArrayBuffer> {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(u, { cache: "no-store" });
      if (!r.ok) {
        throw Object.assign(new Error(decodeURIComponent(u.split("/").pop()!) + " couldn’t be downloaded (" + r.status + ")"), { site: true });
      }
      const b = await readStream(r, on && ((a: number) => on(a)));
      /* a full disk only loses the head start, not the download */
      await c.put(u, new Response(b)).catch(() => {});
      return b;
    }
    catch (e: any) {
      if (e.site || i >= 5) {
        throw e;
      }
      await backOn();
    }
  }
}

/* a book from the site: whatever the browser already downloaded in the background, the rest here, file by file */
async function siteFetch(f: GhFile, onAny?: (n: number, tot: number) => void): Promise<ArrayBuffer> {
  /* the bar only moves forward: reading back the parts the browser already downloaded counts up again from 0, which
     showed as a full bar starting over (2026-12-15) */
  let hi = 0;
  const on = onAny && ((n: number, tot: number) => {
    if (n >= hi) {
      hi = n;
      onAny(n, tot);
    }
  });
  const urls = deckUrls(f);
  const c = await caches.open(DL);
  const reg = await bgStart(f);
  if (reg && await bgWait(reg, on && ((a: number) => on(a, f.size)))) {
    /* sw.ts files them in DL as the browser hands them over */
    for (let t = 0; t < 100; t++) {
      if ((await Promise.all(urls.map(u => c.match(u)))).every(Boolean)) {
        break;
      }
      await sleep(300);
    }
  }
  const bufs: ArrayBuffer[] = [];
  let done = 0;
  for (const u of urls) {
    const kept = await c.match(u);
    const b = kept ? await kept.arrayBuffer() : await fetchKeep(c, u, on && ((a: number) => on(done + a, f.size)));
    done += b.byteLength;
    bufs.push(b);
    if (on) {
      on(done, f.size);
    }
  }
  if (f.size && done !== f.size) {
    /* an old copy (the book changed since): start it over */
    await dlForget(f);
    throw new Error(f.name + " came to " + done + " bytes instead of " + f.size + ", try again");
  }
  if (bufs.length === 1) {
    return bufs[0];
  }
  const out = new Uint8Array(done);
  let o = 0;
  for (const b of bufs) {
    out.set(new Uint8Array(b), o);
    o += b.byteLength;
  }
  return out.buffer as ArrayBuffer;
}

/* the kept files of a book, once it's installed */
async function dlForget(f: GhFile) {
  try {
    const c = await caches.open(DL);
    await Promise.all(deckUrls(f).map(u => c.delete(u)));
  }
  catch (e) {
  }
}

async function fetchDeck(n: string, on?: (n: number, tot: number) => void) {
  if (onSite()) {
    try {
      const f = (await ghMissing().catch(() => [] as GhFile[])).find(x => x.name === n);
      if (f) {
        return await siteFetch(f, on);
      }
      const r = await fetch("decks/" + encodeURIComponent(n), { cache: "no-store" });
      if (r.ok) {
        return await readStream(r, on);
      }
    }
    catch (e) {
      /* a connection that kept dropping: GitHub won't do better, and its message would hide this one. Anything else
         (the site answered with an error): GitHub may still have the book */
      if (e instanceof TypeError) {
        throw e;
      }
    }
  }
  const r = await fetch(ghUrl(GH.decks + "/" + n) + "?ref=" + GH.branch, { headers: ghHdr(true), cache: "no-store" });
  if (!r.ok) {
    throw ghErr(r, "download");
  }
  return readStream(r, on);
}
let ghList: GhFile[] | null = null;
let ghListT = 0;
let ghInst = false;

async function ghMissing(force?: boolean) {
  if (!force && ghList && Date.now() - ghListT < 3e5) {
    return ghList;
  }
  const fs = await ghDeckFiles();
  ghList = fs;
  ghListT = Date.now();
  return fs;
}

function prettyDeck(n: string | undefined) {
  return String(n || "").replace(/\.(apkg|colpkg|txt|csv|tsv)$/i, "").replace(/_+/g, " ").replace(/([a-z])(\d)/gi, "$1 $2").replace(/\s+/g, " ").trim();
}

async function ghNewDecks() {
  const box = $("ghnew");
  if (!box || ghInst) {
    return;
  }
  try {
    const fs = await ghMissing();
    const ds = await dbAll("decks");
    const need: { f: GhFile; why: string }[] = [];
    const here = await acBooksHere();
    for (const f of fs) {
      const base = f.name.replace(/\.[^.]+$/, "");
      const d = ds.find(x => nk(x.name) === nk(base) || nk(x.src || "") === nk(base)); /* also a book renamed since */
      const pk = /\.(apkg|colpkg)$/i.test(f.name);
      if (!d) {
        const had = here.some(x => nk(x.src || x.name) === nk(base) && x.cards.some(c => c.a));
        need.push({ f: had ? { ...f, size: 0 } : f, why: "new" });
      } else if (pk && !d.cards.some(c => c.a)) {
        need.push({ f, why: "audio" });
      } else if (pk && d.cards.some(c => c.x) && !d.cards.some(c => c.xp || c.xe)) {
        /* installed before the app kept the example's pinyin and English: updating the book adds them */
        need.push({ f, why: "ex" });
      }
    }
    box.classList.toggle("hid", !need.length);
    if (!need.length) {
      box.innerHTML = "";
      return;
    }
    /* size 0: another account on this device downloaded it (accounts.ts) */
    const mb = (f: GhFile) => !f.size ? "already on this device" : Math.max(1, Math.round(f.size / 1048576)) + " MB";
    /* the board goes on with the books not here yet (C, 2026-12-28): the line each one opens (即將通車, coming soon), its
       square a dashed outline in the line's colour, the stop it starts at and its size. A dotted track shows while it downloads,
       and the square fills in when it's in. An update for a book you have is its line as it is */
    const fresh = need.every(x => x.why === "new");
    box.innerHTML = `<div class="gh-h"><h3>More books${fresh ? ' <span lang="zh-TW">即將通車</span>' : ""}</h3>`
      + `${need.length > 1 ? `<button class="lnk" id="ghall" type="button">Install all (${need.length})</button>` : ""}</div><div class="gh-ls"></div>`;
    const ls = box.querySelector(".gh-ls")!;
    need.forEach((x, i) => {
      const r = document.createElement("div");
      const base = prettyDeck(x.f.name);
      const li = acicc({ name: base, pre: true } as Deck);
      r.className = "gh-row stg" + (x.why === "new" ? "" : " upd");
      r.style.setProperty("--i", i);
      r.dataset.n = x.f.name;
      const l = li >= 0 ? OB_LINES[li] : null;
      if (l) {
        r.dataset.li = String(li);
        setLine(r, li);
      }
      const act = x.why === "audio" ? "Add audio" : x.why === "ex" ? "Update" : "Install";
      // a line not here yet opens in place too, as your own do; an update's row has nothing more to show
      const tag = l && x.why === "new" ? "button" : "span";
      r.innerHTML = `<${tag} class="lb-r"${tag === "button" ? ' type="button"' : ""}><span class="lb-sq" aria-hidden="true"><b></b>${l ? `<i>${li + 1}</i>` : ""}</span><span class="nm"><b lang="zh-TW"></b><small></small></span>`
        + `<span class="lb-nx"><b lang="zh-TW"></b><span class="due"></span><span class="gh-bar"><i></i></span></span></${tag}>`
        + `<button class="gh-in" type="button" data-k="${i}">${ic(x.why === "audio" ? "volume" : "download")}<span>${act}</span></button>`;
      const sq = r.querySelector<HTMLElement>(".lb-sq b")!;
      const nx = r.querySelector<HTMLElement>(".lb-nx b")!;
      // where it will start: its first lesson, as the row says once it is in
      const a = l && x.why === "new" ? lineStops(li).find(y => y.lesson) : undefined;
      if (l) {
        ziSet(sq, li);
        r.querySelector(".nm b")!.textContent = l.zh;
        r.querySelector(".nm small")!.textContent = /^ACICC Book \d/i.test(base) ? base.replace(/^ACICC /i, "") : base;
      } else {
        sq.textContent = "冊";
        r.querySelector(".nm b")!.remove();
        r.querySelector(".nm small")!.textContent = base;
      }
      if (a) {
        nx.textContent = METRO_STATIONS[a.st].zh;
        nx.style.setProperty("--sz", stopSize(nx.textContent));
      } else {
        nx.remove();
      }
      r.querySelector(".gh-in")!.setAttribute("aria-label", act + " " + base);
      r.querySelector(".due")!.textContent = (a ? a.code + " · " : "") + mb(x.f) + (x.why === "audio" ? " · audio and strokes missing" : x.why === "ex" ? " · adds pinyin and English to example sentences" : "");
      r.querySelector<HTMLElement>(".gh-in")!.onclick = () => ghInstall([x.f.name]);
      if (l && x.why === "new") {
        const n = lineStops(li).length;
        r.querySelector(".lb-r")!.setAttribute("aria-label", l.en + ", " + base + ", not installed: " + n + " stations");
        // no page to go to before it is here: only what it would start with
        rowOpens(r, li, () => {
          const more = document.createElement("div");
          more.className = "lb-x";
          more.innerHTML = rowLesson(METRO_BOOKS[li].titles[0] || "", "Lesson 1");
          more.querySelector("small")!.textContent = n + " stations. Install it to ride";
          return more;
        });
      }
      ls.appendChild(r);
    });
    keepRow(true);
    const al = $("ghall");
    if (al) {
      al.onclick = () => ghInstall(need.map(x => x.f.name));
    }
  }
  catch (e) {
    box.classList.add("hid");
  }
}

/* an installed row: a tick in place of its button for about a second, then it leaves the list */
function ghDrop(r: HTMLElement | undefined) {
  if (!r) {
    return;
  }
  const b = r.querySelector<HTMLButtonElement>(".gh-in");
  if (b) {
    b.innerHTML = ic("check");
  }
  setTimeout(() => {
    if (!r.isConnected) {
      return;
    }
    if (lessMotion()) {
      r.remove();
      return;
    }
    /* a hidden row runs no animation, so a timer removes it too */
    r.addEventListener("animationend", () => r.remove(), { once: true });
    setTimeout(() => r.remove(), 400);
    r.classList.add("gone");
  }, 1000);
}

/* opt.on: progress for a screen other than the list (the first run); opt.stay: no redraw afterwards, and a failure
   is thrown to the caller instead of shown under Trip */
async function ghInstall(names: string[], opt: { on?: (t: string, f: number | null) => void; stay?: boolean } = {}) {
  if (ghInst) {
    return;
  }
  ghInst = true;
  const row = (n: string) => [...document.querySelectorAll<HTMLElement>("#ghnew .gh-row")].find(r => r.dataset.n === n);
  /* f: how far along, 0 to 1 (null: leave the bar as it is) */
  const say = (n: string, t: string, f?: number | null, cls?: string) => {
    if (opt.on) {
      opt.on(t, f == null ? null : f);
    }
    const r = row(n);
    if (!r) {
      return;
    }
    r.querySelector(".due")!.textContent = t;
    r.className = "gh-row " + (cls || "busy") + (r.classList.contains("open") ? " open" : "");
    if (f != null) {
      r.querySelector<HTMLElement>(".gh-bar i")!.style.width = Math.round(f * 100) + "%";
    }
  };
  document.querySelectorAll<HTMLButtonElement>("#ghnew :is(.gh-in,#ghall)").forEach(b => b.disabled = true);
  names.forEach(n => say(n, "Waiting…", 0, "wait"));
  autoYes = true;
  /* every book's download starts now, so they all carry on with the app in the background (Background Fetch) */
  const fs = onSite() ? await ghMissing().catch(() => [] as GhFile[]) : [];
  /* another account on this device has the book: nothing to download (accounts.ts) */
  const here = new Set<string>();
  for (const n of names) {
    if (await acTake(n)) {
      here.add(n);
      continue;
    }
    const f = fs.find(x => x.name === n);
    if (f) {
      await bgStart(f);
    }
  }
  try {
    for (const n of names) {
      if (here.has(n)) {
        say(n, "Installed", 1, "done");
        ghDrop(row(n));
        continue;
      }
      say(n, "Downloading…", 0);
      /* once every byte is in, the parts are read back and put together before unpacking: that pause gets its own words,
         not a full bar still saying Downloading (2026-12-15) */
      const buf = await fetchDeck(n, (a, t) => t && a >= t ? say(n, "Preparing files…", .85)
        : say(n, "Downloading " + Math.round(a / 1048576) + (t ? " / " + Math.round(t / 1048576) : "") + " MB", t ? .85 * a / t : null));
      say(n, "Unpacking audio and strokes…", .88);
      await ($("file").onchange as unknown as FilePick)({ target: { files: [new File([buf], n)] } });
      if ($("map").classList.contains("hid")) {
        throw new Error($("msg").textContent || "couldn’t read " + n);
      }
      await ($("save").onclick as unknown as () => Promise<void>)();
      if (/Couldn’t save/.test($("msg").textContent)) {
        throw new Error($("msg").textContent);
      }
      const f = fs.find(x => x.name === n);
      if (f) {
        await dlForget(f);
      }
      sfx("saved", .27);
      say(n, "Installed", 1, "done");
      // the line opens: its badge fills in and a tick shows for about a second, then the row leaves the list, so Install
      // all shortens the list book by book (2026-12-16, option 1). With reduced motion it just goes
      buzz(16);
      ghDrop(row(n));
    }
    /* a new book may already have progress in your account: the next sync fetches it */
    if (typeof clSignedIn === "function" && clSignedIn()) {
      void cloudSync(true);
    }
    ghInst = false;
    autoYes = false;
    ghList = null;
    if (!opt.stay) {
      setTimeout(() => redraw(), 1400); /* after the last row's tick and drop */
    }
  }
  catch (e: any) {
    ghInst = false;
    autoYes = false;
    if (opt.stay) {
      throw e;
    }
    await redraw();
    const b = $("bm");
    if (b) {
      /* "Failed to fetch": the connection dropped and didn't come back; what's downloaded so far is kept */
      b.textContent = "Couldn’t install: " + (e instanceof TypeError ? "the download was cut off. Tap Install to carry on from where it stopped." : e.message);
    }
  }
}
