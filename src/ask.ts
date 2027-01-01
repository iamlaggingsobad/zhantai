/* ---------- Reviews: the app picks the question ----------
   A word is first asked for its meaning, then by ear, then its pinyin with tones, then its characters; once it holds, the three
   harder ones take turns. How well a word is known picks its question; its one schedule stays in one place (askMain), so no date
   moves and nothing is learned four times over. Missed, it comes back three cards later with an easier question.
   ASK4 false: every review is asked in the one kind picked, on the screen own decks use, as before (filbert, 2026-12-30). */
const ASK4 = true;

/** meaning, listening, pinyin, writing (picked), writing typed, and who a name is (the books' people) */
type AskK = "m" | "l" | "p" | "w" | "t" | "n";
/** a question on screen, and after its answer what Back shows of it */
interface AskQ {
  k: AskK;
  /** what to pick from, the right one among them */
  o: Card[];
  /** tones: the letters were right, only the tones are missing; no: missed */
  st: "" | "tones" | "ok" | "no";
  /** picked instead of the right one */
  pick: Card | null;
  /** typed */
  val: string;
  /** another question than its turn: there is no listening today */
  off: boolean;
  /** missed before in this ride */
  again: boolean;
}
const ASK_SAYS: Record<AskK, string> = { m: "What does it mean?", l: "What do you hear?", p: "Pinyin with tones", w: "Which characters?", t: "Type the characters", n: "Who is this?" };
/** the review log's letter for it (db.ts) */
const ASK_LOG: Record<AskK, string> = { m: "e", l: "l", p: "p", w: "h", t: "h", n: "e" };
const ASK_EASIER: Record<AskK, AskK> = { m: "m", l: "m", p: "l", w: "p", t: "p", n: "n" };
const ASK_HARD: AskK[] = ["l", "p", "w"];
const ASK_TONE = ["is light", "stays high", "rises", "dips and rises", "falls"];

/** does the app pick the questions of this deck? The six books only; Change ride can hand the choice back */
const askOn = (d: Deck | null) => ASK4 && !!d && acicc(d) >= 0 && LS.get("ask4", "1") === "1";
/** no listening or speaking for the rest of the day ("Can’t listen now") */
const askHush = () => LS.get("hush", "") === today();

/* ---------- the one schedule ---------- */
/** a book's words keep one schedule: the kind of answer with the most answers in it, so it follows from the progress alone and is
    the same on every device. Answers only go to that one from now on, so it stays */
const askMain = new Map<string, string>();
function askLearn(p: Prog | null | undefined) {
  let best = "";
  let most = 0;
  for (const [m, R] of Object.entries(p?.m || {})) {
    const n = /^[hpe]{1,3}$/.test(m) ? Object.values(R).reduce((a, r) => a + (r.s || 0), 0) : 0;
    if (n > most || (n === most && n && m < best)) {
      [best, most] = [m, n];
    }
  }
  if (best) {
    askMain.set(p!.id, best);
  } else if (p) {
    askMain.delete(p.id);
  }
}

/* ---------- which question ---------- */
/** the meanings a card gives, to compare two of them */
const askGloss = (c: Card) => c.e.replace(/\([^)]*\)/g, " ").split(/[;,/]/).map(norm).filter(Boolean);
/** two words of the same letters and other tones (買, 賣) */
const askTwins = (a: Card, b: Card) => {
  const x = pin(a.p);
  const y = pin(b.p);
  return x.L === y.L && x.T !== y.T;
};
/** three words to pick instead of c: never one that means or sounds the same. The nearest first: for the ear the same letters with
    other tones, for the eye a shared character, then the same lesson and the same kind of word */
