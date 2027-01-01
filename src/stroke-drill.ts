/* Zhàntái · Writing (stroke mode, filbert's pick, 2027-01-01): a word's meaning and pinyin, and you write its characters by
   hand. A character that is new to your hand is watched, traced, then written from memory; one you wrote from memory before is
   only written from memory. hanzi-writer checks each stroke, with the stroke data saved with the book (drawData in draw.ts).
   Practise can ask any words, learned or not (any).
   A drill of its own: an answer counts for the day, as in the tone drill, but no card's review date moves. */

/** words in one drill */
const SK_N = 10;
/** of those, at most this many with a character still to trace, while there are others to keep fresh */
const SK_NEW = 7;
/** misses on one stroke before it is shown: that character is traced again next time */
const SK_MISS = 3;

/** a word to write: i its card's index, chars its characters */
interface SkWord {
  c: Card;
  i: number;
  chars: string[];
}
type SkStep = "watch" | "trace" | "mem";
/** a drill under way: k words behind, ok written without help, skip skipped; n the character, slip: this word needed help */
interface SkDrill {
  /** of any words picked, not only learned ones */
  any: boolean;
  qs: SkWord[];
  k: number;
  ok: number;
  skip: number;
  missed: SkWord[];
  n: number;
  step: SkStep;
  slip: boolean;
  /** the stroke to draw next, and whether this character needed help */
  at: number;
  help: boolean;
  data: { ch: string; data: unknown }[];
  w: HanziWriterChar | null;
  t: number;
  was?: { c: Card; mark: InkMark | null };
}
let sk: SkDrill | null = null;
/** a part of the word on screen, drawn by skWord */
const skEl = (id: "skpad" | "skst" | "skc" | "skm" | "skh") => document.getElementById(id) as HTMLButtonElement;
/** the drill's number, so that the train knows a new one */
let skRide = 0;

/** every character written here or on another device of the account: when last, in ms. Below 0: it needed help then, so it is
    traced again. Synced a row a character, the latest wins (cloud.ts) */
function skGot(): Record<string, number> {
  const o = lsMap("skOk") as Record<string, number>;
  // the first day of this drill (2027-01-01) kept whole days
  return Object.fromEntries(Object.entries(o).map(([ch, t]) => [ch, t > 0 && t < 1e6 ? t * DAY : t]));
}
/** the characters to ask from memory only */
const skKnown = (): Record<string, number> => Object.fromEntries(Object.entries(skGot()).filter(x => x[1] > 0));
function skKeep(ch: string, good: boolean) {
  const t = Date.now();
  skTake(ch, good, t);
  LS.set("lastEdit", String(t));
}
/** how a character was written at t, here, on another device or in a backup file; says whether that is news */
function skTake(ch: string, good: boolean, t: number): boolean {
  const o = skGot();
  if ([...ch].length !== 1 || !CJK.test(ch) || !(t > 0) || t < Math.abs(o[ch] || 0)) {
    return false;
  }
  const was = o[ch];
  o[ch] = good ? t : -t;
  LS.set("skOk", JSON.stringify(o));
  return was !== o[ch];
}

