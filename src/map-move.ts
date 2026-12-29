/* Zhàntái · How Trip's map moves by itself: to a line opened in Your lines, back out to the whole map, to where you are
   (filbert, 2026-12-28). A finger, the wheel and the zoom buttons are in trip.ts; any of them stops a move at once.

   The way there: position and zoom as one curve (van Wijk and Nuij, "Smooth and efficient zooming and panning"), which
   pulls out a little on a far jump, slow at both ends. A new pick on the way starts from where the map is and takes over
   from the move it cuts short, speed and all, so nothing jumps, stops or queues.

   Smooth on a slow phone: drawing the map is the slow part, so the part of it the move passes over is drawn once, before
   it starts, at the closest zoom the move reaches (names and lines are only ever shown smaller than drawn, so they stay
   sharp). Then that picture is moved and scaled by one animation, which the browser runs off the main thread. A way too
   long for one picture gets the next one drawn before the first runs out, on the same clock. English names and tag numbers
   take the look they have where the move ends once, at its start: nothing flickers on the way. */

interface MMView {
  x: number;
  y: number;
  w: number;
  h: number;
}
/** what the SVG holds now: a part of the map (SVG units), drawn at s screen px per unit */
interface MMPic extends MMView {
  s: number;
}
interface MMMove {
  /** the view dt ms after its start */
  at: (dt: number) => MMView;
  to: MMView;
  t0: number;
  ms: number;
}
let mmPic: MMPic | null = null;
/** the move under way, and where the next one goes while its picture is being drawn */
let mv: MMMove | null = null;
let mvTo: MMView | null = null;
let mvRaf = 0;
let mvAnim: Animation | null = null;
/** when the picture has to be drawn again, further along */
let mvNext = Infinity;

/** how far a far jump pulls out: at 1, one between two lines a whole view apart shows about a tenth more of the map */
const MV_RHO = 1;
/** at most this much smaller than drawn, and this much drawn at once: boxes of the map's size, and pixels on the screen */
const MV_SMALL = 2.6;
const MV_BOXES = 8;
const MV_PX = 12e6;

const sameView = (a: MMView, b: MMView, px = .5) => {
  const s = $("tmap").clientWidth / b.w;
  return Math.abs(a.x - b.x) * s < px && Math.abs(a.y - b.y) * s < px && Math.abs(a.w - b.w) * s < px;
};

/** the curve between two views: len, how long it is (about 1 for twice as close, or for a view's width across), and the
    view at e of it (0 to 1) */
function viewWay(a: MMView, b: MMView): { len: number; at: (e: number) => MMView } {
  const [ax, ay, bx, by] = [a.x + a.w / 2, a.y + a.h / 2, b.x + b.w / 2, b.y + b.h / 2];
  const d = Math.hypot(bx - ax, by - ay);
  const r2 = MV_RHO * MV_RHO;
  const view = (u: number, w: number): MMView => {
    const h = w * b.h / b.w;
    return { x: ax + (bx - ax) * u - w / 2, y: ay + (by - ay) * u - h / 2, w, h };
  };
  if (d < 1e-3 * Math.min(a.w, b.w)) {
    const z = Math.log(b.w / a.w);
    return { len: Math.abs(z) / MV_RHO, at: e => view(e, a.w * Math.exp(z * e)) };
  }
  const b0 = (b.w * b.w - a.w * a.w + r2 * r2 * d * d) / (2 * a.w * r2 * d);
  const b1 = (b.w * b.w - a.w * a.w - r2 * r2 * d * d) / (2 * b.w * r2 * d);
  const r0 = Math.log(Math.sqrt(b0 * b0 + 1) - b0);
  const r1 = Math.log(Math.sqrt(b1 * b1 + 1) - b1);
  const c0 = Math.cosh(r0);
  return { len: (r1 - r0) / MV_RHO, at: e => {
    const r = r0 + (r1 - r0) * e;
    return view(a.w / (r2 * d) * (c0 * Math.tanh(r) - Math.sinh(r0)), a.w * c0 / Math.cosh(r));
  } };
}

/** 500 to 800 ms, longer for a longer way */
const wayMs = (len: number) => Math.round(Math.min(800, Math.max(500, 440 + 260 * len)));
const smooth = (p: number) => p <= 0 ? 0 : p >= 1 ? 1 : p * p * p * (p * (6 * p - 15) + 10);
/** slow at the start and the end, the end a little longer */
const mvEase = (p: number) => smooth(1 - Math.pow(1 - Math.min(1, Math.max(0, p)), 1.25));

