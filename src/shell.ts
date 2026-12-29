/* LearnTW · The app shell: tabs (a bottom bar on a phone, a sidebar on a computer), banners, the loading screen,
   the first run and the error screen.

   - Four tabs: Home (#home), Trip (#trip: the books, each one a line), Stamps (#book) and Settings (the sheet).
     A book's page and Add a deck belong to Trip (TAB_OF in core.ts). Rides (a session, a drill, its end), the first
     run and the error screen hide the tabs.
   - Banners sit above the screen and say what happened and what to do: offline, couldn't sync, a new version, storage
     almost full. The colour strip says the kind: grey info, gold warning, red error, green good news. */

/* ---------- tabs ---------- */
function trip() {
  return home("trip");
}
/* redraws Home or Trip in place, whichever is open; any other screen is left as it is */
function redraw(): Promise<void> {
  if (!$("trip").classList.contains("hid")) {
    return home("trip");
  }
  if (!$("home").classList.contains("hid")) {
    return home();
  }
  return Promise.resolve();
}
function goTab(b: HTMLElement) {
  const t = b.dataset.tab;
  if (t === "set") {
    openSettings();
    return;
  }
  if (document.documentElement.dataset.scr === t) {
    // the tab you are on: back up to its top
    scrollTo(0, 0);
  }
  if (t === "book") {
    void openBook();
  } else if (t === "trip") {
    void trip();
  } else {
    void home();
  }
}
/* on a touch screen a tab answers when the finger lifts. A phone sends no click for a tap that lands while the page is
   still gliding from a scroll (that tap only stops it), or for one whose finger slides a little (read as the start of
   a scroll), so the first tap seemed lost and a second was needed. The bar takes no scrolls of its own (touch-action),
   and the lift cancels the click the browser would send after it, which would land on whatever the tab just opened.
   A mouse and the keyboard go by the click. */
{
  const bar = $("tabs");
  let down: { id: number; x: number; y: number; b: HTMLElement } | null = null;
  bar.addEventListener("touchstart", e => {
    const t = e.changedTouches[0];
    const b = (e.target as Element).closest<HTMLElement>("[data-tab]");
    down = b && e.touches.length === 1 ? { id: t.identifier, x: t.clientX, y: t.clientY, b } : null;
  }, { passive: true });
  bar.addEventListener("touchcancel", () => down = null);
  bar.addEventListener("touchend", e => {
    const d = down;
    down = null;
    const t = [...e.changedTouches].find(x => d && x.identifier === d.id);
    if (!d || !t || Math.hypot(t.clientX - d.x, t.clientY - d.y) > 30) {
      return;
    }
    const at = document.elementFromPoint(t.clientX, t.clientY);
    if (!at || at.closest("[data-tab]") !== d.b) {
      return;
    }
    e.preventDefault();
    goTab(d.b);
  });
  bar.querySelectorAll<HTMLElement>("[data-tab]").forEach(b => b.onclick = () => goTab(b));
}

/* ---------- banners ---------- */
type BannerKind = "info" | "warn" | "bad" | "ok";
function banner(id: string, kind: BannerKind, title: string, body: string, act?: { label: string; fn: () => void }) {
  const box = $("bnr");
  let el = box.querySelector<HTMLElement>('[data-b="' + id + '"]');
  if (!el) {
    el = document.createElement("div");
    el.dataset.b = id;
    box.appendChild(el);
  }
  el.className = "bn " + kind;
  el.setAttribute("role", kind === "bad" ? "alert" : "status");
  el.innerHTML = '<div class="bn-t"><b></b><span></span></div>';
  el.querySelector("b")!.textContent = title;
  el.querySelector("span")!.textContent = body;
  if (act) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "bn-a";
    b.textContent = act.label;
    b.onclick = act.fn;
    el.appendChild(b);
  }
}
function unbanner(id: string) {
  const el = $("bnr").querySelector('[data-b="' + id + '"]');
  if (el) {
    el.remove();
  }
}
function paintOnline() {
  if (navigator.onLine) {
    unbanner("off");
    return;
  }
  const acct = typeof clSignedIn === "function" && clSignedIn();
  banner("off", "info", "You’re offline", acct ? "Rides still work. Progress syncs when you’re back online." : "Rides still work. Installing a book needs a connection.");
}
addEventListener("online", paintOnline);
addEventListener("offline", paintOnline);
paintOnline();