function askOthers(c: Card, k: AskK): Card[] {
  const mine = new Set(askGloss(c));
  const hz = new Set([...c.h].filter(x => CJK.test(x)));
  const ok = (x: Card) => x.h !== c.h && !!x.nm === !!c.nm && !!x.e && norm(x.p) !== norm(c.p) && !askGloss(x).some(g => mine.has(g)) && !altForms(x.h).some(h => altForms(c.h).includes(h));
  const near = (x: Card) => (x.g === c.g ? 3 : (x.g || "") > (c.g || "") ? -2 : 0) + (x.ps && x.ps === c.ps ? 3 : 0) + ([...x.h].length === [...c.h].length ? 1 : 0)
    + (k === "l" && askTwins(x, c) ? 9 : 0) + (k === "w" && [...x.h].some(z => hz.has(z)) ? 4 : 0) + Math.random() * 1.6;
  const out: Card[] = [];
  for (const { x } of deck!.cards.filter(ok).map(x => ({ x, v: near(x) })).sort((a, b) => b.v - a.v)) {
    if (out.length < 3 && !out.some(y => y.h === x.h || norm(y.e) === norm(x.e))) {
      out.push(x);
    }
  }
  return out;
}
/** the people of a book (people.ts), by its number: they come with its lessons, for who has those. Until they are here, or without
    them, a name is asked as before */
const askCast = new Map<number, Person[]>();
async function askMeet(d: Deck | null) {
  const n = d ? acicc(d) + 1 : 0;
  const s = bpVols()[`b${n}m`]?.sections[0];
  if (s && !askCast.has(n) && lsHas(`B${n}L${s.n}`)) {
    askCast.set(n, (JSON.parse(await (await lsPage(`b${n}m`, s.from)).text()) as Lesson).people || []);
  }
}
/** who a name's card is */
const askWho = (c: Card) => c.nm ? askCast.get(+(/^B(\d+)L/.exec(c.g || "")?.[1] || 0))?.find(p => p.zh === c.h || p.as.includes(c.h)) : undefined;
/** three other people to pick instead, each by their card */
function askFaces(c: Card, p: Person): Card[] {
  const of = new Map<Person, Card>();
  for (const x of deck!.cards) {
    const who = askWho(x);
    if (who && !of.has(who)) {
      of.set(who, x);
    }
  }
  return pplOthers([...of.keys()], p, c.g || "").map(x => of.get(x)!);
}
/** can this be asked of the card? A name has no meaning to ask: it is heard or spelled */
const askCan = (c: Card, k: AskK) => k === "l" ? !!c.a && !askHush() : k === "p" ? !!c.p : k === "m" ? !c.nm && !!c.e : !c.nm && !!c.p && CJK.test(c.h);
function askNew(it: Item): AskQ {
  const { c, i } = it;
  const who = askWho(c);
  const others = who ? askFaces(c, who) : [];
  if (others.length) {
    return { k: "n", o: lsMix([c, ...others]), st: "", pick: null, val: "", off: false, again: seen.has(i) };
  }
  const r = getRec(prog!, sess.mk || sess.a, i);
  const b = r?.b || 0;
  const turn: AskK = it.k || (b < 1 ? "m" : ASK_HARD[b < 4 ? b - 1 : r!.s % 3]);
  // the same word asked another way, when this way can't be had
  const k = [turn, ...(!c.nm ? ["m", "p", "l", "w"] : turn === "w" ? ["p", "l"] : ["l", "p"]) as AskK[]].find(x => askCan(c, x)) || "m";
  const o = k === "p" ? [] : lsMix([c, ...askOthers(c, k)]);
  return { k: o.length === 1 && c.p ? "p" : k, o, st: "", pick: null, val: "", off: turn === "l" && k !== "l" && askHush(), again: seen.has(i) };
}

/* ---------- on screen ---------- */
let ask: AskQ | null = null;
/** the word before, for the strip on top */
let askWas: { c: Card; ok: boolean; back: string; mark: InkMark | null } | null = null;
/** "No listening questions until tomorrow" shows with this question, with its Undo */
let askNote = false;

const askEl = <E extends HTMLElement = HTMLElement>(q: string) => document.querySelector<E>(q);
const askBtn = (cls: string, icon: string, name: string, f: () => void) => {
  const b = lsBtn(cls, "", f);
  b.innerHTML = ic(icon);
  b.setAttribute("aria-label", name);
  return b;
};
/** the word, its pinyin over it, or only its place kept */
function askHero(c: Card, on: boolean): HTMLElement {
  const h = lsEl("div", "ls-hero", ...lsOver(c.h, pyOf(c)));
  h.lang = "zh-TW";
  h.classList.toggle("s", [...c.h].length > 2);
  h.classList.toggle("long", [...c.h].length > 5);
  if (!on) {
    h.querySelectorAll(".ls-py").forEach(x => x.replaceChildren("\u00a0"));
  }
  return h;
}
const askSnd = (c: Card, cls = "ls-rd", did?: string) => askBtn(cls, "volume", "Hear " + c.h, () => void askPlay(c, 1, did));
/** says a card, also one that isn't the one asked */
async function askPlay(c: Card, rate = 1, did?: string) {
  const u = c.a ? await getUrl(c.a, did).catch(() => null) : null;
  if (u) {
    aud.src = u;
    aud.defaultPlaybackRate = aud.playbackRate = rate;
    aud.preservesPitch = true;
    await aud.play().catch(() => undefined);
  }
}

