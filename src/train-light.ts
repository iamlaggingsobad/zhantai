/* ---------- The train window's light: the sky, the weather, the colours of every drawing and the platform ----------
   "Soft air" (filbert's pick, 2027-01-02): one sun lights everything. A drawing (scripts/train-soft.mjs) says what each
   shape is made of, which way it faces and how far away it is: {c9ad8bl2} is warm plaster in the sun, two steps away.
   From that and the hour come its colours: warm in the light, cool in the shade, paler with the air in between. So
   sunset, night, rain and mist need no drawings of their own. Each layer is painted once, then it only slides. */

type Rgb = [number, number, number];
/** the sky from top to bottom; the air's colour; what the light does to a face in the sun (l), plain (n), in the shade (s)
    and on top (t); water and glass: the sky in them, and how much of it */
interface CarLight { sky: [string, string, string]; haze: string; l: Rgb; n: Rgb; s: Rgb; t: Rgb; w: string; k: number }
const CAR_LIGHT: Record<string, CarLight> = {
  night: { sky: ["#070d2a", "#1a2a61", "#4d5c98"], haze: "#3b4a86", l: [.34, .41, .66], n: [.24, .29, .5], s: [.12, .15, .34], t: [.42, .48, .7], w: "#2c3c78", k: .55 },
  rise: { sky: ["#7c97cb", "#f0c1b6", "#ffe8cc"], haze: "#f3d8ce", l: [1.1, .95, .84], n: [.85, .79, .81], s: [.47, .48, .67], t: [1.19, 1.05, .93], w: "#dac5d1", k: .5 },
  day: { sky: ["#3f97d8", "#a4d4ee", "#fbf3dc"], haze: "#e6e8dc", l: [1.1, 1.05, .95], n: [.9, .92, .95], s: [.5, .6, .79], t: [1.17, 1.13, 1.03], w: "#9ccbe0", k: .38 },
  set: { sky: ["#46609f", "#ef9277", "#ffdf9d"], haze: "#fbbf8c", l: [1.22, .87, .62], n: [.8, .62, .62], s: [.44, .39, .57], t: [1.42, 1.05, .72], w: "#f6a884", k: .66 },
};
const CAR_DAY: [number, string][] = [[0, "night"], [5.5, "night"], [6.7, "rise"], [8, "day"], [16, "day"], [17.2, "set"], [18.3, "night"], [24, "night"]];
/** how much air lies between you and something 0 to 9 steps away */
const CAR_AIR = [0, .07, .15, .24, .34, .45, .56, .67, .78, .88];
/** how grey the sky gets, and how far you see */
const CAR_GREY: Record<string, [number, number]> = { clear: [0, 1], cloudy: [.4, 1.1], rain: [.72, 1.35], storm: [.88, 1.5], fog: [.6, 1.9] };
const CAR_WX: Record<string, [string, string]> = { clear: ["晴", "clear"], cloudy: ["多雲", "cloudy"], rain: ["下雨", "rain"], storm: ["雷雨", "thunderstorm"], fog: ["有霧", "fog"] };
/** the scene picked in Settings › Train window, kept on this device: an hour or a weather, else Taipei's own */
const CAR_TIME: Record<string, [number, string, string]> = { day: [12, "白天", "day"], set: [17.2, "傍晚", "sunset"], night: [21, "夜晚", "night"] };
const CAR_PICKW: Record<string, [string, string, string]> = { clear: ["clear", "晴", "clear"], rain: ["rain", "下雨", "rain"], mist: ["fog", "薄霧", "mist"] };

const carRgb = (c: string) => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const carHex = (a: number[]) => "#" + a.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
function carMix(a: string, b: string, k: number) {
  const y = carRgb(b);
  return carHex(carRgb(a).map((v, i) => v + (y[i] - v) * k));
}
const carDark = (h: number) => h < 6 || h >= 17.75;
/** 0 by day, 1 at night, in between at dawn and dusk */
const carNight = (h: number) => h < 5.5 || h >= 18.3 ? 1 : h < 8 ? (8 - h) / 2.5 : h > 16 ? (h - 16) / 2.3 : 0;