/* ---------- loading screen and error screen ---------- */
let appReady = false;
function ready() {
  if (appReady) {
    return;
  }
  appReady = true;
  const s = $("splash");
  s.classList.add("out");
  setTimeout(() => s.classList.add("hid"), 200);
}
/* the train stopped: the app couldn't start, or a screen broke. Progress up to the last answer is already saved. */
function crash(e?: unknown) {
  ready();
  $("crp").textContent = "Something broke on this screen. Your progress up to the last word is saved." + (typeof errOn === "function" && errOn() ? " The error was sent to the app owner." : "");
  show_("crash");
  void e;
}
$("crr").onclick = () => location.reload();
$("crh").onclick = () => {
  home().catch(crash);
};
/* an error before the first screen is drawn leaves nothing to tap: show the error screen instead */
addEventListener("error", e => {
  if (!appReady && e.error) {
    crash(e.error);
  }
});
addEventListener("unhandledrejection", e => {
  if (!appReady) {
    crash(e.reason);
  }
});

/* the first screen: the first run for someone new, else Home */
async function boot() {
  const slow = setTimeout(ready, 5000);
  try {
    /* a reset the app was closed in the middle of */
    await rsResume();
    if (!await acStart()) {
      return;
    }
    let n = 0;
    try {
      n = (await dbAll("decks")).length;
    }
    catch (e) {
      /* storage refused: Home says so */
    }
    if (obNeed(n) && !await obBeen()) {
      obShow();
    } else {
      await home();
    }
  }
  catch (e) {
    clearTimeout(slow);
    crash(e);
    return;
  }
  clearTimeout(slow);
  ready();
  await rsStart();
  acSaid();
}

/* ---------- first run: the lines it offers (its steps are further down; its questions and first ride in setup.ts) ---------- */
/* every line, as the screens paint it: the six books of A Course in Contemporary Chinese (Taipei Metro lines), then the
   free lines for other decks (src/metro.ts). zi is the line's Hanzi (紅, 高鐵), c its colour, tx its colour for text on
   paper, on the text on its colour */
const OB_LINES = ALL_LINES.map((m, i) => ({
  zi: m.short,
  zh: m.zh,
  en: m.en,
  c: "var(--l" + (i + 1) + ")",
  tx: "var(--l" + (i + 1) + "-tx)",
  on: m.inkOn ? "var(--on-lt)" : "var(--on-dk)",
}));
const BOOK_LINES = METRO_LINES.length;
/* a line's Hanzi in its square: two (高鐵) take a smaller size */
function ziSet(el: Element, li: number) {
  el.textContent = OB_LINES[li].zi;
  (el as HTMLElement).lang = "zh-TW";
  el.classList.toggle("z2", OB_LINES[li].zi.length > 1);
}
const isFree = (li: number) => li >= BOOK_LINES && li < OB_LINES.length;
/* ACICC Book N, as installed from More books, rides line N; LS line@<deck> (picked when importing, or on the line page) wins */
const acicc = (d: Deck) => {
  // a file you imported yourself never takes a book's Taipei line, whatever it's called
  if (d.pre === false) {
    return -1;
  }
  const m = /ACICC.*?Book\s*_?(\d)/i.exec(d.src || d.name);
  return m && +m[1] >= 1 && +m[1] <= METRO_BOOKS.length ? +m[1] - 1 : -1;
};
/* each book's line, as Home last worked it out from the whole list (the practice screen rides the same line) */
const deckLines = new Map<string, number>();
/* every deck, as Home last read them: a deck's free line depends on the lines the others ride */
let allDecks: Deck[] = [];