/** the next card (next() in quiz.ts) */
function askCard() {
  $("ansbox").textContent = "";
  if (sess.k === 1) {
    askWas = null;
  }
  ask = askNew(cur!);
  askNote = false;
  clearTimeout(autoT);
  askDraw(!!askWas);
  paintScore();
  paintUndo();
  paintBack();
  if (cur!.intro || ask.k === "l" || ask.k === "m" || ask.k === "n") {
    askSay(ask.k === "l" && !cur!.intro);
  }
  void guideAsk(!!askWas?.ok);
}
/** says the word by itself, unless that is switched off (must: it is the question) or can't be listened to today */
function askSay(must = false) {
  if (!askHush() && (must || $("ap").checked)) {
    void play();
  }
}

/** what a card's place in the ride says over its question */
function askTag(q: AskQ): Node | string {
  const t = q.again ? "Second try" + (cur!.k && cur!.k === q.k ? ", easier" : "") : q.off ? "Sound off today" : "";
  return t ? lsEl("span", "wp-tag", t) : "";
}
/** the choices. Once answered (st), each shows its own word, so a wrong pick is named too */
function askOpts(q: AskQ, c: Card): HTMLElement {
  const zh = q.k === "w" || (q.k === "l" && !!c.nm);
  const told = q.st === "ok" || q.st === "no";
  return lsEl("div", "wp-k" + (zh ? " zh" : q.k === "n" ? " who" : ""), ...q.o.map((x, n) => {
    const ok = told && x === c;
    const bad = told && x === q.pick;
    const b = lsBtn("ls-op" + (ok ? " ok" : bad ? " bad" : told ? " dm" : ""), "", () => {
      // a second tap meant for the word before must not answer this one
      if (!told && performance.now() - shownAt > 220) {
        askPick(x);
      }
    });
    const who = q.k === "n" && askWho(x);
    b.append(who ? pplPick(who) : zh ? x.h : x.e);
    if (zh) {
      b.lang = "zh-TW";
    }
    if (told) {
      b.setAttribute("aria-disabled", "true");
      if (!zh) {
        b.append(lsEl("span", "wp-was", pyNode(pyOf(x)), lsZhText(x.h)));
      }
      if (ok || bad) {
        const s = lsEl("span", "ls-sg");
        s.innerHTML = ic(ok ? "check" : "x");
        b.append(s);
      }
    } else {
      b.append(lsEl("kbd", "", String(n + 1)));
    }
    return b;
  }));
}
/** where pinyin or characters are typed, and the five tones to tap */
function askField(q: AskQ): HTMLElement {
  const inp = document.createElement("input");
  inp.type = "text";
  inp.className = "ls-in" + (q.st === "tones" ? " warn" : "");
  inp.id = "askin";
  inp.value = q.val;
  inp.setAttribute("aria-label", ASK_SAYS[q.k]);
  inp.autocomplete = "off";
  inp.autocapitalize = "off";
  inp.spellcheck = false;
  inp.enterKeyHint = "done";
  inp.lang = q.k === "t" ? "zh-TW" : "en";
  inp.oninput = e => {
    // ma3 becomes mǎ as it is typed; not while a Chinese keyboard is composing, nor in the middle of the word
    if (q.k === "p" && !(e as InputEvent).isComposing && inp.selectionStart === inp.value.length) {
      const v = askMarks(inp.value);
      if (v !== inp.value) {
        inp.value = v;
      }
    }
    q.val = inp.value;
  };
  const box = lsEl("div", "wp-in", inp);
  if (q.k === "p") {
    const row = lsEl("div", "wp-t", ...[1, 2, 3, 4, 5].map(t => {
      const b = lsBtn("", "", () => askTone(t));
      b.innerHTML = pitchSvg(t) + `<small>${t}</small>`;
      b.setAttribute("aria-label", t < 5 ? "Tone " + t : "Light tone");
      // the box keeps the focus, so the phone's keyboard stays
      b.onpointerdown = e => e.preventDefault();
      return b;
    }));
    row.setAttribute("role", "group");
    row.setAttribute("aria-label", "Tone of the last syllable");
    box.append(row);
  }
  return box;
}
/** typed pinyin with its tones written: numbers become marks, and a 5 a dot before the syllable, so a light tone
    is known to be meant. at, t: a tapped tone, and the part of pyParts(v) that gets it */