/** Taipei's hour, to the quarter, and its weather, or the ones picked in Settings; the testing panel can set both */
function carNow(): { h: number; w: string } {
  const [sh, sw] = sbxOn() ? (sbxLs("sbxWin") || "|").split("|") : ["", ""];
  const d = new Date(Date.now() + 8 * 36e5);
  const [t, x] = [LS.get("winT", ""), LS.get("winW", "")];
  return {
    h: sh ? +sh : Object.hasOwn(CAR_TIME, t) ? CAR_TIME[t][0] : d.getUTCHours() + Math.floor(d.getUTCMinutes() / 15) / 4,
    w: sw || (Object.hasOwn(CAR_PICKW, x) ? CAR_PICKW[x][0] : Date.now() - car.wxAt < 3 * 36e5 ? car.wx : "clear"),
  };
}
/** the picked scene in words; none picked: null */
function carPicked(): { zh: string; en: string } | null {
  const t = CAR_TIME[LS.get("winT", "")];
  const w = CAR_PICKW[LS.get("winW", "")];
  return t || w ? { zh: [t?.[1], w?.[1]].filter(Boolean).join(" · "), en: [t?.[2], w?.[2]].filter(Boolean).join(", ") } : null;
}

/** the light of an hour in some weather. on: how lit the lamps are */
function carLight(h: number, w: string): CarLight & { on: number; far: number } {
  const i = CAR_DAY.findLastIndex(([t]) => t <= h);
  const [[t0, x], [t1, y]] = [CAR_DAY[i], CAR_DAY[i + 1]];
  const k = (h - t0) / (t1 - t0);
  const [a, b] = [CAR_LIGHT[x], CAR_LIGHT[y]];
  const mid = (p: Rgb, q: Rgb) => p.map((v, j) => v + (q[j] - v) * k) as Rgb;
  const L = { sky: a.sky.map((c, j) => carMix(c, b.sky[j], k)) as CarLight["sky"], haze: carMix(a.haze, b.haze, k), l: mid(a.l, b.l), n: mid(a.n, b.n), s: mid(a.s, b.s), t: mid(a.t, b.t), w: carMix(a.w, b.w, k), k: a.k + (b.k - a.k) * k };
  const dark = carDark(h);
  const [wet, far] = CAR_GREY[w];
  const rain = w === "rain" || w === "storm";
  if (wet) {
    const low = carNight(h);
    const g = carMix(w === "storm" ? "#84949c" : "#aebcc2", "#1b2340", low);
    L.sky = L.sky.map((c, j) => carMix(c, carMix(g, carMix("#dfe6e6", "#39456e", low), j * .35), wet)) as CarLight["sky"];
    L.haze = carMix(L.haze, carMix("#cfd9db", "#2c3862", low), wet);
    // no sun: the light side loses its colour, the shade isn't as deep
    const grey = (c: Rgb, m: number) => { const avg = (c[0] + c[1] + c[2]) / 3; return c.map(v => (v + (avg - v) * wet * .8) * (1 + (m - 1) * wet / .72)) as Rgb; };
    L.l = grey(L.l, rain ? .82 : .95);
    L.t = grey(L.t, .85);
    L.n = grey(L.n, .95);
    L.s = grey(L.s, 1.12);
    L.w = carMix(L.w, L.haze, .6);
  }
  return { ...L, on: dark ? 1 : rain ? .45 : carNight(h) * .6, far };
}
/** the platform has its own lamps after dark */
function carIndoor(h: number, w: string) {
  const L = carLight(h, w);
  const k = Math.max(carNight(h), (CAR_GREY[w][0]) * .3);
  const m = (a: Rgb, b: Rgb) => a.map((v, i) => v + (b[i] - v) * k) as Rgb;
  return { ...L, l: m(L.l, [.86, .81, .76]), n: m(L.n, [.68, .66, .68]), s: m(L.s, [.44, .45, .55]), t: m(L.t, [1.02, .98, .9]) };
}

