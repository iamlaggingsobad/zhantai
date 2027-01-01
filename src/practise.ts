/* ---------- Practise: everything that isn't today's ride ----------
   One tab (filbert's pick, 2027-01-01) for the drills, what the lessons have beside what a day needs, and things to look up:
   - one pick, with the reason for it. Home offers the same one once the day is done (prHome);
   - words: the drills, over the words met so far, one lesson's, or the whole book's (filbert, 2027-01-02: anyone can practise any
     word from the start). A word not met yet stays new: no card, no new word of the day, nothing ticked (Sess.free);
   - from your lessons: extra questions, and short reads (culture, Taiwan's own words, the map);
   - look up: grammar, tones and pinyin, how characters are built, the book's pages.
   Every lesson's things are here from the start (filbert, 2027-01-02). Only those of a part reached are called New or offered
   as the pick. An extra is also where the book has it: at its station (lpExtras) and after its part in the lesson's stops (lsRoute). It opens on the
   lesson's screen, alone (ls.solo in lesson-steps.ts). Nothing here changes what a lesson has done: questions are
   kept as the lesson keeps them, and a read is only ticked on this device (xtSeen). */

type PrKind = "more" | "read" | "gram" | "tone" | "char";
type PrView = "" | PrKind;
type PrDrill = "weak" | "listen" | "tone" | "write" | "sent" | "blank" | "mw" | "cards";
/** one thing of a lesson. key: which step or set of its part (soloCuts); d: a line about it; fresh: not done or read yet */
interface PrItem { kind: PrKind; g: string; id: string; key: string; t: string; d: string; fresh: boolean; /** its part was reached: only those are called New or offered */ met: boolean; /** the part it follows */ part: string }
interface PrBook {
  d: Deck;
  /** the words met, by their place in the book */
  met: number[];
  /** the last lesson a word was met in */
  upTo: string;
  weak: number;
  /** words missed for their tones */
  tones: number;
  /** newest lesson first */
  items: PrItem[];
  /** the lessons its words are from */
  gs: string[];
  /** the last lesson begun, else the first, for the book's pages */
  at: string;
  /** a lesson couldn't be loaded */
  miss: boolean;
}
interface PrPick { k: string; zh: string; t: string; d: string; go: () => void }

/** the open list, and the book shown: picked here, else the one ridden */
let prView: PrView = "";
let prDid = "";
let prNow: PrBook | null = null;
let prN = 0;
/** how far down the tab was when a list was opened */
let prAt = 0;
/** the drill started last and its words, for Again */
let prLast: PrDrill = "listen";
let prLastSc = "met";

const prSee = (it: { g: string; id: string; key: string }) => LS.set("xtSeen", JSON.stringify({ ...lsMap("xtSeen"), [`${it.g}|${it.id}|${it.key}`]: 1 }));

