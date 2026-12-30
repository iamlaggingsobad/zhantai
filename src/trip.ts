/* LearnTW · The Trip tab's map: the Taipei Metro, with your books riding its lines (plan/design/METRO-THEME.md,
   canvas MT3 and MT4; ported from plan/design/gen/metro/metro_svg.py). Other decks ride the free lines, each drawn on
   its own city map the same way (MT13), and 全台 shows the whole island with every line (MT6-Taiwan). A switch over
   the map (全台 / 台北 / the city) moves between them; zooming out stops at the whole map (全台 only from the switch).

   - Lines run on 45° and 90° only, with rounded bends; a station sitting on a bend keeps a sharp joint so its marker
     sits on the line. Each line ends in a square with its Hanzi, like the station maps.
   - Taipei is the traced layout (N7b, src/metro-map.ts, layoutSvg): every station a number tag (R over 15) and every
     name in its place at every zoom; English and the tags' letters and numbers fade in as you zoom in. A city map:
     close in, tags with Chinese and English names; further out round markers with the Chinese only; right out, only
     your lesson stations and changes are named, placed round their station off the lines and other names.
   - A line with no book is grey. A lesson station is outlined in its line's colour, a stamped one is filled.
   - A line opened in Your lines moves the map to it, and leaving it zooms back out to the whole map (focusLine,
     leaveLine; src/map-move.ts makes the move). A drag or a zoom by hand stops that, and the view is left alone.
   - Drag or swipe to move (it glides on when let go), pinch, scroll, double-tap or the +/- buttons to zoom. Tap a
     line: its panel (Depart and the list of its stations). Tap a station: its card (Depart from here). The map is a
     picture with one label for screen readers; the panel and the list of lines under the map are what a screen
     reader uses. */

/** a line of yours on the map: the deck riding it and its lessons on this line, in order (g: "B1L03"), each with its
    station (sid), its number in the deck (n) and the book's title for it, if any */
interface MapStop {
  g: string;
  words: number;
  /** its words due for review now */
  due: number;
  ok: boolean;
  sid: string;
  n: number;
  title: string;
  /** a book that fills its line: the stop's code and what it is (a review has no lesson: g "" and n 0) */
  code?: string;
  plan?: StopPlan;
}
interface MapLine {
  li: number;
  id: string;
  /** "Book 1", or the deck's name; bk: a book's number (0: another deck) */
  name: string;
  bk: number;
  /** words due, and new ones left today, on the whole line */
  due: number;
  fresh: number;
  les: MapStop[];
  /** the next lesson to stamp (the last one when all are stamped) */
  at: number;
  /** its deck and progress, as read when Trip was drawn: a station's ticket is made from them */
  d: Deck;
  p: Prog;
}

/* map units → SVG units, as metro_svg.py's P(): a margin round the map, and room for the end squares. Each map (Taipei,
   a city) has its own; G is the one on show. Taipei's traced layout (src/metro-map.ts) is in smaller units, so it is
   scaled to about the same size on screen, its names and end squares inside the map's box */
const MM_K = 1.35;
const MM_KL = .945;
/* room above the traced map, for the 全台 / 台北 switch over the whole map (SVG units) */
const MM_TOP = 150;
interface MMGeo {
  x0: number;
  y0: number;
  w: number;
  h: number;
  /** SVG units per map unit, and where map unit (x0, y0) lands */
  k: number;
  ox: number;
  oy: number;
  segs: [number, number, number, number][];
}
const mmGeos = new Map<string, MMGeo>();
let G: MMGeo = { x0: 0, y0: 0, w: 1, h: 1, k: MM_K, ox: 190, oy: 70, segs: [] };
const mmP = (x: number, y: number): [number, number] => [(x - G.x0) * G.k + G.ox, (y - G.y0) * G.k + G.oy];
const mmXY = (p: MetroPoint): [number, number] => typeof p === "string" ? mmP(tm.net.st[p].x, tm.net.st[p].y) : mmP(p[0], p[1]);
function geoOf(net: MetroNet): MMGeo {
  let g = mmGeos.get(net.id);
  if (g) {
    return g;
  }
  const vs = Object.values(net.st);
  const L = net.layout;
  if (L) {
    // the whole drawing: tags, names and end squares, 30 SVG units clear round it
    const bs = Object.values(L.P).map(q => q.b);
    const xs = [...vs.map(v => v.x), ...bs.map(b => b[0]), ...bs.map(b => b[0] + b[2]), ...L.BADGE.map(b => b[1])];
    const ys = [...vs.map(v => v.y), ...bs.map(b => b[1]), ...bs.map(b => b[1] + b[3]), ...L.BADGE.map(b => b[2])];
    const [x0, y0] = [Math.min(...xs) - 20, Math.min(...ys) - 20];
    g = { x0, y0, w: (Math.max(...xs) + 20 - x0) * MM_KL + 60, h: (Math.max(...ys) + 20 - y0) * MM_KL + MM_TOP + 30, k: MM_KL, ox: 30, oy: MM_TOP, segs: [] };
    mmGeos.set(net.id, g);
    return g;
  }
  const x0 = Math.min(...vs.map(v => v.x));
  const y0 = Math.min(...vs.map(v => v.y));
  g = { x0, y0, w: (Math.max(...vs.map(v => v.x)) - x0) * MM_K + 400, h: (Math.max(...vs.map(v => v.y)) - y0) * MM_K + 150, k: MM_K, ox: 190, oy: 70, segs: [] };
  const was = G;
  G = g;
  /* every straight piece of every line, for keeping names off the lines */
  const xy = (p: MetroPoint): [number, number] => typeof p === "string" ? mmP(net.st[p].x, net.st[p].y) : mmP(p[0], p[1]);
  g.segs = Object.values(net.routes).flatMap(ps => ps.flatMap(p => {
    const pts = p.map(xy);
    return pts.slice(1).map((q, i) => [pts[i][0], pts[i][1], q[0], q[1]] as [number, number, number, number]);
  }));
  G = was;
  mmGeos.set(net.id, g);
  return g;
}

/* a code's line on the map on show: "BR10" → 5. R must not take "BR", so the line code is followed by a digit; on the
   Kaohsiung map R10 is the red line there */
const lineRes = new Map<number, RegExp>();
const lineRe = (li: number) => lineRes.get(li) || lineRes.set(li, new RegExp((ALL_LINES[li] as FreeLine).re || "^" + ALL_LINES[li].code + "\\d")).get(li)!;
const codeLine = (c: string) => tm.net.lis.find(li => lineRe(li).test(c)) ?? -1;
const linesAt = (sid: string) => tm.net.st[sid].codes.map(codeLine);

/** the SVG path of a route: rounded corners at plain bends only */
function mmPath(route: MetroPoint[]) {
  const pts = route.map(mmXY);
  const f = (n: number) => n.toFixed(1);
  let d = "M" + f(pts[0][0]) + "," + f(pts[0][1]);
  for (let i = 1; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i - 1];
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[i + 1];
    const v1 = [x1 - x0, y1 - y0];
    const v2 = [x2 - x1, y2 - y1];
    const l1 = Math.hypot(v1[0], v1[1]);
    const l2 = Math.hypot(v2[0], v2[1]);
    const cross = Math.abs(v1[0] * v2[1] - v1[1] * v2[0]) / (l1 * l2 || 1);
    if (cross < 1e-3 || typeof route[i] === "string") {
      d += " L" + f(x1) + "," + f(y1);
      continue;
    }
    const r = Math.min(12, l1 / 2, l2 / 2);
    d += " L" + f(x1 - v1[0] / l1 * r) + "," + f(y1 - v1[1] / l1 * r) + " Q" + f(x1) + "," + f(y1) + " " + f(x1 + v2[0] / l2 * r) + "," + f(y1 + v2[1] / l2 * r);
  }
  return d + " L" + f(pts[pts.length - 1][0]) + "," + f(pts[pts.length - 1][1]);
}


/** does the segment cross the box? (Liang-Barsky) */
function segHits(s: [number, number, number, number], bx: number, by: number, w: number, h: number) {
  const dx = s[2] - s[0];
  const dy = s[3] - s[1];
  let t0 = 0;
  let t1 = 1;
  for (const [p, q] of [[-dx, s[0] - bx], [dx, bx + w - s[0]], [-dy, s[1] - by], [dy, by + h - s[1]]]) {
    if (p === 0) {
      if (q < 0) {
        return false;
      }
      continue;
    }
    const t = q / p;
    if (p < 0) {
      if (t > t1) {
        return false;
      }
      t0 = Math.max(t0, t);
    } else {
      if (t < t0) {
        return false;
      }
      t1 = Math.min(t1, t);
    }
  }
  return true;
}

