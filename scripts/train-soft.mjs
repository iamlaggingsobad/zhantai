/* "Soft air" (filbert's pick, 2027-01-02): turns a flat drawing from plan/design/train-window/art into one with light,
   depth and fine detail. Every shape stays where its maker put it after looking at photos; this only paints it better:
   walls get a sunny and a shaded side, panes, sills and roofs; circles become leafy crowns, curves wooded hills, water
   ripples. Colours become tokens {rrggbb f d} that src/train.ts turns into the light of the hour and the weather:
   the material's own colour, its face (l in the sun, s in the shade, t top, n plain, w water or glass, e its own light)
   and how far away it is, 0 to 9 (air gets in between). {on}: how lit the lamps are, {on3}: a third of that.
   A file named <layer>.soft.svg is already drawn that way and passes through as it is. */

const n1 = (v) => { const s = (Math.round(v * 10) / 10).toString(); return s === "-0" ? "0" : s.replace(/^(-?)0\./, "$1."); };
const n2 = (v) => (Math.round(v * 100) / 100).toString().replace(/^(-?)0\./, "$1.");
/** numbers after a command letter: a minus needs no space before it */
const nums = (...v) => v.map(n1).reduce((a, x) => a + (a && x[0] !== "-" ? " " : "") + x, "");
export const tok = (hex, face = "n", d = 0) => `{${hex.replace("#", "")}${face}${Math.max(0, Math.min(9, Math.round(d)))}}`;
const rgb = (h) => [0, 2, 4].map((i) => parseInt(h.replace("#", "").slice(i, i + 2), 16));
const hexOf = (a) => a.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
export const mix = (a, b, k) => { const y = rgb(b); return hexOf(rgb(a).map((v, i) => v + (y[i] - v) * k)); };
function hsl(h) {
  const [r, g, b] = rgb(h).map((v) => v / 255);
  const x = Math.max(r, g, b);
  const n = Math.min(r, g, b);
  const d = x - n;
  const l = (x + n) / 2;
  const hue = !d ? 0 : x === r ? ((g - b) / d + 6) % 6 : x === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [hue * 60, d ? d / (1 - Math.abs(2 * l - 1)) : 0, l];
}
const green = (h) => { const [a, s] = hsl(h); return a > 68 && a < 172 && s > .1; };
export function seeded(text) {
  let n = [...text].reduce((a, c) => Math.imul(a ^ c.charCodeAt(0), 16777619), 2166136261);
  return () => { n = n + 0x6D2B79F5 | 0; let t = Math.imul(n ^ n >>> 15, 1 | n); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

/* ---------- reading ---------- */
/** one file's shapes, in the order they are painted */
export function read(svg, hexFor) {
  const shapes = [];
  const [, w, h] = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(svg);
  for (const [, tag] of svg.matchAll(/<path ([^>]*)\/>/g)) {
    const at = (k) => new RegExp(`(?:^|\\s)${k}="([^"]*)"`).exec(tag)?.[1];
    const paint = at("fill") !== "none" && at("fill") || at("stroke");
    const [, name, hex] = /var\(--([a-z]+\d?),\s*(#[0-9a-f]{6})\)/.exec(paint);
    const base = { name, hex: (hexFor ? hexFor(name, hex) : hex).slice(1), lit: at("class") === "lit", sw: at("fill") === "none" ? +at("stroke-width") : 0 };
    for (const sub of at("d").split(/(?=M)/)) {
      const s = shape(sub.trim());
      if (s) {
        shapes.push({ ...base, ...s });
      }
    }
  }
  return { w: +w, h: +h, shapes };
}
function shape(d) {
  const t = d.match(/[a-zA-Z]|-?\d*\.?\d+/g);
  if (!t) {
    return null;
  }
  let i = 0;
  const pts = [];
  let x = 0;
  let y = 0;
  let cmd = "";
  const arcs = [];
  let curved = false;
  const num = () => +t[i++];
  while (i < t.length) {
    if (/[a-zA-Z]/.test(t[i])) {
      cmd = t[i++];
      if (cmd === "z") {
        continue;
      }
    }
    if (cmd === "M") { x = num(); y = num(); cmd = "L"; pts.push([x, y]); }
    else if (cmd === "L") { x = num(); y = num(); pts.push([x, y]); }
    else if (cmd === "l") { x += num(); y += num(); pts.push([x, y]); }
    else if (cmd === "h") { x += num(); pts.push([x, y]); }
    else if (cmd === "v") { y += num(); pts.push([x, y]); }
    else if (cmd === "a") {
      const [rx, ry, , big, sweep] = [num(), num(), num(), num(), num()];
      const [dx, dy] = [num(), num()];
      arcs.push({ rx, ry, big, sweep, x0: x, y0: y, dx, dy, at: pts.length });
      // its belly, for the box
      const m = Math.hypot(dx, dy) / 2 || 1;
      const r = Math.max(rx, m);
      const s = (big ? r + Math.sqrt(Math.max(0, r * r - m * m)) : r - Math.sqrt(Math.max(0, r * r - m * m))) * (ry / rx);
      const k = (sweep ? 1 : -1) * s / (2 * m);
      pts.push([x + dx / 2 + dy * k, y + dy / 2 - dx * k]);
      x += dx;
      y += dy;
      pts.push([x, y]);
    }
    else if (cmd === "H") { x = num(); pts.push([x, y]); }
    else if (cmd === "V") { y = num(); pts.push([x, y]); }
    else if (/[qQcCsStT]/.test(cmd)) {
      // a curve: its box is close enough to that of its ends and half way to its handles
      const n = { q: 2, c: 3, s: 2, t: 1 }[cmd.toLowerCase()];
      const l = Array.from({ length: n }, () => cmd === cmd.toLowerCase() ? [x + num(), y + num()] : [num(), num()]);
      const e = l[n - 1];
      l.slice(0, -1).forEach(([a, b]) => pts.push([(a + (x + e[0]) / 2) / 2, (b + (y + e[1]) / 2) / 2]));
      [x, y] = e;
      pts.push(e);
      curved = true;
    }
    else { throw new Error("path command " + cmd); }
  }
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const box = { x: Math.min(...xs), y: Math.min(...ys), r: Math.max(...xs), b: Math.max(...ys) };
  box.w = box.r - box.x;
  box.h = box.b - box.y;
  if (arcs.length === 2 && Math.abs(arcs[0].dx + arcs[1].dx) < .01 && Math.abs(arcs[0].dy) < .01 && Math.abs(Math.abs(arcs[0].dx) - arcs[0].rx * 2) < .35) {
    const { x0, y0, rx, ry, dx } = arcs[0];
    return { k: "c", cx: x0 + Math.sign(dx) * rx, cy: y0, rx, ry, x: x0 + (dx < 0 ? -2 * rx : 0), y: y0 - ry, r: x0 + (dx < 0 ? 0 : 2 * rx), b: y0 + ry, w: 2 * rx, h: 2 * ry };
  }
  if (!curved && !arcs.length && /^M[^a-zA-Z]+h[^a-zA-Z]+v[^a-zA-Z]+h[^a-zA-Z]+z$/.test(d)) {
    return { k: "r", ...box };
  }
  return { k: "p", d, pts, closed: /z$/.test(d), round: curved || arcs.length > 0, ...box };
}

/* ---------- drawing ---------- */
export class Soft {
  constructor(w, h, seed, { wrap = true } = {}) {
    Object.assign(this, { hide: 999, w, h, wrap, R: seeded(seed), defs: [], keys: new Map(), out: [] });
  }
  rnd(a, b) { return a + (b - a) * this.R(); }
  pick(l) { return l[Math.floor(this.R() * l.length)]; }
  def(key, make) {
    if (!this.keys.has(key)) {
      const id = "g" + this.defs.length.toString(36);
      this.keys.set(key, `url(#${id})`);
      this.defs.push(make(id));
    }
    return this.keys.get(key);
  }
  /** top to bottom; stops: [offset, colour, opacity] */
  grad(stops, y0, y1) {
    y0 = Math.round(y0);
    y1 = Math.max(y0 + 1, Math.round(y1));
    return this.def(`${stops.join()}|${y0}|${y1}`, (id) => `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="${y0}" y2="${y1}">${stops.map(([o, c, a]) => `<stop${o ? ` offset="${n2(o)}"` : ""} stop-color="${c}"${a === undefined || a === 1 ? "" : ` stop-opacity="${n2(a)}"`}/>`).join("")}</linearGradient>`);
  }
  /** the same for any box: across it, left to right */
  across(stops) {
    return this.def("x" + stops.join(), (id) => `<linearGradient id="${id}">${stops.map(([o, c, a]) => `<stop${o ? ` offset="${n2(o)}"` : ""} stop-color="${c}"${a === undefined || a === 1 ? "" : ` stop-opacity="${n2(a)}"`}/>`).join("")}</linearGradient>`);
  }
  /** a round glow, one for each colour and strength */
  halo(hex, a) {
    return this.def(`h${hex}${a}`, (id) => `<radialGradient id="${id}"><stop stop-color="{${hex}e0}" stop-opacity="${a}"/><stop offset=".3" stop-color="{${hex}e0}" stop-opacity="${n2(a * .36)}"/><stop offset="1" stop-color="{${hex}e0}" stop-opacity="0"/></radialGradient>`);
  }
  path(d, fill, { op, stroke, sw, dash, cap = "round", x0 = 0, x1 = 0 } = {}) {
    if (!d) {
      return;
    }
    let a = fill ? ` fill="${fill}"` : ' fill="none"';
    if (stroke) {
      a += ` stroke="${stroke}" stroke-width="${n2(sw)}"` + (cap === "butt" ? "" : ` stroke-linecap="${cap}" stroke-linejoin="round"`) + (dash ? ` stroke-dasharray="${dash}"` : "");
    }
    if (op !== undefined && op !== 1) {
      a += ` opacity="${typeof op === "number" ? n2(op) : op}"`;
    }
    this.out.push(`<path${a} d="${d}"/>`);
    // what leaves on one side comes in on the other
    if (this.wrap && x0 < 0) { this.out.push(`<path${a} transform="translate(${this.w})" d="${d}"/>`); }
    if (this.wrap && x1 > this.w) { this.out.push(`<path${a} transform="translate(${-this.w})" d="${d}"/>`); }
  }
  svg() {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n1(this.w)} ${n1(this.h)}">${this.defs.length ? `<defs>${this.defs.join("")}</defs>` : ""}${this.out.join("")}</svg>`;
  }

  /* ---- leaves ---- */
  /** the sunny top of a crown: a few leafy bows, hollow below */
  cap(x, cy, q, deep = .5) {
    const n = q < 1.6 ? 2 : q < 3.6 ? 3 : 4;
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const a = 3.35 + 2.4 * i / n;
      const k = q * this.rnd(.92, 1.06);
      pts.push([x + k * Math.cos(a), cy + k * Math.sin(a) * .95]);
    }
    if (q < 1.45 || n === 3 && q < 2.5) {
      // too small for three bows: one rounded top, or two
      if (q >= 1.45) { pts.splice(1, 2, [(pts[1][0] + pts[2][0]) / 2, Math.min(pts[1][1], pts[2][1])]); return this.bows(pts, q, deep); }
      const [[ax, ay], [bx, by]] = [pts[0], pts[n]];
      const z = Math.hypot(bx - ax, by - ay) * .55;
      return `M${nums(ax, ay)}a${nums(z, z * .85)} 0 0 1 ${nums(bx - ax, by - ay)}q${nums((ax - bx) * .35, (ay - by) * .5 + q * deep * .5, ax - bx, ay - by)}z`;
    }
    return this.bows(pts, q, deep);
  }
  bows(pts, q, deep) {
    let d = "M" + nums(...pts[0]);
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1];
      const [bx, by] = pts[i];
      const z = Math.hypot(bx - ax, by - ay) * .55;
      d += `a${nums(z, z)} 0 0 1 ${nums(bx - ax, by - ay)}`;
    }
    const [ax, ay] = pts.at(-1);
    const [bx, by] = pts[0];
    return d + `q${nums((bx - ax) * .35, (by - ay) * .5 + q * deep * .5, bx - ax, by - ay)}z`;
  }
  /** a clump with a leafy edge */
  clump(cx, cy, rx, ry = rx) {
    const n = Math.max(4, Math.min(14, Math.round(3 + rx * 1.1)));
    const a0 = this.rnd(0, 6.28);
    const pts = Array.from({ length: n }, (_, i) => { const a = a0 + i * 6.2832 / n; const k = this.rnd(.88, 1.04); return [cx + rx * k * Math.cos(a), cy + ry * k * Math.sin(a)]; });
    let d = "M" + nums(...pts[0]);
    pts.forEach(([ax, ay], i) => { const [bx, by] = pts[(i + 1) % n]; const z = Math.hypot(bx - ax, by - ay) * .56; d += `a${nums(z, z)} 0 0 1 ${nums(bx - ax, by - ay)}`; });
    return d + "z";
  }
  /** tree crowns: dark below, their own green in the middle, lit where the sun comes from (top left) */
  crowns(list, hex, d, lit = green(hex) ? "a9c46a" : "ffffff") {
    if (!green(hex) && d < 4) { hex = mix(hex, "#e58aa4", .25); }
    let base = ""; let m = ""; let l = ""; let g = "";
    let [x0, x1, y0, y1] = [1e9, -1e9, 1e9, -1e9];
    for (const { cx, cy, rx, ry } of list) {
      x0 = Math.min(x0, cx - rx); x1 = Math.max(x1, cx + rx); y0 = Math.min(y0, cy - ry); y1 = Math.max(y1, cy + ry);
      base += this.clump(cx, cy, rx, ry);
      // clumps inside it: smaller and more of them on a big tree
      const q = Math.max(1.1, Math.min(3.4, Math.sqrt(rx) * 1.05));
      const n = Math.max(1, Math.round(rx * ry / (q * q) * .5));
      for (let i = 0; i < n; i++) {
        const a = this.rnd(0, 6.28);
        const k = Math.sqrt(this.R()) * .84;
        const ux = k * Math.cos(a);
        const uy = k * Math.sin(a);
        const [x, y] = [cx + ux * rx, cy + uy * ry + q * .3];
        if (y - q > this.hide) { continue; }
        const sun = -.55 * ux - .8 * uy;
        if (sun > -.45) { m += this.cap(x, y, q * this.rnd(.8, 1.15), .6); }
        if (sun > -.02) { l += this.cap(x - q * .15, y - q * .12, q * this.rnd(.55, .8), .45); }
        if (sun > .38 && q > 1.2) { g += this.cap(x - q * .3, y - q * .35, q * .36, .45); }
      }
    }
    const o = { x0, x1 };
    this.path(base, this.grad([[0, tok(hex, "n", d)], [.5, tok(hex, "s", d)], [1, tok(mix(hex, green(hex) ? "#1f3a2c" : "#7a4a5a", .25), "s", d)]], y0, y1), o);
    this.path(m, tok(hex, "n", d), o);
    this.path(l, tok(mix(hex, lit, d < 4 ? .5 : .22), "l", d), { ...o, op: .88 });
    this.path(g, tok(mix(hex, lit, .85), "t", d), { ...o, op: .8 });
  }
  /** woods below a line: top(x) is the edge of the trees. rows: how many behind each other */
  woods(x0, x1, top, foot, hex, d, r, rows, lit = "a9c46a") {
    foot = Math.min(foot, this.hide + 2);
    for (let k = 0; k < rows; k++) {
      let hi = 1e9;
      let low = -1e9;
      for (let i = 0; i <= 24; i++) { const y = top(x0 + (x1 - x0) * i / 24); hi = Math.min(hi, y); low = Math.max(low, y); }
      const off = (foot - hi) * k / (rows + .6);
      const yy = (x) => top(x) + off + Math.sin(x * .21 + k * 2.1) * r * .3;
      const pts = [];
      for (let x = x0; x < x1 - r * .5; x += r * this.rnd(1.1, 1.9)) { pts.push([x, yy(x) + this.rnd(-.25, .25) * r]); }
      pts.push([x1, this.wrap && x1 - x0 >= this.w ? pts[0][1] : yy(x1)]);
      let dd = `M${nums(x0, foot)}L${nums(...pts[0])}`;
      for (let i = 1; i < pts.length; i++) { const [ax, ay] = pts[i - 1]; const [bx, by] = pts[i]; const q = Math.hypot(bx - ax, by - ay) * .56; dd += `a${nums(q, q)} 0 0 1 ${nums(bx - ax, by - ay)}`; }
      dd += `V${n1(foot)}z`;
      const t = hi + off;
      this.path(dd, this.grad([[0, tok(hex, "n", d)], [.55, tok(hex, "s", d)], [1, tok(hex, "s", d + 1)]], t - r, t + Math.max(10, r * 4)));
      let m = ""; let l = ""; let g = "";
      for (let x = x0 + r * .4; x < x1 - r * .3;) {
        const q = r * this.rnd(.72, 1.25);
        const cy = yy(x) + q * .42 + this.rnd(-.1, .45) * r;
        if (cy - q > foot) { x += q * 1.32; continue; }
        if (r >= 3.1 && d < 4 || this.R() < .5) { m += this.cap(x, cy, q * .95, .62); }
        if (this.R() < .88) { l += this.cap(x - q * .16, cy - q * .12, q * .7, .42); }
        if (r >= 3.1 && d < 4 && this.R() < .6) { g += this.cap(x - q * .34, cy - q * .38, q * .34, .5); }
        x += q * 1.32;
      }
      this.path(m, tok(hex, "n", d));
      this.path(l, tok(mix(hex, lit, d < 4 ? .55 : .25), "l", d), { op: .85 });
      this.path(g, tok(mix(hex, lit, .9), "t", d), { op: .8 });
    }
  }
  /** the air between two distances */
  air(y0, y1, a, d = 9) {
    this.path(`M0 ${n1(y0)}h${n1(this.w)}V${n1(y1)}H0z`, this.grad([[0, tok("e8f0f0", "n", 9), 0], [1, tok("e8f0f0", "n", d), a]], y0, y1));
  }
  /** lamp light in the air, after dark */
  glow(x, y, r, hex = "ffc873", a = .55) {
    this.path(`M${nums(x - r, y)}a${nums(r, r)} 0 1 1 ${n1(2 * r)} 0a${nums(r, r)} 0 1 1 ${n1(-2 * r)} 0`, this.halo(hex, a), { op: "{on}", x0: x - r, x1: x + r });
  }
}
const rect = ({ x, y, w, h }) => `M${nums(x, y)}h${n1(w)}v${n1(h)}h${n1(-w)}z`;
const R = (x, y, w, h) => rect({ x, y, w, h });
const inside = (a, b, e = .7) => a.x >= b.x - e && a.r <= b.r + e && a.y >= b.y - e && a.b <= b.b + e;
const over = (a, b) => a.x < b.r - .05 && a.r > b.x + .05 && a.y < b.b - .05 && a.b > b.y + .05;

