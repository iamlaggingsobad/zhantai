/* The train window's art for the app: train/v-<view>.json (32 shared views) and train/s-<station>.json (119 stations),
   made from the drawings in plan/design/train-window/art (private; format: ART.md there). Run it after the art changes:
     node scripts/train-art.mjs
   A station not yet checked against photos (its status doesn't start with "checked") gets its view and nothing of its
   own. Colours become tokens src/train.ts fills in by the hour and weather: {far} a shared one, {0} the drawing's own
   day and night pair in pal, {on} how lit the lamps are. */
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "./build.mjs";

const ART = join(ROOT, "plan", "design", "train-window", "art");
const OUT = join(ROOT, "train");
const json = (f) => JSON.parse(readFileSync(f, "utf8"));

/** one svg with its colours as tokens. pairs: the colour lists it may name, the first that has the drawing's own day
    colour wins (a station's layer may use its view's c1 or its own) */
function svg(file, pairs, pal) {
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
      const pair = list.find((p) => p[0] === hex) || list[0];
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
  o.moves = (j.moves || []).map(({ file, how, layer, at, sec, dx, dy, pivot }) => {
    const s = svg(join(dir, file), own, pal);
    return { svg: s, size: size(s), how, layer, at, sec, dx, dy, pivot };
  });
  return o;
}

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT);
const views = {};
for (const v of readdirSync(join(ART, "views"))) {
  const d = join(ART, "views", v);
  const j = json(join(d, "view.json"));
  views[v] = j;
  writeFileSync(join(OUT, `v-${v}.json`), JSON.stringify(pack(d, j, [j.colors || {}])) + "\n");
}
const draft = [];
for (const s of readdirSync(join(ART, "stations"))) {
  const d = join(ART, "stations", s);
  const j = json(join(d, "station.json"));
  const ok = /^checked\b/.test(j.status);
  if (!ok) {
    draft.push(s);
  }
  const o = ok ? { view: j.view, keep: j.keepMoves !== false, ...pack(d, j, [views[j.view].colors || {}, j.colors || {}]) } : { view: j.view };
  writeFileSync(join(OUT, `s-${s}.json`), JSON.stringify(o) + "\n");
}
console.log(`train/: ${Object.keys(views).length} views, ${readdirSync(join(ART, "stations")).length} stations, ${draft.length} of them unchecked, so only their view: ${draft.join(" ")}`);
