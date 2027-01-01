/* ---------- Stop: a review, a side trip or the book review (plan/BOOKS.md §4), or testing out of a lesson ----------
   A test on the lesson screen, one question at a time. Everyone gets questions made from the deck's own words; whoever may
   read the books gets the official test of those lessons, or their grammar points where there is none (Lessons 1–3).
   Only the first try counts, and 80% stamps the stop (S:R25). A lesson's own station tests its words and grammar: 80% makes the
   lesson done, and its words join the reviews a few a day (metJoin), so nothing is taken as known for good. A test left half way goes on from there. */
/** a question, with what it goes with: what to do, a text to read, something to hear */
interface StQ { /** the lesson it is about, when that is known */ n?: number; it: LsItem; ask?: string; read?: string[]; pic?: LsPic; hear?: string | string[] }
interface StRun { code: string; words: Lesson["words"]; qs: StQ[]; at: number; miss: number[]; said: boolean; end: boolean }

const ST_PASS = .8;
let st: StRun | null = null;
/** speaking and free writing: compared with an example, so they don't count */
const stOpen = (q: StQ) => q.it.k === "free";
/** a stamp was earned here: closing redraws the screen behind (closeLesson) */
let stNew = false;

/** the tests left half way are kept, each by its stop: this many, the oldest goes first */
const ST_KEEP = 10;
function stLeft(): Record<string, StRun> {
  try {
    const o = JSON.parse(LS.get("stAt", "")) as Record<string, StRun> | StRun;
    // before there was one for each stop, the only one was kept as it is
    return typeof o.code === "string" ? { [o.code]: o as StRun } : o as Record<string, StRun>;
  }
  catch (e) {
    // nothing kept
    return {};
  }
}
function stKeep() {
  const all = stLeft();
  if (st) {
    delete all[st.code];
    if (!st.end && (st.at || st.said)) {
      all[st.code] = st;
    }
  }
  const left = Object.entries(all).slice(-ST_KEEP);
  LS.set("stAt", left.length ? JSON.stringify(Object.fromEntries(left)) : "");
}
const stSets = (l: Lesson) => l.parts.flatMap(p => p.sets || []);
const stFrom = (s: LsSet): StQ[] => s.items.map(it => ({ it, ask: s.ask || s.en, read: s.read ? [s.read].flat() : undefined, pic: s.pic, hear: it.hear || s.hear }));

/** the deck's words a question can be made of: plain characters, and an English without characters in it */
function stWords(d: Deck, a: number, b: number) {
  const seen = new Set<string>();
  return d.cards.filter(c => {
    const n = +(/L(\d+)/.exec(c.g || "")?.[1] || 0);
    const ok = n >= a && n <= b && !c.nm && !!c.p && !!c.e && !LS_HAN.test(c.e) && /^[\u3400-\u9fff]{1,6}$/.test(c.h) && !seen.has(c.h);
    seen.add(c.h);
    return ok;
  });
}

/** n questions on words: what one means, which one it is, which one is said, and one to type */
function stAsk(ws: Card[], n: number, pick = lsMix(ws).slice(0, n)): StQ[] {
  return pick.map((c, i) => {
    const same = ws.filter(x => x.e === c.e).map(x => x.h);
    const far = lsMix(ws.filter(x => x.e !== c.e));
    const three = (f: (x: Card) => string) => [...new Set(far.map(f))].slice(0, 3);
    const id = "st." + i;
    const n = lessonNum(c.g || "") || undefined;
    const hs = [c.h, ...three(x => x.h)];
    if (i % 4 === 0 && far.length) {
      return { n, ask: "What does it mean?", it: { id, k: "pick", q: c.h, o: [c.e, ...three(x => x.e)] } };
    }
    if (i % 4 === 1 && far.length) {
      return { n, ask: "Which word is it?", it: { id, k: "pick", q: c.e, o: hs } };
    }
    if (i % 4 === 2 && far.length && c.a) {
      return { n, ask: "Which word do you hear?", hear: c.h, it: { id, k: "pick", o: hs } };
    }
    return { n, ask: "Type the word.", it: { id, k: "type", q: c.e, a: [c.h, ...same.filter(h => h !== c.h)] } };
  });
}

/** n questions on tones: the same letters with other tones (the tone drill's choices) */
function stTones(ws: Card[], n: number): StQ[] {
  const pool = ws.map((c, i) => ({ c, i, w: tnWord({ ...c, a: c.a || "-" }) })).filter(x => x.w) as TnQ[];
  return lsMix(pool).slice(0, n).map((q, i) => {
    const o = tnOptions(q, pool).sort((x, y) => +y.ok - +x.ok).map(x => wordText(x.w));
    return { ask: "Which tones are right?", hear: q.c.a ? q.c.h : undefined, it: { id: "st." + i, k: "pick", q: q.c.h, py: 1, o: [...new Set(o)] } };
  });
}

