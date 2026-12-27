/* ---------- Book pages: the scanned textbooks and workbooks, lesson by lesson (plan/BOOKS.md, step 0) ----------
   Only for accounts the admin allowed or invited (server/src/books.ts), and the owner's sandbox; everyone else never sees a button. A lesson's pages are
   downloaded when it is first opened and kept in the Cache Storage "zt-books", so it opens offline after that. */
const BP_CACHE = "zt-books";
/* pages per request, as the server allows (PAGE_BATCH) */
const BP_BATCH = 6;
const BP_ZOOM = [1, 1.5, 2, 3];

const bp = {
  /** the screen it was opened from */
  from: "dk",
  book: 1,
  /** textbook or workbook */
  kind: "t" as "t" | "w",
  sec: 0,
  /** the page in view, counted from 0 within the section */
  at: 0,
  zoom: 1,
  /** the lesson last read, to keep it when switching between textbook and workbook */
  n: 1,
  /** raised each time a section opens: a slower download of the one before then stops */
  run: 0,
  urls: new Map<number, string>(),
};
/** whose list was fetched since the start: the account (or sandbox) it was for */
let bpTried = "";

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
    throw new Error(j.error || "HTTP " + r.status);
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
  localStorage.removeItem("bpInv");
  bpTried = "";
}

/** the volumes this account may read, as the server last listed them */
function bpVols(): BooksResult["vols"] {
  try {
    return bpWho() ? JSON.parse(LS.get("books", "{}")) as BooksResult["vols"] : {};
  }
  catch (e) {
    return {};
  }
}
const bpVol = () => bpVols()[`b${bp.book}${bp.kind}`];
const bpReq = (vol: string, page: number, rev: string) => `${CL.api}/books/${vol}/${String(page).padStart(3, "0")}?r=${rev}`;

/** "B1L05" → can its textbook pages be read here? */
function bpHas(g: string | undefined) {
  const m = /^B(\d+)L(\d+)$/.exec(g || "");
  const v = m && "caches" in window ? bpVols()[`b${+m[1]}t`] : undefined;
  return !!(m && v && v.sections.some(s => s.n === +m[2]));
}

/** once per start, and after signing in: which volumes there are. Pages that changed, or may no longer be read, go */
async function bpSync() {
  if (!navigator.onLine || !("caches" in window)) {
    return;
  }
  await bpJoin();
  const who = bpWho();
  if (!who || bpTried === who) {
    return;
  }
  bpTried = who;
  try {
    const { vols } = await bpApi<BooksResult>("/books");
    if (bpWho() !== who) {
      // signed out, or someone else signed in, while it was asked
      return;
    }
    const had = LS.get("books", "{}");
    LS.set("books", JSON.stringify(vols));
    if (await caches.has(BP_CACHE)) {
      const c = await caches.open(BP_CACHE);
      for (const r of await c.keys()) {
        const m = /\/books\/(\w+)\/\d+\?r=(\w+)$/.exec(r.url);
        if (!m || !vols[m[1]] || vols[m[1]].rev !== m[2]) {
          await c.delete(r);
        }
      }
    }
    if (had !== JSON.stringify(vols)) {
      bpRow();
    }
  }
  catch (e) {
    // offline, or a server without books: again after the next sync
    bpTried = "";
  }
}

/** signed out: the pages leave this device too */
async function bpClear() {
  bpTried = "";
  try {
    localStorage.removeItem("books");
    if ("caches" in window) {
      await caches.delete(BP_CACHE);
    }
  }
  catch (e) {
  }
}

/** the Book pages row on the line page, for the lesson picked there */
function bpRow() {
  // one lesson picked: that one; else the next one to do, as the ticket shows
  const g = !deck || !prog ? "" : lr && lr[0] === lr[1] ? lr[0] : curLesson([...$("lf").options].map(x => x.value)) || "";
  const on = bpHas(g);
  $("bpgo").classList.toggle("hid", !on);
  const les = lsHas(g);
  $("lsgo").classList.toggle("hid", !les);
  if (les) {
    $("lsgo").dataset.g = g;
    $("lsgol").textContent = lessonName(g);
  }
  if (on) {
    $("bpgo").dataset.g = g;
    $("bpgol").textContent = lessonName(g);
  }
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
  $("bp").style.cssText = `--ln:${lnFill(li)};--ln-tx:${lnText(li)};--on-ln:${lnOn(li)}`;
  show_("bp");
  bpKind(bp.kind);
}

