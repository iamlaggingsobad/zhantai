/* The train window's art for the app, made from the drawings in plan/design/train-window/art (private; format: ART.md
   there). Run it after the art changes:
     node scripts/train-art.mjs
     node scripts/train-art.mjs <folder>    writes there instead, to look first
   It writes one file for each station, train/s-<station>.json: its own layers, and its view's where it has none, so that a
   ride loads only the last station's scene and the next one's. s-rooftops.json is the plain town for a line without
   drawings, life.json what drives and flies past. train-soft.mjs paints each flat drawing in soft air.
   Nothing unchecked is shown (a status that doesn't start with "checked"): such a station gets its view and nothing of
   its own; a station whose view is unchecked gets the plain rooftops, also without its own part, as that was drawn for
   the other view (a boat needs its river). Colours are tokens that src/train-light.ts turns into the light of the hour
   and the weather. */
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "./build.mjs";
import { covers, read, soften, town, TOWN_Y } from "./train-soft.mjs";

const ART = join(ROOT, "plan", "design", "train-window", "art");
const OUT = process.argv[2] || join(ROOT, "train");
const PLAIN = "rooftops";
const checked = (j) => /^checked\b/.test(j.status);
const json = (f) => JSON.parse(readFileSync(f, "utf8"));

/** the shared colours by day (ART.md, Colours) */
const SHARED = { far: "#a9c6d3", mid: "#7fa8b5", near: "#4f8068", water: "#8fc3d6", shine: "#e6f3f6", brick: "#c57a5e", lit: "#ffd98a" };
/** a layer or a thing, painted in soft air (train-soft.mjs). <name>.soft.svg is drawn that way by hand and wins.
    lists: the colour lists it may name, the first that has the drawing's own day colour wins (a station's layer may use its
    view's c1 or its own). None has it: the list was corrected after the drawing, so the list wins; but a moving thing
    (a bus, a taxi) keeps its own colour */
function svg(file, kind, lists, more = {}) {
  const soft = file.replace(/\.svg$/, ".soft.svg");
  if (existsSync(soft)) {
    return readFileSync(soft, "utf8").trim();
  }
  return soften(readFileSync(file, "utf8").trim(), { kind, seed: file.slice(ART.length).replaceAll("\\", "/"), ...more, hexFor: (name, hex) => {
    if (SHARED[name]) {
      return name === "lit" ? hex : SHARED[name];
    }
    const list = lists.map((p) => p[name]).filter(Boolean);
    return (list.find((p) => p[0] === hex) || (kind === "thing" ? [hex] : list[0]))[0];
  } });
}
/** views in the middle of town: a hazy row of streets stands behind them */
const TOWN = "banqiao cks dadaocheng gongguan industrial jiannan longshan luzhou nangang rooftops shilin shipai songshan taipeibridge taipeimain tucheng ximen xingtian zhonghe zhongshan".split(" ");
const size = (s) => /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(s).slice(1).map(Number);