/** of these cards, the words that can be written, each once; people's names are left out */
function skWords(cs: [c: Card | undefined, i: number][]): SkWord[] {
  const seen_ = new Set<string>();
  const out: SkWord[] = [];
  for (const [c, i] of cs) {
    const chars = drawChars(c?.h);
    const w = chars.join("");
    if (c && !c.nm && w && chars.length <= DRAW_MAX && !seen_.has(w)) {
      seen_.add(w);
      out.push({ c, i, chars });
    }
  }
  return out;
}
/** the words learned so far: met in a lesson, or answered in any kind of question but sentences */
function skPool(d: Deck, p: Prog): SkWord[] {
  const Rs = [p.c || {}, ...Object.entries(p.m || {}).filter(([m]) => !m.startsWith("s:")).map(x => x[1])];
  return skWords(Rs.flatMap(R => Object.keys(R).filter(k => R[k as unknown as number]).map((k): [Card | undefined, number] => [d.cards[+k], +k])));
}
/** the words of one drill: some with characters still to trace, and the ones written longest ago */
function skPick(pool: SkWord[]): SkWord[] {
  const known = skKnown();
  const all = tshuf(pool);
  const fresh = all.filter(x => x.chars.some(ch => !(ch in known)));
  const old = all.filter(x => x.chars.every(ch => ch in known));
  const last = (x: SkWord) => Math.min(...x.chars.map(ch => known[ch]));
  old.sort((a, b) => last(a) - last(b));
  const n = Math.min(fresh.length, Math.max(SK_NEW, SK_N - old.length));
  return tshuf([...fresh.slice(0, n), ...old.slice(0, SK_N - n)]);
}

/** any: these words (their places in the book), learned or not */
async function skStart(any?: number[]) {
  const d = deck!;
  // from the book, or Again at a drill's end
  const from = cur_();
  const pool = any ? skWords(any.map(i => [d.cards[i], i])) : skPool(d, prog!);
  if (!pool.length) {
    void uiAlert(any ? "Nothing to write here" : "No words to write yet", any ? "These words have no characters to write. Pick another lesson." : "Writing uses words you have already learned. Finish a lesson’s words first, then come back.");
    return;
  }
  try {
    await need("strokes");
  }
  catch (e) {
    void uiAlert("Can’t start writing", "The stroke checker needs one online load first.");
    return;
  }
  // a word whose book was added without stroke data can't be checked
  const qs: SkWord[] = [];
  let left = pool;
  while (qs.length < SK_N && left.length) {
    const some = skPick(left);
    for (const x of some) {
      if (qs.length < SK_N && (await drawData(x.chars)).length) {
        qs.push(x);
      }
    }
    left = left.filter(x => !some.includes(x));
  }
  if (deck?.id !== d.id || cur_() !== from) {
    return;
  }
  if (!qs.length) {
    void uiAlert("No stroke data", "This book was added without its strokes. Add the book again to get them.");
    return;
  }
  skStop();
  sk = { any: !!any, qs, k: 0, ok: 0, skip: 0, missed: [], n: 0, step: "mem", slip: false, at: 0, help: false, data: [], w: null, t: 0 };
  skRide++;
  lineRidden(d.id);
  show_("sk");
  void skWord();
}

/** stops what the pad is doing */
function skStop() {
  if (!sk) {
    return;
  }
  clearTimeout(sk.t);
  try {
    sk.w?.cancelQuiz();
  }
  catch (e) {
  }
  sk.w = null;
}

/** the word before, in the strip (as in the tone drill) */
function skStrip(): HTMLElement {
  const w = sk!.was;
  if (!w) {
    return lsEl("div", "wp-s", lsEl("span", "", `${plural(sk!.qs.length, "word")}${sk!.any ? "" : " you have learned"}. Your reviews stay as they are.`));
  }
  const e = lsEl("div", "wp-s in" + (w.mark ? " on" : ""), ...(w.mark ? [inkMark(w.mark, true)] : []), wordB(w.c.h), pyNode(pyMain(pyOf(w.c))), lsEl("span", "wp-en", w.c.e || ""), lsEl("em", "", w.mark ? `${sk!.ok} right` : "again soon"));
  e.setAttribute("role", "status");
  return e;
}