function askMarks(v: string, at?: number, t?: number): string {
  const out: string[] = [];
  pyParts(v).forEach((x, i) => {
    if (typeof x === "string") {
      out.push(x);
      return;
    }
    const n = i === at ? t! : /[1-5]$/.test(x.s) ? +x.s.slice(-1) : 0;
    if (!n) {
      out.push(x.s);
      return;
    }
    // a dot from before goes: the new tone replaces it
    if (out.length) {
      out[out.length - 1] = out.at(-1)!.replace(/·$/, "");
    }
    out.push(n === 5 ? "·" + pyBase(x.s) : sylMark(pyBase(x.s).replace(/ü/g, "v"), n));
  });
  return out.join("");
}
/** a tapped tone: on the last syllable typed, or, when only the tones are missing, on the first one without */
function askTone(t: number) {
  const q = ask!;
  const inp = askEl<HTMLInputElement>("#askin");
  if (!inp) {
    return;
  }
  const ps = pyParts(inp.value);
  const at = ps.map((x, i) => typeof x === "string" ? -1 : i).filter(i => i >= 0);
  const dotted = (i: number) => String(ps[i - 1] || "").endsWith("·");
  const bare = q.st === "tones" ? at.find(i => /[^1-5]$/.test((ps[i] as PySyl).s) && (ps[i] as PySyl).t === 5 && !dotted(i)) : undefined;
  const k = bare ?? at.at(-1);
  if (k !== undefined) {
    inp.value = q.val = askMarks(inp.value, k, t);
  }
  inp.focus({ preventScroll: true });
}

/** the word before: the stamp it got and when it comes back, in one line that never moves what is under it */
function askStrip(slide: boolean): HTMLElement {
  const w = askWas;
  if (!w) {
    const n = 1 + queue.length + (sess.pile || 0);
    const rec = getRec(prog!, sess.mk || sess.a, cur!.i); // none: a new word, which has waited for nothing
    return lsEl("div", "wp-s", lsEl("span", "", plural(n, "word") + "." + (!rec ? "" : isMet(rec) ? " Yesterday’s come first." : " The ones that wait longest come first.")));
  }
  const e = lsEl("div", "wp-s" + (w.ok ? " on" : "") + (slide ? " in" : ""), ...(w.mark ? [inkMark(w.mark, true, !slide)] : []), wordB(w.c.h), pyNode(pyMain(pyOf(w.c))), lsEl("span", "wp-en", w.c.e), lsEl("em", "", w.back));
  e.setAttribute("role", "status");
  return e;
}

/** two words side by side: the right one, and what was picked or typed */
function askBox(name: string, c: Card, yours = false): HTMLElement {
  const who = askWho(c);
  return lsEl("div", yours ? "yo" : "", lsEl("span", "wp-l", name), who ? pplFace(who) : "", askHero(c, true), lsEl("small", "", who?.en || c.e), askSnd(c, "ls-snd"));
}
/** what was typed, against the answer: the syllables that were wrong are struck out, and a wrong tone is named */
function askTyped(q: AskQ, c: Card): HTMLElement {
  const d = q.k === "p" ? pyDiff(q.val, c.p) : [];
  const line = lsEl("p", "ls-mean", ...(d.length ? d.map(x => x.st === "ok" ? pyNode(x.s) : lsEl("span", "ls-c del", x.you || "–")) : [lsEl("span", "ls-c del", q.val)]));
  return lsEl("div", "yo", lsEl("span", "wp-l", "You typed"), line, lsEl("small", "", d.filter(x => x.st === "tone").map(x => `${x.s} is ${x.ct === 5 || !x.ct ? "the light tone" : "tone " + x.ct}`).join(", ")));
}
/** two words apart only by a tone: which, and how each is said */
function askWhy(a: Card, b: Card): HTMLElement | "" {
  const x = pySyls(a.p);
  const y = pySyls(b.p);
  const at = x.findIndex((s, i) => s.t !== y[i]?.t);
  if (!askTwins(a, b) || x.length !== y.length || at < 0) {
    return "";
  }
  const one = (c: Card, s: PySyl[]) => [lsZhText([...c.h].length === s.length ? [...c.h][at] : c.h), " " + ASK_TONE[s[at].t % 5]];
  return lsEl("p", "ls-why", lsEl("b", "", "Only the tone differs: "), ...one(a, x), ", ", ...one(b, y), ".");
}