/** n words to know by ear, among words as long as they are */
function stHear(ws: Card[], n: number): StQ[] {
  const said = ws.filter(c => c.a);
  return lsMix(said.length >= n ? said : ws).slice(0, n).map((c, i) => {
    const far = lsMix(ws.filter(x => x.h !== c.h && x.p !== c.p)).sort((x, y) => +(y.h.length === c.h.length) - +(x.h.length === c.h.length));
    return { ask: "Which word do you hear?", hear: c.h, it: { id: "st." + i, k: "pick", o: [c.h, ...far.slice(0, 3).map(x => x.h)] } };
  });
}

/** n questions of a lesson that stand without a picture: of its grammar, or its official test */
async function stPick(book: number, no: number, n: number, words: Lesson["words"], part: RegExp, half?: 1 | 2): Promise<StQ[]> {
  const all = await stBook(book, no);
  if (!all) {
    return [];
  }
  const l = lsFit(all, half);
  Object.assign(words, l.words);
  const plain = stSets({ ...l, parts: l.parts.filter(x => part.test(x.id)) }).filter(s => !s.pic && !s.read && s.items.every(i => i.k !== "free" && !i.pic && !i.op));
  return lsMix(plain.flatMap(stFrom)).slice(0, n).map(q => ({ ...q, n: no }));
}

const stHas = (book: number, n: number) => "caches" in window && !!bpVols()[`b${book}m`]?.sections.some(s => s.n === n);

/** a lesson, or an official test (100 + its first lesson); null when it isn't there or can't be read now */
async function stBook(book: number, n: number): Promise<Lesson | null> {
  if (!stHas(book, n)) {
    return null;
  }
  try {
    return JSON.parse(await (await lsPage(`b${book}m`, n)).text()) as Lesson;
  }
  catch (e) {
    toast("Couldn’t load the book’s questions, so these are on its words", 3500);
    return null;
  }
}

async function stMake(d: Deck, li: number, code: string, p: StopPlan): Promise<StRun> {
  const ws = stWords(d, p.a, p.b);
  const words: Lesson["words"] = Object.fromEntries(ws.map(c => [c.h, [c.p, c.e, c.ps || ""]]));
  const run = (qs: StQ[]): StRun => ({ code, words, qs, at: 0, miss: [], said: false, end: false });
  if (p.k === "side") {
    return run(p.hear ? stHear(ws, 12) : stTones(ws, 12));
  }
  if (p.k === "x") {
    return run(await stCross(d, p, ws, words));
  }
  if (p.k === "les") {
    return run(await stOut(d, li, p, words));
  }
  const qs: StQ[] = [];
  for (const n of p.k === "book" ? [p.b - 1] : Array.from({ length: p.b - p.a + 1 }, (_, i) => p.a + i)) {
    // an official test has the number of its first lesson: Book 2's review of Lessons 1–4 is two tests
    const test = stHas(li + 1, 100 + n) && await stBook(li + 1, 100 + n);
    if (test) {
      Object.assign(words, test.words);
      qs.push(...stSets(test).flatMap(stFrom));
    }
  }
  if (qs.length) {
    return run([...qs, ...(p.k === "book" ? stAsk(ws, 12) : [])]);
  }
  qs.push(...stAsk(ws, 15));
  // no official test: two questions from each lesson's grammar, or one for a whole book
  for (let n = p.a; stHas(li + 1, n) && n <= p.b; n++) {
    qs.push(...await stPick(li + 1, n, p.k === "book" ? 1 : 2, words, p.k === "book" ? /\.[gc]$/ : /\.g$/));
  }
  return run(p.k === "book" && qs.length < 25 ? stAsk(ws, 25) : qs);
}