/* ---------- pictures ---------- */
/** the pictures made for a scene, the sky, the platform or another train: freed when new ones have taken their place */
const carPics: Record<string, string[]> = {};
function carNewPics(bag: string) {
  const old = carPics[bag] || [];
  carPics[bag] = [];
  setTimeout(() => old.forEach(u => URL.revokeObjectURL(u)), 4e3);
}
function carUrl(bag: string, svg: string) {
  const u = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  (carPics[bag] ||= []).push(u);
  return `url("${u}")`;
}
/** a drawing in the colours of now, as a picture for CSS. The same drawing is made once */
function carInk(bag: string, L = carLight(carNow().h, carNow().w)) {
  const c = new Map<string, string>();
  const done = new Map<string, string>();
  const paint = (x: string) => {
    if (x === "on" || x === "on3") {
      return (x === "on" ? L.on : L.on * .3).toFixed(2);
    }
    const [hex, f, d] = ["#" + x.slice(0, 6), x[6], +x[7]];
    if (f === "e") {
      return hex;
    }
    const m = f === "w" ? L.n : L[f as "l" | "n" | "s" | "t"];
    const lit = carHex(carRgb(hex).map((v, i) => v * m[i]));
    return carMix(f === "w" ? carMix(lit, L.w, L.k) : lit, L.haze, Math.min(.94, CAR_AIR[d] * L.far));
  };
  return (svg: string) => {
    let u = done.get(svg);
    if (!u) {
      u = carUrl(bag, svg.replace(/\{(\w+)\}/g, (_, x: string) => {
        let v = c.get(x);
        if (!v) {
          c.set(x, v = paint(x));
        }
        return v;
      }));
      done.set(svg, u);
    }
    return u;
  };
}

