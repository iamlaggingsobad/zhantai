/* The train window's art for the app: train/v-<view>.json (32 shared views) and train/s-<station>.json (119 stations),
   made from the drawings in plan/design/train-window/art (private; format: ART.md there). Run it after the art changes:
     node scripts/train-art.mjs
     node scripts/train-art.mjs <folder>    writes there instead, to look first
   Nothing unchecked is shown (a status that doesn't start with "checked"): such a station gets its view and nothing of
   its own; a station whose view is unchecked gets the plain rooftops, which are no one place, also without its own part,
   as that was drawn for the other view (a boat needs its river). Colours become tokens src/train.ts fills in by the hour and weather: {far} a shared one, {0} the drawing's own
   day and night pair in pal, {on} how lit the lamps are. */
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "./build.mjs";

const ART = join(ROOT, "plan", "design", "train-window", "art");
const OUT = process.argv[2] || join(ROOT, "train");
const PLAIN = "rooftops";
const checked = (j) => /^checked\b/.test(j.status);
const json = (f) => JSON.parse(readFileSync(f, "utf8"));

/** a day colour by night: dark and bluish, about a third as bright (ART.md, Colours) */
const night = (hex) => "#" + [[1, 0x1a], [3, 0x20], [5, 0x40]].map(([i, k]) => Math.round(parseInt(hex.slice(i, i + 2), 16) * .25 + k * .75).toString(16).padStart(2, "0")).join("");

/** one svg with its colours as tokens. pairs: the colour lists it may name, the first that has the drawing's own day
    colour wins (a station's layer may use its view's c1 or its own). None has it: the list was corrected after the
    drawing, so the list wins; but a moving thing (a bus, a taxi) keeps its own colour, and a dark one made from it */
function svg(file, pairs, pal, moving = false) {
  return readFileSync(file, "utf8").trim()
    .replace(/class="lit"/g, 'opacity="{on}"')
    .replace(/var\(--([a-z]+)(\d?),\s*(#[0-9a-f]{6})\)/g, (_, name, n, hex) => {
      if (name === "lit") {
        return hex;
      }
      if (name !== "c") {
        return `{${name}}`;
      }
      const list = pairs.map((p) => p[name + n]).filter(Boolean);
      const pair = list.find((p) => p[0] === hex) || (moving ? [hex, night(hex)] : list[0]);
      if (!pair) {
        throw new Error(`${file}: no colour ${name + n}`);
      }
      let i = pal.findIndex((p) => p.join() === pair.join());
      if (i < 0) {
        i = pal.push(pair) - 1;
      }
      return `{${i}}`;
    });
}
const size = (s) => /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(s).slice(1).map(Number);

function pack(dir, j, colors) {
  const pal = [];
  const o = { pal };
  for (const l of ["far", "mid", "near"]) {
    if (existsSync(join(dir, l + ".svg"))) {
      o[l] = svg(join(dir, l + ".svg"), colors, pal);
    }
  }
  // its own things use its own colours first
  const own = [...colors].reverse();
  if (existsSync(join(dir, "own.svg"))) {
    const s = svg(join(dir, "own.svg"), own, pal);
    o.own = { svg: s, size: size(s), on: j.on || "mid", y: j.y || 0 };
  }
  o.moves = (j.moves || []).map(({ file, how, layer, at, sec, dx, dy, pivot, flip }) => {
    const s = svg(join(dir, file), own, pal, true);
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
  const j = json(join(d, "view.json"));
  views[v] = j;
  if (v === PLAIN || checked(j)) {
    writeFileSync(join(OUT, `v-${v}.json`), JSON.stringify(pack(d, j, [j.colors || {}])) + "\n");
  }
}
/* what drives, rides and flies past a station (its json's "life" names them), the same few drawings for all. A part that
   moves by itself is its own file: heron.wing.svg lies over heron.svg */
const things = { pal: [], things: {} };
for (const f of readdirSync(join(ART, "life")).sort((a, b) => a.length - b.length)) {
  const s = svg(join(ART, "life", f), [{}], things.pal, true);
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
    writeFileSync(join(OUT, `s-${s}.json`), JSON.stringify({ view: PLAIN, life: ["street"] }) + "\n");
    continue;
  }
  const o = ok ? { view: j.view, keep: j.keepMoves !== false, life: j.life, ...pack(d, j, [views[j.view].colors || {}, j.colors || {}]) } : { view: j.view, life: ["street"] };
  writeFileSync(join(OUT, `s-${s}.json`), JSON.stringify(o) + "\n");
}
const hidden = Object.keys(views).filter((v) => v !== PLAIN && !checked(views[v]));
console.log(`${Object.keys(views).length} views, ${hidden.length} unchecked and left out: ${hidden.join(" ")}
${readdirSync(join(ART, "stations")).length} stations, ${draft.length} unchecked, so nothing of their own: ${draft.join(" ")}
${plain.length} stations with plain rooftops, as their view is unchecked: ${plain.join(" ")}`);
