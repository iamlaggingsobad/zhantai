/* ---------- The train window: the header of word practice, lessons and tests, drawn as the inside of a metro car ----------
   An LED board (下一站 淡水 Tamsui) over a window with the real place outside, and a row of progress under it (the
   screen's own: #qsg, #lsn). One board and window (#car) for all three: carIn() puts it in the screen that shows.
   The train rides at every card, question or step of a lesson, about a second, and further when a part is finished. In
   between the place is quietly alive: clouds, stars and rain, birds or a plane now and then, and every ten seconds the
   view's own small movement. Folded, hidden or with less motion nothing of it runs. Half way the last station's view
   changes to the next one's, and at the end the platform slides in. The art is train/*.json (scripts/train-art.mjs), one
   file a station: each layer is a still picture that slides. Its light and the sky are in train-light.ts: Taipei's clock
   and weather, or the ones picked in Settings. Window off (⋯): the board alone, with the progress in it. */

/** svg: a drawing with colour tokens, which carInk fills in (train-light.ts) */
interface CarMove { svg: string; size: [number, number]; how: string; layer: string; at: [number, number][]; sec: number; dx?: number; dy?: number; pivot?: string; live?: string }
/** own: the station's own thing; track: one span of its viaduct, repeated to the window's left and right edge */
interface CarOwn { svg: string; size: [number, number]; on: CarLayer; y: number; track?: { l?: string; r?: string } }
type CarLayer = "far" | "back" | "mid" | "near";
/** one station's window. life: what goes on there all the time: "street", "bike", "birds", "hills" (臺灣藍鵲 live there),
    "air" (under the planes landing at 松山), "water:58:79" (from, to), "deck:44:brown" (a viaduct's top and what rides on
    it); y in px from the window's top. wet: the layer the water is in */
type CarStation = Partial<Record<CarLayer, string>> & { own?: CarOwn; moves: CarMove[]; life?: string[]; wet?: CarLayer };
interface CarThings { things: Record<string, CarThing> }
/** parts: what moves by itself on it, over it: a wing, the legs on a bicycle */
interface CarThing { svg: string; size: [number, number]; parts: [string, string][] }

/** where the train is. key: another one starts afresh, without a ride; to, from: station ids; line: the one it rides (R, BR); gone, left: stops behind
    and still ahead (0: at the platform); red, big, small: the board's words, until it has arrived; part: the lesson part
    they name, so another part's words slide in from its side (led.ts) */
interface CarRide { key: string; part?: number; to: string; from: string; line?: string; gone: number; left: number; red: string; big: string; small: string; zh: string; en: string }
interface CarScene { el: HTMLElement; slides: { el: HTMLElement; sp: number; own: number }[] }

