/* LearnTW · Stamps and the Stamps tab */

/* ================= stamps 集章 ================= */
const ZN = "〇一二三四五六七八九";
const zhNum = (n: number) => n <= 0 ? "〇" : n < 10 ? ZN[n] : n === 10 ? "十" : n < 20 ? "十" + ZN[n - 10] : n < 100 ? ZN[Math.floor(n / 10)] + "十" + (n % 10 ? ZN[n % 10] : "") : String(n);
const hashRot = (id: string) => {
  let h = 0;
  for (const ch of id) {
    h = (h * 31 + ch.charCodeAt(0)) | 0;
  }
  return Math.abs(h) % 15 - 7;
};

/** a stamp in the stamp book. grp: its page; prog: l of n done so far */
interface Stamp {
  id: string;
  label: string;
  ok: boolean;
  /** a milestone's or a whole book's: its drawing (own-stamps.ts), its ink, and its blank's shape (none: its line's) with what stands in it */
  art?: string;
  ink?: string;
  shape?: string;
  big?: string;
  date?: string;
  rot?: number;
  grp?: string;
  hint?: string;
  prog?: { l: number; n: number };
  /** its deck, and the line that rides */
  dk?: Deck;
  li?: number;
  /** the lesson's number */
  num?: number;
  /** a station of a book that fills its line: its code (R25) and what it is */
  code?: string;
  plan?: StopPlan;
  /** its lesson, "B1L05"; none at a review */
  g?: string;
}

/** what the home screen has already read, so the stamp book doesn't read it again */
interface StampPre {
  m: Record<string, LogDay>;
  ds: Deck[];
  P?: Map<string, Prog>;
}

/* the stamp grain (canvas MT18, C "very subtle"): sixty tiny holes in the ink, as if the paper took the ink unevenly.
   The holes are a mask, so whatever is under the stamp shows through. The same stamp always gets the same holes. */
