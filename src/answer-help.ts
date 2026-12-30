/* LearnTW · Answer breakdown, pick-the-hanzi, practice modes, note drawer, auto-advance */

/* ================= what exactly was wrong ================= */

/* how often tone a was answered as tone b, "3>2" → count */
function toneConfAdd(a: number | undefined, b: number | undefined) {
  if (!a || a === b) {
    return;
  }
  let m: Record<string, number> = {};
  try {
    m = JSON.parse(LS.get("toneConf", "{}")) || {};
  }
  catch (e) {
  }
  const k = a + ">" + b;
  m[k] = (m[k] || 0) + 1;
  LS.set("toneConf", JSON.stringify(m));
}

function toneConfTop() {
  let m: Record<string, number> = {};
  try {
    m = JSON.parse(LS.get("toneConf", "{}")) || {};
  }
  catch (e) {
  }
  return new Set(Object.entries(m).sort((x, y) => y[1] - x[1]).slice(0, 2).map(([k]) => +k[0]));
}

/** one syllable of the answer: s as it should be, st how it went, you what was typed, ct/tt the tone wanted/typed */
interface PySylDiff {
  s: string;
  st: "ok" | "bad" | "tone";
  you?: string;
  ct?: number;
  tt?: number;
}

function pyDiff(typed: string, correct: string) {
  /* c a letter, t its tone mark, d a tone number typed after it */
  const tok: { c: string; t: number; d?: number }[] = [];
  for (const ch of typed.toLowerCase().replace(/ü|u:/g, "v")) {
    if (M[ch]) {
      const v = M[ch];
      tok.push({ c: v[0], t: +v[1] || 0 });
    } else if (/[1-5]/.test(ch)) {
      const l = tok[tok.length - 1];
      if (l) {
        l.d = ch === "5" ? 0 : +ch;
      }
    } else if (/[a-z]/.test(ch)) {
      tok.push({ c: ch, t: 0 });
    }
  }
  const sy = correct.trim().split(/[\s'’\-·,，.。?？!！]+/).filter(Boolean);
  let k = 0;
  const out: PySylDiff[] = [];
  for (const s0 of sy) {
    const w = sylParse(s0);
    if (!w) {
      out.push({ s: s0, st: "ok" });
      continue;
    }
    const take = tok.slice(k, k + w.b.length);
    k += take.length;
    const tb = take.map(x => x.c).join("");
    let tt = 0;
    take.forEach(x => {
      if (x.t) {
        tt = x.t;
      }
      if (x.d !== undefined) {
        tt = x.d;
      }
    });
    const st = tb !== w.b ? "bad" : tt !== w.t ? "tone" : "ok";
    out.push({ s: s0, st, you: tb ? sylMark(tb, tt) : "–", ct: w.t, tt });
  }
  return out;
}

/* ---- tone help: when only tones were wrong, each tone's shape and what you typed instead of the syllable chips ---- */
const TONE_SAY = ["The neutral tone is short and light.", "Tone 1 stays high and level.", "Tone 2 rises, like a question.", "Tone 3 dips low, then rises.", "Tone 4 falls sharply."];
const TONE_PATH = ["", "M4 8H36", "M4 19L36 5", "M4 8Q14 28 36 6", "M4 4L36 20"];
/* the syllables of the pinyin answer that only missed their tone, or null when letters were wrong too */
function toneOnly(): { x: PySylDiff; k: number }[] | null {
  const pi = ins().find(i => i.dataset.f === "p");
  if (!pi || !pi.value.trim() || sess.cl || !cur) {
    return null;
  }
  const d = pyDiff(pi.value, cur.c.p).map((x, k) => ({ x, k })).filter(o => o.x.st !== "ok");
  return d.length && d.every(o => o.x.st === "tone") ? d : null;
}

/* the character whose tone was wrong ("check the tone on 老"), when there is just one */
function toneOn() {
  const d = toneOnly();
  const zh = [...(cur ? cur.c.h : "")].filter(ch => ZH.test(ch));
  return d && d.length === 1 && zh.length === pyDiff("", cur!.c.p).length ? zh[d[0].k] || "" : "";
}

function toneHelp(f: HTMLElement) {
  const d = toneOnly();
  if (!d) {
    return false;
  }
  const box = document.createElement("div");
  box.className = "tonehelp";
  d.slice(0, 3).forEach(({ x }) => {
    toneConfAdd(x.ct, x.tt);
    const ct = x.ct || 0;
    const row = document.createElement("div");
    row.className = "th";
    row.innerHTML = `<svg class="tn${ct || 5}" viewBox="0 0 40 24" aria-hidden="true">` + (ct ? `<path d="${TONE_PATH[ct]}"/>` : '<circle cx="20" cy="13" r="4"/>') + "</svg>";
    const t = document.createElement("span");
    t.textContent = (d.length > 1 ? x.s + ": " : "") + TONE_SAY[ct] + " " + (x.tt ? "You typed tone " + x.tt + "." : ct ? "You typed no tone." : "");
    row.append(t);
    box.append(row);
  });
  f.append(box);
  return true;
}

function lcsMask(a: string[], b: string[]) {
  const n = a.length;
  const m = b.length;
  const D = [...Array(n + 1)].map(() => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      D[i][j] = a[i] === b[j] ? 1 + D[i + 1][j + 1] : Math.max(D[i + 1][j], D[i][j + 1]);
    }
  }
  const hit = new Array(n).fill(false);
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      hit[i] = true;
      i++;
      j++;
    } else if (D[i + 1][j] >= D[i][j + 1]) {
      i++;
    } else {
      j++;
    }
  }
  return hit;
}

