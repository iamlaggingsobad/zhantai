/* LearnTW · Tones and zhuyin (bopomofo).
   Splits pinyin into syllables, reads each syllable's tone and spells it in zhuyin.
   Tone colours and the Pinyin / Zhuyin / Both choice are applied with classes, so the colours live in CSS (base.css). */
const PYV = "aeiouüvāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜêếềĀÁǍÀĒÉĚÈĪÍǏÌŌÓǑÒŪÚǓÙǕǗǙǛÜ";
const PYRE = new RegExp(`(?:[zcsZCS][hH]|[bpmfdtnlgkhjqxrzcsywBPMFDTNLGKHJQXRZCSYW])?(?:[uU]:|[${PYV}])+(?:ng(?![${PYV}])|n(?![${PYV}])|r(?![${PYV}]))?[1-5]?`, "gi");
const TMARK: Record<string, number> = { "ā": 1, "á": 2, "ǎ": 3, "à": 4, "ē": 1, "é": 2, "ě": 3, "è": 4, "ī": 1, "í": 2, "ǐ": 3, "ì": 4, "ō": 1, "ó": 2, "ǒ": 3, "ò": 4, "ū": 1, "ú": 2, "ǔ": 3, "ù": 4, "ǖ": 1, "ǘ": 2, "ǚ": 3, "ǜ": 4, "ế": 2, "ề": 4 };
const TBASE: Record<string, string> = { "ā": "a", "á": "a", "ǎ": "a", "à": "a", "ē": "e", "é": "e", "ě": "e", "è": "e", "ī": "i", "í": "i", "ǐ": "i", "ì": "i", "ō": "o", "ó": "o", "ǒ": "o", "ò": "o", "ū": "u", "ú": "u", "ǔ": "u", "ù": "u", "ǖ": "ü", "ǘ": "ü", "ǚ": "ü", "ǜ": "ü", "ế": "ê", "ề": "ê", "v": "ü" };

/* tone 1–4, or 5 for neutral */

function toneOf(s: string): number {
  s = String(s).toLowerCase();
  const d = s.match(/[1-5]$/);
  if (d) {
    return +d[0];
  }
  for (const c of s) {
    if (TMARK[c]) {
      return TMARK[c];
    }
  }
  return 5;
}
const pyBase = (s: string) => [...String(s).toLowerCase().replace(/u:/g, "ü").replace(/[1-5]$/, "")].map(c => TBASE[c] || c).join("");
const ZI: Record<string, string> = { b: "ㄅ", p: "ㄆ", m: "ㄇ", f: "ㄈ", d: "ㄉ", t: "ㄊ", n: "ㄋ", l: "ㄌ", g: "ㄍ", k: "ㄎ", h: "ㄏ", j: "ㄐ", q: "ㄑ", x: "ㄒ", zh: "ㄓ", ch: "ㄔ", sh: "ㄕ", r: "ㄖ", z: "ㄗ", c: "ㄘ", s: "ㄙ" };
const ZF: Record<string, string> = { a: "ㄚ", o: "ㄛ", e: "ㄜ", "ê": "ㄝ", ai: "ㄞ", ei: "ㄟ", ao: "ㄠ", ou: "ㄡ", an: "ㄢ", en: "ㄣ", ang: "ㄤ", eng: "ㄥ", er: "ㄦ", ong: "ㄨㄥ",
  i: "ㄧ", ia: "ㄧㄚ", io: "ㄧㄛ", ie: "ㄧㄝ", iai: "ㄧㄞ", iao: "ㄧㄠ", iu: "ㄧㄡ", iou: "ㄧㄡ", ian: "ㄧㄢ", in: "ㄧㄣ", iang: "ㄧㄤ", ing: "ㄧㄥ", iong: "ㄩㄥ",
  u: "ㄨ", ua: "ㄨㄚ", uo: "ㄨㄛ", uai: "ㄨㄞ", ui: "ㄨㄟ", uei: "ㄨㄟ", uan: "ㄨㄢ", un: "ㄨㄣ", uen: "ㄨㄣ", uang: "ㄨㄤ", ueng: "ㄨㄥ",
  "ü": "ㄩ", "üe": "ㄩㄝ", "üan": "ㄩㄢ", "ün": "ㄩㄣ" };
const ZT = ["", "", "ˊ", "ˇ", "ˋ", "˙"];

/* one pinyin syllable → zhuyin; returns "" when it isn't a syllable we know */

function zySyl(s: string): string {
  if (/^[A-Z]+$/.test(s)) {
    return "";
  }
  const t = toneOf(s);
  let b = pyBase(s);
  let er = "";
  if (b.length > 2 && b.endsWith("r") && b !== "er") {
    b = b.slice(0, -1);
    er = "ㄦ";
  }
  if (b === "m" || b === "hm") {
    return "ㄇ" + ZT[t];
  }
  if (b === "n") {
    return "ㄋ" + ZT[t];
  }
  if (b === "ng" || b === "hng") {
    return "ㄫ" + ZT[t];
  }
  let ini = (b.match(/^(zh|ch|sh|[bpmfdtnlgkhjqxrzcs])/) || [""])[0];
  let fin = b.slice(ini.length);
  if (!ini && fin[0] === "y") {
    fin = fin.startsWith("yu") ? "ü" + fin.slice(2) : fin.startsWith("yi") ? "i" + fin.slice(2) : "i" + fin.slice(1);
  } else if (!ini && fin[0] === "w") {
    fin = fin.startsWith("wu") ? "u" + fin.slice(2) : "u" + fin.slice(1);
  } else if (!ini && /^[iuü]/.test(fin)) {
    return "";
  }
  if (/^[jqx]$/.test(ini) && fin[0] === "u") {
    fin = "ü" + fin.slice(1);
  }
  if ((ini === "n" || ini === "l") && fin === "ue") {
    fin = "üe";
  }
  let z;
  if (/^(zh|ch|sh|r|z|c|s)$/.test(ini) && fin === "i") {
    z = "";
  } else {
    z = ZF[fin];
    if (z === undefined) {
      return "";
    }
  }
  const core = (ZI[ini] || "") + z;
  if (!core) {
    return "";
  }
  return t === 5 ? "˙" + core + er : core + ZT[t] + er;
}