/** a move from a view, or on from another move at time t: over its first part the old one's way fades into the new one's */
function newMove(from: MMView, to: MMView, t: number, old: MMMove | null): MMMove {
  const a = old ? old.at(t - old.t0) : from;
  const way = viewWay(a, to);
  const ms = wayMs(way.len);
  const own = (dt: number) => dt >= ms ? { ...to } : way.at(mvEase(dt / ms));
  if (!old) {
    return { at: own, to, t0: t, ms };
  }
  const turn = ms * .5;
  const o0 = t - old.t0;
  return { to, t0: t, ms, at: dt => {
    const n = own(dt);
    if (dt >= turn) {
      return n;
    }
    const k = smooth(dt / turn);
    const o = old.at(o0 + dt);
    const mix = (p: number, q: number) => p + (q - p) * k;
    const w = Math.exp(mix(Math.log(o.w), Math.log(n.w)));
    const h = w * to.h / to.w;
    return { x: mix(o.x + o.w / 2, n.x + n.w / 2) - w / 2, y: mix(o.y + o.h / 2, n.y + n.h / 2) - h / 2, w, h };
  } };
}

/** the part of a view with map on it, with a little round it (pad, of the view); a view past the map's edge is blank there */
function onMap(v: MMView, pad: number): [number, number, number, number] {
  const [W, H] = tm.tw ? [TW_W, TW_H] : [G.w, G.h];
  const [px, py] = [v.w * pad, v.h * pad];
  return [Math.max(v.x - px, -20), Math.max(v.y - py, -20), Math.min(v.x + v.w + px, W + 20), Math.min(v.y + v.h + py, H + 20)];
}
const holds = (p: MMPic, v: MMView) => {
  const [x0, y0, x1, y1] = onMap(v, 0);
  const e = .5 / p.s;
  return x0 >= p.x - e && y0 >= p.y - e && x1 <= p.x + p.w + e && y1 <= p.y + p.h + e;
};

/** the picture for a move from dt on, and until when it holds: as much of the way as fits in one */
function movePic(m: MMMove, dt: number, also: MMView[] = []): { pic: MMPic; end: number } {
  const box = $("tmap");
  const [bw, bh] = [box.clientWidth, box.clientHeight];
  const most = Math.min(MV_BOXES * bw * bh, MV_PX / Math.pow(devicePixelRatio || 1, 2));
  const s1 = bw / m.to.w;
  let r: [number, number, number, number] | null = null;
  let [s, lo, end] = [0, Infinity, dt];
  const take = (v: MMView, must: boolean, pad = .06) => {
    const q = onMap(v, pad);
    const u: [number, number, number, number] = r ? [Math.min(r[0], q[0]), Math.min(r[1], q[1]), Math.max(r[2], q[2]), Math.max(r[3], q[3])] : q;
    const sv = bw / v.w;
    const [ns, nl] = [Math.max(s, sv), Math.min(lo, sv)];
    if (!must && (ns / nl > MV_SMALL || (u[2] - u[0]) * (u[3] - u[1]) * ns * ns > most)) {
      return false;
    }
    [r, s, lo] = [u, ns, nl];
    return true;
  };
  also.forEach(v => take(v, true));
  const step = m.ms / 48;
  for (let t = dt; ; t += step) {
    const last = t >= m.ms;
    if (!take(m.at(last ? m.ms : t), t === dt, last ? .12 : .06)) {
      break;
    }
    end = t;
    if (last) {
      end = Infinity;
      break;
    }
  }
  // nearly the scale it ends at: exactly it, on whole pixels there, so what it ends on is already the finished picture
  if (Math.abs(s / s1 - 1) < 1e-3) {
    s = s1;
  }
  const at = (v: number, o: number) => o + Math.floor((v - o) * s) / s;
  const [x, y] = [at(r![0], m.to.x), at(r![1], m.to.y)];
  return { pic: { x, y, w: Math.ceil((r![2] - x) * s) / s, h: Math.ceil((r![3] - y) * s) / s, s }, end };
}

/** the transform that shows view v of the picture */
function picAt(v: MMView, bw: number) {
  const p = mmPic!;
  const s = bw / v.w;
  return `translate(${((p.x - v.x) * s).toFixed(2)}px,${((p.y - v.y) * s).toFixed(2)}px) scale(${(s / p.s).toFixed(5)})`;
}