function grainSeed(t: string) {
  let h = 2166136261;
  for (let i = 0; i < t.length; i++) {
    h ^= t.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
/** the holes as circles in a box of size `box`: inside a circle of r 47/96 of it (round), or 3/96 in from its edges */
function grainDots(seed: string, box: number, round: boolean) {
  let a = grainSeed(seed);
  const rnd = () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const k = box / 96;
  let o = "";
  let n = 0;
  while (n < 60) {
    const x = rnd() * 96;
    const y = rnd() * 96;
    const r = .35 + rnd() * .45;
    if (round ? Math.hypot(x - 48, y - 48) >= 47 : (x < 3 || x > 93 || y < 3 || y > 93)) {
      continue;
    }
    o += `<circle cx="${(x * k).toFixed(1)}" cy="${(y * k).toFixed(1)}" r="${(r * k).toFixed(2)}"/>`;
    n++;
  }
  return o;
}
/** a mask with the grain's holes, for an SVG of size `box`; use it as mask="url(#id)". over: how far past the box it lets ink through */
const grainMask = (id: string, seed: string, box: number, round: boolean, over = 0) => `<mask id="${id}" maskUnits="userSpaceOnUse" x="${-over}" y="${-over}" width="${box + 2 * over}" height="${box + 2 * over}"><rect x="${-over}" y="${-over}" width="${box + 2 * over}" height="${box + 2 * over}" fill="#fff"/><g fill="#000">${grainDots(seed, box, round)}</g></mask>`;

/** a line's stamp ink: its colour, a deeper shade for the two yellow lines on white paper (--l4-st, --l5-st) */
const lineInk = (li: number) => "var(--l" + (li + 1) + "-st, var(--l" + (li + 1) + "))";
/** a station counts as stamped once earned, and stays stamped (the Stamps tab, Trip, Today, the line page and the finish
    screen all count the same way): its words are learned now, or its stamp was given before */
const stamped = (o: { ok: boolean; id: string }, got: Record<string, string>) => o.ok || !!got[o.id];
/** stamp id → the day it was earned */
const stampsGot = (): Record<string, string> => {
  try {
    return JSON.parse(LS.get("stamps", "{}")) || {};
  }
  catch (e) {
    return {};
  }
};

function bestStreak(m: Record<string, LogDay>) {
  const S = dayNos(m);
  let best = 0;
  for (const t of S) {
    if (!S.has(t + 1)) {
      best = Math.max(best, streakTo(S, t));
    }
  }
  return best;
}

function learnedSet(p: Pick<Prog, "c" | "m">, from = 2) {
  const S = new Set<number>();
  const add = (R: RecMap | undefined) => {
    for (const i in R || {}) {
      if ((R![i].b || 0) >= from) {
        S.add(+i);
      }
    }
  };
  add(p.c);
  for (const k in p.m || {}) {
    if (!k.startsWith("s:")) {
      add(p.m![k]);
    }
  }
  return S;
}

function lessonStamps(d: Deck, p: Pick<Prog, "c" | "m">) {
  const L = learnedSet(p);
  const gs: Record<string, { n: number; l: number }> = {};
  d.cards.forEach((k, i) => {
    if (!k.g) {
      return;
    }
    gs[k.g] ||= { n: 0, l: 0 };
    gs[k.g].n++;
    if (L.has(i)) {
      gs[k.g].l++;
    }
  });
  const books = new Set(Object.keys(gs).map(g => (/^B(\d+)/.exec(g) || [0, ""])[1]));
  return Object.keys(gs).sort().map(g => {
    const ln = +(/L(\d+)/.exec(g) || [0, 0])[1];
    const bk = (/^B(\d+)/.exec(g) || [0, ""])[1];
    const x = gs[g];
    return { id: "L:" + d.name + ":" + g, label: (books.size > 1 ? "Book " + bk + " · " : "") + "Lesson " + ln, ok: x.n > 0 && x.l >= x.n, prog: x, num: ln, g };
  });
}

/** a deck's stops in ride order. A book that fills its line (all six do): its lessons, the first half of a long lesson (its own
    stamp S:R21, earned with that half's words, or with the whole lesson), the reviews, the side trips and the book review
    (S:R25, earned on their own page). Any other deck: its lessons */
function lineStamps(d: Deck, p: Pick<Prog, "c" | "m">): (Stamp & { g: string })[] {
  return sbxTaken(lineStampsOf(d, p));
}
function lineStampsOf(d: Deck, p: Pick<Prog, "c" | "m">): (Stamp & { g: string })[] {
  const ls: (Stamp & { g: string })[] = lessonStamps(d, p);
  const li = acicc(d);
  if (li < 0 || !METRO_BOOKS[li]?.stops) {
    return ls;
  }
  const L = learnedSet(p);
  const got = stampsGot();
  // lessons whose every part is done (ride.ts): stamped too, before every word is learned
  const fin = lsMap("lsFin");
  const out: (Stamp & { g: string })[] = [];
  for (const { code, st, plan } of lineStops(li)) {
    if (!plan) {
      continue;
    }
    const id = "S:" + code;
    if (plan.k !== "les") {
      if (!(plan.k === "book" ? ls.length >= plan.b : !plan.b ? ls.length : ls.some(x => x.num! >= plan.a && x.num! <= plan.b))) {
        // a deck without those lessons has nothing to review
        continue;
      }
      const k = stopKind(plan);
      out.push({ id, code, plan, g: "", label: METRO_STATIONS[st].zh, ok: false, hint: k.en + " · " + stopSpan(plan) });
      continue;
    }
    const o = ls.find(x => x.num === plan.a);
    if (!o) {
      continue;
    }
    const part = stopCards(d, o.g, plan);
    const l = part.filter(i => L.has(i)).length;
    if (plan.half === 1) {
      out.push({ ...o, id, code, plan, ok: o.ok || !!got[o.id] || !!fin[o.g + "1"] || (part.length > 0 && l >= part.length), prog: { n: part.length, l } });
    } else {
      out.push({ ...o, ok: o.ok || !!fin[o.g + (plan.half || "")], code, plan, prog: plan.half ? { n: part.length, l } : o.prog });
    }
  }
  return out;
}
/** the words of a stop, as places in the deck: all of its lesson's, or those of the half of it that is this stop */
function stopCards(d: Deck, g: string, plan?: StopPlan): number[] {
  const mine = d.cards.flatMap((c, i) => c.g === g ? [i] : []);
  if (!plan?.half) {
    return mine;
  }
  const w = Math.min(lineStops(acicc(d)).find(x => x.plan?.half === 1 && x.lesson === plan.a)!.plan!.w!, Math.ceil(mine.length * .6));
  return plan.half === 1 ? mine.slice(0, w) : mine.slice(w);
}
/** a stop's station: by its own code when it has one, else its lesson's */
const stampStop = (d: Deck | null | undefined, o: Stamp) => o.code ? stopAtCode(acicc(d!), o.code) : deckStop(d, o.g || o.id.split(":").pop());
/** the next stop to stamp: the next lesson, and once those are done the first review left (a side trip is never next) */
const nextStop = <T extends Stamp>(ls: T[], done: (o: T) => boolean): T | undefined => ls.find(o => (!o.plan || o.plan.k === "les") && !done(o)) || ls.find(o => o.plan?.k !== "side" && !done(o));

async function stampCatalog(pre?: StampPre) {
  const m = pre && pre.m || await logs();
  const ds = pre && pre.ds || await dbAll("decks");
  const got = stampsGot();
  const out: Stamp[] = [];
  const total = Object.values(m).reduce((a, x) => a + (x.n || 0), 0);
  const bs = Math.max(bestStreak(m), streak(m));
  const add = (grp: string, o: Stamp) => {
    o.grp = grp;
    // a milestone leans a little, a whole book stands straight
    o.rot = o.id.startsWith("D:") ? 0 : o.art ? Math.trunc(hashRot(o.id) / 2) : hashRot(o.id);
    out.push(o);
  };
  /* streaks in blue, answers in green, a perfect session in the seals' red */
  add("Milestones", { id: "first", art: "first", shape: "round", ink: "var(--ink)", label: "First session", ok: total > 0 });
  [3, 7, 14, 30, 100, 365].forEach(n => add("Milestones", { id: "streak:" + n, art: "streak-" + n, shape: "square", ink: "var(--l3-tx)", big: String(n), label: n + "-day streak", ok: bs >= n, prog: { l: Math.min(bs, n), n } }));
  [100, 500, 1000, 5000, 10000].forEach(n => add("Milestones", { id: "ans:" + n, art: "ans-" + n, shape: "burst", ink: "var(--l2-tx)", big: n.toLocaleString("en"), label: n.toLocaleString("en") + " answers", ok: total >= n, prog: { l: Math.min(total, n), n } }));
  add("Milestones", { id: "perfect", art: "perfect", shape: "round", ink: "var(--seal)", big: "滿分", label: "Perfect session", ok: !!got.perfect, hint: "10+ cards, all right first try" });
  add("Milestones", { id: "tone", art: "tone", shape: "round", ink: "var(--gold)", big: "聲調", label: "Perfect tone drill", ok: !!got.tone, hint: "15 of 15 in the tone drill" });
  for (const d of ds.slice().sort((a, b) => a.name.localeCompare(b.name))) {
    const p = (pre && pre.P && pre.P.get(d.id)) || (await dbGet("prog", d.id)) || { c: {} };
    const li = deckLines.get(d.id) ?? lineOf(d, ds);
    lineStamps(d, p).forEach(o => add(d.name, { ...o, dk: d, li }));
    // every word of it learned: a book has its own stamp, a deck you added the one they all share
    const all = d.cards.length;
    const l = learnedSet(p).size;
    const bk = acicc(d);
    add(d.name, {
      id: "D:" + d.name, dk: d, li, ink: lineInk(li), ok: all > 0 && l >= all, prog: { n: all, l },
      ...(bk >= 0 ? { art: "book-" + (bk + 1), big: "第" + zhNum(bk + 1) + "冊", label: "Book " + (bk + 1) + " complete" } : { art: "deck", shape: "round", big: "終點", label: "Deck complete" }),
    });
  }
  out.forEach(o => {
    o.date = got[o.id] || "";
  });
  return sbxTaken(out);
}

/* record newly earned stamps; returns the new ones */

async function checkStamps(pre?: StampPre) {
  const cat = await stampCatalog(pre);
  const got = stampsGot();
  const nw: Stamp[] = [];
  let old = false;
  for (const o of cat) {
    if (o.ok && !got[o.id]) {
      // the first half of a lesson stamped before it had two stops: the same day, and not news
      const was = o.plan?.half === 1 ? got["L:" + o.grp + ":" + o.g] : undefined;
      got[o.id] = was || today();
      o.date = got[o.id];
      if (was) {
        old = true;
      } else {
        nw.push(o);
      }
    }
  }
  if (nw.length || old) {
    LS.set("stamps", JSON.stringify(got));
    LS.set("lastEdit", String(Date.now()));
  }
  return nw;
}

function award(id: string) {
  const g = stampsGot();
  if (g[id]) {
    return false;
  }
  g[id] = today();
  LS.set("stamps", JSON.stringify(g));
  LS.set("lastEdit", String(Date.now()));
  return true;
}
const buzz = (p: number | number[]) => {
  try {
    navigator.vibrate && navigator.vibrate(p);
  }
  catch (e) {
  }
};

/* ---------- the Stamps tab 紀念章: a stamp book 集章冊 (A, 2026-12-28) ----------
   A real book: its cloth cover shut the first time, then the latest stamps and the contents, then the lines' pages one
   after the other, turned like paper (page-turn.ts). It is as big on every page. A bookmark for the contents, each of the
   six lines, your own decks' lines and the milestones sticks out at the top. A phone shows a page of six stamps, a
   computer two pages of nine side by side. A line shows every one of its stations (lineStops: 136 over the
   six lines), in ride order, also before its book is added; a station with no lesson yet stays an empty frame. A station's
   stamp is its real stamp (stamp-art.ts), and its line's own frame with its code while that isn't on the device, with the red 滿分 seal when a ride on it got every word right (stamp id
   "M:<book>:<lesson>"). A line ends with a page of its own for the stamp of its whole book. A station not stamped yet is a blank frame in its line's own shape with its code (R15). Nothing
   earned at all: the empty book, with a way to the first station. */
const fmtShort = (k: string | undefined) => k ? new Date(k + "T12:00:00").toLocaleDateString("en", { month: "short", day: "numeric" }) : "";
/** a milestone's day, which may be years back */
const fmtDay = (k: string | undefined) => k ? new Date(k + "T12:00:00").toLocaleDateString("en", { month: "short", day: "numeric", year: "numeric" }) : "";

/* the blank frame of a station not stamped yet: a shape for each line, as big as its stamps (82 of the 96 box) */
const BK_FRAMES = [
  '<circle cx="48" cy="48" r="41"/>',
  '<ellipse cx="48" cy="48" rx="47" ry="33"/>',
  '<path d="M25 11H71L95 48 71 85H25L1 48Z"/>',
  '<rect x="10" y="11" width="76" height="74" rx="8"/>',
  '<circle cx="48" cy="48" r="41"/><circle cx="48" cy="48" r="36"/>',
  '<rect x="18" y="3" width="60" height="90" rx="5"/>',
];
/** a station's stamp while its real one isn't on this device (a deck you added has none): the line's frame in its ink, with its code */
const waitStamp = (li: number, ink: string, code: string, rot = 0) => `<svg class="st st-wait" viewBox="0 0 96 96" aria-hidden="true"><g transform="rotate(${rot} 48 48)"><g style="stroke:${ink};fill:color-mix(in srgb,${ink} 10%,transparent)">${BK_FRAMES[li] || BK_FRAMES[0]}</g><text x="48" y="54" text-anchor="middle" style="fill:${ink}">${escH(code)}</text></g></svg>`;
const bkFrame = (li: number) => `<svg viewBox="0 0 96 96" aria-hidden="true">${BK_FRAMES[li] || BK_FRAMES[0]}</svg><span></span>`;

/* one cell of a page. o: the stamp; li: its line (stations only); got: the days stamps were earned */
function bkCell(o: Stamp, li: number | null, got: Record<string, string>, i: number, next = false, dk?: Deck) {
  const d = document.createElement("div");
  d.dataset.id = o.id;
  const own = !!got[o.id] || o.ok;
  const station = li != null && isStop(o);
  // a station on the map goes by its name (淡水), with "Next stop" under the next one and "Lesson N" under the rest
  const sp = !station ? null : o.id.startsWith("S:") && !o.code ? stopAtCode(li!, o.id.slice(2)) : stampStop(dk, o);
  d.className = "bkcell" + (own ? "" : " no") + (next ? (station ? " nx" : " mnx") : "");
  const name = sp ? sp.zh : station ? (o.label || "").replace(/^Book \d+ · /, "") : o.label;
  const seal = station && own && !!got["M:" + o.id.slice(2)];
  if (own) {
    d.innerHTML = '<span class="bk-im"></span>';
    const st = d.firstElementChild as HTMLElement;
    st.innerHTML = station ? artStamp(sp, li!, o.rot, o.num) : ownStamp(o.art!, o.ink!, o.rot);
    if (seal) {
      st.insertAdjacentHTML("beforeend", '<span class="bk-seal" aria-hidden="true"><span lang="zh-TW">滿</span><span lang="zh-TW">分</span></span>');
    }
  } else {
    d.innerHTML = station ? '<span class="bk-slot" aria-hidden="true"></span>' : '<span class="bk-im"></span>';
    if (station) {
      d.firstElementChild!.innerHTML = bkFrame(li!);
      d.querySelector(".bk-slot span")!.textContent = sp ? sp.code : pad2(o.num || i + 1);
    } else {
      d.firstElementChild!.innerHTML = ownSlot(o);
    }
  }
  d.insertAdjacentHTML("beforeend", "<b></b><small></small>");
  d.querySelector("b")!.textContent = name;
  const day = got[o.id] || o.date;
  d.querySelector("small")!.textContent = own ? (station ? fmtShort(day) + (seal ? " · " : "") : fmtDay(day)) : sp ? (next ? "Next stop" : o.num ? "Lesson " + o.num : o.hint || "No lesson yet") : (next && !station ? "Next · " : "") + (o.hint || (o.prog && (o.prog.l || next) ? o.prog.l.toLocaleString("en") + " of " + o.prog.n.toLocaleString("en") + (o.id.startsWith("streak") ? " days" : o.id.startsWith("ans") ? "" : station ? " learned" : " words learned") : station ? "" : "Not yet"));
  if (seal) {
    d.querySelector("small")!.append(zhSpan("滿分"));
  }
  d.setAttribute("role", "img");
  if (sp) {
    d.querySelector("b")!.lang = "zh-TW";
  }
  d.setAttribute("aria-label", (station ? (o.num ? "Station " + o.num : "Stop " + (sp ? sp.code : i + 1)) + ", " : "") + (sp ? sp.zh + " " + sp.en : name) + (own ? ": stamped " + (station ? fmtShort : fmtDay)(day) + (seal ? ", with the 滿分 seal" : "") : ": not yet" + (o.prog && o.prog.l ? ", " + o.prog.l + " of " + o.prog.n : "")));
  return d;
}

/** a station of a line: a lesson's stamp (L:<deck>:B1L05), or any other stop's (S:R22A) */
const isStop = (o: Stamp) => o.id.startsWith("L:") || o.id.startsWith("S:");

/** a group's stamps for its page: for a book, every station of its line in ride order (its lessons' stamps where it has
    them, an empty stop elsewhere), then the rest (the whole-book stamp); any other deck: as they are */
function lineSeq(items: Stamp[], d: Deck | undefined, li: number | null): Stamp[] {
  if (li == null || (d && acicc(d) < 0) || !lineStops(li).length) {
    return items;
  }
  const ls = items.filter(isStop);
  return [
    ...lineStops(li).map(p => ls.find(o => o.code ? o.code === p.code : p.lesson && o.num === p.lesson)
      || { id: "S:" + p.code, label: METRO_STATIONS[p.st].zh, ok: false, num: p.lesson || undefined } as Stamp),
    ...items.filter(o => !isStop(o)),
  ];
}

let bookFrom = "home";
/** where the book is open: "cover" (shut), "back" (shut, its back up), "contents", a deck's name, "line:N" for a line whose book isn't added, "Milestones".
    It stays there while the app is open; a new start finds the book shut */
let bkSel = "cover";
/** the page of that line (-1: the one with its next stop) */
let bkPage = 0;
/** show the book at bkSel and bkPage; dir: the way the page turns, 0 for a cut */
let bkPaint: (dir?: number) => void = () => {
};
/** the pages after or before, and what follows when a finger turned to them */
let bkNear: (dir: number) => TurnView | null = () => null;
let bkMoved: (dir: number) => void = () => {
};
let bkBook: ReturnType<typeof pageTurn> | undefined;
const bkWide = matchMedia("(min-width:1024px)");
/** stamps on show at once: a phone's page, or two pages of nine */
const perView = () => bkWide.matches ? 18 : 6;

interface BkTab { key: string; d?: Deck; li: number | null; items: Stamp[] }
/** the stamp of a line's whole book, on a page of its own after its stations */
const bkLast = (t: BkTab) => t.items.find(o => o.id.startsWith("D:"));
const bkRest = (t: BkTab) => t.items.filter(o => !o.id.startsWith("D:"));
/** how many times a tab's pages turn: its stamps' pages, then the whole book's, two at a time on a computer */
const bkViews = (t: BkTab) => bkWide.matches ? Math.ceil((Math.ceil(bkRest(t).length / 9) + (bkLast(t) ? 1 : 0)) / 2) : Math.ceil(bkRest(t).length / 6) + (bkLast(t) ? 1 : 0);
/** the view a stamp is on */
const bkAt = (t: BkTab, o: Stamp) => o === bkLast(t) ? bkViews(t) - 1 : Math.floor(bkRest(t).indexOf(o) / perView());

/** the book's stamps, tab by tab; gives the covers they have earned */
async function bookFacts() {
  const ds = await dbAll("decks");
  ds.forEach(d => deckLines.has(d.id) || deckLines.set(d.id, lineOf(d, ds)));
  const cat = await stampCatalog({ m: await logs(), ds });
  const got = stampsGot();
  const own = (o: Stamp) => !!got[o.id] || o.ok;
  const lineTab = (li: number, d?: Deck): BkTab => ({ key: d ? d.name : "line:" + li, d, li, items: lineSeq(d ? cat.filter(o => o.grp === d.name) : [], d, li) });
  /* the tabs: the six lines, with their book or without; your own decks' lines; milestones last */
  const mine = ds.filter(d => acicc(d) < 0).sort((a, b) => (deckLines.get(a.id) ?? 0) - (deckLines.get(b.id) ?? 0) || a.name.localeCompare(b.name));
  const tabs: BkTab[] = [
    ...METRO_BOOKS.map((_, li) => lineTab(li, ds.find(d => acicc(d) === li))),
    ...mine.map(d => lineTab(deckLines.get(d.id) ?? 0, d)),
    { key: "Milestones", li: null, items: cat.filter(o => o.grp === "Milestones") },
  ];
  /* a line counts its stations; the whole-book stamp is extra */
  const counted = (t: BkTab) => t.li == null ? t.items : t.items.filter(isStop);
  const any = cat.some(own);
  const stations = tabs.filter(t => t.li != null).flatMap(counted);
  /* a line is whole when every stop that has a lesson is stamped; the others can't be yet */
  const whole = tabs.slice(0, METRO_BOOKS.length).filter(t => {
    const xs = counted(t).filter(o => o.plan || o.id.startsWith("L:"));
    return xs.length > 0 && xs.every(own);
  });
  coverCheck({ st: stations.filter(own).length, line: whole.length });
  return { ds, cat, got, own, tabs, counted, any, stations };
}

/* target: the line to open at (a book's name, "line:N" or "Milestones"); none: where the book was left */
async function openBook(target?: string | null) {
  // painted again where it is (new stamp art): the same page stays
  const stay = !target || !$("book").classList.contains("hid") && target === bkSel;
  bookFrom = $("dk").classList.contains("hid") ? "home" : "dk";
  show_("book");
  /* a tab of its own: the back arrow only when it was opened from a line's page */
  $("bb").classList.toggle("hid", bookFrom !== "dk");
  const { ds, cat, got, own, tabs, counted, any, stations } = await bookFacts();
  const nSeal = stations.filter(o => own(o) && got["M:" + o.id.slice(2)]).length;
  $("bkn").innerHTML = "<b>" + stations.filter(own).length + "</b> of " + stations.length + " stamps" + (nSeal ? '<span> · ' + nSeal + ' with a <span lang="zh-TW">滿分</span> seal</span>' : "");
  $("bkx").classList.toggle("hid", any);
  /* no stamp yet: the empty book says it, so no "0 of N stamps" over it */
  [$("bkn"), $("bkw"), $("bkpg")].forEach(el => el.classList.toggle("hid", !any));
  if (!any) {
    bkSel = "cover";
    bkPaint = bkMoved = () => {
    };
    bkNear = () => null;
    paintBookEmpty(ds);
    return;
  }
  const isBook = (t: BkTab) => t.li != null && (!t.d || acicc(t.d) >= 0);
  /* a line by its Chinese name; your own deck by its name (two decks can share a colour) */
  const title = (t: BkTab, el: HTMLElement) => {
    el.textContent = t.li == null ? "Milestones" : isBook(t) ? OB_LINES[t.li].zh : prettyDeck(t.d!.name);
    if (isBook(t)) {
      el.lang = "zh-TW";
    }
  };
  const nameOf = (t: BkTab) => t.li == null ? "Milestones" : OB_LINES[t.li].en + ", " + (isBook(t) ? "Book " + (t.li + 1) : prettyDeck(t.d!.name));
  const square = (t: BkTab, el: HTMLElement) => {
    if (t.li == null) {
      el.textContent = "章";
      el.lang = "zh-TW";
    } else {
      ziSet(el, t.li);
    }
  };
  const colour = (t: BkTab, el: HTMLElement) => {
    el.classList.toggle("ms", t.li == null);
    if (t.li != null) {
      setLine(el, t.li);
    }
  };
  /* a line's stops, from the lesson its book is started at; a line whose book isn't here has all of them */
  const bkStops = (t: BkTab, done: (o: Stamp) => boolean) => {
    const ls = t.items.filter(o => isStop(o) && (o.plan || o.id.startsWith("L:")));
    return t.d ? startStops(t.d, ls, done) : ls;
  };
  /* the next stop of a line; of the milestones the one you're closest to (with none started, the first still to earn) */
  const near = (o: Stamp) => o.prog && o.prog.n ? o.prog.l / o.prog.n : 0;
  const nextOf = (t: BkTab) => t.li == null ? t.items.filter(o => !own(o)).sort((a, b) => near(b) - near(a))[0]
    : nextStop(bkStops(t, own), own);
  const go = (key: string) => {
    pull();
    const at = place();
    // the open bookmark again: back to the contents; there, the book shuts
    bkSel = key !== bkSel ? key : key === "contents" ? "cover" : "contents";
    bkPage = -1;
    const to = place();
    if (to !== at) {
      bkPaint(to > at ? 1 : -1);
    }
  };
  $("bkl").textContent = "";
  [null, ...tabs].forEach(t => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "bk-tab" + (t ? "" : " ix");
    b.dataset.g = t ? t.key : "contents";
    if (t) {
      colour(t, b);
      square(t, b);
    } else {
      b.textContent = "目";
      b.lang = "zh-TW";
    }
    b.title = t ? nameOf(t) : "Contents";
    b.setAttribute("aria-label", b.title);
    b.onclick = () => go(b.dataset.g!);
    $("bkl").appendChild(b);
  });
  /* pointed at or focused by keyboard, a row of the contents pulls up its bookmark */
  const pull = (key?: string) => $("bkl").querySelectorAll<HTMLElement>(".bk-tab").forEach(b => b.classList.toggle("pull", b.dataset.g === key));
  /* a page has its line's colour: two lines show at once while a page turns */
  const page = (t?: BkTab) => {
    const p = document.createElement("div");
    p.className = "bkp" + (t ? "" : " toc");
    if (t) {
      colour(t, p);
    }
    return p;
  };
  const grid = (items: HTMLElement[]) => {
    const g = document.createElement("div");
    g.className = "bkg";
    g.append(...items);
    return g;
  };
  /* the first page: the latest stamps of any line, newest first, and a row for each line */
  const contents = () => {
    const day = (o: Stamp) => got[o.id] || o.date || "";
    const late = cat.filter(o => own(o) && day(o)).sort((a, b) => day(b).localeCompare(day(a))).slice(0, bkWide.matches ? 4 : 3).map((o, i) => {
      const d = isStop(o) ? ds.find(x => x.name === o.grp) : undefined;
      return bkCell(o, d ? deckLines.get(d.id) ?? 0 : null, got, i, false, d);
    });
    const a = page(), b = page();
    a.innerHTML = "<h2>Latest stamps</h2>";
    a.append(grid(late));
    b.innerHTML = '<h2>Contents <span class="tzh" lang="zh-TW">目錄</span></h2>';
    tabs.forEach(t => {
      const xs = counted(t), n = xs.filter(own).length;
      const r = document.createElement("button");
      r.type = "button";
      r.className = "bk-tc";
      r.dataset.g = t.key;
      colour(t, r);
      r.innerHTML = '<span class="bk-sq" aria-hidden="true"></span><span class="bk-t"><b></b><small></small></span><span class="bk-n"></span>';
      square(t, r.querySelector(".bk-sq")!);
      title(t, r.querySelector(".bk-t b")!);
      r.querySelector("small")!.textContent = t.li == null ? "Streaks and answers" : isBook(t) ? "Book " + (t.li + 1) : OB_LINES[t.li].en;
      r.querySelector(".bk-n")!.textContent = n + "/" + xs.length;
      r.setAttribute("aria-label", nameOf(t) + ", " + n + " of " + xs.length + " stamps");
      r.onclick = () => go(t.key);
      r.onpointerenter = e => e.pointerType === "mouse" && pull(t.key);
      r.onfocus = () => r.matches(":focus-visible") && pull(t.key);
      r.onpointerleave = r.onblur = () => pull();
      b.append(r);
    });
    if (!bkWide.matches) {
      a.append(...b.childNodes, bkOwner());
      return [a];
    }
    a.append(bkOwner());
    return [a, b];
  };
  const leaf = (t: BkTab, n: number) => {
    const xs = counted(t), nx = nextOf(t), per = perView();
    const cells = bkRest(t).slice(n * per, (n + 1) * per).map((o, i) => bkCell(o, t.li, got, n * per + i, o === nx, t.d));
    const a = page(t);
    a.innerHTML = '<div class="bkhd"><span class="bk-sq" aria-hidden="true"></span><div class="bk-t"><h2></h2><small></small></div><b class="bkhd-n"></b></div>';
    square(t, a.querySelector(".bk-sq")!);
    title(t, a.querySelector("h2")!);
    a.querySelector("small")!.textContent = t.li == null ? "Streaks and answers" : isBook(t) ? OB_LINES[t.li].en + " · Book\u00a0" + (t.li + 1) : OB_LINES[t.li].en;
    a.querySelector(".bkhd-n")!.textContent = xs.filter(own).length + " of " + xs.length;
    /* how to earn the 滿分 seal, at the top by the line's name: under it on a phone, level with it on the right-hand page */
    const sn = () => {
      const p = document.createElement("p");
      p.className = "bk-sn";
      p.innerHTML = '<span class="bk-seal" role="img" aria-label="The red 滿分 seal"><span lang="zh-TW">滿</span><span lang="zh-TW">分</span></span><span>Every word right on a station adds this seal.</span>';
      return t.li == null ? [] : [p];
    };
    /* the whole book's stamp, alone on its page: the first one free after the stations */
    const whole = n === bkViews(t) - 1 && bkLast(t);
    const last = () => {
      const o = whole as Stamp, c = bkCell(o, t.li, got, 0, false, t.d), w = document.createElement("div");
      w.className = "bkend";
      if (own(o)) {
        c.querySelector("small")!.append(" · " + plural(o.prog!.n, "word") + (isBook(t) ? ", " + plural(xs.length, "station") : ""));
      }
      w.append(c);
      return w;
    };
    if (!bkWide.matches) {
      a.append(...(whole ? [last()] : [...sn(), grid(cells)]));
      return [a];
    }
    const b = page(t);
    a.append(cells.length ? grid(cells.slice(0, per / 2)) : last());
    b.append(...(whole ? cells.length ? [last()] : [] : [...sn(), grid(cells.slice(per / 2))]));
    return [a, b];
  };
  /* the book from cover to cover: each view's bookmark and page */
  const seq = () => [["cover", 0], ["contents", 0], ...tabs.flatMap(t => [...Array(bkViews(t)).keys()].map(p => [t.key, p])), ["back", 0]] as [string, number][];
  /** where bkSel and bkPage are in it; settles a page still to be worked out */
  const place = () => {
    const t = tabs.find(x => x.key === bkSel);
    if (t) {
      const pages = bkViews(t);
      if (bkPage < 0) {
        // a line opens at its next stop, or the first one not stamped; a full one at its start
        const nx = nextOf(t) || t.items.find(o => !own(o));
        bkPage = nx ? bkAt(t, nx) : 0;
      }
      bkPage = Math.min(pages - 1, bkPage);
    } else {
      bkPage = 0;
    }
    return seq().findIndex(([k, p]) => k === bkSel && p === bkPage);
  };
  const view = (i: number): TurnView | null => {
    const all = seq(), v = all[i];
    if (!v) {
      return null;
    }
    const key = v.join("/"), at = Math.max(0, i - 1) / (all.length - 3);
    if (v[0] === "cover") {
      return { key, cover: true, right: bkCover() };
    }
    if (v[0] === "back") {
      return { key, at: 1, cover: true, left: bkCover(true) };
    }
    const t = tabs.find(x => x.key === v[0]);
    const ps = t ? leaf(t, v[1]) : contents();
    return ps[1] ? { key, at, left: ps[0], right: ps[1] } : { key, at, right: ps[0] };
  };
  /* what goes with the page: the header's colour, the bookmark, the page number and buttons */
  const sync = () => {
    const i = place(), t = tabs.find(x => x.key === bkSel);
    const last = ds.find(d => d.id === LS.get("lastDeck", ""));
    if (t ? t.li != null : last) {
      setLine($("book"), t ? t.li! : deckLines.get(last!.id) ?? 0);
    }
    $("bkb").setAttribute("aria-label", t ? nameOf(t) : bkSel === "cover" ? "Stamp book, shut" : bkSel === "back" ? "Stamp book, shut, its back up" : "Contents");
    $("bkl").querySelectorAll<HTMLElement>(".bk-tab").forEach(b => {
      if (b.dataset.g === bkSel) {
        b.setAttribute("aria-current", "page");
        // sideways only, and never the page itself
        $("bkl").scrollLeft = Math.min(b.offsetLeft, Math.max($("bkl").scrollLeft, b.offsetLeft + b.offsetWidth - $("bkl").clientWidth));
      } else {
        b.removeAttribute("aria-current");
      }
    });
    /* one count for the whole book, from the contents (page 1) to the last page before the back cover; the number in
       the line's colour (--ln-tx, which reads on the paper in light and dark), the milestones' red, the contents' ink */
    const two = bkWide.matches ? 2 : 1, first = (i - 1) * two + 1;
    $("bkpc").innerHTML = (two > 1 ? "Pages <b>" + first + "–" + (first + 1) : "Page <b>" + first) + "</b> of " + (seq().length - 2) * two;
    $("bkpc").classList.toggle("ms", !!t && t.li == null);
    $("bkpc").classList.toggle("ix", !t);
    $("bkw").classList.toggle("end", bkSel === "back");
    const shut = bkSel === "cover" || bkSel === "back";
    $("bkcv").classList.toggle("hid", !shut);
    $("bkpc").classList.toggle("hid", shut);
    // a button that turns off hands the focus to the other one
    const f = document.activeElement;
    $("bkpv").disabled = i === 0;
    $("bknx").disabled = i === seq().length - 1;
    if (f === $("bkpv") && i === 0) {
      $("bknx").focus();
    } else if (f === $("bknx") && $("bknx").disabled) {
      $("bkpv").focus();
    }
  };
  bkPaint = (dir = 0) => {
    const v = view(place())!;
    coverInk(coverNow(), $("bkb"));
    // the focus was on a page that goes away (the cover, a row of the contents): on to the bookmark
    const lost = $("bkb").contains(document.activeElement);
    bkBook ??= pageTurn($("bkb"), { two: () => bkWide.matches, near: d => bkNear(d), moved: d => bkMoved(d), slide: $("bkw"), fold: true });
    if (dir) {
      bkBook.turn(v, dir);
    } else {
      bkBook.show(v);
    }
    sync();
    if (lost && dir) {
      ($("bkl").querySelector<HTMLElement>("[aria-current]") || $(bkSel === "back" ? "bkpv" : "bknx")).focus({ preventScroll: true });
    }
  };
  bkNear = d => view(place() + d);
  bkMoved = d => {
    const to = seq()[place() + d];
    if (to) {
      sfx(d > 0 ? "pnext" : "pback");
      [bkSel, bkPage] = to;
      sync();
    }
  };
  if (!stay) {
    bkSel = tabs.some(t => t.key === target) ? target! : "contents";
    bkPage = -1;
  } else if (bkSel !== "cover" && bkSel !== "back" && !tabs.some(t => t.key === bkSel)) {
    bkSel = "contents";
  }
  bkPaint();
}

/** a cover of the book: a tap opens it */
function bkCover(back = false) {
  const b = document.createElement("button"), k = coverNow();
  b.type = "button";
  b.className = "bk-cv" + (back ? " bk" : "") + (k === "forest" ? " flap" : "");
  b.setAttribute("aria-label", "Open the stamp book");
  b.innerHTML = coverSVG(k, back);
  b.onclick = () => bkTurn(back ? -1 : 1);
  return b;
}

/** turn the page: the buttons, the cover, the arrow keys */
function bkTurn(by: number) {
  if (!$(by > 0 ? "bknx" : "bkpv").disabled && !$("bkpg").classList.contains("hid")) {
    // sets bkSel and bkPage, then the turn shows them
    bkMoved(by);
    bkPaint(by);
  }
}
$("bkpv").onclick = () => bkTurn(-1);
$("bknx").onclick = () => bkTurn(1);
$("book").addEventListener("keydown", e => {
  if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && !e.altKey && !e.ctrlKey && !e.metaKey) {
    bkTurn(e.key === "ArrowRight" ? 1 : -1);
  }
});
/* a page holds more on a computer: back to the page with the next stop */
bkWide.addEventListener("change", () => {
  if (!$("book").classList.contains("hid")) {
    bkPage = -1;
    bkPaint();
  }
});