/** the lesson of a station of its own: "B1L06", and which half */
const stLesson = (book: number, p: StopPlan) => ({ g: `B${book}L${pad2(p.a)}`, half: p.half });
/** testing out of a lesson: twelve of its words, and six questions of its grammar for whoever has the books */
async function stOut(d: Deck, li: number, p: StopPlan, words: Lesson["words"]): Promise<StQ[]> {
  const { g, half } = stLesson(li + 1, p);
  const mine = new Set(stopCards(d, g, p).map(i => d.cards[i].h));
  const ws = stWords(d, p.a, p.a).filter(c => mine.has(c.h));
  return [...stAsk(ws, 12), ...await stPick(li + 1, p.a, 6, words, /\.g$/, half)];
}
/** a review with earlier books: ten of their words and five of this one's, then their grammar for whoever has the books */
async function stCross(d: Deck, p: StopPlan, ws: Card[], words: Lesson["words"]): Promise<StQ[]> {
  const ds = await dbAll("decks");
  // without their recordings: those belong to the other decks
  const old = p.bk!.flatMap(b => ds.filter(x => acicc(x) === b - 1).slice(0, 1).flatMap(x => stWords(x, 1, 99))).map(c => ({ ...c, a: "" }));
  const here = ws.length ? ws : stWords(d, 1, 1);
  const all = [...here, ...old.filter(o => !here.some(c => c.h === o.h))];
  all.forEach(c => {
    words[c.h] ??= [c.p, c.e, c.ps || ""];
  });
  const mix = lsMix(old).slice(0, p.b ? 10 : 15);
  const qs = stAsk(all, 15, lsMix([...mix, ...lsMix(here.filter(c => !mix.some(o => o.h === c.h))).slice(0, 15 - mix.length)]));
  const les = p.bk!.flatMap(b => Array.from({ length: 15 }, (_, i) => [b, i + 1])).filter(([b, n]) => stHas(b, n));
  for (const [b, n] of lsMix(les).slice(0, 5)) {
    qs.push(...await stPick(b, n, 1, words, /\.g$/));
  }
  return qs;
}

/** opens the stop with this code ("R25") on the line of the installed book did */
async function openStop(code: string, did: string) {
  const run = ++ls.run;
  const from = cur_() || "home";
  if (from !== "ls") {
    ls.from = from;
  }
  const d = await dbGet("decks", did);
  const li = d ? acicc(d) : -1;
  const p = li >= 0 ? METRO_BOOKS[li].stops?.[code] : undefined;
  const sp = p && stopAtCode(li, code);
  if (!d || !p || !sp || run !== ls.run) {
    return;
  }
  Object.assign(ls, { g: "", did, half: undefined, test: stSaid, end: null, l: { book: li + 1, n: 0, zh: "", en: "", words: {}, parts: [] }, cards: new Map(d.cards.map(c => [c.h, c])) });
  setLine($("ls"), li);
  ls.stop = sp;
  ls.zh = sp.zh + " " + stopKind(p).zh;
  ls.en = `${stopKind(p).en} · ${stopSpan(p)}`;
  stRide(0, 0);
  $("lsn").replaceChildren();
  $("ls").dataset.v = "test";
  lsBare();
  $("lsnx").classList.add("hid");
  $("lsm").replaceChildren(lsEl("p", "ls-msg", "Loading…"));
  lsShut();
  show_("ls");
  const next = stLeft()[code] || await stMake(d, li, code, p);
  if (run !== ls.run) {
    return;
  }
  st = next;
  ls.l!.words = st.words;
  if (st.said && ++st.at >= st.qs.length) {
    // left after answering: that try counted, so it goes on with the next one
    stDone();
    return;
  }
  if (!st.qs.length) {
    $("lsm").replaceChildren(lsEl("p", "ls-msg", "This deck has no words for this stop."));
  } else if (p.k === "side" && !p.hear && !st.at) {
    stTips();
  } else {
    stDraw();
  }
}

/** the side trip starts with the tones, in short */
function stTips() {
  const row = (h: string, p: string, en: string) => toneRow({ h, p, en });
  const h = (zh: string, en: string) => {
    const e = lsEl("h2", "", zh + " ", Object.assign(lsEl("small", "", en), { lang: "en" }));
    e.lang = "zh-TW";
    return lsEl("div", "ls-bar", e);
  };
  $("lsm").replaceChildren(lsEl("div", "ls-w",
    h("聲調", "Four tones"),
    row("媽", "mā", "1st: high and flat"), row("麻", "má", "2nd: goes up, like asking “what?”"), row("馬", "mǎ", "3rd: stays low"), row("罵", "mà", "4th: falls, short and firm"), row("嗎", "ma", "No tone: light and short"),
    h("變調", "Tones that change"),
    row("你好", "ní hǎo", "Two 3rd tones: the first one goes up"), row("不是", "bú shì", "不 goes up before a 4th tone"), row("一個", "yí ge", "一 goes up before 個 and a 4th tone"), row("一杯", "yì bēi", "一 falls before the other tones")));
  $("lsnx").textContent = `Start: ${st!.qs.length} words`;
  $("lsnx").classList.remove("hid");
  st!.at = -1;
}