/** the open question. slide: the strip just changed */
function askDraw(slide = false) {
  const q = ask!;
  const c = cur!.c;
  const no = q.st === "no";
  const typed = q.k === "p" || q.k === "t";
  const box = $("ask");
  const cap = lsEl("p", "wp-cap", lsEl("span", "", cur!.intro ? "New word" : ASK_SAYS[q.k]), cur!.intro ? "" : askTag(q));
  box.dataset.k = cur!.intro ? "new" : no ? "no" : q.k;
  if (cur!.intro) {
    const m = lsEl("p", "ls-mean", c.e);
    withPos(m, c);
    const n = Math.min(3, queue.length);
    const ask3 = n ? `Asked in ${plural(n, "card")}, so look at it well.` : "Asked next, so look at it well.";
    box.replaceChildren(askStrip(slide), lsEl("div", "wp-q", cap, askHero(c, true), askSnd(c, "ls-rd big"), m, lsEl("p", "wp-m", ask3)), lsEl("div", "wp-f", canKnow() ? lsBtn("ls-tx-b", "I know this word", knowIt) : "", lsBtn("btn", "Got it", finishIntro)));
    askFocus();
    return;
  }
  const big = c.nm && q.k === "p" ? "" : c.e;
  const top: (Node | string)[] = [cap];
  const said = q.k === "l" || q.k === "m" || q.k === "n";
  if (no) {
    top.push(said ? askHero(c, true) : "", lsEl("p", said ? "wp-m" : "wp-e", askWho(c)?.en || c.e));
  } else if (q.k === "l") {
    const slow = lsBtn("wp-half", "½×", () => void askPlay(c, SLOW));
    slow.setAttribute("aria-label", "Slowly");
    top.push(lsEl("div", "wp-hear", askBtn("ls-rd big", "volume", "Hear it again", () => void askPlay(c)), slow));
  } else if (q.k === "w" || q.k === "t") {
    top.push(lsEl("p", "wp-e", c.e), lsEl("p", "ls-mean", pyNode(pyOf(c))));
  } else {
    top.push(askHero(c, q.k === "n"), q.k === "p" ? lsEl("p", "wp-m", big) : "", c.a && (q.k === "m" || q.k === "n" || q.st === "tones") ? askSnd(c) : "");
  }
  const question = lsEl("div", "wp-q", ...top);
  if (no) {
    box.replaceChildren(askStrip(slide), question, askNo(q, c));
    askFocus();
    return;
  }
  const keys = typed ? lsEl("div", "wp-k", lsEl("div", "wp-wide", ...(q.st === "tones" ? [lsEl("p", "wp-am", lsEl("b", "", "The letters are right."), " Now the tones: listen, then tap one for each syllable.")] : []), askField(q)))
    : askOpts(q, c);
  const outs = lsEl("div", "wp-f", lsBtn("ls-tx-b", "I don’t know", () => askEnd("bad")));
  if (q.k === "l") {
    outs.append(lsBtn("ls-tx-b", "Can’t listen now", () => askQuiet(true)));
  } else if (q.k === "w") {
    outs.append(lsBtn("ls-tx-b", "Type it", () => {
      q.k = "t";
      askDraw();
    }));
  } else if (typed) {
    outs.append(lsBtn("ls-tx-b go", "Check", askCheck));
  }
  const note = askNote ? [lsEl("div", "wp-nt", "No listening questions until tomorrow. ", lsBtn("ls-tx-b", "Undo", () => askQuiet(false)))] : [];
  box.replaceChildren(askStrip(slide), question, keys, ...note, outs);
  askFocus();
}
/** the way it went wrong, the right one beside it, and when it comes again */
function askNo(q: AskQ, c: Card): HTMLElement {
  const { mark, says } = inkAnswer(false, false);
  const n = queue.findIndex(x => x.i === cur!.i);
  const later = "It comes back " + (n > 0 ? `in ${plural(n, "card")}` : "next") + (ASK_EASIER[q.k] !== q.k ? ", as an easier question." : ".");
  const typed = q.val.trim();
  const box = lsEl("div", "wp-n", lsEl("div", "ls-bh", mark, lsEl("div", "ls-bt", lsEl("h3", "", "Not yet"), says, lsEl("p", "", later))),
    lsEl("div", "wp-c" + (q.pick || typed ? "" : " one"), askBox("Answer", c), q.pick ? askBox("You picked", q.pick, true) : typed ? askTyped(q, c) : ""));
  if (q.pick) {
    box.append(askWhy(c, q.pick));
  }
  const w = leechNow();
  if (w) {
    box.append(lsEl("p", "ls-why", `Missed ${w} times by now, so it rests for 3 days. A note of your own may help: look back at it to write one.`));
  }
  box.append(lsBtn("btn", "Got it", next));
  if (typed && !q.pick) {
    box.append(lsBtn("ls-tx-b wp-ov", "I was right", () => {
      const was = askWas!;
      void override().then(() => {
        askWas = { ...was, ok: true, mark: inkPick(INK_OK), back: "" };
        askBack(askWas);
        next();
      }).catch(saveFail);
    }));
  }
  box.setAttribute("role", "status");
  return box;
}
/** the box to type in gets the keyboard; otherwise the question itself, to be read out and scrolled */
function askFocus() {
  const to = askEl("#askin") || askEl("#ask .wp-n .btn,#ask .wp-f>.btn") || $("ask");
  to.focus({ preventScroll: true });
  if (to.id === "askin") {
    const n = (to as HTMLInputElement).value.length;
    (to as HTMLInputElement).setSelectionRange(n, n);
  }
}