/* rough text widths (no layout pass): a Hanzi is about 1.06 em, Latin about half */
const mmTextW = (s: string, fs: number) => [...s].reduce((a, c) => a + (c.charCodeAt(0) > 0x2e80 ? fs * 1.06 : /[il.'/ ]/.test(c) ? fs * .3 : fs * .55), 0);

/* the tag's size in SVG units at fz 1 (17 × 20, wider for three-digit numbers), and a code's two parts (R, 15) */
const MM_TW = 17;
const MM_TH = 20;
/* the picked station sits on a plate: lifted this much, the plate this far out (map units at zoom 1) */
const MM_LIFT = 1.05;
const MM_GAP = 2.6;
const tagParts = codeParts;
const tagW = (c: string) => MM_TW + Math.max(0, tagParts(c)[1].length - 2) * 4.5;

/* close in: tags with Chinese and English names; further out: tags with Chinese names only (2026-12-15: the first zoom
   in already shows codes); right out: round markers and only your lessons named. Each has its own text size, so names
   stay readable on screen across its range of zoom */
type MMMode = "tag" | "mini" | "far";
const MM_FZ: Record<MMMode, number> = { tag: 1.15, mini: 1.6, far: 2.4 };
/** names a little smaller on a phone when zoomed out, where close stations crowd (2026-12-15); 1 on a big screen */
let mmNameK = 1;
const MM_SIDES = ["e", "w", "n", "s", "ne", "nw", "se", "sw", "ne2", "nw2", "se2", "sw2"];

/** a name's box beside its station: [x, y, w, h, anchor]; "2" sides sit further out */
function labelBox(sid: string, side: string, en: boolean, fz: number, ext: [number, number]): [number, number, number, number, string] {
  const v = tm.net.st[sid];
  const [x, y] = mmP(v.x, v.y);
  const fzh = 13 * fz * mmNameK;
  const fen = 8.5 * fz;
  const w = Math.max(mmTextW(v.zh, fzh), en ? mmTextW(v.en, fen) : 0);
  const h = fzh + (en ? fen + 2 : 0);
  const far = side.endsWith("2");
  const sd = far ? side.slice(0, -1) : side;
  const g = far ? 16 : 5;
  const gx = ext[0] + g;
  const gy = ext[1] + g;
  if (sd === "e") {
    return [x + gx, y - fzh * .62, w, h, "start"];
  }
  if (sd === "w") {
    return [x - gx - w, y - fzh * .62, w, h, "end"];
  }
  if (sd === "n") {
    return [x - w / 2, y - gy - h, w, h, "middle"];
  }
  if (sd === "s") {
    return [x - w / 2, y + gy, w, h, "middle"];
  }
  if (sd === "ne") {
    return [x + gx * .8, y - gy * .8 - h, w, h, "start"];
  }
  if (sd === "nw") {
    return [x - gx * .8 - w, y - gy * .8 - h, w, h, "end"];
  }
  if (sd === "se") {
    return [x + gx * .8, y + gy * .7, w, h, "start"];
  }
  return [x - gx * .8 - w, y + gy * .7, w, h, "end"];
}

const mmPlaced = new Map<string, Record<string, string>>();
/** where each name goes: each station tries every side and keeps the one that overlaps least (names, markers, lines,
    the end squares), a few rounds until nothing moves. Kept per view, so it runs once. */
function placeLabels(which: string[], en: boolean, fz: number, ext: Record<string, [number, number]>, avoid: [number, number, number, number][], key: string) {
  const hit = mmPlaced.get(key);
  if (hit) {
    return hit;
  }
  const side: Record<string, string> = {};
  const boxes: Record<string, [number, number, number, number]> = {};
  const box = (s: string, sd: string): [number, number, number, number] => {
    const [bx, by, w, h] = labelBox(s, sd, en, fz, ext[s]);
    return [bx - 2, by - 2, w + 4, h + 4];
  };
  const over = (a: number[], b: number[]) => a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3];
  const net = tm.net;
  const dots = Object.keys(net.st).map(s => [s, ...mmP(net.st[s].x, net.st[s].y)] as [string, number, number]);
  // names can only meet names and markers of stations nearby
  const reach = 260 * fz;
  const around: Record<string, [string, number, number][]> = {};
  for (const s of which) {
    const [x, y] = mmP(net.st[s].x, net.st[s].y);
    around[s] = dots.filter(d => d[0] !== s && Math.abs(d[1] - x) < reach && Math.abs(d[2] - y) < reach);
  }
  const named = new Set(which);
  const near: Record<string, string[]> = {};
  for (const s of which) {
    near[s] = around[s].map(d => d[0]).filter(o => named.has(o));
  }
  // what doesn't move between rounds (markers, lines, end squares, the side's own price) is costed once per side
  const fixed = new Map<string, number>();
  const still = (s: string, sd: string) => {
    const k = s + " " + sd;
    let c = fixed.get(k);
    if (c !== undefined) {
      return c;
    }
    const b = box(s, sd);
    c = 0;
    for (const [o, sx, sy] of around[s]) {
      const [mw, mh] = ext[o];
      if (b[0] - mw - 2 < sx && sx < b[0] + b[2] + mw + 2 && b[1] - mh - 2 < sy && sy < b[1] + b[3] + mh + 2) {
        c += 8;
      }
    }
    for (const g of G.segs) {
      // most pieces are far away: a cheap box test first
      if (Math.max(g[0], g[2]) < b[0] - 3 || Math.min(g[0], g[2]) > b[0] + b[2] + 3 || Math.max(g[1], g[3]) < b[1] - 3 || Math.min(g[1], g[3]) > b[1] + b[3] + 3) {
        continue;
      }
      if (segHits(g, b[0] - 3, b[1] - 3, b[2] + 6, b[3] + 6)) {
        c += 12;
      }
    }
    for (const a of avoid) {
      if (over(b, a)) {
        c += 20;
      }
    }
    c += (sd !== net.st[s].side ? .4 : 0) + (sd.endsWith("2") ? 2.5 : 0);
    fixed.set(k, c);
    return c;
  };
  const cost = (s: string, sd: string) => {
    const b = box(s, sd);
    let c = still(s, sd);
    for (const o of near[s]) {
      if (over(b, boxes[o])) {
        c += 20;
      }
    }
    return c;
  };
  for (const s of which) {
    side[s] = net.st[s].side;
    boxes[s] = box(s, side[s]);
  }
  for (let round = 0; round < 8; round++) {
    let moved = 0;
    for (const s of which) {
      let best = side[s];
      let bc = cost(s, best);
      for (const sd of MM_SIDES) {
        const c = cost(s, sd);
        if (c < bc) {
          best = sd;
          bc = c;
        }
      }
      if (best !== side[s]) {
        side[s] = best;
        boxes[s] = box(s, best);
        moved++;
      }
    }
    if (!moved) {
      break;
    }
  }
  mmPlaced.set(key, side);
  return side;
}

const lnFill = (li: number) => "var(--l" + (li + 1) + ")";
const lnText = (li: number) => "var(--l" + (li + 1) + "-tx)";
const lnOn = (li: number) => ALL_LINES[li].inkOn ? "var(--on-lt)" : "var(--on-dk)";
const f1 = (n: number) => n.toFixed(1);

/** the map's state: your lines, the line you ride, what is picked, and the view (SVG units) */
const tm = {
  lines: new Map<number, MapLine>(),
  cur: -1,
  selLine: -1,
  selSt: "",
  /** which station the panel last came up on, and when (stationTop) */
  shown: ["", 0] as [string, number],
  /** the line pointed at in Your lines or on the map (-1: none) */
  lit: -1,
  /** the line opened in Your lines, kept lit (-1: none), and whether the view is one the map moved to by itself for a
      line: then leaving it zooms out; after a move by hand it is the user's */
  foc: -1,
  auto: false,
  /** the stop list's scroll, kept when the panel is drawn again */
  lsTop: -1,
  /** the station the line's panel is on (selSt: only once it was picked, else it is the next stop), and its ticket */
  at: "",
  face: null as TicketFace | null,
  /** when a phone's panel was last pulled: the press that ends a pull presses nothing */
  pull: 0,
  view: { x: 0, y: 0, w: 0, h: 0 },
  drawn: "",
  /** the map on show, and whether 全台 is on show instead */
  net: TAIPEI_NET,
  tw: false,
  /** each map's view, kept when you switch away */
  views: new Map<string, { x: number; y: number; w: number; h: number }>(),
};

/** a station's state on line li: off (no book), done, todo (a lesson to come) or other (not a lesson of yours) */
function stState(sid: string, li: number) {
  const ml = tm.lines.get(li);
  if (!ml) {
    return "off";
  }
  const x = ml.les.find(o => o.sid === sid);
  if (!x) {
    return "other";
  }
  return x.ok ? "done" : "todo";
}

/* the station you're at: the next lesson of the line you rode last */
function hereSt() {
  const ml = tm.lines.get(tm.cur);
  return ml && ml.les.length && tm.net.lis.includes(tm.cur) ? ml.les[ml.at]?.sid || "" : "";
}

/** the map's SVG for a mode and the current selection (the view is only the viewBox, set apart). only: draw that line
    alone, with its stations (Where you are on Home) */
function mapSvg(mode: MMMode, only = -1) {
  if (tm.net.layout) {
    return layoutSvg(tm.net.layout, only);
  }
  const fz = MM_FZ[mode] / (mode === "far" ? 1 : mmK());
  /* on a phone, zoomed out and one step in, names shrink a little and any that would still sit on another name or
     station drop out (picked 2026-12-15, option C); a big screen has the room, so it keeps them all */
  const phone = mmPhone();
  const thin = mode !== "tag" && phone;
  mmNameK = thin ? (mode === "far" ? .86 : .85) : 1;
  const sel = tm.selLine;
  const dim = sel >= 0;
  const here = hereSt();
  const lessonSt = new Set<string>();
  tm.lines.forEach(ml => ml.les.forEach(x => lessonSt.add(x.sid)));
  const onSel = (sid: string) => sel >= 0 && linesAt(sid).includes(sel);
  const keep = (sid: string) => only < 0 || linesAt(sid).includes(only);
  /* tags close in; one step out on a phone only your lessons, the rest round markers on the line so the map stays calm
     (picked 2026-12-15); a big screen keeps every tag there, the empty ones faded; before any lesson, all tags */
  const tagged = (sid: string) => mode !== "far" && (!dim || onSel(sid)) && (mode === "tag" || !phone || !lessonSt.size || lessonSt.has(sid));
  const ext: Record<string, [number, number]> = {};
  const net = tm.net;
  for (const sid of Object.keys(net.st)) {
    const codes = net.st[sid].codes;
    const r = (codes.length > 1 ? 6.2 : 4.4) * fz + 1;
    ext[sid] = tagged(sid) ? [codes.reduce((a, c) => a + tagW(c), 0) * fz / 2 + 1, MM_TH * fz / 2 + 1] : [r, r];
  }
  if (here) {
    // room for the plate under the station you're at
    ext[here] = [ext[here][0] * MM_LIFT + MM_GAP * fz + 2, ext[here][1] * MM_LIFT + MM_GAP * fz + 2];
  }
  const o: string[] = [];
  const ends: [number, number, number, number, number][] = [];
  net.lis.forEach(li => {
    if (only >= 0 && li !== only) {
      return;
    }
    const on = tm.lines.has(li);
    const col = on ? lnFill(li) : "var(--rule)";
    const op = dim && li !== sel ? .22 : 1;
    net.routes[li].forEach(p => {
      const d = mmPath(p);
      o.push(`<path d="${d}" class="mm-hit" data-line="${li}"/>`);
      if (li === sel) {
        o.push(`<path d="${d}" class="mm-glow" style="stroke:${col}"/>`);
      }
      // a line you don't ride yet is a faint dotted trace at every zoom, there but behind yours (2026-12-15)
      o.push(`<path d="${d}" class="mm-ln${!on ? " mm-off" : ""}" data-l="${li}" style="stroke:${col}" opacity="${op}"/>`);
    });
    const p = net.routes[li][0];
    for (const [e, q] of [[p[0], p[1]], [p[p.length - 1], p[p.length - 2]]]) {
      const [ex, ey] = mmXY(e);
      const [qx, qy] = mmXY(q);
      const len = Math.hypot(ex - qx, ey - qy) || 1;
      ends.push([li, ex, ey, ex + (ex - qx) / len * 30 * fz, ey + (ey - qy) / len * 30 * fz]);
    }
  });
  const hs = 11 * fz;
  for (const [li, ex, ey, bx, by] of ends) {
    const on = tm.lines.has(li);
    const col = on ? lnFill(li) : "var(--rule)";
    o.push(`<g class="mm-end" data-line="${li}" data-l="${li}" opacity="${dim && li !== sel ? .22 : !on && mode === "far" ? .45 : 1}"><path d="M${f1(ex)},${f1(ey)} L${f1(bx)},${f1(by)}" style="stroke:${col}"/>`
      + `<rect x="${f1(bx - hs)}" y="${f1(by - hs)}" width="${f1(2 * hs)}" height="${f1(2 * hs)}" rx="${f1(4 * fz)}" style="fill:${col};stroke-width:${f1(1.6 * fz)}"/>`
      + `<text x="${f1(bx)}" y="${f1(by + (ALL_LINES[li].short.length > 1 ? 3.6 : 5) * fz)}" font-size="${f1((ALL_LINES[li].short.length > 1 ? 9.5 : 14) * fz)}" lang="zh-TW" style="fill:${on ? lnOn(li) : "var(--paper)"}">${ALL_LINES[li].short}</text></g>`);
  }
  /* which stations are named: with a line picked, its stations; close in, all; further out only your lessons, the rest
     a faded tag or marker with no name, so the map stays calm (2026-12-15). Before any lesson: further out all, right
     out the changes, so the map isn't bare */
  const which = Object.keys(net.st).filter(sid => keep(sid) && (dim ? onSel(sid) : mode === "tag" || lessonSt.has(sid)
    || !lessonSt.size && (mode === "mini" || linesAt(sid).length > 1)));
  const en = mode === "tag";
  const avoid = ends.map(e => [e[3] - 13 * fz, e[4] - 13 * fz, 26 * fz, 26 * fz] as [number, number, number, number]);
  /* changes to other systems on a city map: a small square with the other line's Hanzi beside the station */
  const marks: [number, number, string][] = [];
  for (const sid of Object.keys(net.st)) {
    const v = net.st[sid];
    const li = linesAt(sid)[0];
    const t = li >= METRO_LINES.length ? METRO_XFER[ALL_LINES[li].code + ":" + v.codes[0]] : "";
    if (!t || !keep(sid)) {
      continue;
    }
    const path = lineStations(li);
    const j = path.indexOf(sid);
    const nb = net.st[path[j ? j - 1 : j + 1]];
    const [x, y] = mmP(v.x, v.y);
    const off = 26 * fz;
    // beside the line: left of a line that runs down, under one that runs across
    marks.push(Math.abs(nb.y - v.y) > Math.abs(nb.x - v.x) ? [x - off - ext[sid][0] + 6 * fz, y, t] : [x, y + off + ext[sid][1] - 6 * fz, t]);
  }
  const ms = 18 * fz;
  marks.forEach(([x, y]) => avoid.push([x - ms / 2 - 2, y - ms / 2 - 2, ms + 4, ms + 4]));
  const sides = placeLabels(which, en, fz, ext, avoid, mmNameK + "|" + net.id + "|" + mode + "|" + sel + "|" + only + "|" + here + "|" + [...tm.lines.values()].map(l => l.li + ":" + l.les.length).join());
  const named = new Set(which);
  if (thin) {
    /* first come, first named: where you are, then your line now, then your other lessons; a name that would sit on
       a name already kept, or on another station, waits for a closer zoom */
    const rank = (sid: string) => sid === here ? 0 : linesAt(sid).includes(tm.cur) ? 1 : 2;
    const kept: number[][] = [];
    const over = (a: number[], b: number[]) => a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3];
    const dots = Object.keys(net.st).filter(keep).map(o => {
      const [ox, oy] = mmP(net.st[o].x, net.st[o].y);
      const [ew, eh] = ext[o];
      return [o, ox - ew, oy - eh, 2 * ew, 2 * eh] as [string, number, number, number, number];
    });
    for (const sid of [...which].sort((a, b) => rank(a) - rank(b))) {
      const [bx, by, w, h] = labelBox(sid, sides[sid], en, fz, ext[sid]);
      const bb = [bx - 2, by - 2, w + 4, h + 4];
      if (kept.some(k => over(bb, k)) || dots.some(d => d[0] !== sid && over([bx, by, w, h], d.slice(1) as number[]))) {
        named.delete(sid);
      } else {
        kept.push(bb);
      }
    }
  }
  for (const sid of Object.keys(net.st)) {
    if (!keep(sid)) {
      continue;
    }
    const v = net.st[sid];
    const [x, y] = mmP(v.x, v.y);
    const ls = linesAt(sid);
    o.push(`<g class="mm-st" data-st="${sid}" data-l="${linesAt(sid).join(" ")}" opacity="${!dim || onSel(sid) ? 1 : .3}"><circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(16 * Math.max(1, fz * .8))}" class="mm-tap"/>`);
    /* the station you're at and the one picked each get one highlight: the marker lifts onto a plate that hugs its
       shape (both tags of a change), white or black when picked, the line's colour where you are; a soft glow round the
       plate and a paper edge keep it apart from a line of the same colour */
    const lit = sid === tm.selSt || sid === here;
    if (lit) {
      const col = sid === here ? lnFill(tm.cur) : "var(--ink)";
      const g = MM_GAP * fz;
      let pl: (d: number) => string;
      if (tagged(sid)) {
        const w2 = v.codes.reduce((a, c) => a + tagW(c), 0) * fz / 2 * MM_LIFT;
        const h2 = MM_TH * fz / 2 * MM_LIFT;
        const r0 = (v.codes.length > 1 ? 4.5 : 3.5) * fz * MM_LIFT;
        pl = d => `x="${f1(x - w2 - g - d)}" y="${f1(y - h2 - g - d)}" width="${f1(2 * (w2 + g + d))}" height="${f1(2 * (h2 + g + d))}" rx="${f1(r0 + g + d)}"`;
      } else {
        const r0 = (v.codes.length > 1 ? 6.2 : 4.4) * fz * MM_LIFT;
        pl = d => `x="${f1(x - r0 - g - d)}" y="${f1(y - r0 - g - d)}" width="${f1(2 * (r0 + g + d))}" height="${f1(2 * (r0 + g + d))}" rx="${f1(r0 + g + d)}"`;
      }
      o.push(`<g class="mm-pl${sid === here ? " here" : ""}" style="--c:${col}">`
        + [[7, .06], [4.6, .12], [2.4, .22]].map(([d, op]) => `<rect ${pl(d * fz)} opacity="${op}"/>`).join("")
        + `<rect ${pl(0)} class="mm-pl-b" style="stroke-width:${f1(1.4 * fz)}"/>`
        // where you are, a thin gap of paper inside the plate, or the red tag would melt into its red plate
        + (sid === here ? `<rect ${pl(1.2 * fz - g)} class="mm-pl-g"/>` : "") + "</g>"
        + `<g transform="translate(${f1(x)} ${f1(y)}) scale(${MM_LIFT}) translate(${f1(-x)} ${f1(-y)})">`);
    }
    if (tagged(sid)) {
      const th = MM_TH * fz;
      const tot = v.codes.reduce((a, c) => a + tagW(c), 0) * fz;
      let cx = x - tot / 2;
      const y0 = y - th / 2;
      for (const c of v.codes) {
        const li = codeLine(c);
        const st = stState(sid, li);
        const tw = tagW(c) * fz;
        const [head, num] = tagParts(c);
        const fill = st === "done" ? lnFill(li) : "var(--card)";
        /* a station of your line with no lesson keeps its line's colour, faded toward the card, on a thin edge, so it
           still reads as that line while your lessons stand out (2026-12-15); a line you don't ride stays grey */
        const fade = (c: string, k: number) => "color-mix(in srgb," + c + " " + k + "%,var(--card))";
        const bd = st === "off" ? "var(--rule)" : st === "other" ? fade(lnFill(li), 50) : lnFill(li);
        const tc = st === "done" ? lnOn(li) : st === "todo" ? lnText(li) : st === "other" ? fade(lnText(li), 65) : "var(--mut)";
        const bw = st === "done" ? 0 : st === "todo" ? 2.2 * fz : 1.4 * fz;
        o.push(`<rect x="${f1(cx + .6)}" y="${f1(y0 + .6)}" width="${f1(tw - 1.2)}" height="${f1(th - 1.2)}" rx="${f1(3.5 * fz)}" style="fill:${fill};stroke:${bd};stroke-width:${f1(bw)}"/>`
          + (head ? `<text class="mm-tg" x="${f1(cx + tw / 2)}" y="${f1(y0 + th * .42)}" font-size="${f1(6.6 * fz)}" style="fill:${tc}">${head}</text>`
            + `<text class="mm-tn" x="${f1(cx + tw / 2)}" y="${f1(y0 + th * .86)}" font-size="${f1(8.6 * fz)}" style="fill:${tc}">${num}</text>`
            : `<text class="mm-tn" x="${f1(cx + tw / 2)}" y="${f1(y0 + th * .66)}" font-size="${f1(7.8 * fz)}" style="fill:${tc}">${num}</text>`));
        cx += tw;
      }
      if (v.codes.length > 1) {
        o.push(`<rect x="${f1(x - tot / 2 - 1)}" y="${f1(y0 - 1)}" width="${f1(tot + 2)}" height="${f1(th + 2)}" rx="${f1(4.5 * fz)}" class="mm-fr" style="stroke-width:${f1(2.2 * fz)}"/>`);
      }
    } else if (v.codes.length > 1) {
      o.push(`<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(6.2 * fz)}" class="mm-x" style="stroke-width:${f1(1.6 * fz)}"/>`);
      for (const li of ls) {
        if (stState(sid, li) === "done") {
          o.push(`<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(2.8 * fz)}" style="fill:${lnFill(li)}"/>`);
        }
      }
    } else {
      const li = ls[0];
      const st = stState(sid, li);
      o.push(`<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(4.4 * fz)}" style="fill:${st === "done" ? lnFill(li) : "var(--outl)"};stroke:${st === "off" ? "var(--rule)" : lnFill(li)};stroke-width:${f1((st === "todo" ? 2.2 : 1.5) * fz)}"/>`);
    }
    if (lit) {
      o.push("</g>");
    }
    if (named.has(sid)) {
      const [bx, by, w, , anc] = labelBox(sid, sides[sid], en, fz, ext[sid]);
      const fzh = 13 * fz * mmNameK;
      const zx = anc === "start" ? bx : anc === "end" ? bx + w : bx + w / 2;
      o.push(`<text class="mm-z${lessonSt.has(sid) ? " k" : " n"}" lang="zh-TW" x="${f1(zx)}" y="${f1(by + fzh * .88)}" text-anchor="${anc}" font-size="${f1(fzh)}">${escH(v.zh)}</text>`);
      if (en) {
        o.push(`<text class="mm-e${lessonSt.has(sid) ? "" : " n"}" x="${f1(zx)}" y="${f1(by + fzh + 8.5 * fz + .5)}" text-anchor="${anc}" font-size="${f1(8.5 * fz)}">${escH(v.en)}</text>`);
      }
    }
    o.push("</g>");
  }
  for (const [x, y, t] of marks) {
    const xl = ALL_LINES.findIndex(l => l.short === t);
    const fill = xl >= 0 ? lnFill(xl) : "var(--mut)";
    const tc = xl >= 0 ? lnOn(xl) : "var(--card)";
    o.push(`<g class="mm-xm"><rect x="${f1(x - ms / 2)}" y="${f1(y - ms / 2)}" width="${f1(ms)}" height="${f1(ms)}" rx="${f1(4 * fz)}" style="fill:${fill};stroke-width:${f1(1.4 * fz)}"/>`
      + `<text x="${f1(x)}" y="${f1(y + ([...t].length > 1 ? 2.9 : 3.6) * fz)}" font-size="${f1(([...t].length > 1 ? 7.6 : 11) * fz)}" lang="zh-TW" style="fill:${tc}">${t}</text></g>`);
  }
  return o.join("");
}

/** Taipei's map from its traced layout (N7b, src/metro-map.ts): drawn once at one size, as every name and tag has its
    place at every zoom; zooming only moves the view, and English names and the tags' letters and numbers fade in as
    they grow big enough to read (--en, --tn, set by drawMap). A line you ride is in its colour, the rest a grey dotted
    trace; a lesson station is outlined in its line's colour, a stamped one filled. only: that line alone (Where you are) */
function layoutSvg(L: MetroMap, only = -1) {
  const k = G.k;
  const sel = tm.selLine;
  const dim = sel >= 0;
  const here = hereSt();
  const net = tm.net;
  const lessonSt = new Set<string>();
  tm.lines.forEach(ml => ml.les.forEach(x => lessonSt.add(x.sid)));
  const onSel = (sid: string) => sel >= 0 && linesAt(sid).includes(sel);
  const keep = (sid: string) => only < 0 || linesAt(sid).includes(only);
  const o: string[] = [];
  const draw = net.draw ?? net.routes;
  net.lis.forEach(li => {
    if (only >= 0 && li !== only) {
      return;
    }
    const on = tm.lines.has(li);
    const col = on ? lnFill(li) : "var(--rule)";
    const op = dim && li !== sel ? .22 : 1;
    draw[li].forEach(p => {
      const d = mmPath(p);
      o.push(`<path d="${d}" class="mm-hit" data-line="${li}"/>`);
      if (li === sel) {
        o.push(`<path d="${d}" class="mm-glow" style="stroke:${col}"/>`);
      }
      o.push(`<path d="${d}" class="mm-ln${!on ? " mm-off" : ""}" data-l="${li}" style="stroke:${col}" opacity="${op}"/>`);
    });
  });
  // the end squares, apart from the end tag (E2), with the line's Hanzi at both ends (B1)
  const bs = 18 * k;
  for (const [code, bx0, by0] of L.BADGE) {
    const li = ALL_LINES.findIndex(l => l.code === code);
    if (only >= 0 && li !== only) {
      continue;
    }
    const on = tm.lines.has(li);
    const [bx, by] = mmP(bx0, by0);
    o.push(`<g class="mm-end" data-line="${li}" data-l="${li}" opacity="${dim && li !== sel ? .22 : 1}"><rect x="${f1(bx - bs / 2)}" y="${f1(by - bs / 2)}" width="${f1(bs)}" height="${f1(bs)}" rx="${f1(bs * .24)}" style="fill:${on ? lnFill(li) : "var(--rule)"};stroke-width:${f1(2.4 * k)}"/>`
      + `<text x="${f1(bx)}" y="${f1(by)}" dominant-baseline="central" font-size="${f1(bs * .68)}" lang="zh-TW" style="fill:${on ? lnOn(li) : "var(--paper)"}">${ALL_LINES[li].short}</text></g>`);
  }
  const TH = L.TH * k;
  const tw = (c: string) => (tagParts(c)[1].length > 2 ? 1.25 : 1) * L.TW * k;
  const gap = L.GAP * k;
  /* one tag: letter over number, in its state's colours (as mapSvg's tags) */
  const tag = (c: string, sid: string, cx: number, y: number) => {
    const li = codeLine(c);
    const st = stState(sid, li);
    const w = tw(c);
    const [head, num] = tagParts(c);
    const fade = (x: string, n: number) => "color-mix(in srgb," + x + " " + n + "%,var(--card))";
    const fill = st === "done" ? lnFill(li) : "var(--card)";
    const bd = st === "off" ? "var(--rule)" : st === "other" ? fade(lnFill(li), 50) : lnFill(li);
    const tc = st === "done" ? lnOn(li) : st === "todo" ? lnText(li) : st === "other" ? fade(lnText(li), 65) : "var(--mut)";
    const bw = st === "done" ? 0 : st === "todo" ? 2.4 * k : 1.6 * k;
    return `<rect x="${f1(cx - w / 2 + bw / 2)}" y="${f1(y - TH / 2 + bw / 2)}" width="${f1(w - bw)}" height="${f1(TH - bw)}" rx="${f1(TH * .2)}" style="fill:${fill};stroke:${bd};stroke-width:${f1(bw)}"/>`
      + `<text class="mm-tg" x="${f1(cx)}" y="${f1(y - TH * .06)}" font-size="${f1(TH * .34)}" style="fill:${tc}">${head}</text>`
      + `<text class="mm-tn" x="${f1(cx)}" y="${f1(y + TH * .36)}" font-size="${f1(TH * .44)}" style="fill:${tc}">${num}</text>`;
  };
  for (const sid of Object.keys(net.st)) {
    if (!keep(sid)) {
      continue;
    }
    const [x, y] = mmXY(sid);
    const codes = L.C[sid] ?? net.st[sid].codes;
    const split = L.SPLIT[sid];
    const lit = sid === tm.selSt || sid === here;
    o.push(`<g class="mm-st" data-st="${sid}" data-l="${linesAt(sid).join(" ")}" opacity="${!dim || onSel(sid) ? 1 : .3}"><circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(TH)}" class="mm-tap"/>`);
    if (split) {
      // 板橋: its tags apart, joined by a dotted passage, as on the poster
      for (const p of Object.values(split)) {
        const [px, py] = mmP(p[0], p[1]);
        o.push(`<path d="M${f1(x)},${f1(y)} L${f1(px)},${f1(py)}" class="mm-pass" style="stroke-width:${f1(4 * k)};stroke-dasharray:${f1(4 * k)} ${f1(3 * k)}"/><circle cx="${f1(px)}" cy="${f1(py)}" r="${f1(TH * .8)}" class="mm-tap"/>`);
      }
    }
    const parts: [string, number, number][] = split ? codes.map(c => {
      const p = split[c];
      return [c, ...(p ? mmP(p[0], p[1]) : [x, y])] as [string, number, number];
    }) : [];
    const tot = split ? 0 : codes.reduce((a, c) => a + tw(c), 0) + gap * (codes.length - 1);
    /* the station you're at and the one picked each get one highlight: the tags lift onto a plate that hugs them, ink
       when picked, the line's colour where you are (as mapSvg's) */
    if (lit) {
      const col = sid === here ? lnFill(tm.cur) : "var(--ink)";
      const g = MM_GAP * k * 1.15;
      const boxes = split ? parts.map(([c, px, py]) => [px, py, tw(c) / 2, TH / 2]) : [[x, y, tot / 2, TH / 2]];
      const pl = (b: number[], d: number) => `x="${f1(b[0] - b[2] * MM_LIFT - g - d)}" y="${f1(b[1] - b[3] * MM_LIFT - g - d)}" width="${f1(2 * (b[2] * MM_LIFT + g + d))}" height="${f1(2 * (b[3] * MM_LIFT + g + d))}" rx="${f1(TH * .24 + g + d)}"`;
      o.push(`<g class="mm-pl${sid === here ? " here" : ""}" style="--c:${col}">`
        + boxes.map(b => [[7, .06], [4.6, .12], [2.4, .22]].map(([d, op]) => `<rect ${pl(b, d * k)} opacity="${op}"/>`).join("")
          + `<rect ${pl(b, 0)} class="mm-pl-b" style="stroke-width:${f1(1.6 * k)}"/>`
          + (sid === here ? `<rect ${pl(b, 1.2 * k - g)} class="mm-pl-g"/>` : "")).join("") + "</g>"
        + `<g transform="translate(${f1(x)} ${f1(y)}) scale(${MM_LIFT}) translate(${f1(-x)} ${f1(-y)})">`);
    }
    if (split) {
      for (const [c, px, py] of parts) {
        o.push(tag(c, sid, px, py));
      }
    } else {
      if (codes.length > 1) {
        o.push(`<rect x="${f1(x - tot / 2)}" y="${f1(y - TH / 2)}" width="${f1(tot)}" height="${f1(TH)}" rx="${f1(TH * .22)}" class="mm-fb"/>`);
      }
      let cx = x - tot / 2;
      for (const c of codes) {
        o.push(tag(c, sid, cx + tw(c) / 2, y));
        cx += tw(c) + gap;
      }
      if (codes.length > 1) {
        const lw = 2 * k;
        o.push(`<rect x="${f1(x - tot / 2 - lw * .6)}" y="${f1(y - TH / 2 - lw * .6)}" width="${f1(tot + lw * 1.2)}" height="${f1(TH + lw * 1.2)}" rx="${f1(TH * .24)}" class="mm-fr" style="stroke-width:${f1(lw)}"/>`);
      }
    }
    if (lit) {
      o.push("</g>");
    }
    const q = L.P[sid];
    if (q) {
      const [bx, by] = mmP(q.b[0], q.b[1]);
      const bw = q.b[2] * k;
      const fz = L.fz * k;
      const fe = L.fe * k;
      const tx = q.an === "start" ? bx : q.an === "end" ? bx + bw : bx + bw / 2;
      const ls = lessonSt.has(sid);
      q.zl.forEach((t, i) => o.push(`<text class="mm-z${ls ? " k" : " n"}" lang="zh-TW" x="${f1(tx)}" y="${f1(by + fz * 1.05 * i + fz * .88)}" text-anchor="${q.an}" font-size="${f1(fz)}">${escH(t)}</text>`));
      q.el.forEach((t, j) => o.push(`<text class="mm-e${ls ? "" : " n"}" x="${f1(tx)}" y="${f1(by + q.zl.length * fz * 1.05 + fe * 1.1 * j + fe * .9)}" text-anchor="${q.an}" font-size="${f1(fe)}">${escH(t)}</text>`));
    }
    o.push("</g>");
  }
  return o.join("");
}

/* screen px per SVG unit decides the mode */
const mmScale = () => $("tmap").clientWidth / tm.view.w;
/** px down the map's right side that the zoom buttons take */
const MM_CTL = 64;
/* a phone sees less of the city at once, so its closer views start a quarter sooner, drawn a third bigger so they stay
   as big on screen (2026-12-15: on a phone it took too much zooming to reach them) */
let mmMq: MediaQueryList | undefined;
const mmPhone = () => !(mmMq ??= matchMedia("(min-width:1024px)")).matches;
const mmK = () => mmPhone() ? .75 : 1;
const modeAt = (s: number): MMMode => s >= .8 * mmK() ? "tag" : s >= .4 * mmK() ? "mini" : "far";
/** a zoom button's step: 1.6×, and on a phone always far enough to reach the next view, or to leave this one */
function mmStep(s: number, z: number, net = tm.net) {
  const k = z > 0 ? 1.6 : 1 / 1.6;
  if (!mmPhone() || tm.tw || !s || net.layout) {
    return k;
  }
  const t = [.4 * mmK(), .8 * mmK()];
  if (z > 0) {
    const n = t.find(x => x > s * 1.001);
    return n ? Math.min(2.5, Math.max(k, n * 1.05 / s)) : k;
  }
  const p = t.filter(x => x <= s).pop();
  return p ? Math.min(k, p * .95 / s) : k;
}

/** the closest a map goes, in screen px per SVG unit: a traced map until its names are about 22 px */
const mmMaxS = (net: MetroNet) => net.layout ? 22 / (net.layout.fz * MM_KL) : 2.6;
const mmRamp = (a: number, b: number, t: number) => Math.min(1, Math.max(0, (t - a) / (b - a)));
/** on a traced map, English names fade in as they grow from 4 to 6.5 px on screen, tag letters and numbers from 3 to
    5 px (the zoom demo's picks); other maps show or hide them by mode, so they stay at full */
function mmFade(box: HTMLElement, net: MetroNet | undefined, s: number) {
  const L = net && net.layout;
  const en = L ? mmRamp(4, 6.5, L.fe * MM_KL * s).toFixed(2) : "";
  const tn = L ? mmRamp(3, 5, L.TH * .44 * MM_KL * s).toFixed(2) : "";
  if (box.style.getPropertyValue("--en") !== en) {
    box.style.setProperty("--en", en);
  }
  if (box.style.getPropertyValue("--tn") !== tn) {
    box.style.setProperty("--tn", tn);
  }
  // faded right out, they aren't drawn at all: the whole city draws faster
  box.classList.toggle("en0", en === "0.00");
  box.classList.toggle("tn0", tn === "0.00");
}

/** moves a view to another in about 250 ms, easing out, round the one point the two views share (so a zoom stays on
    the finger or cursor); with reduced motion it jumps there. A finger, the wheel or another glide stops it */
let mmGl = 0;
function glide(set: (v: MMView) => void, from: MMView, to: MMView, done: () => void, ms = 250) {
  cancelAnimationFrame(mmGl);
  mmGl = 0;
  if (lessMotion() || Math.abs(to.w - from.w) < 1e-3 && Math.hypot(to.x - from.x, to.y - from.y) < .5) {
    set(to);
    done();
    return;
  }
  const t0 = performance.now();
  const zoom = Math.abs(to.w - from.w) > 1e-6 * from.w;
  const px = zoom ? (to.x * from.w - from.x * to.w) / (from.w - to.w) : 0;
  const py = zoom ? (to.y * from.h - from.y * to.h) / (from.h - to.h) : 0;
  const step = (t: number) => {
    const p = Math.min(1, (t - t0) / ms);
    const e = 1 - Math.pow(1 - p, 3);
    const w = from.w * Math.pow(to.w / from.w, e);
    const h = w * from.h / from.w;
    set(p >= 1 ? to : zoom ? { x: px - (px - from.x) * w / from.w, y: py - (py - from.y) * h / from.h, w, h } : { x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e, w, h });
    if (p < 1) {
      mmGl = requestAnimationFrame(step);
    } else {
      mmGl = 0;
      done();
    }
  };
  mmGl = requestAnimationFrame(step);
}
const stopGlide = () => {
  cancelAnimationFrame(mmGl);
  mmGl = 0;
};
/** stops whatever a finger, the wheel or a zoom button still has the map doing */
let mmFl = 0;
function stopHand() {
  stopGlide();
  cancelAnimationFrame(mmFl);
  cancelAnimationFrame(mmQ);
  mmFl = mmQ = 0;
  clearTimeout(mmStill);
}
/** a move by hand: the map stops moving by itself at once, and the view is left alone from here on */
function byHand() {
  stopMove();
  tm.auto = false;
}

/** draws the map's shapes again, only when the mode or what is picked changed (or force). s: the scale it will show at */
function paintMap(force = false, s = mmScale()) {
  const svg = $("tmap").querySelector("svg")!;
  const mode = modeAt(s || 1);
  // a traced map is drawn once whatever the zoom
  const key = (tm.tw ? "tw" : tm.net.id + "|" + (tm.net.layout ? "" : mode)) + "|" + tm.selLine + "|" + tm.selSt + "|" + tm.cur;
  // on its way somewhere: the names look as they will there
  mmFade($("tmap"), tm.tw ? undefined : tm.net, mvTo ? $("tmap").clientWidth / mvTo.w : mmScale());
  if (force || key !== tm.drawn) {
    svg.querySelector(".mm-g")!.innerHTML = tm.tw ? twSvg() : mapSvg(mode);
    tm.drawn = key;
    paintLit();
    $("tmap").dataset.mode = tm.tw ? "tw" : mode;
    $("tmap").classList.toggle("lay", !tm.tw && !!tm.net.layout);
  }
}

/** shows the view, drawn sharp for its zoom, its shapes drawn again when they changed (or force). While the map moves by
    itself only the shapes are: the move has its own pictures (src/map-move.ts) */
function drawMap(force = false) {
  if (!$("tmap").querySelector("svg") || !tm.view.w) {
    return;
  }
  paintMap(force);
  if (mvTo) {
    return;
  }
  const v = tm.view;
  const s = mmScale();
  if (s) {
    // a quarter of the box past each edge too, so a move shows map, not blank, until drawn
    const [px, py] = [Math.round(v.w * s * MM_PAD) / s, Math.round(v.h * s * MM_PAD) / s];
    drawPic({ x: v.x - px, y: v.y - py, w: v.w + 2 * px, h: v.h + 2 * py, s });
  }
}

/* while the map moves (a finger, the wheel, a glide), the SVG drawn last is only moved and scaled (a transform the GPU
   does; css: will-change), and drawn again for real once it stops, or sooner when the move would show past its edge or
   blur it. Drawing it is the slow part: with the traced map every name is always there (2026-12-17: zooming took
   150-270 ms a frame on a slow phone) */
const MM_PAD = .25;
function moveMap() {
  const bw = $("tmap").clientWidth;
  const v = tm.view;
  if (!mmPic || !bw || !v.w) {
    drawMap();
    return;
  }
  const k = bw / v.w / mmPic.s;
  // out past what is drawn, or blurred past 3 times: drawn again now
  if (k < .33 || k > 3 || !holds(mmPic, v)) {
    drawMap();
    return;
  }
  placePic();
}

/* while a finger or the wheel moves the map: it moves at most once a frame (a phone sends more moves than that), and
   is drawn for real once it stops */
let mmQ = 0, mmStill = 0;
function drawSoon() {
  if (!mmQ) {
    mmQ = requestAnimationFrame(() => {
      mmQ = 0;
      moveMap();
    });
  }
  clearTimeout(mmStill);
  mmStill = setTimeout(() => {
    drawMap();
  }, 150);
}

/** keeps the view on the map, between the whole map and close in, and the box's shape */
function clampView(v: MMView = tm.view) {
  // a view that is not numbers would freeze WebKit when drawn: the whole map instead
  if (![v.x, v.y, v.w, v.h].every(Number.isFinite)) {
    Object.assign(v, { x: 0, y: 0, w: maxW(), h: 1 });
  }
  const box = $("tmap");
  const bw = box.clientWidth || 360;
  const bh = box.clientHeight || 400;
  const [W, H] = tm.tw ? [TW_W, TW_H] : [G.w, G.h];
  const w = Math.min(maxW(), Math.max(bw / (tm.tw ? 6 : mmMaxS(tm.net)), v.w));
  const cx = v.x + v.w / 2;
  const cy = v.y + v.h / 2;
  v.w = w;
  v.h = w * bh / bw;
  v.x = Math.min(Math.max(cx - v.w / 2, -v.w / 3), W - v.w * 2 / 3);
  // the part not under a card or Your lines: the map's foot can come up into it
  const vh = v.h * visH() / bh;
  v.y = Math.min(Math.max(cy - v.h / 2, -v.h / 3), H - vh * 2 / 3);
  // the whole map fits one way: it sits in the middle that way
  if (v.w >= W * .999) {
    v.x = (W - v.w) / 2;
  }
  if (vh >= H * .999) {
    v.y = (H - vh) / 2;
  }
}

/** the view's widest: the whole map in the box */
function maxW() {
  const box = $("tmap");
  const bw = box.clientWidth || 360;
  const bh = box.clientHeight || 400;
  const [W, H] = tm.tw ? [TW_W, TW_H] : [G.w, G.h];
  return Math.max(W, H * bw / Math.min(bh, visH()));
}
/** the whole map in the box */
function wholeView(): MMView {
  const v = { x: 0, y: 0, w: maxW(), h: 1 };
  clampView(v);
  return v;
}

/** how much of the map's height you can see: on a phone an open card, or Your lines pulled up, covers its foot, so the
    map can zoom out until all of it fits above that */
function visH() {
  const box = $("tmap");
  const bh = box.clientHeight || 400;
  const pan = $("tpan");
  if (trlDock() && (trlO || !pan.classList.contains("hid"))) {
    // Your lines at the stop it is at, which it may still be sliding to; pulled right up it only covers more of the whole
    // map, which stays the size it has at one row (a line picked there still fits above it)
    const stop = tm.foc >= 0 ? trlO : Math.min(trlO, 1);
    // and a panel still sliding in: where it will stand, not where it is this frame
    const top = pan.classList.contains("hid") ? innerHeight - trlTabs() - trlTall(stop) : pan.getBoundingClientRect().top - new DOMMatrix(getComputedStyle(pan).transform).m42;
    const t = top - box.getBoundingClientRect().top;
    if (t > 120 && t < bh) {
      return t;
    }
  }
  return bh;
}

/** centres the view on a point (SVG units) at a scale (screen px per unit) */
function viewAt(x: number, y: number, s: number, anim = false) {
  const box = $("tmap");
  if (!box.clientWidth) {
    return;
  }
  const bw = box.clientWidth || 360;
  const bh = box.clientHeight || 400;
  /* the point sits in the middle of the map left of the zoom buttons, so they don't cover it or its name */
  const v = { x: x - (bw - MM_CTL) / s / 2, y: y - bh / s / 2, w: bw / s, h: bh / s };
  clampView(v);
  if (anim) {
    moveTo(v);
  } else {
    stopHand();
    stopMove();
    tm.view = v;
    drawMap();
  }
}

/** from a view to the one now set: glides there (anim and a view to start from), else draws it */
function glideTo(from: MMView, anim: boolean) {
  const to = { ...tm.view };
  if (!anim || !from.w) {
    stopGlide();
    drawMap();
    return;
  }
  tm.view = from;
  glide(v => {
    tm.view = v;
    moveMap();
  }, from, to, () => {
    drawMap();
  });
}

/** zooms by k round a point of the box (px from its top left; default its middle), which stays put */
function zoomBy(k: number, px?: number, py?: number, soon = false, anim = false) {
  byHand();
  const box = $("tmap");
  // a zoom while one glides goes on from where that one was heading
  const v = anim && mmGl && mmTo ? mmTo : tm.view;
  const from = { ...tm.view };
  const fx = (px ?? box.clientWidth / 2) / box.clientWidth;
  const fy = (py ?? box.clientHeight / 2) / box.clientHeight;
  const ax = v.x + v.w * fx;
  const ay = v.y + v.h * fy;
  const w = v.w / k;
  const h = v.h / k;
  tm.view = { x: ax - w * fx, y: ay - h * fy, w, h };
  clampView();
  if (anim) {
    mmTo = { ...tm.view };
    glideTo(from, true);
  } else if (soon) {
    stopGlide();
    drawSoon();
  } else {
    stopGlide();
    drawMap();
  }
}
let mmTo: MMView | null = null;

/** the scale that fits points (SVG units) in the box, with room round them */
function fitScale(pts: [number, number][], pad = 160) {
  const box = $("tmap");
  const xs = pts.map(p => p[0]);
  const ys = pts.map(p => p[1]);
  return Math.min(((box.clientWidth || 360) - MM_CTL) / (Math.max(...xs) - Math.min(...xs) + pad), (box.clientHeight || 400) / (Math.max(...ys) - Math.min(...ys) + pad));
}
const midOf = (pts: [number, number][]): [number, number] => {
  const xs = pts.map(p => p[0]);
  const ys = pts.map(p => p[1]);
  return [(Math.max(...xs) + Math.min(...xs)) / 2, (Math.max(...ys) + Math.min(...ys)) / 2];
};

/** close in on the station you're at (or Taipei Main Station before any book). A city map opens halfway between your
    next station and your whole line there; all of Taiwan shows whole */
function mapHome(anim = false) {
  if (tm.tw) {
    viewAt(TW_W / 2, TW_H / 2, .01, anim);
    return;
  }
  const net = tm.net;
  const sid = hereSt();
  if (net === TAIPEI_NET) {
    const [x, y] = mmXY(sid || "taipeimain");
    viewAt(x, y, 1, anim);
    return;
  }
  const li = net.lis.find(x => x === tm.cur) ?? net.lis.find(x => tm.lines.has(x));
  const all = li === undefined ? Object.keys(net.st).map(mmXY) : net.routes[li].flat().map(mmXY);
  const s0 = Math.min(fitScale(all), 1);
  if (!sid) {
    const [x, y] = midOf(all);
    viewAt(x, y, s0, anim);
    return;
  }
  const [hx, hy] = mmXY(sid);
  const [mx, my] = midOf(all);
  viewAt((hx + mx) / 2, (hy + my) / 2, Math.sqrt(s0 * Math.max(s0, 1)), anim);
}

/* Home on a computer: Where you are (canvas MT5-PC-Today D2). The line you ride alone, so it is light to draw, to drag,
   zoom (wheel, + and −) and tap: a station shows its name and lesson, with Open in Trip; the pin goes back to where you
   are. Its own view, apart from Trip's map. */
const wh = { li: -1, net: TAIPEI_NET, g: G, view: { x: 0, y: 0, w: 0, h: 0 }, sel: "", drawn: "" };

/** runs f with Where you are's map in place of Trip's (the drawing reads tm.net, G and what is picked) */
function onWh<T>(f: () => T): T {
  const [n, g, sl, ss] = [tm.net, G, tm.selLine, tm.selSt];
  tm.net = wh.net;
  G = wh.g;
  tm.selLine = -1;
  tm.selSt = wh.sel;
  try {
    return f();
  } finally {
    [tm.net, G, tm.selLine, tm.selSt] = [n, g, sl, ss];
  }
}

/** the line's stations (SVG units), for the view's widest and its start */
const whPts = () => onWh(() => wh.net.routes[wh.li].flat().map(mmXY));

function whClamp() {
  const box = $("tdmpb");
  const bw = box.clientWidth || 400;
  const bh = box.clientHeight || 280;
  const pts = whPts();
  const xs = pts.map(p => p[0]);
  const ys = pts.map(p => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs) - 120, Math.max(...xs) + 120, Math.min(...ys) - 120, Math.max(...ys) + 120];
  const v = wh.view;
  const w = Math.min(Math.max(x1 - x0, (y1 - y0) * bw / bh), Math.max(bw / mmMaxS(wh.net), v.w));
  const cx = v.x + v.w / 2;
  const cy = v.y + v.h / 2;
  v.w = w;
  v.h = w * bh / bw;
  v.x = Math.min(Math.max(cx - v.w / 2, x0 - v.w / 3), x1 - v.w * 2 / 3);
  v.y = Math.min(Math.max(cy - v.h / 2, y0 - v.h / 3), y1 - v.h * 2 / 3);
}