function diffBlock(f: HTMLElement, res: Record<string, Res>) {
  const c = cur!.c;
  let any = false;
  const box = document.createElement("div");
  box.className = "diff";
  const lab = document.createElement("div");
  lab.className = "dl";
  lab.textContent = "Your answer";
  box.appendChild(lab);
  ins().forEach(i => {
    const fl = i.dataset.f;
    const v = i.value.trim();
    if (!v || res[fl!] === "ok") {
      return;
    }
    any = true;
    const row = document.createElement("div");
    if (fl === "p") {
      pyDiff(v, c.p).forEach(x => {
        const e = document.createElement("span");
        e.className = "sy " + x.st;
        const b = document.createElement("b");
        b.textContent = x.s;
        e.appendChild(b);
        if (x.st !== "ok") {
          const sm = document.createElement("small");
          sm.textContent = x.st === "tone" ? (x.tt ? "you: " + x.you : "no tone") : "you: " + x.you;
          e.appendChild(sm);
        }
        if (x.st === "tone" && x.tt) {
          toneConfAdd(x.ct, x.tt);
        }
        row.appendChild(e);
      });
    } else if (fl === "h") {
      const want = sess.cl ? clozeOf(cur!).ans : c.h;
      const a = [...want];
      const hit = lcsMask(a, [...v]);
      const r = hzRoot(a.length);
      row.lang = "zh-TW";
      a.forEach((ch, k) => {
        if (ZH.test(ch)) {
          const z = document.createElement("span");
          z.className = "hz" + (hit[k] ? "" : " miss");
          z.textContent = ch;
          r.appendChild(z);
        } else {
          r.append(ch);
        }
      });
      const wr = document.createElement("div");
      wr.className = "prompt";
      wr.style.cssText = "font-size:30px;margin:0";
      wr.appendChild(r);
      row.appendChild(wr);
      const t = document.createElement("div");
      t.className = "dtyped";
      t.textContent = "you typed: " + v;
      row.appendChild(t);
    } else {
      const t = document.createElement("div");
      t.className = "dtyped";
      t.textContent = "you typed: " + v;
      row.appendChild(t);
    }
    box.appendChild(row);
  });
  if (any) {
    f.appendChild(box);
  }
}

/* ================= pick the hanzi ================= */
const pickOn = () => $("pk").checked && !sess.sent && !sess.cl;

function pickOptions(c: Card) {
  const want = [...c.h].length;
  const sh = new Set([...c.h].filter(x => CJK.test(x)));
  const sc = (k: Card) => ([...k.h].length === want ? 2 : 0) + ([...k.h].some(x => sh.has(x)) ? 3 : 0) + (k.g && k.g === c.g ? 1 : 0) + Math.random() * 1.6;
  const opts = [c.h];
  for (const k of deck!.cards.filter(k => k.h && k.h !== c.h).map(k => ({ k, v: sc(k) })).sort((a, b) => b.v - a.v).map(x => x.k)) {
    if (opts.length >= 4) {
      break;
    }
    if (!opts.includes(k.h)) {
      opts.push(k.h);
    }
  }
  return tshuf(opts);
}