/* ---------- what there is ---------- */
/** the lessons' own text, as it came last */
const prText = new Map<string, Lesson>();
async function prLesson(g: string): Promise<Lesson | null> {
  const [, b, n] = /^B(\d+)L(\d+)$/.exec(g)!;
  const vol = `b${+b}m`;
  const key = g + bpVols()[vol]?.rev;
  const had = prText.get(key);
  if (had) {
    return had;
  }
  try {
    const l = JSON.parse(await (await lsPage(vol, +n)).text()) as Lesson;
    prText.set(key, l);
    return l;
  }
  catch (e) {
    return null;
  }
}
/** what a lesson has for this tab. all: a later one was begun, so its parts count as reached */
function prItems(g: string, l: Lesson, all: boolean): PrItem[] {
  const out: PrItem[] = [];
  const parts = lsFit(l).parts;
  for (const i of lsOrder(parts)) {
    const p = parts[i];
    const met = all || lsPartDone(p);
    const add = (kind: PrKind, key: string, t: string, d: string, fresh = false) => out.push({ kind, g, id: p.id, key, t, d, fresh, met, part: p.en });
    (p.sets || []).forEach((s, k) => {
      if (s.opt) {
        const ok = lsOkSet(s);
        add("more", "o" + k, s.en, ok && ok < s.items.length ? `${ok} of ${s.items.length} done` : plural(s.items.length, "question"), ok < s.items.length);
      } else if (/\.g$/.test(p.id) && (s.text || s.ex)) {
        add("gram", "r" + k, s.en, s.zh ? lsPlain(s.zh) : "");
      }
    });
    for (const c of p.cards || []) {
      if (XC_OUT.has(c.sub)) {
        add("read", "x" + c.id, c.t, c.sub, !lsMap("xtSeen")[`${g}|${p.id}|x${c.id}`]);
      }
    }
    const tone = toneFor(p);
    if (tone) {
      add("tone", "tone", tone.t, tone.sp ? "How pinyin is spelled" : "How it is said");
    }
    const char = partCard(p);
    if (char) {
      add("char", "char", char.t, partSub(char));
    }
  }
  return out;
}
/** what a lesson has beside a day's work, in the book's order: also at its station, and after its part in the lesson's own stops */
const PR_XT: PrKind[] = ["more", "read", "char"];
/** those of one stop of the line, half a lesson where it is two */
function prHere(g: string, l: Lesson, all: boolean, half?: 1 | 2): PrItem[] {
  const has = half ? prItems(g, lsFit(l, half), all) : null;
  return prItems(g, l, all).filter(x => PR_XT.includes(x.kind) && (!has || has.some(y => y.id === x.id && y.t === x.t)));
}
/** every: all the book's lessons, as the tab lists them; else up to the last one begun, enough for a pick (Home) */
async function prBook(d: Deck, p: Prog, every = true): Promise<PrBook> {
  const had = new Set<number>();
  const tones = new Set<number>();
  for (const R of [p.c || {}, ...Object.entries(p.m || {}).filter(([m]) => !m.startsWith("s:")).map(x => x[1])]) {
    for (const i in R) {
      if (R[i] && d.cards[+i]) {
        had.add(+i);
        if (R[i].tw) {
          tones.add(+i);
        }
      }
    }
  }
  const met = [...had];
  const m = rideMode(d);
  const weak = d.cards.filter((c, i) => usable(c, m, false) && wordOn(c, m, false, false) && isWeak(getRec(p, m, i))).length;
  const gs = deckGroups(d).filter((g): g is string => lsHas(g));
  const at = gs.findLastIndex(rideBegun);
  const ls_ = await Promise.all((every ? gs : gs.slice(0, at + 1)).map(prLesson));
  // the lesson you are on first, then the ones after it, then those behind you, the nearest first
  const from = Math.max(at, 0);
  const per = ls_.map((l, i) => l ? prItems(gs[i], l, i < at) : []);
  return {
    d, met, weak, tones: tones.size, upTo: met.reduce((a, i) => (d.cards[i].g || "") > a ? d.cards[i].g! : a, ""),
    items: [...per.slice(from), ...per.slice(0, from).reverse()].flat(),
    gs: deckGroups(d) as string[], at: gs[at] || gs[0] || "", miss: ls_.includes(null),
  };
}

/* ---------- the drills ---------- */
/** which words the drills take: "met", "all" (the whole book) or a lesson. The one picked last for this book; without one, the words
    met, and for someone new those of the lesson they start at */
function prScope(b: PrBook): string {
  const s = String(lsMap("prW")[b.d.id] || "");
  return s === "all" || b.gs.includes(s) || s === "met" && b.met.length ? s : b.met.length ? "met" : startOf(b.d) || "all";
}
/** their places in the book */
const prWordsOf = (b: PrBook, sc: string) => sc === "met" ? b.met : b.d.cards.flatMap((c, i) => sc === "all" || c.g === sc ? [i] : []);
/** only: for Listening and Flashcards, the words met and no new ones. any: words not met too, picked by lesson */
const PR_DRILLS: Record<PrDrill, { zh: string; t: string; d: string; only?: 1; go: (ix: number[], any: boolean) => unknown }> = {
  weak: { zh: "弱", t: "Weak spots", d: "the words you miss most", go: () => lpLineRide(() => start(true)) },
  listen: { zh: "耳", t: "Listening", d: "hear it, type it", only: 1, go: () => practise("ao") },
  tone: { zh: "調", t: "Tone drill", d: "pick the tones", go: ix => tnStart(undefined, [], new Set(ix)) },
  write: { zh: "寫", t: "Writing", d: "stroke by stroke", go: (ix, any) => skStart(any ? ix : undefined) },
  sent: { zh: "句", t: "Sentences", d: "type the examples", go: () => practise("sm") },
  blank: { zh: "空", t: "Fill the blank", d: "one word is missing", go: () => practise("cl") },
  mw: { zh: "量", t: "Measure words", d: "which one fits", go: () => mwStart() },
  cards: { zh: "卡", t: "Flashcards", d: "flip and rate", only: 1, go: () => flashcards() },
};
const prDrills = (b: PrBook, sc = "met") => (Object.keys(PR_DRILLS) as PrDrill[]).filter(k => k === "weak" ? sc === "met" && b.weak > 0 : k !== "mw" || mwHas(b.d));