function closePages() {
  bp.run++;
  bpDrop();
  $("bps").replaceChildren();
  show_(bp.from);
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
  $("bpl").replaceChildren(...v.sections.map((s, i) => {
    const o = document.createElement("option");
    o.value = String(i);
    o.textContent = s.n ? `Lesson ${s.n} · ${titles[s.n - 1] || ""}` : `${s.en} · ${s.zh}`;
    return o;
  }));
  bpOpen(Math.max(0, v.sections.findIndex(s => s.n === bp.n)));
}

const bpAtKey = () => `b${bp.book}${bp.kind}${bp.sec}`;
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
}

/** shows a section: a slide per page, at the page last read */
function bpOpen(i: number) {
  const v = bpVol();
  const s = v.sections[i];
  bp.sec = i;
  if (s.n) {
    bp.n = s.n;
  }
  bpDrop();
  bpZoom(1);
  $("bpl").value = String(i);
  const len = s.to - s.from + 1;
  $("bps").replaceChildren(...Array.from({ length: len }, (_, k) => {
    const d = document.createElement("div");
    d.className = "bp-p";
    d.innerHTML = "<p>Loading…</p>";
    d.setAttribute("aria-label", `Page ${k + 1} of ${len}`);
    return d;
  }));
  bp.at = -1;
  bpGo(Math.min(bpAts()[bpAtKey()] || 0, len - 1), false);
  void bpLoad();
}

/** every page of the section, from this device or the server: the ones from the page in view on first */
async function bpLoad() {
  const run = ++bp.run;
  const v = bpVol();
  const vol = `b${bp.book}${bp.kind}`;
  const s = v.sections[bp.sec];
  const all = Array.from({ length: s.to - s.from + 1 }, (_, k) => k);
  const order = [...all.slice(Math.max(0, bp.at)), ...all.slice(0, Math.max(0, bp.at)).reverse()];
  try {
    const c = await caches.open(BP_CACHE);
    const need: number[] = [];
    for (const k of order) {
      const r = await c.match(bpReq(vol, s.from + k, v.rev));
      const b = r && await r.blob();
      if (run !== bp.run) {
        return;
      }
      if (b) {
        bpPut(k, b);
      } else {
        need.push(k);
      }
    }
    for (let i = 0; i < need.length; i += BP_BATCH) {
      const part = need.slice(i, i + BP_BATCH);
      const key = (k: number) => `${vol}/${String(s.from + k).padStart(3, "0")}`;
      const { pages } = await bpApi<BookPages>("/books/pages?keys=" + part.map(key).join(","));
      for (const k of part) {
        const b64 = pages[key(k)];
        if (!b64) {
          throw new Error("a page is missing on the server");
        }
        const b = new Blob([Uint8Array.from(atob(b64), ch => ch.charCodeAt(0))], { type: "image/webp" });
        // a full disk only loses the offline copy, not the page
        await c.put(bpReq(vol, s.from + k, v.rev), new Response(b, { headers: { "Content-Type": "image/webp" } })).catch(() => undefined);
        if (run !== bp.run) {
          return;
        }
        bpPut(k, b);
      }
    }
  }
  catch (e) {
    if (run !== bp.run) {
      return;
    }
    const why = navigator.onLine ? "Couldn’t load this page: " + (e as Error).message + "." : "You’re offline, and this lesson isn’t on this device yet.";
    [...$("bps").children].forEach((d, k) => {
      if (!bp.urls.has(k)) {
        const p = document.createElement("p");
        p.textContent = why;
        const b = document.createElement("button");
        b.className = "btn2";
        b.type = "button";
        b.textContent = "Try again";
        b.onclick = () => bpOpen(bp.sec);
        d.replaceChildren(p, b);
      }
    });
  }
}

function bpPut(k: number, b: Blob) {
  bp.urls.set(k, URL.createObjectURL(b));
  bpShow();
}

