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
interface CarMove { svg: string; size: [number, number]; how: string; layer: string; at: [number, number][]; sec: number; dx?: number; dy?: number; pivot?: string }
interface CarArt { pal: [string, string][]; far?: string; mid?: string; near?: string; own?: { svg: string; size: [number, number]; on: string; y: number }; moves: CarMove[] }
type CarStation = Partial<CarArt> & { view: string; keep?: boolean };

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
  /** the ten seconds counted */
  beat: 0,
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
async function carArt(id: string): Promise<{ v: CarArt; s: CarStation }> {
  const s: CarStation = Object.hasOwn(METRO_STATIONS, id) ? await carGet<CarStation>("s-" + id) : { view: "rooftops" };
  return { v: await carGet<CarArt>("v-" + s.view), s };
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
/** a drawing in the colours of now, as a picture for CSS */
function carInk(pal: [string, string][] = []) {
  const { h, w } = carNow();
  const night = h < 5.5 || h >= 18.3 ? 1 : h < 8 ? (8 - h) / 2.5 : h > 16 ? (h - 16) / 2.3 : 0;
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
    const e = carBox("car-m " + m.how, { left: (m.how === "pass" ? 0 : x0 + x) + "px", top: y + "px", width: m.size[0] + "px", height: m.size[1] + "px", backgroundImage: ink(m.svg), animationDuration: m.sec + "s" });
    e.style.setProperty("--dx", (m.dx ?? 20) + "px");
    e.style.setProperty("--dy", (m.dy ?? 0) + "px");
    if (m.pivot) {
      e.style.transformOrigin = m.pivot;
    }
    p.append(e);
  });
}
async function carScene(id: string): Promise<CarScene> {
  const { v, s } = await carArt(id);
  const vi = carInk(v.pal);
  const si = carInk(s.pal);
  const moves = [...(s.keep === false ? [] : v.moves.map(m => ({ m, ink: vi }))), ...(s.moves || []).map(m => ({ m, ink: si }))];
  const el = carBox("car-s");
  const slides: CarScene["slides"] = [];
  (["far", "mid", "near"] as const).forEach(l => {
    const d = carBox("car-l", { backgroundImage: s[l] ? si(s[l]) : vi(v[l]!) });
    const on = moves.filter(x => x.m.layer === l);
    on.filter(x => x.m.how !== "pass").forEach(x => [0, CAR_W].forEach(x0 => carMove(x.m, x.ink, d, x0)));
    el.append(d);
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
    f.append(carBox(dark ? "car-pl" : "car-bd", dark ? {} : { backgroundImage: carUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 34 14" fill="none" stroke="${carMix(p.near, p.a, .3)}" stroke-width="1.2" stroke-linecap="round"><path d="M1 5q3-3 4 0q1-3 4 0M13 10q3-3 4 0q1-3 4 0M24 4q3-3 4 0q1-3 4 0"/></svg>`) }));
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
  const far = (all - car.at) * (w + 80);
  $("carpf").style.display = far > w ? "none" : "";
  $("carpf").style.transform = `translate3d(${far.toFixed(1)}px,0,0)`;
}

/** the train pulls away and brakes like a spring: a quick second answer just carries on */
function carTick(t: number) {
  const dt = Math.min(.033, (t - car.last) / 1000);
  car.last = t;
  const w = 6.5;
  car.vel += (w * w * (car.to - car.at) - 2 * w * car.vel) * dt;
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
/** the view's own movement, once; what still moves is left to finish. idle: nothing was answered, it is only the time */
function carPlay(idle = false) {
  document.querySelectorAll<HTMLElement>("#carout .car-m").forEach(e => {
    if (e.getAnimations().some(a => a.playState === "running")) {
      return;
    }
    // what drives or sails off does so half as often
    if (idle && car.beat % 2 && /\b(pass|glide)\b/.test(e.className)) {
      return;
    }
    // a bus that has driven off comes back unseen
    e.classList.toggle("again", e.classList.contains("go"));
    e.classList.remove("go");
    void e.offsetWidth;
    e.classList.add("go");
  });
  if (!idle) {
    carGo($("carwx"));
  }
}
/** an animation from its start */
function carGo(e: HTMLElement) {
  e.classList.remove("go");
  void e.offsetWidth;
  e.classList.add("go");
}
// while the window shows, its small things move now and then
setInterval(() => {
  if (car.ride && !document.hidden && !lessMotion() && carShown() && $("carwin").parentElement!.offsetHeight && !car.raf) {
    car.beat++;
    carPlay(true);
  }
}, 1e4);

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
function carIn(host: "qcar" | "lscar" | "tncar") {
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
    carPlay();
  }
  if (on >= 2) {
    // a part is finished: the light of a station passes over the glass
    carGo($("carlt"));
  }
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
