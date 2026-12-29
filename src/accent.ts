/* Zhàntái · The accent: the colour of what you press or where you are (buttons, tabs, switches, links, the header line).
   Auto takes the line you ride (setLine in home.ts); Settings › Accent colour takes a ready colour or any other instead.
   A piece of a line, a ticket, a stamp, right and wrong keep their own colours (css/base.css, --ln and --ac).
   The choice (accent) syncs and goes in backups (pickSet in cloud.ts). The shades it needs are worked out when it is picked
   and kept on the device (accV), so index.html paints them before the first frame. */

type Hex = string;
/** what a colour of your own gives one look (light or dark). bt: a button, onbt its words, edge its thin line; ac: a switch, a
    line or a chip, on its words; soft: a tint; tx: small words */
interface Shades {
  bt: Hex;
  onbt: Hex;
  edge: Hex;
  ac: Hex;
  on: Hex;
  soft: Hex;
  tx: Hex;
}

/* ---------- the shades: worked out in OKLCH, where one step looks the same in every colour ---------- */
const toLin = (v: number) => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
const toGam = (v: number) => v <= .0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - .055;
const hexRgb = (h: Hex) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const rgbHex = (a: number[]) => "#" + a.map(v => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0")).join("");

/** WCAG contrast of two colours, 1 to 21 */
function contrast(a: Hex, b: Hex): number {
  const lum = (h: Hex) => {
    const [r, g, bl] = hexRgb(h).map(v => toLin(v / 255));
    return .2126 * r + .7152 * g + .0722 * bl;
  };
  const [x, y] = [lum(a), lum(b)];
  return (Math.max(x, y) + .05) / (Math.min(x, y) + .05);
}

/** a colour as lightness (0 to 1), strength and hue (degrees) */
function hexLch(h: Hex): [number, number, number] {
  const [r, g, b] = hexRgb(h).map(v => toLin(v / 255));
  const l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b);
  const m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b);
  const s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b);
  const A = 1.9779984951 * l - 2.428592205 * m + .4505937099 * s;
  const B = .0259040371 * l + .7827717662 * m - .808675766 * s;
  return [.2104542553 * l + .793617785 * m - .0040720468 * s, Math.hypot(A, B), (Math.atan2(B, A) * 180 / Math.PI + 360) % 360];
}

/** and back, less strong until a screen can show it */
function lchHex(L: number, C: number, H: number): Hex {
  const at = (c: number) => {
    const A = c * Math.cos(H * Math.PI / 180);
    const B = c * Math.sin(H * Math.PI / 180);
    const l = (L + .3963377774 * A + .2158037573 * B) ** 3;
    const m = (L - .1055613458 * A - .0638541728 * B) ** 3;
    const s = (L - .0894841775 * A - 1.291485548 * B) ** 3;
    return [4.0767416621 * l - 3.3077115913 * m + .2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s, -.0041960863 * l - .7034186147 * m + 1.707614701 * s];
  };
  const fits = (c: number) => at(c).every(v => v > -.0005 && v < 1.0005);
  let [lo, hi] = [0, C];
  if (fits(C)) {
    lo = C;
  } else {
    for (let i = 0; i < 18; i++) {
      const c = (lo + hi) / 2;
      if (fits(c)) {
        lo = c;
      } else {
        hi = c;
      }
    }
  }
  return rgbHex(at(lo).map(v => 255 * toGam(Math.min(1, Math.max(0, v)))));
}

/** k of a over b, as color-mix does */
const blend = (a: Hex, b: Hex, k: number) => {
  const y = hexRgb(b);
  return rgbHex(hexRgb(a).map((v, i) => v * k + y[i] * (1 - k)));
};

/** the nearest shade that passes: darker (-1), lighter (1) or whichever is nearer (0). A darker yellow leans to gold, or it
    turns olive */
function nearShade(h: Hex, ok: (c: Hex) => boolean, dir: -1 | 0 | 1): Hex {
  if (ok(h)) {
    return h;
  }
  const [L, C, H] = hexLch(h);
  for (let d = .005; d <= 1; d += .005) {
    for (const s of dir ? [dir] : [-1, 1]) {
      const l = L + s * d;
      if (l < 0 || l > 1) {
        continue;
      }
      const turn = s < 0 && C > .05 && H > 88 && H < 125 ? Math.min(H - 84, d * 45) : 0;
      const c = lchHex(l, C, H - turn);
      if (ok(c)) {
        return c;
      }
    }
  }
  return dir < 0 ? "#000000" : "#ffffff";
}

/* the page's own colours in light and dark (css/base.css: --paper, --card, --on-bt-dk or --on-dk, --on-bt-lt or --on-lt, --bandk);
   tests/accent.test.mjs fails when they part */
const LOOKS = {
  l: { paper: "#f6f4ee", card: "#ffffff", band: .13, dir: -1, on: ["#ffffff", "#24231f"] },
  d: { paper: "#131412", card: "#1d1f1b", band: .24, dir: 1, on: ["#ffffff", "#131412"] },
} as const;

