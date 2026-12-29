/* Zhàntái · Settings › Tone colours: which colour each tone has. A ready set, one made from the accent, or five of your own,
   mixed with the accent's sliders (src/accent.ts). The choice (tones) syncs and goes in backups (pickSet in cloud.ts).
   A colour is kept as picked; in small letters it takes the nearest shade that can be read on the page and on a card. */

/** the ready sets: the choice, its Hanzi, its name, tones 1 to 4 and the light tone, in light and in dark. Each was checked:
    apart from each other, from right and wrong, from the accents and the lines (by hand, 2026-12-30); 4.5:1 on paper and card.
    The first one is what css/base.css has, so a start needs nothing */
const TONE_SETS: [key: string, zh: string, en: string, l: string, d: string][] = [
  ["ink", "筆", "Ink pens", "#3b41c9 #637500 #783400 #a51d8e #736e64", "#8f9bff #d6e65a #ec9a5e #ff9ae8 #8f8a80"],
  ["sea", "海", "Deep sea", "#00667a #6f3fd0 #6f4a00 #a3126a #736e64", "#54d6ee #b79bff #d3b06a #ff8fc4 #8f8a80"],
  ["pair", "雙", "Two pairs", "#2a2f9e #6a5be0 #4c5600 #7a1f63 #736e64", "#7f8cff #cdbfff #b9c44a #f29ad8 #8f8a80"],
  ["old", "舊", "Classic", "#b23a2c #8a6414 #2a5d8f #6b3a4a #736e64", "#e0695a #d9ad55 #7fa8d6 #c98aa0 #8f8a80"],
];
const tonesOk = (v: string) => v === "acc" || TONE_SETS.some(s => s[0] === v) || /^#[0-9a-f]{6}(,#[0-9a-f]{6}){4}$/.test(v);
/** what is picked: a set, "acc" (from the accent), or five colours of one's own */
const tonesNow = () => {
  const v = LS.get("tones", TONE_SETS[0][0]);
  return tonesOk(v) ? v : TONE_SETS[0][0];
};
const tonesName = () => {
  const v = tonesNow();
  return v === "acc" ? "From my accent" : TONE_SETS.find(s => s[0] === v)?.[2] ?? "My own colours";
};

/** the colour the accent is now: a line's on Auto, and its hue is what counts, so ink takes the first ready one */
function toneAccent(): Hex {
  const v = accentNow();
  if (v !== "auto" && v !== "ink") {
    return v;
  }
  const li = LS.get("rideln", "");
  const line = v === "auto" && li ? getComputedStyle(document.documentElement).getPropertyValue(`--l${+li + 1}-bt`).trim() : "";
  return /^#[0-9a-f]{6}$/.test(line) ? line : ACCENTS[1][0];
}
/** four tones a quarter turn apart, starting at the accent, stepping round the green of right and the red of wrong */
function tonesFrom(h: Hex): Hex[] {
  const hue = hexLch(h)[2];
  return [0, 90, 180, 270].map((d, i) => {
    let a = (hue + d) % 360;
    for (const [z, w] of [[175, 26], [30, 20]]) {
      const off = (a - z + 540) % 360 - 180;
      if (Math.abs(off) < w) {
        a = (z + (off < 0 ? -w : w) + 360) % 360;
      }
    }
    return lchHex([.46, .55, .42, .52][i], .17, a);
  }).concat("#736e64");
}
/** a tone's colour in one look: itself where small letters in it can be read, else the nearest shade where they can */
function toneShade(h: Hex, look: "l" | "d"): Hex {
  const { paper, card, dir } = LOOKS[look];
  return nearShade(h, c => Math.min(contrast(c, paper), contrast(c, card)) >= 4.5, dir);
}
/** a choice's own five colours, and the five it shows in one look */
const tonesBase = (v: string): Hex[] => v === "acc" ? tonesFrom(toneAccent()) : v[0] === "#" ? v.split(",") : TONE_SETS.find(s => s[0] === v)![3].split(" ");
const tonesIn = (v: string, look: "l" | "d"): Hex[] => {
  const set = TONE_SETS.find(s => s[0] === v);
  return set ? set[look === "l" ? 3 : 4].split(" ") : tonesBase(v).map(h => toneShade(h, look));
};

