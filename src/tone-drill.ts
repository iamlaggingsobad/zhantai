/* LearnTW · Tone ear drill */

/* ---------- tone ear drill: hear a word, pick the pinyin with the right tones ---------- */
const TONEMK = { a: "āáǎà", e: "ēéěè", i: "īíǐì", o: "ōóǒò", u: "ūúǔù", v: "ǖǘǚǜ" };
const tshuf = <T,>(a: T[]): T[] => {
  a = a.slice();
  for (let i = a.length; i > 1;) {
    const j = Math.random() * i | 0;
    i--;
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

/** a pinyin syllable: b its letters (ü as v), t its tone (0 neutral) */
interface Syl {
  b: string;
  t: number;
}

/** a card the tone drill can ask: i its index, w its syllables */
interface TnQ {
  c: Card;
  i: number;
  w: Syl[];
}

/** a choice: ok the right one; real the card these tones belong to, when they are a real word */
interface TnOpt {
  w: Syl[];
  ok: boolean;
  real?: Card;
}

/** a tone drill under way: k questions asked, ok right, conf the mix-ups ("3→2" → count) */
interface ToneDrill {
  pool: TnQ[];
  qs: TnQ[];
  k: number;
  ok: number;
  conf: Record<string, number>;
  missed: TnQ[];
  answered: boolean;
  /** a short drill inside something else (setting up): what comes after it, in place of the finish screen */
  then?: () => void;
  cur?: TnQ;
  opts?: TnOpt[];
}

function sylParse(s: string): Syl | null {
  s = s.trim().toLowerCase().replace(/ü/g, "v").replace(/u:/g, "v");
  let b = "";
  let t = 0;
  let tc = 0;
  for (const ch of s) {
    if (M[ch]) {
      b += M[ch][0];
      t = +M[ch][1] || 0;
      tc++;
    } else if (/[1-5]/.test(ch)) {
      t = ch === "5" ? 0 : +ch;
      tc++;
    } else if (/[a-z]/.test(ch)) {
      b += ch;
    } else {
      return null;
    }
  }
  return tc <= 1 && /^[a-z]+$/.test(b) && /[aeiouv]/.test(b) ? { b, t } : null;
}

function sylMark(b: string, t: number) {
  if (!t) {
    return b.replace(/v/g, "ü");
  }
  const k = b.includes("a") ? b.indexOf("a") : b.includes("e") ? b.indexOf("e") : b.includes("ou") ? b.indexOf("o") : Math.max(...[..."aeiouv"].map(v => b.lastIndexOf(v)));
  return b.slice(0, k).replace(/v/g, "ü") + TONEMK[b[k] as keyof typeof TONEMK][t - 1] + b.slice(k + 1).replace(/v/g, "ü");
}
const wordText = (w: Syl[]) => w.map(x => sylMark(x.b, x.t)).join(" ");
const tKey = (w: Syl[]) => w.map(x => x.t).join("");
const bKey = (w: Syl[]) => w.map(x => x.b).join("|");

function tnWord(c: Card) {
  if (!c.a || !c.p || !c.h) {
    return null;
  }
  const h = [...c.h].filter(x => CJK.test(x)).length;
  const sy = c.p.trim().split(/[\s'’\-·,]+/).filter(Boolean);
  if (!h || h > 4 || sy.length !== h) {
    return null;
  }
  const w = sy.map(sylParse);
  return w.every(Boolean) ? w as Syl[] : null;
}

function tnOptions(q: TnQ, pool: TnQ[]) {
  const right = q.w;
  const key = tKey(right);
  const seen = new Set([key]);
  const opts: TnOpt[] = [{ w: right, ok: true }];
  for (const o of tshuf(pool)) {
    if (opts.length >= 4) {
      break;
    }
    if (o.i === q.i || bKey(o.w) !== bKey(right) || seen.has(tKey(o.w))) {
      continue;
    }
    seen.add(tKey(o.w));
    opts.push({ w: o.w, ok: false, real: o.c });
  }
  for (let g = 0; opts.length < 4 && g < 60; g++) {
    const w = right.map(x => ({ ...x }));
    const n = 1 + (g > 12 && w.length > 1 && Math.random() < .5 ? 1 : 0);
    for (const k of tshuf(w.map((_, i) => i)).slice(0, n)) {
      let t: number;
      do {
        t = 1 + (Math.random() * 4 | 0);
      } while (t === w[k].t);
      w[k].t = t;
    }
    if (!seen.has(tKey(w))) {
      seen.add(tKey(w));
      opts.push({ w, ok: false });
    }
  }
  return tshuf(opts);
}
let tn: ToneDrill | null = null;

/* o: a short drill for setting up: n questions from lesson g, its shortest words. False when the book hasn't enough audio */
function tnStart(o?: { n: number; g: string; then: () => void }) {
  const pool = deck!.cards.map((c, i) => ({ c, i, w: tnWord(c) })).filter(x => x.w) as TnQ[];
  if (o) {
    const near = pool.filter(x => x.c.g === o.g);
    const from = (near.length >= Math.max(4, o.n) ? near : pool).filter(x => x.w.every(y => y.t > 0));
    if (from.length < Math.max(4, o.n)) {
      return false;
    }
    const qs = tshuf(from).sort((a, b) => a.w.length - b.w.length).slice(0, o.n);
    tn = { pool, qs, k: 0, ok: 0, conf: {}, missed: [], answered: true, then: o.then };
    lineRidden(deck!.id);
    show_("tn");
    tnNext();
    return true;
  }
  if (pool.length < 4) {
    void uiAlert("Not enough audio", "The tone drill needs at least four cards with audio and pinyin.");
    return false;
  }
  const TC = toneConfTop();
  const hard = (x: TnQ) => {
    const r = getRec(prog!, "h", x.i) || {} as Partial<Rec>;
    return (r.tw || 0) * 3 + (r.w || 0) + (x.w.some(y => TC.has(y.t)) ? 2 : 0);
  };
  const qs = tshuf(pool).sort((a, b) => +(hard(b) > 0) - +(hard(a) > 0) + (Math.random() - .5) * .6).slice(0, 15);
  tn = { pool, qs, k: 0, ok: 0, conf: {}, missed: [], answered: true };
  lineRidden(deck!.id);
  show_("tn");
  tnNext();
  return true;
}
/* the short drill is over, or left early: on to what comes after it */
function tnThen() {
  const then = tn?.then;
  if (!then) {
    return false;
  }
  aud.pause();
  tn = null;
  then();
  return true;
}

function tnNext() {
  if (tn!.k >= tn!.qs.length) {
    return tnFinish();
  }
  {
    const sl = document.querySelector<HTMLElement>("#tn .slip")!;
    sl.classList.remove("deal");
    void sl.offsetWidth;
    sl.classList.add("deal");
    sfx("deal");
  }
  const q = tn!.cur = tn!.qs[tn!.k];
  tn!.answered = false;
  tn!.opts = tnOptions(q, tn!.pool);
  $("topts").innerHTML = "";
  tn!.opts.forEach((o, i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "topt";
    b.textContent = wordText(o.w);
    b.append(pitchRow(wordText(o.w)));
    b.dataset.i = String(i);
    const hint = document.createElement("small");
    hint.textContent = String(i + 1);
    b.appendChild(hint);
    b.onclick = () => tnAnswer(i);
    b.classList.add("stg");
    b.style.setProperty("--i", i);
    $("topts").appendChild(b);
  });
  $("tfb").className = "fb hid";
  $("tnext").classList.add("hid");
  $("tleft").textContent = (tn!.qs.length - tn!.k) + " left";
  $("tscore").textContent = tn!.ok + " / " + tn!.k + " right";
  $("tpb").style.width = (100 * tn!.k / tn!.qs.length) + "%";
  void tnPlay(1);
}

async function tnPlay(rate: number) {
  const q = tn && tn.cur;
  if (!q) {
    return;
  }
  try {
    const u = await getUrl(q.c.a!);
    if (!u) {
      return;
    }
    await afterSfx();
    if (!tn || tn.cur !== q) {
      return;
    }
    aud.pause();
    aud.src = u;
    aud.defaultPlaybackRate = rate;
    aud.playbackRate = rate;
    aud.preservesPitch = true;
    aud.webkitPreservesPitch = true;
    await aud.play();
  }
  catch (e) {
  }
}

async function tnAnswer(i: number) {
  if (tn!.answered) {
    return;
  }
  tn!.answered = true;
  const o = tn!.opts![i];
  const q = tn!.cur!;
  const good = o.ok;
  sfx(good ? "right" : "wrong");
  ([...$("topts").children] as HTMLButtonElement[]).forEach((b, j) => {
    b.disabled = true;
    if (tn!.opts![j].ok) {
      b.classList.add("ok");
      markOn(b, true);
    } else if (j === i) {
      b.classList.add("bad");
      markOn(b, false);
    }
  });
  tn!.k++;
  if (good) {
    tn!.ok++;
  } else {
    tn!.missed.push(q!);
    const a = tKey(q.w);
    const c = tKey(o.w);
    for (let k = 0; k < a.length; k++) {
      if (a[k] !== c[k]) {
        const key = a[k] + "→" + c[k];
        tn!.conf[key] = (tn!.conf[key] || 0) + 1;
        toneConfAdd(+a[k], +c[k]);
      }
    }
  }
  const f = $("tfb");
  f.className = "fb " + (good ? "ok" : "bad");
  f.textContent = "";
  const t = document.createElement("div");
  t.style.cssText = "font-weight:700;margin-bottom:4px";
  t.textContent = good ? "Right!" : "Not quite. It was:";
  f.appendChild(t);
  markOn(f, good);
  const hz = document.createElement("div");
  hz.style.fontSize = "30px";
  hz.style.lineHeight = "1.9";
  const rb = rubyNode(q.c.h, q.c.p);
  if (rb) {
    hz.appendChild(rb);
  } else {
    hz.textContent = q.c.h + "  " + q.c.p;
  }
  f.appendChild(hz);
  f.appendChild(pitchRow(q.c.p));
  if (q.c.e) {
    const e = document.createElement("div");
    e.style.cssText = "font-size:16px;color:var(--mut)";
    e.textContent = q.c.e;
    f.appendChild(e);
  }
  if (!good) {
    const r = tn!.opts![i].real;
    if (r) {
      const e = document.createElement("div");
      e.style.cssText = "font-size:14px;color:var(--mut);margin-top:6px";
      e.textContent = "You picked " + wordText(o.w) + (r.e ? "  ·  " + r.e : "");
      f.appendChild(e);
    }
  }
  $("tscore").textContent = tn!.ok + " / " + tn!.k + " right";
  $("tpb").style.width = (100 * tn!.k / tn!.qs.length) + "%";
  $("tnext").textContent = tn!.k >= tn!.qs.length ? (tn!.then ? "On to your first ride" : "Finish") : "Next";
  $("tnext").classList.remove("hid");
  $("tnext").focus();
  await logBump(today(), 1, good ? 1 : 0);
  LS.set("lastEdit", String(Date.now()));
}

function tnFinish() {
  if (tnThen()) {
    return;
  }
  const c = Object.entries(tn!.conf).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k, v]) => k.replace("→", " heard as ") + " (" + v + "×)").join("\n");
  const nm = (t: string) => t === "0" ? "neutral" : ["1st", "2nd", "3rd", "4th"][+t - 1] + " tone";
  const msg = "Tone drill" + (c ? "\nMost mixed up: " + Object.entries(tn!.conf).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k, v]) => {
    const [a, b] = k.split("→");
    return nm(a) + " heard as " + nm(b) + " (" + v + "×)";
  }).join(", ") : "\nNo tone mix-ups");
  chain = [];
  const t = tn!;
  tn = null;
  void finishSession({ right: t.ok, total: t.qs.length, missed: t.missed.map(q => ({ i: q.i, c: q.c })), kind: "tone", title: msg });
}
$("tone").onclick = () => void tnStart();
$("tplay").onclick = () => tnPlay(1);
$("tslow").onclick = () => tnPlay(SLOW);
$("tnext").onclick = () => tnNext();
$("tq").onclick = () => {
  if (tnThen()) {
    return;
  }
  aud.pause();
  tn = null;
  void openDeck(deck!.id, true);
};
document.addEventListener("keydown", e => {
  if ($("tn").classList.contains("hid") || !tn || e.ctrlKey || e.metaKey) {
    return;
  }
  if (/^[1-4]$/.test(e.key) && !tn.answered) {
    e.preventDefault();
    if (tn.opts![+e.key - 1]) {
      void tnAnswer(+e.key - 1);
    }
  } else if (e.key === "Enter" && tn.answered) {
    e.preventDefault();
    tnNext();
  } else if (e.key === " " || e.key === "r") {
    e.preventDefault();
    void tnPlay(e.shiftKey ? SLOW : 1);
  }
});
