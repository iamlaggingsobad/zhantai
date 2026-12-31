/* ---------- Book pages: the scanned textbooks and workbooks (plan/BOOKS.md, step 0) ----------
   Only for accounts the admin allowed or invited (server/src/books.ts), and the owner's sandbox; everyone else never sees a button. A volume
   is read from cover to cover; the list on top jumps to a lesson and follows along. A lesson's pages are downloaded when
   it is first reached and kept in the Cache Storage "zt-books", so it opens offline after that. */
const BP_CACHE = "zt-books";
/* pages per request, as the server allows (PAGE_BATCH) */
const BP_BATCH = 6;
const BP_ZOOM = [1, 1.5, 2, 3];
/** so many pages before and after the one in view are held ready, so the next lesson's first page is there in time */
const BP_NEAR = 8;

const bp = {
  /** the screen it was opened from */
  from: "dk",
  book: 1,
  /** textbook or workbook */
  kind: "t" as "t" | "w",
  /** the section in view; -1: the pages before the first one (cover, foreword) */
  sec: 0,
  /** the page in view, counted from 1 in the volume */
  at: 1,
  zoom: 1,
  /** fit width is on: kept while pages turn and the window changes size */
  fit: false,
  /** two pages side by side; slides: the pages of each view, -1 where the spread has none */
  two: false,
  slides: [] as number[][],
  /** what the pointer does on a page */
  tool: "" as "" | "lens",
  /** why the pages still missing can't be shown */
  why: "",
  /** the lesson last read, to keep it when switching between textbook and workbook */
  n: 1,
  /** raised with each jump, another volume, and on closing: a slower download from before then stops */
  run: 0,
  /** the run that is loading now, 0: none */
  busy: 0,
  /** the scans held ready, by page */
  urls: new Map<number, string>(),
  /** pages known to be on this device, and known not to be */
  got: new Set<number>(),
  miss: new Set<number>(),
};
/** whose list was fetched since the start: the account (or sandbox) it was for */
let bpTried = "";
/** when that was */
let bpAt = 0;

/* the owner's sandbox reads them without an account: on Next with this device's unlock token, on this PC (npm run
   serve) straight from plan/books. An account that is signed in outside the sandbox is used as anywhere. */
const bpLocal = () => SBX && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
const bpSbx = () => SBX && (sbxOn() || !clSignedIn()) ? bpLocal() ? "local" : SBX_NEXT ? sbxLs("sbxKey") || "" : "" : "";
const bpWho = () => bpSbx() || clTok();

async function bpApi<T>(path: string): Promise<T> {
  const t = bpSbx();
  if (!t) {
    return api<T>("GET", path);
  }
  const r = await fetch((t === "local" ? "" : CL.api) + path, { headers: t === "local" ? {} : { Authorization: "Sandbox " + t }, signal: AbortSignal.timeout(CL.ms) });
  const j = await r.json() as T & { error?: string };
  if (!r.ok) {
    throw Object.assign(new Error(j.error || "HTTP " + r.status), { status: r.status });
  }
  return j;
}

