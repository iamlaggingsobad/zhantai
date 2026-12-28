/* LearnTW · Stamps and the Stamps tab */

/* ================= stamps 集章 ================= */
const INK = { red: "var(--ink-red)", indigo: "var(--ink-black)", jade: "var(--ink-black)", plum: "var(--ink-red)", ochre: "var(--ink-gold)", black: "var(--ink-black)", gold: "var(--ink-gold)" };
const ZN = "〇一二三四五六七八九";
const zhNum = (n: number) => n <= 0 ? "〇" : n < 10 ? ZN[n] : n === 10 ? "十" : n < 20 ? "十" + ZN[n - 10] : n < 100 ? ZN[Math.floor(n / 10)] + "十" + (n % 10 ? ZN[n % 10] : "") : String(n);
const hashRot = (id: string) => {
  let h = 0;
  for (const ch of id) {
    h = (h * 31 + ch.charCodeAt(0)) | 0;
  }
  return Math.abs(h) % 15 - 7;
};
let stSeq = 0;

/* one stamp as SVG. s={shape:circle|square|oval|octa, ink, big, label, date, rot, empty, fill} */
interface StampLook {
  shape?: string;
  /** a name in INK, or a colour */
  ink?: string;
  big?: string;
  label?: string;
  date?: string;
  rot?: number;
  /** not earned yet: a pencil outline */
  empty?: boolean;
  fill?: boolean;
}