/* ---------- answers ---------- */
function askPick(x: Card) {
  askEnd(x === cur!.c ? "ok" : "bad", false, x);
}
function askCheck() {
  const q = ask!;
  const v = q.val.trim();
  if (!v || checked) {
    // nothing typed is no answer
    askEl("#askin")?.focus();
    return;
  }
  const r = gradeField(q.k === "p" ? "p" : "h", v, cur!.c);
  if (r !== "warn") {
    // told that the tones were missing, and right then: known, but not alone, so it comes back tomorrow
    askEnd(r, q.st === "tones");
    return;
  }
  if (q.st !== "tones") {
    sfx("almost");
  }
  q.st = "tones";
  askDraw();
  void askPlay(cur!.c);
}
/** the question is answered: kept, and on to the next word, or, missed, what it was */
function askEnd(r: "ok" | "bad", hint = false, pick: Card | null = null) {
  const q = ask!;
  if (checked) {
    return;
  }
  checked = true;
  const { c } = cur!;
  q.st = r === "ok" ? "ok" : "no";
  q.pick = r === "ok" ? null : pick;
  toneMiss = false;
  if (r === "bad" && q.k === "p" && q.val.trim()) {
    const d = pyDiff(q.val, c.p).filter(x => x.st !== "ok");
    toneMiss = d.length > 0 && d.every(x => x.st === "tone");
    if (toneMiss) {
      d.slice(0, 3).forEach(x => toneConfAdd(x.ct, x.tt));
    }
  } else if (r === "bad" && q.k === "l" && pick && askTwins(c, pick)) {
    toneMiss = true;
    const y = pySyls(pick.p);
    pySyls(c.p).forEach((s, i) => y[i] && s.t !== y[i].t && toneConfAdd(s.t % 5, y[i].t % 5));
  }
  answered(r, hint, { lm: ASK_LOG[q.k], again: ASK_EASIER[q.k] });
  askWas = { c, ok: r === "ok", back: r === "ok" ? "" : "comes back", mark: r === "ok" ? (q.again ? INK_BACK : inkPick(INK_OK)) : null };
  if (r === "ok") {
    askBack(askWas);
  }
  sfx(r === "ok" ? "right" : "wrong", r === "ok" ? .3 : 0);
  paintScore();
  if (r === "ok") {
    buzz(12);
    next();
    return;
  }
  askDraw();
  paintUndo();
  askSay();
}
/** when it comes back, once the answer is saved */
function askBack(w: NonNullable<typeof askWas>) {
  const L = lastRec!;
  void Promise.resolve(L.p).then(() => {
    const r = getRec(prog!, L.m, L.card.i);
    // missed in this ride and right since: the ones missed come first tomorrow
    w.back = !L.first && !L.done ? "tomorrow" : r?.d ? dueIn(r.d) : "";
    const e = askEl("#ask .wp-s em");
    if (e && askWas === w) {
      e.textContent = w.back;
    }
  });
}
/** "Can’t listen now", and its Undo: this word is asked another way, and so are the rest of today's */
function askQuiet(on: boolean) {
  LS.set("hush", on ? today() : "");
  cur!.k = on ? undefined : "l";
  ask = askNew(cur!);
  askNote = on;
  askDraw();
  if (on) {
    aud.pause();
  } else {
    askSay(true);
  }
}