/** a friend's invite link (#books=…): kept until this device is signed in, then used by bpSync */
async function bpFromLink() {
  const m = /[#&]books=([\w-]{10,60})/.exec(location.hash);
  if (!m) {
    return;
  }
  history.replaceState(history.state, "", location.pathname + location.search);
  LS.set("bpInv", m[1]);
  if (!clSignedIn() && clOn() && await uiConfirm("You’re invited to the books", "Sign in, and the textbook and workbook pages appear on each lesson.", { ok: "Sign in", zi: "書" })) {
    openSettings("sync");
  }
}

async function bpJoin() {
  const code = LS.get("bpInv", "");
  // never on the sandbox's test account: it would use the link up
  if (!code || !clSignedIn() || sbxOn()) {
    return;
  }
  try {
    await api<OkResult>("POST", "/books/join", { code } satisfies BookJoinBody);
    /* the server closed any open request too */
    LS.set("reqSt", "approved");
    toast("The books are open: look for Book pages on a lesson", 4000);
  }
  catch (e) {
    const { status, message } = e as Error & { status?: number };
    // a refused link is done; anything else (offline, signed out, a busy server): again next time
    if (status !== 400 && status !== 410) {
      return;
    }
    toast("Books invite: " + message, 5000);
  }
  LS.del("bpInv");
  bpTried = "";
}

/** the volumes this account may read, as the server last listed them */
function bpVols(): BooksResult["vols"] {
  const raw = bpWho() ? LS.get("books", "{}") : "{}";
  if (raw !== bpRead.raw) {
    // it is long and asked for with every page: read again only when it changed
    bpRead = { raw, vols: {} };
    try {
      bpRead.vols = JSON.parse(raw) as BooksResult["vols"];
    }
    catch (e) {
      // as if there were none
    }
  }
  return bpRead.vols;
}
let bpRead = { raw: "{}", vols: {} as BooksResult["vols"] };
const bpVol = () => bpVols()[`b${bp.book}${bp.kind}`];
const bpReq = (vol: string, page: number, rev: string) => `${CL.api}/books/${vol}/${String(page).padStart(3, "0")}?r=${rev}`;

/** "B1L05" → can its textbook pages be read here? */
function bpHas(g: string | undefined) {
  const m = /^B(\d+)L(\d+)$/.exec(g || "");
  const v = m && "caches" in window ? bpVols()[`b${+m[1]}t`] : undefined;
  return !!(m && v && v.sections.some(s => s.n === +m[2]));
}

/** at the start, after signing in, and with each sync, once a minute at most: which volumes there are, so access given
    while the app is open shows without a restart (not while a lesson or the pages are open: they'd change under the
    reader). Pages that changed, or may no longer be read, go */
async function bpSync() {
  if (!navigator.onLine || !("caches" in window)) {
    return;
  }
  await bpJoin();
  await reqCheck();
  const who = bpWho();
  if (!who || (bpTried === who && (Date.now() - bpAt < 6e4 || ["bp", "ls"].includes(cur_() || "")))) {
    return;
  }
  bpTried = who;
  bpAt = Date.now();
  try {
    const { vols } = await bpApi<BooksResult>("/books");
    if (bpWho() !== who) {
      // signed out, or someone else signed in, while it was asked
      return;
    }
    const had = LS.get("books", "");
    LS.set("books", JSON.stringify(vols));
    await acPages(vols);
    if (had !== JSON.stringify(vols)) {
      bpRow();
      if (!$("home").classList.contains("hid")) {
        // Home's ride goes through the lessons now, or no longer does
        void home();
      }
    }
  }
  catch (e) {
    // offline, or a server without books: again after the next sync
    bpTried = "";
  }
}

/** signed out: the pages leave this device too, unless another account here may read them */
async function bpClear() {
  bpTried = "";
  baStop();
  bdCancel();
  void bdRow(0);
  LS.del("books");
  await acPages();
}

/** the book's recordings to download, in the line page's menu */
function bdLine() {
  const g = deck && prog ? lpS[lpAt()]?.g || curLesson([...$("lf").options].map(x => x.value)) || "" : "";
  void bdRow(bpHas(g) ? +/^B(\d+)/.exec(g)![1] : 0);
}
/** what may be read here changed: the open line page shows it */
function bpRow() {
  if (deck && !$("dk").classList.contains("hid")) {
    lpPaint();
    void lpLoadAll();
  }
  bdLine();
}

/** opens the reader at a lesson: "B1L05"; at: a page of the textbook or workbook (counted in the whole volume) */
function openPages(g: string, at?: { kind: "t" | "w"; page: number }) {
  const m = /^B(\d+)L(\d+)$/.exec(g);
  if (!m || !bpHas(g)) {
    return;
  }
  bp.from = cur_() || "home";
  bp.book = +m[1];
  bp.kind = at && bpVols()[`b${bp.book}${at.kind}`] ? at.kind : "t";
  bp.n = +m[2];
  if (at && bp.kind === at.kind) {
    const i = bpVol().sections.findIndex(s => s.n === bp.n);
    const s = bpVol().sections[i];
    if (s && at.page >= s.from && at.page <= s.to) {
      LS.set("bpAt", JSON.stringify({ ...bpAts(), [`b${bp.book}${bp.kind}${i}`]: at.page - s.from }));
    }
  }
  const li = bp.book - 1;
  setLine($("bp"), li);
  show_("bp");
  bpKind(bp.kind);
  mkOpen();
}

function closePages() {
  baStop();
  bpTnEnd();
  mkClose();
  bp.run++;
  bpDrop();
  if (bp.tool) {
    bpTool(bp.tool);
  }
  // a scroll that ends after this turns nothing
  bp.slides = [];
  $("bps").replaceChildren();
  show_(bp.from, true);
}

/** textbook or workbook, at the same lesson */
function bpKind(k: "t" | "w") {
  bp.kind = k;
  const v = bpVol();
  if (!v) {
    return;
  }
  $("bpt").setAttribute("aria-pressed", String(k === "t"));
  $("bpw").setAttribute("aria-pressed", String(k === "w"));
  $("bpw").parentElement!.classList.toggle("hid", !bpVols()[`b${bp.book}w`]);
  const titles = METRO_BOOKS[bp.book - 1].titles;
  const front = v.sections[0].from - 1;
  $("bpl").replaceChildren(...[...front ? [-1] : [], ...v.sections.keys()].map(i => {
    const s = v.sections[i] ?? (front > 1 ? { zh: "封面、序", en: "Cover and foreword" } : { zh: "封面", en: "Cover" });
    const o = document.createElement("option");
    o.value = String(i);
    o.textContent = s.n ? `Lesson ${s.n} · ${titles[s.n - 1] || ""}` : `${s.en} · ${s.zh}`;
    return o;
  }));
  bp.run++;
  bpDrop();
  mkLeave();
  mkLineLoad();
  bp.at = bpLast(Math.max(0, v.sections.findIndex(s => s.n === bp.n)));
  bpLay();
}

/** the first and last page of section i */
const bpSpan = (i: number) => bpVol().sections[i] ?? { from: 1, to: bpVol().sections[0].from - 1 };
/** the section page k is in; a page between two belongs to the one before it */
const bpSecOf = (k: number) => bpVol().sections.findLastIndex(s => k >= s.from);
/** the page of section i last read, or its first */
function bpLast(i: number) {
  const s = bpSpan(i);
  return Math.min(s.from + (bpAts()[`b${bp.book}${bp.kind}${i}`] || 0), s.to);
}
const bpAts = (): Record<string, number> => {
  try {
    return JSON.parse(LS.get("bpAt", "{}")) as Record<string, number>;
  }
  catch (e) {
    return {};
  }
};

function bpDrop() {
  bp.urls.forEach(u => URL.revokeObjectURL(u));
  bp.urls.clear();
  bp.got.clear();
  bp.miss.clear();
  bp.why = "";
}

/* ---- one page or two: a wide screen shows the open book, the left and right page as printed ---- */
const bpWide = matchMedia("(min-width:1024px) and (min-aspect-ratio:5/4)");
const bpTwo = () => bpWide.matches && LS.get("bpOne", "") !== "1";
/** where the printed page 1 is: the first page of lesson 1, in all twelve volumes */
const bpP1 = () => bpVol().sections.find(s => s.n)?.from ?? 1;
/** page k as the book numbers it: Roman before lesson 1, where the cover has no number and the page after it is I */
function bpNo(k: number) {
  const n = k - bpP1() + 1;
  if (n > 0) {
    return String(n);
  }
  let left = k - 1, out = "";
  for (const [v, c] of [[10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]] as const) {
    for (; left >= v; left -= v) {
      out += c;
    }
  }
  return out || "Cover";
}
const bpTotal = () => bpVol().pages - bpP1() + 1;

/** the pages of each view. Two at a time, as printed: page 1 of lesson 1 is a right-hand page, the cover stands alone, and
    so does a textbook's title page (I). Where a blank page wasn't scanned, the one across from it stands alone too */
function bpSlides(): number[][] {
  const { pages } = bpVol();
  if (!bp.two) {
    return Array.from({ length: pages }, (_, k) => [k + 1]);
  }
  const p1 = bpP1();
  const out: number[][] = [];
  for (let k = 1; k <= pages;) {
    const right = k === 1 || k === p1 || k === 2 && bp.kind === "t";
    if (right) {
      out.push([-1, k++]);
    } else {
      out.push([k, k < pages ? k + 1 : -1]);
      k += 2;
    }
  }
  return out;
}
/** the view with page k */
const bpSl = (k = bp.at) => bp.slides.findIndex(p => p.includes(k));
const bpCell = (k: number) => $("bps").querySelector<HTMLElement>(`[data-k="${k}"]`);

/** jumps to page k, anywhere in the volume */
function bpTo(k: number) {
  if (!bp.urls.has(k)) {
    // whatever is on its way isn't what is wanted now
    bp.run++;
  }
  if (bpSl(k) === bpSl()) {
    bp.at = k;
    bpPaint();
  }
  bpGo(bpSl(k), false, k);
}

/** the views of the volume, one or two pages each, at the page in view */
function bpLay() {
  bpTnEnd();
  $("bps").classList.toggle("flip", bpFlip());
  bp.two = bpTwo();
  bp.slides = bpSlides();
  const all = bpTotal();
  const fit = bp.fit;
  $("bps").classList.toggle("two", bp.two);
  $("bp2").classList.toggle("hid", !bpWide.matches);
  $("bp2").setAttribute("aria-pressed", String(bp.two));
  $("bps").replaceChildren(...bp.slides.map(ks => {
    const d = document.createElement("div");
    d.className = "bp-p";
    d.append(...ks.map(k => {
      const c = document.createElement("div");
      c.className = "bp-c wait";
      if (k < 0) {
        // no page on this side of the spread: the one there is stands in the middle
        c.classList.add("none");
      } else {
        c.dataset.k = String(k);
        c.setAttribute("role", "group");
        c.setAttribute("aria-label", k > 1 ? `Page ${bpNo(k)} of ${all}` : bpNo(k));
      }
      return c;
    }));
    return d;
  }));
  bpZoom(1);
  bpGo(bpSl(), false);
  bpPaint();
  if (fit) {
    bpFit();
  }
}

/** the pages still to load, the most wanted first: those around the one in view, then the rest of its lesson, for offline */
function bpWant(): number[] {
  const { pages } = bpVol();
  const { from, to } = bpSpan(bp.sec);
  const near = [bp.at];
  for (let d = 1; d <= BP_NEAR; d++) {
    near.push(bp.at + d, bp.at - d);
  }
  const rest = Array.from({ length: to - from + 1 }, (_, i) => from + i);
  return [
    ...near.filter(k => k >= 1 && k <= pages && !bp.urls.has(k)),
    ...[...rest.filter(k => k > bp.at), ...rest.filter(k => k < bp.at).reverse()].filter(k => !bpNear(k) && !bp.got.has(k)),
  ];
}
const bpNear = (k: number) => Math.abs(k - bp.at) <= BP_NEAR;

/** loads what is wanted, from this device or the server, until nothing is; turning a page changes what that is */
async function bpLoad() {
  if (bp.busy === bp.run) {
    return;
  }
  const run = bp.busy = bp.run;
  const v = bpVol();
  const vol = `b${bp.book}${bp.kind}`;
  try {
    const c = await caches.open(BP_CACHE);
    while (run === bp.run) {
      const want = bpWant();
      // everything that is on this device first
      const k = want.find(x => !bp.miss.has(x));
      if (k) {
        const r = await c.match(bpReq(vol, k, v.rev));
        const b = r && bpNear(k) ? await r.blob() : null;
        if (run !== bp.run) {
          return;
        }
        (r ? bp.got : bp.miss).add(k);
        if (b) {
          bpPut(k, b);
        }
        continue;
      }
      const part = want.slice(0, BP_BATCH);
      if (!part.length) {
        return;
      }
      const key = (x: number) => `${vol}/${String(x).padStart(3, "0")}`;
      const { pages } = await bpApi<BookPages>("/books/pages?keys=" + part.map(key).join(","));
      for (const x of part) {
        const b64 = pages[key(x)];
        if (!b64) {
          throw new Error("a page is missing on the server");
        }
        const b = new Blob([Uint8Array.from(atob(b64), ch => ch.charCodeAt(0))], { type: "image/webp" });
        // a full disk only loses the offline copy, not the page
        await c.put(bpReq(vol, x, v.rev), new Response(b, { headers: { "Content-Type": "image/webp" } })).catch(() => undefined);
        if (run !== bp.run) {
          return;
        }
        bp.miss.delete(x);
        bp.got.add(x);
        bp.why = "";
        bpPut(x, b);
      }
    }
  }
  catch (e) {
    if (run === bp.run) {
      bp.why = navigator.onLine ? "Couldn’t load this page: " + (e as Error).message + "." : "You’re offline, and this page isn’t on this device yet.";
      bpShow();
    }
  }
  finally {
    if (bp.busy === run) {
      bp.busy = 0;
    }
  }
}

function bpPut(k: number, b: Blob) {
  if (bpNear(k) && !bp.urls.has(k)) {
    bp.urls.set(k, URL.createObjectURL(b));
    bpShow();
  }
}

/** a page that isn't here yet: on its way, or why it can't be loaded */
function bpBlank(c: HTMLElement) {
  if (c.dataset.why === bp.why) {
    return;
  }
  c.dataset.why = bp.why;
  const p = document.createElement("p");
  p.textContent = bp.why || "Loading…";
  c.replaceChildren(p);
  if (bp.why) {
    const b = document.createElement("button");
    b.className = "btn2";
    b.type = "button";
    b.textContent = "Try again";
    b.onclick = () => {
      bp.why = "";
      bpShow();
      void bpLoad();
    };
    c.append(b);
  }
}

/** only the pages next to the ones in view are drawn, and only those around them held: more is too much memory for a phone */
function bpShow() {
  const now = bpSl(), by = bp.two ? 1 : 2;
  const near = bp.slides.slice(Math.max(0, now - by), now + by + 1).flat().filter(k => k > 0);
  $("bps").querySelectorAll<HTMLElement>(".bp-c:not(:empty)").forEach(c => {
    if (!near.includes(+c.dataset.k!)) {
      c.classList.add("wait");
      delete c.dataset.why;
      c.replaceChildren();
    }
  });
  bp.urls.forEach((u, k) => {
    if (!bpNear(k)) {
      URL.revokeObjectURL(u);
      bp.urls.delete(k);
    }
  });
  near.forEach(k => {
    const c = bpCell(k)!;
    const url = bp.urls.get(k);
    if (!url) {
      bpBlank(c);
    } else if (!c.querySelector("img")) {
      const n = new Image();
      n.decoding = "async";
      n.src = url;
      n.alt = "Book page " + bpNo(k);
      n.draggable = false;
      c.classList.remove("wait");
      delete c.dataset.why;
      c.replaceChildren(n, ...baBtns(k));
      mkPaint(k);
    }
  });
}

/** the counter, the list and the arrows, and the scans around the view */
function bpPaint() {
  const i = bpSl();
  const ks = bp.slides[i].filter(k => k > 0);
  $("bpn").textContent = ks.map(bpNo).join("–") + (ks[ks.length - 1] >= bpP1() ? " / " + bpTotal() : "");
  $("bpp").disabled = i === 0;
  $("bpx").disabled = i === bp.slides.length - 1;
  bp.sec = bpSecOf(bp.at);
  bp.n = bpVol().sections[bp.sec]?.n || bp.n;
  $("bpl").value = String(bp.sec);
  LS.set("bpAt", JSON.stringify({ ...bpAts(), [`b${bp.book}${bp.kind}${bp.sec}`]: bp.at - bpSpan(bp.sec).from }));
  bpShow();
  void bpLoad();
}

/** another view came up (a swipe, a button, an arrow key); k: which of its pages was asked for */
function bpSeen(i: number, k?: number) {
  if (!bp.slides[i] || i === bpSl()) {
    return;
  }
  mkLeave();
  // where a lesson begins on the right-hand page, that lesson is the one in view
  const ks = bp.slides[i].filter(k => k > 0);
  bp.at = k ?? ks.find(x => bpVol().sections.some(s => s.from === x)) ?? ks[0];
  bpPaint();
}

function bpGo(i: number, anim = true, k?: number) {
  const box = $("bps");
  const d = box.children[i] as HTMLElement | undefined;
  if (!d) {
    return;
  }
  if (i !== bpSl()) {
    mkTurn();
  }
  // the next or the page before turns like paper; underneath, the pages are already there
  if (anim && Math.abs(i - bpSl()) === 1 && bpTurns()) {
    bpTurn(i);
    anim = false;
  }
  box.scrollTo({ left: d.offsetLeft, behavior: anim && !lessMotion() ? "smooth" : "instant" });
  d.scrollTo(0, 0);
  bpSeen(i, k);
}

/** to a page by the number printed on it */
async function bpAsk() {
  const v = bpVol();
  const p1 = bpP1();
  const now = bp.at - p1 + 1;
  const a = await uiDialog({ title: "Go to page", body: `The number printed on the page, 1 to ${v.pages - p1 + 1}.`, input: now > 0 ? String(now) : "", type: "number", ok: "Go", zi: "頁" });
  if (!a) {
    return;
  }
  const page = p1 + Math.round(+a) - 1;
  if (page >= p1 && page <= v.pages) {
    bpTo(page);
  } else {
    toast("There’s no page " + a);
  }
}

/** zoom z, keeping the point (x, y) of the page box under the finger; the middle without one */
function bpZoom(z: number, x?: number, y?: number, fit = false) {
  bpTnEnd();
  const box = $("bps");
  const d = box.children[bpSl()] as HTMLElement | undefined;
  const was = bp.zoom;
  // fit width may need more than 3x on a very wide screen
  bp.zoom = Math.min(fit ? 9 : BP_ZOOM[BP_ZOOM.length - 1], Math.max(1, z));
  bp.fit = fit;
  $("bpfw").setAttribute("aria-pressed", String(fit));
  const k = bp.zoom / was;
  const px = x ?? box.clientWidth / 2;
  const py = y ?? box.clientHeight / 2;
  const to = d ? [(d.scrollLeft + px) * k - px, (d.scrollTop + py) * k - py] : [0, 0];
  box.style.setProperty("--z", String(bp.zoom));
  // what is being typed there stays until the zoom really changes
  if (document.activeElement !== $("bpzv") || bp.zoom !== was) {
    bpZoomShow();
  }
  box.classList.toggle("zoomed", bp.zoom > 1);
  if (d) {
    d.scrollTo(to[0], to[1]);
  }
  mkPlaces.forEach(f => f());
  $("bpzo").disabled = bp.zoom <= 1;
  $("bpzi").disabled = bp.zoom >= BP_ZOOM[BP_ZOOM.length - 1];
}
/* the box between − and +: the zoom in percent, or one typed there, kept within the buttons' own limits */
function bpZoomShow() {
  $("bpzv").value = Math.round(bp.zoom * 100) + "%";
  delete $("bpzv").dataset.typed;
}
function bpZoomTyped() {
  const box = $("bpzv");
  const n = parseFloat(box.value);
  if (box.dataset.typed && n > 0) {
    bpZoom(n / 100);
  }
  bpZoomShow();
}
const bpStep = (d: number) => bpZoom(d > 0 ? BP_ZOOM.find(z => z > bp.zoom + .01) ?? 3 : [...BP_ZOOM].reverse().find(z => z < bp.zoom - .01) ?? 1);

/** the page, or the two, as wide as the screen (less a scroll bar), from the top */
function bpFit() {
  const box = $("bps");
  const d = box.children[bpSl()] as HTMLElement;
  const w = d.querySelector("[data-k]")!.getBoundingClientRect().width / bp.zoom;
  bpZoom((box.clientWidth - 18) / (w * (bp.two ? 2 : 1)), undefined, undefined, true);
  d.scrollTop = 0;
}

/** down (1) or up (-1) a screenful; at the end of the page, to the next one */
function bpScroll(dir: 1 | -1) {
  const d = $("bps").children[bpSl()];
  const left = dir > 0 ? d.scrollHeight - d.clientHeight - d.scrollTop : d.scrollTop;
  if (left > 2) {
    d.scrollBy({ top: dir * d.clientHeight * .9, behavior: lessMotion() ? "instant" : "smooth" });
  } else {
    bpGo(bpSl() + dir);
  }
}

/* ---- the magnifier; it and the tools to mark with (mark-tools.ts) are never both on ---- */
function bpTool(t: typeof bp.tool) {
  bpTnEnd();
  bp.tool = bp.tool === t ? "" : t;
  if (bp.tool) {
    mkToggle(false);
  }
  $("bps").classList.toggle("lens", bp.tool === "lens");
  $("bplb").setAttribute("aria-pressed", String(bp.tool === "lens"));
  $("bpz").classList.add("hid");
}

/** the magnifier over the page under the pointer; above a finger, which would cover it */
function bpLens(e: PointerEvent) {
  const z = $("bpz");
  const img = document.elementFromPoint(e.clientX, e.clientY)?.closest(".bp-c")?.querySelector("img");
  z.classList.toggle("hid", !img);
  if (!img) {
    return;
  }
  const r = img.getBoundingClientRect();
  // the scan's own size where it is larger than shown: sharp
  const k = Math.min(2.5, Math.max(1.5, img.naturalWidth / r.width));
  const [w, h] = [z.clientWidth, z.clientHeight];
  z.style.backgroundImage = `url("${img.src}")`;
  z.style.backgroundSize = `${r.width * k}px ${r.height * k}px`;
  z.style.backgroundPosition = `${w / 2 - (e.clientX - r.left) * k}px ${h / 2 - (e.clientY - r.top) * k}px`;
  z.style.transform = `translate(${e.clientX - w / 2}px,${e.clientY - h / 2 - (e.pointerType === "mouse" ? 0 : h / 2 + 32)}px)`;
}

/** a page as the marks know it (marks.ts): the volume and its page, b1t/12 */
const bpHlKey = (k: number) => `b${bp.book}${bp.kind}/${k}`;

/* ---- the page turn (2026-12-28): the next page or the one before turns like paper, as in the stamp book (page-turn.ts,
   the paper folding from its corner). It plays on a layer over the pages, with copies of them, so zoom, the marks, the
   magnifier and two pages work on the real pages as before. Only at zoom 1 (a zoomed page slides, as it is panned).
   Off in Settings › Page turn, or with Reduce motion: the pages slide or change as before ---- */
const bpFlip = () => LS.get("bpFlip", "") !== "0";
const bpTurns = () => bpFlip() && !lessMotion() && bp.zoom === 1;
const bpTnBox = document.createElement("div");
bpTnBox.className = "bp-tn";
bpTnBox.hidden = true;
bpTnBox.setAttribute("aria-hidden", "true");
$("bp").append(bpTnBox);
const bpTn = pageTurn(bpTnBox, {
  two: () => bp.two,
  // the layer takes no finger: swipes and taps reach the pages under it
  near: () => null,
  moved: () => undefined,
  slide: bpTnBox,
  fold: true,
  done: () => bpTnHide(),
});
function bpTnHide() {
  bpTnBox.hidden = true;
  $("bps").classList.remove("slides");
}
/** the turn ends at once, where it was heading */
const bpTnEnd = () => {
  bpTn.settle();
  bpTnHide();
};
/** a view's pages, copied for the turning layer */
function bpTnView(i: number): TurnView {
  const cell = (c: Element | undefined) => {
    if (!(c instanceof HTMLElement) || !c.dataset.k) {
      return null;
    }
    const n = c.cloneNode(true) as HTMLElement;
    n.removeAttribute("role");
    n.removeAttribute("aria-label");
    return n;
  };
  const [a, b] = [...$("bps").children[i].children];
  const key = bp.kind + i;
  if (!bp.two) {
    return { key, right: cell(a) ?? undefined };
  }
  const left = cell(a), right = cell(b) ?? undefined;
  // a lone page is half a book off the middle
  return { key, left, right, slide: left ? right ? 0 : 25 : -25 };
}
/** turn from the view in sight to view i, next to it */
function bpTurn(i: number) {
  const was = bpSl();
  if (bpTnBox.hidden) {
    // the layer lies exactly over the pages in sight
    const d = $("bps").children[was] as HTMLElement;
    const rs = [...d.querySelectorAll("[data-k]")].map(c => c.getBoundingClientRect());
    const o = $("bp").getBoundingClientRect();
    let l = Math.min(...rs.map(r => r.left));
    const t = Math.min(...rs.map(r => r.top));
    let w = Math.max(...rs.map(r => r.right)) - l;
    const h = Math.max(...rs.map(r => r.bottom)) - t;
    if (bp.two && rs.length < 2) {
      // a lone page: the book is still two wide, around the same middle
      l -= w / 2 + 1;
      w = w * 2 + 2;
    }
    if (!(w >= 1 && h >= 1)) {
      return;
    }
    Object.assign(bpTnBox.style, { left: l - o.left + "px", top: t - o.top + "px", width: w + "px", height: h + "px" });
    bpTnBox.hidden = false;
    bpTn.show(bpTnView(was));
  }
  const to = bpTnView(i);
  if (bpTnView(was).slide || to.slide) {
    $("bps").classList.add("slides");
  }
  bpTn.turn(to, i > was ? 1 : -1);
}
/* with the page turn on, a swipe at zoom 1 turns the page instead of sliding it; a trackpad's sideways scroll too */
{
  const box = $("bps");
  const free = () => box.classList.contains("flip") && bp.zoom === 1 && !bp.tool && !mkDraws();
  let sw: { id: number; x: number; y: number; t: number } | null = null;
  box.addEventListener("pointerdown", e => {
    sw = e.isPrimary && e.pointerType !== "mouse" && !e.button && free() ? { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp } : null;
  });
  box.addEventListener("pointerup", e => {
    const s = sw;
    sw = null;
    if (!s || s.id !== e.pointerId) {
      return;
    }
    const dx = e.clientX - s.x, dy = e.clientY - s.y;
    // far enough, or a quick flick, and more sideways than up or down
    if (Math.abs(dx) > 1.5 * Math.abs(dy) && (Math.abs(dx) > 60 || Math.abs(dx) > 24 && e.timeStamp - s.t < 250)) {
      bpGo(bpSl() + (dx < 0 ? 1 : -1));
    }
  });
  box.addEventListener("pointercancel", () => {
    sw = null;
  });
  // a pinch is no swipe
  box.addEventListener("touchstart", e => {
    if (e.touches.length > 1) {
      sw = null;
    }
  }, { passive: true });
  let gone = 0, wt = 0, quiet = 0;
  box.addEventListener("wheel", e => {
    if (e.ctrlKey || !free() || Math.abs(e.deltaX) <= Math.abs(e.deltaY)) {
      return;
    }
    clearTimeout(quiet);
    // one turn per sideways scroll: it waits until the scroll has stopped
    quiet = window.setTimeout(() => {
      gone = 0;
      wt = 0;
    }, 220);
    if (wt) {
      return;
    }
    gone += e.deltaX;
    if (Math.abs(gone) > 50) {
      wt = 1;
      bpGo(bpSl() + (gone > 0 ? 1 : -1));
    }
  }, { passive: true });
}
$("bpflip").checked = bpFlip();
$("bpflip").onchange = () => {
  LS.set("bpFlip", $("bpflip").checked ? "1" : "0");
  $("bps").classList.toggle("flip", bpFlip());
};

$("bpb").onclick = closePages;
$("bpt").onclick = () => bpKind("t");
$("bpw").onclick = () => bpKind("w");
$("bpl").onchange = () => bpTo(bpLast(+$("bpl").value));
$("bpp").onclick = () => bpGo(bpSl() - 1);
$("bpx").onclick = () => bpGo(bpSl() + 1);
$("bpzo").onclick = () => bpStep(-1);
$("bpzi").onclick = () => bpStep(1);
$("bpzv").onfocus = () => $("bpzv").select();
$("bpzv").oninput = () => {
  $("bpzv").dataset.typed = "1";
};
$("bpzv").onblur = bpZoomTyped;
$("bpzv").onkeydown = e => {
  if (e.key === "Enter") {
    $("bpzv").blur();
  } else if (e.key === "Escape") {
    bpZoomShow();
    $("bpzv").blur();
    // the book stays open
    e.stopPropagation();
  }
};
const bpFitGo = () => bp.fit ? bpZoom(1) : bpFit();
const bpTwoGo = () => {
  LS.set("bpOne", bp.two ? "1" : "");
  bpLay();
};
$("bpfw").onclick = bpFitGo;
$("bp2").onclick = bpTwoGo;
$("bplb").onclick = () => bpTool("lens");
$("bph").onclick = () => mkToggle();
$("bpn").onclick = () => void bpAsk();

{
  const box = $("bps");
  let settle = 0;
  /* a swipe: the page it comes to rest on */
  box.addEventListener("scroll", () => {
    clearTimeout(settle);
    settle = window.setTimeout(() => bpSeen(Math.round(box.scrollLeft / Math.max(1, box.clientWidth))), 80);
  }, { passive: true });
  /* turning the phone, or another window size, keeps the page. Safari updates bpWide only after "resize": hear both */
  const resized = () => {
    if ($("bp").classList.contains("hid")) {
      return;
    }
    bpTnEnd();
    if (bp.tool === "lens" && innerWidth < 1024) {
      bpTool("lens");
    }
    if (bpTwo() !== bp.two) {
      bpLay();
      return;
    }
    $("bp2").classList.toggle("hid", !bpWide.matches);
    bpGo(bpSl(), false);
    if (bp.fit) {
      bpFit();
    }
  };
  addEventListener("resize", resized);
  bpWide.addEventListener("change", resized);
  const at = (cx: number, cy: number): [number, number] => {
    const r = box.getBoundingClientRect();
    return [cx - r.left, cy - r.top];
  };
  box.addEventListener("dblclick", e => {
    // with tools open two quick taps are two taps
    if (!bp.tool && !mk.on) {
      bpZoom(bp.zoom > 1 ? 1 : 2, ...at(e.clientX, e.clientY));
    }
  });
  /* pinch: two fingers zoom the page itself, not the whole app */
  let gap = 0;
  let z0 = 1;
  const span = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  box.addEventListener("touchstart", e => {
    if (e.touches.length === 2) {
      gap = span(e.touches);
      z0 = bp.zoom;
    }
  }, { passive: true });
  box.addEventListener("touchmove", e => {
    if (e.touches.length === 2 && gap) {
      e.preventDefault();
      const [a, b] = [e.touches[0], e.touches[1]];
      bpZoom(z0 * span(e.touches) / gap, ...at((a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2));
    }
  }, { passive: false });
  box.addEventListener("touchend", () => {
    gap = 0;
  }, { passive: true });
  box.addEventListener("wheel", e => {
    if (e.ctrlKey) {
      e.preventDefault();
      bpZoom(bp.zoom * (e.deltaY < 0 ? 1.15 : 1 / 1.15), ...at(e.clientX, e.clientY));
    }
  }, { passive: false });
}
/** is this list open? A browser that can't tell: maybe, so Esc is left to it */
function bpDrops(s: HTMLElement) {
  try {
    return s.matches(":open");
  }
  catch (e) {
    return true;
  }
}
document.addEventListener("keydown", e => {
  const el = (e.target as HTMLElement).tagName;
  // a list keeps its keys, but once it is shut Esc closes the book from there too
  const list = el === "SELECT" && (e.key !== "Escape" || bpDrops(e.target as HTMLElement));
  if ($("bp").classList.contains("hid") || !$("dlg").classList.contains("hid") || e.ctrlKey || e.metaKey || e.altKey || list || mkTyping(e.target) && e.key !== "Escape" || (e.target as Element).id === "bpzv" || (el === "INPUT" && /^(Arrow|Page|Home|End)/.test(e.key)) || (el === "BUTTON" && e.key === " ")) {
    return;
  }
  const wide = innerWidth >= 1024;
  const by = (top: number) => $("bps").children[bpSl()].scrollBy({ top });
  const f = ({
    ArrowLeft: () => bpGo(bpSl() - 1),
    ArrowRight: () => bpGo(bpSl() + 1),
    ArrowUp: () => by(-60),
    ArrowDown: () => by(60),
    PageUp: () => bpScroll(-1),
    PageDown: () => bpScroll(1),
    " ": () => bpScroll(e.shiftKey ? -1 : 1),
    // of the lesson
    Home: () => bpTo(bpSpan(bp.sec).from),
    End: () => bpTo(bpSpan(bp.sec).to),
    "+": () => bpStep(1),
    "=": () => bpStep(1),
    "-": () => bpStep(-1),
    0: () => bpZoom(1),
    2: () => bpWide.matches && bpTwoGo(),
    w: () => wide && bpFitGo(),
    m: () => wide && bpTool("lens"),
    h: () => mkToggle(),
    g: () => void bpAsk(),
    // the player
    p: baToggle,
    j: () => baSkip(-BA_SKIP),
    l: () => baSkip(BA_SKIP),
    r: () => ba.q.length && baRepeat(),
    // the tool goes first, then the book
    Escape: () => bp.tool ? bpTool(bp.tool) : mkEsc() || closePages(),
  } as Record<string, () => void>)[e.key.length === 1 ? e.key.toLowerCase() : e.key];
  if (f) {
    e.preventDefault();
    f();
  }
});

/* ---------- asking for full access (2026-12-28): from Home's ride note and the guide's sign-in chapter ----------
   POST /books/request with a name and an optional note; the admin answers in the panel. The answer is asked for on each
   sync while the request waits, and kept in LS "reqSt" (none | open | approved | declined) until signing out.
   Signed out, the button goes to sign-in first (LS "reqGo"), and the form opens once signed in. The textbooks aren't
   named here: whoever can't open them yet only reads "lessons and book pages". */
const reqSt = () => (LS.get("reqSt", "") || "none") as AccessRequestResult["status"];
/** this account may read the books: the server listed some */
const bpAny = () => Object.keys(bpVols()).length > 0;

function reqOpen() {
  if (!clSignedIn()) {
    LS.set("reqGo", "1");
    openSettings("sync");
    toast("Sign in first, then your request opens.", 3200);
    return;
  }
  openSettings("req");
}

/** on each sync: a sign-in made for a request goes on to the form; a waiting request gets its answer */
async function reqCheck() {
  if (!clSignedIn() || bpSbx()) {
    return;
  }
  if (LS.get("reqGo", "")) {
    LS.del("reqGo");
    if (!$("set").classList.contains("hid")) {
      setPage("req");
    }
  }
  if (reqSt() === "open") {
    await reqAsk();
  }
}

/** asks where this account's request stands: on each sync while it waits, and whenever its page opens (it may have been
    sent on another device, or access taken back since) */
async function reqAsk() {
  if (!clSignedIn() || bpSbx() || !navigator.onLine) {
    return;
  }
  const who = bpWho(), was = reqSt();
  try {
    const r = await api<AccessRequestResult>("GET", "/books/request");
    if (bpWho() !== who) {
      return;
    }
    LS.set("reqSt", r.status);
    if (r.at) {
      LS.set("reqAt", String(r.at));
    }
    if (r.status === "approved" && !bpAny()) {
      // fetch the list again now: the lessons open without signing in again
      bpTried = "";
      void bpSync();
    }
    if (was === "open" && r.status === "approved") {
      toast("Your request was approved: lessons and book pages open on each station.", 5000);
    } else if (was === "open" && r.status === "declined") {
      toast("Your request for full access wasn’t approved this time.", 5000);
    }
    if (!$("set").classList.contains("hid") && setPg === "req") {
      paintReq();
    }
  }
  catch (e) {
    // offline, or an older server: asked again on the next sync
  }
}

function paintReq() {
  const st = bpAny() ? "approved" : reqSt();
  const form = $("rqf");
  form.classList.toggle("hid", st === "open" || st === "approved");
  $("rqdone").classList.toggle("hid", st === "none");
  $("rqst").textContent = "";
  const at = +LS.get("reqAt", "0");
  const when = at ? new Date(at).toLocaleDateString("en", { day: "numeric", month: "short" }) : "";
  $("rqdt").textContent = st === "approved" ? "Approved" : st === "declined" ? "Not approved this time" : "Request sent";
  $("rqdp").textContent = st === "approved" ? "Lessons and book pages open on each station."
    : st === "declined" ? "You can ask again two weeks after the answer."
    : "Sent" + (when ? " on " + when : "") + ". You’ll see the answer here and on Home, usually within a few days.";
  $("rqgo").textContent = st === "declined" ? "Ask again" : "Send request";
  const u = clUser();
  if (!$("rqn").value && u) {
    $("rqn").value = (u.name || u.nickname || "").slice(0, 60);
  }
}

$("rqf").addEventListener("submit", async e => {
  e.preventDefault();
  const name = $("rqn").value.trim();
  const st = $("rqst");
  if (!name) {
    st.textContent = "Add your name, so the request can be answered.";
    $("rqn").focus();
    return;
  }
  if (!navigator.onLine) {
    st.textContent = "You’re offline. Send it when you’re back online.";
    return;
  }
  if (!clSignedIn()) {
    reqOpen();
    return;
  }
  const b = $("rqgo");
  b.disabled = true;
  st.textContent = "Sending…";
  try {
    const r = await api<AccessRequestResult>("POST", "/books/request", { name, note: $("rqm").value.trim() } satisfies AccessRequestBody);
    LS.set("reqSt", r.status);
    LS.set("reqAt", String(r.at || Date.now()));
    if (r.status === "approved") {
      bpTried = "";
      void bpSync();
    }
    paintReq();
    if (!$("home").classList.contains("hid")) {
      void home();
    }
  }
  catch (err) {
    st.textContent = "Couldn’t send it: " + (err as Error).message + ".";
  }
  finally {
    b.disabled = false;
  }
});