/* nothing collected yet: an empty slot for station 01, and the way there */
function paintBookEmpty(ds: Deck[]) {
  const box = $("bkx");
  const d = ds.find(x => x.id === LS.get("lastDeck", "")) || ds[0];
  box.innerHTML = '<span class="bkx-s" aria-hidden="true">01</span><h2>Your book is empty</h2><p></p><button class="btn" type="button" id="bkgo"></button>';
  const p = box.querySelector("p")!;
  const b = $("bkgo") as HTMLButtonElement;
  if (!d) {
    p.textContent = "Pick a line on Trip, then finish a station to press your first stamp here.";
    b.textContent = "Choose a line";
    b.onclick = () => trip();
    return;
  }
  const li = deckLines.get(d.id) ?? 0;
  setLine($("book"), li);
  const g = [...new Set(d.cards.map(k => k.g).filter(Boolean))].sort()[0] as string | undefined;
  const sp = g ? deckStop(d, g) : null;
  const stn = (g && lessonName(g, d)) || prettyDeck(d.name);
  p.replaceChildren("Finish a station to press your first stamp here. Station 01 is ", ...(sp ? [zhSpan(sp.zh), " " + sp.en] : [stn]), ".");
  const bt = document.createElement("span");
  bt.append("Depart for ", sp ? zhSpan(sp.zh) : stn);
  b.replaceChildren(bt);
  b.onclick = async () => {
    await home();
    await depart();
  };
}
$("bb").onclick = () => {
  if (bookFrom === "dk" && deck) {
    void openDeck(deck.id, true);
  } else {
    void home();
  }
};