/** back to the station you're at, between it and the whole line (the line's middle before its first lesson) */
function whHome() {
  const box = $("tdmpb");
  const bw = box.clientWidth || 400;
  const bh = box.clientHeight || 280;
  const pts = whPts();
  const [mx, my] = midOf(pts);
  const xs = pts.map(p => p[0]);
  const ys = pts.map(p => p[1]);
  const fit = Math.min(bw / (Math.max(...xs) - Math.min(...xs) + 160), bh / (Math.max(...ys) - Math.min(...ys) + 160));
  const sid = tm.cur === wh.li ? onWh(hereSt) : "";
  const s = sid ? Math.max(fit, .9) : fit;
  let [x, y] = sid ? onWh(() => mmXY(sid)) : [mx, my];
  /* the station off the middle, towards the rest of its line, so an end station doesn't leave half the map bare */
  const lean = (to: number, from: number, most: number) => Math.min(most, Math.max(-most, to - from));
  x += lean(mx, x, bw / s * .28);
  y += lean(my, y, bh / s * .28);
  wh.view = { x: x - bw / s / 2, y: y - bh / s / 2, w: bw / s, h: bh / s };
  whClamp();
}

function whDraw(force = false) {
  const svg = $("tdmpb").querySelector("svg");
  if (!svg || !wh.view.w) {
    return;
  }
  const mode = modeAt($("tdmpb").clientWidth / wh.view.w);
  const key = wh.li + "|" + (wh.net.layout ? "" : mode) + "|" + wh.sel + "|" + tm.cur;
  mmFade($("tdmpb"), wh.net, $("tdmpb").clientWidth / wh.view.w);
  if (force || key !== wh.drawn) {
    svg.querySelector(".mm-g")!.innerHTML = onWh(() => mapSvg(mode, wh.li));
    wh.drawn = key;
  }
  const v = wh.view;
  svg.setAttribute("viewBox", [v.x, v.y, v.w, v.h].map(f1).join(" "));
}