/* ---------- a deck that isn't an ACICC book rides the free lines (MT6-Import, MT12-Overflow): its lessons, in order,
   become the stations of a free line from its first station on; a longer deck carries on onto the next free line. The
   list is kept per deck (LS route@<deck>) the first time it is worked out, so a station that opens later, or a change
   to the data, never moves a lesson or a stamp. ---------- */
/** one lesson's station: [line index, station id] */
type Hop = [number, string];
/** a deck's lesson groups in lesson order */
const deckGroups = (d: Deck) => [...new Set(d.cards.map(k => k.g).filter(Boolean))].sort();
function savedRoute(id: string): Hop[] | null {
  try {
    const r = JSON.parse(LS.get("route@" + id, "null"));
    if (Array.isArray(r) && r.every(h => Array.isArray(h) && isFree(h[0]) && typeof h[1] === "string" && netOf(h[0]).st[h[1]])) {
      return r as Hop[];
    }
  }
  catch (e) {
    // a broken entry is worked out again
  }
  return null;
}
/** the free lines other decks ride, so a new deck gets one of its own */
function linesTaken(ds: Deck[], not: string) {
  const t = new Set<number>();
  for (const x of ds) {
    if (x.id === not || acicc(x) >= 0) {
      continue;
    }
    const r = savedRoute(x.id);
    (r || []).forEach(h => t.add(h[0]));
    const own = +LS.get("line@" + x.id, "-1");
    if (isFree(own)) {
      t.add(own);
    }
  }
  return t;
}
/** the free lines in the order a new deck gets them (north to south, the high speed rail last), the ones free first */
function freeOrder(ds: Deck[], not: string) {
  const taken = linesTaken(ds, not);
  const all = FREE_LINES.map((_, i) => BOOK_LINES + i);
  return [...all.filter(i => !taken.has(i)), ...all.filter(i => taken.has(i))];
}
/** the hops for n lessons from line li on: its stations in order, then the next free lines' */
function planRoute(n: number, li: number, ds: Deck[], not: string, from: Hop[] = []): Hop[] {
  const hops = from.slice(0, n);
  const taken = linesTaken(ds, not);
  const lines = [li, ...freeOrder(ds, not).filter(x => x !== li && !taken.has(x))];
  const used = new Set(hops.map(h => h[0] + ":" + h[1]));
  let k = hops.length ? Math.max(0, lines.indexOf(hops[hops.length - 1][0])) : 0;
  for (; k < lines.length && hops.length < n; k++) {
    const sts = lineStations(lines[k]);
    let i = 0;
    if (hops.length && hops[hops.length - 1][0] === lines[k]) {
      i = sts.indexOf(hops[hops.length - 1][1]) + 1;
    }
    for (; i < sts.length && hops.length < n; i++) {
      if (!used.has(lines[k] + ":" + sts[i])) {
        hops.push([lines[k], sts[i]]);
      }
    }
  }
  return hops;
}
/** a deck's stations, one per lesson in lesson order; null for an ACICC book (its stations are the book's) */
function deckRoute(d: Deck, ds: Deck[] = allDecks.some(x => x.id === d.id) ? allDecks : [...allDecks, d]): Hop[] | null {
  if (acicc(d) >= 0) {
    return null;
  }
  const n = deckGroups(d).length;
  const had = savedRoute(d.id);
  if (had && had.length >= n) {
    return had;
  }
  const own = +LS.get("line@" + d.id, "-1");
  const li = had && had.length ? had[0][0] : isFree(own) ? own : freeOrder(ds, d.id)[0];
  const r = planRoute(n, li, ds, d.id, had || []);
  if (n) {
    LS.set("route@" + d.id, JSON.stringify(r));
  }
  return r;
}
/** a deck's line: an ACICC book's own, or the first free line its lessons ride */
function lineOf(d: Deck, ds: Deck[]): number {
  const own = +LS.get("line@" + d.id, "-1");
  const a = acicc(d);
  if (a >= 0) {
    return own >= 0 && own < BOOK_LINES ? own : a;
  }
  const r = deckRoute(d, ds);
  if (r && r.length) {
    return r[0][0];
  }
  return isFree(own) ? own : freeOrder(ds, d.id)[0];
}
/** a lesson as a station: an ACICC book's from the book, any other deck's from its route on the free lines */
function deckStop(d: Deck | null | undefined, g: string | undefined): MetroStop | null {
  if (!d || acicc(d) >= 0) {
    return metroStop(g);
  }
  if (!g) {
    return null;
  }
  const k = deckGroups(d).indexOf(g);
  const r = k >= 0 ? deckRoute(d) : null;
  const h = r && r[k];
  if (!h) {
    return null;
  }
  return freeStop(h[0], h[1], k + 1);
}
/* how much a day; obPlan -1: another number, set in Settings before setting up again */
const OB_PLANS = [
  { t: "Light", n: 5 },
  { t: "Steady", n: 10 },
  { t: "Intense", n: 20 },
];
let obLine = 0;
let obPlan = 1;
/* the lesson you get on at (1 = the first station); the stations before it stay unstamped */
let obFrom = 1;
/* someone new: no books, never finished or skipped the first run, not signed in */
const obNeed = (books: number) => !books && LS.get("ob", "0") !== "1" && !(typeof clSignedIn === "function" && clSignedIn());