/** paints them on the whole app; Ink pens is the style sheet's own */
function tonesPaint(v = tonesNow()) {
  const r = document.documentElement.style;
  for (const look of ["l", "d"] as const) {
    tonesIn(v, look).forEach((c, i) => r.setProperty(`--v${look}-${i + 1}`, v === TONE_SETS[0][0] ? "" : c));
  }
}
tonesPaint();

/** what is wrong with a mix: two tones that look alike, or one that says right or wrong */
function tonesWarn(c: Hex[]): string[] {
  const lab = (h: Hex) => {
    const [l, s, a] = hexLch(h);
    return [l * 100, s * 100 * Math.cos(a * Math.PI / 180), s * 100 * Math.sin(a * Math.PI / 180)];
  };
  const far = (a: Hex, b: Hex) => {
    const [p, q] = [lab(a), lab(b)];
    return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
  };
  const name = (i: number) => i === 4 ? "the light tone" : "tone " + (i + 1);
  const out: string[] = [];
  c.forEach((a, i) => c.slice(i + 1).forEach((b, k) => {
    if (far(a, b) < 7) {
      out.push(`${name(i)} and ${name(i + 1 + k)} look alike`);
    }
  }));
  c.slice(0, 4).forEach((a, i) => {
    for (const [h, what] of [["#3a7765", "a right answer"], ["#b23a2c", "a wrong answer"]]) {
      if (far(a, h) < 7.5) {
        out.push(`${name(i)} looks like ${what}`);
      }
    }
  });
  return out.map(t => t[0].toUpperCase() + t.slice(1) + ".");
}

/* ---------- the pitch line: a small line that rises and falls with the tone, so colour is never all there is ---------- */
const pitchOn = () => LS.get("tpl", "0") === "1";
const pitchPaint = () => document.documentElement.toggleAttribute("data-pl", pitchOn());
pitchPaint();
/** one syllable's line; css shows it only while the switch is on */
const pitchSvg = (t: number) => `<svg class="tpl tn${t || 5}" viewBox="0 0 40 24" aria-hidden="true">${t % 5 ? `<path d="${TONE_PATH[t]}"/>` : "<circle cx=\"20\" cy=\"13\" r=\"4\"/>"}</svg>`;
/** a line for each syllable of p, side by side */
function pitchRow(p: string): HTMLElement {
  const e = document.createElement("span");
  e.className = "tpl-r";
  e.innerHTML = pySyls(p).map(x => pitchSvg(x.t)).join("");
  return e;
}

/* ---------- the page ---------- */
/** the tone being mixed */
let toneEd = 0;
const toneSliders = () => [$("txh"), $("txs"), $("txl")];
function tonesPick(v: string) {
  pickSet("tones", v);
  tonesPage();
}
/** the page as things stand. v: colours being mixed, not kept yet; from: the slider they are mixed with, left as it is */
function tonesPage(v = tonesNow(), from?: HTMLInputElement) {
  const own = v[0] === "#";
  const look = isDark() ? "d" : "l";
  const s = $("txp");
  s.innerHTML = ["mā", "má", "mǎ", "mà", "ma"].map((p, i) => `<span><span class="tn${i + 1}">${escH(p)}</span>${pitchSvg(i + 1)}<b class="tn${i + 1}" lang="zh-TW">${"媽麻馬罵嗎"[i]}</b></span>`).join("");
  $("txpl").checked = pitchOn();
  $("txg").querySelectorAll<HTMLElement>("button").forEach((b, i) => {
    const k = b.dataset.v!;
    const on = k === "own" ? own : k === v;
    b.setAttribute("aria-checked", String(on));
    b.tabIndex = on ? 0 : -1;
    if (k !== "own") {
      tonesIn(k, look).slice(0, 4).forEach((c, n) => b.style.setProperty("--c" + (n + 1), c));
      b.querySelector("i")!.style.color = look === "l" ? "#fff" : "#131412";
    }
    if (!i && !$("txg").querySelector("[tabindex='0']")) {
      b.tabIndex = 0;
    }
  });
  $("txm").classList.toggle("hid", !own);
  if (!own) {
    return;
  }
  const c = v.split(",");
  $("txt").querySelectorAll<HTMLElement>("button").forEach((b, i) => b.setAttribute("aria-pressed", String(i === toneEd)));
  const h = c[toneEd];
  const [a, b, l] = toneSliders();
  if (!from || from === $("txx")) {
    const at = hexHsl(h);
    // a grey keeps the hue the slider stands at
    a.value = String(Math.round(at[0] ?? +a.value));
    b.value = String(Math.round(at[1]));
    l.value = String(Math.round(at[2]));
  }
  if (from !== $("txx")) {
    $("txx").value = h;
  }
  $("txm").style.setProperty("--c", h);
  mixBars(a, b, l);
  $("txw").textContent = toneShade(h, look) === h ? "" : look === "l" ? "Pale: letters use a darker shade" : "Dark: letters use a lighter shade";
  $("txa").replaceChildren(...tonesWarn(c).map(t => {
    const p = document.createElement("p");
    p.textContent = t;
    return p;
  }));
}