/* what the blue-grey stand-in houses of the flat drawings are made of */
const WALLS = ["d6bd9c", "cdb394", "ddd3c3", "c3c9c8", "d9c7ab", "b9b2a6", "cfb693", "c9a98c", "e0d8ca", "b3bfc4", "cfae93", "d8cdba"];
const GREENS = ["4f7d4b", "5a8648", "467346", "62894a"];

/** dist: how far the layer is; kind: far, mid, near, own, thing */
export function soften(svg, { seed, kind, hexFor, dist = { far: 5, mid: 2, near: 0, own: 1, track: 1, thing: 0 }[kind], towns = true, hide = 999, sea = false }) {
  const art = read(svg, hexFor);
  const s = new Soft(art.w, art.h, seed, { wrap: false });
  // nothing is drawn where something nearer always stands in front of it
  const L = art.shapes.filter((q) => q.y < hide);
  s.hide = hide;
  const full = (q) => q.w > art.w * .9;
  // where the signs of the shops shine at night
  const neon = /^[\\/]?(views[\\/]ximen|stations[\\/]nanshijiao)[\\/]/.test(seed);
  const shines = (q) => { const [, a, l] = hsl(q.hex); return neon && q.name !== "brick" && a > .3 && l > .3 && l < .75 && q.w * q.h > 10 && q.w < 50 && q.h < 34 && (q.h > 3 || q.w < 6); };
  const shine = (q) => { const c = mix(q.hex, "#ffffff", .12); s.path(rect(q), `{${c}e0}`, { op: "{on}" }); s.glow(q.x + q.w / 2, q.y + q.h / 2, Math.min(18, Math.max(q.w, q.h) * .8 + 3), c, .34); };

  /* ---- what is it? ---- */
  L.forEach((q, i) => {
    q.i = i;
    const own = green(q.hex);
    const [hue, sat, light] = hsl(q.hex);
    const woody = own && hue < 153 && light < .6;
    const pink = (([h, a, l]) => (h > 325 || h < 14) && a > .3 && l > .76)(hsl(q.hex));
    q.leaf = q.k === "c" && !q.lit && !q.sw && (own || q.name === "far" && kind !== "thing" || pink && q.rx > 2.4) && q.w > 2.2;
    if (q.lit) { q.is = q.k === "c" ? "lamp" : "light"; }
    else if (q.sw) { q.is = "stroke"; }
    else if (q.leaf) { q.is = "leaf"; }
    else if (q.k === "r" && (q.name === "water" && q.w > 30 || q.w > 40 && hue > 155 && hue < 215 && sat > .27 && q.name !== "mid" && q.name !== "far") && q.h > (q.name === "water" ? 0 : 5)
      && (kind === "own" ? q.b > art.h - 2 && q.w > 60 : q.name === "water" || q.y > 50 && q.b > 72)) { q.is = "water"; }
    else if (q.name === "shine" && q.k === "r" && q.h < 2 && q.w > 2 && q.w < 60) { q.is = L.some((p) => p.is === "water" && over(p, q)) || kind === "own" && q.y > 50 ? "ripple" : "box"; }
    else if (kind !== "thing" && q.k === "p" && !q.round && (own && hue < 153 && light < .74 || q.name === "far") && (q.w > 90 && q.h > 7 && q.b > art.h - 42 && q.pts.length > 7 || q.w > 34 && q.h > 11 && q.b > art.h - 24)) { q.is = "hill"; }
    else if (kind !== "thing" && own && q.k === "r" && (q.w > 40 && q.b > art.h - 1 && q.h < 15 || q.w > 300 && q.h < 30 || light > .55 && q.w > 60 && q.y > 50 && kind !== "own")) { q.is = "grass"; }
    else if (kind !== "thing" && woody && q.k === "r" && q.w > 42 && q.h > 9.5 && q.b > art.h - 16) { q.is = "hedge"; }
    else if (own && q.k === "r" && q.w < 6 && q.h > 6 && q.h > q.w * 1.8 && L.some((p) => p.k === "c" && p.rx > 3 && q.x > p.x && q.r < p.r && p.b > q.y - .5 && p.cy < q.y + q.h * .6)) { q.is = "post"; }
    else if (q.k === "r" && q.w < 2.4 && q.h > 4 && own) { q.is = "post"; }
    else if (q.k === "r" && q.h < 1.7 && q.w > 8 && own) { q.is = "post"; }
    else if (q.k === "r" && q.w >= 5.5 && q.h >= 7.5 && !(kind === "track" && full(q))) { q.is = "wall"; }
    else { q.is = q.k === "r" ? "box" : q.k === "c" ? "ball" : "poly"; }
  });
  L.filter((q) => q.is === "box" && q.h < 1.9 && hsl(q.hex)[0] > 60 && hsl(q.hex)[0] < 160 && L.some((p) => p.is === "hill" && p.i < q.i && over(p, q))).forEach((q) => { q.done = true; });
  const walls = L.filter((q) => q.is === "wall");
  /* ---- what is on which wall, if nothing was painted in between ---- */
  const on = new Map(walls.map((q) => [q, []]));
  L.forEach((q, i) => {
    if (!/^(box|light|ball|poly|wall)$/.test(q.is) || q.sw) { return; }
    for (let j = i - 1; j >= 0; j--) {
      const p = L[j];
      if (p.is === "wall" && inside(q, p) && q.w * q.h < p.w * p.h * .6) {
        on.get(p).push(q);
        q.on = p;
        return;
      }
      if (over(p, q) && !(p.on && p.on === q.on) && p.is !== "box" && p.is !== "light") { return; }
    }
  });
  const hexes = new Map();
  /** the stand-in blue houses get a real wall, each its own; near ones a little more colour */
  const wallHex = (q) => {
    if (kind === "own" && q.name === "mid") { return "93acb8"; }
    if (kind === "own" && q.name === "far") { return "b4c5cb"; }
    if (q.name !== "mid" && q.name !== "far" && !(q.name === "near" && q.w < 60) || !towns) { return q.hex; }
    const key = Math.round(q.x);
    if (!hexes.has(key)) { hexes.set(key, WALLS[Math.floor(seeded(seed + key)() * WALLS.length)]); }
    return hexes.get(key);
  };
  const D = (q) => dist + (kind === "far" || kind === "thing" ? 0 : q.name === "far" ? 4 : q.name === "mid" ? (kind === "own" ? 1 : 2) : 0);

  /* ---- painters ---- */
  const shadowUnder = (d, op = .3, x0 = 0, x1 = 0) => s.path(d, tok("1c2540", "n", dist), { op, x0, x1 });
  function glassRows(rows, wall, d) {
    // long bands of windows: panes, a pale sill, a dark lintel
    const hs = [...new Set(rows.map((q) => q.h))];
    for (const h of hs) {
      const l = rows.filter((q) => q.h === h);
      const pane = Math.max(1.6, Math.min(3.4, h * 1.25));
      const dd = l.map((q) => `M${nums(q.x + .15, q.y + h / 2)}h${n1(q.w - .15)}`).join("");
      const [y0, y1] = [Math.min(...l.map((q) => q.y)), Math.max(...l.map((q) => q.b))];
      const hex = l[0].hex;
      s.path(dd, null, { stroke: s.grad([[0, tok(mix(hex, "#8fb4c6", .45), "w", d + 1)], [1, tok(mix(hex, "#3d5563", .3), "n", d + 1)]], y0, y1 + .1), sw: h, dash: `${n2(pane - .38)} .38`, cap: "butt" });
      if (h > 1.1) {
        s.path(l.map((q) => `M${nums(q.x - .3, q.b + .22)}h${n1(q.w + .6)}`).join(""), null, { stroke: tok(mix(wall, "#ffffff", .4), "t", d), sw: .4, cap: "butt", op: .75 });
        s.path(l.map((q) => `M${nums(q.x, q.y + .2)}h${n1(q.w)}`).join(""), null, { stroke: tok("1c2a38", "s", d), sw: .4, cap: "butt", op: .55 });
        // a blind half down, a curtain, an air conditioner under the sill
        let blind = ""; let ac = "";
        l.forEach((q) => {
          for (let x = q.x + .15; x < q.r - pane; x += pane) {
            const k = s.R();
            if (k < .1) { blind += R(x, q.y, pane - .38, h * s.rnd(.4, .8)); }
            else if (k < .15 && h > 1.8 && dist < 3) { ac += R(x + .2, q.b + .45, 1.5, 1); }
          }
        });
        s.path(blind, tok("efe6d2", "n", d), { op: .55 });
        s.path(ac, tok("e4e6e2", "l", d));
      }
    }
  }
  function smallPanes(list, d) {
    if (!list.length) { return; }
    const [y0, y1] = [Math.min(...list.map((q) => q.y)), Math.max(...list.map((q) => q.b))];
    const hex = list[0].hex;
    s.path(list.map(rect).join(""), s.grad([[0, tok(mix(hex, "#8fb4c6", .3), "w", d)], [1, tok(hex, "n", d)]], y0, y1));
    s.path(list.filter((q) => q.h > 1.2).map((q) => R(q.x, q.y, q.w, Math.min(.5, q.h * .2))).join(""), tok("1c2a38", "s", d), { op: .5 });
    s.path(list.filter((q) => q.h > 1.5 && q.w > 1).map((q) => `M${nums(q.x + q.w * .12, q.b)}L${nums(q.x + q.w * .12, q.y + q.h * .35)}L${nums(q.x + q.w * .5, q.y + q.h * .2)}V${n1(q.b)}z`).join(""), tok("dceef4", "w", d), { op: .3 });
    s.path(list.filter((q) => q.h > 1.2).map((q) => R(q.x - .2, q.b, q.w + .4, .35)).join(""), tok("fff8ea", "t", d), { op: .6 });
  }
  const DARK = (q, wall) => hsl(q.hex)[2] < hsl(wall)[2] - .1;
  function wall(q, topLevel = true) {
    const hex = wallHex(q);
    const d = D(q);
    const tall = q.h > q.w * 1.6 && q.w < 9;
    const brick = q.name === "brick" || (hsl(hex)[0] < 25 && hsl(hex)[1] > .3 && hsl(hex)[2] < .62);
    s.path(rect(q), s.grad([[0, tok(mix(hex, "#ffffff", .06), "l", d)], [1, tok(hex, "l", d + (kind === "own" ? 1 : 2))]], q.y, q.b));
    if (shines(q)) { shine(q); }
    const side = Math.max(1.1, q.w * (tall ? .3 : .24));
    if (brick && q.w > 9 && q.h > 9 && d < 4) {
      let c = "";
      for (let y = q.y + 1.4; y < q.b - .5; y += 1.5) { c += `M${nums(q.x + .3, y)}h${n1(q.w - .6)}`; }
      s.path(c, null, { stroke: tok(mix(hex, "#4a2018", .5), "s", d), sw: .22, cap: "butt", op: .5, dash: "2.3 .5" });
    }
    const kids = on.get(q) || [];
    const bands = kids.filter((k) => k.is === "box" && k.h < 5 && k.w > 7 && k.w > q.w * .42 && DARK(k, hex));
    const panes = kids.filter((k) => k.is === "box" && !bands.includes(k) && k.w < 7.5 && k.h < 8 && DARK(k, hex));
    const plain = kids.filter((k) => !bands.includes(k) && !panes.includes(k) && k.is !== "light");
    kids.forEach((k) => { k.done = true; });
    for (const h of new Set(bands.map((k) => k.hex))) { glassRows(bands.filter((k) => k.hex === h), hex, d); }
    for (const h of new Set(panes.map((k) => k.hex))) { smallPanes(panes.filter((k) => k.hex === h), d); }
    if (!kids.length && q.w > 9 && q.h > 14 && kind !== "own" && d < 8 && !brick) {
      // a bare box in the distance: floors of windows
      const n = Math.max(2, Math.round(q.w / 3.2));
      const c = (q.w - side) / n;
      s.path(Array.from({ length: n }, (_, i) => `M${nums(q.x + c * (i + .5), q.y + 2.2)}V${n1(q.b)}`).join(""), null, { stroke: tok("7f97a4", "w", d), sw: c * .5, dash: "1.3 1.2", cap: "butt", op: .8 });
      let w = "";
      for (let y = q.y + 2.2; y < q.b - 2; y += 2.5) { for (let i = 0; i < n; i++) { if (s.R() < .22) { w += R(q.x + c * (i + .25), y, c * .5, 1.3); } } }
      s.path(w, "{ffd48ae0}", { op: "{on}" });
    }
    plain.forEach(one);
    // the shaded side, over everything on the wall, and the edge that catches the light
    s.path(R(q.r - side, q.y, side, q.h), tok("1f2b4e", "n", d), { op: d > 4 ? .2 : .3 });
    if (q.w > 7 && d < 6) {
      s.path(R(q.x, q.y, .45, q.h), tok("ffffff", "t", d), { op: .5 });
      s.path(R(q.r - side - .15, q.y, .3, q.h), tok("ffffff", "t", d), { op: .22 });
    }
    s.path(R(q.x - .2, q.y - .1, q.w - side + .2, .55), tok(mix(hex, "#ffffff", .3), "t", d));
    lights(kids.filter((k) => k.is === "light"), d);
    if (topLevel && kind === "mid" && q.w > 13 && q.b > art.h - 6 && d < 5 && !L.some((p) => p !== q && !p.on && p.b > q.y - 8 && p.b < q.y + 1.2 && p.r > q.x && p.x < q.r)) { roof(q, d); }
  }
  /** what stands on a flat roof in Taipei: a tin room, a steel tank on legs, a low wall */
  function roof(q, d) {
    const w = q.w * .76;
    const y = q.y;
    let x = q.x + s.rnd(.08, .2) * w;
    while (x < q.x + w - 5) {
      const k = s.R();
      if (k < .36) {
        const c = s.pick(["7fa08f", "a9705c", "8d9aa2", "b8b3a6"]);
        const a = Math.min(s.rnd(5, 9), q.x + w - x);
        s.path(`M${nums(x, y)}v-2.4L${nums(x + a, y - 3.4)}V${n1(y)}z`, s.grad([[0, tok(c, "t", d)], [1, tok(c, "n", d)]], y - 3.4, y));
        s.path(Array.from({ length: Math.floor(a / 1.1) }, (_, i) => `M${nums(x + .8 + i * 1.1, y)}v-2.3`).join(""), null, { stroke: tok(c, "s", d), sw: .2, op: .6, cap: "butt" });
        x += a + 1;
      } else if (k < .62) {
        s.path(R(x + .3, y - 1.3, .3, 1.3) + R(x + 2.3, y - 1.3, .3, 1.3), tok("70787c", "s", d));
        s.path(R(x, y - 4.2, 2.9, 3), s.across([[0, tok("eef1f1", "t", d)], [.5, tok("c6ced1", "l", d)], [1, tok("8d979c", "s", d)]]));
        x += 4;
      } else if (k < .72) {
        s.path(`M${nums(x + .5, y)}v-5.5M${nums(x - .6, y - 4.6)}h2.2M${nums(x - .2, y - 3.7)}h1.4`, null, { stroke: tok("59636a", "n", d), sw: .28 });
        x += 3;
      } else { x += s.rnd(2, 6); }
    }
  }
  function lights(list, d) {
    if (!list.length) { return; }
    const by = new Map();
    list.forEach((q) => by.set(q.hex, [...by.get(q.hex) || [], q]));
    by.forEach((l, hex) => {
      const c = hex === "ffd98a" ? "ffd48a" : hex;
      const small = l.filter((q) => q.k === "r" && q.w < 30 && q.h < 14);
      s.path(small.map(rect).join("") + l.filter((q) => !small.includes(q)).map(raw).join(""), `{${c}e0}`, { op: "{on}" });
      // a warm edge around the bigger ones
      if (d < 4) { small.filter((q) => q.w * q.h > 7).slice(0, 8).forEach((q) => s.glow(q.x + q.w / 2, q.y + q.h / 2, Math.min(13, Math.max(q.w, q.h) * .9 + 2), c, .3)); }
    });
  }
  const raw = (q) => q.k === "r" ? rect(q) : q.k === "c" ? `M${nums(q.cx - q.rx, q.cy)}a${nums(q.rx, q.ry)} 0 1 1 ${n1(2 * q.rx)} 0a${nums(q.rx, q.ry)} 0 1 1 ${n1(-2 * q.rx)} 0` : q.d;
  /** the height of a closed outline at x: its highest and lowest point */
  function span(pts, x) {
    let [a, b] = [1e9, -1e9];
    pts.forEach(([x0, y0], i) => {
      const [x1, y1] = pts[(i + 1) % pts.length];
      if (x0 !== x1 && x >= Math.min(x0, x1) && x <= Math.max(x0, x1)) { const y = y0 + (y1 - y0) * (x - x0) / (x1 - x0); a = Math.min(a, y); b = Math.max(b, y); }
    });
    return [a, b];
  }
  function one(q) {
    const d = D(q);
    const hex = q.name === "near" ? "55656a" : q.hex;
    const [, sat, light] = hsl(hex);
    if (q.is === "wall") { wall(q, false); return; }
    if (q.is === "box") {
      if (q.w > 7 && q.h < 7 && d < 5) { shadowUnder(R(q.x + .4, q.b, q.w - .2, Math.min(1.2, q.h * .5 + .4)), .24); }
      const up = q.h > q.w * 2.2;
      if (up && q.w > 1.1) { s.path(rect(q), s.across([[0, tok(hex, "l", d)], [.3, tok(mix(hex, "#ffffff", .25), "t", d)], [.62, tok(hex, "n", d)], [1, tok(hex, "s", d)]])); }
      else { s.path(rect(q), q.h > 1.6 ? s.grad([[0, tok(hex, "l", d)], [1, tok(hex, "n", d)]], q.y, q.b) : tok(hex, "l", d)); }
      if (!up && q.w > 4 && q.h > 1) { s.path(R(q.x, q.y, q.w, .35), tok(mix(hex, "#ffffff", .35), "t", d), { op: .8 }); }
      if (!up && q.w > 9 && q.h > 2.4 && kind !== "track" && !full(q)) { s.path(R(q.r - q.w * .22, q.y, q.w * .22, q.h), tok("1f2b4e", "n", d), { op: .2 }); }
      if (shines(q)) { shine(q); }
      return;
    }
    if (q.is === "ball" && /steam|smoke|cloud/.test(seed)) {
      s.path(raw(q), s.def("steam", (id) => `<radialGradient id="${id}"><stop stop-color="${tok("ffffff", "l", 1)}" stop-opacity=".8"/><stop offset=".55" stop-color="${tok("ffffff", "l", 1)}" stop-opacity=".55"/><stop offset="1" stop-color="${tok("ffffff", "l", 1)}" stop-opacity="0"/></radialGradient>`));
      return;
    }
    if (q.is === "ball") {
      s.path(raw(q), q.rx > 1 ? s.grad([[0, tok(mix(hex, "#ffffff", .18), "t", d)], [.5, tok(hex, "l", d)], [1, tok(hex, "s", d)]], q.y, q.b) : tok(hex, "l", d));
      if (q.rx > 2.2) { s.path(`M${nums(q.cx - q.rx * .62, q.cy - q.ry * .2)}a${nums(q.rx * .66, q.ry * .66)} 0 0 1 ${nums(q.rx * .72, -q.ry * .48)}`, null, { stroke: tok("ffffff", "t", d), sw: Math.min(.9, q.rx * .14), op: .5 }); }
      return;
    }
    if (q.is === "poly") {
      const roofy = q.w > 11 && q.w > q.h * 1.5 && !q.round;
      if (q.w > 9 && d < 5 && kind !== "thing") { s.out.push(`<path fill="${tok("1c2540", "n", d)}" opacity=".26" transform="translate(.5 1.3)" d="${q.d}"/>`); }
      s.path(q.d, q.h > 1.5 ? s.grad([[0, tok(mix(hex, "#ffffff", .12), roofy ? "t" : "l", d)], [.55, tok(hex, "l", d)], [1, tok(hex, roofy ? "n" : "s", d)]], q.y, q.b) : tok(hex, "l", d));
      if (!q.round && q.closed && q.h > 2 && q.w > 4) {
        // rows of tiles down a coloured roof, and its ridge in the sun
        const tiled = kind !== "thing" && roofy && sat > .18 && light < .72 && q.h > 2.6 && d < 4;
        if (tiled) {
          let t = "";
          for (let x = q.x + 1.2; x < q.r - .8; x += 1.35) { const [a, b] = span(q.pts, x); if (b - a > 1.1 && b - a < 26) { const c = (x - (q.x + q.w / 2)) / q.w; t += `M${nums(x, a + .3)}L${nums(x + c * 1.6, b - .25)}`; } }
          s.path(t, null, { stroke: tok(mix(hex, "#3a1a10", .4), "s", d), sw: .32, op: .55, cap: "butt" });
        }
        const e = q.pts.map((p, i) => [p, q.pts[(i + 1) % q.pts.length]]).filter(([a, b]) => Math.abs(b[0] - a[0]) > 1.2 && (() => { const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; const [t] = span(q.pts, m[0]); return Math.abs(t - m[1]) < .35; })());
        s.path(e.map(([a, b]) => `M${nums(...a)}L${nums(...b)}`).join(""), null, { stroke: tok(mix(hex, "#fff3d0", .5), "t", d), sw: .5, op: .8 });
        // the far half in the shade, when it is a plain block
        if (!roofy && q.w > 8 && q.h > 8) {
          const c = []; const k = q.x + q.w * .74;
          for (let x = k; x <= q.r - .05; x += Math.max(.5, q.w / 26)) { c.push([x, ...span(q.pts, x)]); }
          const ok = c.filter(([, a, b]) => b > a);
          if (ok.length > 2) { s.path("M" + ok.map(([x, a]) => nums(x, a)).join("L") + "L" + ok.reverse().map(([x, , b]) => nums(x, b)).join("L") + "z", tok("1f2b4e", "n", d), { op: .24 }); }
        }
      }
      return;
    }
    if (q.is === "stroke") {
      s.path(q.d, null, { stroke: tok(hex, "n", d), sw: q.sw });
      if (q.sw > 1.1) { s.out.push(`<path fill="none" stroke="${tok(mix(hex, "#ffffff", .3), "t", d)}" stroke-width="${n2(q.sw * .34)}" stroke-linecap="round" transform="translate(${n2(-q.sw * .16)} ${n2(-q.sw * .2)})" opacity=".8" d="${q.d}"/>`); }
      return;
    }
    if (q.is === "post") {
      const trunk = q.h > q.w && green(q.hex) && L.some((p) => p.leaf && q.x > p.x && q.r < p.r && p.b > q.y - .5 && p.cy < q.y + q.h * .6);
      const c = trunk ? "6a5442" : q.name === "near" || q.name === "mid" ? "5d6a70" : hex;
      s.path(rect(q), q.h > q.w && q.w > .7 ? s.across([[0, tok(c, "t", d)], [.5, tok(c, "n", d)], [1, tok(c, "s", d)]]) : tok(c, "n", d));
      return;
    }
    if (q.is === "lamp") {
      s.path(raw(q), "{fff0c8e0}", { op: "{on}" });
      if (q.rx > .5 && q.rx < 6) { s.glow(q.cx, q.cy, Math.min(15, q.rx * 6 + 3), q.hex === "ffd98a" ? "ffc873" : q.hex, .5); }
      return;
    }
    if (q.is === "light") { lights([q], d); return; }
    if (q.is === "ripple") {
      s.path(`M${nums(q.x, q.y + .4)}q${nums(q.w / 2, -.9, q.w, 0)}q${nums(-q.w / 2, .9, -q.w, 0)}z`, tok("ffffff", "w", d), { op: .75 });
      return;
    }
    if (q.is === "water") { water(q, d); return; }
    if (q.is === "grass") { grass(q, d); return; }
    if (q.is === "hedge") { s.woods(q.x, q.r, () => q.y + 1.5, q.b, q.name === "near" ? "4f7d4b" : q.hex, d, q.h > 16 ? 3.6 : 2.6, Math.max(1, Math.round(q.h / 7))); return; }
    if (q.is === "hill") { hill(q, d); }
  }
  function water(q, d) {
    if (kind === "own" && sea) { q = { ...q, bare: true }; }
    const hex = mix(q.hex, "#3f8299", hsl(q.hex)[0] < 185 ? .15 : .5);
    if (!q.bare) { s.path(rect(q), s.grad([[0, tok(hex, "w", d + 2)], [.3, tok(hex, "w", d)], [1, tok(mix(hex, "#1f5a70", .35), "s", d)]], q.y, q.b)); s.path(R(q.x, q.y, q.w, .8), tok("2c5a5e", "s", d + 1), { op: .4 }); }
    let [a, b] = ["", ""];
    const n = Math.round(q.w * q.h / 130) + 4;
    for (let i = 0; i < n; i++) {
      const t = s.R() ** .8;
      const y = q.y + 1.3 + t * Math.max(0, q.h - 2);
      const w = 4 + t * 15 * s.rnd(.5, 1.3);
      const x = q.x + s.rnd(0, Math.max(0, q.w - w));
      const p = `M${nums(x, y)}q${nums(w * .5, -.3 - t * .5, w, 0)}q${nums(-w * .5, .35 + t * .4, -w, 0)}z`;
      if (i % 3) { a += p; } else { b += p; }
    }
    s.path(b, tok(hex, "s", d), { op: .5 });
    s.path(a, tok("ffffff", "w", d), { op: .5 });
  }
  function grass(q, d) {
    const hex = q.name === "near" ? "4c7a45" : q.hex;
    if (q.h < 2.2) { s.path(rect(q), tok(hex, "n", d)); return; }
    // blades along the top edge, tufts in the light
    let e = `M${nums(q.x, q.b)}V${n1(q.y)}`;
    for (let x = q.x; x < q.r - .1;) { const w = Math.min(s.rnd(2.4, 5), q.r - x); e += `q${nums(w * .5, -s.rnd(.3, 1.1), w, 0)}`; x += w; }
    s.path(e + `V${n1(q.b)}z`, s.grad([[0, tok(mix(hex, "#a9c46a", .3), "l", d)], [.35, tok(hex, "n", d)], [1, tok(hex, "s", d)]], q.y - .5, q.b));
    let t = "";
    for (let i = 0; i < q.w * q.h / 60; i++) { const x = q.x + s.rnd(0, q.w - 2); const y = q.y + s.rnd(.8, Math.max(1, q.h - .4)); t += `M${nums(x, y)}l-.3-1M${nums(x + .5, y)}l.1-1.3M${nums(x + 1, y)}l.5-.9`; }
    s.path(t, null, { stroke: tok(mix(hex, "#c9dc86", .5), "t", d), sw: .28, op: .7 });
  }
  function hill(q, d) {
    const far = q.name === "far" || d > 5;
    const pts = q.pts.filter(([, y], i, l) => y < q.b - .2 || i === 0 || i === l.length - 1);
    const ridge = (x) => span(q.pts, Math.max(q.x + .01, Math.min(q.r - .01, x)))[0];
    const hex = q.name === "far" ? "55855f" : q.hex;
    if (!pts.length) { return; }
    if (far) {
      s.path(q.d, s.grad([[0, tok(hex, "l", d)], [.45, tok(hex, "n", d)], [1, tok(hex, "n", d + 3)]], q.y, q.b));
      // spurs run down it: woods in the sun on their left, in the shade on their right
      const spurs = [];
      for (let x = q.x + s.rnd(0, 26); x < q.r; x += s.rnd(22, 44)) { spurs.push([x, x + s.rnd(8, 24)]); }
      const t = { l: "", s: "", n: "" };
      const many = Math.min(300, q.w * q.h / 42);
      for (let i = 0; i < many; i++) {
        const x = q.x + 1 + s.R() * (q.w - 2);
        const top = ridge(x);
        const k = s.R() ** .8;
        const y = top + 1.4 + k * (q.b - 4 - top);
        if (q.b - top < 5 || y > q.b - 3) { continue; }
        const g = spurs.reduce((m, p) => { const c = x - (p[0] + (p[1] - p[0]) * k); return Math.abs(c) < Math.abs(m) ? c : m; }, 99);
        const f = g > -11 && g < 0 ? "l" : g >= 0 && g < 11 ? "s" : "n";
        t[f] += s.cap(x, y + 1, s.rnd(1.3, 2.3) * (1 + .5 * k), f === "s" ? .9 : .5);
      }
      const c = { l: tok(mix(hex, "#a9c46a", .5), "l", d), n: tok(mix(hex, "#4c7b52", .3), "n", d), s: tok(mix(hex, "#2f5a44", .5), "s", d) };
      for (const f of ["s", "n", "l"]) { s.path(t[f], c[f], { op: { s: .42, n: .3, l: .5 }[f] }); }
      return;
    }
    const tops = Array.from({ length: 9 }, (_, i) => ridge(q.x + q.w * (i + 1) / 10));
    if (Math.max(...tops) - Math.min(...tops) < 2.5 && q.h < 34) { grass({ ...q, k: "r", y: Math.min(...tops), h: q.b - Math.min(...tops) }, d); return; }
    // a wooded hill: rows of crowns from the ridge down. Its slope never ends in a wall at the edge of the drawing
    const ease = kind === "own";
    const edge = (x) => {
      if (!ease) { return 0; }
      const wide = Math.max(12, Math.min(46, (q.b - Math.min(...tops)) * .62));
      const k = Math.min(1, Math.min(q.x < 1 ? x - q.x : 99, q.r > art.w - 1 ? q.r - x : 99) / wide);
      return 1 - Math.sin(Math.max(0, k) * Math.PI / 2);
    };
    const r = kind === "own" ? 3.2 : 4;
    const rows = Math.max(1, Math.min(kind === "own" ? 11 : 4, Math.round(q.h / (r * (kind === "own" ? 1.55 : 2.1)))));
    const foot = Math.min(art.h + 1, q.b);
    if (!ease) { s.path(q.d, tok(hex, "s", d)); }
    const save = s.out.length;
    s.woods(q.x, q.r, (x) => { const y = ridge(x) + r * .35; return Math.min(foot - .5, y + (foot - y) * .94 * edge(x)); }, foot, hex, d, r, rows);
    // trees lower than the foot of a slope that ends in the air of the window are cut off by what stands before it
    if (s.out.length - save > 60) { throw new Error("a hill with too many rows"); }
  }

  if (kind === "mid" && !L.some((q) => q.is === "water")) { s.air(38, art.h, .4, 7); }

  /* ---- in order; neighbours of one kind go into one path ---- */
  for (let i = 0; i < L.length; i++) {
    const q = L[i];
    if (q.done || q.on) { continue; }
    if (q.is === "leaf") {
      const l = [q];
      while (L[i + 1]?.is === "leaf" && L[i + 1].name === q.name) { l.push(L[++i]); }
      // each tree a slightly different green
      const greens = q.name === "near" ? GREENS : [q.hex, mix(q.hex, "#7f9a3c", .22), mix(q.hex, "#2f6a4a", .2)];
      const sets = greens.map(() => []);
      l.forEach((p) => sets[Math.floor(seeded(seed + Math.round(p.cx / 9))() * greens.length)].push(p));
      sets.forEach((p, k) => p.length && s.crowns(p, greens[k], D(q)));
    } else if (q.is === "wall") { wall(q); }
    else { one(q); }
  }
  return s.svg();
}
/** streets further back, between the far layer and the middle one: a hazy row of flats and offices */
export const TOWN_Y = 67;
export function town(seed, d = 5) {
  const s = new Soft(716, 92, seed + "town", { wrap: false });
  s.air(34, 92, .34, 8);
  // low houses right along, so that nothing behind has to be drawn below 67 (TOWN_Y)
  s.path(R(0, 67, 716, 25), s.grad([[0, tok("c3c9c8", "n", d + 1)], [1, tok("b9b2a6", "l", d + 3)]], 67, 88));
  for (let x = 0; x < 714;) {
    const w = Math.min(s.rnd(7, 15), 716 - x);
    const h = s.pick([12, 15, 18, 21, 26, 11, 14]);
    const y = 76 - h;
    const hex = s.pick(WALLS);
    const side = w * .26;
    s.path(R(x, y, w, 92 - y), s.grad([[0, tok(hex, "l", d)], [1, tok(hex, "l", d + 3)]], 50, 88));
    const n = Math.max(2, Math.round((w - side) / 2.8));
    const c = (w - side) / n;
    s.path(Array.from({ length: n }, (_, i) => `M${nums(x + c * (i + .5), y + 1.8)}V88`).join(""), null, { stroke: tok("7f97a4", "w", d + 1), sw: c * .5, dash: "1.2 1.1", cap: "butt" });
    s.path(R(x + w - side, y, side, 92 - y), tok("1f2b4e", "n", d), { op: .24 });
    s.path(R(x, y - .3, w - side, .5), tok(mix(hex, "#ffffff", .3), "t", d));
    let l = "";
    for (let yy = y + 1.8; yy < 84; yy += 2.3) { for (let i = 0; i < n; i++) { if (s.R() < .2) { l += R(x + c * (i + .25), yy, c * .5, 1.2); } } }
    s.path(l, "{ffd48ae0}", { op: "{on}" });
    x += w + s.pick([0, 1, 2, 5]);
  }
  return s.svg();
}
/** what a flat layer covers from edge to edge: nothing behind it shows below that line */
export function covers(svg) {
  const all = read(svg).shapes.filter((q) => q.k === "r" && !q.sw && !q.lit);
  let low = 0;
  for (let x = .5; x < 716; x++) {
    const col = all.filter((q) => q.x <= x && q.r >= x);
    let y = 92;
    for (let more = true; more;) {
      const q = col.find((p) => p.b >= y - .6 && p.y < y);
      more = !!q;
      if (q) { y = q.y; }
    }
    low = Math.max(low, y);
  }
  return low;
}