/** sc: its words (prScope). The pick and Home's are about the words met */
async function prStart(k: PrDrill, sc = "met") {
  const b = prNow;
  if (!b) {
    return;
  }
  prLast = k;
  prLastSc = sc;
  prMark(k);
  // the day's ride is over, or waits on Home: this is no stop of it
  ride = null;
  await openDeck(b.d.id);
  fromPrac = true;
  const any = sc !== "met";
  lr = any ? sc === "all" ? null : [sc, sc] : b.upTo && b.gs[0] ? [b.gs[0], b.upTo] : null;
  if (any) {
    freeStart = k === "listen" || k === "sent" || k === "cards";
  } else if (PR_DRILLS[k].only) {
    lsRet = "";
    lsWords = lsMet = new Set(b.met.map(i => b.d.cards[i].h));
  }
  await PR_DRILLS[k].go(prWordsOf(b, sc), any);
  if (cur_() === "dk") {
    // nothing to ask: it said why
    void prac("", true);
  }
}
const prAgain = () => void prStart(prLast, prLastSc);

/* ---------- one pick ---------- */
/** the picks started today, so the next one comes up */
function prDone(): string[] {
  const [d, ks] = LS.get("prD", "").split("|");
  return d === today() && ks ? ks.split(",") : [];
}
const prMark = (k: string) => LS.set("prD", today() + "|" + [...new Set([...prDone(), k])].join(","));
/** the thing worth doing now: what you miss comes first, then what the last lessons added, each day another of them; with none
    of these, the drills in turn. The same one all day, until it is started */
function prPick(b: PrBook): PrPick | null {
  const drill = (k: PrDrill, d: string): PrPick => ({ k, zh: PR_DRILLS[k].zh, t: PR_DRILLS[k].t, d, go: () => void prStart(k) });
  const why: PrPick[] = [];
  if (b.tones >= 3) {
    why.push(drill("tone", `You missed the tones of ${plural(b.tones, "word")}`));
  }
  for (const kind of ["more", "read"] as const) {
    const it = b.items.find(x => x.kind === kind && x.fresh && x.met);
    if (it) {
      why.push({ k: kind, zh: PR_LISTS[kind].zh, t: it.t, d: `${kind === "more" ? "Extra questions" : "A short read"} from Lesson ${lessonNum(it.g)}`, go: () => prOpen(it) });
    }
  }
  if (b.weak >= 5) {
    why.push(drill("weak", plural(b.weak, "word") + " you often miss"));
  }
  const ds = b.met.length < 4 ? [] : prDrills(b).filter(k => k !== "weak" && k !== "cards").map(k => drill(k, PR_DRILLS[k].d[0].toUpperCase() + PR_DRILLS[k].d.slice(1)));
  const gone = prDone();
  const n = dayNo(today());
  const turn = (xs: PrPick[]) => xs.length ? [...xs.slice(n % xs.length), ...xs.slice(0, n % xs.length)].find(x => !gone.includes(x.k)) : undefined;
  return turn(why) || turn(ds) || null;
}

