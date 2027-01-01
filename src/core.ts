/* LearnTW · Shared helpers, app state, settings storage */

/* (sql.js binary now lives in vendor/sql-wasm-binary.js and loads on demand) */
/* every id in index.html has its element type (dom-ids.d.ts, made from index.html); an id made at run time is HTMLElement | null */
const $ = ((id: string) => document.getElementById(id)) as {
  <K extends keyof DomIds>(id: K): DomIds[K];
  (id: string): HTMLElement | null;
};
/* Chinese inside English text: a span with lang zh-TW, so the glyphs are Taiwan's and a screen reader reads it in Mandarin */
const zhSpan = (t: string) => {
  const s = document.createElement("span");
  s.lang = "zh-TW";
  s.textContent = t;
  return s;
};
/* English text with Chinese in it (a What's new line): each run of hanzi in its own zh-TW span */
const zhRuns = (t: string) => t.split(/([\u3400-\u9fff\uf900-\ufaff][\u3400-\u9fff\uf900-\ufaff\u3000-\u303f\uff01-\uff60]*)/).map((x, i) => i % 2 ? zhSpan(x) : x).filter(x => x !== "");
/* Depart · Words 2: what it opens; on: something of the ride is done. One span inside the button, so a flex button keeps
   it on one line */
const departText = (b: HTMLElement, what: string, on = false) => {
  const s = document.createElement("span");
  s.append((on ? "Go on" : "Depart") + (what ? " · " + what : ""));
  b.replaceChildren(s);
};
/* the screens; a ride (a session, a drill, its end), the first run and the error screen hide the tab bar */
const SCREENS = ["home", "sta", "trip", "imp", "dk", "quiz", "tn", "sk", "mw", "book", "bp", "ls", "ob", "crash", "prac"];
const NO_TABS = ["bp", "ls", "quiz", "tn", "sk", "mw", "ob", "crash"];
/* which tab a screen belongs to: a book and Add a deck sit under Trip */
const TAB_OF: Record<string, string> = { home: "home", sta: "home", trip: "trip", dk: "trip", imp: "trip", book: "book", prac: "prac" };
/** how far down each screen was when it was left */
const scrAt: Record<string, number> = {};
/* back: from what was opened over it, so the screen is where it was left; otherwise it starts at the top. The screen
   already open is only drawn again (after a sync, or a change in Settings) and doesn't move */
const show_ = (id: string, back?: boolean) => {
  const was = document.documentElement.dataset.scr;
  if (was && was !== id) {
    scrAt[was] = scrollY;
  }
  SCREENS.forEach(x => $(x)!.classList.toggle("hid", x !== id));
  const r = document.documentElement;
  r.dataset.scr = id;
  r.classList.toggle("tabs-on", !NO_TABS.includes(id));
  document.querySelectorAll<HTMLElement>("#tabs [data-tab]").forEach(b => {
    if (b.dataset.tab === TAB_OF[id]) {
      b.setAttribute("aria-current", "page");
    } else {
      b.removeAttribute("aria-current");
    }
  });
  /* the streak, the sync cloud and the theme sit in the header of whichever tab is open (Home, Trip, Stamps) */
  const hd = TAB_OF[id] === id ? $(id)!.querySelector("header.hd") : null;
  if (hd && $("hdi").parentElement !== hd) {
    hd.append($("hdi"));
  }
  if (was !== id) {
    scrollTo(0, back && scrAt[id] || 0);
  }
};
const ic = (n: string) => `<svg class="i"><use href="#i-${n}"/></svg>`;
/* riding a deck of your own (the free lines, after the six books) is shown locked, coming later (filbert, 2026-12-29).
   true opens it again. Decks already added ride on either way. */
let OWN_DECKS: boolean = false;
document.querySelectorAll<HTMLElement>("[data-i]").forEach(b => b.insertAdjacentHTML("afterbegin", ic(b.dataset.i!)));
/** every volume slider shows where it stands, in the .pct right after it */
const paintPct = (i: HTMLInputElement) => {
  const min = +i.min || 0;
  i.nextElementSibling!.textContent = Math.round((+i.value - min) / ((+i.max || 100) - min) * 100) + "%";
};
const setGo = (t: string) => {
  $("go").innerHTML = "<span>" + t + "</span>" + ic(t.startsWith("Next") ? "arrow" : "check");
};
const setSkip = (intro: boolean) => {
  const b = $("skip");
  b.innerHTML = intro ? ic("check") + "<span>Got it</span>" : ic("eye") + "<span>Show</span>";
  b.classList.toggle("w", !!intro);
  const t = intro ? "Got it" : "I don’t know (show the answer)";
  b.title = t;
  b.setAttribute("aria-label", t);
};
const syncSt = () => {
  $("nv").textContent = $("n").value;
  $("nnv").textContent = $("nn").value;
};