/* ---------- looking back ---------- */
/** the word just answered, for Back (snapCard in quiz.ts) */
function askSnap() {
  if (cur!.intro) {
    return;
  }
  hist.push({ card: cur!, s: sess, q: ask! });
  if (hist.length > 12) {
    hist.shift();
  }
}
/** a word looked at again. Nothing changes; one still to come in this ride stays covered */
function askLook() {
  infoBack();
  const H = histNow();
  const { card, q } = H[peekAt];
  const back = H.length - peekAt;
  const c = card.c;
  const soon = peekSoon(card);
  const top = lsEl("p", "wp-lk");
  top.innerHTML = ic("back");
  top.append(lsEl("span", "", lsEl("b", "", back === 1 ? "The card before." : back + " cards back."), " Only looking: nothing changes."));
  const box = $("ask");
  box.dataset.k = "back";
  const body = soon
    ? [lsEl("div", "wp-card", askHero(c, false), lsEl("p", "wp-m", "You missed this one")), peekCover(c)]
    : [lsEl("div", "wp-card", askHero(c, true), lsEl("p", "wp-m", c.e), c.a ? askSnd(c) : ""), q!.o.length > 1 && q!.k !== "t" ? askOpts(q!, c) : ""];
  const more = lsBtn("btn alt", "One more back", () => openPeek(peekAt - 1));
  more.disabled = peekAt <= 0;
  const on = lsBtn("btn", "Back to the ride", () => closePeek());
  const room = lsEl("div", "wp-x");
  box.replaceChildren(lsEl("div", "wp-b", top, ...body, room), lsEl("div", "wp-f two", more, on));
  if (!soon) {
    // its note and its strokes, as on the practice screen
    infoTo(room, card);
  }
  paintBack();
  on.focus({ preventScroll: true });
  sfx("deal");
}

document.addEventListener("keydown", e => {
  if (!sess?.ask || !ask || $("quiz").classList.contains("hid") || peeking() || !$("set").classList.contains("hid") || !$("dlg").classList.contains("hid") || e.metaKey || e.altKey || e.isComposing) {
    return;
  }
  if (e.key === "Enter" && e.ctrlKey) {
    // the sound of what is asked would be its answer, but for the ones that say it
    if (checked || cur!.intro || /[lmn]/.test(ask.k) || ask.st === "tones") {
      e.preventDefault();
      void askPlay(cur!.c, e.shiftKey ? SLOW : 1);
    }
    return;
  }
  if (e.ctrlKey) {
    return;
  }
  const typing = (e.target as HTMLElement).id === "askin";
  if (e.key === "Enter" && typing) {
    e.preventDefault();
    askCheck();
  } else if (e.key === "Enter" && !(e.target as HTMLElement).closest("button")) {
    askEl("#ask .wp-n .btn,#ask .wp-f>.btn")?.click();
  } else if (!typing && /^[1-4]$/.test(e.key)) {
    document.querySelectorAll<HTMLElement>("#ask .wp-k .ls-op:not([aria-disabled])")[+e.key - 1]?.click();
  }
});
