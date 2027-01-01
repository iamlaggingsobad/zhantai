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
  /** the word before, and its stamp when it was right */
  was?: { c: Card; mark: InkMark | null };
  /** when the word came up */
  t?: number;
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

/* o: a short drill for setting up: n questions from lesson g, its shortest words. first: cards (by index) that come before all others,
   the ones just missed for their tones. only: the cards met, when there are enough of them. False when the book hasn't enough audio */
function tnStart(o?: { n: number; g: string; then: () => void }, first: number[] = [], only?: Set<number>) {
  const all = deck!.cards.map((c, i) => ({ c, i, w: tnWord(c) })).filter(x => x.w) as TnQ[];
  const met = only ? all.filter(x => only.has(x.i)) : [];
  const pool = met.length < 4 ? all : met;
  if (o) {
    const near = pool.filter(x => x.c.g === o.g);
    const from = (near.length >= Math.max(4, o.n) ? near : pool).filter(x => x.w.every(y => y.t > 0));
    if (from.length < Math.max(4, o.n)) {
      return false;
    }
    const qs = tshuf(from).sort((a, b) => a.w.length - b.w.length).slice(0, o.n);
    tn = { pool, qs, k: 0, ok: 0, conf: {}, missed: [], answered: true, then: o.then };
    tnRide++;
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
    // on the schedule the book's reviews are kept on, which need not be the writing one (askMain)
    const r = getRec(prog!, rideMode(deck!), x.i) || getRec(prog!, "h", x.i) || {} as Partial<Rec>;
    return (r.tw || 0) * 3 + (r.w || 0) + (x.w.some(y => TC.has(y.t)) ? 2 : 0);
  };
  const qs = tshuf(pool).sort((a, b) => +(hard(b) > 0) - +(hard(a) > 0) + (Math.random() - .5) * .6).sort((a, b) => +first.includes(b.i) - +first.includes(a.i)).slice(0, 15);
  tn = { pool, qs, k: 0, ok: 0, conf: {}, missed: [], answered: true };
  tnRide++;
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

/** the drill's header (train.ts): the train rolls on with every word */
let tnRide = 0;
function tnHead() {
  const { k, qs } = tn!;
  $("tleft").textContent = `${Math.min(k + 1, qs.length)} / ${qs.length}`;
  carSegs($("tnsg"), Math.min(k + 1, qs.length), qs.length);
  carIn("tncar");
  carSet({ key: "t" + tnRide, to: "", from: "", gone: k, left: qs.length - k, red: "聲調", big: "聽一聽", small: "Tone drill", zh: "", en: "" });
}
const tnPits = (w: Syl[]) => {
  const e = lsEl("span", "wp-pit");
  e.innerHTML = w.map(x => pitchSvg(x.t)).join("");
  e.setAttribute("aria-hidden", "true");
  return e;
};
/** the word before, in the strip */
function tnStrip(slide: boolean): HTMLElement {
  const w = tn!.was;
  if (!w) {
    return lsEl("div", "wp-s", lsEl("span", "", tn!.then ? `${plural(tn!.qs.length, "short word")} from your first lesson.` : `${plural(tn!.qs.length, "word")} from your lessons. The tones you mix up come first.`));
  }
  const e = lsEl("div", "wp-s" + (w.mark ? " on" : "") + (slide ? " in" : ""), ...(w.mark ? [inkMark(w.mark, true, !slide)] : []), wordB(w.c.h), pyNode(pyMain(pyOf(w.c))), lsEl("span", "wp-en", w.c.e || ""), lsEl("em", "", w.mark ? `${tn!.ok} right` : "missed"));
  e.setAttribute("role", "status");
  return e;
}

function tnNext(slide = false) {
  if (tn!.k >= tn!.qs.length) {
    return tnFinish();
  }
  sfx("deal");
  const q = tn!.cur = tn!.qs[tn!.k];
  tn!.answered = false;
  tn!.opts = tnOptions(q, tn!.pool);
  tn!.t = performance.now();
  const slow = lsBtn("wp-half", "½×", () => void tnPlay(SLOW));
  slow.id = "tslow";
  slow.setAttribute("aria-label", "Slowly");
  const again = askBtn("ls-rd big", "volume", "Hear it again", () => void tnPlay(1));
  again.id = "tplay";
  const keys = lsEl("div", "wp-k wp-tn", ...tn!.opts.map((o, i) => {
    const b = lsBtn("ls-op", "", () => {
      // a second tap meant for the word before must not answer this one
      if (performance.now() - tn!.t! > 220) {
        void tnAnswer(i);
      }
    });
    b.append(pyNode(wordText(o.w)), tnPits(o.w), lsEl("kbd", "", String(i + 1)));
    return b;
  }));
  keys.id = "topts";
  $("tnask").dataset.k = "t";
  $("tnask").replaceChildren(tnStrip(slide), lsEl("div", "wp-q", lsEl("p", "wp-cap", "Which tones do you hear?"), lsEl("div", "wp-hear", again, slow)), keys, lsEl("div", "wp-f"));
  $("tnask").focus({ preventScroll: true });
  tnHead();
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
  sfx(good ? "right" : "wrong", good ? .3 : 0);
  tn!.k++;
  if (good) {
    tn!.ok++;
  } else {
    tn!.missed.push(q);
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
  tn!.was = { c: q.c, mark: good ? inkPick(INK_OK) : null };
  const saved = logBump(today(), 1, good ? 1 : 0).then(() => LS.set("lastEdit", String(Date.now())));
  if (good) {
    buzz(12);
    tnNext(true);
  } else {
    tnNo(q, o);
  }
  await saved;
}
/** a miss: what was said beside what was picked, and which tones differ */
function tnNo(q: TnQ, o: TnOpt) {
  const box = $("tnask");
  const { mark, says } = inkAnswer(false, false);
  const side = (name: string, w: Syl[], c: Card | undefined, yours: boolean) => lsEl("div", yours ? "yo" : "", lsEl("span", "wp-l", name), lsEl("p", "wp-py", pyNode(wordText(w))), tnPits(w),
    lsEl("small", "", ...(c ? [lsZhText(c.h), " " + c.e] : ["Not a word in your books"])), c ? askSnd(c, "ls-snd") : "");
  const why = q.w.flatMap((x, i) => x.t === o.w[i].t ? [] : [[lsEl("b", "", sylMark(x.b, x.t)), ` ${ASK_TONE[x.t % 5]}, `, lsEl("b", "", sylMark(o.w[i].b, o.w[i].t)), " " + ASK_TONE[o.w[i].t % 5]]]);
  const go = lsBtn("btn", tn!.k < tn!.qs.length ? "Got it" : tn!.then ? "On to your first " + (obLesson() ? "lesson" : "ride") : "Finish", () => tnNext());
  go.id = "tnext";
  const panel = lsEl("div", "wp-n", lsEl("div", "ls-bh", mark, lsEl("div", "ls-bt", lsEl("h3", "", "Not yet"), says)),
    lsEl("div", "wp-c", side("Answer", q.w, q.c, false), side("You picked", o.w, o.real, true)),
    lsEl("p", "ls-why", ...why.flatMap((x, i) => i ? ["; ", ...x] : x), "."), go);
  panel.setAttribute("role", "status");
  box.dataset.k = "no";
  box.querySelector(".wp-q")!.replaceChildren(lsEl("p", "wp-cap", "You heard"), askHero(q.c, true), lsEl("p", "wp-m", q.c.e));
  box.querySelector(".wp-k")!.remove();
  box.querySelector(".wp-f")!.replaceWith(panel);
  go.focus({ preventScroll: true });
  void tnPlay(1);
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
$("tq").onclick = () => {
  if (tnThen()) {
    return;
  }
  aud.pause();
  tn = null;
  if (fromHome || fromPrac) {
    // from the end of Home's ride, or Practise
    backFromSession();
    return;
  }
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
  } else if (e.key === "Enter" && tn.answered && (e.target as HTMLElement).id !== "tnext") {
    e.preventDefault();
    tnNext();
  } else if (e.key === " " || e.key === "r") {
    e.preventDefault();
    void tnPlay(e.shiftKey ? SLOW : 1);
  }
});