/* ---------- the sky behind and the weather in front ---------- */
/** seven soft clouds over 716 px: bright on top, they run out below */
function carClouds(ink: (svg: string) => string) {
  const puffs = [[-15, -1, 4.5], [-8, -4.5, 6.5], [1, -7.5, 8.5], [10, -4, 6.2], [17, -1, 4]];
  const n = (v: number) => v.toFixed(1);
  let defs = "";
  const all = [[40, 20, 1], [150, 11, .6], [262, 25, .8], [365, 13, 1.1], [470, 24, .7], [590, 15, 1.2], [672, 28, .5]].map(([x, y, k], i) => {
    let d = `M${n(x - 19.5 * k)} ${y}`;
    puffs.forEach(([cx, , r], j) => {
      const q = puffs[j + 1];
      d += `A${n(r * k)} ${n(r * k)} 0 0 1 ${n(x + (q ? q[0] - q[2] * .55 : cx + r) * k)} ${n(y + (q ? q[1] - .5 : 0) * k)}`;
    });
    defs += `<linearGradient id="c${i}" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="${n(y - 15 * k)}" y2="${n(y + .5)}"><stop stop-color="{fffffft1}" stop-opacity=".95"/><stop offset=".55" stop-color="{f3f6f8l3}" stop-opacity=".8"/><stop offset="1" stop-color="{dfe9een6}" stop-opacity="0"/></linearGradient>`;
    return `<path fill="url(#c${i})" d="${d}z"/><path fill="{a9c3d6n4}" opacity=".3" d="M${n(x - 12 * k)} ${n(y - k)}q${n(6 * k)} ${n(-5 * k)} ${n(14 * k)} ${n(-3.4 * k)}q${n(8 * k)} ${n(-2 * k)} ${n(13 * k)} ${n(3.6 * k)}z"/>`;
  });
  return ink(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 716 92"><defs>${defs}</defs>${all.join("")}</svg>`);
}
function carSky() {
  const { h, w } = carNow();
  const L = carLight(h, w);
  const dark = carDark(h);
  const sky = $("carsky");
  carNewPics("sky");
  const ink = carInk("sky", L);
  const svg = (vb: string, body: string, more = "") => carUrl("sky", `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${vb}" ${more}>${body}</svg>`);
  sky.style.background = `linear-gradient(${L.sky[0]},${L.sky[1]} 50%,${L.sky[2]} 88%)`;
  sky.replaceChildren();
  if (dark && w === "clear") {
    // every third star twinkles
    const stars = Array.from({ length: 44 }, (_, i) => `<circle cx="${(i * 137.5 + 9) % 358}" cy="${(i * 17.3 + 3) % 40}" r="${(.35 + i % 3 * .18).toFixed(2)}" opacity="${.3 + i % 4 * .2}"/>`);
    sky.append(carBox("car-t", { backgroundImage: svg("358 92", stars.filter((_, i) => i % 3).join(""), 'fill="#fff"') }), carBox("car-t twinkle", { backgroundImage: svg("358 92", stars.filter((_, i) => !(i % 3)).join(""), 'fill="#fff"') }));
  }
  if (w === "clear" || w === "cloudy") {
    // sun and moon cross the window from left to right, in a glow; low, the sun is big and golden
    const k = dark ? (h + 6.25) % 24 / 12.25 : (h - 6) / 11.75;
    const s = carBox("car-sun" + (dark ? " moon" : ""), { left: 4 + k * 86 + "%", top: (dark ? 34 : 42) - Math.sin(k * Math.PI) * (dark ? 24 : 32) + "px" });
    s.style.setProperty("--sun", dark ? "#f4efd9" : carMix("#fffbe6", "#ffe2a6", Math.min(1, carNight(h) * 2)));
    s.style.setProperty("--glow", String((dark ? .3 : .95) * (w === "clear" ? 1 : .5)));
    sky.append(s);
  }
  if (w !== "fog" && !(dark && w === "clear")) {
    const c = carBox("car-t drift", { backgroundImage: carClouds(ink) });
    c.style.opacity = String(dark ? .4 : w === "clear" ? .95 : .75);
    sky.append(c);
  }
  if (w === "clear" || w === "cloudy") {
    // birds by day, a plane's light by night
    const f = carBox("car-fly");
    f.dataset.ev = "fly";
    f.dataset.s = "25";
    if (dark) {
      f.append(carBox("car-pl"));
    } else {
      const bird = svg("10 6", '<path d="M1 1.500q2.5-.5 4 2.500q1.5-3 4-2.5"/>', `fill="none" stroke="${carMix("#2b3038", L.haze, .35)}" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round"`);
      [[0, 14], [12, 20], [23, 12]].forEach(([x, y], i) => f.append(carBox("car-bd", { left: x + "px", top: y + "px", animationDelay: -i * .7 + "s", backgroundImage: bird })));
    }
    sky.append(f);
  }
  const wet = w === "rain" || w === "storm";
  if (w === "rain" && h > 7 && h < 17) {
    // now and then the sun finds a gap in the rain
    const bow = carBox("car-bow");
    bow.dataset.ev = "bow";
    bow.dataset.s = "12";
    sky.append(bow);
  }
  const wx = $("carwx");
  wx.className = "car-x " + w;
  const drops = (n: string, p: string, more: string) => svg(n, `<path d="${p}"/>`, `fill="none" stroke="#fff" stroke-linecap="round" ${more}`);
  wx.replaceChildren(...wet ? [
    // rain far and near, and drops on the glass
    carBox("car-rn far", { backgroundImage: drops("23 92", "M7 4l-2 7M18 20l-2 7M4 41l-2 7M14 58l-2 7M21 77l-2 7", 'stroke-opacity=".3" stroke-width=".5"') }),
    carBox("car-rn", { backgroundImage: drops("40 92", "M12 6l-4 13M31 27l-4 13M17 50l-4 13M36 70l-4 13", 'stroke-opacity=".4" stroke-width=".9"') }),
    carBox("car-dr", { backgroundImage: svg("358 92", Array.from({ length: 26 }, (_, i) => { const [x, y, r] = [(i * 83.7 + 11) % 352, (i * 31.3 + 5) % 86, .7 + i % 4 * .28]; return `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="${r.toFixed(1)}" ry="${(r * 1.25).toFixed(1)}" fill="#fff" fill-opacity=".16"/><path d="M${(x - r * .5).toFixed(1)} ${(y + r * .5).toFixed(1)}a${r.toFixed(1)} ${r.toFixed(1)} 0 0 0 ${r.toFixed(1)} .2" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width=".35"/>`; }).join("")) }),
  ] : w === "fog" ? [carBox("car-ms"), carBox("car-ms two")] : []);
  wx.style.setProperty("--fog", L.haze);
}

/* ---------- the platform ---------- */
/** the platform for a window this wide, in the light of the hour, after 圓山's: a ribbed roof on dark trusses, the beam with
    the name (train.css), round steel columns, pale tiles, a bench, people waiting, and the gates at its edge */
function carDock(w: number) {
  const { h, w: sky } = carNow();
  const box = $("carpd");
  const key = [w, h, sky].join();
  if (box.dataset.key === key) {
    return;
  }
  box.dataset.key = key;
  const n = carNight(h);
  $("carpf").style.setProperty("--dusk", (n * .3).toFixed(2));
  carNewPics("dock");
  const ink = carInk("dock", carIndoor(h, sky));
  const wide = w > 500;
  const all = w + 120;
  const X = (v: number) => v + 60;
  const end = X(w / 2);
  const fy = 76.5;
  const defs: string[] = [];
  const grad = (stops: [number, string, number?][], across = false) => {
    defs.push(`<linearGradient id="d${defs.length}"${across ? "" : ' x2="0" y2="1"'}>${stops.map(([o, c, a]) => `<stop offset="${o}" stop-color="{${c}}"${a === undefined ? "" : ` stop-opacity="${a}"`}/>`).join("")}</linearGradient>`);
    return `url(#d${defs.length - 1})`;
  };
  const c = (t: string) => t.startsWith("url") ? t : `{${t}}`;
  const rect = (x: number, y: number, a: number, b: number, fill: string, op?: number | string) => `<path fill="${c(fill)}"${op === undefined ? "" : ` opacity="${op}"`} d="M${+x.toFixed(1)} ${y}h${+a.toFixed(1)}v${b}h${+(-a).toFixed(1)}z"/>`;
  const path = (d: string, fill: string, op?: number) => `<path fill="${c(fill)}"${op === undefined ? "" : ` opacity="${op}"`} d="${d}"/>`;
  const line = (d: string, col: string, sw: number, op = 1) => `<path fill="none" stroke="{${col}}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" opacity="${op}" d="${d}"/>`;
  const every = (from: number, to: number, by: number, f: (x: number) => string) => Array.from({ length: Math.ceil((to - from) / by) }, (_, i) => f(from + i * by)).join("");
  const f1 = (v: number) => +v.toFixed(1);
  const out: string[] = [];
  // the roof: a ribbed sheet, dark trusses, lamps under it
  out.push(rect(0, 0, end + 8, 9, grad([[0, "5d6265s0"], [1, "a3a8a8n1"]])), path(every(0, end + 7, 3, x => `M${x} 0h.9v9h-.9z`), "5f6568s0", .55));
  out.push(path(every(14, end, 34, x => `M${x} 0h5l10 9.400h-5z`), "3c4144n0"), path(`M${f1(end + 2)} 0h12l-6 5.500l-6 3.500z`, "6d7376l0"), rect(0, 8.6, end + 2, 1.6, "3c4144s0"));
  const lamps = every(40, end, 68, x => `M${x} 32.200h12v.9h-12z`);
  out.push(path(lamps, "fff6dct0"), `<path fill="#fff6dc" opacity="{on}" d="${lamps}"/>`, rect(0, 33, end, 44, grad([[0, "ffe9b8e0", .15], [.55, "ffe9b8e0", .12], [1, "ffe9b8e0", 0]], true), "{on}"));
  // the floor, and everything that stands on it
  out.push(rect(0, fy, all, 15.5, grad([[0, "e2dfd6t0"], [1, "aeaaa0n0"]])), path([1.6, 3.4, 5.6].map(k => `M0 ${fy + k}h${all}v.25h-${all}z`).join(""), "8f8c84s0", .6), line(every(-14, all, 15, x => `M${x} ${fy}l-6 8`), "8f8c84s0", .25, .6), rect(0, 82.6, all, 1.5, "e8c04al0"));
  const steel = grad([[0, "a9adadn0"], [.28, "f6f7f5t0"], [.6, "c3c7c6n0"], [1, "83888bs0"]], true);
  const shade = (x: number, y: number, r: number, ry: number) => `<ellipse cx="${f1(x)}" cy="${y}" rx="${r}" ry="${ry}" fill="{6d6a64s0}" opacity=".35"/>`;
  (wide ? [-.1, .12, .33, .47] : [-.12, .24, .465]).forEach(k => {
    const x = X(k * w);
    out.push(shade(x + 3, 79.6, 8, 1), rect(x - 4.4, 30, 8.8, 48, steel), rect(x - 5.6, 30.5, 11.2, 3, "bfc4c3l0"), rect(x - 5.6, 32.8, 11.2, .7, "7d8385s0"), rect(x - 5, fy, 10, 2.4, "9a9e9en0"), rect(x - 5, fy + 1.8, 10, .6, "5f6466s0"));
  });
  const man = (x: number, shirt: string, leg: string, hair: string, { tall = 0, bag = false, sit = false } = {}) => {
    const y = sit ? 6.6 : -tall;
    const b = sit ? 73.4 : 69;
    const p = (a: number) => f1(x + a);
    const q = (a: number) => f1(a + y);
    out.push(shade(x + 1, 80.1, 4.4, .8));
    if (sit) {
      out.push(path(`M${p(-2)} 71h6.600v8.400h-1.800v-6l-4.8.2z`, leg + "n0"));
    } else {
      out.push(rect(x - 2.7, 67, 2.4, 12.5, leg + "l0"), rect(x + .3, 67, 2.4, 12.5, leg + "s0"), rect(x - 3.1, 78.9, 2.9, 1.1, "f0eee8l0"), rect(x + .1, 78.9, 2.9, 1.1, "f0eee8s0"));
    }
    out.push(path(`M${p(-3.4)} ${b}L${p(-3.9)} ${q(58.4)}Q${p(-3.6)} ${q(56.2)} ${p(-1.2)} ${q(56)}L${p(1.2)} ${q(56)}Q${p(3.6)} ${q(56.2)} ${p(3.9)} ${q(58.4)}L${p(3.4)} ${b}z`, shirt + "l0"), path(`M${p(.9)} ${b}V${q(56.1)}L${p(1.2)} ${q(56)}Q${p(3.6)} ${q(56.2)} ${p(3.9)} ${q(58.4)}L${p(3.4)} ${b}z`, shirt + "s0"));
    out.push(line(`M${p(-3.4)} ${q(58.6)}L${p(-4)} ${q(63)}L${p(-2.6)} ${q(66)}`, "e3b594l0", 1.2), line(`M${p(3.5)} ${q(58.6)}L${p(4)} ${q(63)}L${p(3)} ${q(66)}`, "e3b594s0", 1.2), rect(x - .8, q(54.6), 1.6, 2, "e3b594s0"), `<ellipse cx="${p(0)}" cy="${q(52.4)}" rx="2.7" ry="3" fill="{e3b594l0}"/>`);
    out.push(path(`M${p(-3)} ${q(53)}Q${p(-3.3)} ${q(48.8)} ${p(0)} ${q(48.7)}Q${p(3.3)} ${q(48.8)} ${p(3)} ${q(53)}Q${p(2)} ${q(50.9)} ${p(-.6)} ${q(51.2)}Q${p(-2.2)} ${q(51.4)} ${p(-3)} ${q(53)}z`, hair + "n0"));
    if (bag) {
      out.push(path(`M${p(2.6)} ${q(58)}h2.600q1 .2 1 1.400v6q0 1.2-1 1.200h-2.600z`, "37506en0"));
    }
  };
  const bench = X((wide ? .2 : .055) * w);
  out.push(path([-9, 12.8].map(k => `M${f1(bench + k)} 67h1v12.600h-1z`).join(""), "6d7376n0"), rect(bench - 11, 65.4, 27, 2.6, "e6dfc8l0"), rect(bench - 11, 72.6, 27, 1.7, "e6dfc8t0"), rect(bench - 11, 74, 27, .6, "a89f86s0"));
  man(bench - 3, "f1ede4", "44586e", "2d2524", { sit: true });
  man(bench + 7, "33353c", "2c3038", "231f20", { sit: true });
  man(X((wide ? .045 : .145) * w), "3f9a5c", "b39b73", "2a2322", { tall: 1.5 });
  man(X((wide ? .405 : .375) * w), "e9e4da", "3f5573", "5b3c2c", { bag: true });
  if (wide) {
    man(X(.43 * w), "b9574b", "3a3f48", "2a2322", { tall: 2 });
  }
  // the gates: glass panes between posts, open where the train's doors stop
  const doors = (wide ? [.28, .93] : [.37]).map(k => Math.round(k * w));
  const [glass, foot] = [grad([[0, "dff0f2w0", .5], [1, "bcd6dcw0", .2]]), grad([[0, "c3c8c8l0"], [1, "9aa0a1n0"]])];
  const post = (x: number) => rect(x - 1.3, 61.4, 2.6, 30.6, "b9bebel0") + rect(x + .4, 61.4, .9, 30.6, "8f9596s0") + rect(x - 1.8, 60, 3.6, 2, "c9353fl0");
  let from = -4;
  [...doors.map(X), all + 30].forEach(d => {
    const long = d - 23 - from;
    const k = Math.max(1, Math.round(long / 60));
    const a = long / k;
    for (let i = 0; i < k; i++) {
      const x = from + i * a;
      out.push(rect(x, 64, a, 20, glass), path(`M${f1(x + a * .2)} 64h${f1(a * .18)}l${f1(-a * .18)} 20h${f1(-a * .18)}z`, "fffffft0", .28), rect(x, 84, a, 8, foot), rect(x, 84, a, .6, "e6eaeat0"), rect(x, 62.4, a, 2, "c9cecet0"), rect(x, 63.9, a, .5, "7d8385s0"), post(x));
    }
    if (d < all) {
      out.push(post(d - 23));
    }
    from = d + 23;
  });
  box.style.backgroundImage = ink(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${all} 92"><defs>${defs.join("")}</defs>${out.join("")}</svg>`);
  const leaf = ink(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 23 32">${rect(0, 4, 23, 20, "dff0f2w0", .34)}${rect(0, 24, 23, 8, "b4b9b9l0")}${rect(0, 2.4, 23, 2, "d3d8d8t0")}${path("M0 2.400h.8v29h-.8zM22.2 2.400h.8v29h-.8z", "8f9596s0")}${rect(3, 7, 17, 4, "e8c04al0")}${rect(3, 10, 17, 1, "a8862cs0")}</svg>`);
  box.replaceChildren(...doors.flatMap(d => [["", d - 23], [" r", d]].map(([k, x]) => carBox("car-dl" + k, { left: +x + 60 + "px", backgroundImage: leaf }))));
}
