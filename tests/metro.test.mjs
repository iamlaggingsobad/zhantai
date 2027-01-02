/* The Taipei Metro data (src/metro.ts) and the line colours in css/base.css (metro theme phase 2). No browser: the
   built script is run on its own, so these checks are quick. */
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import vm from "node:vm";
import { ROOT, DIST } from "../scripts/build.mjs";

let M;
let css;
before(async () => {
  // metro.js builds Taipei's map from the traced layout, which loads before it
  const js = await readFile(join(DIST, "js", "metro-map.js"), "utf8") + "\n" + await readFile(join(DIST, "js", "metro.js"), "utf8");
  const ctx = {};
  vm.createContext(ctx);
  /* const at the top of a script is not a property of the context, so hand the tables out at the end */
  vm.runInContext(js + "\nthis.out = { METRO_LINES, METRO_STATIONS, METRO_ROUTES, METRO_BOOKS, FREE_LINES, ALL_LINES, METRO_NETS, METRO_XFER, TW_TRACE };", ctx);
  /* plain data from this realm, so deepEqual compares values and not where the arrays were made */
  M = JSON.parse(JSON.stringify(ctx.out));
  css = await readFile(join(ROOT, "css", "base.css"), "utf8");
});

/* the lesson count of each ACICC book, from the lesson tags in decks/ACICC_BookN.apkg */
const LESSONS = [15, 15, 12, 12, 10, 10];
const isBend = (p) => Array.isArray(p);

test("the six lines are the books in order, each with its Chinese and English name and Hanzi", () => {
  assert.deepEqual(M.METRO_LINES.map(l => l.code), ["R", "G", "BL", "O", "Y", "BR"]);
  assert.deepEqual(M.METRO_LINES.map(l => l.short).join(""), "紅綠藍橘黃棕");
  for (const l of M.METRO_LINES) {
    assert.match(l.zh, /線$/);
    assert.match(l.en, / Line$/);
  }
  assert.deepEqual(M.METRO_BOOKS.map(b => b.line), M.METRO_LINES.map(l => l.code));
});

test("every route runs through known stations, and every station on a line carries that line's code", () => {
  const seen = new Set();
  for (const l of M.METRO_LINES) {
    const paths = M.METRO_ROUTES[l.code];
    assert.ok(paths && paths.length, l.code + " has a route");
    for (const p of paths) {
      for (const pt of p) {
        if (isBend(pt)) {
          continue;
        }
        const s = M.METRO_STATIONS[pt];
        assert.ok(s, pt + " is a station");
        assert.ok(s.codes.some(c => c.replace(/\d.*$/, "") === l.code), pt + " has a " + l.code + " code");
        seen.add(pt);
      }
    }
  }
  assert.deepEqual([...seen].sort(), Object.keys(M.METRO_STATIONS).sort(), "no station is off every route");
  const codes = Object.values(M.METRO_STATIONS).flatMap(s => s.codes);
  assert.equal(new Set(codes).size, codes.length, "no code is used twice");
});

test("each book has one station per lesson, in line order, with a title for every lesson", () => {
  M.METRO_BOOKS.forEach((b, i) => {
    assert.equal(b.stations.length, LESSONS[i], "Book " + (i + 1) + " stations");
    assert.equal(b.titles.length, LESSONS[i], "Book " + (i + 1) + " titles");
    assert.ok(b.titles.every(t => /\p{Script=Han}/u.test(t)), "Book " + (i + 1) + " titles are Chinese");
    assert.equal(b.en.length, LESSONS[i], "Book " + (i + 1) + " has an English line for each lesson");
    assert.equal(new Set(b.stations).size, b.stations.length, "Book " + (i + 1) + " has no station twice");
    const main = M.METRO_ROUTES[b.line][0].filter(p => !isBend(p));
    const at = b.stations.map(s => main.indexOf(s));
    assert.ok(at.every(k => k >= 0), "Book " + (i + 1) + " stations are on its main line");
    const up = at.every((k, j) => j === 0 || k > at[j - 1]);
    const down = at.every((k, j) => j === 0 || k < at[j - 1]);
    assert.ok(up || down, "Book " + (i + 1) + " stations run in line order");
  });
});

/* the tokens of one colour block of base.css */
function block(start) {
  const from = css.indexOf(start);
  assert.ok(from >= 0, start);
  const body = css.slice(from, css.indexOf("}", from));
  return Object.fromEntries([...body.matchAll(/(--[\w-]+):([^;}]+)/g)].map(m => [m[1], m[2].trim().toLowerCase()]));
}