{
  const g = $("txg");
  g.innerHTML = TONE_SETS.map(([k, z, en]) => `<button type="button" role="radio" data-v="${k}"><i lang="zh-TW" aria-hidden="true">${z}</i>${en}</button>`).join("")
    + "<button type=\"button\" role=\"radio\" data-v=\"acc\"><i lang=\"zh-TW\" aria-hidden=\"true\">配</i>From my accent</button>"
    + `<button type="button" role="radio" data-v="own"><i aria-hidden="true">${ic("plus")}</i>My own</button>`;
  const all = [...g.querySelectorAll<HTMLElement>("button")];
  all.forEach((b, i) => {
    b.onclick = () => {
      const was = tonesNow();
      const mix = b.dataset.v === "own";
      sfx("pick");
      // My own starts from the colours there are
      tonesPick(!mix ? b.dataset.v! : tonesBase(was).join(","));
      if (mix) {
        $("txm").scrollIntoView({ block: "nearest", behavior: lessMotion() ? "auto" : "smooth" });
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
  $("txt").innerHTML = ["mā", "má", "mǎ", "mà", "ma"].map((p, i) => `<button type="button" class="tn${i + 1}" aria-label="${i < 4 ? "Tone " + (i + 1) : "Light tone"}">${p}</button>`).join("");
  $("txt").querySelectorAll<HTMLElement>("button").forEach((b, i) => {
    b.onclick = () => {
      toneEd = i;
      sfx("pick");
      tonesPage();
    };
  });
  $("txpl").onchange = () => {
    LS.set("tpl", $("txpl").checked ? "1" : "0");
    pitchPaint();
  };
  $("txb").onclick = () => tonesPick(TONE_SETS[0][0]);
  /** the five with the one being mixed at h */
  const mixed = (h: Hex) => {
    const c = tonesBase(tonesNow());
    c[toneEd] = h;
    return c.join(",");
  };
  const slid = () => {
    const [h, s, l] = toneSliders().map(i => +i.value);
    return hslHex(h, s, l);
  };
  /* a slider paints as it moves, once a frame, and is kept when it is let go */
  let frame = 0;
  for (const i of toneSliders()) {
    i.oninput = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        tonesPaint(mixed(slid()));
        tonesPage(mixed(slid()), i);
      });
    };
    i.onchange = () => {
      cancelAnimationFrame(frame);
      const v = mixed(slid());
      pickSet("tones", v);
      tonesPage(v, i);
    };
  }
  $("txx").oninput = () => {
    const h = "#" + $("txx").value.trim().replace(/^#/, "").toLowerCase();
    if (/^#[0-9a-f]{6}$/.test(h)) {
      const v = mixed(h);
      pickSet("tones", v);
      tonesPage(v, $("txx"));
    }
  };
  $("txx").onblur = () => tonesPage();
}