function whZoom(k: number, px?: number, py?: number, anim = false) {
  const box = $("tdmpb");
  const v = wh.view;
  const from = { ...v };
  const fx = (px ?? box.clientWidth / 2) / box.clientWidth;
  const fy = (py ?? box.clientHeight / 2) / box.clientHeight;
  const ax = v.x + v.w * fx;
  const ay = v.y + v.h * fy;
  wh.view = { x: ax - v.w / k * fx, y: ay - v.h / k * fy, w: v.w / k, h: v.h / k };
  whClamp();
  if (!anim) {
    whDraw();
    return;
  }
  const to = { ...wh.view };
  wh.view = from;
  glide(q => {
    wh.view = q;
    whDraw();
  }, from, to, () => whDraw());
}

/** a tapped station: its names and lesson, and Open in Trip; none puts the card away */
function whPick(sid: string) {
  wh.sel = sid;
  const c = $("tdmpb").querySelector<HTMLElement>(".wh-c")!;
  c.classList.toggle("hid", !sid);
  whDraw();
  if (!sid) {
    return;
  }
  const v = wh.net.st[sid];
  const ml = tm.lines.get(wh.li);
  const i = ml ? ml.les.findIndex(x => x.sid === sid) : -1;
  const st = !ml || i < 0 ? "No lesson here" : (ml.les[i].plan ? stopSays(ml.les[i]) : "Lesson " + (i + 1) + " of " + ml.les.length) + (ml.les[i].ok ? " · stamped" : i === ml.at ? " · next" : "");
  c.innerHTML = `<div><b lang="zh-TW">${escH(v.zh)}</b><span>${escH(v.en)}</span><small>${st}</small></div>`
    + `<button class="lnk" type="button">Open in Trip</button><button class="ib" type="button" aria-label="Close" title="Close">${ic("x")}</button>`;
  const li = wh.li;
  c.querySelector<HTMLElement>(".lnk")!.onclick = () => trip().then(() => {
    if (tm.tw || tm.net !== netOf(li)) {
      dropPanel();
      setNet(netOf(li));
    }
    openStation(sid, li);
  });
  c.querySelector<HTMLElement>(".ib")!.onclick = () => whPick("");
}

function whGestures(svg: SVGSVGElement) {
  let last: { x: number; y: number } | null = null;
  let down: { x: number; y: number; moved: boolean } | null = null;
  svg.addEventListener("pointerdown", e => {
    svg.setPointerCapture(e.pointerId);
    last = { x: e.clientX, y: e.clientY };
    down = { x: e.clientX, y: e.clientY, moved: false };
  });
  svg.addEventListener("pointermove", e => {
    if (!last || !down) {
      return;
    }
    if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) {
      down.moved = true;
    }
    if (down.moved) {
      const r = svg.getBoundingClientRect();
      wh.view.x -= (e.clientX - last.x) * wh.view.w / r.width;
      wh.view.y -= (e.clientY - last.y) * wh.view.h / r.height;
      whClamp();
      whDraw();
    }
    last = { x: e.clientX, y: e.clientY };
  });
  const up = (e: PointerEvent) => {
    if (e.type === "pointerup" && down && !down.moved) {
      const el = document.elementFromPoint(e.clientX, e.clientY);
      const st = el ? el.closest<SVGElement>("[data-st]") : null;
      whPick(st ? st.dataset.st! : "");
    }
    last = down = null;
  };
  svg.addEventListener("pointerup", up);
  svg.addEventListener("pointercancel", up);
  svg.addEventListener("wheel", e => {
    e.preventDefault();
    const r = svg.getBoundingClientRect();
    whZoom(Math.exp(-e.deltaY * (e.deltaMode ? 40 : 1) / 400), e.clientX - r.left, e.clientY - r.top);
  }, { passive: false });
}

function paintWhere() {
  const box = $("tdmpb");
  const li = tm.lines.has(tm.cur) ? tm.cur : [...tm.lines.keys()][0] ?? -1;
  if (!box.clientWidth || !box.clientHeight || li < 0) {
    if (li < 0) {
      box.textContent = "";
      wh.li = -1;
    }
    return;
  }
  if (!box.querySelector("svg")) {
    box.innerHTML = '<svg role="img"><g class="mm-g"></g></svg><div class="wh-c hid"></div>'
      + '<div class="mm-ctl"><div class="mm-zm">'
      + '<button class="ib" type="button" data-z="1" aria-label="Zoom in" title="Zoom in">' + ic("plus") + "</button>"
      + '<button class="ib" type="button" data-z="-1" aria-label="Zoom out" title="Zoom out">' + ic("minus") + "</button>"
      + '<button class="ib" type="button" data-z="0" aria-label="Where you are" title="Where you are">' + ic("pin") + "</button></div></div>";
    whGestures(box.querySelector("svg")!);
    box.querySelectorAll<HTMLElement>(".mm-ctl button").forEach(b => b.onclick = () => {
      const z = +b.dataset.z!;
      if (z) {
        whZoom(mmStep($("tdmpb").clientWidth / wh.view.w, z, wh.net), undefined, undefined, true);
      } else {
        whHome();
        whDraw();
      }
    });
    wh.li = -1;
  }
  if (li !== wh.li || !wh.view.w) {
    wh.li = li;
    wh.net = netOf(li);
    wh.g = geoOf(wh.net);
    wh.sel = "";
    box.querySelector(".wh-c")!.classList.add("hid");
    whHome();
  } else {
    whClamp();
  }
  box.querySelector("svg")!.setAttribute("aria-label", "Map of the " + ALL_LINES[li].en + (tm.cur === li ? ", round the station you're at" : "") + ". Drag to move, scroll to zoom, tap a station for its lesson.");
  whDraw(true);
}
/* here and not in home.js, which loads first: a size change can come before this script has run */
/* drawn in the next frame, not inside the observer: a redraw that moves anything on the page then is just another
   change, not a "ResizeObserver loop" error */
new ResizeObserver(() => requestAnimationFrame(() => paintWhere())).observe($("tdmpb"));

/* drag, pinch, scroll; a tap that hardly moved picks a station or a line, or puts back the whole map. Like a maps app
   (a beta tester's idea, 2026-12-16): a drag let go while moving glides on and slows down, a pinch also moves the map
   with the fingers, a double tap zooms in on that spot, a mouse wheel's notch zooms smoothly. Reduced motion: no glide,
   each zoom a jump */
function mapGestures(svg: SVGSVGElement) {
  const pts = new Map<number, { x: number; y: number }>();
  let down: { x: number; y: number; t: number; moved: boolean } | null = null;
  let pinch = 0;
  let mid: [number, number] | null = null;
  // the last moves of a drag, for its speed when let go
  let trail: [number, number, number][] = [];
  let lastTap: { x: number; y: number; t: number } | null = null;
  // a tap waits this long for a second one before it picks (as a maps app's): a double tap only zooms
  let tapT = 0;
  /* glides on at the speed it was let go (px per ms), slowing by about 6% a frame; stops when slow or at the map's edge */
  const fling = (vx: number, vy: number) => {
    let last = performance.now();
    const step = (t: number) => {
      const dt = Math.min(40, t - last);
      last = t;
      const r = $("tmap").getBoundingClientRect();
      const v = tm.view;
      const [x0, y0] = [v.x, v.y];
      v.x -= vx * dt * v.w / r.width;
      v.y -= vy * dt * v.h / r.height;
      clampView();
      // against an edge that way stops
      if (Math.abs(tm.view.x - x0) < 1e-3) {
        vx = 0;
      }
      if (Math.abs(tm.view.y - y0) < 1e-3) {
        vy = 0;
      }
      drawSoon();
      const f = Math.pow(.94, dt / 16);
      vx *= f;
      vy *= f;
      mmFl = Math.hypot(vx, vy) > .02 ? requestAnimationFrame(step) : 0;
    };
    mmFl = requestAnimationFrame(step);
  };
  svg.addEventListener("pointerdown", e => {
    svg.setPointerCapture(e.pointerId);
    stopHand();
    // a map moving by itself stops where it is under a finger
    stopMove();
    drawSoon();
    clearTimeout(tapT);
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    down = pts.size === 1 ? { x: e.clientX, y: e.clientY, t: Date.now(), moved: false } : null;
    trail = [[performance.now(), e.clientX, e.clientY]];
    if (pts.size === 2) {
      const [a, b] = [...pts.values()];
      pinch = Math.hypot(a.x - b.x, a.y - b.y);
      mid = [(a.x + b.x) / 2, (a.y + b.y) / 2];
    }
  });
  svg.addEventListener("pointermove", e => {
    const p = pts.get(e.pointerId);
    if (!p) {
      return;
    }
    const r = $("tmap").getBoundingClientRect();
    if (pts.size === 1) {
      if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) {
        down.moved = true;
      }
      if (!down || down.moved) {
        byHand();
        tm.view.x -= (e.clientX - p.x) * tm.view.w / r.width;
        tm.view.y -= (e.clientY - p.y) * tm.view.h / r.height;
        clampView();
        drawSoon();
        trail.push([performance.now(), e.clientX, e.clientY]);
        if (trail.length > 6) {
          trail.shift();
        }
      }
    }
    p.x = e.clientX;
    p.y = e.clientY;
    if (pts.size === 2) {
      const [a, b] = [...pts.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const m: [number, number] = [(a.x + b.x) / 2, (a.y + b.y) / 2];
      byHand();
      if (mid) {
        // the map moves with the fingers' middle, then zooms round it
        tm.view.x -= (m[0] - mid[0]) * tm.view.w / r.width;
        tm.view.y -= (m[1] - mid[1]) * tm.view.h / r.height;
      }
      if (pinch) {
        zoomBy(d / pinch, m[0] - r.left, m[1] - r.top, true);
      }
      pinch = d;
      mid = m;
    }
  });
  const up = (e: PointerEvent) => {
    const had = pts.size;
    pts.delete(e.pointerId);
    if (pts.size < 2) {
      pinch = 0;
      mid = null;
    }
    if (e.type === "pointerup" && had === 1 && down && down.moved && !lessMotion()) {
      // its speed over the last tenth of a second
      const now = performance.now();
      const a = trail.find(q => now - q[0] < 100) ?? trail[trail.length - 1];
      if (a && now - a[0] > 0 && now - a[0] < 150) {
        const vx = (e.clientX - a[1]) / (now - a[0]);
        const vy = (e.clientY - a[2]) / (now - a[0]);
        if (Math.hypot(vx, vy) > .15) {
          fling(vx, vy);
        }
      }
    }
    if (e.type === "pointerup" && down && !down.moved && Date.now() - down.t < 600) {
      const r = $("tmap").getBoundingClientRect();
      // a second tap soon after the first, near it: zoom in there, twice as close
      if (lastTap && Date.now() - lastTap.t < 300 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 30) {
        lastTap = null;
        down = null;
        zoomBy(2, e.clientX - r.left, e.clientY - r.top, false, true);
        return;
      }
      lastTap = { x: e.clientX, y: e.clientY, t: Date.now() };
      const [x, y] = [e.clientX, e.clientY];
      tapT = setTimeout(() => {
        lastTap = null;
        tapAt(x, y);
      }, 250);
    }
    down = null;
  };
  svg.addEventListener("pointerup", up);
  svg.addEventListener("pointercancel", up);
  /* a mouse on a line lights it and its row; over a station of several lines, the one it came along */
  svg.addEventListener("pointerover", e => {
    if (e.pointerType === "touch" || pts.size) {
      return;
    }
    const el = (e.target as Element).closest<SVGElement>("[data-st],[data-line],[data-l]");
    const ls = el ? (el.dataset.line ?? el.dataset.l ?? "").split(" ").map(Number).filter(x => x >= 0) : [];
    hoverLine(ls.includes(tm.lit) ? tm.lit : ls[0] ?? -1);
  });
  svg.addEventListener("pointerleave", () => hoverLine(-1));
  svg.addEventListener("wheel", e => {
    e.preventDefault();
    cancelAnimationFrame(mmFl);
    const r = $("tmap").getBoundingClientRect();
    const px = e.clientX - r.left;
    const py = e.clientY - r.top;
    // a mouse wheel's notch glides a step; a trackpad (small steps, or a pinch: ctrl) follows the fingers
    if (!e.ctrlKey && (e.deltaMode || Math.abs(e.deltaY) >= 40)) {
      zoomBy(Math.exp(-Math.sign(e.deltaY) * .35), px, py, false, true);
    } else {
      zoomBy(Math.exp(-e.deltaY / (e.ctrlKey ? 100 : 400)), px, py, true);
    }
  }, { passive: false });
}

/** a tap that hardly moved, at a point of the screen: picks a station or a line, or puts back the whole map */
function tapAt(cx: number, cy: number) {
  const r = $("tmap").getBoundingClientRect();
  const el = document.elementFromPoint(cx, cy);
  const nt = el ? el.closest<SVGElement>("[data-net]") : null;
  if (nt) {
    showNet(METRO_NETS[nt.dataset.net!]);
    return;
  }
  let st = el ? el.closest<SVGElement>("[data-st]") : null;
  let ln = el ? el.closest<SVGElement>("[data-line]") : null;
  /* a station's tap circle reaches past its dot: there, a line under the finger wins (2026-12-16), so a line is easy
     to pick between close stations; right on the dot, the station does */
  if (st && el!.classList.contains("mm-tap")) {
    const under = document.elementsFromPoint(cx, cy).map(x => x.closest<SVGElement>("[data-line]")).find(Boolean);
    const c = el!.getBoundingClientRect();
    if (under && Math.hypot(cx - (c.left + c.width / 2), cy - (c.top + c.height / 2)) > 11) {
      st = null;
      ln = under;
    }
  }
  /* zoomed out, the tags are smaller than a finger: a tap near one (within 22 px) picks it, unless it is right on a
     line and further than 11 px from the station */
  const sid = st ? st.dataset.st! : tm.tw ? "" : nearSt(cx - r.left, cy - r.top, ln ? 11 : 22);
  if (sid) {
    openStation(sid, tagLine(sid, cx - r.left, cy - r.top));
  } else if (ln) {
    openLine(+ln.dataset.line!);
  } else if (tm.selLine >= 0 || tm.selSt) {
    closePanel();
  } else {
    leaveLine();
  }
}

/** the station nearest a point of the map's box (px), if one is within reach px (a station of the line picked, when
    one is) */
