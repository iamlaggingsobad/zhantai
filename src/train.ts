/* ---------- The train window: the header of word practice, lessons and tests, drawn as the inside of a metro car ----------
   An LED board (下一站 淡水 Tamsui) over a window with the real place outside, and a row of progress under it (the
   screen's own: #qsg, #lsn). One board and window (#car) for all three: carIn() puts it in the screen that shows.
   The train rides at every card, question or step of a lesson, about a second, and further when a part is finished. In
   between the place is quietly alive: clouds, stars and rain, birds or a plane now and then, and every ten seconds the
   view's own small movement. Folded, hidden or with less motion nothing of it runs. Half way the last station's view
   changes to the next one's, and at the end the platform slides in. The art is train/*.json (scripts/train-art.mjs):
   each layer is a still picture that slides. The sky follows Taipei's clock and weather. Window off (⋯): the board
   alone, with the progress in it. */

/** a drawing with colour tokens: {far} a shared colour, {0} pal's day and night pair, {on} how lit the lamps are */
interface CarMove { svg: string; size: [number, number]; how: string; layer: string; at: [number, number][]; sec: number; dx?: number; dy?: number; pivot?: string; live?: string }
interface CarArt { pal: [string, string][]; far?: string; mid?: string; near?: string; own?: { svg: string; size: [number, number]; on: string; y: number }; moves: CarMove[] }
/** life: what goes on there all the time: "street", "bike", "birds", "water:58:79" (from, to), "deck:44:brown" (a viaduct's
    top and what rides on it); y in px from the window's top */
type CarStation = Partial<CarArt> & { view: string; keep?: boolean; life?: string[] };
interface CarThings { pal: [string, string][]; things: Record<string, CarThing> }
/** parts: what moves by itself on it, over it: a wing, the legs on a bicycle */
interface CarThing { svg: string; size: [number, number]; parts: [string, string][] }

/** where the train is. key: another one starts afresh, without a ride; to, from: station ids; gone, left: stops behind
    and still ahead (0: at the platform); red, big, small: the board's words, until it has arrived; part: the lesson part
    they name, so another part's words slide in from its side (led.ts) */
interface CarRide { key: string; part?: number; to: string; from: string; gone: number; left: number; red: string; big: string; small: string; zh: string; en: string }
interface CarScene { el: HTMLElement; slides: { el: HTMLElement; sp: number; own: number }[] }

const CAR_SP: Record<string, number> = { far: 14, mid: 46, near: 130 };
/** a layer's width before it repeats */
const CAR_W = 716;
/** the longest ride in one go, in stops: a jump across a lesson starts nearer */
const CAR_FAR = 6;

const car = {
  ride: null as CarRide | null,
  /** where the train is, where it is going (in stops gone) and how fast */
  at: 0,
  to: 0,
  vel: 0,
  raf: 0,
  last: 0,
  /** what happens outside: the last event, how many since another train, the next one's timer, and its chance (carSeed
      makes it the same every time) */
  ev: "",
  noBy: 9,
  evt: 0,
  rnd: Math.random,
  a: null as CarScene | null,
  b: null as CarScene | null,
  /** what the scenes are painted for: the ride, the quarter hour, the weather */
  painted: "",
  kb: false,
  scrolled: false,
  wx: "clear",
  wxAt: 0,
};

const carOn = () => LS.get("window", "1") === "1";
const carHost = () => $("car").closest<HTMLElement>(".car-h");
const carShown = () => carOn() && !carHost()?.classList.contains("fold");

/* ---------- the art ---------- */
const carGot = new Map<string, Promise<unknown>>();
function carGet<T>(name: string): Promise<T> {
  let p = carGot.get(name);
  if (!p) {
    p = fetch("train/" + name + ".json").then(r => {
      if (!r.ok) {
        throw new Error("train art " + r.status);
      }
      return r.json();
    });
    // offline: asked again next time
    p.catch(() => carGot.delete(name));
    carGot.set(name, p);
  }
  return p as Promise<T>;
}
/** a station's art over its view's. Stations off the six lines have none: plain rooftops, which are no one place */
async function carArt(id: string): Promise<{ v: CarArt; s: CarStation; t: CarThings }> {
  const s: CarStation = Object.hasOwn(METRO_STATIONS, id) ? await carGet<CarStation>("s-" + id) : { view: "rooftops", life: ["street"] };
  const [v, t] = await Promise.all([carGet<CarArt>("v-" + s.view), carGet<CarThings>("life")]);
  return { v, s, t };
}
/** the art of the ride to come, so its window is there offline too */
function carAhead(s: MetroStop | null) {
  if (s && carOn()) {
    [s.id, carFrom(s)].filter(Boolean).forEach(id => void carArt(id).catch(() => undefined));
  }
}
/** the station before this one on its line; none at the first and on the free lines */
function carFrom(s: MetroStop): string {
  const all = METRO_BOOKS[s.li] ? lineStops(s.li) : [];
  return all[all.findIndex(x => x.code === s.code) - 1]?.st || "";
}