/** a Chinese voice, as far as this device says (some list theirs only later) */
function stVoice() {
  const vs = "speechSynthesis" in window ? speechSynthesis.getVoices() : null;
  return !!vs && (!vs.length || vs.some(v => /^zh[-_](?!HK)/i.test(v.lang)));
}

/** the header: question at of n; done: this one was right, so the train goes on */
function stRide(at: number, n: number, done = false) {
  const k = stopKind(ls.stop!.plan!);
  lsRide(k.zh, k.en, at, n, done);
  carSegs($("lsn"), n ? Math.min(at + 1, n) : 0, n);
}

function stDraw() {
  const { qs, at } = st!;
  const q = qs[at];
  st!.said = false;
  stKeep();
  lsHush();
  lsVoiceOff();
  lsShut();
  lsBare();
  stRide(at, qs.length);
  const box = lsEl("div", "ls-w ls-one", lsEl("h2", "ls-qh", ...zhRuns(q.ask || "")));
  if (q.hear) {
    const t = lsTurns(q.hear);
    const b = lsBtn("btn2 ls-hear", "", () => void lsSay(t));
    b.innerHTML = ic("volume") + "Listen";
    box.append(b);
    box.append(lsEl("div", "ls-said" + (stVoice() || (typeof t === "string" && ls.cards.get(t)?.a) ? " hid" : ""), ...[q.hear].flat().map(x => lsLine(x, ""))));
    void lsSay(t);
  }
  if (q.pic) {
    box.append(lsPic(q.pic));
  }
  q.read?.forEach(x => box.append(lsLine(x, "")));
  box.append(lsItem(q.it, () => undefined));
  $("lsm").replaceChildren(box);
  $("lsm").scrollTop = 0;
  $("lsnx").textContent = "Skip";
  $("lsnx").classList.add("ls-skip");
  $("lsnx").classList.remove("hid");
}

/** an answer was checked: the first one counts */
function stSaid(ok: boolean) {
  if (!st || st.said) {
    return;
  }
  st.said = true;
  if (!stOpen(st.qs[st.at])) {
    lsCount(st.code + "." + st.at, ok);
  }
  if (!ok) {
    st.miss.push(st.at);
  } else {
    stRide(st.at, st.qs.length, true);
  }
  sfx(ok ? "right" : "wrong");
  lsNote({ ok, t: "" });
  stKeep();
  document.querySelector("#ls .ls-said")?.classList.remove("hid");
  $("lsnx").classList.remove("ls-skip");
  $("lsnx").textContent = st.at < st.qs.length - 1 ? "Next" : "See the result";
}

/** the test is the stop of Home's ride: the ride goes on from it */
const stRiding = () => !!ride?.on && ride.stops[ride.at]?.day?.id === "S:" + st?.code;
/** the lessons missed most in a test, for the days before its next try; the last ones it covers when that can't be told */
function stMissed(li: number, p: StopPlan, qs: StQ[], miss: number[]): string[] {
  const n = new Map<number, number>();
  miss.forEach(i => qs[i].n && n.set(qs[i].n!, (n.get(qs[i].n!) || 0) + 1));
  const top = [...n].sort((a, b) => b[1] - a[1]).map(x => x[0]);
  const all = Array.from({ length: p.b - p.a + 1 }, (_, i) => p.b - i);
  return [...new Set([...top, ...all])].filter(x => x > 0).slice(0, DAY_RETRY).map(x => `B${li + 1}L${pad2(x)}`);
}

function stNext() {
  if (!st || st.end) {
    if (stRiding()) {
      lsLeave();
      void rideNext();
      return;
    }
    closeLesson();
    return;
  }
  if (st.at >= 0 && !st.said && !stOpen(st.qs[st.at])) {
    st.miss.push(st.at);
  }
  st.at++;
  if (st.at < st.qs.length) {
    stDraw();
    $("lsm").focus({ preventScroll: true });
    return;
  }
  stDone();
}