/* ---------- drawing ---------- */
const PR_LISTS: Record<PrKind, { zh: string; t: string; tzh: string }> = {
  more: { zh: "題", t: "Extra questions", tzh: "練習題" },
  read: { zh: "文", t: "Short reads", tzh: "短文" },
  gram: { zh: "法", t: "Grammar", tzh: "語法" },
  tone: { zh: "音", t: "Tones and pinyin", tzh: "發音" },
  char: { zh: "部", t: "Characters", tzh: "漢字" },
};
function prRow(zh: string, t: string, d: string, go: () => void, tag = "", more = false): HTMLElement {
  const z = lsZhText(zh);
  z.className = "lp-zi";
  z.setAttribute("aria-hidden", "true");
  const b = lsBtn("lp-row", "", go);
  b.append(z, lsEl("span", "lp-tx", lsEl("b", "", ...zhRuns(t)), ...(d ? [lsEl("small", "", ...zhRuns(d))] : [])));
  if (tag) {
    b.append(lsEl("span", "pr-n", tag));
  }
  if (more) {
    b.insertAdjacentHTML("beforeend", ic("chev"));
  }
  return b;
}
/** one thing of a lesson: new, or ticked; one to look up is neither */
function prItem(it: PrItem, d: string, go: () => void): HTMLElement {
  const tick = it.kind === "more" || it.kind === "read";
  const r = prRow(PR_LISTS[it.kind].zh, it.t, d, go, tick && it.fresh && it.met ? "New" : "", !tick || it.fresh);
  if (tick && !it.fresh) {
    r.append(Object.assign(lsEl("span", "pr-ok"), { innerHTML: ic("check"), role: "img", ariaLabel: "Done" }));
  }
  return r;
}
function prCard(zh: string, t: string, side: string, cls: string, ...rows: (HTMLElement | null)[]): HTMLElement {
  return lsEl("section", "lp-crd " + cls, lsEl("h2", "", ...(zh ? [lsZhText(zh), " "] : []), t, ...(side ? [lsEl("small", "", side)] : [])), ...rows.filter(x => !!x));
}
function prOpen(it: PrItem, did = prNow!.d.id) {
  ride = null;
  prMark(it.kind);
  void openLesson(it.g, did, undefined, undefined, { id: it.id, key: it.key, kind: it.kind });
}