/* ---------- colours by the hour, greyed by the weather ---------- */
type CarPal = Record<string, string>;
const CAR_PAL: Record<string, CarPal> = {
  night: { a: "#0d1330", b: "#33406f", far: "#2b3560", mid: "#232c55", near: "#151c39", water: "#26325e", shine: "#8f86a0", brick: "#40365c" },
  day: { a: "#8cc6e6", b: "#eaf4f2", far: "#a9c6d3", mid: "#7fa8b5", near: "#4f8068", water: "#8fc3d6", shine: "#e6f3f6", brick: "#c57a5e" },
  set: { a: "#f08a5d", b: "#fbd9a5", far: "#c98a86", mid: "#97606f", near: "#4e4256", water: "#e8a27c", shine: "#ffe3a6", brick: "#a8574c" },
  rise: { a: "#8fa6cf", b: "#fbdccb", far: "#b3a9bd", mid: "#85869f", near: "#4a5c62", water: "#c9b9c6", shine: "#fff0dc", brick: "#a86a5e" },
  grey: { a: "#87949d", b: "#c6ced1", far: "#a3afb5", mid: "#7e8d94", near: "#566a69", water: "#98a7ad", shine: "#d5dde0", brick: "#94766d" },
};
const CAR_DAY: [number, string][] = [[0, "night"], [5.5, "night"], [6.7, "rise"], [8, "day"], [16, "day"], [17.2, "set"], [18.3, "night"], [24, "night"]];
const CAR_GREY: Record<string, [number, number]> = { clear: [0, 0], cloudy: [.45, .12], rain: [.8, .25], storm: [.95, .35], fog: [.85, .4] };
const CAR_WX: Record<string, [string, string]> = { clear: ["晴", "clear"], cloudy: ["多雲", "cloudy"], rain: ["下雨", "rain"], storm: ["雷雨", "thunderstorm"], fog: ["有霧", "fog"] };

function carMix(a: string, b: string, k: number) {
  const hex = (c: string) => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
  const y = hex(b);
  return "#" + hex(a).map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, "0")).join("");
}
const carDark = (h: number) => h < 6 || h >= 17.75;

/** Taipei's hour, to the quarter, and its weather; the testing panel can set both */
function carNow(): { h: number; w: string } {
  const [sh, sw] = sbxOn() ? (sbxLs("sbxWin") || "|").split("|") : ["", ""];
  const d = new Date(Date.now() + 8 * 36e5);
  return { h: sh ? +sh : d.getUTCHours() + Math.floor(d.getUTCMinutes() / 15) / 4, w: sw || (Date.now() - car.wxAt < 3 * 36e5 ? car.wx : "clear") };
}
function carPal(h: number, w: string): CarPal {
  const i = CAR_DAY.findLastIndex(([t]) => t <= h);
  const [t0, a] = CAR_DAY[i];
  const [t1, b] = CAR_DAY[i + 1];
  const grey = (c: string) => carDark(h) ? carMix(c, "#10152b", .72) : w === "storm" ? carMix(c, "#2c3540", .4) : c;
  return Object.fromEntries(Object.keys(CAR_PAL.day).map(k => [k, carMix(carMix(CAR_PAL[a][k], CAR_PAL[b][k], (h - t0) / (t1 - t0)), grey(CAR_PAL.grey[k]), CAR_GREY[w][0])]));
}
/** 0 by day, 1 at night, in between at dawn and dusk */
const carNight = (h: number) => h < 5.5 || h >= 18.3 ? 1 : h < 8 ? (8 - h) / 2.5 : h > 16 ? (h - 16) / 2.3 : 0;
/** a drawing in the colours of now, as a picture for CSS */
function carInk(pal: [string, string][] = []) {
  const { h, w } = carNow();
  const night = carNight(h);
  const c: Record<string, string | number> = { ...carPal(h, w), on: carDark(h) ? 1 : w === "rain" || w === "storm" ? .5 : 0 };
  pal.forEach(([day, dark], i) => {
    c[i] = carMix(carMix(day, dark, night), carDark(h) ? "#1a2038" : "#8d999f", CAR_GREY[w][1]);
  });
  return (svg: string) => carUrl(svg.replace(/\{(\w+)\}/g, (_, k: string) => String(c[k])));
}
const carUrl = (svg: string) => 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '")';

/* ---------- drawing ---------- */
function carBox(cls: string, css: Partial<CSSStyleDeclaration> = {}) {
  const e = document.createElement("div");
  e.className = cls;
  Object.assign(e.style, css);
  return e;
}
/** a small thing with its own movement, at its places in p; pass: it crosses the window */
function carMove(m: CarMove, ink: (svg: string) => string, p: HTMLElement, x0 = 0) {
  m.at.forEach(([x, y]) => {
    const e = carBox("car-m " + m.how, { left: (m.how === "pass" ? 0 : x0 + x) + "px", top: y + "px", width: m.size[0] + "px", height: m.size[1] + "px", animationDuration: m.sec + "s" });
    // inside it: the wings that beat, the boat that bobs, whether it is on its way or not
    e.append(carBox("car-i " + (m.live || ""), { backgroundImage: ink(m.svg), animationDelay: -(x % 7) / 2 + "s" }));
    e.style.setProperty("--dx", (m.dx ?? 20) + "px");
    e.style.setProperty("--dy", (m.dy ?? 0) + "px");
    if (m.pivot) {
      e.style.transformOrigin = m.pivot;
    }
    p.append(e);
  });
}
/** something that goes by at its own pace, once, when its turn comes (carEvent). ev: its name there; px: how fast on a
    phone; back: from right to left */