const LAYERS = ["far", "back", "mid", "near"];
const has = (dir, l) => existsSync(join(dir, l + ".svg")) || existsSync(join(dir, l + ".soft.svg"));
/** a river or a lake right across a layer */
const sea = (dir, l) => existsSync(join(dir, l + ".svg")) && read(readFileSync(join(dir, l + ".svg"), "utf8")).shapes.some((q) => q.w > 300 && (q.name === "water" || q.k === "r" && q.h > 6 && /^(5ea|5aa|8fc)/.test(q.hex)));
function pack(dir, j, colors, [hide, back], layers = LAYERS, water = false) {
  const o = {};
  for (const l of layers) {
    if (has(dir, l)) {
      o[l] = svg(join(dir, l + ".svg"), l, colors, l === "near" ? {} : { hide: l === "far" ? Math.min(hide, back) : hide });
    }
  }
  // its own things use its own colours first
  const own = [...colors].reverse();
  if (has(dir, "own")) {
    const s = svg(join(dir, "own.svg"), "own", own, { sea: water });
    o.own = { svg: s, size: size(s), on: j.on || "mid", y: j.y || 0 };
    // a viaduct that would end in the air at the edge of its drawing goes on to the edge of the window: one span, repeated
    if (j.track) {
      o.own.track = Object.fromEntries(Object.entries(j.track).map(([side, { deck, pier }]) => {
        const [, h] = o.own.size;
        const fill = (c) => `var(--${c},${SHARED[c] || own.map((p) => p[c]).filter(Boolean)[0][0]})`;
        const flat = [pier && `<path fill="${fill(pier[0])}" d="M${60 - pier[2] / 2} ${pier[1]}h${pier[2]}v${h - pier[1]}h${-pier[2]}z"/>`, ...deck.map(([c, y, t]) => `<path fill="${fill(c)}" d="M0 ${y}h120v${t}h-120z"/>`)].filter(Boolean);
        return [side, soften(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 ${h}">\n${flat.join("\n")}\n</svg>`, { kind: "track", seed: dir + side })];
      }));
    }
  }
  o.moves = (j.moves || []).map(({ file, how, layer, at, sec, dx, dy, pivot, flip }) => {
    const s = svg(join(dir, file), "thing", own);
    // a bird in the air flaps, a boat never lies quite still, a big wheel turns all day; flip: drawn facing the other way
    const live = flip ? "flip" : how === "rock" ? "bob" : how === "turn" ? "spin" : /^(bird|egret|heron|pigeons)\./.test(file) && /^(pass|glide)$/.test(how) ? "flap" : undefined;
    return { svg: s, size: size(s), how, live, layer, at, sec, dx, dy, pivot };
  });
  return o;
}

// only train/ itself is emptied, never a folder given by hand
if (!process.argv[2]) {
  rmSync(OUT, { recursive: true, force: true });
}
mkdirSync(OUT, { recursive: true });
const views = {};
for (const v of readdirSync(join(ART, "views"))) {
  const d = join(ART, "views", v);
  views[v] = { ...json(join(d, "view.json")), dir: d };
}
/** the top of the ground nearest to you: what lies lower is never seen on the layers behind it */
function ground(dir) {
  const f = join(dir, "near.svg");
  if (!existsSync(f) || existsSync(join(dir, "near.soft.svg"))) {
    return 999;
  }
  const full = read(readFileSync(f, "utf8")).shapes.filter((q) => q.k === "r" && q.w > 700 && q.b > 91);
  return Math.min(999, ...full.map((q) => q.y + 1));
}
/** everything the window shows at one station, in one file: its own layers, and its view's where it has none. So a ride
    loads two files, the last station's and the next one's (filbert, 2027-01-02) */
function scene(s, view, own) {
  const V = views[view];
  const near = own && existsSync(join(own.dir, "near.svg")) ? own.dir : V.dir;
  const back = TOWN.includes(view) && !has(V.dir, "back") && !(own && has(own.dir, "back"));
  const middle = [own?.dir, V.dir].find((d) => d && has(d, "mid"));
  // below which line the near ground hides everything, and the streets or the middle hide the far hills
  const hide = [ground(near), back ? TOWN_Y + 1 : middle && !existsSync(join(middle, "mid.soft.svg")) ? covers(readFileSync(join(middle, "mid.svg"), "utf8")) + 1 : 999];
  const v = pack(V.dir, V, [V.colors || {}], hide, own ? LAYERS.filter((l) => !has(own.dir, l)) : LAYERS);
  const o = own ? pack(own.dir, own.j, [V.colors || {}, own.j.colors || {}], hide, LAYERS, sea(own.dir, "mid") || sea(own.dir, "near") || !has(own.dir, "mid") && sea(V.dir, "mid")) : { moves: [] };
  if (back) {
    v.back = town(view);
  }
  const life = own ? own.j.life : ["street"];
  // the street has its own traffic
  const street = life?.some((l) => l === "street" || l === "bike");
  const moves = [...(own && own.j.keepMoves === false ? [] : v.moves), ...o.moves].filter((m) => !(m.how === "pass" && m.layer === "near" && street));
  // the layer the water is in, for the light on it
  const wet = life?.some((l) => l.startsWith("water")) ? { wet: [own?.dir, V.dir].some((d) => d && (near === d) && has(d, "near") && readFileSync(join(d, "near.svg"), "utf8").includes("--water")) ? "near" : "mid" } : {};
  writeFileSync(join(OUT, `s-${s}.json`), JSON.stringify({ ...wet, life, ...v, ...o, moves }) + "\n");
}
/* what drives, rides and flies past a station (its json's "life" names them), the same few drawings for all. A part that
   moves by itself is its own file: heron.wing.svg lies over heron.svg */
const things = { things: {} };
for (const f of [...new Set(readdirSync(join(ART, "life")).map((f) => f.replace(".soft.", ".")))].sort((a, b) => a.length - b.length)) {
  const s = svg(join(ART, "life", f), "thing", [{}]);
  const [name, part] = f.replace(".svg", "").split(".");
  if (part) {
    things.things[name].parts.push([part, s]);
  } else {
    things.things[name] = { svg: s, size: size(s), parts: [] };
  }
}
writeFileSync(join(OUT, "life.json"), JSON.stringify(things) + "\n");
const draft = [];
const plain = [];
for (const s of readdirSync(join(ART, "stations"))) {
  const d = join(ART, "stations", s);
  const j = json(join(d, "station.json"));
  const ok = checked(j);
  if (!ok) {
    draft.push(s);
  }
  if (j.view !== PLAIN && !checked(views[j.view])) {
    plain.push(s);
    scene(s, PLAIN);
  } else {
    scene(s, j.view, ok ? { dir: d, j } : undefined);
  }
}
// a station off the six lines: plain rooftops, which are no one place
scene("rooftops", PLAIN);
const hidden = Object.keys(views).filter((v) => v !== PLAIN && !checked(views[v]));
console.log(`${Object.keys(views).length} views, ${hidden.length} unchecked and left out: ${hidden.join(" ")}
${readdirSync(join(ART, "stations")).length} stations, ${draft.length} unchecked, so nothing of their own: ${draft.join(" ")}
${plain.length} stations with plain rooftops, as their view is unchecked: ${plain.join(" ")}`);