test("the line colours in base.css are the metro colours (the six and the free lines), light and dark, with a white or black outline", () => {
  const light = block(":root{--paper");
  const dark = block(':root[data-theme="dark"]{');
  const auto = block(':root:not([data-theme="light"]){');
  M.ALL_LINES.forEach((l, i) => {
    const n = "--l" + (i + 1);
    assert.equal(light[n], l.fill.toLowerCase(), n + " light");
    assert.equal(light[n + "-tx"], l.text.toLowerCase(), n + "-tx light");
    for (const d of [dark, auto]) {
      assert.equal(d[n], l.fillDark.toLowerCase(), n + " dark");
      assert.equal(d[n + "-tx"], l.textDark.toLowerCase(), n + "-tx dark");
    }
  });
  assert.equal(light["--outl"], "#fff");
  assert.equal(dark["--outl"], "#000");
  assert.equal(auto["--outl"], "#000");
});

/* WCAG contrast of two #rrggbb colours */
function lum(h) {
  const c = [1, 3, 5].map(k => parseInt(h.slice(k, k + 2), 16) / 255).map(v => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function contrast(a, b) {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => p - q);
  return (y + 0.05) / (x + 0.05);
}

test("each line's text colour reads on the paper and on cards, and text on each line colour reads too", () => {
  M.ALL_LINES.forEach(l => {
    for (const bg of ["#f6f4ee", "#ffffff"]) {
      assert.ok(contrast(l.text, bg) >= 4.5, l.code + " text on " + bg);
    }
    for (const bg of ["#131412", "#1d1f1b"]) {
      assert.ok(contrast(l.textDark, bg) >= 4.5, l.code + " dark text on " + bg);
    }
    assert.ok(contrast(l.fill, l.inkOn ? "#24231f" : "#ffffff") >= 4.5, l.code + " text on the fill");
    assert.ok(contrast(l.fillDark, "#131412") >= 4.5, l.code + " dark text on the fill");
  });
});

/* ---------- the free lines for other decks, and their city maps (phase 5) ---------- */
test("the free lines come in the order a new deck gets them, each with its own station list", () => {
  assert.deepEqual(M.FREE_LINES.map(l => l.code), ["A", "TG", "KR", "KO", "HSR"]);
  assert.deepEqual(M.FREE_LINES.map(l => l.short), ["機", "中", "高紅", "高橘", "高鐵"]);
  assert.deepEqual(M.FREE_LINES.map(l => l.city), ["airport", "taichung", "kaohsiung", "kaohsiung", "hsr"]);
  assert.deepEqual(M.FREE_LINES.map(l => l.st.length), [22, 18, 25, 14, 12]);
  assert.equal(M.ALL_LINES.length, 11);
  assert.deepEqual(M.ALL_LINES.slice(0, 6).map(l => l.code), M.METRO_LINES.map(l => l.code));
  for (const l of M.FREE_LINES) {
    const re = new RegExp(l.re);
    for (const [code, zh, en] of l.st) {
      assert.match(code, re, l.code + " " + code);
      assert.ok(/\p{Script=Han}/u.test(zh) && en, l.code + " " + code + " names");
    }
    assert.equal(new Set(l.st.map(x => x[0])).size, l.st.length, l.code + " has no code twice");
  }
  assert.deepEqual(M.FREE_LINES[4].st.map(x => x[0]).join(" "), "NAG TPE BAQ TAY HSC MIL TAC CHH YUL CHY TAN ZUY");
});

test("each city map draws every station of its lines once, in line order, at its own place", () => {
  M.FREE_LINES.forEach((l, i) => {
    const li = M.METRO_LINES.length + i;
    const net = M.METRO_NETS[l.city];
    assert.ok(net && net.lis.includes(li), l.code + " is on the " + l.city + " map");
    const path = net.routes[li][0].filter(p => typeof p === "string");
    assert.deepEqual(path.map(id => net.st[id].codes.find(c => new RegExp(l.re).test(c))), l.st.map(x => x[0]), l.code + " stations in line order");
  });
  for (const net of Object.values(M.METRO_NETS)) {
    if (net.id === "taipei") {
      continue;
    }
    const at = Object.values(net.st).map(s => s.x + "," + s.y);
    assert.equal(new Set(at).size, at.length, net.id + " has no two stations in one place");
    assert.ok(Object.values(net.st).every(s => Number.isFinite(s.x) && Number.isFinite(s.y)), net.id + " places");
  }
  /* Kaohsiung's two lines change at 美麗島 */
  const mid = Object.values(M.METRO_NETS.kaohsiung.st).filter(s => s.codes.length > 1);
  assert.deepEqual(mid.map(s => [s.zh, s.codes]), [["美麗島", ["R10", "O5"]]]);
});

test("every change mark names a station on its line, and every free line has a course on the island", () => {
  for (const k of Object.keys(M.METRO_XFER)) {
    const [code, st] = k.split(":");
    const l = M.FREE_LINES.find(x => x.code === code);
    assert.ok(l && l.st.some(x => x[0] === st), k);
  }
  M.FREE_LINES.forEach((l, i) => {
    const t = M.TW_TRACE[M.METRO_LINES.length + i];
    assert.ok(t && t.length >= 2, l.code + " course");
    assert.ok(t.every(([lon, lat]) => lon > 119.9 && lon < 122.1 && lat > 21.8 && lat < 25.4), l.code + " course is on Taiwan");
  });
});