/** only the pages near the one in view are decoded: a whole lesson at once is too much memory for a phone */
function bpShow() {
  [...$("bps").children].forEach((d, k) => {
    const url = bp.urls.get(k);
    const img = d.querySelector("img");
    if (!url) {
      return;
    }
    if (Math.abs(k - bp.at) > 2) {
      img?.remove();
      return;
    }
    if (!img) {
      const n = new Image();
      n.src = url;
      n.alt = `Book page ${k + 1}`;
      n.draggable = false;
      d.replaceChildren(n);
    }
  });
}

/** the page in view changed (a swipe, a button, an arrow key) */
function bpSeen(k: number) {
  const len = $("bps").children.length;
  if (k === bp.at || k < 0 || k >= len) {
    return;
  }
  bp.at = k;
  $("bpn").textContent = `${k + 1} / ${len}`;
  $("bpp").disabled = k === 0;
  $("bpx").disabled = k === len - 1;
  LS.set("bpAt", JSON.stringify({ ...bpAts(), [bpAtKey()]: k }));
  bpShow();
}

function bpGo(k: number, anim = true) {
  const box = $("bps");
  const d = box.children[k] as HTMLElement | undefined;
  if (!d) {
    return;
  }
  box.scrollTo({ left: d.offsetLeft, behavior: anim && !lessMotion() ? "smooth" : "instant" });
  d.scrollTop = 0;
  bpSeen(k);
}

/** zoom z, keeping the point (x, y) of the page box under the finger; the middle without one */
function bpZoom(z: number, x?: number, y?: number) {
  const box = $("bps");
  const d = box.children[bp.at] as HTMLElement | undefined;
  const was = bp.zoom;
  bp.zoom = Math.min(BP_ZOOM[BP_ZOOM.length - 1], Math.max(1, z));
  const k = bp.zoom / was;
  const px = x ?? box.clientWidth / 2;
  const py = y ?? box.clientHeight / 2;
  const to = d ? [(d.scrollLeft + px) * k - px, (d.scrollTop + py) * k - py] : [0, 0];
  box.style.setProperty("--z", String(bp.zoom));
  box.classList.toggle("zoomed", bp.zoom > 1);
  if (d) {
    d.scrollTo(to[0], to[1]);
  }
  $("bpzo").disabled = bp.zoom <= 1;
  $("bpzi").disabled = bp.zoom >= BP_ZOOM[BP_ZOOM.length - 1];
}
const bpStep = (d: number) => bpZoom(d > 0 ? BP_ZOOM.find(z => z > bp.zoom + .01) ?? 3 : [...BP_ZOOM].reverse().find(z => z < bp.zoom - .01) ?? 1);

$("bpb").onclick = closePages;
$("bpt").onclick = () => bpKind("t");
$("bpw").onclick = () => bpKind("w");
$("bpl").onchange = () => bpOpen(+$("bpl").value);
$("bpp").onclick = () => bpGo(bp.at - 1);
$("bpx").onclick = () => bpGo(bp.at + 1);
$("bpzo").onclick = () => bpStep(-1);
$("bpzi").onclick = () => bpStep(1);
$("bpgo").onclick = () => openPages($("bpgo").dataset.g!);

{
  const box = $("bps");
  let settle = 0;
  /* a swipe: the page it comes to rest on */
  box.addEventListener("scroll", () => {
    clearTimeout(settle);
    settle = window.setTimeout(() => bpSeen(Math.round(box.scrollLeft / Math.max(1, box.clientWidth))), 80);
  }, { passive: true });
  /* turning the phone keeps the page */
  addEventListener("resize", () => {
    if (!$("bp").classList.contains("hid")) {
      bpGo(bp.at, false);
    }
  });
  const at = (cx: number, cy: number): [number, number] => {
    const r = box.getBoundingClientRect();
    return [cx - r.left, cy - r.top];
  };
  box.addEventListener("dblclick", e => bpZoom(bp.zoom > 1 ? 1 : 2, ...at(e.clientX, e.clientY)));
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
document.addEventListener("keydown", e => {
  if ($("bp").classList.contains("hid") || e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).tagName === "SELECT") {
    return;
  }
  const f = ({ ArrowLeft: () => bpGo(bp.at - 1), ArrowRight: () => bpGo(bp.at + 1), "+": () => bpStep(1), "=": () => bpStep(1), "-": () => bpStep(-1), Escape: closePages } as Record<string, () => void>)[e.key];
  if (f) {
    e.preventDefault();
    f();
  }
});