function nearSt(px: number, py: number, reach: number) {
  const box = $("tmap");
  const v = tm.view;
  const s = box.clientWidth / v.w;
  let best = "";
  let bd = reach;
  for (const sid of Object.keys(tm.net.st)) {
    if (tm.selLine >= 0 && !linesAt(sid).includes(tm.selLine)) {
      continue;
    }
    const [x, y] = mmXY(sid);
    const d = Math.hypot((x - v.x) * s - px, (y - v.y) * s - py);
    if (d < bd) {
      bd = d;
      best = sid;
    }
  }
  return best;
}

/** a station of two lines: the line whose tag is at a point of the map's box (px), where the tags are big enough to aim
    at; else -1 */
function tagLine(sid: string, px: number, py: number) {
  const L = tm.net.layout;
  const codes = L?.C[sid] ?? tm.net.st[sid].codes;
  const s = mmScale();
  if (!L || codes.length < 2 || L.TW * G.k * s < 12) {
    return -1;
  }
  const [x, y] = mmXY(sid);
  const step = (L.TW + L.GAP) * G.k;
  const d = codes.map((c, i) => {
    const own = L.SPLIT[sid]?.[c];
    const [tx, ty] = own ? mmP(...own) : [x + (i - (codes.length - 1) / 2) * step, y];
    return Math.hypot((tx - tm.view.x) * s - px, (ty - tm.view.y) * s - py);
  });
  return codeLine(codes[d.indexOf(Math.min(...d))]);
}

/** a station's tag on line li for the panel: done (filled), todo (its line's outline) or other */
function rowTag(sid: string, li: number, st: string) {
  const codes = tm.net.st[sid].codes;
  const c = codes.find(x => codeLine(x) === li) || codes[0];
  const [head, num] = tagParts(c);
  const cl = codeLine(c);
  return `<span class="tag${head ? "" : " solo"}${st === "done" ? " ok" : ""}${st === "other" ? " ot" : ""}" aria-hidden="true" style="--ln:${lnFill(cl)};--ln-tx:${lnText(cl)};--on-ln:${lnOn(cl)}">${head ? `<i>${head}</i>` : ""}<b>${num}</b></span>`;
}

/** the change to another system at a station on a free line (⇄ 高鐵), if any */
function xferAt(sid: string, li: number) {
  const t = METRO_XFER[ALL_LINES[li].code + ":" + codeOn(tm.net, sid, li)];
  return t ? `<span class="tp-xf" lang="zh-TW">⇄ ${t}</span>` : "";
}

/** what a stop is, in a few words: "Lesson 6, part 1", "Review, lessons 1–3" */
const stopSays = (x: MapStop) => x.n ? "Lesson " + x.n + (x.plan?.half ? ", part " + x.plan.half : "") : x.plan ? stopKind(x.plan).en + ", " + stopSpan(x.plan).toLowerCase() : "";
/** what a stop is called: its lesson's title, or 複習, 支線 */
const stopTitle = (x: MapStop) => x.title || (!x.n && x.plan ? stopKind(x.plan).zh : "");
/** rides a stop: its lesson, or its own page */
const goStop = (ml: MapLine, x: MapStop) => x.g ? departFrom(ml.id, x.g) : openStop(x.code!, ml.id);

/** shows the map line li is drawn on, if another is on show */
function netFor(li: number) {
  const net = netOf(li);
  if (tm.tw || net !== tm.net) {
    setNet(net);
    // a map not opened yet: whole, then in to the line
    if (!tm.view.w && $("tmap").clientWidth) {
      tm.view = wholeView();
    }
  }
}

/** the head of line li's panel, up to its .tp-top: the grip that opens its list on a phone, the way back, the line's square,
    name and how much of it is stamped */
function lineHead(li: number, list: boolean) {
  const l = ALL_LINES[li];
  const ml = tm.lines.get(li);
  const n = ml ? ml.les.length : 0;
  const dn = ml ? ml.les.filter(x => x.ok).length : 0;
  // on a phone the panel opens short: the grip (as on Your lines) opens its stations and shuts them again
  return (list ? '<span class="grip tp-gr" role="button" tabindex="0" aria-controls="tpls" aria-expanded="false" aria-label="Stations"><i></i><i></i></span>' : "")
    + `<div class="tp-bk"><button type="button">${ic("back")}Your lines</button><span class="tps-b"></span></div>`
    + `<div class="tp-top"><span class="lb-sq" aria-hidden="true"><b${l.short.length > 1 ? ' class="z2"' : ""} lang="zh-TW">${l.short}</b>${ml?.bk ? `<i>${ml.bk}</i>` : ""}</span>`
    + `<div class="tp-h"><div class="tp-t"><b lang="zh-TW">${l.zh}</b><small>${l.en}${ml ? " · " + escH(ml.name) : ""}</small></div>`
    + (n ? `<span class="lb-n${dn ? "" : " z"}" role="img" aria-label="${dn} of ${n} stamped"><span><b>${dn}</b>/${n}</span><span class="lb-bar"><i style="width:${(100 * dn / n).toFixed(1)}%"></i></span></span>` : "")
    + `<button class="ib tp-x" type="button" aria-label="Close" title="Close">${ic("x")}</button></div>`;
}
/** nothing rides line li: what its panel says */
const lineEmpty = (li: number, ml?: MapLine) => `<p class="tp-no">${ml ? "This deck has no lessons to ride as stations." : li >= METRO_LINES.length ? OWN_DECKS ? "No deck rides this line yet. A deck you add gets the next free line." : "Coming later. Riding your own deck on this line isn’t open yet." : "No book rides this line yet."}</p>`
  + (ml || !OWN_DECKS ? "" : '<button class="btn2 tp-add" type="button">+ Add deck</button>');

/** puts line li's panel up: its colours, its name, its ways out, and its list if it has one */
function linePanel(li: number, h: string) {
  const pan = $("tpan");
  pan.innerHTML = h;
  // its button too in this line's colour, not in that of the line you ride
  pan.style.cssText = "";
  setLine(pan, li);
  pan.classList.remove("pk", "tp-tk");
  pan.classList.add("tp-line");
  pan.setAttribute("aria-label", ALL_LINES[li].en);
  showPanel();
  pan.querySelectorAll<HTMLElement>(".tp-x,.tp-bk button").forEach(b => b.onclick = closePanel);
  const add = pan.querySelector<HTMLElement>(".tp-add");
  if (add) {
    add.onclick = () => $("new").click();
  }
  const ls = pan.querySelector<HTMLElement>(".tp-ls");
  if (ls) {
    const stops = [...ls.querySelectorAll<HTMLElement>("button")];
    stops.forEach(b => b.onclick = () => stationPanel(li, b.dataset.st!, "row"));
    ls.onkeydown = e => {
      const i = stops.indexOf(document.activeElement as HTMLElement);
      const to = ({ ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: stops.length - 1 } as Record<string, number>)[e.key];
      if (i >= 0 && to !== undefined) {
        e.preventDefault();
        stops[Math.max(0, Math.min(stops.length - 1, to))].focus();
      }
    };
  }
  return pan;
}

/** the line page was opened from line li's panel, itself opened from its row in Your lines: going back returns to that row */
function pageFrom(li: number, id: string, kb: boolean) {
  if (lineRows().find(x => x.classList.contains("open"))?.dataset.id === id) {
    rowPage = { id, li, kb };
  }
}

/** the panel of line li, opened by a tap on it on the map or on its open row in Your lines (filbert, 2026-12-29): on its next stop, that station's ticket on top
    (stationPanel) and every station of the line under it. A line with every stop stamped, or with no deck, says so instead.
    The map goes to the line; again: it is drawn afresh, and a view moved by hand meanwhile stays */
function openLine(li: number, again = false, from?: HTMLElement) {
  const ml = tm.lines.get(li);
  // read before the panel covers the row
  const rowY = from?.getBoundingClientRect().top ?? 0;
  const kb = !!from?.contains(document.activeElement);
  const focusPan = () => {
    if (kb) {
      $("tpan").tabIndex = -1;
      $("tpan").focus({ preventScroll: true });
    }
  };
  if (ml && ml.les.some(x => !x.ok)) {
    stationPanel(li, ml.les[ml.at].sid, again ? "again" : "line", rowY);
    focusPan();
    return;
  }
  netFor(li);
  const shut = $("tpan").classList.contains("hid");
  if (!again) {
    tm.auto = true;
  }
  tm.lsTop = again && tm.selLine === li ? $("tpan").querySelector(".tp-ls")?.scrollTop ?? -1 : -1;
  tm.foc = -1;
  tm.selLine = li;
  tm.selSt = tm.at = "";
  tm.face = null;
  // a line in focus: no + and − over it (Where you are stays)
  $("tmap").classList.add("ln-on");
  const has = !!ml && ml.les.length > 0;
  const pan = linePanel(li, lineHead(li, has) + (!has ? lineEmpty(li, ml) + "</div>"
    : `<div class="tp-st"><div><b lang="en">All stamped</b></div><p>${ml.due ? `<span><b>${ml.due}</b> due</span>` : ""}${ml.fresh ? `<span><b>${ml.fresh}</b> new today</span>` : ""}</p></div>`
      + `<div class="tp-le"><small>${ml.due ? "Ride it to review" : "Nothing due: ride ahead to review early"}</small></div>`
      + `<div class="tp-b"><button class="btn tp-go" type="button" aria-label="Depart, ${escH(ml.name)}">Depart</button><button class="btn2 tp-ln" type="button">Line page</button></div></div>`
      + lineList(li)));
  // the whole line in view, end to end with its branches, in the middle of the map you can see
  const fit = () => tm.auto ? moveTo(fitLine(li)) : drawMap();
  if (has) {
    pan.querySelector<HTMLElement>(".tp-go")!.onclick = e => {
      // the second click of a double click on the row that was just there isn't meant for Depart
      if (!e.detail || performance.now() - shown > 350) {
        void openDeck(ml.id).then(() => start());
      }
    };
    pan.querySelector<HTMLElement>(".tp-ln")!.onclick = e => {
      void openDeck(ml.id);
      pageFrom(li, ml.id, !e.detail);
    };
    pullSheet(pan, fit);
    listAt(pan);
  }
  lnRowOn(ml ? ml.id : "");
  fit();
  const shown = performance.now();
  if (shut && !again) {
    focusPan();
    if (!lessMotion()) {
      cardIn(pan, rowY);
    }
  }
}

/** every station of line li, in order. A free line: from your first lesson's to your last's, so new ones show in place. A line
    without a deck: their names, and what a book would have there */
function lineList(li: number) {
  const ml = tm.lines.get(li);
  const sts = lineStations(li);
  if (!ml || !ml.les.length) {
    const ids = li < METRO_LINES.length ? lineStops(li).map(p => p.st) : sts;
    return '<ol class="tp-ls" id="tpls">' + ids.map(sid => stopRow(li, ml, sid, -1)).join("") + "</ol>";
  }
  const ids = ml.les.map(x => x.sid);
  const rows = li < METRO_LINES.length ? ids : sts.slice(Math.min(...ids.map(x => sts.indexOf(x))), Math.max(...ids.map(x => sts.indexOf(x))) + 1);
  return '<ol class="tp-ls" id="tpls">' + rows.map(sid => stopRow(li, ml, sid, ids.indexOf(sid))).join("") + "</ol>";
}

/** a stop's row in its line's panel: its tag on the line, its station and lesson, then what's due and its words */
function stopRow(li: number, ml: MapLine | undefined, sid: string, i: number) {
  const s = tm.net.st[sid];
  const xf = li < METRO_LINES.length ? "" : xferAt(sid, li);
  const row = (cls: string, tag: string, sub: string, r1 = "", r2 = "") => `<li class="tp-r${cls}"><button type="button" data-st="${sid}"><span class="tp-rail" aria-hidden="true"></span>${rowTag(sid, li, tag)}`
    + `<span class="tp-n"><span><b lang="zh-TW">${s.zh}</b> <small>${escH(s.en)}</small></span><small>${sub}</small></span><span class="tp-s"><span>${r1}</span><small>${r2}</small></span></button></li>`;
  if (!ml) {
    const p = planAt(sid, li);
    return row(" nw", "other", p ? p.n ? "Lesson " + p.n + (p.plan?.half ? ", part " + p.plan.half : "") : stopKind(p.plan!).en : xf);
  }
  if (i < 0) {
    return row(" nw", "other", "New · no lesson" + (xf ? " · " + xf : ""));
  }
  const x = ml.les[i];
  const nxt = i === ml.at && !x.ok;
  const sub = !x.g ? `<span lang="zh-TW">${stopKind(x.plan!).zh}</span> ${stopKind(x.plan!).en} · ${stopSpan(x.plan!)}`
    : [ALL_LINES[li].short + String(x.n).padStart(2, "0") + (x.plan?.half ? " (" + x.plan.half + "/2)" : ""), x.title ? `<span lang="zh-TW">${escH(x.title)}</span>` : "", xf].filter(Boolean).join(" · ");
  return row((x.ok ? " ok" : "") + (nxt ? " nx" : ""), x.ok ? "done" : "todo", sub,
    (x.due ? `<b>${x.due} due</b>` : "") + (x.ok ? `<span class="tp-ok" role="img" aria-label="Stamped" title="Stamped">${ic("check")}</span>` : nxt ? '<span class="tp-nxt">Next</span>' : ""),
    x.words ? x.words + " words" : "");
}

/** where the stop list has to be for the station picked, or the next stop, with the one before it above */
function rowTop(pan: HTMLElement) {
  const ls = pan.querySelector<HTMLElement>(".tp-ls")!;
  const r = ls.querySelector<HTMLElement>(".on") ?? ls.querySelector<HTMLElement>(".nx");
  return r ? r.getBoundingClientRect().top - ls.getBoundingClientRect().top + ls.scrollTop - r.offsetHeight : 0;
}
/** the stop list where it was left, or at that station */
function listAt(pan: HTMLElement) {
  pan.querySelector<HTMLElement>(".tp-ls")!.scrollTop = tm.lsTop >= 0 ? tm.lsTop : rowTop(pan);
}

/** the card comes in: on a computer its head rises from the row it was opened from, while its stations fade in; on a phone it
    slides up */
function cardIn(pan: HTMLElement, rowY: number) {
  const o = { duration: ROW_MS, easing: "cubic-bezier(.2,.75,.2,1)" };
  if (trlDock()) {
    pan.animate([{ transform: "translateY(32px)", opacity: 0 }, { transform: "none", opacity: 1 }], o);
    return;
  }
  const top = pan.querySelector(".tp-top")!;
  const d = rowY ? Math.max(-320, Math.min(320, rowY - top.getBoundingClientRect().top)) : 0;
  if (Math.abs(d) > 1) {
    top.animate([{ transform: `translateY(${d.toFixed(1)}px)` }, { transform: "none" }], o);
  }
  pan.querySelector(".tp-ls")?.animate([{ transform: `translateY(${d ? 16 * Math.sign(d) : 8}px)`, opacity: 0 }, { transform: "none", opacity: 1 }], o);
}

/** a line's card on a phone (Trip A): it opens short, down to its buttons, so the line shows on the map above it.
    Its grip, as on Your lines, is an up arrow while short: tap it, or pull the grip, the ticket or the card's head up, and the
    card opens over the map with its stations (a down arrow); tap or pull down to shut it, and the line fits again.
    The arrow straightens halfway through a pull. On a computer the card sits beside the map, always whole */
function pullSheet(pan: HTMLElement, fit: () => void) {
  const gr = pan.querySelector<HTMLElement>(".tp-gr")!;
  const head = () => pan.querySelector<HTMLElement>(".tp-top")!.offsetHeight;
  const lo = () => sheetLow(pan);
  const hi = () => {
    const st = getComputedStyle($("trip"));
    const mt = parseFloat(st.getPropertyValue("--mt")) || 180, tabh = parseFloat(st.getPropertyValue("--tabh")) || 64;
    // the whole card's height: the head, then every station (only the list scrolls, so the card's own scrollHeight is short)
    const full = head() + pan.querySelector(".tp-ls")!.scrollHeight + parseFloat(getComputedStyle(pan).paddingBottom);
    return Math.max(lo(), Math.min(full, innerHeight * .6, innerHeight - mt - tabh - 24));
  };
  const set = (open: boolean) => {
    sheetPk(pan, !open);
    gr.classList.remove("live");
    gr.style.setProperty("--b", open ? "1" : "-1");
    gr.setAttribute("aria-expanded", String(open));
    gr.setAttribute("aria-label", open ? "Show the map" : "Show the stations");
    pan.querySelector<HTMLElement>(".tp-ls")!.inert = !open;
    pan.scrollTop = 0;
    listAt(pan);
    if (!open) {
      fit();
    }
  };
  // slides from where it is to open or shut, then hands the height back to the stylesheet
  const settle = (open: boolean) => {
    const from = pan.getBoundingClientRect().height;
    pan.style.maxHeight = from + "px";
    sheetPk(pan, false);
    const to = open ? hi() : lo();
    void pan.offsetHeight;
    pan.style.transition = "max-height .22s var(--ease)";
    pan.style.maxHeight = to + "px";
    gr.classList.remove("live");
    gr.style.setProperty("--b", open ? "1" : "-1");
    setTimeout(() => {
      pan.style.transition = "";
      pan.style.maxHeight = "";
      set(open);
    }, 240);
  };
  if (!trlDock()) {
    gr.style.setProperty("--b", "1");
    return;
  }
  pan.style.setProperty("--pk", lo() + "px");
  set(false);
  const open = () => !pan.classList.contains("pk");
  gr.onclick = () => settle(!open());
  gr.onkeydown = e => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      settle(!open());
    }
  };
  let y0 = -1, id = -1, h0 = 0, low = 0, top = 0, dy = 0, t0 = 0, moved = false, was = false;
  const down = (e: PointerEvent) => {
    if (!trlDock() || e.button > 0 || (e.target as Element).closest(".tp-x,.tps-mn")) {
      return;
    }
    y0 = e.clientY;
    id = e.pointerId;
    dy = 0;
    moved = false;
    t0 = performance.now();
  };
  const move = (e: PointerEvent) => {
    if (y0 < 0 || e.pointerId !== id) {
      return;
    }
    dy = e.clientY - y0;
    if (!moved) {
      if (Math.abs(dy) <= 8) {
        return;
      }
      moved = true;
      (e.currentTarget as HTMLElement).setPointerCapture(id);
      h0 = pan.getBoundingClientRect().height;
      was = open();
      sheetPk(pan, false);
      low = lo();
      top = hi();
      gr.classList.add("live");
    }
    const b = low, ht = Math.max(b, Math.min(top, h0 - dy));
    pan.style.maxHeight = Math.round(ht) + "px";
    // up arrow short, straight halfway, down arrow open
    gr.style.setProperty("--b", (2 * (ht - b) / Math.max(1, top - b) - 1).toFixed(3));
  };
  const up = (e: PointerEvent) => {
    if (y0 < 0 || e.pointerId !== id) {
      return;
    }
    y0 = -1;
    if (!moved) {
      return;
    }
    tm.pull = performance.now();
    const v = dy / Math.max(1, tm.pull - t0);
    // a tap on the grip after a pull is not a second toggle
    gr.onclick = null;
    setTimeout(() => gr.onclick = () => settle(!open()), 300);
    settle(e.type === "pointerup" && (Math.abs(dy) > 60 || (Math.abs(dy) > 24 && Math.abs(v) > .6)) ? dy < 0 : was);
  };
  // the station's ticket pulls it too: a phone has no other head then
  for (const el of [gr, ...pan.querySelectorAll<HTMLElement>(".tp-h,.tps")]) {
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
  }
}