/** a colour's shades in one look. Words get 4.5:1 or more, a switch or a line 3:1 (DESIGN-RULES 2). A button keeps the exact
    colour as long as its words can be read, and gets an edge where it would melt into the page */
function shadesOf(h: Hex, look: "l" | "d"): Shades {
  const { paper, card, band, dir, on } = LOOKS[look];
  const page = (c: Hex) => Math.min(contrast(c, paper), contrast(c, card));
  const words = (c: Hex) => contrast(c, on[0]) >= 4.5 || contrast(c, on[0]) > contrast(c, on[1]) ? on[0] : on[1];
  const read = (c: Hex) => contrast(c, words(c)) >= 4.5;
  const bt = nearShade(h, read, 0);
  const ac = nearShade(h, c => page(c) >= 3 && read(c), dir);
  const soft = blend(ac, card, .14);
  const strip = blend(ac, paper, band);
  const tx = nearShade(h, c => page(c) >= 4.5 && contrast(c, soft) >= 4.5 && contrast(c, strip) >= 4.5, dir);
  return { bt, onbt: words(bt), edge: page(bt) < 1.5 ? ac : "transparent", ac, on: words(ac), soft, tx };
}

/* ---------- the choice ---------- */
/** the ready colours: the choice, its Hanzi, its name. None is a plain red or green, which say wrong and right. Ink is the
    app's look before any book: black in light, white in dark */