/* the steps, in order: welcome, what to learn first, how much you know (setup.ts); then a beginner gets how much a day and
   a look at tones, anyone else picks a line, where to get on, and how much a day. "Set up again" leaves the welcome out */
type ObId = "ob1" | "obq1" | "obq2" | "ob2" | "obon" | "ob3" | "obtn";
const OB_ALL: ObId[] = ["ob1", "obq1", "obq2", "ob2", "obon", "ob3", "obtn"];
const obPath = (): ObId[] => [...(obAgain ? [] : ["ob1"] as const), "obq1", "obq2", ...(obKnow ? ["ob2", "obon", "ob3"] as const : ["ob3", "obtn"] as const)];
const obAt = () => ($("ob").dataset.step || "ob1") as ObId;
/* "Step 2 of 4": the welcome isn't counted */
function obCount() {
  const p: ObId[] = obPath().filter(x => x !== "ob1");
  const s = $(obAt()).querySelector(".ob-top small");
  if (s) {
    s.textContent = "Step " + (p.indexOf(obAt()) + 1) + " of " + p.length;
  }
}
function obStep(id: ObId) {
  OB_ALL.forEach(x => $(x).classList.toggle("hid", x !== id));
  $("ob").dataset.step = id;
  obCount();
  scrollTo(0, 0);
  /* the button that was pressed is gone: the keyboard and screen readers go on from the new step's heading */
  const h = $(id).querySelector("h1")!;
  if (id !== "ob1") {
    h.tabIndex = -1;
    h.focus({ preventScroll: true });
  }
  if (id === "obq1") {
    obTry();
  }
  if (id === "obon") {
    obOn();
  }
  if (id === "ob3") {
    /* a beginner looks at the tones next, while the book downloads; anyone else departs from here */
    obLabel();
    obTicket();
  }
  if (id === "obtn") {
    obTones();
  }
}
/** the step after this one; one step back, false on the first */
const obNext = () => obStep(obPath()[obPath().indexOf(obAt()) + 1]);
const obLabel = () => $("obdep").textContent = obKnow ? "Depart" : "Next";
function obShow() {
  show_("ob");
  obStart();
  $("obcode").classList.toggle("hid", !(typeof clOn === "function" && clOn()));
  obPaint();
  obStep(obPath()[0]);
}
/* every step's choices, as they are now */
function obPaint() {
  obAsk();
  obLs();
  obOpts($("obplan"), "obp", OB_PLANS.map(p => ({ t: p.t, s: p.n + " new words a day, about " + p.n + " minutes" })), obPlan, i => {
    obPlan = i;
    obSet.add("plan");
    obTicket();
  });
}
function obLs() {
  /* each line: its square, name and book, where to start, and its ends with the number of stations (MT9-First-A) */
  obOpts($("oblines"), "obl", OB_LINES.slice(0, BOOK_LINES).map((l, i) => {
    const a = metroStopAt(i, 1);
    return { t: l.zh, tb: "Book " + (i + 1), s: i ? "After Book " + i : "New to Chinese? Start here", hi: !i, x: (a ? a.zh + " → " + a.to.zh + " · " : "") + lineStops(i).length + " stations", bd: l };
  }), obLine, i => {
    obLine = i;
    obFrom = 1;
    obSet.add("line").add("from");
    obBoard();
  });
  obBoard();
}
/* the system back button on the first run: one step back; on its first step, false (the app's exit), or Home when setting
   up again */