/** the tab, or one of its lists. back: from something opened over it, so it stays where it was left */
async function prac(v: PrView = "", back = false) {
  const was = prView;
  const open = cur_() === "prac";
  if (open && v && !was) {
    prAt = scrollY;
  }
  prView = v;
  fromPrac = false;
  show_("prac", back);
  const run = ++prN;
  $("prbk").classList.toggle("hid", !v);
  const h = v ? PR_LISTS[v] : null;
  $("prh").replaceChildren((h ? h.t : "Practise") + " ", Object.assign(lsEl("span", "tzh", h ? h.tzh : "練習"), { lang: "zh-TW" }));
  if (!back || !prNow) {
    $("prm").replaceChildren();
  }
  const ds = await dbAll("decks");
  const id = [prDid, LS.get("lastDeck", "")].find(x => ds.some(d => d.id === x)) || ds[0]?.id;
  const d = ds.find(x => x.id === id);
  const b = d ? await prBook(d, (await dbGet("prog", d.id)) || { id: d.id, c: {} }) : null;
  if (run !== prN) {
    // drawn again meanwhile
    return;
  }
  prNow = b;
  if (!b) {
    $("prm").replaceChildren(prCard("", "No book yet", "", "pr-one", lsEl("p", "", "Pick a book on Trip. What you learn there can be practised here."), lsBtn("btn", "Choose a line", () => void trip())));
    return;
  }
  setLine($("prac"), lineOf(b.d, ds));
  $("prm").className = "pr" + (v ? " pr-l" : "");
  $("prm").replaceChildren(...(v ? prList(b, v) : prMain(b, ds)));
  if (open && v !== was) {
    scrollTo(0, v ? 0 : prAt);
  } else if (back) {
    scrollTo(0, scrAt.prac || 0);
  }
}
function prMain(b: PrBook, ds: Deck[]): HTMLElement[] {
  const pick = prPick(b);
  const col = (...xs: (HTMLElement | null)[]) => xs.some(x => x) ? [lsEl("div", "pr-c", ...xs.filter(x => !!x))] : [];
  const of = (k: PrKind) => b.items.filter(x => x.kind === k);
  const list = (k: PrKind, d: string) => {
    const n = of(k);
    const fresh = n.filter(x => x.fresh && x.met).length;
    return n.length ? prRow(PR_LISTS[k].zh, PR_LISTS[k].t, d, () => void prac(k), fresh ? fresh + " new" : "", true) : null;
  };
  const one = pick ? prCard("", "Good for you now", "", "pr-one", prRow(pick.zh, pick.t, pick.d, pick.go), lsBtn("btn", "Start", pick.go)) : null;
  const less = [list("more", plural(of("more").length, "set")), list("read", "Culture and life in Taiwan")];
  const look = [
    list("gram", plural(of("gram").length, "point")), list("tone", plural(of("tone").length, "rule")), list("char", "Strokes, parts and radicals"),
    b.at && bpHas(b.at) ? prRow("書", "Book pages", "Textbook and workbook", () => openPages(b.at), "", true) : null,
  ];
  const top = ds.length > 1 ? prBooks(ds, b.d.id) : null;
  return [
    ...(top ? [top] : []),
    ...col(one, less.some(x => x) ? prCard("課文", "From your lessons", "", "", ...less) : null, prMiss(b)),
    ...col(prWords(b)),
    ...(look.some(x => x) ? [...col(prCard("查", "Look up", "", "", ...look))] : []),
  ];
}
/** the drills, and which words they ask */
function prWords(b: PrBook): HTMLElement {
  const sc = prScope(b);
  const s = document.createElement("select");
  s.id = "prwords";
  const add = (t: string, v: string) => s.add(new Option(`${t} (${prWordsOf(b, v).length})`, v, false, v === sc));
  if (b.met.length) {
    add("Words met", "met");
  }
  add("Whole book", "all");
  b.gs.forEach(g => add(lessonName(g, b.d) || g, g));
  const from = lsEl("label", "pr-b", lsEl("span", "", "From"), s);
  (from as HTMLLabelElement).htmlFor = s.id;
  const card = prCard("單字", "Words", "", "pr-w", from, sc === "met" ? null : lsEl("p", "pr-p", "Words you haven’t met stay new, and no lesson is ticked off."),
    ...prDrills(b, sc).map(k => prRow(PR_DRILLS[k].zh, PR_DRILLS[k].t, k === "weak" ? plural(b.weak, "word") : PR_DRILLS[k].d, () => void prStart(k, sc))));
  s.onchange = () => {
    LS.set("prW", JSON.stringify({ ...lsMap("prW"), [b.d.id]: s.value }));
    card.replaceWith(prWords(b));
    document.getElementById("prwords")?.focus();
  };
  return card;
}
const prMiss = (b: PrBook) => b.miss ? lsEl("p", "pr-p", "Some lessons aren’t on this device yet. They show up here when you’re online.") : null;
/** which book, when there are more */
function prBooks(ds: Deck[], id: string): HTMLElement {
  const s = document.createElement("select");
  s.id = "prbook";
  ds.forEach(d => s.add(new Option(prettyDeck(d.name), d.id, false, d.id === id)));
  s.onchange = () => {
    prDid = s.value;
    void prac();
  };
  const l = lsEl("label", "pr-b", lsEl("span", "", "Book"), s);
  (l as HTMLLabelElement).htmlFor = s.id;
  return l;
}
/** a list, by lesson */
function prList(b: PrBook, v: PrKind): HTMLElement[] {
  const all = b.items.filter(x => x.kind === v);
  const gs = [...new Set(all.map(x => x.g))];
  return [...gs.map(g => {
    const n = lessonNum(g);
    const title = METRO_BOOKS[+g.slice(1, g.indexOf("L")) - 1]?.titles[n - 1] || "";
    return prCard(title, "Lesson " + n, "", "", ...all.filter(x => x.g === g).map(it => prItem(it, it.d, () => prOpen(it))));
  }), ...[prMiss(b)].filter(x => !!x)];
}
$("prbk").onclick = () => void prac();

/* ---------- Home, once the day is done ---------- */
/** the same pick as a dashed stop after the last one: there for who wants it, never asked for. still: Home wasn't drawn again */
async function prHome(d: Deck, p: Prog, still: () => boolean) {
  const b = await prBook(d, p, false);
  const pick = prPick(b);
  if (!pick || !still()) {
    return;
  }
  prDid = "";
  prNow = b;
  const sign = lsEl("span", "rl-d");
  sign.innerHTML = ic("plus");
  sign.setAttribute("aria-hidden", "true");
  const go = lsBtn("", "", pick.go);
  go.id = "tdpr";
  go.append(sign, lsEl("span", "rl-t", lsEl("b", "", lsZhText("順路"), " ", ...zhRuns(pick.t)), lsEl("small", "", "An extra, only if you like")), lsEl("span", "rl-m", "Start"));
  $("today").prepend(lsEl("ol", "rl pr-hm", lsEl("li", "rl-s rl-rv", go)));
}