/** the next word: what it means and how it is said, over an empty square */
async function skWord() {
  const s = sk!;
  if (s.k >= s.qs.length) {
    skFinish();
    return;
  }
  const q = s.qs[s.k];
  s.data = await drawData(q.chars);
  if (sk !== s || s.qs[s.k] !== q) {
    return;
  }
  sfx("deal");
  s.slip = false;
  $("skleft").textContent = `${s.k + 1} / ${s.qs.length}`;
  carSegs($("sksg"), s.k + 1, s.qs.length);
  carIn("skcar");
  carSet({ key: "k" + skRide, to: "", from: "", gone: s.k, left: s.qs.length - s.k, red: "寫字", big: "寫一寫", small: "Writing", zh: "", en: "" });
  const ask = lsEl("div", "wp-q", lsEl("p", "wp-e", q.c.e), lsEl("p", "ls-mean sk-py", pyNode(pyMain(pyOf(q.c))), q.c.a ? askBtn("ls-snd", "volume", "Hear the word", () => void askPlay(q.c)) : ""));
  const pad = lsEl("div", "sk-b");
  pad.id = "skpad";
  const chars = lsEl("div", "sk-c");
  chars.id = "skc";
  chars.classList.toggle("hid", q.chars.length < 2);
  const steps = lsEl("div", "sk-st");
  steps.id = "skst";
  const msg = lsEl("p", "sk-m");
  msg.id = "skm";
  msg.setAttribute("role", "status");
  const hint = lsBtn("ob", "Hint", skHint);
  hint.id = "skh";
  const skip = lsBtn("ls-tx-b", "Skip this word", () => skDone(true));
  skip.id = "sksk";
  $("skask").replaceChildren(skStrip(), ask, lsEl("div", "sk-w", chars, steps, pad, msg), lsEl("div", "wp-f", hint, skip));
  $("skask").focus({ preventScroll: true });
  void afterSfx().then(() => {
    if (sk === s && s.qs[s.k] === q) {
      void askPlay(q.c);
    }
  });
  skChar(0);
}

function skChar(n: number) {
  const s = sk!;
  s.n = n;
  s.help = false;
  skGo(s.data[n].ch in skKnown() ? "mem" : lessMotion() ? "trace" : "watch");
}

const SK_SAYS: Record<SkStep, string> = { watch: "Watch the order.", trace: "Trace it.", mem: "Write it from memory." };
const skSay = (t: string) => {
  skEl("skm").textContent = t;
};
/** one step of one character, on a clean pad */
function skGo(step: SkStep) {
  const s = sk!;
  skStop();
  const fresh = !(s.data[s.n].ch in skKnown());
  s.step = step;
  s.at = 0;
  skPaint(fresh);
  skSay(SK_SAYS[step]);
  const pad = skEl("skpad");
  pad.textContent = "";
  const px = Math.floor(pad.clientWidth);
  const x = s.data[s.n];
  const w = s.w = HanziWriter.create(pad, x.ch, { width: px, height: px, padding: Math.round(px * .07), showCharacter: false, showOutline: step !== "mem", showHintAfterMisses: SK_MISS,
    strokeColor: cv("--ink"), outlineColor: cv("--rule"), drawingColor: cv("--ac"), highlightColor: cv("--ok"), drawingWidth: 8,
    strokeAnimationSpeed: 1.2, delayBetweenStrokes: 200, charDataLoader: (_, ok) => ok(x.data) });
  const on = () => sk === s && s.w === w;
  if (step === "watch") {
    s.t = setTimeout(() => {
      if (on()) {
        w.animateCharacter({ onComplete: () => {
          if (on()) {
            s.t = setTimeout(() => on() && skGo("trace"), 500);
          }
        } });
      }
    }, 300);
    return;
  }
  w.quiz({
    onMistake: q => {
      if (!on()) {
        return;
      }
      const shown = q.mistakesOnStroke >= SK_MISS;
      if (shown && step === "mem") {
        s.help = true;
      }
      skSay(shown ? "Follow the green stroke." : "Not quite, try that stroke again.");
    },
    onCorrectStroke: q => {
      if (on()) {
        s.at = q.strokeNum + 1;
        skSay(q.strokesRemaining ? plural(q.strokesRemaining, "stroke") + " left." : "");
      }
    },
    onComplete: () => {
      if (on()) {
        skEl("skh").disabled = true;
        s.t = setTimeout(() => on() && skNext(), 600);
      }
    },
  });
}
/** the steps of this character, and the word's characters: the ones written show, the others are empty squares */
function skPaint(fresh: boolean) {
  const s = sk!;
  const steps: [SkStep, string][] = lessMotion() ? [["trace", "Trace"], ["mem", "Memory"]] : [["watch", "Watch"], ["trace", "Trace"], ["mem", "Memory"]];
  const at = steps.findIndex(x => x[0] === s.step);
  skEl("skst").replaceChildren(...(fresh ? steps : steps.slice(-1)).map(([k, t], i) => {
    const e = lsEl("span", k === s.step ? "on" : i < at ? "dn" : "", t);
    if (k === s.step) {
      e.setAttribute("aria-current", "step");
    } else if (fresh && i < at) {
      e.insertAdjacentHTML("afterbegin", ic("check"));
    }
    return e;
  }));
  skEl("skc").replaceChildren(...s.data.map((x, i) => {
    const e = lsEl("span", i === s.n ? "on" : "", i < s.n ? x.ch : "");
    e.lang = "zh-TW";
    return e;
  }));
  skEl("skc").setAttribute("aria-label", `Character ${s.n + 1} of ${s.data.length}`);
  const h = skEl("skh");
  h.disabled = false;
  h.textContent = s.step === "watch" ? "Trace it now" : "Hint";
}