/** what is further away moves less */
const CAR_SP: Record<CarLayer, number> = { far: 8, back: 24, mid: 46, near: 130 };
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
    // the last station, this one and the next: the others are in the browser's own cache
    [...carGot.keys()].filter(k => k !== "life").slice(0, -3).forEach(k => carGot.delete(k));
  }
  return p as Promise<T>;
}
/** a station's window and what goes by. Stations off the six lines have none: plain rooftops, which are no one place */
async function carArt(id: string): Promise<{ s: CarStation; t: CarThings }> {
  const [s, t] = await Promise.all([carGet<CarStation>("s-" + (Object.hasOwn(METRO_STATIONS, id) ? id : "rooftops")), carGet<CarThings>("life")]);
  return { s, t };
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
function carLife(id: string, life: string[], { things }: CarThings, water: HTMLElement, on: (l: CarLayer, e: HTMLElement) => void) {
  const ink = carInk("scene");
  const { h, w } = carNow();
  // which of them drive here: always the same at one station
  const n = [...id].reduce((a, c) => a + c.charCodeAt(0), 0);
  if ((w === "rain" || w === "storm") && life.some(x => x === "street" || x === "bike")) {
    on("near", carGoes(things.umbrella, ink, 91, 13, "umbrella", n % 2 > 0));
  }
  life.forEach(x => {
    const [k, a, b] = x.split(":");
    if (k === "street") {
      // traffic keeps right: the lane nearer to you goes to the right
      const [p, q] = [["taxi", "bus"], ["scooter", "car"], ["car", "scooter"], ["bus", "taxi"], ["scooter", "taxi"]][n % 5];
      on("near", carGoes(things[q], ink, 88, 38, q, true));
      on("near", carGoes(things[p], ink, 91, 46, p));
      if (carBins(h)) {
        on("near", carGoes(things.truck, ink, 91, 26, "truck"));
      }
    } else if (k === "bike") {
      on("near", carGoes(things.bike, ink, 90, 24, "bike"));
    } else if (k === "deck") {
      on("mid", carGoes(things[b], ink, +a, b === "cars" ? 34 : 70, b === "cars" ? "cars" : "deck", n % 2 > 0));
      if (b === "cars") {
        on("mid", carGoes(things[b], ink, +a, 40, "cars2", n % 2 > 0));
      }
    } else if (k === "hills") {
      if (!carDark(h)) {
        // one after the other, as they do
        on("back", carGoes(things.magpie, ink, 34, 34, "magpie", n % 2 > 0, [[0, 0], [31, 5], [58, 1], [92, 7]]));
      }
    } else if (k === "air") {
      if (h >= 6 && h < 23) {
        on("far", carGoes(things.plane, ink, 24, 40, "plane", a === "left"));
      }
    } else if (k === "birds" || k === "water") {
      if (k === "water" && h >= 16.25 && h < 18.5) {
        on("far", carGoes(things.heron, ink, 30, 17, "home", n % 2 > 0, [[0, 9], [17, 4], [34, 0], [50, 5], [67, 11], [85, 16]]));
      }
      if (!carDark(h)) {
        on("mid", k === "birds" ? carGoes(things.pigeon, ink, 30, 30, "birds", n % 2 > 0, [[0, 2], [13, 9], [20, 0], [31, 7], [41, 1]]) : carGoes(things.heron, ink, +a - 3, 26, "heron", n % 2 > 0));
      }
      if (k === "water") {
        // light on the water, in two halves that take turns
        const deep = +b - +a - 2;
        [0, 1].forEach(i => water.append(carBox("car-gl" + (i ? " two" : ""), { top: +a + 1 + "px", height: deep + "px", backgroundImage: carUrl("scene", `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 179 ${deep}" fill="#fff" fill-opacity="${carDark(h) ? .3 : .8}">${[0, 1, 2, 3].map(m => `<rect x="${(m * 47 + i * 24 + n) % 160}" y="${((m * 7 + i * 4) % deep).toFixed(1)}" width="${9 + m * 3 % 8}" height="1.200" rx=".6"/>`).join("")}</svg>`) })));
      }
    }
  });
}
async function carScene(id: string): Promise<CarScene> {
  const { s, t } = await carArt(id);
  const ink = carInk("scene");
  const el = carBox("car-s");
  const slides: CarScene["slides"] = [];
  const layers: Partial<Record<CarLayer, HTMLElement>> = {};
  const wide = $("carwin").clientWidth;
  (Object.keys(CAR_SP) as CarLayer[]).forEach(l => {
    if (!s[l]) {
      return;
    }
    const d = carBox("car-l", { backgroundImage: ink(s[l]) });
    const on = s.moves.filter(m => m.layer === l);
    on.filter(m => m.how !== "pass").forEach(m => [0, CAR_W, ...wide > CAR_W ? [2 * CAR_W] : []].forEach(x0 => carMove(m, ink, d, x0)));
    el.append(layers[l] = d);
    slides.push({ el: d, sp: CAR_SP[l], own: 0 });
    on.filter(m => m.how === "pass").forEach(m => carMove(m, ink, el));
    if (s.own?.on === l) {
      const [w, h] = s.own.size;
      const o = carBox("car-o", { width: w + "px", height: h + "px", bottom: s.own.y + "px" });
      (["l", "r"] as const).forEach(k => {
        if (s.own!.track?.[k]) {
          o.append(carBox("car-tr " + k, { backgroundImage: ink(s.own!.track[k]), backgroundSize: "120px " + h + "px" }));
        }
      });
      o.append(carBox("car-i", { backgroundImage: ink(s.own.svg) }));
      s.moves.filter(m => m.layer === "own").forEach(m => carMove(m, ink, o));
      el.append(o);
      slides.push({ el: o, sp: CAR_SP[l], own: w });
    }
  });
  const at = (l: CarLayer) => (layers[l] || layers.mid || layers.far)!;
  carLife(id, s.life || [], t, at(s.wet || "mid"), (l, e) => at(l).after(e));
  return { el, slides };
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
  carNewPics("scene");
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
      el.style.transform = `translate3d(${at.toFixed(2)}px,0,0)`;
    });
  };
  put(car.a, car.at, k >= 1 ? 0 : 1);
  put(car.b, car.at - all, k * k * (3 - 2 * k));
  const far = (all - car.at) * (w + 140);
  const pf = $("carpf");
  pf.style.display = far > w + 60 ? "none" : "";
  pf.style.transform = `translate3d(${far.toFixed(2)}px,0,0)`;
  // the gates open once the train stands still
  pf.classList.toggle("in", car.at === all);
  if (far <= w + 60) {
    carDock(w);
  }
  carFeel();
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
  let dt = Math.min(.05, (t - car.last) / 1000);
  car.last = t;
  // it pulls away softly, rolls and brakes to a dead stop. In small steps: a slow phone's long frames ride the same way
  const w = 4.4;
  for (; dt > 0; dt -= .008) {
    const d = Math.min(dt, .008);
    car.vel += (w * w * (car.to - car.at) - 2 * w * car.vel) * d;
    car.at += car.vel * d;
  }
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
/** how often each comes, next to the others. Rare ones are 1 or less; big ones never share the window. New on 2027-01-02:
    臺灣藍鵲 by the hills, a garbage truck in the evening, a plane landing at 松山, egrets on their way home at sunset, a
    rainbow or people under umbrellas in the rain */