function addPick(w: HTMLElement, inp: HTMLInputElement, L: string[]) {
  inp.type = "hidden";
  const g = document.createElement("div");
  g.className = "pick";
  g.lang = "zh-TW";
  pickOptions(cur!.c).forEach((o, k) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "stg";
    b.style.setProperty("--i", k + 1);
    b.dataset.v = o;
    b.textContent = o;
    const n = document.createElement("small");
    n.textContent = String(k + 1);
    b.appendChild(n);
    b.onclick = () => {
      if (checked) {
        return;
      }
      inp.value = o;
      g.querySelectorAll("button").forEach(x => x.classList.toggle("on", x === b));
      if (L.length === 1) {
        act();
      } else {
        const nx = ins().find(i => i.type !== "hidden" && !i.value);
        if (nx) {
          nx.focus();
        }
      }
    };
    g.appendChild(b);
  });
  w.appendChild(g);
}
document.addEventListener("keydown", e => {
  if ($("quiz").classList.contains("hid") || checked || e.ctrlKey || e.metaKey || e.altKey) {
    return;
  }
  const a = document.activeElement as HTMLInputElement | null;
  if (a && a.tagName === "INPUT" && a.type === "text") {
    return;
  }
  const bs = [...document.querySelectorAll<HTMLElement>("#ansbox .pick button")];
  if (/^[1-4]$/.test(e.key) && bs[+e.key - 1]) {
    e.preventDefault();
    bs[+e.key - 1].click();
  }
});

function paintKbTip() {
  const L = [...sess.a];
  const need = (L.includes("h") || sess.cl) && !pickOn() && LS.get("kbTip", "0") !== "1";
  $("kbtip").classList.toggle("hid", !need);
}
$("kbok").onclick = () => {
  LS.set("kbTip", "1");
  $("kbtip").classList.add("hid");
  const i = ins().find(x => x.type !== "hidden");
  if (i) {
    i.focus();
  }
};
$("kbpick").onclick = () => {
  LS.set("kbTip", "1");
  LS.set("pk", "1");
  $("pk").checked = true;
  $("kbtip").classList.add("hid");
  if (cur && !checked && !sess.cl) {
    const v = buildInputs();
    const fi = v.find(i => i.type !== "hidden");
    if (fi) {
      fi.focus();
    }
  }
};

/* ================= practice modes ================= */

function practise(id: "ao" | "sm" | "cl") {
  const el = $(id);
  const was = el.checked;
  el.checked = true;
  try {
    start();
  }
  finally {
    el.checked = was;
    LS.set("ao", "0");
    LS.set("sm", "0");
    LS.set("cl", "0");
  }
}
$("plis").onclick = () => practise("ao");

/* Flashcards: the usual reviews and new words for this book, as flip cards (words only, never sentences or fill-the-blank) */
$("pfc").onclick = () => {
  const sv = { sm: $("sm").checked, cl: $("cl").checked };
  $("sm").checked = false;
  $("cl").checked = false;
  fcStart = true;
  try {
    start();
  }
  finally {
    fcStart = false;
    $("sm").checked = sv.sm;
    $("cl").checked = sv.cl;
  }
};
$("psen").onclick = () => practise("sm");
$("pclz").onclick = () => practise("cl");
["ao", "sm", "cl"].forEach(k => LS.set(k, "0"));

/* ================= note + stroke order drawer ================= */
let noteT = 0;
/* the card the drawer is about: the one on screen, or an earlier one while looking back (Back) */
let moreCard: Item | null = null;

function paintMore(show: boolean, card?: Item | null) {
  wrStep = null;
  const m = $("more");
  moreCard = card || cur;
  const c = moreCard && moreCard.c;
  if (!show || !c || sess.sent) {
    m.classList.add("hid");
    m.open = false;
    hwClose();
    return;
  }
  m.open = false;
  hwClose();
  m.classList.remove("hid");
  moreStrokes(true);
  const u = (prog!.u || {})[moreCard!.i];
  $("mnote").value = u && u.t || "";
  $("mnst").textContent = "";
  paintLookup(c);
}

/* stroke order lives in one place: in the drawer, or in the "Draw it" pad while that is showing (on = in the drawer) */
function moreStrokes(on: boolean) {
  const c = moreCard && moreCard.c;
  const hz = !!c && CJK.test(c.h);
  const here = on && hz;
  $("hwbox").classList.toggle("hid", !here);
  $("morel").textContent = here ? "Note, strokes and dictionaries" : hz ? "Note and dictionaries" : "Note";
  if (!here) {
    hwClose();
  }
}

/* links to outside dictionaries for the word on the card */