function stDone() {
  const { qs, miss, code } = st!;
  const li = ls.l!.book - 1;
  const all = qs.filter(q => !stOpen(q)).length;
  const n = all - miss.length;
  const need = Math.ceil(all * ST_PASS);
  const pass = n >= need;
  const id = "S:" + code;
  const sp = stopAtCode(li, code)!;
  const les = sp.plan!.k === "les" ? stLesson(li + 1, sp.plan!) : null;
  const spot = les ? les.g + (les.half || "") : "";
  const had = les ? !!lsMap("lsFin")[spot] : !!stampsGot()[id];
  st!.end = true;
  stKeep();
  lsHush();
  lsShut();
  lsBare();
  if (pass && les && lsAdd("lsFin", [spot])) {
    LS.set("lastEdit", String(Date.now()));
    stNew = true;
    sfx("newst", .2);
    void cloudSync(true);
  }
  if (pass && !les && award(id)) {
    stNew = true;
    sfx("newst", .2);
    void cloudSync(true);
  }
  const fails = { ...lsMap("stF") } as unknown as DayFails;
  delete fails[code];
  if (!pass && !had && !les) {
    fails[code] = { d: today(), gs: stMissed(li, sp.plan!, qs, miss) };
  }
  LS.set("stF", JSON.stringify(fails));
  const riding = stRiding();
  if (riding) {
    rideOk();
  }
  const box = lsEl("div", "ls-w ls-end");
  if (pass) {
    const s = lsEl("div", "ls-stamp");
    s.innerHTML = artStamp(sp, li);
    box.append(s);
  }
  const book = pass && !had && sp.plan!.k === "book";
  const h = lsEl("h2", "", book ? `Book ${li + 1} is done` : pass ? had ? "Still got it" : les ? stopSpan(sp.plan!) + " is done" : "Stamped" : "Not yet");
  if (book) {
    // the whole book: the teacher's big block, and what the book came to
    const d = [...ls.cards.values()].filter(c => !c.nm).length;
    const from = Object.entries(stampsGot()).filter(x => x[0].startsWith("L:") && x[0].includes(`:B${li + 1}L`)).map(x => x[1]).sort()[0];
    const days = from ? dayNo(today()) - dayNo(from) + 1 : 0;
    const fact = (k: number, what: string) => lsEl("div", "", lsEl("b", "", k.toLocaleString("en")), lsEl("small", "", what));
    box.replaceChildren(inkBig("lesson", "var(--seal)", `Book ${li + 1} finished`, { top: `第${zhNum(li + 1)}冊全部完成`, foot: inkDay() }), h,
      lsEl("p", "ls-sub", `Book test: ${n} of ${all} right first try.`),
      lsEl("div", "ls-facts", fact(METRO_BOOKS[li].stations.length, "lessons"), fact(d, "words"), ...(days > 1 ? [fact(days, "days")] : [])),
      lsEl("p", "ls-sub", "Its words stay in the same reviews."));
  } else {
    box.append(h, lsEl("p", "", `${n} of ${all} right first try. ${pass ? "" : `${need} ${les ? "is enough to skip it" : "stamps it"}.`}`));
    if (pass && les && !had) {
      box.append(lsEl("p", "ls-sub", `Its words get a quick check in your reviews, ${MET_JOIN} a day.`));
    }
  }
  if (!pass && riding) {
    box.append(lsEl("p", "ls-sub", sp.plan!.k === "book" ? "For three days your ride goes over a lesson you missed. Then the test comes again." : "The ride goes on, and this station comes again in a few days."));
  }
  if (all < qs.length) {
    box.append(lsEl("p", "ls-note", "Speaking and writing don’t count: you compared those yourself."));
  }
  if (miss.length) {
    box.append(lsEl("p", "ls-ask", "Look at these again"));
    miss.forEach(i => {
      const { it, hear } = qs[i];
      const a = (it.o || it.a)![0];
      const d = lsEl("div", "ls-again");
      if (hear || it.q) {
        const h = [hear || ""].flat().join(" ");
        d.append(lsZh(h && h.length < 80 && !it.q ? h : it.q || ""));
      }
      const r = lsEl("div", "ls-ans", "→ ");
      r.append(it.py && it.o ? pyNode(a) : lsZh(it.k === "order" ? lsCut(lsPlain(a)).join(" ") : a));
      // what was heard is the answer itself: once is enough
      if (d.textContent !== r.textContent!.slice(2)) {
        d.append(r);
      }
      box.append(d);
    });
  }
  if (!riding && !book) {
    box.append(lsBtn("btn2 ls-q", pass ? "Do it again" : "Try again", () => void openStop(code, ls.did)));
  }
  stRide(qs.length, qs.length);
  $("lsm").replaceChildren(box);
  $("lsm").scrollTop = 0;
  $("lsnx").classList.remove("hid", "ls-skip");
  const on = riding ? rideThen() : undefined;
  $("lsnx").textContent = on ? "Next: " + rideSays(on) : riding ? "Go on" : "Done";
  $("lsf").classList.toggle("ls-col", !!on);
  if (on) {
    lsBtnQuiet("Stop for today", lsStop);
  }
  if (les && !pass) {
    lsBtnQuiet("Start the lesson", () => void openLesson(les.g, ls.did, les.half));
  }
  h.tabIndex = -1;
  h.focus({ preventScroll: true });
}