function carGoes(t: CarThing, ink: (svg: string) => string, foot: number, px: number, ev: string, back = false, flock = [[0, 0]]) {
  const w = $("carwin").clientWidth || 380;
  const e = carBox("car-go" + (back ? " back" : ""), { top: foot - t.size[1] + "px", height: t.size[1] + "px" });
  e.dataset.ev = ev;
  e.dataset.s = ((w + t.size[0]) / (px + w * px / 1600)).toFixed(1);
  e.style.setProperty("--w", t.size[0] + "px");
  flock.forEach(([x, y], i) => {
    const v = carBox("car-v", { left: x + "px", top: y + "px", width: t.size[0] + "px", height: t.size[1] + "px", backgroundImage: ink(t.svg) });
    t.parts.forEach(([k, svg]) => {
      const p = carBox("car-i " + k, { backgroundImage: ink(svg) });
      // no two birds beat together
      p.style.setProperty("--n", String(i));
      v.append(p);
    });
    e.append(v);
  });
  return e;
}
/** the station's own daily life. on: puts a thing right in front of a layer, water: the layer the water is in */
function carLife(id: string, life: string[], { pal, things }: CarThings, water: HTMLElement, on: (l: string, e: HTMLElement) => void) {
  const ink = carInk(pal);
  // which of them drive here: always the same at one station
  const n = [...id].reduce((a, c) => a + c.charCodeAt(0), 0);
  life.forEach(x => {
    const [k, a, b] = x.split(":");
    if (k === "street") {
      // traffic keeps right: the lane nearer to you goes to the right
      const [p, q] = [["taxi", "bus"], ["scooter", "car"], ["car", "scooter"], ["bus", "taxi"], ["scooter", "taxi"]][n % 5];
      on("near", carGoes(things[q], ink, 88, 38, q, true));
      on("near", carGoes(things[p], ink, 91, 46, p));
    } else if (k === "bike") {
      on("near", carGoes(things.bike, ink, 90, 24, "bike"));
    } else if (k === "deck") {
      on("mid", carGoes(things[b], ink, +a, b === "cars" ? 34 : 70, b === "cars" ? "cars" : "deck", n % 2 > 0));
      if (b === "cars") {
        on("mid", carGoes(things[b], ink, +a, 40, "cars2", n % 2 > 0));
      }
    } else if (k === "birds" || k === "water") {
      if (!carDark(carNow().h)) {
        on("mid", k === "birds" ? carGoes(things.pigeon, ink, 30, 30, "birds", n % 2 > 0, [[0, 2], [13, 9], [20, 0], [31, 7], [41, 1]]) : carGoes(things.heron, ink, +a - 3, 26, "heron", n % 2 > 0));
      }
      if (k === "water") {
        // light on the water, in two halves that take turns
        const h = +b - +a - 2;
        [0, 1].forEach(i => water.append(carBox("car-gl" + (i ? " two" : ""), { top: +a + 1 + "px", height: h + "px", backgroundImage: carUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 179 ${h}" fill="${carPal(carNow().h, carNow().w).shine}">${[0, 1, 2, 3].map(m => `<rect x="${(m * 47 + i * 24 + n) % 160}" y="${((m * 7 + i * 4) % h).toFixed(1)}" width="${9 + m * 3 % 8}" height="1.200" rx=".6"/>`).join("")}</svg>`) })));
      }
    }
  });
}
async function carScene(id: string): Promise<CarScene> {
  const { v, s, t } = await carArt(id);
  const vi = carInk(v.pal);
  const si = carInk(s.pal);
  const moves = [...(s.keep === false ? [] : v.moves.map(m => ({ m, ink: vi }))), ...(s.moves || []).map(m => ({ m, ink: si }))]
    // the street has its own traffic
    .filter(x => !(x.m.how === "pass" && x.m.layer === "near" && s.life?.some(l => l === "street" || l === "bike")));
  const el = carBox("car-s");
  const slides: CarScene["slides"] = [];
  const layers: Record<string, HTMLElement> = {};
  (["far", "mid", "near"] as const).forEach(l => {
    const d = carBox("car-l", { backgroundImage: s[l] ? si(s[l]) : vi(v[l]!) });
    const on = moves.filter(x => x.m.layer === l);
    on.filter(x => x.m.how !== "pass").forEach(x => [0, CAR_W, ...$("carwin").clientWidth > CAR_W ? [2 * CAR_W] : []].forEach(x0 => carMove(x.m, x.ink, d, x0)));
    el.append(layers[l] = d);
    slides.push({ el: d, sp: CAR_SP[l], own: 0 });
    on.filter(x => x.m.how === "pass").forEach(x => carMove(x.m, x.ink, el));
    if (s.own?.on === l) {
      const [w, h] = s.own.size;
      const o = carBox("car-o", { width: w + "px", height: h + "px", bottom: s.own.y + "px", backgroundImage: si(s.own.svg) });
      moves.filter(x => x.m.layer === "own").forEach(x => carMove(x.m, x.ink, o));
      el.append(o);
      slides.push({ el: o, sp: CAR_SP[l], own: w });
    }
  });
  const water = (s.near || v.near || "").includes("{water}") ? layers.near : layers.mid;
  carLife(id, s.life || [], t, water, (l, e) => layers[l].after(e));
  return { el, slides };
}
/** the sky behind and the weather in front */
function carSky() {
  const { h, w } = carNow();
  const p = carPal(h, w);
  const dark = carDark(h);
  const sky = $("carsky");
  sky.style.background = `linear-gradient(${p.a},${p.b} 75%)`;
  sky.replaceChildren();
  const pic = (svg: string) => carUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 358 92">${svg}</svg>`);
  if (dark && w === "clear") {
    // every third star twinkles
    const stars = Array.from({ length: 24 }, (_, i) => `<circle cx="${(i * 137.5 + 9) % 358}" cy="${(i * 17.3 + 4) % 32}" r=".8" fill="#fff" opacity="${.35 + i % 4 * .18}"/>`);
    sky.append(carBox("car-t", { backgroundImage: pic(stars.filter((_, i) => i % 3).join("")) }), carBox("car-t twinkle", { backgroundImage: pic(stars.filter((_, i) => !(i % 3)).join("")) }));
  }
  if (w === "clear" || w === "cloudy") {
    // sun and moon cross the window from left to right
    const k = dark ? (h + 6.25) % 24 / 12.25 : (h - 6) / 11.75;
    sky.append(carBox("car-sun" + (dark ? " moon" : ""), { left: 4 + k * 86 + "%", top: (dark ? 34 : 42) - Math.sin(k * Math.PI) * (dark ? 24 : 38) + "px" }));
  }
  if (w === "clear" && !dark) {
    sky.append(carBox("car-t drift", { backgroundImage: pic([[70, 15, 1], [235, 24, .7]].map(([x, y, s]) => `<g transform="translate(${x} ${y}) scale(${s})" fill="#fff" opacity=".6"><rect x="-16" y="-2" width="40" height="5" rx="2.500"/><rect x="-6" y="-6" width="22" height="6" rx="3"/></g>`).join("")) }));
  }
  if (w === "cloudy" || w === "rain" || w === "storm") {
    const c = carMix(p.b, dark ? "#5a648c" : "#ffffff", w === "cloudy" ? .55 : .15);
    sky.append(carBox("car-t drift", { backgroundImage: pic([[30, 18, 1.1], [120, 12, .9], [205, 22, 1.2], [300, 14, 1]].map(([x, y, s]) => `<g transform="translate(${x} ${y}) scale(${s})" fill="${c}" opacity=".9"><circle r="8"/><circle cx="12" cy="-5" r="11"/><circle cx="26" cy="-1" r="9"/><rect x="-8" y="-1" width="43" height="9" rx="4.500"/></g>`).join("")) }));
  }
  if (w === "clear" || w === "cloudy") {
    // birds by day, a plane's light by night
    const f = carBox("car-fly");
    f.dataset.ev = "fly";
    f.dataset.s = "25";
    const bird = (c: string) => carUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 6" fill="none" stroke="${c}" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 1.500q2.500-.5 4 2.500q1.500-3 4-2.500"/></svg>`);
    if (dark) {
      f.append(carBox("car-pl"));
    } else {
      [[0, 14], [12, 20], [23, 12]].forEach(([x, y], i) => f.append(carBox("car-bd", { left: x + "px", top: y + "px", animationDelay: -i * .7 + "s", backgroundImage: bird(carMix(p.near, p.a, .3)) })));
    }
    sky.append(f);
  }
  const wx = $("carwx");
  wx.className = "car-x " + w;
  const wet = w === "rain" || w === "storm";
  wx.replaceChildren(...wet ? [carBox("car-rn", { backgroundImage: carUrl('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 34 92" stroke="#fff" stroke-opacity=".32" stroke-linecap="round"><path d="M10 6l-4 11M27 24l-4 11M14 45l-4 11M31 66l-4 11"/></svg>') })] : []);
  wx.style.setProperty("--fog", p.b);
}

/** draws both stations and the sky, when the ride, the quarter hour or the weather is another one */
async function carPaint() {
  const r = car.ride;
  if (!r || !carOn()) {
    return;
  }
  const { h, w } = carNow();
  const key = [r.to, r.from, h, w].join();
  if (key === car.painted) {
    return;
  }
  car.painted = key;
  carSky();
  const box = $("carout");
  if (!r.to) {
    box.replaceChildren();
    car.a = car.b = null;
    return;
  }
  try {
    const [b, a] = await Promise.all([carScene(r.to), r.from && r.from !== r.to ? carScene(r.from) : null]);
    if (key !== car.painted) {
      return;
    }
    car.a = a;
    car.b = b;
    box.replaceChildren(...(a ? [a.el] : []), b.el);
    carPlace();
    carSoon(500);
  }
  catch (e) {
    // offline and never seen: the sky alone, and it is tried again at the next stop
    if (key === car.painted) {
      car.painted = "";
      box.replaceChildren();
      car.a = car.b = null;
    }
  }
}

/** puts everything where the train is now */
function carPlace() {
  const r = car.ride!;
  const w = $("carwin").clientWidth;
  $("carwin").style.setProperty("--cw", w + "px");
  const all = r.gone + r.left;
  const half = Math.floor(all / 2);
  const k = car.a ? Math.min(1, Math.max(0, car.at - half)) : 1;
  const put = (s: CarScene | null, x: number, show: number) => {
    if (!s) {
      return;
    }
    s.el.style.display = show ? "" : "none";
    s.el.style.opacity = String(show);
    s.slides.forEach(({ el, sp, own }) => {
      // own: the station's own thing, in the right half once you are there
      const at = own ? w * .75 - own / 2 - x * sp : -((x * sp % CAR_W + CAR_W) % CAR_W);
      el.style.transform = `translate3d(${at.toFixed(1)}px,0,0)`;
    });
  };
  put(car.a, car.at, k >= 1 ? 0 : 1);
  put(car.b, car.at - all, k * k * (3 - 2 * k));
  const far = (all - car.at) * (w + 140);
  const pf = $("carpf");
  pf.style.display = far > w + 60 ? "none" : "";
  pf.style.transform = `translate3d(${far.toFixed(1)}px,0,0)`;
  // the gates open once the train stands still
  pf.classList.toggle("in", car.at === all);
  if (far <= w + 60) {
    carDock(w);
  }
  carFeel();
}
/** the platform for a window this wide, in the light of the hour: columns, people, floor, and the gates at its edge */
function carDock(w: number) {
  const { h, w: sky } = carNow();
  const box = $("carpd");
  const key = [w, h, sky].join();
  if (box.dataset.key === key) {
    return;
  }
  box.dataset.key = key;
  const n = carNight(h);
  const c = (day: string, dark: string) => carMix(day, dark, n);
  const wide = w > 500;
  const at = (l: number[]) => l.map(k => Math.round(k * w));
  const rect = (x: number, y: number, a: number, b: number, fill: string, more = "") => `<rect x="${x}" y="${y}" width="${a}" height="${b}" fill="${fill}" ${more}/>`;
  const doors = at(wide ? [.22, .93] : [.37]);
  const roof = w / 2;
  const columns = [-40, ...at(wide ? [.13, .31, .47] : [.25, .47])].map(x => rect(x - 5, 30, 10, 48, c("#c9cbc9", "#8a8d99")) + rect(x - 5, 30, 3, 48, c("#e4e5e2", "#a9abb4")) + rect(x + 3, 30, 2, 48, c("#a5a8a7", "#666a79")) + rect(x - 6.5, 74, 13, 4, c("#8f9391", "#5a5e6c")));
  const shirts = [["#c5674f", "#8f4f4a"], ["#4f78a8", "#415f8c"], ["#e3b95c", "#a98a56"], ["#6b8f71", "#51705f"], ["#f0ede4", "#a9a8b0"], ["#8a6fa0", "#66567f"], ["#5a9aa0", "#46737f"]];
  const people = at(wide ? [.04, .075, .212, .235, .37, .4, .925] : [.05, .13, .36]).map((x, i) => {
    const [hair, skin, leg] = [c(i % 3 === 1 ? "#6a4a36" : "#2e2a2a", "#1f1d28"), c("#e8bd9a", "#b08d80"), c(i % 2 ? "#39424a" : "#5a6572", "#262c3a")];
    const y = i % 3 === 1 ? 3 : 0;
    return `<g transform="translate(${x} ${y})">${rect(-3.2, 65, 2.8, 14 - y, leg)}${rect(.4, 65, 2.8, 14 - y, leg)}${rect(-4.2, 54, 8.4, 13, c(shirts[i][0], shirts[i][1]), 'rx="2.5"')}<circle cy="49.5" r="3.5" fill="${skin}"/><path d="M-3.7 50a3.7 3.9 0 0 1 7.4 0l-1.2-1.4h-5z${i % 3 === 1 ? "M-3.7 49h1.6v5h-1.6zM2.1 49h1.6v5h-1.6z" : ""}" fill="${hair}"/>${i % 2 ? rect(-6, 57, 3, 7, c("#7a5a48", "#4f404a"), 'rx="1"') : ""}</g>`;
  });
  // one pane of a gate: rail, glass, foot
  const [rail, glass, foot] = [c("#d3d6d6", "#9297a5"), c("#dff0f2", "#8fa3c4"), c("#b4b9ba", "#747a8a")];
  const pane = (x: number, a: number) => rect(x, 63, a, 21, glass, 'fill-opacity=".22"') + rect(x, 61, a, 2.5, rail) + rect(x, 84, a, 6, foot) + rect(x, 61, 2, 29, rail) + rect(x + a - 2, 61, 2, 29, rail);
  let gates = "";
  let from = -60;
  [...doors, w + 83].forEach(d => {
    const long = d - 23 - from;
    const k = Math.max(1, Math.round(long / 62));
    for (let i = 0; i < k; i++) {
      gates += pane(from + i * long / k, long / k);
    }
    from = d + 23;
  });
  const lamp = `<linearGradient id="g" x2="0" y2="1"><stop stop-color="#ffe9b8" stop-opacity="${(.3 * n).toFixed(2)}"/><stop offset="1" stop-color="#ffe9b8" stop-opacity="${(.06 * n).toFixed(2)}"/></linearGradient>`;
  const floor = rect(-60, 76, w + 120, 16, c("#d8d3c7", "#8b8890")) + rect(-60, 76, w + 120, 1.5, c("#b5b0a4", "#6b6976")) + rect(-60, 82, w + 120, 2, c("#e8c65a", "#a8924f"));
  box.style.backgroundImage = carUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-60 0 ${w + 120} 92">${lamp}${rect(-60, 0, roof + 62, 5, c("#8b908f", "#3d4152"))}${rect(-60, 32, roof + 62, 46, "url(#g)")}${columns.join("")}${floor}${people.join("")}${rect(-60, 32, roof + 62, 2, c("#f4f3ec", "#fff3cf"))}${gates}</svg>`);
  const leaf = carUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 61 23 29">${pane(0, 23)}${rect(4, 66, 15, 3, c("#e8c65a", "#a8924f"))}</svg>`);
  box.replaceChildren(...doors.flatMap(d => [["", d - 23], [" r", d]].map(([k, x]) => carBox("car-dl" + k, { left: +x + 60 + "px", backgroundImage: leaf }))));
}

/** what makes it a ride (filbert, 2026-12-31): two small dips a stop, a car's two wheel sets over a rail joint */
function carFeel() {
  const v = Math.min(1, Math.abs(car.vel) / .8);
  const u = car.at - Math.floor(car.at);
  const dip = [.3, .48].reduce((y, a) => y + (u > a && u < a + .14 ? Math.sin((u - a) / .14 * Math.PI) : 0), 0);
  $("carout").style.transform = v && dip ? `translate3d(0,${(1.8 * dip * v).toFixed(2)}px,0)` : "";
}

/** the train pulls away and brakes like a spring: a quick second answer just carries on */
function carTick(t: number) {
  const dt = Math.min(.033, (t - car.last) / 1000);
  car.last = t;
  const w = 6.5;
  // a little softer than a dead stop: it settles
  car.vel += (w * w * (car.to - car.at) - 1.7 * w * car.vel) * dt;
  car.at += car.vel * dt;
  if (Math.abs(car.to - car.at) < .002 && Math.abs(car.vel) < .01) {
    carStop();
  } else {
    car.raf = requestAnimationFrame(carTick);
  }
  carPlace();
}
function carStop() {
  cancelAnimationFrame(car.raf);
  car.raf = 0;
  car.vel = 0;
  car.at = car.to;
}
/** some of the view's own movement, once; what still moves is left to finish. what: "still" for what moves in its place,
    "off" for what drives or sails off */
function carPlay(what: "still" | "off") {
  carNear()?.querySelectorAll<HTMLElement>(what === "off" ? CAR_OFF : `.car-m:not(${CAR_OFF})`).forEach(e => {
    if (e.getAnimations().some(a => a.playState === "running")) {
      return;
    }
    // a bus that has driven off comes back unseen
    e.classList.toggle("again", e.classList.contains("go"));
    e.classList.remove("go");
    void e.offsetWidth;
    e.classList.add("go");
  });
}
/** an animation from its start */
function carGo(e: HTMLElement) {
  e.classList.remove("go");
  void e.offsetWidth;
  e.classList.add("go");
}

/* ---------- what happens outside: by chance, as in a game (filbert, 2026-12-31) ---------- */
/** how often each comes, next to the others. Rare ones are 1; big ones never share the window */
const CAR_EV: Record<string, number> = { still: 4, off: 4, taxi: 4, bus: 3, car: 4, scooter: 4, bike: 4, cars: 4, cars2: 4, birds: 3, heron: 2, fly: 2, deck: 2, by: 1 };
const CAR_BIG = ["deck", "by"];
const CAR_OFF = ".car-m:is(.pass,.glide)";
/** the same chance again and again, for tests */
function carSeed(n: number) {
  car.rnd = () => {
    n = n + 0x6D2B79F5 | 0;
    let t = Math.imul(n ^ n >>> 15, 1 | n);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
/** one of the kinds by its weight, never the last one again */
function carPick(kinds: string[], last: string, more: Record<string, number> = {}) {
  const from = kinds.filter(k => k !== last);
  const w = (k: string) => more[k] ?? CAR_EV[k];
  let x = car.rnd() * from.reduce((a, k) => a + w(k), 0);
  return from.find(k => (x -= w(k)) < 0) || "";
}
/** the scene you see most of */
const carNear = () => [car.b, car.a].find(s => s && s.el.style.display !== "none" && +(s.el.style.opacity || 1) > .5)?.el;
const carAlive = () => !!car.ride && !document.hidden && !lessMotion() && carShown() && $("carwin").parentElement!.offsetHeight > 0;

/** what can happen here now: it is in the view, its hour and weather are right, and nothing big is in the way */
function carCan() {
  const el = carNear();
  const { w } = carNow();
  const wet = w === "rain" || w === "storm";
  const goers = [...el?.querySelectorAll<HTMLElement>(".car-go") || [], ...document.querySelectorAll<HTMLElement>("#carsky .car-fly")];
  const busy = (e: HTMLElement) => e.classList.contains("go");
  const big = busy($("carlt")) || goers.some(e => busy(e) && CAR_BIG.includes(e.dataset.ev!));
  const kinds = goers.filter(e => !busy(e)).map(e => e.dataset.ev!);
  if (el?.querySelector(`.car-m:not(${CAR_OFF})`)) {
    kinds.push("still");
  }
  if (el?.querySelector(CAR_OFF)) {
    kinds.push("off");
  }
  // no other train between you and the platform, nor one right after the other
  if (el && car.ride!.left && car.noBy > 6) {
    kinds.push("by");
  }
  return { goers, kinds: kinds.filter(k => !(big && CAR_BIG.includes(k)) && !(wet && /^(birds|heron|bike)$/.test(k))) };
}
/** something happens, or nothing does. more: other chances than usual */
function carEvent(more?: Record<string, number>) {
  if (!carAlive()) {
    return "";
  }
  const { goers, kinds } = carCan();
  const k = carPick(kinds, car.ev, more);
  car.ev = k;
  car.noBy = k === "by" ? 0 : car.noBy + 1;
  if (k === "by") {
    void carBy();
  } else if (k === "still" || k === "off") {
    carPlay(k);
  } else if (k) {
    const e = goers.find(x => x.dataset.ev === k)!;
    // never twice the same: a bit faster or slower, and birds higher or lower, this way or that
    e.style.animationDuration = (+e.dataset.s! * (.85 + car.rnd() * .4)).toFixed(1) + "s";
    if (k === "birds" || k === "heron" || k === "fly") {
      e.style.marginTop = Math.round(car.rnd() * 10 - 5) + "px";
      e.classList.toggle("back", car.rnd() < .5);
    }
    carGo(e);
  }
  return k;
}
/** the next one after an uneven while: mostly 2 to 8 s, now and then a quiet stretch */
function carSoon(ms = car.rnd() < .15 ? 1e4 + car.rnd() * 6e3 : 2e3 + car.rnd() * 6e3) {
  clearTimeout(car.evt);
  car.evt = window.setTimeout(() => {
    carEvent();
    carSoon();
  }, ms);
}
// what went by is gone until its turn comes again
$("carwin").addEventListener("animationend", e => {
  const t = e.target as HTMLElement;
  if (t.matches(".car-go,.car-fly,.car-lt")) {
    t.classList.remove("go");
  }
});

/* ---------- what the screens call ---------- */
/** switches the window on or off: the button in the header, and the switch under ⋯ */
function carWindow(on: boolean) {
  LS.set("window", on ? "1" : "0");
  car.painted = "";
  carHost()?.classList.toggle("nv", !on);
  carHwPaint();
  carPaint().then(() => car.ride && carPlace()).catch(() => undefined);
  void carWeather();
}
function carHwPaint() {
  const [zh, en] = carOn() ? ["收起車窗", "Hide window"] : ["打開車窗", "Show window"];
  document.querySelectorAll<HTMLElement>(".car-hw").forEach(b => {
    b.innerHTML = `<span lang="zh-TW">${zh}<small lang="en">${en}</small></span>`;
  });
}
document.querySelectorAll<HTMLElement>(".car-hw").forEach(b => {
  // the answer box keeps the focus, so the phone's keyboard stays
  b.onpointerdown = e => e.preventDefault();
  b.onclick = () => carWindow(!carOn());
});
/** the board and window go to this screen's header */
function carIn(host: "qcar" | "lscar" | "tncar" | "skcar") {
  if ($("car").parentElement !== $(host)) {
    $(host).append($("car"));
    car.scrolled = false;
  }
  carHost()!.classList.toggle("nv", !carOn());
  carHwPaint();
  carFold();
  void carWeather();
}

/** the ride as it stands now; right: something was just answered right, so the view's own movement plays */
function carSet(r: CarRide, right = false) {
  const was = car.ride;
  const fresh = was?.key !== r.key || Math.abs(was.gone + was.left - r.gone - r.left) > 1e-6;
  if (!fresh && r.gone < was.gone && was.gone - r.gone < 1) {
    // a missed question that comes back makes a part longer: the train waits, it never rolls back for that
    r = { ...r, gone: was.gone, left: was.left };
  }
  const on = fresh ? 0 : r.gone - was.gone;
  car.ride = r;
  car.to = r.gone;
  const here = !r.left;
  const [red, big, small] = here ? ["到了", r.zh || r.big, r.en || r.small] : [r.red, r.big, r.small];
  const words = [red, big, small].join("|");
  const led = $("carled");
  if (led.dataset.t !== words) {
    led.dataset.t = words;
    const dir = was?.key === r.key ? Math.sign((r.part ?? 0) - (was.part ?? 0)) : 0;
    // another part, or the news of arriving, is read from the start, not half way across
    const anew = !!dir || here;
    ledSlide($("carldw"), dir, () => {
      const [a, b, c] = led.children;
      a.textContent = red;
      b.textContent = big;
      c.textContent = small;
      if (anew) {
        led.classList.remove("led-run");
      }
    }, () => {
      if (anew) {
        void led.offsetWidth;
        led.classList.add("led-run");
      }
    });
  }
  if (was?.key !== r.key) {
    if (r.to && r.left) {
      rideSfx.depart();
    }
  } else if (here && was.left) {
    void carBell(r.key);
  }
  $("carpz").textContent = r.zh;
  $("carpe").textContent = r.en;
  void carPaint();
  carFold();
  if (fresh || lessMotion() || !carShown()) {
    carStop();
    carPlace();
    return;
  }
  if (Math.abs(car.to - car.at) > CAR_FAR) {
    car.at = car.to - Math.sign(car.to - car.at) * CAR_FAR;
  }
  if (car.at !== car.to && !car.raf) {
    car.last = performance.now();
    car.raf = requestAnimationFrame(carTick);
  }
  if (right || on > 0) {
    carPlay("still");
    carGo($("carwx"));
  }
  if (on >= 2 && !here) {
    // a part is finished: something happens at once, and it may well be another train
    carEvent({ by: 8 });
    carSoon();
  }
}

/** another train on the next track, in the light of the hour */
async function carBy() {
  const { pal, things } = await carGet<CarThings>("life");
  $("carlt").style.backgroundImage = carInk(pal)(things.metro.svg);
  // the same speed in every window: its own length and the window's
  $("carlt").style.animationDuration = (900 + $("carwin").clientWidth) / 600 + "s";
  carGo($("carlt"));
}

/** the train has arrived: its sound comes after the answer's and the word's audio, if you are still here then */
async function carBell(key: string) {
  const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
  await afterSfx();
  await wait(250);
  for (let i = 0; i < 20 && !aud.paused && !aud.ended; i++) {
    await wait(200);
  }
  if (car.ride?.key === key && !car.ride.left && $("car").offsetParent) {
    rideSfx.arrive();
  }
}

/** the row of progress under the window: k of n; a long ride is one bar */
function carSegs(e: HTMLElement, k: number, n: number) {
  if (n > 30) {
    const i = document.createElement("i");
    i.className = "one";
    i.style.setProperty("--k", 100 * k / n + "%");
    e.replaceChildren(i);
    return;
  }
  e.replaceChildren(...Array.from({ length: n }, (_, i) => Object.assign(document.createElement("i"), { className: i < k ? "on" : "" })));
}

/* ---------- folding: no window while the phone's keyboard is open or a lesson is scrolled down ---------- */
let carFoldT = 0;
function carFold() {
  clearTimeout(carFoldT);
  const h = carHost();
  if (!h) {
    return;
  }
  const here = !!car.ride && !car.ride.left;
  if (car.kb || (car.scrolled && !here)) {
    h.classList.add("fold");
  } else if (h.classList.contains("fold")) {
    /* between two words the keyboard may go and come straight back: the page must not jump for that, so the window
       waits for the platform, or for a card left without a keyboard */
    carFoldT = setTimeout(() => {
      if (h.id !== "qhd" || here || !checked) {
        h.classList.remove("fold");
        carPlace();
      }
    }, 350);
  }
}
/** the phone's keyboard opened or closed (answer-help.ts) */
function carKb(open: boolean) {
  if (car.kb !== open) {
    car.kb = open;
    carFold();
  }
}
$("lsm").addEventListener("scroll", () => {
  const m = $("lsm");
  // folding gives the page 118 px more room: a page that would then fit would jump back and forth
  const down = m.scrollTop > (car.scrolled ? 4 : 48) && m.scrollHeight - m.clientHeight > (car.scrolled ? 0 : 200);
  if (down !== car.scrolled) {
    car.scrolled = down;
    carFold();
  }
}, { passive: true });
new ResizeObserver(() => {
  if (car.ride) {
    carPlace();
  }
}).observe($("carwin"));

/* ---------- Taipei's weather, from the app's own server (server/src/weather.ts); none: a clear sky ---------- */
let carWxTry = 0;
async function carWeather() {
  if (!CLOUD.api || !carOn() || !navigator.onLine || Date.now() - carWxTry < 30 * 6e4) {
    return;
  }
  carWxTry = Date.now();
  try {
    const r = await fetch(CLOUD.api.replace(/\/$/, "") + "/weather", { credentials: "omit" });
    const { sky } = await r.json() as Partial<WeatherResult>;
    if (r.ok && sky && Object.hasOwn(CAR_WX, sky)) {
      car.wx = sky;
      car.wxAt = Date.now();
      void carPaint();
    }
  }
  catch (e) {
    // no answer: the sky goes by the clock alone
  }
}

/* ---------- ⋯: the window on or off, and what the screen adds ---------- */
function carMenuShut(): boolean {
  const m = document.getElementById("carmn");
  if (!m) {
    return false;
  }
  const b = m.parentElement!.querySelector<HTMLElement>(".car-mo");
  b?.setAttribute("aria-expanded", "false");
  if (m.contains(document.activeElement)) {
    b?.focus();
  }
  m.remove();
  return true;
}
function carMenu(b: HTMLElement, more: (Node | null)[]) {
  if (carMenuShut()) {
    return;
  }
  const m = carBox("dmenu car-mn");
  m.id = "carmn";
  const sw = document.createElement("label");
  sw.className = "sw";
  sw.innerHTML = '<span><span lang="zh-TW">車窗風景</span><small>Window view</small></span><input type="checkbox">';
  const inp = sw.querySelector("input")!;
  inp.checked = carOn();
  inp.onchange = () => carWindow(inp.checked);
  m.append(...more.filter(x => !!x), sw);
  if (carOn()) {
    const { h, w } = carNow();
    const p = document.createElement("p");
    p.className = "car-wn";
    const t = pad2(Math.floor(h)) + ":" + pad2(h % 1 * 60);
    p.innerHTML = '<span lang="zh-TW"></span><small></small>';
    p.firstElementChild!.textContent = "台北 " + t + " · " + CAR_WX[w][0];
    p.lastElementChild!.textContent = "Taipei now: " + CAR_WX[w][1];
    if (car.wxAt) {
      const a = document.createElement("a");
      a.href = "https://open-meteo.com/";
      a.target = "_blank";
      a.rel = "noopener";
      a.textContent = "Weather data by Open-Meteo.com";
      p.append(a);
    }
    m.append(p);
  }
  b.setAttribute("aria-expanded", "true");
  b.closest(".car-h")!.append(m);
  m.querySelector<HTMLElement>("button,input")!.focus({ preventScroll: true });
}
document.addEventListener("click", e => {
  const t = e.target as Element;
  if (!t.closest("#carmn,.car-mo")) {
    carMenuShut();
  }
}, true);
document.addEventListener("keydown", e => {
  if (e.key === "Escape" && carMenuShut()) {
    e.preventDefault();
    e.stopImmediatePropagation();
  }
}, true);