/** shows the stroke to draw next; on the watching step, goes on to tracing */
function skHint() {
  const s = sk!;
  if (s.step === "watch") {
    skGo("trace");
    return;
  }
  if (s.step === "mem") {
    s.help = true;
  }
  s.w?.highlightStroke(s.at);
  skSay("Follow the green stroke.");
}

/** a character is drawn: its next step, the next character, or the word is done */
function skNext() {
  const s = sk!;
  if (s.step === "trace") {
    skGo("mem");
    return;
  }
  skKeep(s.data[s.n].ch, !s.help);
  s.slip ||= s.help;
  if (s.n < s.data.length - 1) {
    skChar(s.n + 1);
    return;
  }
  skDone(false);
}

function skDone(skipped: boolean) {
  const s = sk!;
  const q = s.qs[s.k];
  skStop();
  s.k++;
  const good = !skipped && !s.slip;
  if (skipped) {
    s.skip++;
  } else {
    sfx(good ? "right" : "almost");
    if (good) {
      s.ok++;
      buzz(12);
    } else {
      s.missed.push(q);
    }
    s.was = { c: q.c, mark: good ? inkPick(INK_OK) : null };
    void logBump(today(), 1, good ? 1 : 0).then(() => LS.set("lastEdit", String(Date.now()))).catch(saveFail);
  }
  void skWord();
}

function skFinish() {
  const s = sk!;
  skStop();
  sk = null;
  chain = [];
  const done = s.qs.length - s.skip;
  const note = s.skip ? plural(s.skip, "word") + " skipped" : s.missed.length ? "You’ll trace the ones that needed help again" : "All from memory";
  void finishSession({ right: s.ok, total: done, missed: s.missed.map(q => ({ i: q.i, c: q.c })), kind: "write", title: "Writing\n" + note });
}
$("skq").onclick = () => {
  skStop();
  aud.pause();
  sk = null;
  if (fromPrac) {
    backFromSession();
    return;
  }
  void openDeck(deck!.id, true);
};
document.addEventListener("keydown", e => {
  if (!sk || $("sk").classList.contains("hid") || e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).closest("button")) {
    return;
  }
  if (e.key === " " || e.key === "r") {
    e.preventDefault();
    const q = sk.qs[sk.k];
    if (q) {
      void askPlay(q.c);
    }
  } else if (e.key === "h" && !skEl("skh").disabled) {
    e.preventDefault();
    skHint();
  }
});