function paintLookup(c: Card) {
  const w = String(c.h || "").split(/[/／（(,，;；、]/)[0].replace(/[＿\s]/g, "").trim();
  const k = $("lk");
  k.textContent = "";
  const has = CJK.test(w);
  $("lkbox").classList.toggle("hid", !has);
  if (!has) {
    return;
  }
  const q = encodeURIComponent(w);
  const mob = /Android|iPhone|iPad/i.test(navigator.userAgent);
  ([["析", "HanziCraft", "https://hanzicraft.com/character/" + q], mob && ["典", "Pleco", "plecoapi://x-callback-url/s?q=" + q], ["辭", "MDBG", "https://www.mdbg.net/chinese/dictionary?page=worddict&wdrst=1&wdqb=" + q], ["萌", "MoeDict", "https://www.moedict.tw/" + q]]
    .filter(Boolean) as string[][]).forEach(([z, n, u]) => {
    const a = document.createElement("a");
    a.href = u;
    a.target = "_blank";
    a.rel = "noopener";
    a.innerHTML = '<span class="zi" lang="zh-TW" aria-hidden="true">' + z + '</span>';
    a.append(n);
    k.append(a);
  });
}

/* "Write new words by hand": after a new word is answered, the drawer opens on a stroke quiz, one character after another.
   A right answer written with many slips is marked as needing a hint, so it comes back tomorrow. */
/* n characters to write, i the one being written, m slips so far */
let wrStep: { n: number; i: number; m: number; L: LastRec } | null = null;

function startWrite() {
  const L = lastRec;
  const c = cur && cur.c;
  if (!$("wr").checked || !L || !L.first || (JSON.parse(L.prev || "null") as Rec | null)?.s || sess.sent || sess.cl || !c || !CJK.test(c.h)) {
    return false;
  }
  const m = $("more");
  moreStrokes(true);
  wrStep = { n: [...c.h].filter(x => CJK.test(x)).length, i: 0, m: 0, L };
  m.open = true;
  $("hwm").textContent = "Write it: draw the strokes in order.";
  setTimeout(() => m.scrollIntoView({ block: "start", behavior: lessMotion() ? "auto" : "smooth" }), 260);
  return true;
}

function wrNext(s: StrokeQuizInfo) {
  const W = wrStep!;
  W.m += s.totalMistakes;
  W.i++;
  if (W.i < W.n) {
    setTimeout(() => {
      if (wrStep === W) {
        hwShow(W.i, "q");
      }
    }, 700);
    return;
  }
  wrStep = null;
  const poor = W.m > 2 * W.n;
  const L = W.L;
  $("hwm").textContent = poor ? "Written, with " + W.m + " slips. This word comes back tomorrow." : "Written ✓";
  sfx(poor ? "almost" : "right");
  if (poor && L === lastRec && L.r === "ok" && !L.h && !L.undone && !sess.cl) {
    regradeHint(L).catch(saveFail);
  }
  $("go").focus();
}

async function regradeHint(L: LastRec) {
  const was = await L.p;
  const R = MP(prog!, L.m);
  if (L.prev && L.prev !== "null") {
    R[L.card.i] = JSON.parse(L.prev);
  } else {
    delete R[L.card.i];
  }
  await logBump(today(), 0, -1, true);
  L.h = true;
  right = Math.max(0, right - 1);
  missed.push({ i: L.card.i, c: L.card.c });
  L.p = record(L.card.i, L.m, true, true, true, false, was);
  await L.p;
  paintScore();
}
$("more").addEventListener("toggle", () => {
  clearTimeout(autoT);
  if ($("more").open && moreCard && CJK.test(moreCard.c.h) && !$("hwbox").classList.contains("hid")) {
    openHW(moreCard.c, wrStep ? "q" : undefined);
  } else {
    hwClose();
  }
});
$("more").addEventListener("pointerdown", () => clearTimeout(autoT));
$("mnote").addEventListener("keydown", e => e.stopPropagation());
$("mnote").addEventListener("input", () => {
  clearTimeout(noteT);
  const i = moreCard!.i;
  const v = $("mnote").value;
  $("mnst").textContent = "…";
  noteT = setTimeout(async () => {
    (prog!.u || (prog!.u = {}))[i] = { t: v.trim(), at: Date.now() };
    LS.set("lastEdit", String(Date.now()));
    try {
      $("mnst").textContent = await dbKeep("prog", prog!) ? "Saved" : "Not saved yet";
    }
    catch (e) {
      $("mnst").textContent = "Couldn’t save";
    }
  }, 500);
});

/* ================= auto-advance, keyboard ================= */
let autoT = 0;
$("fb").addEventListener("pointerdown", () => clearTimeout(autoT));
$("ansbox").addEventListener("pointerdown", () => clearTimeout(autoT));
if (window.visualViewport) {
  const vv = visualViewport!;
  const fit = () => {
    const kb = Math.max(0, innerHeight - vv.height - vv.offsetTop);
    document.documentElement.style.setProperty("--kb", kb > 80 ? kb + "px" : "0px");
    // train.ts may not be in yet: the window can change size while the app loads
    if (typeof carKb === "function") {
      carKb(kb > 80);
    }
    if (kb > 80 && !$("quiz").classList.contains("hid")) {
      const g = $("go");
      if (g) {
        g.scrollIntoView({ block: "nearest" });
      }
    }
  };
  vv.addEventListener("resize", fit);
}