function obBack(): boolean {
  if (obBusy) {
    return true;
  }
  const p = obPath();
  const k = p.indexOf(obAt());
  if (k > 0) {
    obStep(p[k - 1]);
    return true;
  }
  if (obAgain) {
    void home();
    return true;
  }
  return false;
}
/* a list of choices as radio buttons: a whole row is the target, the radio dot shows the choice (canvas MT9 first run A);
   a station row has the line running down behind its tag instead (MT9 first run, start) */
function obOpts(box: HTMLElement, name: string, items: { t: string; tb?: string; s: string; hi?: boolean; x?: string; lang?: boolean; st?: MetroStop; bd?: { zi: string; c: string; on: string } }[], sel: number, on: (i: number) => void) {
  box.textContent = "";
  items.forEach((o, i) => {
    const l = document.createElement("label");
    l.className = "ob-o";
    const lead = o.st ? '<span class="ob-rl" aria-hidden="true"></span>' + stopTag(o.st) : o.bd ? '<span class="ob-bd" aria-hidden="true"></span>' : "";
    l.innerHTML = lead + '<span class="ob-ot"><b></b><small></small></span><input type="radio">' + (o.st ? "" : '<span class="ob-ck" aria-hidden="true"></span>');
    if (o.bd) {
      const bd = l.querySelector<HTMLElement>(".ob-bd")!;
      bd.textContent = o.bd.zi;
      bd.style.setProperty("--c", o.bd.c);
      bd.style.setProperty("--on", o.bd.on);
    }
    /* the text's own b, not the station tag's number before it */
    const t = l.querySelector<HTMLElement>(".ob-ot b")!;
    t.textContent = o.t;
    if (o.tb !== undefined) {
      t.lang = "zh-TW";
      const tb = document.createElement("span");
      tb.textContent = " " + o.tb;
      t.append(tb);
    }
    if (o.lang) {
      t.lang = "zh-TW";
    }
    l.querySelector(".ob-ot small")!.append(...zhRuns(o.s));
    if (o.hi) {
      l.querySelector(".ob-ot small")!.className = "ob-hi";
    }
    if (o.x) {
      const x = document.createElement("small");
      x.className = "ob-x";
      x.lang = "zh-TW";
      x.textContent = o.x;
      l.querySelector(".ob-ot")!.append(x);
    }
    const r = l.querySelector("input")!;
    r.name = name;
    r.value = String(i);
    r.checked = i === sel;
    r.onchange = () => on(i);
    box.appendChild(l);
  });
}
/* the line picked tints the first run, and the button boards it */
function obBoard() {
  setLine($("ob"), obLine);
  // one text node: a span would be its own flex item in the button and break the line
  $("ob2n").textContent = "Board " + OB_LINES[obLine].zh;
}
/* where you get on (MT9-First-Start): the first station, or a later one when you already know some lessons */
function obOn() {
  const li = obLine;
  const l = OB_LINES[li];
  const hd = $("obonl");
  hd.innerHTML = '<span class="ob-bd" aria-hidden="true"></span><b lang="zh-TW"></b><small></small>';
  hd.querySelector(".ob-bd")!.textContent = l.zi;
  hd.querySelector<HTMLElement>(".ob-bd")!.style.setProperty("--c", l.c);
  hd.querySelector<HTMLElement>(".ob-bd")!.style.setProperty("--on", l.on);
  hd.querySelector("b")!.textContent = l.zh;
  hd.querySelector("small")!.textContent = l.en + " · Book " + (li + 1);
  const first = metroStopAt(li, 1)!;
  obOpts($("obonw"), "obw", [
    { t: "From the first station", s: first.zh + " " + first.code + ", lesson 1" },
    { t: "From a later station", s: "Pick the first lesson you want to study" },
  ], obFrom > 1 ? 1 : 0, i => {
    obFrom = i ? 2 : 1;
    obSet.add("from");
    obOnList();
  });
  obOnList();
}
/* the stations after the first, when you get on later: built once per choice, then only the tags and button change,
   so the keyboard focus stays on the station */