/** the view with all of line li in it, end to end with its branches, names and end squares, in the middle of the map you
    can see. On a phone a sheet covers the map's foot, so it fits above that; on a computer the board sits beside the map.
    Never closer than the usual close-in view, so a short line doesn't fill the box, nor wider than the whole map */
function fitLine(li: number): MMView {
  const box = $("tmap");
  const [bw, bh] = [box.clientWidth, box.clientHeight];
  if (!bw || !bh) {
    return { ...tm.view };
  }
  /* clear of what sits on the map (2026-12-15: the line ran under them): the 全台 / 台北 switch takes a strip off the
     top; the zoom buttons take a strip off the right or off the foot, whichever leaves the line bigger */
  const br = box.getBoundingClientRect();
  const sw = box.querySelector<HTMLElement>(".mm-sw");
  const zm = box.querySelector<HTMLElement>(".mm-zm");
  const zr = zm && zm.offsetParent ? zm.getBoundingClientRect() : null;
  const bot = visH();
  const T = (sw && sw.offsetParent ? sw.getBoundingClientRect().bottom - br.top : 0) + 10;
  const rooms = zr ? [[zr.left - br.left - 10, bot - 10], [bw - 10, Math.min(bot, zr.top - br.top) - 10]] : [[bw - 10, bot - 10]];
  const fit = ([x0, y0, x1, y1]: Box) => {
    const sc = ([r, b]: number[]) => Math.min((r - 10) / (x1 - x0), (b - T) / (y1 - y0));
    const [r, b] = rooms.sort((p, q) => sc(q) - sc(p))[0];
    const s = Math.max(Math.min(sc([r, b]), mmK()), bw / maxW());
    // the line's middle on the middle of the room left
    const v = { x: (x0 + x1) / 2 - (10 + r) / 2 / s, y: (y0 + y1) / 2 - (T + b) / 2 / s, w: bw / s, h: bh / s };
    clampView(v);
    return v;
  };
  if (tm.net.layout) {
    return fit(lineBounds(tm.net.layout, li));
  }
  /* a city map draws names at sizes that depend on the zoom: drawn there and measured, twice, as the names move a little
     with it (2026-12-16: 廣慈/奉天宮 cut off on a computer), then put back before anything shows */
  const was = { ...tm.view };
  stopMove();
  const xs = tm.net.routes[li].flat().map(mmXY);
  tm.view = fit([Math.min(...xs.map(p => p[0])) - 40, Math.min(...xs.map(p => p[1])) - 40, Math.max(...xs.map(p => p[0])) + 40, Math.max(...xs.map(p => p[1])) + 40]);
  for (let i = 0; i < 2; i++) {
    drawMap();
    const u = lineBox(li);
    if (u) {
      const v = tm.view;
      const k = v.w / bw;
      tm.view = fit([v.x + (u.left - br.left) * k, v.y + (u.top - br.top) * k, v.x + (u.right - br.left) * k, v.y + (u.bottom - br.top) * k]);
    }
  }
  const to = tm.view;
  if (was.w) {
    tm.view = was;
    drawMap();
  }
  return to;
}
type Box = [x0: number, y0: number, x1: number, y1: number];