/** a stamp in the stamp book. grp: its page; prog: l of n done so far; num: the lesson's number */
interface Stamp extends StampLook {
  id: string;
  label: string;
  ok: boolean;
  grp?: string;
  hint?: string;
  prog?: { l: number; n: number };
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
/** a mask with the grain's holes, for an SVG of size `box`; use it as mask="url(#id)" */
const grainMask = (id: string, seed: string, box: number, round: boolean) => `<mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="${box}" height="${box}"><rect width="${box}" height="${box}" fill="#fff"/><g fill="#000">${grainDots(seed, box, round)}</g></mask>`;

/* every shape looks the same size as a real station stamp (stamp-art.ts STAMP_D): the same area, round the middle of the box */
const STAMP_K: Record<string, number> = { circle: .912, oval: 1.02, octa: .924, square: .829 };
const stampFit = (shape?: string) => `translate(50 50) scale(${STAMP_K[shape || "square"] || STAMP_K.square}) translate(-50 -50)`;

function stampSVG(s: StampLook) {
  const id = "st" + (++stSeq);
  const col = s.empty ? "var(--pencil)" : (INK[s.ink as keyof typeof INK] || s.ink);
  const big = s.big || "";
  const n = [...big].length;
  const fs = n <= 1 ? 40 : n === 2 ? 29 : n === 3 ? 22 : 18;
  const paper = "var(--card)";
  const tc = s.fill ? paper : col;
  const dash = s.empty ? ' stroke-dasharray="3 3.5"' : "";
  const T = (t: string, y: number, sz: number, w?: number) => `<text x="50" y="${y}" font-size="${sz}" font-weight="${w || 700}" text-anchor="middle" dominant-baseline="central" fill="${tc}">${escH(t)}</text>`;
  let sh: string;
  let tx: string;
  if (s.shape === "circle") {
    sh = `<circle cx="50" cy="50" r="45" fill="${s.fill ? col : "none"}" stroke-width="3.6"${dash}/>` + (s.empty ? "" : `<circle cx="50" cy="50" r="38.5" fill="none" stroke-width="1.3" stroke="${s.fill ? paper : col}"/>`);
    tx = `<defs><path id="${id}a" d="M 19 50 A 31 31 0 0 1 81 50"/><path id="${id}b" d="M 13 50 A 37 37 0 0 0 87 50"/></defs>` + T(big, 50, n <= 2 ? fs * .9 : fs * .78)
      + (s.label ? `<text font-size="8.6" font-weight="600" fill="${tc}"><textPath href="#${id}a" startOffset="50%" text-anchor="middle">${escH(s.label)}</textPath></text>` : "")
      + (s.date ? `<text font-size="7.6" fill="${tc}"><textPath href="#${id}b" startOffset="50%" text-anchor="middle">${escH(s.date)}</textPath></text>` : "");
  } else if (s.shape === "oval") {
    sh = `<ellipse cx="50" cy="50" rx="46" ry="35" fill="${s.fill ? col : "none"}" stroke-width="3.4"${dash}/>` + (s.empty ? "" : `<ellipse cx="50" cy="50" rx="40" ry="29" fill="none" stroke-width="1.2" stroke="${s.fill ? paper : col}"/>`);
    tx = T(big, 45, Math.min(fs, 26)) + (s.label ? T(s.label, 66, 8.4, 600) : "") + (s.date ? T(s.date, 75, 6.6, 500) : "");
  } else if (s.shape === "octa") {
    const P = (r: number) => [...Array(8)].map((_, k) => {
      const a = Math.PI / 8 + k * Math.PI / 4;
      return (50 + r * Math.cos(a)).toFixed(1) + "," + (50 + r * Math.sin(a)).toFixed(1);
    }).join(" ");
    sh = `<polygon points="${P(47)}" fill="${s.fill ? col : "none"}" stroke-width="3.4"${dash}/>` + (s.empty ? "" : `<polygon points="${P(40)}" fill="none" stroke-width="1.2" stroke="${s.fill ? paper : col}"/>`);
    tx = T(big, 45, fs) + (s.label ? T(s.label, 68, 8, 600) : "") + (s.date ? T(s.date, 77, 6.6, 500) : "");
  } else {
    sh = `<rect x="6" y="6" width="88" height="88" rx="8" fill="${s.fill ? col : "none"}" stroke-width="3.6"${dash}/>` + (s.empty ? "" : `<rect x="13" y="13" width="74" height="74" rx="3" fill="none" stroke-width="1.3" stroke="${s.fill ? paper : col}"/>`);
    tx = T(big, s.label ? 44 : 50, s.label ? fs : fs * 1.25) + (s.label ? T(s.label, 71, 8.4, 600) : "") + (s.date ? T(s.date, 80, 6.6, 500) : "");
  }
  if (s.empty) {
    sh = sh.replace(/stroke-width="[\d.]+"/g, 'stroke-width="1.6"');
    return `<svg class="st" viewBox="0 0 100 100" aria-hidden="true"><g transform="rotate(${s.rot || 0} 50 50) ${stampFit(s.shape)}"><g stroke="${col}" opacity=".9">${sh}</g></g><text x="50" y="50" font-size="${Math.min(fs, 26)}" font-weight="700" text-anchor="middle" dominant-baseline="central" fill="var(--pencil)" opacity=".55">${escH(big)}</text></svg>`;
  }
  const gm = grainMask(id + "g", (s.shape || "") + big + (s.label || "") + (s.date || ""), 100, s.shape !== "square" && !!s.shape);
  return `<svg class="st" viewBox="0 0 100 100" aria-hidden="true"><defs>${gm}</defs><g transform="rotate(${s.rot || 0} 50 50) ${stampFit(s.shape)}"><g mask="url(#${id}g)" opacity=".94"><g stroke="${col}" filter="url(#ink)">${sh}</g><g filter="url(#inkt)">${tx}</g></g></g></svg>`;
}
/* a right or wrong answer's mark on the practice screens: a small round stamp like a station's, 對 in green or 錯 in
   red, tilted, with the same ink and grain. The character sits on its em box's middle (a baseline .37 of its size
   below the centre), not on "central", which browsers place a little high or low for hanzi. */
function markSVG(ok: boolean) {
  const id = "mk" + (++stSeq);
  const col = ok ? "var(--ok)" : "var(--bad)";
  const zi = ok ? "對" : "錯";
  const fs = 52;
  return `<svg class="mk" viewBox="0 0 100 100" aria-hidden="true"><defs>${grainMask(id, zi, 100, true)}</defs><g transform="rotate(${ok ? -10 : 8} 50 50)"><g mask="url(#${id})" opacity=".94"><g stroke="${col}" fill="none" filter="url(#ink)"><circle cx="50" cy="50" r="45" stroke-width="4.6"/><circle cx="50" cy="50" r="38" stroke-width="1.6"/></g><text x="50" y="${50 + fs * .37}" font-size="${fs}" font-weight="700" text-anchor="middle" fill="${col}" filter="url(#inkt)">${zi}</text></g></g></svg>`;
}
/** stamps an answer box or a choice right or wrong (once: a new mark replaces an old one) */
function markOn(el: Element, ok: boolean) {
  el.querySelector(":scope>.mk")?.remove();
  el.insertAdjacentHTML("beforeend", markSVG(ok));
}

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
const fmtD = (k: string | undefined) => k ? k.replace(/-/g, "·") : "";

function bestStreak(m: Record<string, LogDay>) {
  const ks = Object.keys(m).filter(k => (m[k].n || 0) > 0).sort();
  let best = 0;
  let run = 0;
  let prev: number | null = null;
  for (const k of ks) {
    const d = new Date(k + "T12:00:00").getTime();
    run = prev != null && Math.round((d - prev) / DAY) === 1 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  return best;
}

function learnedSet(p: Pick<Prog, "c" | "m">) {
  const S = new Set<number>();
  const add = (R: RecMap | undefined) => {
    for (const i in R || {}) {
      if ((R![i].b || 0) >= 2) {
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
    return { id: "L:" + d.name + ":" + g, shape: "oval", ink: "indigo", big: zhNum(ln) + "課", label: (books.size > 1 ? "Book " + bk + " · " : "") + "Lesson " + ln, ok: x.n > 0 && x.l >= x.n, prog: x, num: ln, g };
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
      out.push({ id, code, plan, g: "", shape: "circle", ink: "", big: k.zh, label: METRO_STATIONS[st].zh, ok: false, hint: k.en + " · " + stopSpan(plan) });
      continue;
    }
    const o = ls.find(x => x.num === plan.a);
    if (!o) {
      continue;
    }
    const mine = d.cards.flatMap((c, i) => c.g === o.g ? [i] : []);
    const w = plan.half ? Math.min(lineStops(li).find(x => x.plan?.half === 1 && x.lesson === plan.a)!.plan!.w!, Math.ceil(mine.length * .6)) : 0;
    const part = plan.half === 1 ? mine.slice(0, w) : mine.slice(w);
    const l = part.filter(i => L.has(i)).length;
    if (plan.half === 1) {
      out.push({ ...o, id, code, plan, ok: o.ok || !!got[o.id] || !!fin[o.g + "1"] || (part.length > 0 && l >= part.length), prog: { n: part.length, l } });
    } else {
      out.push({ ...o, ok: o.ok || !!fin[o.g + (plan.half || "")], code, plan, prog: plan.half ? { n: part.length, l } : o.prog });
    }
  }
  return out;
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
    o.rot = hashRot(o.id);
    out.push(o);
  };
  add("Milestones", { id: "first", shape: "square", ink: "red", big: "初", label: "First session", ok: total > 0 });
  ([[3, "三日"], [7, "七日"], [14, "十四日"], [30, "三十日"], [100, "百日"], [365, "一年"]] as [number, string][]).forEach(([n, b], i) => add("Milestones", { id: "streak:" + n, shape: "circle", ink: i % 2 ? "indigo" : "red", big: b, label: n + "-day streak", ok: bs >= n, prog: { l: Math.min(bs, n), n } }));
  ([[100, "百"], [500, "五百"], [1000, "千"], [5000, "五千"], [10000, "萬"]] as [number, string][]).forEach(([n, b]) => add("Milestones", { id: "ans:" + n, shape: "octa", ink: "ochre", big: b, label: n.toLocaleString("en") + " answers", ok: total >= n, prog: { l: Math.min(total, n), n } }));
  add("Milestones", { id: "perfect", shape: "square", ink: "plum", big: "全對", label: "Perfect session", ok: !!got.perfect, hint: "10+ cards, all right first try" });
  add("Milestones", { id: "tone", shape: "circle", ink: "ochre", big: "聲", label: "Perfect tone drill", ok: !!got.tone, hint: "15 of 15 in the tone drill" });
  for (const d of ds.slice().sort((a, b) => a.name.localeCompare(b.name))) {
    const p = (pre && pre.P && pre.P.get(d.id)) || (await dbGet("prog", d.id)) || { c: {} };
    lineStamps(d, p).forEach(o => add(d.name, o));
    const all = d.cards.length;
    const l = learnedSet(p).size;
    add(d.name, { id: "D:" + d.name, shape: "square", ink: "plum", big: "全冊", label: "Whole deck", ok: all > 0 && l >= all, prog: { n: all, l } });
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

function stampCell(o: Stamp, big?: boolean) {
  const d = document.createElement("div");
  d.className = "scell" + (o.ok ? "" : " no");
  d.innerHTML = stampSVG({ ...o, label: "", empty: !o.ok, date: o.ok && o.shape === "circle" ? fmtD(o.date) : "" }) + `<b></b><small></small>`;
  d.querySelector("b")!.textContent = o.label;
  d.querySelector("small")!.textContent = o.ok ? (o.date ? fmtD(o.date) : "") : o.hint || (o.prog ? (o.prog.l + " / " + o.prog.n + (o.id.startsWith("streak") ? " days" : o.id.startsWith("ans") ? "" : " learned")) : "Not yet");
  return d;
}

/* ---------- the Stamps tab 紀念章: a stamp book 集章冊 (A, 2026-12-28) ----------
   A real book: its cloth cover shut the first time, then the latest stamps and the contents, then the lines' pages one
   after the other, turned like paper (page-turn.ts). It is as big on every page. A bookmark for the contents, each of the
   six lines, your own decks' lines and the milestones sticks out at the top. A phone shows a page of six stamps, a
   computer two pages of nine side by side. A line shows every one of its stations (lineStops: 136 over the
   six lines), in ride order, also before its book is added; a station with no lesson yet stays an empty frame. A station's
   stamp is its real stamp (stamp-art.ts) when this account has the art, else its landmark drawing in the line's colour
   (the 第N站 ring stamp while it has none), with the red 滿分 seal when a ride on it got every word right (stamp id
   "M:<book>:<lesson>"). A station not stamped yet is a blank frame in its line's own shape with its code (R15). Nothing
   earned at all: the empty book, with a way to the first station. */
const fmtShort = (k: string | undefined) => k ? new Date(k + "T12:00:00").toLocaleDateString("en", { month: "short", day: "numeric" }) : "";
const stationBig = (n: number) => n ? (n <= 10 ? "第" + zhNum(n) + "站" : zhNum(n) + "站") : "到站";

/* a stamp not earned yet that isn't a station (a milestone, a whole book): like a station's slot, a dashed outline, here
   in its stamp's shape, with its number in the line badges' type and an arc in its ink for how far along it is
   (Milestones B). next: the closest one, outlined in its ink like the next stop */
function msSlot(o: Stamp) {
  const ink = INK[o.ink as keyof typeof INK] || o.ink || "var(--pencil)";
  let sh = `<circle cx="50" cy="50" r="45" transform="rotate(-90 50 50)" pathLength="100"/>`;
  if (o.shape === "octa") {
    const P = [...Array(8)].map((_, k) => {
      const a = -Math.PI / 2 + Math.PI / 8 + k * Math.PI / 4;
      return (50 + 46 * Math.cos(a)).toFixed(1) + "," + (50 + 46 * Math.sin(a)).toFixed(1);
    });
    sh = `<polygon points="${P.join(" ")}" pathLength="100"/>`;
  } else if (o.shape === "square") {
    sh = `<rect x="7" y="7" width="86" height="86" rx="9" pathLength="100"/>`;
  }
  // even a first step shows: never less than 2% of the way round
  const f = o.prog && o.prog.l > 0 ? Math.max(2, Math.min(100, 100 * o.prog.l / o.prog.n)) : 0;
  const big = o.big || "";
  return `<span class="ms-sl" style="--c:${ink}"><svg viewBox="0 0 100 100" aria-hidden="true"><g transform="${stampFit(o.shape)}"><g class="ms-tr">${sh}</g>`
    + (f ? `<g class="ms-arc" stroke-dasharray="${f.toFixed(1)} 100">${sh}</g>` : "")
    + `</g></svg><span lang="zh-TW"${[...big].length > 2 ? ' class="z3"' : ""}>${escH(big)}</span></span>`;
}

/* the blank frame of a station not stamped yet: a shape for each line, as big as its stamps (82 of the 96 box) */
const BK_FRAMES = [
  '<circle cx="48" cy="48" r="41"/>',
  '<ellipse cx="48" cy="48" rx="47" ry="33"/>',
  '<path d="M25 11H71L95 48 71 85H25L1 48Z"/>',
  '<rect x="10" y="11" width="76" height="74" rx="8"/>',
  '<circle cx="48" cy="48" r="41"/><circle cx="48" cy="48" r="36"/>',
  '<rect x="18" y="3" width="60" height="90" rx="5"/>',
];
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
    // the line's stamp ink: its colour, a deeper shade for the two yellow lines on white paper (--l4-st, --l5-st)
    const ink = "var(--l" + (li! + 1) + "-st, var(--l" + (li! + 1) + "))";
    st.innerHTML = station
      ? artStamp(sp, ink, o.rot, () => lmStamp(sp, ink, o.num ? stationBig(o.num) : o.big || stationBig(0), o.rot) || stampSVG({ shape: "circle", ink, big: o.num ? stationBig(o.num) : o.big || stationBig(0), label: name, rot: o.rot }))
      : stampSVG({ ...o, label: "", date: o.shape === "circle" ? fmtD(got[o.id] || o.date) : "" });
    if (seal) {
      st.insertAdjacentHTML("beforeend", '<span class="bk-seal" aria-hidden="true"><span lang="zh-TW">滿</span><span lang="zh-TW">分</span></span>');
    }
  } else {
    d.innerHTML = station ? '<span class="bk-slot" aria-hidden="true"></span>' : '<span class="bk-im"></span>';
    if (station) {
      d.firstElementChild!.innerHTML = bkFrame(li!);
      d.querySelector(".bk-slot span")!.textContent = sp ? sp.code : pad2(o.num || i + 1);
    } else {
      d.firstElementChild!.innerHTML = msSlot(o);
    }
  }
  d.insertAdjacentHTML("beforeend", "<b></b><small></small>");
  d.querySelector("b")!.textContent = name;
  const day = got[o.id] || o.date;
  d.querySelector("small")!.textContent = own ? fmtShort(day) + (seal ? " · " : "") : sp ? (next ? "Next stop" : o.num ? "Lesson " + o.num : o.hint || "No lesson yet") : (next && !station ? "Next · " : "") + (o.hint || (o.prog && (o.prog.l || next) ? o.prog.l + " of " + o.prog.n + (o.id.startsWith("streak") ? " days" : o.id.startsWith("ans") ? "" : " learned") : station ? "" : "Not yet"));
  if (seal) {
    d.querySelector("small")!.append(zhSpan("滿分"));
  }
  d.setAttribute("role", "img");
  if (sp) {
    d.querySelector("b")!.lang = "zh-TW";
  }
  d.setAttribute("aria-label", (station ? (o.num ? "Station " + o.num : "Stop " + (sp ? sp.code : i + 1)) + ", " : "") + (sp ? sp.zh + " " + sp.en : name) + (own ? ": stamped " + fmtShort(day) + (seal ? ", with the 滿分 seal" : "") : ": not yet" + (o.prog && o.prog.l ? ", " + o.prog.l + " of " + o.prog.n : "")));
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
      || { id: "S:" + p.code, shape: "circle", ink: "", label: METRO_STATIONS[p.st].zh, ok: false, num: p.lesson || undefined } as Stamp),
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

/* target: the line to open at (a book's name, "line:N" or "Milestones"); none: where the book was left */
async function openBook(target?: string | null) {
  // painted again where it is (new stamp art): the same page stays
  const stay = !target || !$("book").classList.contains("hid") && target === bkSel;
  bookFrom = $("dk").classList.contains("hid") ? "home" : "dk";
  show_("book");
  /* a tab of its own: the back arrow only when it was opened from a line's page */
  $("bb").classList.toggle("hid", bookFrom !== "dk");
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
  /* the next stop of a line; of the milestones the one you're closest to (with none started, the first still to earn) */
  const near = (o: Stamp) => o.prog && o.prog.n ? o.prog.l / o.prog.n : 0;
  const nextOf = (t: BkTab) => t.li == null ? t.items.filter(o => !own(o)).sort((a, b) => near(b) - near(a))[0]
    : nextStop(t.items.filter(o => isStop(o) && (o.plan || o.id.startsWith("L:"))), own);
  const go = (key: string) => {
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
    const cells = t.items.slice(n * per, (n + 1) * per).map((o, i) => bkCell(o, t.li, got, n * per + i, o === nx, t.d));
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
    if (!bkWide.matches) {
      a.append(...sn(), grid(cells));
      return [a];
    }
    const b = page(t);
    a.append(grid(cells.slice(0, per / 2)));
    b.append(...sn(), grid(cells.slice(per / 2)));
    return [a, b];
  };
  /* the book from cover to cover: each view's bookmark and page */
  const seq = () => [["cover", 0], ["contents", 0], ...tabs.flatMap(t => [...Array(Math.ceil(t.items.length / perView())).keys()].map(p => [t.key, p])), ["back", 0]] as [string, number][];
  /** where bkSel and bkPage are in it; settles a page still to be worked out */
  const place = () => {
    const t = tabs.find(x => x.key === bkSel);
    if (t) {
      const pages = Math.ceil(t.items.length / perView());
      if (bkPage < 0) {
        // a line opens at its next stop, or the first one not stamped; a full one at its start
        const nx = nextOf(t) || t.items.find(o => !own(o));
        bkPage = nx ? Math.floor(t.items.indexOf(nx) / perView()) : 0;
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
/* the line's route (2026-12-15): on a phone a rail like Today's Coming up, five stations round the next one and the
   rest behind All stations (A); on a computer the same look on its side (R1, 2026-12-16): every station, its stamp over
   its tag on the rail, its name across and its lesson number, the English on pointing. Stamped ones carry their stamp, the next (or the one picked) is ringed. Tap one to ride only
   it, tap it again for all of them. */
let lstAll = false;
function paintLessonStrip() {
  const el = $("lst");
  lmTip(null);
  el.textContent = "";
  if (!deck) {
    return;
  }
  const ls = lineStamps(deck, prog!);
  const got = stampsGot();
  const one = !!lr && lr[0] === lr[1];
  // the lesson picked, at the half of it still to stamp; else the next stop
  const of = one ? ls.filter(o => o.g === lr![0]) : [];
  const cur = of.find(o => !stamped(o, got)) || of[of.length - 1] || nextStop(ls, o => stamped(o, got)) || ls[ls.length - 1];
  const ci = Math.max(0, ls.indexOf(cur));
  const n = ls.length;
  const st = Math.max(0, Math.min(ci - 2, n - 5));
  const s0 = n ? stampStop(deck, ls[0]) : null;
  const d = $("lrtd");
  d.textContent = "";
  if (s0) {
    const z = document.createElement("span");
    z.lang = "zh-TW";
    z.textContent = "往 " + s0.to.zh;
    d.append(z);
  }
  el.style.setProperty("--p", n ? (100 * (ci + .5) / n).toFixed(1) + "%" : "0%");
  el.style.setProperty("--n", String(n));
  el.classList.toggle("all", lstAll);
  const more = $("lstall");
  more.classList.toggle("hid", n <= 5);
  more.textContent = lstAll ? "Fewer stations" : "All " + n + " stations";
  more.setAttribute("aria-expanded", String(lstAll));
  more.onclick = () => {
    lstAll = !lstAll;
    paintLessonStrip();
  };
  let curEl: HTMLElement | null = null;
  ls.forEach((o, i) => {
    const g = o.g;
    const ok = stamped(o, got);
    const sp = stampStop(deck!, o);
    const far = i < st || i >= st + 5;
    const b = document.createElement("button");
    b.type = "button";
    b.className = "lm" + (sp ? "" : " nost") + (ok ? " ok" : i > ci ? " fut" : "") + (o === cur ? " cur" : "") + (far ? " far" : "") + (i === Math.min(n, st + 5) - 1 ? " end" : "");
    b.innerHTML = (sp ? stopTag(sp, ok ? "ok" : "") : '<span class="rs-n"></span>') + '<span class="lm-t"><span class="st-nm"></span><small></small></span>'
      + '<span class="lm-k" aria-hidden="true">' + (ok ? stampSVG({ shape: "circle", ink: "var(--ln-tx)", rot: hashRot(o.id), big: o.num ? zhNum(o.num) : "到" }) : o === cur ? '<em class="rs-nx">Next</em>' : "") + "</span>"
      + '<i class="lm-d" aria-hidden="true"></i><small class="lm-c" aria-hidden="true"></small>';
    if (!sp) {
      b.querySelector(".rs-n")!.textContent = pad2(o.num || i + 1);
    }
    // a station on the map goes by its name and code (淡水, R28); other decks by the lesson's name and number
    const nm = sp ? sp.zh + " " + sp.en : lessonName(g, deck!) || o.label;
    stopName(b.querySelector(".st-nm")!, sp, nm.replace(/^Book \d+ · /, ""));
    const sub = ok ? "Stamped" : o.prog ? (o.prog.l ? o.prog.l + " of " + o.prog.n + " words" : o.prog.n + " words") : o.plan ? stopSpan(o.plan) : "";
    b.querySelector(".lm-t small")!.textContent = sp ? [sp.no, sp.title, sub].filter(Boolean).join(" · ") : sub;
    b.querySelector(".lm-c")!.textContent = sp ? sp.no : "";
    // a computer shows these on a card when the station is pointed at or tabbed to (L3, 2026-12-16)
    b.dataset.g = o.id;
    b.dataset.tz = sp ? sp.zh : nm;
    b.dataset.te = sp ? sp.code + " · " + sp.en : "";
    b.dataset.tn = sp ? sp.no : "";
    b.dataset.tt = sp ? sp.title : "";
    b.dataset.ts = sub;
    b.setAttribute("aria-label", nm + (sp && sp.title ? ", " + sp.no + " " + sp.title : "") + (ok ? ", stamped" : o.prog ? ", " + o.prog.l + " of " + o.prog.n + " learned" : "") + (!g ? ". Open " + o.hint : one && o === cur ? ". Picked: tap for all stations" : ". Ride only this station"));
    if (o === cur) {
      b.setAttribute("aria-current", "step");
      curEl = b;
    }
    b.onclick = () => {
      if (!g) {
        void openStop(o.code!, deck!.id);
        return;
      }
      if (!$("lf").querySelector('option[value="' + CSS.escape(g) + '"]')) {
        return;
      }
      if (one && lr![0] === g) {
        lmPin = "";
        $("lqa").click();
      } else {
        lmPin = o.id;
        pickLesson(g);
      }
      sfx("pick");
    };
    el.appendChild(b);
  });
  /* a computer's map scrolls sideways when a line has more stations than fit: the next one in view */
  requestAnimationFrame(() => {
    const c = curEl as HTMLElement | null;
    if (c && el.scrollWidth > el.clientWidth) {
      el.scrollLeft = Math.max(0, c.offsetLeft - el.offsetLeft - el.clientWidth / 2 + c.offsetWidth / 2);
    }
    // a clicked station keeps its card open through the redraw, while it's still the one picked
    if (lmPin && !(one && ls.some(o => o.id === lmPin && o.g === lr![0]))) {
      lmPin = "";
    }
    lmTip(lmPinned());
  });
}

/* L3 on a computer (2026-12-16): pointing at a station on the route, or tabbing to it, opens a small card under it with
   its name, English, lesson and words. It stays inside the route card at both ends; long lesson names wrap.
   Clicking (or tapping) a station also pins its card open until it's clicked again, something else is clicked, or
   Escape; pointing at others meanwhile shows theirs, then the pinned one again */
let lmPin = "";
function lmPinned(): HTMLElement | null {
  return lmPin ? $("lst").querySelector<HTMLElement>('.lm[data-g="' + CSS.escape(lmPin) + '"]') : null;
}
function lmTip(b: HTMLElement | null) {
  const t = $("lmtip");
  if (!b || !matchMedia("(min-width:1024px)").matches) {
    t.classList.add("hid");
    return;
  }
  const d = b.dataset;
  const set = (c: string, v: string) => {
    const e = t.querySelector<HTMLElement>("." + c)!;
    e.textContent = v;
    e.hidden = !v;
  };
  set("lmtip-z", d.tz || "");
  set("lmtip-e", d.te || "");
  set("lmtip-n", d.tn || "");
  set("lmtip-t", d.tt || "");
  set("lmtip-s", d.ts || "");
  t.querySelector("p")!.hidden = !d.tn && !d.tt;
  t.classList.remove("hid");
  const sec = t.offsetParent as HTMLElement;
  const s = sec.getBoundingClientRect(), r = b.getBoundingClientRect();
  const c = r.left + r.width / 2 - s.left;
  const x = Math.max(8, Math.min(s.width - t.offsetWidth - 8, c - t.offsetWidth / 2));
  t.style.left = x + "px";
  t.style.top = (r.bottom - s.top + 6) + "px";
  t.style.setProperty("--ax", Math.max(14, Math.min(t.offsetWidth - 14, c - x)) + "px");
}
{
  const l = $("lst");
  const btn = (e: Event) => (e.target as HTMLElement).closest<HTMLElement>(".lm");
  l.addEventListener("pointerover", e => {
    if ((e as PointerEvent).pointerType !== "touch") {
      lmTip(btn(e) || lmPinned());
    }
  });
  const rest = () => lmTip(l.contains(document.activeElement) && document.activeElement!.matches(":focus-visible") ? document.activeElement as HTMLElement : lmPinned());
  l.addEventListener("pointerleave", rest);
  l.addEventListener("focusin", e => {
    const b = btn(e);
    if (b && b.matches(":focus-visible")) {
      lmTip(b);
    }
  });
  l.addEventListener("focusout", () => lmTip(lmPinned()));
  l.addEventListener("scroll", () => lmTip(lmPinned()), { passive: true });
  l.addEventListener("keydown", e => {
    if (e.key === "Escape") {
      lmPin = "";
      lmTip(null);
    }
  });
  document.addEventListener("pointerdown", e => {
    if (lmPin && !l.contains(e.target as Node)) {
      lmPin = "";
      lmTip(null);
    }
  });
}