const ACCENTS: [string, string, string][] = [
  ["ink", "墨", "Ink"],
  ["#3b4a9c", "靛", "Indigo"],
  ["#1f7ba4", "湖", "Lake"],
  ["#0f766e", "青", "Teal"],
  ["#66792a", "茶", "Matcha"],
  ["#c9940f", "芥", "Mustard"],
  ["#c2560f", "柿", "Persimmon"],
  ["#c2477f", "玫", "Rose"],
  ["#7d5bb5", "藤", "Wisteria"],
];
const ACC_INK: Record<"l" | "d", Shades> = {
  l: { bt: "#24231f", onbt: "#ffffff", edge: "transparent", ac: "#24231f", on: "#ffffff", soft: "#ebe8e0", tx: "#24231f" },
  d: { bt: "#ece9e1", onbt: "#131412", edge: "transparent", ac: "#ece9e1", on: "#131412", soft: "#2a2c27", tx: "#ece9e1" },
};
const accentOk = (v: string) => /^(auto|ink|#[0-9a-f]{6})$/.test(v);
/** the accent picked: auto, ink or a colour (#rrggbb) */
const accentNow = () => {
  const v = LS.get("accent", "auto");
  return accentOk(v) ? v : "auto";
};
const accentShades = (v: string, look: "l" | "d") => v === "ink" ? ACC_INK[look] : shadesOf(v, look);
const accentName = () => {
  const v = accentNow();
  return v === "auto" ? "Auto, follows your line" : ACCENTS.find(a => a[0] === v)?.[2] ?? "My own colour";
};

/* raise when shades are worked out another way, so kept ones are made again */
const ACC_V = "1";
/** paints an accent on the whole app; keep: also for the next start, where index.html reads accV */
function accentPaint(v: string, keep = true) {
  const r = document.documentElement;
  const css: string[] = [];
  for (const look of ["l", "d"] as const) {
    const s = v === "auto" ? null : accentShades(v, look);
    for (const k of Object.keys(ACC_INK.l) as (keyof Shades)[]) {
      const name = "--u" + look + "-" + k;
      // on Auto they go: an empty value takes a property away
      r.style.setProperty(name, s ? s[k] : "");
      css.push(name + ":" + (s ? s[k] : ""));
    }
  }
  r.toggleAttribute("data-own", v !== "auto");
  if (keep && v === "auto") {
    LS.del("accV");
  } else if (keep) {
    LS.set("accV", ACC_V + v + ";" + css.join(";"));
  }
}
/* a choice from before this version's shades, or one whose shades were never kept (a restored browser): made again */
if (accentNow() === "auto" ? document.documentElement.hasAttribute("data-own") : !LS.get("accV", "").startsWith(ACC_V + accentNow() + ";")) {
  accentPaint(accentNow());
}

/* ---------- Settings › Accent colour ---------- */
/** a colour from its hue (0 to 360), strength and lightness (0 to 100) */
function hslHex(h: number, s: number, l: number): Hex {
  const a = s / 100 * Math.min(l / 100, 1 - l / 100);
  return rgbHex([0, 8, 4].map(n => {
    const k = (n + h / 30) % 12;
    return 255 * (l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
  }));
}
/** and back; a grey has no hue of its own (null) */
function hexHsl(x: Hex): [number | null, number, number] {
  const [r, g, b] = hexRgb(x).map(v => v / 255);
  const [hi, lo] = [Math.max(r, g, b), Math.min(r, g, b)];
  const d = hi - lo;
  const l = (hi + lo) / 2;
  if (!d) {
    return [null, 0, l * 100];
  }
  const h = hi === r ? (g - b) / d + 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60 % 360, 100 * d / (1 - Math.abs(2 * l - 1)), l * 100];
}

/** the sliders are open: a colour of your own, also while it is still a ready one's */
let accentMix = false;
const accentSliders = () => [$("cxh"), $("cxs"), $("cxl")];

/** what each slider would give, along its bar: hue, strength, lightness */
function mixBars(h: HTMLInputElement, s: HTMLInputElement, l: HTMLInputElement) {
  const bar = (el: HTMLElement, a: Hex[]) => el.style.setProperty("--g", a.join(","));
  bar(h, [0, 60, 120, 180, 240, 300, 360].map(x => hslHex(x, 100, 50)));
  bar(s, [0, 50, 100].map(x => hslHex(+h.value, x, Math.min(80, Math.max(25, +l.value)))));
  bar(l, [0, 25, 50, 75, 100].map(x => hslHex(+h.value, +s.value, x)));
}

/** keeps a choice made here and shows it */
function accentPick(v: string) {
  pickSet("accent", v);
  accentPage();
}

/** the page: which one is picked, and the sliders at its colour. v: a colour being mixed, not kept yet; from: what it is mixed
    with, which stays as the finger or the keyboard left it */
function accentPage(v = accentNow(), from?: HTMLInputElement) {
  const own = v !== "auto" && (accentMix || !ACCENTS.some(a => a[0] === v));
  const look = isDark() ? "d" : "l";
  /* no book, no line: rideln is empty */
  const li = LS.get("rideln", "");
  $("cxon").classList.toggle("hid", !li);
  $("cxnow").textContent = li && ALL_LINES[+li].zh;
  $("cxauto").checked = v === "auto";
  $("cxg").querySelectorAll<HTMLElement>("button").forEach((b, i) => {
    const k = b.dataset.v!;
    const on = k === "own" ? own : !own && k === v;
    b.setAttribute("aria-checked", String(on));
    b.tabIndex = on || (v === "auto" && !i) ? 0 : -1;
    if (k !== "own") {
      const s = accentShades(k, look);
      b.style.setProperty("--c", s.bt);
      b.style.setProperty("--on", s.onbt);
    }
  });
  $("cxm").classList.toggle("hid", !own);
  if (!own) {
    return;
  }
  const [h, s, l] = accentSliders();
  if (!from || from === $("cxx")) {
    const at = hexHsl(v);
    // a grey keeps the hue the slider stands at
    h.value = String(Math.round(at[0] ?? +h.value));
    s.value = String(Math.round(at[1]));
    l.value = String(Math.round(at[2]));
  }
  if (from !== $("cxx")) {
    $("cxx").value = v;
  }
  $("cxm").style.setProperty("--c", v);
  mixBars(h, s, l);
  $("cxw").textContent = shadesOf(v, look).edge === "transparent" ? "" : look === "l" ? "Pale: small words use a darker shade" : "Dark: small words use a lighter shade";
}

{
  const g = $("cxg");
  g.innerHTML = ACCENTS.map(([k, z, en]) => `<button type="button" role="radio" data-v="${k}"><i lang="zh-TW" aria-hidden="true">${z}</i>${en}</button>`).join("")
    + `<button type="button" role="radio" data-v="own"><i aria-hidden="true">${ic("plus")}</i>My own</button>`;
  const all = [...g.querySelectorAll<HTMLElement>("button")];
  all.forEach((b, i) => {
    b.onclick = () => {
      const was = accentNow();
      accentMix = b.dataset.v === "own";
      sfx("pick");
      // My own starts from the colour there is; Ink, two colours in one, from its black
      accentPick(!accentMix ? b.dataset.v! : was === "auto" ? ACCENTS[1][0] : was === "ink" ? ACC_INK.l.bt : was);
      if (accentMix) {
        $("cxm").scrollIntoView({ block: "nearest", behavior: lessMotion() ? "auto" : "smooth" });
      }
    };
    b.onkeydown = e => {
      const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (d) {
        e.preventDefault();
        const to = all[(i + d + all.length) % all.length];
        to.click();
        to.focus();
      }
    };
  });
  $("cxauto").onchange = () => {
    accentMix = false;
    accentPick("auto");
  };
  /* a slider paints as it moves, once a frame, and is kept when it is let go */
  const mixed = () => {
    const [h, s, l] = accentSliders().map(i => +i.value);
    return hslHex(h, s, l);
  };
  let frame = 0;
  for (const i of accentSliders()) {
    i.oninput = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        accentPaint(mixed(), false);
        accentPage(mixed(), i);
      });
    };
    i.onchange = () => {
      cancelAnimationFrame(frame);
      pickSet("accent", mixed());
      accentPage(mixed(), i);
    };
  }
  /* the code, with or without its #; one that isn't a colour changes nothing and goes back when the box is left */
  $("cxx").oninput = () => {
    const v = "#" + $("cxx").value.trim().replace(/^#/, "").toLowerCase();
    if (v !== "#ink" && accentOk(v)) {
      pickSet("accent", v);
      accentPage(v, $("cxx"));
    }
  };
  $("cxx").onblur = () => accentPage();
}