/** draws a part of the map into the SVG (its shapes are already there: paintMap) */
function drawPic(p: MMPic) {
  const svg = $("tmap").querySelector("svg")!;
  const q = mmPic;
  if (!q || q.x !== p.x || q.y !== p.y || q.w !== p.w || q.h !== p.h || q.s !== p.s) {
    svg.setAttribute("viewBox", [p.x, p.y, p.w, p.h].map(n => n.toFixed(3)).join(" "));
    svg.style.width = (p.w * p.s).toFixed(2) + "px";
    svg.style.height = (p.h * p.s).toFixed(2) + "px";
    mmPic = p;
  }
  placePic();
}

/** puts the picture where the view is, or on its way there */
function placePic() {
  const svg = $("tmap").querySelector("svg")!;
  const bw = $("tmap").clientWidth;
  const was = mvAnim;
  mvAnim = null;
  svg.style.transform = picAt(tm.view, bw);
  if (mv && svg.animate && document.timeline) {
    const n = Math.ceil(mv.ms / 16);
    const m = mv;
    mvAnim = svg.animate([...Array(n + 1)].map((_, i) => ({ transform: picAt(m.at(i / n * m.ms), bw) })), { duration: m.ms, fill: "both" });
    // every picture's animation runs on the move's own clock, so one takes over from another in place
    mvAnim.startTime = m.t0;
  }
  was?.cancel();
}

/** moves the map to a view by itself. Reduced motion, or nothing to move: it is there at once */
function moveTo(to: MMView) {
  const box = $("tmap");
  if (!box.querySelector("svg") || ![to.x, to.y, to.w, to.h].every(Number.isFinite)) {
    return;
  }
  stopHand();
  if (mvTo && sameView(mvTo, to)) {
    drawMap();
    return;
  }
  if (lessMotion() || !tm.view.w || !box.clientWidth || !mv && sameView(tm.view, to)) {
    stopMove();
    tm.view = { ...to };
    drawMap();
    return;
  }
  cancelAnimationFrame(mvRaf);
  mvTo = to;
  /* first the picture, while the map stands still or goes on with the move it was on; the frame after it is drawn, off it
     goes: the time drawing takes is not cut from the move */
  const old = mv;
  const now = performance.now();
  const m = newMove(tm.view, to, now, old);
  const { pic } = movePic(m, 0, old ? [0, 60, 120].map(t => old.at(now - old.t0 + t)) : [tm.view]);
  paintMap(false, pic.s);
  mvNext = Infinity;
  drawPic(pic);
  mvRaf = requestAnimationFrame(() => mvRaf = requestAnimationFrame(t => {
    if (!box.clientWidth) {
      endMove();
      return;
    }
    mv = newMove(tm.view, to, t, old);
    mvNext = t + nextPic(mv, 0, movePic(mv, 0).end);
    placePic();
    mvRaf = requestAnimationFrame(moveTick);
  }));
}
/** when to draw the next picture (ms into the move): well before this one runs out */
const nextPic = (m: MMMove, dt: number, end: number) => end >= m.ms ? Infinity : Math.max(dt + 60, end - 240);

function moveTick(t: number) {
  if (!mv) {
    return;
  }
  const dt = Math.max(0, t - mv.t0);
  if (dt >= mv.ms || !$("tmap").clientWidth) {
    endMove();
    return;
  }
  tm.view = mv.at(dt);
  if (t >= mvNext) {
    const { pic, end } = movePic(mv, dt);
    mvNext = mv.t0 + nextPic(mv, dt, end);
    drawPic(pic);
  } else if (!mvAnim) {
    $("tmap").querySelector("svg")!.style.transform = picAt(tm.view, $("tmap").clientWidth);
  }
  mvRaf = requestAnimationFrame(moveTick);
}

/** the move is over (or its screen was left): the map is where it was going */
function endMove() {
  const to = mvTo;
  cancelAnimationFrame(mvRaf);
  mv = mvTo = null;
  if (to) {
    tm.view = { ...to };
  }
  const p = mmPic;
  const bw = $("tmap").clientWidth;
  // already the finished picture: nothing to draw
  if (p && bw && to && p.s === bw / to.w && holds(p, to)) {
    paintMap();
    placePic();
  } else {
    drawMap();
  }
  mvAnim?.cancel();
  mvAnim = null;
}

/** stops a move where it is */
function stopMove() {
  if (!mvTo) {
    return;
  }
  cancelAnimationFrame(mvRaf);
  if (mv) {
    tm.view = mv.at(performance.now() - mv.t0);
  }
  mv = mvTo = null;
  if (mmPic && $("tmap").clientWidth) {
    placePic();
  }
  mvAnim?.cancel();
  mvAnim = null;
}