/* pinyin text → parts: {s:syllable,t:tone,z:zhuyin} or plain strings for the spaces and punctuation between */

/** a syllable: s as written, t its tone, z in zhuyin */
interface PySyl {
  s: string;
  t: number;
  z: string;
}

function pyParts(p: string | null | undefined): (string | PySyl)[] {
  const out: (string | PySyl)[] = [];
  let last = 0;
  p = String(p || "");
  for (const m of p.matchAll(PYRE)) {
    const z = zySyl(m[0]);
    if (!z) {
      continue;
    }
    if (m.index > last) {
      out.push(p.slice(last, m.index));
    }
    out.push({ s: m[0], t: toneOf(m[0]), z });
    last = m.index + m[0].length;
  }
  if (last < p.length) {
    out.push(p.slice(last));
  }
  return out;
}
const pySyls = (p: string) => pyParts(p).filter((x): x is PySyl => typeof x !== "string");

/* the whole pinyin string in zhuyin, one group per syllable */

function toZhuyin(p: string): string {
  const o: string[] = [];
  let prevSyl = false;
  for (const x of pyParts(p)) {
    if (typeof x === "string") {
      o.push(x.replace(/['’-]/g, " "));
      prevSyl = false;
    } else {
      if (prevSyl) {
        o.push(" ");
      }
      o.push(x.z);
      prevSyl = true;
    }
  }
  return o.join("").replace(/\s+/g, " ").trim();
}
const ZYRE = /[\u3105-\u312f\u31a0-\u31bf]/;

/* comparing typed zhuyin with a pinyin answer: full match, or right letters with the tone marks left out.
   Where the answer has a light tone (朋友 ㄆㄥˊ ˙ㄧㄡ) the full one (ㄧㄡˇ) is right too, as in typed pinyin. */

function zyGrade(v: string, p: string): Res {
  const k = (s: string) => s.replace(/[\s'’\-.,，。]/g, "");
  const a = k(v);
  const b = k(toZhuyin(p));
  if (!a) {
    return "bad";
  }
  if (a === b) {
    return "ok";
  }
  const light = pyParts(p).map(x => typeof x === "string" ? k(x).replace(/[^\p{L}\p{N}]/gu, "\\$&") : x.t === 5 ? "˙?" + x.z.replace("˙", "") + "[ˊˇˋ˙]?" : x.z).join("");
  if (new RegExp("^" + light + "$", "u").test(a)) {
    return "ok";
  }
  const bare = (s: string) => s.replace(/[ˊˇˋ˙]/g, "");
  return !/[ˊˇˋ˙]/.test(a) && bare(a) === bare(b) ? "warn" : "bad";
}

/* ---- display settings ---- */
const tcMode = () => LS.get("tc", "p");
const /* tone colours: off | p (pinyin) | h (pinyin and hanzi) */ pyMode = () => LS.get("py", "p"); /* reading aid: p (pinyin) | z (zhuyin) | b (both) */

function applyReading() {
  const r = document.documentElement;
  r.dataset.tc = tcMode();
  r.dataset.py = pyMode();
}
applyReading();

/* the text inside one ruby annotation */

function rtFill(rt: HTMLElement, x: PySyl): void {
  rt.classList.add("tn" + x.t);
  const m = pyMode();
  if (m === "p") {
    rt.textContent = x.s;
    return;
  }
  if (m === "z") {
    rt.textContent = x.z;
    rt.classList.add("zy");
    return;
  }
  const a = document.createElement("span");
  const b = document.createElement("span");
  a.className = "rz";
  a.textContent = x.z;
  b.className = "rp";
  b.textContent = x.s;
  rt.append(a, b);
}

/* a line of pinyin as coloured syllables, in the chosen spelling */

function pyNode(p: string, cls?: string): HTMLSpanElement {
  const w = document.createElement("span");
  w.className = "pyx" + (cls ? " " + cls : "");
  const parts = pyParts(p);
  const m = pyMode();
  const line = (zy: boolean) => {
    const l = document.createElement("span");
    l.className = zy ? "pyz" : "pyl";
    let prev = false;
    for (const x of parts) {
      if (typeof x === "string") {
        l.append(zy ? x.replace(/['’-]/g, " ") : x);
        prev = false;
        continue;
      }
      if (zy && prev) {
        l.append(" ");
      }
      const s = document.createElement("span");
      s.className = "tn" + x.t;
      s.textContent = zy ? x.z : x.s;
      l.append(s);
      prev = true;
    }
    return l;
  };
  if (!parts.some(x => typeof x !== "string")) {
    w.textContent = p;
    return w;
  }
  if (m !== "z") {
    w.append(line(false));
  }
  if (m !== "p") {
    w.append(line(true));
  }
  return w;
}

/* set an element's content to a pinyin line (used wherever pinyin used to be plain text) */
const setPy = (el: HTMLElement, p: string) => {
  el.textContent = "";
  el.append(pyNode(p));
};