const CAR_EV: Record<string, number> = { still: 4, off: 4, taxi: 4, bus: 3, car: 4, scooter: 4, bike: 4, cars: 4, cars2: 4, birds: 3, heron: 2, fly: 2, deck: 2, by: 1, umbrella: 2, home: 1.5, truck: 1, magpie: 1, plane: 1, bow: .6 };
const CAR_BIG = ["deck", "by", "truck", "plane", "bow"];
/** no bird flies and nobody cycles in the rain */
const CAR_DRY = /^(birds|heron|bike|magpie|home)$/;
/** the garbage truck's hours. In Taipei it doesn't come on Wednesdays and Sundays */
function carBins(h: number) {
  return h >= 17 && h < 22.5 && ![0, 3].includes(new Date(Date.now() + 8 * 36e5).getUTCDay());
}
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
  const goers = [...el?.querySelectorAll<HTMLElement>(".car-go") || [], ...document.querySelectorAll<HTMLElement>("#carsky .car-fly, #carsky .car-bow")];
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
  return { goers, kinds: kinds.filter(k => !(big && CAR_BIG.includes(k)) && !(wet && CAR_DRY.test(k))) };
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
    if (k === "plane") {
      e.style.marginTop = Math.round(car.rnd() * 6 - 3) + "px";
    }
    // never twice the same: a bit faster or slower, and birds higher or lower, this way or that
    e.style.animationDuration = (+e.dataset.s! * (.85 + car.rnd() * .4)).toFixed(1) + "s";
    if (/^(birds|heron|fly|magpie|home)$/.test(k)) {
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
  if (t.matches(".car-go,.car-fly,.car-lt,.car-bow")) {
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
  // the same words again, which come in where these go out (train.css)
  const two = led.nextElementSibling!;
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
      two.innerHTML = led.innerHTML;
      if (anew) {
        [led, two].forEach(e => e.classList.remove("led-run"));
      }
    }, () => {
      if (anew) {
        void led.offsetWidth;
        [led, two].forEach(e => e.classList.add("led-run"));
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

/** what comes by on the next track, by line. The Wenhu line has two kinds, two of the newer for each older one; the
    Circular line its own; red, green, orange and blue the same silver ones, and so has any other ride. Of a station with
    two lines it is the line you ride */
const CAR_BY: Record<string, string[]> = { BR: ["wenhu", "wenhu", "val"], Y: ["circle"] };

/** another train on the next track, in the light of the hour */
async function carBy() {
  const own = CAR_BY[car.ride?.line || ""];
  const kind = own ? own[Math.floor(car.rnd() * own.length)] : "metro";
  const { things } = await carGet<CarThings>("life");
  const { svg, size: [w, h] } = things[kind];
  // painted once for each light: a new picture on every pass makes a slow phone stumble
  const now = carNow();
  const key = [kind, now.h, now.w].join();
  if ($("carlt").dataset.key !== key) {
    $("carlt").dataset.key = key;
    carNewPics("by");
    $("carlt").style.backgroundImage = carInk("by")(svg);
  }
  Object.assign($("carlt").style, {
    width: w + "px",
    height: h + "px",
    // the same speed in every window, its own length and the window's; the short trains a little slower, to be seen
    animationDuration: (w + $("carwin").clientWidth) / (own ? 480 : 600) + "s",
  });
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
    const own = carPicked();
    const p = document.createElement("p");
    p.className = "car-wn";
    const t = pad2(Math.floor(h)) + ":" + pad2(h % 1 * 60);
    p.innerHTML = '<span lang="zh-TW"></span><small></small>';
    p.firstElementChild!.textContent = own ? "車窗 " + own.zh : "台北 " + t + " · " + CAR_WX[w][0];
    p.lastElementChild!.textContent = own ? "Your scene: " + own.en : "Taipei now: " + CAR_WX[w][1];
    if (car.wxAt && !LS.get("winW", "")) {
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