/** what a traced map draws for line li (SVG units): its stations' tags and names and its end squares */
function lineBounds(L: MetroMap, li: number): Box {
  const xs: number[] = [];
  const ys: number[] = [];
  const add = (x: number, y: number, w: number, h: number) => {
    const [x0, y0] = mmP(x, y);
    xs.push(x0, x0 + w * G.k);
    ys.push(y0, y0 + h * G.k);
  };
  for (const sid of new Set(tm.net.routes[li].flat().filter((p): p is string => typeof p === "string"))) {
    const v = tm.net.st[sid];
    const w = v.codes.length * (L.TW * 1.25 + L.GAP) + 6;
    for (const [x, y] of [[v.x, v.y], ...Object.values(L.SPLIT[sid] ?? {})]) {
      add(x - w / 2, y - L.TH / 2 - 3, w, L.TH + 6);
    }
    if (L.P[sid]) {
      add(...L.P[sid].b);
    }
  }
  for (const [code, x, y] of L.BADGE) {
    if (code === ALL_LINES[li].code) {
      add(x - 11, y - 11, 22, 22);
    }
  }
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

/** the screen box of what the map draws for line li: its stations, their names and its end badges */
function lineBox(li: number) {
  const box = $("tmap");
  const ids = new Set(tm.net.routes[li].flat().filter((p): p is string => typeof p === "string"));
  let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
  const add = (el: Element) => {
    const q = el.getBoundingClientRect();
    if (q.width || q.height) {
      l = Math.min(l, q.left);
      t = Math.min(t, q.top);
      r = Math.max(r, q.right);
      b = Math.max(b, q.bottom);
    }
  };
  box.querySelectorAll(`.mm-end[data-line="${li}"]`).forEach(add);
  box.querySelectorAll<SVGGElement>(".mm-st").forEach(g => {
    if (ids.has(g.dataset.st!)) {
      g.querySelectorAll(":scope > :not(.mm-tap)").forEach(add);
    }
  });
  return l < r ? { left: l, top: t, right: r, bottom: b } : null;
}

/** what line li's book has at a station, also when you don't have the book */
const planAt = (sid: string, li: number) => li < METRO_LINES.length ? stopAtCode(li, codeOn(tm.net, sid, li)) : null;
/** a stop of the line page (LpStop) is this stop of the map */
const atStop = (x: MapStop) => (s: LpStop) => x.code ? s.code === x.code : s.g === x.g && (!x.plan?.half || s.half === x.plan.half);

/** a station opens in its line's panel, picked there (filbert, 2026-12-29). pick: the line it was opened from, or whose tag was
    tapped; else the line picked, the one you ride, any of yours it is a lesson of */
function openStation(sid: string, pick = -1) {
  const ls = linesAt(sid);
  const les = (li: number) => tm.lines.get(li)?.les.some(x => x.sid === sid);
  stationPanel([pick, tm.selLine, tm.cur, ...ls.filter(les)].find(li => li >= 0 && ls.includes(li)) ?? ls[0], sid, "map");
}

/** what line li's panel says on top about a station. With a lesson, review or side trip of yours there, its ticket (the line
    page's own, line-ticket.ts) says nearly all of it, and one row of buttons stands under it */
function stationSays(li: number, sid: string) {
  const v = tm.net.st[sid];
  const ml = tm.lines.get(li);
  const i = ml ? ml.les.findIndex(x => x.sid === sid) : -1;
  const x = i >= 0 ? ml!.les[i] : null;
  const look = x ? lpLook(ml!.d, ml!.p, atStop(x)) : null;
  const nx = ml?.les.some(y => !y.ok) ? ml.les[ml.at] : null;
  const next = nx?.sid === sid;
  const code = codeOn(tm.net, sid, li);
  // a station of two lines: the other one is a press away
  const sw = linesAt(sid).filter(n => n !== li).map(n => `<button class="tps-sw" type="button" data-to="${n}" style="--ln:${lnFill(n)};--ln-tx:${lnText(n)}" aria-label="Show it on the ${ALL_LINES[n].en}" title="Show it on the ${ALL_LINES[n].en}">⇄ ${codeOn(tm.net, sid, n)}</button>`).join("");
  const back = nx && !next ? `<button class="lnk tps-bk" type="button">Next: <span lang="zh-TW">${escH(tm.net.st[nx.sid].zh)}</span>${ic("chev")}</button>` : "";
  if (!look) {
    const p = ml ? null : planAt(sid, li);
    const what = p ? `<div class="tps-w"><b class="lb-ti" lang="zh-TW">${escH(p.title || stopKind(p.plan!).zh)}</b><small>${escH(p.n ? "Lesson " + p.n + (p.plan?.half ? ", part " + p.plan.half : "") : stopKind(p.plan!).en + " · " + stopSpan(p.plan!))}</small></div>` : "";
    const xf = li >= METRO_LINES.length ? xferAt(sid, li) : "";
    return { ml, x, look, face: null, bar: "", rail: "", top: `<div class="tps-n"><b lang="zh-TW" style="--sz:${stopSize(v.zh)}">${escH(v.zh)}</b><div><small>${code} ${escH(v.en)}</small>${xf}${sw}</div></div>${what}`
      + (ml ? `<p class="tp-no">No lesson at this station.</p><div class="tps-l"><button class="lnk tp-ln" type="button">Line page</button>${back}</div>`
        : p ? `<p class="tp-no">You don’t have Book ${li + 1} yet.</p><button class="btn2 tps-get" type="button">Show it in Your lines</button>` : lineEmpty(li)) };
  }
  // the station and line are the map's: a deck can ride another line than its own
  const from = i ? tm.net.st[ml!.les[i - 1].sid] : null;
  const face: TicketFace = { ...look.face, zh: v.zh, en: v.en, code, from: from && { zh: from.zh, en: from.en }, line: ALL_LINES[li].zh };
  const kind = ticketNow();
  const up = ticketUp(kind);
  const it = (what: LpDo, t: string) => `<button type="button" role="menuitem" data-do="${what}">${t}</button>`;
  const more = (!x!.g ? "" : look.main === "lesson" ? it("words", "Words") : look.can.les ? it("lesson", "Lesson") : "") + (look.can.pages ? it("pages", "Book pages") : "");
  const act = `<div class="tps-f"><button class="btn tp-go" type="button" data-do="${look.main}">${escH(look.t)}</button>${up ? '<div class="tps-f2">' : ""}<button class="btn2 tp-ln" type="button">Line page</button>`
    + (nx && !next ? `<button class="btn2 tps-bk" type="button" aria-label="Go to your next stop, ${escH(tm.net.st[nx.sid].zh)}">Next stop</button>` : "")
    + `<button class="ib tps-mo${more ? "" : " tps-1"}" type="button" aria-label="More" title="More" aria-haspopup="menu" aria-expanded="false">${ic("more")}</button>`
    + `<div class="tps-mn hid" role="menu" aria-label="This station"><button class="tp-ln" type="button" role="menuitem">Line page</button>${more}</div>${up ? "</div>" : ""}</div>`;
  const tk = `<div class="tps-tk${up ? " up" : ""}">${ticketCanvas(kind, face)}${TICKET_CHG}</div>`;
  // instead of the ticket while a phone's list is open: that row has the rest
  const nm = `<div class="tps-nm"><b lang="zh-TW">${escH(v.zh)}</b><small>${escH(v.en)}</small>${sw}</div>`;
  const dn = ml!.les.filter(y => y.ok).length;
  return { ml, x, look, face, rail: sw, bar: sw + (next ? '<span class="tp-nxt">Next stop</span>' : back) + `<span class="tps-ct" role="img" aria-label="${dn} of ${ml!.les.length} stamped"><b>${dn}</b>/${ml!.les.length}</span>`,
    top: up ? `<div class="tps-u">${tk}<div class="tps-r">${nm}<div class="tps-w"><div class="tps-k">${rowTag(sid, li, x!.ok ? "done" : "todo")}<small><span class="tps-c">${code} · </span>${escH(look.kind)}</small></div>${
      x!.n && !stopTitle(x!) ? "" : `<b class="lb-ti"${x!.n ? ' lang="zh-TW"' : ""}>${escH(x!.n ? stopTitle(x!) : stopSpan(x!.plan!))}</b>`}${x!.n && face.sub !== look.kind && !/^Lesson \d/.test(face.sub) ? `<small class="tps-e${[...stopTitle(x!)].length > 8 ? " one" : x!.plan?.half ? " hf" : ""}">${escH(face.sub)}</small>` : ""}`
      + `<dl>${look.rows.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join("")}</dl></div>${act}</div></div>` : tk + nm + act };
}

/** line li's panel on one of its stations. how: "map", tapped there; "row", picked in the list, or by Next stop, or by the other
    line's tag; "line", the line itself was tapped; "again", drawn afresh. Picking only looks: no progress changes, and the line
    you ride stays. On the same line only the top, the row and the list's place change */
function stationPanel(li: number, sid: string, how: "map" | "row" | "line" | "again", rowY = 0) {
  const pan = $("tpan");
  const shut = pan.classList.contains("hid");
  const same = !shut && how !== "again" && tm.selLine === li && !!tm.at;
  const kb = pan.contains(document.activeElement);
  netFor(li);
  tm.lsTop = how === "again" ? pan.querySelector(".tp-ls")?.scrollTop ?? -1 : -1;
  tm.foc = -1;
  tm.selLine = li;
  tm.at = sid;
  if (how === "line") {
    tm.selSt = "";
    tm.auto = true;
  } else if (how !== "again") {
    tm.selSt = sid;
  }
  $("tmap").classList.add("ln-on");
  if (!same) {
    linePanel(li, lineHead(li, true) + `<div class="tps"></div><div class="tps-rl"><span></span><button class="ib tp-x" type="button" aria-label="Close" title="Close">${ic("x")}</button></div></div>` + lineList(li));
  }
  stationTop();
  const ml = tm.lines.get(li);
  lnRowOn(ml ? ml.id : "");
  if (!same) {
    // the list was placed before the ticket took its room from it
    listAt(pan);
  }
  const fit = () => {
    if (tm.auto && !tm.selSt) {
      moveTo(fitLine(li));
    } else {
      drawMap();
      clearOfSheet(tm.at);
    }
  };
  if (!same) {
    pullSheet(pan, fit);
    if (shut && how !== "again" && !lessMotion()) {
      cardIn(pan, rowY);
    }
  } else {
    pan.querySelector(".tp-ls")!.scrollTo({ top: rowTop(pan), behavior: lessMotion() ? "auto" : "smooth" });
    if (!lessMotion()) {
      pan.querySelector(".tps")!.animate([{ opacity: .4 }, { opacity: 1 }], { duration: 150, easing: "ease-out" });
    }
  }
  if (how === "row") {
    drawMap();
    showSt(sid);
  } else {
    fit();
  }
  if (kb && !pan.contains(document.activeElement)) {
    pan.querySelector<HTMLElement>(".tp-go,.tps-get,.tp-add,.tp-ln")?.focus({ preventScroll: true });
  }
  // its lesson's text, for how many parts it has and which comes next, as on the line page
  const x = ml?.les.find(y => y.sid === sid);
  if (x?.g) {
    void lpLoad(x.g, false).then(got => {
      if (got && tm.selLine === li && tm.at === sid && !pan.classList.contains("hid") && !pan.querySelector(".tps-mn:not(.hid)")) {
        whenUp(stationTop);
      }
    });
  }
}

/* A redraw of the panel replaces its buttons, and a press begun on the old one would never arrive: one that nobody asked
   for (the lesson's text came, Trip was drawn again) waits until the finger is up and the click is done */
let tpDown = false;
const tpLater = new Set<() => void>();
function whenUp(f: () => void) {
  if (tpDown) {
    tpLater.add(f);
  } else {
    f();
  }
}
{
  const down = () => tpDown = true;
  const up = () => {
    if (tpDown) {
      // the click comes right after the finger lifts, in the same turn
      setTimeout(() => {
        tpDown = false;
        const fs = [...tpLater];
        tpLater.clear();
        fs.forEach(f => f());
      }, 0);
    }
  };
  const key = (e: KeyboardEvent) => e.key === " " || e.key === "Enter";
  $("tpan").addEventListener("pointerdown", down, true);
  $("tpan").addEventListener("keydown", e => key(e) && down(), true);
  addEventListener("pointerup", up, true);
  addEventListener("pointercancel", up, true);
  addEventListener("keyup", e => key(e) && up(), true);
  addEventListener("blur", up);
}
/** the panel drawn again with what the numbers say now: still on the station picked, else on what is next */
function panelAgain() {
  if (tm.selLine >= 0 && !$("tpan").classList.contains("hid")) {
    if (tm.selSt) {
      stationPanel(tm.selLine, tm.selSt, "again");
    } else {
      openLine(tm.selLine, true);
    }
  }
}

/** draws the top of the panel for the station it is on, and marks its row. Also after another ticket was chosen */
function stationTop() {
  const pan = $("tpan");
  const top = pan.querySelector<HTMLElement>(".tps");
  if (!tm.at || !top || pan.classList.contains("hid")) {
    return;
  }
  const li = tm.selLine;
  const sid = tm.at;
  const { ml, x, look, face, bar, rail, top: h } = stationSays(li, sid);
  tm.face = face;
  const kb = top.contains(document.activeElement);
  top.innerHTML = h;
  pan.querySelector(".tps-b")!.innerHTML = bar;
  pan.querySelector(".tps-rl span")!.innerHTML = rail;
  pan.classList.toggle("tp-tk", !!look);
  ticketFit();
  // another ticket, or a longer title, can be taller
  pan.style.setProperty("--pk", sheetLow(pan) + "px");
  pan.querySelectorAll<HTMLElement>(".tp-r button").forEach(b => {
    const on = b.dataset.st === sid;
    b.parentElement!.classList.toggle("on", on);
    if (on) {
      b.setAttribute("aria-current", "true");
    } else {
      b.removeAttribute("aria-current");
    }
  });
  const each = (s: string, f: (b: HTMLElement) => void) => pan.querySelectorAll<HTMLElement>(s).forEach(b => b.onclick = () => f(b));
  each(".tps-sw", b => stationPanel(+b.dataset.to!, sid, "row"));
  // back to Your lines with that book's row open, to install it there
  each(".tps-get", () => {
    closePanel();
    const r = lineRows().find(x => x.dataset.li === String(li));
    if (r) {
      openRow(r, false);
      focusLine(li);
    }
  });
  const add = top.querySelector<HTMLElement>(".tp-add");
  if (add) {
    add.onclick = () => $("new").click();
  }
  if (ml) {
    each(".tps-bk", () => stationPanel(li, ml.les[ml.at].sid, "row"));
    pan.querySelectorAll<HTMLElement>(".tp-ln").forEach(b => b.onclick = e => {
      void (x ? lpOpenAt(ml.id, atStop(x)) : openDeck(ml.id));
      pageFrom(li, ml.id, !e.detail);
    });
  }
  if (look && ml && x) {
    // the same station drawn again (its lesson's text came, or Trip was redrawn) was there already: a press on it counts
    const key = `${li}/${sid}`;
    if (tm.shown[0] !== key) {
      tm.shown = [key, performance.now()];
    }
    const shown = tm.shown[1];
    // the second click of a double click on what was just there isn't meant for the button; nor is the end of a pull
    const meant = (e: MouseEvent) => !e.detail || performance.now() - Math.max(shown, tm.pull) > 350;
    top.querySelectorAll<HTMLElement>("[data-do]").forEach(b => b.onclick = e => {
      if (meant(e)) {
        stationMenu(false);
        stationGo(b.dataset.do as LpDo, ml, x);
      }
    });
    top.querySelector<HTMLElement>(".lp-chg")!.onclick = e => {
      if (meant(e)) {
        openTickets();
      }
    };
    top.querySelector<HTMLElement>(".tps-mo")!.onclick = e => {
      e.stopPropagation();
      stationMenu(!!top.querySelector(".tps-mn.hid"));
    };
  }
  if (kb && !top.contains(document.activeElement)) {
    (top.querySelector<HTMLElement>(".tp-go,.tps-get,.tp-ln") ?? pan.querySelector<HTMLElement>(".tp-x")!).focus({ preventScroll: true });
  }
}

/** starts something at a stop. A lesson, its book pages and a station's test open over the map and come back to it; a ride
    starts from the line's page, as it always has */
function stationGo(what: LpDo, ml: MapLine, x: MapStop) {
  if (what === "lesson") {
    void openLesson(x.g, ml.id, x.plan?.half);
  } else if (what === "pages") {
    openPages(x.g);
  } else if (what === "test") {
    void openStop(x.code!, ml.id);
  } else {
    void lpOpenAt(ml.id, atStop(x), what);
  }
}

/** ⋯ under a station's ticket, opened or shut. True if that changed anything */
function stationMenu(open: boolean): boolean {
  const m = $("tpan").querySelector<HTMLElement>(".tps-mn");
  if (!m || m.classList.contains("hid") !== open) {
    return false;
  }
  const b = $("tpan").querySelector<HTMLElement>(".tps-mo")!;
  const kb = m.contains(document.activeElement);
  m.classList.toggle("hid", !open);
  b.setAttribute("aria-expanded", String(open));
  if (open) {
    menuItems(m)[0].focus({ preventScroll: true });
  } else if (kb) {
    b.focus({ preventScroll: true });
  }
  return true;
}
const menuItems = (m: HTMLElement) => [...m.querySelectorAll<HTMLElement>("button")].filter(b => b.offsetParent);
document.addEventListener("click", e => {
  if (!(e.target as Element).closest(".tps-mn")) {
    stationMenu(false);
  }
});
$("tpan").addEventListener("keydown", e => {
  const m = (e.target as Element).closest<HTMLElement>(".tps-mn");
  const by = { ArrowDown: 1, ArrowUp: -1 }[e.key];
  if (m && by) {
    e.preventDefault();
    const a = menuItems(m);
    a[(a.indexOf(document.activeElement as HTMLElement) + by + a.length) % a.length].focus();
  }
});

/** the ticket is scaled as one piece to the panel's room, as lpFit() does on the line page; the small upright one to a size that
    leaves its buttons theirs */
function ticketFit() {
  const el = $("tpan").querySelector<HTMLElement>(".tps-tk");
  const w = $("tpan").querySelector(".tps")?.clientWidth;
  if (!el || !w) {
    return;
  }
  const k = w / 420;
  const kt = w < 310 ? .68 : .75;
  for (const [n, v] of [["--k", k.toFixed(4)], ["--kh", (280 * k).toFixed(1) + "px"], ["--kt", String(kt)], ["--tw", (212 * kt).toFixed(1) + "px"], ["--th", (372 * kt).toFixed(1) + "px"]]) {
    el.style.setProperty(n, v);
  }
}
new ResizeObserver(() => requestAnimationFrame(ticketFit)).observe($("tpan"));

/** how tall a phone's panel is short: down to where the stations start with the ticket showing, so none peeks in under the buttons */
const sheetLow = (pan: HTMLElement) => pan.querySelector<HTMLElement>(".tp-top")!.offsetHeight + ticketHid(pan);
/** a phone's open list takes the ticket's room (css: .tp-tk without .pk; .tk-all shows it all the same, to measure it). How much
    shorter the head is then */
function ticketHid(pan: HTMLElement) {
  if (!trlDock() || !pan.classList.contains("tp-tk") || pan.classList.contains("pk")) {
    return 0;
  }
  const h = () => pan.querySelector<HTMLElement>(".tp-top")!.offsetHeight;
  const a = h();
  pan.classList.add("tk-all");
  const b = h();
  pan.classList.remove("tk-all");
  return b - a;
}
/** the panel short (pk) or not: the ticket goes or comes back, and what is under it slides there instead of jumping */
function sheetPk(pan: HTMLElement, pk: boolean) {
  if (pan.classList.contains("pk") === pk) {
    return;
  }
  pan.classList.remove("pk");
  const d = lessMotion() ? 0 : ticketHid(pan);
  pan.classList.toggle("pk", pk);
  if (d) {
    const o = { duration: 220, easing: "cubic-bezier(.2,.75,.2,1)" };
    pan.querySelectorAll(".tps-f,.tp-ls").forEach(e => e.animate([{ transform: `translateY(${pk ? -d : d}px)` }, { transform: "none" }], o));
    if (pk) {
      pan.querySelector(".tps-tk")!.animate([{ opacity: 0 }, { opacity: 1 }], o);
    }
  }
}

/** the map glides to a station picked in the list, close enough to read its names, in the middle of the map you can see */
function showSt(sid: string) {
  const { clientWidth: w, clientHeight: h } = $("tmap");
  if (!w || !h) {
    return;
  }
  const s = Math.max(w / (mvTo ?? tm.view).w, .8 * mmK());
  const [x, y] = mmXY(sid);
  const v = { x: x - w / s / 2, y: y - visH() / s / 2, w: w / s, h: h / s };
  clampView(v);
  moveTo(v);
}

/* on a phone the panel is a sheet over the map: if the station sits under it, the map moves so it shows above it, with the
   48 px its two names need */
function clearOfSheet(sid: string) {
  const box = $("tmap").getBoundingClientRect();
  // a map with no view yet (it has not been given its size) has nothing to move: it clears the station once it has one
  if (!trlDock() || !box.height || !sid || !tm.view.w) {
    return;
  }
  const top = $("tpan").getBoundingClientRect().top;
  const v = { ...mvTo ?? tm.view };
  const y = box.top + (mmXY(sid)[1] - v.y) * box.height / v.h;
  if (y < top - 48 && y > box.top + 56) {
    return;
  }
  // the middle of what the sheet leaves of the map
  v.y += (y - (Math.max(box.top, 0) + top) / 2) * v.h / box.height;
  clampView(v);
  moveTo(v);
}

function showPanel() {
  // the row under the mouse goes away with the list
  dropHover();
  tm.lit = -1;
  $("tpan").classList.remove("hid");
  $("trw").classList.add("tp-open");
}

/** the book whose line is on the map is marked in Your lines; "" clears the mark */
function lnRowOn(id: string) {
  document.querySelectorAll<HTMLElement>("#decks .deck").forEach(r => r.classList.toggle("on", !!id && r.dataset.id === id));
}

/** a line opened in Your lines (src/board.ts): the map goes to it and keeps it lit, the rest faded, until it is left */
function focusLine(li: number) {
  if ($("tmap").classList.contains("hid") || $("trip").classList.contains("hid")) {
    return;
  }
  netFor(li);
  tm.foc = li;
  tm.auto = true;
  paintLit();
  moveTo(fitLine(li));
}

/** the line is left (Esc, another part of the page): nothing is lit, and the map zooms out to all of it, unless the view was
    moved by hand meanwhile. With Trip itself left, tripBack does it */
function leaveLine() {
  if ((tm.foc >= 0 || tm.auto) && !$("trip").classList.contains("hid")) {
    dropHover();
    tm.foc = tm.lit = -1;
    paintLit();
    if (tm.auto) {
      tm.auto = false;
      moveTo(wholeView());
    }
  }
}

/** Trip comes up again, from a line's page or another tab: no card, no line picked, and the whole map if it was on one */
function tripBack() {
  dropPanel();
  // the row the mouse was on when Trip was left never saw it go
  dropHover();
  tm.lit = -1;
  paintLit();
  if (tm.view.w && $("tmap").clientWidth) {
    backAt = sameView(tm.view, wholeView()) ? { ...tm.view } : null;
    drawMap();
  }
}
/** the whole map as Trip came up with it. Its rows are drawn after that, and on a phone make Your lines taller: a view nobody
    has moved since is fitted above it again */
let backAt: MMView | null = null;
{
  const ro = new ResizeObserver(() => requestAnimationFrame(() => {
    if (!backAt || !trlDock() || trlO !== 1 || mvTo || tm.foc >= 0 || tm.selLine >= 0 || !$("tmap").clientWidth || !sameView(tm.view, backAt)) {
      return;
    }
    const v = wholeView();
    if (!sameView(v, backAt)) {
      tm.view = v;
      backAt = { ...v };
      drawMap();
    }
  }));
  ro.observe($("decks"));
  ro.observe($("ghnew"));
}

document.addEventListener("pointerdown", e => {
  if ($("tpan").classList.contains("hid") && !(e.target as Element).closest("#trl,#tmap")) {
    leaveLine();
  }
}, true);
document.addEventListener("focusin", e => {
  const t = e.target as Element;
  if (tm.foc >= 0 && t.matches(":focus-visible") && !t.closest("#trl,#tmap")) {
    leaveLine();
  }
});
/* Esc: a card is closed; else Your lines goes back to the line you ride and the map out to all of it */
document.addEventListener("keydown", e => {
  if (e.key !== "Escape" || e.defaultPrevented || cur_() !== "trip" || !$("set").classList.contains("hid") || !$("dlg").classList.contains("hid")) {
    return;
  }
  const x = $("tpan").querySelector<HTMLElement>(".tp-x");
  if (x && !$("tpan").classList.contains("hid")) {
    x.click();
  } else {
    foldRow();
  }
});

/** lights line li (-1: none) while the mouse or the keyboard is on it: its row in Your lines in the line's own colour, and
    its line on the map with the rest faded, as when it is picked. With none, the line opened in Your lines is lit. Nothing is drawn again. A phone has no pointer to rest
    there: a tap picks the line instead */
function litLine(li: number) {
  dropHover();
  if (li !== tm.lit) {
    tm.lit = li;
    paintLit();
  }
}
/* A mouse crossing lines and rows must not make the map flash (seizures: WCAG allows three flashes a second). A highlight
   follows the pointer only once it rests, stays a moment after it leaves, and the pointer changes it at most once in
   HOVER.gap. A press, a click and the keyboard don't wait (litLine) */
const HOVER = { rest: 90, leave: 250, gap: 350 };
let hovLi: number | null = null;
let hovT: ReturnType<typeof setTimeout> | undefined;
let hovAt = -HOVER.gap;
function hoverLine(li: number) {
  if (li === hovLi) {
    return;
  }
  dropHover();
  if (li === tm.lit) {
    return;
  }
  hovLi = li;
  hovT = setTimeout(() => {
    litLine(li);
    hovAt = performance.now();
  }, Math.max(li < 0 ? HOVER.leave : HOVER.rest, hovAt + HOVER.gap - performance.now()));
}
/** forgets the highlight the pointer was about to get */
function dropHover() {
  clearTimeout(hovT);
  hovLi = null;
}
function paintLit() {
  // a line or a station that is picked keeps the map to itself
  const hov = $("trw").classList.contains("tp-open") ? -1 : tm.lit;
  const li = $("trw").classList.contains("tp-open") ? -1 : hov >= 0 ? hov : tm.foc;
  document.querySelectorAll<HTMLElement>("#decks .deck, #ghnew .gh-row").forEach(r => r.classList.toggle("lit", hov >= 0 && r.dataset.li === String(hov)));
  const g = $("tmap").querySelector(".mm-g");
  if (!g || li < 0 && !g.classList.contains("lit")) {
    return;
  }
  const mine = [...g.querySelectorAll<SVGElement>("[data-l]")];
  const has = (el: SVGElement) => el.dataset.l!.split(" ").includes(String(li));
  // a line that isn't in the part of the map on show fades nothing: the map would only go pale
  const m = $("tmap").getBoundingClientRect();
  const on = li >= 0 && (li === tm.foc || mine.some(el => {
    if (!has(el) || !tm.tw && el.dataset.st == null) {
      return false;
    }
    const b = el.getBoundingClientRect();
    return b.right > m.left && b.left < m.right && b.bottom > m.top && b.top < m.bottom;
  }));
  g.classList.toggle("lit", on);
  g.querySelectorAll(".mm-glow.lt").forEach(x => x.remove());
  for (const el of mine) {
    const hi = on && has(el);
    el.classList.toggle("hi", hi);
    if (!el.classList.contains("mm-ln")) {
      continue;
    }
    // a line you don't ride is grey until it is lit
    if (el.classList.contains("mm-off")) {
      el.style.stroke = hi ? lnFill(li) : "var(--rule)";
    }
    if (hi) {
      const w = el.cloneNode() as SVGElement;
      w.setAttribute("class", "mm-glow lt");
      w.removeAttribute("data-l");
      w.style.stroke = lnFill(li);
      el.before(w);
    }
  }
}
{
  const trl = $("trl");
  const rowLi = (t: EventTarget | null) => +((t as Element | null)?.closest<HTMLElement>("[data-li]")?.dataset.li ?? -1);
  // the row the mouse is pressing (-1: none): it stays lit until the button comes up
  let held = -1;
  // the keyboard lit what is lit now, so leaving with the keyboard unlights it
  let kbLit = false;
  // pointermove, not pointerover: rows sliding under a mouse that rests would light whichever one arrives
  trl.addEventListener("pointermove", e => {
    if (e.pointerType !== "touch" && held < 0) {
      hoverLine(rowLi(e.target));
    }
  });
  trl.addEventListener("pointerleave", () => {
    if (held < 0) {
      hoverLine(-1);
    }
  });
  trl.addEventListener("pointerdown", e => {
    if (e.pointerType !== "touch" && e.button === 0) {
      held = rowLi(e.target);
      if (held >= 0) {
        litLine(held);
      }
    }
  });
  // let go on the row: its click picks it. Anywhere else: nothing was picked
  const letUp = (e: PointerEvent) => {
    const li = held;
    held = -1;
    if (li >= 0 && (e.type === "pointercancel" || rowLi(e.target) !== li)) {
      litLine(-1);
    }
  };
  addEventListener("pointerup", letUp);
  addEventListener("pointercancel", letUp);
  // a press takes the focus from whatever had it, which must not unlight what is being pressed
  addEventListener("pointerdown", () => kbLit = false, true);
  trl.addEventListener("focusin", e => {
    if ((e.target as Element).matches(":focus-visible")) {
      kbLit = true;
      litLine(rowLi(e.target));
    }
  });
  trl.addEventListener("focusout", () => {
    if (kbLit) {
      kbLit = false;
      litLine(-1);
    }
  });
}

/** the card is closed: back to Your lines with no row open, and the map zooms out */
function closePanel() {
  tm.shown = ["", 0];
  const li = tm.selLine;
  const kb = $("tpan").contains(document.activeElement);
  lnRowOn("");
  tm.selLine = -1;
  $("tmap").classList.remove("ln-on");
  tm.selSt = tm.at = "";
  tm.face = null;
  $("tpan").classList.add("hid");
  $("tpan").classList.remove("pk");
  $("trw").classList.remove("tp-open");
  shutRow(false);
  if (kb) {
    lineRows().find(x => x.dataset.li === String(li))?.querySelector<HTMLElement>(".lb-r")!.focus({ preventScroll: true });
  }
  if (tm.auto) {
    leaveLine();
  } else {
    if (!mvTo) {
      clampView();
    }
    drawMap();
  }
}

/** rides one lesson of a book: its line page with that station picked, then Depart */
async function departFrom(id: string, g: string) {
  await openDeck(id);
  if ([...$("lf").options].some(x => x.value === g)) {
    pickLesson(g);
  }
  start();
}

/* ---------- 全台: the whole island, your lines in colour and the free ones grey (canvas MT6-Taiwan). Our own simplified
   outline, in its own units: K per degree of longitude, a little more per degree of latitude ---------- */
const TW_K = 128;
const TW_W = 440;
const TW_H = 530;
const twP = (p: [number, number]): [number, number] => [(p[0] - 119.95) * TW_K + 20, (25.42 - p[1]) * TW_K * 1.1 + 12];
/* where each free line's name sits: which point, and which side */
const TW_LABEL: Record<string, [number, string]> = { A: [-1, "s"], TG: [0, "n"], KR: [0, "w"], KO: [-1, "e"], HSR: [6, "w"] };
/* the inset of the Taipei Metro in the sea, beside Taipei */
const TW_IN: [number, number, number] = [292, 36, 136];
/* the switch's words for each map */
const NET_SW: Record<string, [string, string]> = { taipei: ["台北", "Taipei"], airport: ["機場", "Airport"], taichung: ["台中", "Taichung"], kaohsiung: ["高雄", "Kaohsiung"], hsr: ["高鐵", "HSR"] };

/** runs f with another map's units on (for the inset) */
function withNet<T>(net: MetroNet, f: () => T): T {
  const n0 = tm.net;
  const g0 = G;
  tm.net = net;
  G = geoOf(net);
  try {
    return f();
  }
  finally {
    tm.net = n0;
    G = g0;
  }
}

function twSvg() {
  const o: string[] = [];
  const pt = (ps: [number, number][]) => ps.map(twP).map(([x, y]) => f1(x) + "," + f1(y)).join(" ");
  o.push(`<polygon class="tw-land" points="${pt(TW_ISLAND)}"/>`);
  // the free lines: the ones you ride last, on top, in colour
  const lis = FREE_LINES.map((_, i) => METRO_LINES.length + i).sort((a, b) => +tm.lines.has(a) - +tm.lines.has(b));
  for (const li of lis) {
    const L = FREE_LINES[li - METRO_LINES.length];
    const on = tm.lines.has(li);
    const col = on ? lnFill(li) : "var(--twg)";
    const pts = TW_TRACE[li].map(twP);
    const d = pts.map(([x, y], i) => (i ? "L" : "M") + f1(x) + "," + f1(y)).join(" ");
    o.push(`<g data-net="${L.city}" data-l="${li}" class="tw-l"><path d="${d}" class="mm-hit"/><path d="${d}" class="tw-ln${on ? " on" : ""}${L.code === "HSR" && !on ? " hsr" : ""}" style="stroke:${col}"/>`);
    for (const [x, y] of pts) {
      o.push(`<circle cx="${f1(x)}" cy="${f1(y)}" r="${on ? 3.2 : 2.4}" class="tw-dot" style="stroke:${col}"/>`);
    }
    const [k, side] = TW_LABEL[L.code];
    const [x, y] = pts[(k + pts.length) % pts.length];
    const [dx, dy, anc] = ({ s: [0, 18, "middle"], n: [0, -9, "middle"], w: [-9, 4, "end"], e: [9, 4, "start"] } as Record<string, [number, number, string]>)[side];
    o.push(`<text class="tw-lb" lang="zh-TW" x="${f1(x + dx)}" y="${f1(y + dy)}" text-anchor="${anc}" style="fill:${on ? lnText(li) : "var(--mut)"}">${L.zh}</text></g>`);
  }
  for (const [zh, en, lon, lat, side] of TW_CITIES) {
    const [x, y] = twP([lon, lat]);
    const e = side === "e";
    o.push(`<text class="tw-ct" x="${f1(e ? x + 9 : x - 9)}" y="${f1(y + 4)}" text-anchor="${e ? "start" : "end"}"><tspan lang="zh-TW">${zh}</tspan><tspan dx="3">${en}</tspan></text>`);
  }
  // Taipei: a star of the six lines, joined to the inset of the real network
  const [tx, ty] = twP(TW_TAIPEI);
  const [ix, iy, iw] = TW_IN;
  o.push(`<path d="M${f1(tx + 8)},${f1(ty - 4)} L${ix},${iy + iw / 2}" class="tw-lead"/>`);
  o.push('<g data-net="taipei" class="tw-tp">');
  for (let i = 0; i < METRO_LINES.length; i++) {
    const a = Math.PI / 6 + i * Math.PI / 3;
    o.push(`<line x1="${f1(tx - 9 * Math.cos(a))}" y1="${f1(ty - 9 * Math.sin(a))}" x2="${f1(tx + 9 * Math.cos(a))}" y2="${f1(ty + 9 * Math.sin(a))}" style="stroke:${lnFill(i)}"/>`);
  }
  o.push(`<circle cx="${f1(tx)}" cy="${f1(ty)}" r="14" class="tw-ring"/><circle cx="${f1(tx)}" cy="${f1(ty)}" r="22" class="mm-tap"/></g>`);
  const g = geoOf(TAIPEI_NET);
  const mini = withNet(TAIPEI_NET, () => TAIPEI_NET.lis.flatMap(li => (TAIPEI_NET.draw ?? TAIPEI_NET.routes)[li].map(p => `<path data-l="${li}" d="${mmPath(p)}" style="stroke:${tm.lines.has(li) ? lnFill(li) : "var(--rule)"}"/>`)).join(""));
  o.push(`<g data-net="taipei" class="tw-in"><rect x="${ix}" y="${iy}" width="${iw}" height="${iw + 22}" rx="12"/>`
    + `<svg x="${ix + 6}" y="${iy + 6}" width="${iw - 12}" height="${iw - 12}" viewBox="0 0 ${f1(g.w)} ${f1(g.h)}" class="tw-mini">${mini}</svg>`
    + `<text x="${ix + 10}" y="${iy + iw + 12}" class="tw-cap"><tspan lang="zh-TW">台北捷運</tspan><tspan dx="4">Taipei Metro</tspan></text></g>`);
  return o.join("");
}

/** puts a map on show (its view as you left it, else its own start) */
function setNet(net: MetroNet) {
  letGo();
  if (tm.view.w) {
    tm.views.set(tm.tw ? "tw" : tm.net.id, { ...tm.view });
  }
  tm.tw = false;
  tm.net = net;
  G = geoOf(net);
  tm.drawn = "";
  const v = tm.views.get(net.id);
  tm.view = v ? { ...v } : { x: 0, y: 0, w: 0, h: 0 };
  paintSwitch();
  mapLabel();
}

/** the map stops, and lets go of a line it moved to by itself: the whole map then, not drawn yet */
function letGo() {
  stopHand();
  stopMove();
  if (tm.auto && tm.view.w && $("tmap").clientWidth) {
    tm.view = wholeView();
  }
  tm.auto = false;
  dropHover();
  tm.foc = tm.lit = -1;
}

/** hides the panel without drawing (a switch draws next) */
function dropPanel() {
  tm.shown = ["", 0];
  lnRowOn("");
  tm.selLine = -1;
  $("tmap").classList.remove("ln-on");
  tm.selSt = tm.at = "";
  tm.face = null;
  $("tpan").classList.add("hid");
  $("trw").classList.remove("tp-open");
  // last: how much of the map shows, which the whole map is fitted to, depends on what covers its foot
  letGo();
}

function showNet(net: MetroNet) {
  dropPanel();
  setNet(net);
  if (tm.view.w) {
    clampView();
    drawMap(true);
  } else {
    mapHome();
  }
}

function showTw() {
  dropPanel();
  if (tm.view.w && !tm.tw) {
    tm.views.set(tm.net.id, { ...tm.view });
  }
  tm.tw = true;
  tm.drawn = "";
  const v = tm.views.get("tw");
  tm.view = v ? { ...v } : { x: 0, y: 0, w: 0, h: 0 };
  paintSwitch();
  mapLabel();
  if (tm.view.w) {
    clampView();
    drawMap(true);
  } else {
    mapHome();
  }
}

/** the city a deck of yours rides, or the one on show: the middle choice of the switch */
function swCity(): MetroNet | null {
  if (!tm.tw && tm.net !== TAIPEI_NET) {
    return tm.net;
  }
  const li = tm.cur >= METRO_LINES.length ? tm.cur : [...tm.lines.keys()].find(x => x >= METRO_LINES.length);
  return li === undefined ? null : netOf(li);
}

/** 全台 / 台北 / the city, over the map; and 全台's key */
function paintSwitch() {
  // the key of Taiwan's map shows with it, at the foot of Your lines
  $("trw").classList.toggle("isl", tm.tw);
  const box = $("tmap");
  const sw = box.querySelector<HTMLElement>(".mm-sw");
  if (!sw) {
    return;
  }
  const city = swCity();
  const on = tm.tw ? "tw" : tm.net.id;
  const it = (id: string, zh: string, en: string) => `<button type="button" data-sw="${id}" aria-pressed="${id === on}"><span lang="zh-TW">${zh}</span> ${en}</button>`;
  // 全台 first: the biggest map, and the only way to it (zooming out stops at the city's whole map)
  sw.innerHTML = it("tw", "全台", "Taiwan") + it("taipei", ...NET_SW.taipei) + (city ? it(city.id, ...NET_SW[city.id]) : "");
  sw.querySelectorAll<HTMLElement>("button").forEach(b => b.onclick = () => {
    const id = b.dataset.sw!;
    if (id === "tw") {
      if (!tm.tw) {
        showTw();
      }
    } else if (tm.tw || tm.net.id !== id) {
      showNet(METRO_NETS[id]);
    }
  });
  paintFreeLine();
}

/** the line a deck you add from a file rides next: by Add deck at the foot of Your lines, and at the top of Add a deck. It
    used to be a card over the map of Taiwan */
function paintFreeLine() {
  const [nx] = freeOrder(allDecks, "");
  document.querySelectorAll(".tw-nx").forEach(e => e.textContent = ALL_LINES[nx].zh);
  const z = $("imfrz");
  ziSet(z, nx);
  z.style.setProperty("--c", lnFill(nx));
  z.style.setProperty("--ct", lnText(nx));
  $("imfrs").textContent = "A deck you import rides the " + ALL_LINES[nx].en + " next. The Taipei Metro books keep their own lines.";
}

/* your lines on a phone with a map (Trip A): a bar docked over the tabs, the map filling the screen above it. Three stops
   (filbert, 2026-12-30): shut (0), one row (1: what a tap or a short pull opens, so the map keeps most of the screen) and
   pulled right up (2); it stays as you left it while the app is open. On a computer the list sits beside the map, always
   open */
let trlO = 0;
const trlDock = () => $("trw").classList.contains("dock") && !matchMedia("(min-width:1024px)").matches;
function trlSync() {
  const open = !trlDock() || trlO > 0;
  $("trl").classList.toggle("open", open);
  $("trl").classList.toggle("one", trlDock() && trlO === 1);
  $("trltg").setAttribute("aria-expanded", String(open));
  // the grip: an up arrow while shut, straight at one row (it goes both ways), a down arrow pulled right up
  $("trlgr").classList.remove("live");
  $("trlgr").style.setProperty("--b", String(trlDock() ? trlO - 1 : 1));
  // shut, its rows can't be reached with Tab or a screen reader
  $("trlb").inert = !open;
  trlFit();
  trlOne();
}
function trlSet(stop: number) {
  const was = trlO;
  // the whole map, not moved since: it is fitted again to what shows of it now
  const whole = !!tm.view.w && sameView(mvTo ?? tm.view, wholeView());
  trlO = stop;
  trlSync();
  if (tm.foc >= 0 && tm.auto) {
    // the line opened fits what shows; pulled right up, it is left as it was
    if (stop < 2) {
      moveTo(fitLine(tm.foc));
    }
  } else if (whole) {
    moveTo(wholeView());
  } else if (stop < was && tm.view.w && !mvTo) {
    clampView();
    drawMap();
  }
}
const trlTabs = () => parseFloat(getComputedStyle($("trip")).getPropertyValue("--tabh")) || 64;
/** the row that shows at the one-row stop: the open one, else the one you ride */
const trlRow = () => lineRows().find(r => r.classList.contains("open")) ?? ridden() ?? lineRows()[0];
/** how tall Your lines is at a stop on a phone: pulled right up (2), or the bar, the column names and one row (1) */
function trlTall(stop: number) {
  const mt = parseFloat(getComputedStyle($("trip")).getPropertyValue("--mt")) || 180;
  const all = Math.max(62, Math.min(62 + $("trlb").scrollHeight, Math.min(innerHeight * .56, innerHeight - mt - trlTabs() - 24)));
  const r = stop === 1 ? trlRow() : undefined;
  // 4: the borders of the sheet and the board, and a hair under the row
  return r?.offsetHeight ? Math.min(all, 62 + $("trlb").querySelector<HTMLElement>(".lb-cc")!.offsetHeight + r.offsetHeight + 4) : all;
}
/** at one row: the sheet takes that row's height, and the list brings it up under the column names */
function trlOne() {
  const box = $("trlb");
  const r = trlRow();
  if (!trlDock() || trlO !== 1 || !r?.offsetHeight) {
    return;
  }
  $("trw").style.setProperty("--trl1", trlTall(1) + "px");
  box.scrollTop += r.getBoundingClientRect().top - box.getBoundingClientRect().top - box.querySelector<HTMLElement>(".lb-cc")!.offsetHeight;
}
/* the map's top and the tab bar's height, so the map fills what's between them */
function trlFit() {
  if (!trlDock() || $("trip").classList.contains("hid")) {
    return;
  }
  const r = $("tmap").getBoundingClientRect();
  const tabs = document.querySelector<HTMLElement>(".tabs");
  const st = $("trip").style;
  st.setProperty("--mt", Math.round(r.top + scrollY) + "px");
  st.setProperty("--tabh", (tabs && tabs.offsetHeight) + "px");
}
{
  /* a pull ends in a click on the bar too: that click is the pull's, not a tap */
  let pulled = false;
  const tap = () => {
    if (pulled) {
      pulled = false;
    } else if (trlDock()) {
      trlSet(trlO ? 0 : 1);
    }
  };
  $("trltg").onclick = tap;
  $("trlgr").onclick = tap;
  /* pull the bar up or down: like a sheet's top bar, the sheet follows the finger, and letting go settles it on the nearest
     stop, or the next one that way after a quick flick or a pull past 60px; a shorter pull springs back */
  const h = document.querySelector<HTMLElement>(".trl-h")!;
  const trl = $("trl");
  let y0 = -1, id = -1, h0 = 0, one = 0, hi = 0, dy = 0, t0 = 0, moved = false;
  h.addEventListener("pointerdown", e => {
    if (!trlDock() || e.button > 0) {
      y0 = -1;
      return;
    }
    y0 = e.clientY;
    id = e.pointerId;
    dy = 0;
    moved = false;
    t0 = performance.now();
  });
  h.addEventListener("pointermove", e => {
    if (y0 < 0 || e.pointerId !== id) {
      return;
    }
    dy = e.clientY - y0;
    if (!moved) {
      if (Math.abs(dy) <= 8) {
        return;
      }
      // once it is a pull, the bar keeps the pointer, so the release still lands here when it ends over the list or the map
      moved = true;
      h.setPointerCapture(id);
      h0 = trl.getBoundingClientRect().height;
      one = trlTall(1);
      hi = trlTall(2);
      trl.style.transition = "none";
      $("trlgr").classList.add("live");
    }
    const ht = Math.max(62, Math.min(hi, h0 - dy));
    trl.style.maxHeight = Math.round(ht) + "px";
    // up arrow shut, straight at one row, down arrow pulled right up
    $("trlgr").style.setProperty("--b", (ht < one ? (ht - one) / Math.max(1, one - 62) : (ht - one) / Math.max(1, hi - one)).toFixed(3));
  });
  const end = (e: PointerEvent) => {
    if (y0 < 0 || e.pointerId !== id) {
      return;
    }
    y0 = -1;
    if (!moved) {
      return;
    }
    const v = dy / Math.max(1, performance.now() - t0);
    const at = [62, one, hi];
    let stop = trlO;
    if (e.type === "pointerup" && Math.abs(dy) > 24) {
      const next = Math.max(0, Math.min(2, trlO + (dy < 0 ? 1 : -1)));
      const near = at.reduce((b, y, i) => Math.abs(y - (h0 - dy)) < Math.abs(at[b] - (h0 - dy)) ? i : b, 0);
      if (Math.abs(v) > .6) {
        stop = next;
      } else {
        stop = near === trlO && Math.abs(dy) > 60 ? next : near;
      }
    }
    pulled = true;
    setTimeout(() => pulled = false, 400);
    /* settle from where the finger left it: the open height is set for the slide, then handed back to the sheet's own */
    trl.style.transition = "max-height .22s var(--ease)";
    trlSet(stop);
    trl.style.maxHeight = at[stop] + "px";
    setTimeout(() => {
      trl.style.transition = "";
      trl.style.maxHeight = "";
    }, 260);
  };
  h.addEventListener("pointerup", end);
  h.addEventListener("pointercancel", end);
  // the list could not scroll that far while the sheet was still taller
  trl.addEventListener("transitionend", e => {
    if (e.target === trl && e.propertyName === "max-height") {
      trlOne();
    }
  });
  new ResizeObserver(() => requestAnimationFrame(trlOne)).observe($("decks"));
  addEventListener("resize", trlSync);
}

/** what the map shows, for a screen reader */
function mapLabel() {
  const box = $("tmap");
  const svg = box.querySelector("svg");
  if (!svg) {
    return;
  }
  const lines = [...tm.lines.values()];
  if (tm.tw) {
    svg.setAttribute("aria-label", "Map of Taiwan with your lines and the free lines." + (lines.length ? " Your lines: " + lines.map(l => ALL_LINES[l.li].en).join(", ") + "." : ""));
    return;
  }
  const mine = lines.filter(l => tm.net.lis.includes(l.li));
  const here = hereSt();
  const ml = tm.lines.get(tm.cur);
  const where = here && ml ? " You are at station " + (ml.at + 1) + " of " + ml.les.length + ", " + tm.net.st[here].en + ", on the " + ALL_LINES[tm.cur].en + "." : "";
  svg.setAttribute("aria-label", tm.net.en + " map." + (mine.length ? " Your lines: " + mine.map(l => ALL_LINES[l.li].en + " (" + l.name + ")").join(", ") + "." : "") + where);
}

/* the map. lines: your decks' lessons by line (one deck per line, the one ridden last when two share it); cur: the line
   of your next lesson */
function paintTripMap(lines: MapLine[], cur: number) {
  const box = $("tmap");
  tm.lines = new Map(lines.map(l => [l.li, l]));
  tm.cur = cur;
  // the rows were drawn again: the one under the mouse went with them
  tm.lit = -1;
  if (!box.querySelector("svg")) {
    box.innerHTML = '<svg role="img" preserveAspectRatio="none"><g class="mm-g"></g></svg><div class="mm-sw" role="group" aria-label="Map"></div>'
      + '<div class="mm-cp" aria-hidden="true"><svg viewBox="0 0 30 30"><circle cx="15" cy="15" r="13.5"/><path d="M15,4.5 L18.6,15 L11.4,15Z"/><text x="15" y="24">N</text></svg></div>'
      + '<div class="mm-ctl"><div class="mm-zm">'
      + '<button class="ib" type="button" data-z="1" aria-label="Zoom in" title="Zoom in">' + ic("plus") + "</button>"
      + '<button class="ib" type="button" data-z="-1" aria-label="Zoom out" title="Zoom out">' + ic("minus") + "</button>"
      + '<button class="ib" type="button" data-z="0" aria-label="Where you are" title="Where you are">' + ic("pin") + "</button></div></div>";
    mapGestures(box.querySelector("svg")!);
    // the map you ride first
    tm.net = cur >= 0 ? netOf(cur) : TAIPEI_NET;
    G = geoOf(tm.net);
    // the box has no size while the tab is hidden, and changes with the window: start the view once it has one
    // in the next frame, as the Where you are map's
    new ResizeObserver(() => requestAnimationFrame(() => {
      if (!box.clientWidth) {
        return;
      }
      stopMove();
      const li = tm.selLine >= 0 ? tm.selLine : tm.foc;
      if (!tm.view.w) {
        mapHome();
        // a station picked before the map had its size: kept clear of the panel now
        clearOfSheet(tm.selSt);
        return;
      }
      if (tm.auto && li >= 0 && !tm.selSt) {
        tm.view = fitLine(li);
      }
      clampView();
      drawMap();
    })).observe(box);
    box.querySelectorAll<HTMLElement>(".mm-ctl button").forEach(b => b.onclick = () => {
      const z = +b.dataset.z!;
      if (z) {
        zoomBy(mmStep(mmScale(), z), undefined, undefined, false, true);
      } else {
        // back to the map you ride, at the station you're at: a view of your own, no line picked
        tm.auto = false;
        tm.foc = -1;
        paintLit();
        const net = tm.cur >= 0 ? netOf(tm.cur) : TAIPEI_NET;
        if (tm.tw || tm.net !== net) {
          dropPanel();
          setNet(net);
        }
        mapHome(true);
      }
    });
  }
  paintSwitch();
  mapLabel();
  requestAnimationFrame(() => {
    drawMap(true);
    // the panel says what the new numbers change: still on the station picked, else on what is next now
    whenUp(panelAgain);
  });
}