/* quiz fields and session size belong to each book; new books start from the last values used */
const bookGet = (k: string, d: string) => deck ? LS.get(k + "@" + deck.id, LS.get(k, d)) : LS.get(k, d);
const bookSet = (k: string, v: string) => {
  LS.set(k, v);
  if (deck) {
    LS.set(k + "@" + deck.id, v);
  }
};
const stepV = (id: "n" | "nn", d: number, lo: number, hi: number) => {
  $(id).value = String(Math.min(hi, Math.max(lo, (+$(id).value || 0) + d)));
  syncSt();
  bookSet(id, String($(id).value));
};
$("nm").onclick = () => stepV("n", -5, 5, 200);
$("np").onclick = () => stepV("n", 5, 5, 200);
$("nnm").onclick = () => stepV("nn", -5, 0, 100);
$("nnp").onclick = () => stepV("nn", 5, 0, 100);
let lastRec: LastRec | null = null;
/* when the card on screen was shown (performance.now()), for the time-to-answer in the review log */
let shownAt = 0;
let zipRef: Zip | null = null;
/* the open .apkg's media: file name → its name inside the zip */
let media: Record<string, string> = {};
let groups: NoteGroup[] = [];
let deck: Deck | null = null;
/* the session was started from Home's ride: its end goes back Home, not to the book (B15) */
let fromHome = false;
/* ... and here from the Practise tab (practise.ts) */
let fromPrac = false;
let prog: Prog | null = null;
let cur: Item | null = null;
let queue: Item[] = [];
let checked = false;
let right = 0;
let total = 0;
let seen = new Set<number>();
let total0 = 0;
let sess: Sess = { a: "h", ao: false };
let hinted = false;
let playedShow = false;
let reviewAhead = false;
let logM: Record<string, LogDay> = {};
const aud = new Audio();
const urls: Record<string, string> = {};
const DAY = 864e5;
const INT = [0, 1, 2, 4, 8, 16, 32, 64, 128];
const today = () => new Date().toLocaleDateString("sv");
const sod = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};
/* n calendar days after ms, same local time. Steps the date, not 24 h: a daylight-saving day has 23 or 25 hours,
   and adding 24 h there lands on the wrong date (B3) */