function obOnList() {
  const li = obLine;
  const later = obFrom > 1;
  const box = $("obons");
  box.classList.toggle("hid", !later);
  $("obonn2").classList.toggle("hid", !later);
  box.textContent = "";
  if (later) {
    const n = METRO_BOOKS[li].stations.length;
    obOpts(box, "obs", Array.from({ length: n - 1 }, (_, k) => {
      const sp = metroStopAt(li, k + 2)!;
      return { t: sp.zh, lang: true, st: sp, s: sp.en + " · Lesson " + (k + 2) };
    }), obFrom - 2, i => {
      obFrom = i + 2;
      obSet.add("from");
      obOnTags();
    });
    [...box.children].forEach(r => {
      const t = document.createElement("span");
      t.className = "ob-tg";
      r.querySelector(".ob-ot")!.after(t);
    });
  }
  obOnTags();
}
function obOnTags() {
  [...$("obons").children].forEach((r, k) => {
    r.querySelector(".ob-tg")!.textContent = k + 2 < obFrom ? "Skipped" : k + 2 === obFrom ? "Start here" : "";
    r.classList.toggle("sk", k + 2 < obFrom);
  });
  const sp = metroStopAt(obLine, obFrom)!;
  $("obonn").textContent = "Get on at " + sp.zh;
}
/* the first ticket (its markup is in index.html, tkFace in home.ts): to the station you get on at, on the line picked, at
   the pace picked */
function obTicket() {
  const n = obWords();
  const sp = metroStopAt(obLine, obFrom)!;
  const box = $("obtk");
  /* setting up again while riding a deck of your own: it has no station here */
  box.classList.toggle("hid", !!obOwn && !obSet.has("line"));
  const t = box.querySelector<HTMLElement>(".tk")!;
  setLine(t, obLine);
  tkFace(t, obLine, obFrom > 1 ? metroStopAt(obLine, obFrom - 1) : null, sp);
  const put = (c: string, x: string) => t.querySelector(c)!.textContent = x;
  put(".tk-ls small", "Lesson " + sp.no);
  put(".tk-lt", sp.title || "");
  t.querySelector<HTMLElement>(".tk-lt")!.lang = "zh-TW";
  t.querySelector(".tk-ls")!.classList.toggle("hid", !sp.title);
  put(".tk-ws", n + " new");
  t.querySelector(".tk-min")!.innerHTML = "<b>" + n + "</b><small>min</small>";
}

/* own decks locked (OWN_DECKS, core.ts): the places that offer one say it is coming later */
if (!OWN_DECKS) {
  const add = $("new");
  add.setAttribute("aria-disabled", "true");
  add.querySelector(".lb-sq")!.innerHTML = ic("lock");
  add.querySelector("small")!.textContent = "Your own words: coming later";
  document.querySelector("#trlb .lb-key span")!.lastChild!.textContent = "Coming later";
  document.querySelector("#ob2 .ob-n")!.textContent = "Lines for your own Anki decks are coming later.";
  $("obown").textContent = "Skip for now";
}