const addDays = (ms: number, n: number) => {
  const d = new Date(ms);
  d.setDate(d.getDate() + n);
  return d.getTime();
};
/** due tomorrow: a review time from the start of tomorrow up to the end of it (not later today) */
/* calendar days from day a to day b (local dates; rounding absorbs a 23- or 25-hour day in between) */
const dayDiff = (a: number, b: number) => {
  const x = new Date(a);
  const y = new Date(b);
  x.setHours(12, 0, 0, 0);
  y.setHours(12, 0, 0, 0);
  return Math.round((y.getTime() - x.getTime()) / DAY);
};
/* text going into HTML or SVG markup: & < > " become entities, so a name can't break the page (one copy for every screen) */
const escH = (t: unknown) => String(t).replace(/[&<>"]/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch as "&" | "<" | ">" | '"']));
const strip = (s: string | null | undefined) => {
  s = String(s == null ? "" : s).replace(/\[sound:[^\]]*\]/g, "").replace(/<br\s*\/?>|<\/div>|<\/p>/gi, " ");
  return (new DOMParser().parseFromString(s, "text/html").body.textContent || "").replace(/\s+/g, " ").trim();
};
const b64 = (x: string) => Uint8Array.from(atob(x), c => c.charCodeAt(0));
/* a lesson tag ("B1L02") from a deck field or a save file; anything else becomes "". Lesson tags end up in the page,
   so only this exact shape is kept (a crafted save file could otherwise put HTML there). */
const lessonOf = (t: unknown) => {
  const m = /^B(\d+)L(\d+)/i.exec(String(t || "").trim());
  return m ? "B" + m[1] + "L" + m[2].padStart(2, "0") : "";
};

/* libraries used only for importing decks and for stroke order are loaded the first time they are needed */
const LIBS = { import: ["vendor/jszip.min.js", "vendor/fzstd.js", "vendor/sql-wasm.js", "vendor/sql-wasm-binary.js"], strokes: ["vendor/hanzi-writer.min.js"] };
const libP: Record<string, Promise<unknown>> = {};

function loadJS(src: string): Promise<unknown> {
  // the cached promise itself is the test
  // eslint-disable-next-line @typescript-eslint/no-misused-promises
  return libP[src] || (libP[src] = new Promise((ok, bad) => {
    const e = document.createElement("script");
    e.src = src;
    e.onload = ok;
    e.onerror = () => {
      delete libP[src];
      bad(new Error("couldn’t load " + src));
    };
    document.head.appendChild(e);
  }));
}
const need = (k: keyof typeof LIBS) => LIBS[k].reduce((p: Promise<unknown>, src) => p.then(() => loadJS(src)), Promise.resolve());
/* ---- more than one account on this device (accounts.ts) ----
   Each has a place of its own, a number. Place 0 is the storage the app always had, as it always was; another account's
   settings and progress marks have its number in front ("@1:stamps"), and its answers a database of their own (db.ts).
   LS adds the number by itself, so the rest of the app knows one account: the open one, fixed until the page reloads. */
const ACCT = (() => {
  try {
    const n = +(localStorage.getItem("acctAt") || 0);
    return Number.isInteger(n) && n > 0 && n < 100 ? n : 0;
  }
  catch (e) {
    return 0;
  }
})();
/* kept once for the device, whoever is open: how it looks and sounds, what is downloaded, app updates and tips, messages
   waiting to be sent, the sandbox. Everything else belongs to an account, a new key too unless it's named here */
const LS_DEVICE = /^(#.*|acct\w*|acBook|theme|motion|sfx[tv]?|rideln|accV|baRate|baVol|lsSlow|lsSpd|bpFlip|bpOne|seenV|iosTip|kbTip|errSent|fbQ|pv|pvHide|sbx\w*|gh\w*|artTags)$/;
/** where place n keeps k in localStorage */
const lsKey = (k: string, n = ACCT) => n && !LS_DEVICE.test(k) ? "@" + n + ":" + k : k;
/** the other way round: what the open account calls this key, null if it isn't one of its own or the device's */
const lsName = (k: string) => {
  const pre = "@" + ACCT + ":";
  return ACCT && k.startsWith(pre) ? k.slice(pre.length) : /^[@#]/.test(k) || (ACCT && !LS_DEVICE.test(k)) ? null : k;
};
/** every key of the open account, and the device's */
const lsOwnKeys = (): string[] => {
  try {
    return Object.keys(localStorage).map(lsName).filter(k => k != null);
  }
  catch (e) {
    return [];
  }
};
/* what a full phone refused to keep: held here while the app is open, read back like the rest, and saved again once there
   is room (saveAgain in db.ts, which also says so) */
const lsHeld = new Map<string, string>();
const LS = { get<T extends string | null>(k: string, d: T): string | T {
    const h = lsHeld.get(k);
    if (h != null) {
      return h;
    }
    try {
      const v = localStorage.getItem(lsKey(k));
      return v == null ? d : v;
    }
    catch (e) {
      return d;
    }
  }, set(k: string, v: string) {
    try {
      localStorage.setItem(lsKey(k), v);
      lsHeld.delete(k);
    }
    catch (e) {
      lsHeld.set(k, v);
      if (isFull(e) && document.readyState === "loading") {
        // db.ts isn't in yet
        document.addEventListener("DOMContentLoaded", () => fullSay(true), { once: true });
      } else if (isFull(e)) {
        fullSay(true);
      }
    }
  }, del(k: string) {
    lsHeld.delete(k);
    try {
      localStorage.removeItem(lsKey(k));
    }
    catch (e) {
    }
  } };
/** a save refused because the storage is full (Firefox has a name of its own for it) */
const isFull = (e: unknown) => /quota/i.test((e as DOMException | null)?.name || "");
/* another tab saved the same thing meanwhile: done marks and stamps add up; of anything else the newer one stays */
addEventListener("storage", e => {
  if (e.key == null) {
    lsHeld.clear();
    return;
  }
  const k = lsName(e.key);
  const h = k == null ? undefined : lsHeld.get(k);
  if (k == null || h == null) {
    return;
  }
  lsHeld.delete(k);
  if (e.newValue && ["lsOk", "lsFin", "stamps"].includes(k)) {
    try {
      lsHeld.set(k, JSON.stringify({ ...JSON.parse(e.newValue), ...JSON.parse(h) }));
    }
    catch (x) {
      lsHeld.set(k, h);
    }
  }
});

/* less motion: Settings › Reduce motion On (LS motion "less"), or on Auto the device's own Reduce Motion; Off
   ("full") moves even when the device asks for less (design/DESIGN-RULES.md D9). html.rm says the same to the CSS (set early by index.html's head script, kept here when
   either changes) */
const rmMq = matchMedia("(prefers-reduced-motion:reduce)");
function paintMotion() {
  const m = LS.get("motion", "");
  document.documentElement.classList.toggle("rm", m === "less" || m !== "full" && rmMq.matches);
}
const lessMotion = () => document.documentElement.classList.contains("rm");
rmMq.addEventListener("change", paintMotion);
paintMotion();

/* a bottom sheet on a phone closes by pulling its top bar down, as well as by its ×: the panel follows the finger,
   and letting go past 80px (or after a quick flick down) closes it; less springs it back. Wide screens (the sheet
   comes in from the right) and the bar's buttons are left alone. */
function dragClose(sheet: HTMLElement, close: () => void) {
  const p = sheet.querySelector<HTMLElement>(".sh-p")!;
  const bar = p.querySelector<HTMLElement>(".sh-h")!;
  /* the grip, a down arrow while the sheet is up: straight halfway down the sheet's own height, an up arrow once it's
     all the way down, whatever the sheet's height. A tap on it closes the sheet */
  const grip = document.createElement("span");
  grip.className = "grip";
  grip.setAttribute("aria-hidden", "true");
  grip.innerHTML = "<i></i><i></i>";
  bar.prepend(grip);
  bar.classList.add("gr");
  let y0 = 0, dy = 0, t0 = 0, id = -1, onGrip = false;
  const reset = () => {
    p.style.transition = "";
    p.style.transform = "";
    grip.classList.remove("live");
    grip.style.removeProperty("--b");
  };
  bar.addEventListener("pointerdown", e => {
    if (matchMedia("(min-width:900px)").matches || (e.target as Element).closest("button,a,input") || e.button > 0) {
      return;
    }
    id = e.pointerId;
    y0 = e.clientY;
    dy = 0;
    t0 = performance.now();
    onGrip = e.target === grip;
    p.style.transition = "none";
    grip.classList.add("live");
    bar.setPointerCapture(id);
  });
  bar.addEventListener("pointermove", e => {
    if (e.pointerId !== id) {
      return;
    }
    dy = Math.max(0, e.clientY - y0);
    p.style.transform = dy ? `translateY(${dy}px)` : "";
    grip.style.setProperty("--b", Math.max(-1, 1 - 2 * dy / Math.max(1, p.offsetHeight)).toFixed(3));
  });
  const end = (e: PointerEvent) => {
    if (e.pointerId !== id) {
      return;
    }
    id = -1;
    const fast = dy > 24 && dy / Math.max(1, performance.now() - t0) > 0.6;
    grip.classList.remove("live");
    if (e.type === "pointerup" && (dy > 80 || fast || onGrip && dy < 6)) {
      grip.style.setProperty("--b", "-1");
      /* slide the rest of the way down from where the finger left it, then close without the usual slide */
      p.style.transition = "transform .2s ease-in";
      p.style.transform = "translateY(100%)";
      sheet.classList.add("drag");
      close();
      setTimeout(() => {
        sheet.classList.remove("drag");
        reset();
      }, 320);
      return;
    }
    p.style.transition = "transform .22s var(--ease)";
    p.style.transform = "";
    grip.style.removeProperty("--b");
    setTimeout(reset, 240);
  };
  bar.addEventListener("pointerup", end);
  bar.addEventListener("pointercancel", end);
}
