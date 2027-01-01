/* ---------- Lesson, stop by stop: one thing at a time ----------
   A lesson is a line of stops, its parts: words, the dialogue that uses them, grammar, listening, practice. Each part is cut
   into small steps (lsCuts), made from the lesson's own data, the same way for every book: a word, a check of the words
   just met, a rule, a question. Between two parts its line is shown: the place to stop, or to go on.
   What is done is kept as before (lesson.ts); the step it was left at (lsSp) and the first tries (lsTry) stay on this device.
   A first try counts as one of the day's answers (lsCount). */

/** one screen of a part. key: its place, for coming back to it; n of of: where it stands in its group or set */
interface LsStep {
  k: "text" | "say" | "word" | "try" | "rule" | "ask" | "zsym" | "ztrap" | "zpick" | "zhear" | "zread" | "ztype" | "tone" | "tsaid" | "char" | "cask" | "not" | "card" | "cardq";
  key: string;
  n: number;
  of: number;
  /** say: the line of the dialogue to say aloud */
  line?: LsSay;
  /** word, try: the word, and the words met with it */
  w?: string;
  g?: string[];
  /** rule, ask: the grammar point or practice set, and the question */
  s?: LsSet;
  it?: LsItem;
  /** card, cardq: the extra card (extra-cards.ts) */
  card?: XCard;
  /** missed before: it comes back at the end of its group or set */
  again?: number;
}
/** what an answer came to: the words given and the right ones, to show what was missing */
interface LsSaid {
  ok: boolean;
  t: string;
  sub?: string;
  mine?: string[];
  right?: string[];
  why?: string;
  /** to hear, and where the recording says it */
  say?: string;
  au?: LsAu;
  /** shows what was said in the recording, once the answer is kept */
  show?: () => void;
}

/** words met together, before they are checked */
const LS_GROUP = 5;
const lsw = {
  /** hand: a stop of the ride is done, the next one is offered; again: its dialogues once more, before the end */
  v: "part" as "hub" | "part" | "hand" | "again" | "end",
  /** the steps of the open part, and the one shown */
  steps: [] as LsStep[],
  s: 0,
  /** the optional questions of a part are open */
  opt: false,
  /** on Home's ride: the steps of the open part that wait for another day (day.ts), by their keys */
  late: new Set<string>(),
  /** the question shown was answered */
  told: false,
  /** the one main button does this */
  next: null as (() => void) | null,
  /** questions already counted as tried since the lesson opened */
  tried: new Set<string>(),
  /** the line of the dialogue being read, and whether it repeats */
  ln: 0,
  rep: false,
  /** "I know this word" was pressed: not checked now */
  knew: new Set<string>(),
  /** milestones reached and not shown yet; and the end's stamp was pressed */
  mile: [] as InkMile[],
  pressed: false,
  /** a finished lesson is walked through again */
  redo: false,
  /** the words of the stop just done; and what follows a dialogue read once more */
  hand: [] as string[],
  next2: null as (() => void) | null,
  /** the lesson at its end was not finished before */
  fresh: false,
  /** the open part was done before it was opened; and the part to stamp as done, once, on the next screen */
  had: false,
  stamp: -1,
  /** a part was just walked through: what comes after it is offered first (lsUp) */
  past: false,
  /** the reviews due, counted when the lesson opened */
  due: [] as DueBook[],
};

/* ---------- the parts, in the order they are met ---------- */
/** the parts as they are walked through: the words come before the text that uses them. The book has them after it, and so
    has the lesson's file: what is kept (lsAt) still counts by the file */
function lsOrder(parts: LsPart[]): number[] {
  const o = parts.map((_, i) => i);
  for (let i = 0; i + 1 < o.length; i++) {
    if (parts[o[i]].type === "text" && parts[o[i + 1]].type === "vocab") {
      [o[i], o[i + 1]] = [o[i + 1], o[i]];
      i++;
    }
  }
  return o;
}
const lsMain = (p: LsPart) => (p.sets || []).filter(s => !s.opt);
/** how much of a part is done, of how much: only questions count one by one */
function lsHave(p: LsPart): [number, number] {
  const m = lsMain(p);
  return [m.reduce((a, s) => a + lsOkSet(s), 0), m.reduce((a, s) => a + s.items.length, 0)];
}
function lsSize(p: LsPart): string {
  if (p.zy) {
    return p.zy.size;
  }
  if (p.words) {
    return plural(p.words.length, "word");
  }
  return p.lines ? plural(p.lines.length, "line") : plural(lsHave(p)[1], "question");
}

/** three lines of a dialogue to say aloud after it, by their place: from its start, middle and end, and short enough to say in one
    breath where there are any */
function lsAloud(lines: LsSay[]): number[] {
  const len = (i: number) => (lines[i].zh.match(/[\u3400-\u9fff]/g) || []).length;
  const fit = lines.map((_, i) => i).filter(i => len(i) > 3 && len(i) < 21);
  const from = fit.length >= 3 ? fit : lines.map((_, i) => i).sort((a, b) => len(a) - len(b)).slice(0, 3).sort((a, b) => a - b);
  return from.length < 4 ? from : [0, 1, 2].map(k => from[Math.floor((k + .5) * from.length / 3)]);
}
/** a run cut into groups of about LS_GROUP, none left with one word alone */
function lsGroups(ws: string[]): string[][] {
  const n = Math.max(1, Math.round(ws.length / LS_GROUP));
  return Array.from({ length: n }, (_, i) => ws.slice(Math.floor(i * ws.length / n), Math.floor((i + 1) * ws.length / n)));
}
/** a part as its steps. opt: its optional questions; l: its lesson, when that isn't the open one */
function lsCuts(p: LsPart, opt = false, l: Lesson = ls.l!): LsStep[] {
  if (p.zy) {
    return zyCuts(p);
  }
  if (p.words) {
    // people's names come last: the words to use come first
    const name = (w: string) => l.words[w][2] === "Name";
    // the ones the book introduces are met together, right before their dialogue (people.ts)
    const who = p.words.filter(w => pplOf(l, w));
    const rest = p.words.filter(w => !who.includes(w));
    const groups = [...(rest.length ? lsGroups([...rest.filter(w => !name(w)), ...rest.filter(name)]) : []), ...(who.length ? [who] : [])];
    const last = groups.findLast(g => g !== who);
    return groups.flatMap((g, i) => [
      ...(i ? [] : xcCuts(p, "start", g)),
      ...g.map((w, n): LsStep => ({ k: "word", key: "w" + w, w, g, n, of: g.length })),
      ...lsMix(g).map((w, n): LsStep => ({ k: "try", key: "t" + w, w, g, n, of: g.length })),
      // how tones change, right after the words that need it
      ...(g === last ? [...toneCuts(p, g), ...xcCuts(p, undefined, g)] : []),
    ]);
  }
  if (!p.sets) {
    const say = lsAloud(p.lines || []);
    return [...xcCuts(p, "start"), { k: "text", key: "text", n: 0, of: 1 }, ...say.map((i, n): LsStep => ({ k: "say", key: "s" + i, line: p.lines![i], n, of: say.length })), ...xcCuts(p)];
  }
  return p.sets.flatMap((s, i): LsStep[] => !!s.opt !== opt ? [] : [
    ...(s.text || s.ex || s.vid ? [{ k: "rule", key: "r" + i, s, n: i, of: p.sets!.length } satisfies LsStep] : []),
    ...s.items.map((it, n): LsStep => ({ k: "ask", key: it.id, s, it, n, of: s.items.length })),
    // nothing of these is kept: a set is done by its own questions
    ...(s.not || []).map((_, n): LsStep => ({ k: "not", key: `n${i}.${n}`, s, n, of: s.not!.length })),
  ]);
}

/** one thing of a part, opened from Practise by its key: o2: its third set of questions, r2: that set's rule, x…: a card, tone,
    char: the part's rule or character card */
function soloCuts(p: LsPart, key: string): LsStep[] {
  const s = /^[or]\d+$/.test(key) ? p.sets?.[+key.slice(1)] : undefined;
  if (s) {
    const all = lsCuts({ ...p, sets: [s] }, !!s.opt);
    return key[0] === "r" ? all.filter(x => x.k === "rule" || x.k === "not") : all;
  }
  const c = p.cards?.find(x => "x" + x.id === key);
  return c ? xcSteps(c) : key === "tone" ? toneCuts(p, []) : key === "char" ? partCuts(p) : [];
}

/* ---------- where it was left ---------- */
const lsSpot = () => ls.g + (ls.half || "");
/** the step a part opens at: the one it was left at, else its first question not answered yet (with its rule before it) */
function lsFrom(p: LsPart, steps: LsStep[]): number {
  if (lsPartDone(p) && !lsw.opt) {
    return 0;
  }
  const [id, key] = (lsMap("lsSp") as unknown as Record<string, string>)[lsSpot()]?.split("|") || [];
  const was = id === p.id ? steps.findIndex(s => s.key === key) : -1;
  if (was >= 0) {
    return was;
  }
  const first = steps.findIndex(s => s.it && !lsDone(s.it.id));
  return first > 0 && steps[first - 1].k === "rule" ? first - 1 : Math.max(0, first);
}
/** the open part as today's piece of it: only what isn't done, up to where the piece ends. Gives the step to start at */
function lsToday(p: LsPart, day: DayStop): number {
  const keys = lsw.steps.map(s => s.key);
  const [id, key] = String(lsMap("lsSp")[lsSpot()] ?? "").split("|");
  // a plan kept from before an update can name a step the lesson no longer has: from its start, to its end
  const from = Math.max(0, keys.indexOf(day.a));
  const end = day.z ? keys.indexOf(day.z) : -1;
  const to = end < 0 ? keys.length : end;
  const was = id === p.id ? keys.indexOf(key) : -1;
  let at = keys[was >= from && was < to ? was : from];
  lsw.late = new Set(keys.slice(to));
  if (p.sets) {
    // a question answered before isn't asked twice, and what else belongs to a set comes with its questions
    const left = lsw.steps.filter(s => !s.it || !lsDone(s.it.id));
    lsw.steps = left.filter(s => s.it || left.some(x => x.it && x.s === s.s));
    at = keys.slice(keys.indexOf(at)).find(k => lsw.steps.some(s => s.key === k)) || "";
  }
  return Math.max(0, lsw.steps.findIndex(s => s.key === at));
}
/** the lesson to go on with is this one, at part i; not for an older lesson's dialogue read once more on the ride */
function lsAtSet(i: number) {
  if (!rideIn()?.again) {
    pickSet("at:" + lsSpot(), String(i));
  }
}
function lsKeep() {
  if (ls.solo) {
    return;
  }
  const p = ls.l!.parts[ls.at];
  LS.set("lsSp", JSON.stringify({ ...lsMap("lsSp"), [lsSpot()]: p.id + "|" + lsw.steps[lsw.s].key }));
}
/** a first try at a question of this lesson, and the words of a missed one: for the end of the lesson */
interface LsTry { n: number; ok: number; miss: Record<string, number> }
const lsTryGet = (): LsTry => (lsMap("lsTry") as unknown as Record<string, LsTry>)[lsSpot()] || { n: 0, ok: 0, miss: {} };
function lsTried(id: string, ok: boolean, words: string[]) {
  if (ls.solo) {
    return;
  }
  const t = lsTryGet();
  if (!lsw.tried.has(id)) {
    lsw.tried.add(id);
    t.n++;
    t.ok += +ok;
  }
  if (!ok) {
    words.filter(w => ls.l!.words[w]).forEach(w => t.miss[w] = (t.miss[w] || 0) + 1);
  }
  LS.set("lsTry", JSON.stringify({ ...lsMap("lsTry"), [lsSpot()]: t }));
}

/** the questions already counted today: each once a day, however often it comes back or the lesson is opened again */
interface LsDay { d: string; ids: string[] }
/** the first try at a question is an answer of the day, like a card's: for the streak and the timetable */
function lsCount(id: string, ok: boolean) {
  const was = lsMap("lsDay") as unknown as Partial<LsDay>;
  const ids = was.d === today() ? was.ids! : [];
  if (ids.includes(id)) {
    return;
  }
  LS.set("lsDay", JSON.stringify({ d: today(), ids: [...ids, id] } satisfies LsDay));
  LS.set("lastEdit", String(Date.now()));
  logBump(today(), 1, +ok).catch(saveFail);
}

/* ---------- the frame: header, footer, the sides on a computer ---------- */
/** nothing but the main button in the footer, and nothing at the sides */
function lsBare() {
  lsw.next = null;
  $("lsbn").classList.add("hid");
  $("lsbn").replaceChildren();
  $("lsf").className = "ls-f";
  $("lsq").classList.add("hid");
  $("lsfr").querySelector(".ls-pb")?.remove();
  $("lsnx").classList.remove("hid", "ls-skip");
  $("lsnx").disabled = false;
  $("lsl").replaceChildren();
  $("lsr").replaceChildren();
}
/** the main button: what it says and does */
function lsBtnMain(t: string, f: () => void, off = false) {
  $("lsnx").textContent = t;
  $("lsnx").disabled = off;
  lsw.next = f;
}
/** the quiet button beside it */
function lsBtnQuiet(t: string, f: () => void, icon = "") {
  const b = $("lsq");
  b.innerHTML = icon ? ic(icon) : "";
  b.append(t);
  b.onclick = f;
  b.classList.remove("hid");
}

/** a part's sign on the line until it is done: what it is, or a zhuyin stop's number */
function lsSign(p: LsPart, i: number) {
  return p.type === "zy" ? String(i + 1) : ic(p.type === "vocab" ? "keys" : p.type === "text" ? "book" : /^Grammar/.test(p.en) ? "bulb" : /^Listening/.test(p.en) ? "headphones" : "pen");
}
/** the lesson's stops down its line, drawn as the line page's parts; a tap opens one. press: the part stamped just now */
function lsRoute(now: number, press = -1): HTMLElement {
  const parts = ls.l!.parts;
  const ol = lsEl("ol", "ls-line lp-pts");
  // the line is coloured up to a part when the one above it is done
  let up = false;
  for (const i of lsOrder(parts)) {
    const p = parts[i];
    const done = lsPartDone(p);
    const [ok, all] = lsHave(p);
    const b = lsBtn("lp-pt", "", () => lsGo(i));
    const sign = lsEl("span", "lp-ci");
    sign.setAttribute("aria-hidden", "true");
    sign.innerHTML = done ? ic("check") : lsSign(p, i);
    const en = lsEl("small", "", p.en);
    const st = done ? inkDone(press === i) : lsEl("em", "", ok ? `${ok} of ${all}` : lsSize(p));
    b.append(sign, lsZhText(p.zh, "b"), en, st);
    const li = lsEl("li", (done ? "done dn" : "to") + (i === now ? " next" : "") + (up ? " up" : ""), b);
    up = done;
    if (i === now) {
      b.setAttribute("aria-current", "step");
    }
    ol.append(li);
    const more = (p.sets || []).filter(s => s.opt);
    if (done && more.length) {
      const n = more.reduce((a, s) => a + s.items.length, 0);
      const x = lsBtn("lp-pt", "", () => lsGo(i, true));
      x.append(lsEl("span", "", "Extra: " + p.en.toLowerCase()), lsEl("em", "", plural(n, "question")));
      ol.append(lsEl("li", "ls-xt up dn", x));
    }
    for (const it of done && !ls.l!.zy ? prItems(ls.g, { ...ls.l!, parts: [p] }, true).filter(x => x.kind === "read" || x.kind === "char") : []) {
      const x = lsBtn("lp-pt", "", () => lsXt(it));
      x.append(lsEl("span", "", ...zhRuns("Extra: " + it.t)), lsEl("em", "", it.kind === "char" ? "Characters" : it.fresh ? it.d : "Read"));
      ol.append(lsEl("li", "ls-xt up dn", x));
    }
  }
  return ol;
}
const lsZhText = (t: string, tag = "span") => Object.assign(lsEl(tag, "", t), { lang: "zh-TW" });

/** a word the book writes two ways: the main form, and the other as printed. "臺灣（＝台灣）" → 臺灣 and （＝台灣） */
function wordForms(h: string): [string, string] {
  const other = (h.match(/（[^）]*）|\([^)]*\)/g) || []).join("");
  const main = h.replace(/（[^）]*）|\([^)]*\)/g, "").trim();
  if (main && other) {
    return [main, other];
  }
  const at = h.indexOf("＝");
  return at > 0 ? [h.slice(0, at), h.slice(at)] : [h, ""];
}
/** a word in a list: the main form large, the other small under it */
function wordB(h: string, tag = "b"): HTMLElement {
  const [main, other] = wordForms(h);
  const b = lsZhText(main, tag);
  b.classList.toggle("wl", [...main].length > 4);
  if (other) {
    b.append(lsEl("small", "wf", other));
  }
  return b;
}
/** a list's pinyin: of the main form alone */
const pyMain = (p: string) => wordForms(p)[0];

/** how far the open part is walked, 0 to 1: the bar and the train both go by it */
const lsFar = () => (lsw.s + +lsw.told) / lsw.steps.length;
/** a part's end is worth this many steps of the train: finishing one is the bigger ride */
const LS_LONG = 2;
/** where the train is and how long the lesson's ride is, in steps: every step moves it */
function lsWay(o: number[]): { gone: number; all: number } {
  const size = (i: number) => lsCuts(ls.l!.parts[i]).length;
  const long = (is: number[]) => is.reduce((n, i) => n + size(i) + LS_LONG, 0);
  const all = long(o);
  if (lsw.v === "end") {
    return { gone: all, all };
  }
  const here = long(o.slice(0, o.indexOf(ls.at)));
  const done = lsw.v === "hand" && lsPartDone(ls.l!.parts[ls.at]);
  const gone = lsw.v === "again" ? all : lsw.v === "hub" ? here : here + (done ? size(ls.at) + LS_LONG : size(ls.at) * lsFar());
  // the platform is for the lesson's end alone
  return { gone: Math.min(gone, all - LS_LONG), all };
}
/** the header: the parts as segments, the one open filled as far as it is walked */
function lsNav() {
  const parts = ls.l!.parts;
  if (ls.solo) {
    lsRide(PR_LISTS[ls.solo.kind].tzh, PR_LISTS[ls.solo.kind].t, 0, 1, false, { gone: (lsw.s + +lsw.told) / lsw.steps.length, all: 1 });
    $("lsct").textContent = "";
    const bar = lsEl("span", "one");
    bar.style.setProperty("--k", Math.round(100 * lsFar()) + "%");
    $("lsn").replaceChildren(bar);
    return;
  }
  const o = lsOrder(parts);
  const at = lsw.v === "end" ? o.length - 1 : o.indexOf(ls.at);
  const now = parts[ls.at];
  if (lsw.v === "part") {
    lsRide(now.zh, now.en, at, o.length, false, lsWay(o));
  } else {
    lsRide(ls.zh, ls.en, at, o.length, lsw.v === "end", lsWay(o));
  }
  $("lsn").replaceChildren(...o.map((i, k) => {
    const p = parts[i];
    const done = lsPartDone(p);
    // today's piece of a part is over: the bar stays where it was left
    const here = i === ls.at && (lsw.v === "part" || (lsw.v === "hand" && !done));
    const b = lsBtn(here ? "one" : done || lsw.v === "end" ? "on" : "", "", () => lsGo(i));
    b.classList.toggle("ls-dn", done);
    if (here) {
      b.style.setProperty("--k", Math.round(100 * lsFar()) + "%");
      b.setAttribute("aria-current", "step");
    }
    b.setAttribute("aria-label", `${k + 1}. ${p.zh} ${p.en}${done ? ", done" : ""}`);
    b.title = p.zh + " " + p.en;
    return b;
  }));
}

/* ---------- moving on ---------- */
/** the lesson was opened: at the step it was left at, or at its line of stops when it is new or finished */
function lsOpen(part?: number) {
  const g = lsSpot();
  const parts = ls.l!.parts;
  lsw.tried.clear();
  lsw.knew.clear();
  lsw.redo = lsw.past = false;
  lsw.mile = [];
  lsw.due = [];
  const run = ls.run;
  void dueBooks().then(x => {
    if (run === ls.run) {
      lsw.due = x;
    }
  }, () => undefined);
  if (part !== undefined && parts[part]) {
    lsGo(part);
    return;
  }
  const was = Math.min(lsMap("lsAt")[g] ?? -1, parts.length - 1);
  ls.at = was < 0 ? lsOrder(parts)[0] : was;
  if (was < 0 || parts.every(lsPartDone)) {
    lsHub(lsOrder(parts)[0]);
    return;
  }
  lsGo(ls.at);
}
/** opens part i of the lesson's file, where it was left. opt: its optional questions */
function lsGo(i: number, opt = false) {
  const p = ls.l!.parts[i];
  rideTo_(i);
  ls.at = i;
  lsw.had = lsPartDone(p);
  lsw.v = "part";
  lsw.past = false;
  lsw.opt = opt;
  lsw.steps = lsCuts(p, opt);
  lsw.late.clear();
  const today = opt ? undefined : rideHere();
  lsw.s = today ? lsToday(p, today) : lsFrom(p, lsw.steps);
  lsw.ln = 0;
  lsw.rep = false;
  lsAtSet(i);
  lsDraw();
}
/** an extra opened from the lesson's own stops */
function lsXt(it: PrItem) {
  ls.solo = { id: it.id, key: it.key, kind: it.kind, at: ls.at, hub: lsw.v !== "part" || lsw.opt };
  lsSolo();
}
/** and back to where the lesson was */
function lsSoloBack() {
  const { at, hub } = ls.solo!;
  lsHush();
  ls.solo = null;
  if (hub) {
    lsHub(at!);
  } else {
    lsGo(at!);
  }
}
/** the one thing asked for from Practise (ls.solo): its steps alone, and back there after them */
function lsSolo() {
  const { id, key } = ls.solo!;
  const i = ls.l!.parts.findIndex(p => p.id === id);
  lsw.steps = i < 0 ? [] : soloCuts(ls.l!.parts[i], key);
  if (!lsw.steps.length) {
    closeLesson();
    return;
  }
  if (key === "char") {
    partAhead([ls.l!.parts[i]]);
  }
  ls.at = i;
  lsw.tried.clear();
  lsw.mile = [];
  lsw.due = [];
  lsw.late.clear();
  lsw.v = "part";
  lsw.opt = true;
  lsw.past = lsw.redo = lsw.had = false;
  // questions answered before aren't asked again, while some are left
  const first = lsw.steps.findIndex(s => s.it && !lsDone(s.it.id));
  lsw.s = first > 0 && lsw.steps.slice(0, first).some(s => s.it) ? first : 0;
  lsw.ln = 0;
  lsw.rep = false;
  lsDraw();
}
/** the lesson's line, part i next */
function lsHub(i: number) {
  ls.at = i;
  lsw.v = "hub";
  lsAtSet(i);
  lsDraw();
}
/** to step s of the open part, or past its end */
function lsTo(s: number) {
  const mile = lsw.mile.shift();
  if (mile) {
    lsMile(mile, s);
    return;
  }
  // "Can’t listen now" (ask.ts): no speaking either, today; and no check of a word known already
  while ((askHush() && lsw.steps[s]?.k === "say") || (lsw.steps[s]?.k === "try" && lsw.knew.has(lsw.steps[s].w!))) {
    s++;
  }
  if (s < lsw.steps.length && !lsw.late.has(lsw.steps[s].key)) {
    lsw.s = s;
    lsDraw();
    $("lsm").focus({ preventScroll: true });
    return;
  }
  lsPast(s);
}
/** a small milestone was reached: its stamp, before step s */
function lsMile(k: InkMile, s: number) {
  lsHush();
  lsShut();
  lsBare();
  $("ls").dataset.v = "mile";
  const box = lsEl("div", "ls-w ls-in-w ls-end", ...inkMile(k));
  $("lsm").replaceChildren(box);
  $("lsm").scrollTop = 0;
  lsBtnMain("Go on", () => lsTo(s));
  lsBtnQuiet("Stop for now", () => {
    const p = ls.l!.parts[ls.at];
    if (s < lsw.steps.length) {
      lsw.s = s;
      lsKeep();
    } else if (p.type !== "sets" && !ls.solo) {
      lsMark(p.id);
    }
    closeLesson();
  });
  $("lsm").focus({ preventScroll: true });
}
/** nothing of the lesson is left. On a ride its words count once each was started, wherever that was (ride.ts) */
const lsAllDone = () => ls.l!.parts.every(p => lsPartDone(p) || (lsRiding() && ls.g === ride!.g && ls.half === ride!.half && ride!.known!.has(p.id)));
/** the open lesson is the one Home's ride opened */
const lsRiding = () => !!rideIn();
/** what is worth doing after a lesson or a part of it, one tap away and never forced: the ride's next stop, else the
    reviews due (filbert, 2026-12-30) */
function lsUp(): { t: string; go: () => void } | null {
  if (lsRiding()) {
    const s = rideThen();
    return s ? { t: "Next: " + rideSays(s), go: () => {
      if (s.day?.g === ls.g && s.day.half === ls.half) {
        ride!.at = ride!.stops.indexOf(s);
        lsGo(s.day.part);
        return;
      }
      lsLeave();
      void rideNext();
    } } : null;
  }
  const rev = ls.l!.zy ? null : rideDue(lsw.due, null);
  return rev && { t: "Next: " + rideSays(rev), go: () => {
    lsLeave();
    ride = null;
    void runPile();
  } };
}
/** the open part is walked through, or today's piece of it, up to step s */
function lsPast(s = lsw.steps.length) {
  if (ls.solo) {
    if (ls.solo.kind === "read") {
      prSee({ g: ls.g, ...ls.solo });
    }
    sfx("pick");
    closeLesson();
    return;
  }
  const parts = ls.l!.parts;
  const p = parts[ls.at];
  const today = lsw.opt ? undefined : rideHere();
  const part = s >= lsw.steps.length;
  // read and words are done by walking through; exercises only by their answers
  if (part && p.type !== "sets") {
    lsMark(p.id);
  }
  if (p.words) {
    lsMakes(part ? p.words : today!.ws!);
  }
  if (!part) {
    lsw.s = s;
    lsKeep();
  } else if (!lsPartDone(p)) {
    // questions skipped, or missed each time: the part opens at the first of them, not at its end again
    LS.set("lsSp", JSON.stringify(Object.fromEntries(Object.entries(lsMap("lsSp")).filter(x => x[0] !== lsSpot()))));
  }
  if (today) {
    rideOk();
  }
  if (today?.again && rideThen()) {
    // a dialogue of an older lesson, read once more: nothing of that lesson is done now
    sfx("pick");
    lsw.v = "hand";
    lsw.hand = [];
    lsw.stamp = -1;
    lsDraw();
    $("lsm").focus({ preventScroll: true });
    return;
  }
  const all = lsAllDone();
  // the last one goes to the lesson's own stamp
  lsw.stamp = !all && !lsw.had && lsPartDone(p) ? ls.at : -1;
  const o = lsOrder(parts);
  if (all && lsw.redo && ls.at !== o.at(-1)) {
    sfx("pick");
    lsHub(o[o.indexOf(ls.at) + 1]);
    $("lsm").focus({ preventScroll: true });
    return;
  }
  if (all) {
    if (lsw.opt) {
      lsHub(ls.at);
      return;
    }
    lsw.pressed = false;
    lsw.redo = false;
    lsw.fresh = !lsMap("lsFin")[lsSpot()];
    // kept here too, not only when Home plans a ride: Next goes straight on to the next lesson
    if (!ls.l!.zy && !ls.l!.to && parts.every(lsPartDone) && lsAdd("lsFin", [lsSpot()])) {
      LS.set("lastEdit", String(Date.now()));
    }
    // on a ride a finished lesson is read once more first
    lsAgain(lsw.fresh && today ? o.filter(i => parts[i].lines) : []);
    return;
  }
  if (today) {
    sfx("pick");
    if (!rideThen()) {
      lsLeave();
      void rideNext();
      return;
    }
    lsw.v = "hand";
    lsw.hand = p.words ? (part ? p.words : today.ws!) : [];
    lsDraw();
    $("lsm").focus({ preventScroll: true });
    return;
  }
  const next = lsRiding() ? rideThen()?.day : undefined;
  const left = next?.g === ls.g && next.half === ls.half ? next.part : [...o.slice(o.indexOf(ls.at) + 1), ...o].find(i => !lsPartDone(parts[i]))!;
  sfx("pick");
  lsw.past = !lsw.redo;
  lsHub(left);
  $("lsm").focus({ preventScroll: true });
}
/** the dialogues of a finished lesson once more, without pinyin or English, then its stamp. is: their parts */
function lsAgain(is: number[]) {
  const i = is.shift();
  lsw.v = i === undefined ? "end" : "again";
  lsw.ln = 0;
  lsw.rep = false;
  if (i !== undefined) {
    ls.at = i;
    lsw.next2 = () => lsAgain(is);
  }
  lsDraw();
  $("lsm").focus({ preventScroll: true });
}
$("lsnx").onclick = () => {
  if (ls.test) {
    stNext();
    return;
  }
  lsw.next?.();
};

/* ---------- drawing ---------- */
/** the open screen again, as things stand */
function lsDraw() {
  lsHush();
  lsShut();
  lsBare();
  lsw.told = false;
  const box = lsEl("div", "ls-w ls-in-w");
  const parts = ls.l!.parts;
  const p = parts[ls.at];
  $("ls").dataset.v = lsw.v === "part" ? lsw.steps[lsw.s].k : lsw.v;
  if (lsw.v === "part") {
    lsKeep();
    // the board above says it: here for screen readers
    const h = lsEl("h2", "tt-k", p.zh + " ", Object.assign(lsEl("small", "", p.en), { lang: "en" }));
    h.lang = "zh-TW";
    box.append(h);
    const st = lsw.steps[lsw.s];
    ({ text: lsText, say: lsAloudIt, word: lsMeet, try: lsTryIt, rule: lsRule, ask: lsAsk, zsym: zyMeet, ztrap: zyTrap, zpick: zyPickIt, zhear: zyPickIt, zread: zyRead, ztype: zyTyping, tone: toneShow, tsaid: toneAsk, char: partShow, cask: partAsk, not: lsNot, card: xcShow, cardq: xcAsk })[st.k](box, p, st);
    if (ls.solo && lsw.s === lsw.steps.length - 1 && ["rule", "card", "not"].includes(st.k)) {
      // nothing comes after it
      $("lsnx").textContent = "Done";
    }
  } else if (lsw.v === "hub") {
    lsStart(box);
  } else if (lsw.v === "hand") {
    lsHand(box, p);
  } else if (lsw.v === "again") {
    box.append(lsEl("p", "ls-sub", "Once more, now without pinyin or English. Tap a word you don’t know."));
    lsText(box, p);
    lsBtnMain("Go on", lsw.next2!);
  } else {
    lsEnd(box);
  }
  if (lsw.v !== "hub" && !ls.solo) {
    $("lsl").append(lsEl("h3", "", ls.en.split(" · ")[0]), lsRoute(ls.at));
  }
  $("lsm").replaceChildren(box);
  $("lsm").scrollTop = 0;
  lsw.stamp = -1;
  lsNav();
}

/** the lesson's line: where it starts, and where it can be left between two parts */
function lsStart(box: HTMLElement) {
  const p = ls.l!.parts[ls.at];
  const begun = ls.l!.parts.some(x => lsPartDone(x) || lsHave(x)[0]);
  const all = ls.l!.parts.every(lsPartDone) && !lsw.redo;
  box.append(lsZhText(ls.l!.zh || ls.zh, "h2"), lsEl("p", "ls-sub", ls.l!.zy && !begun ? "Zhuyin branch. You don’t need it for the lessons: it is how Taiwan spells sounds, and types them." : ls.en), lsRoute(all ? -1 : ls.at, lsw.stamp));
  const up = lsw.past && !all ? lsUp() : null;
  if (up) {
    lsBtnMain(up.t, up.go);
    lsBtnQuiet("Go on: " + p.en, () => lsGo(ls.at));
    return;
  }
  lsBtnMain(all ? "Go through it again" : begun ? "Go on: " + p.en : "Start: " + p.en, () => {
    if (all) {
      // from its first stop to its last, and its first tries are counted anew
      lsw.redo = true;
      lsw.tried.clear();
      const t: Record<string, number> = { ...lsMap("lsTry") };
      delete t[lsSpot()];
      LS.set("lsTry", JSON.stringify(t));
    }
    lsGo(ls.at);
  });
  if (begun) {
    lsBtnQuiet(all ? "Close" : "Stop for now", closeLesson);
  } else if (ls.l!.zy) {
    lsBtnQuiet("Not now", closeLesson);
  } else if (!lsMap("lsFin")[lsSpot()] && ls.stop?.code) {
    // known already: a test instead of the whole lesson (stop.ts)
    lsBtnQuiet("Skip it with a test", () => void openStop(ls.stop!.code!, ls.did));
  }
}

/** a stop of Home's ride is done: its words, and the next stop. One tap goes on, and it can always be left here */
function lsHand(box: HTMLElement, p: LsPart) {
  const s = rideThen()!;
  const last = s.k !== "part";
  const ws = lsw.hand.filter(w => !lsw.knew.has(w));
  const done = lsPartDone(p);
  const press = lsw.stamp === ls.at;
  // the day's line, where it shows, has the mark; else the heading does
  const line = last || !ws.length;
  const mark = done && !line ? [inkDone(press)] : [];
  // the heading says it in words
  mark[0]?.setAttribute("aria-hidden", "true");
  box.append(lsEl("h2", "ls-hd", last ? "Today’s lesson is done" : done ? p.en + " is done" : `${plural(ws.length || lsHave(p)[0], ws.length ? "word" : "question")} done`, ...mark));
  if (ws.length) {
    const row = lsEl("div", "ls-tiles ls-hw", ...ws.map(w => {
      const b = lsTile([w]);
      b.onclick = () => {
        lsWord(w, b);
        void lsSay(w);
      };
      return b;
    }));
    box.append(lsEl("p", "ls-sub", ws.length === 1 ? "It comes back tomorrow. You won’t meet it as a new word again." : `These ${ws.length} come back tomorrow. You won’t meet them as new words again.`), row, lsEl("p", "ls-sub", "Tap one to hear it."));
  }
  if (last) {
    if (s.k === "rev") {
      box.append(lsEl("p", "ls-sub", `${plural(s.n!, "word")} ${s.n === 1 ? "is" : "are"} due, about ${s.min} min.`));
    }
    box.append(dayLine(s, press));
  } else if (line) {
    box.append(lsEl("p", "ls-sub", "Your place is kept, so you can stop here."), dayLine(s, press));
  }
  const up = lsUp()!;
  $("lsf").classList.add("ls-col");
  lsBtnMain(up.t, up.go);
  lsBtnQuiet("Stop for today", lsStop);
}
/** the ride is left here for today: what it came to */
function lsStop() {
  lsLeave();
  void dayEnd();
}

/** every part is done */
function lsEnd(box: HTMLElement) {
  if (ls.l!.zy) {
    zyEnd(box);
    return;
  }
  const l = ls.l!;
  const t = lsTryGet();
  const no = l.to ? l.en : `Lesson ${l.n}${ls.half ? ", part " + ls.half : ""}`;
  const { big, book } = inkEnd(lsw.pressed);
  lsw.pressed = true;
  box.classList.add("ls-end");
  box.append(big, lsEl("h2", "", (book ? "Book " + l.book : no) + " is done"), lsEl("p", "ls-sub", book ? "Every lesson of it, to the last stop." : l.en));
  const facts = [
    [l.parts.reduce((a, p) => a + (p.words?.length || 0), 0), "word"],
    [l.parts.filter(p => p.lines).length, "dialogue"],
    [l.parts.filter(p => /\.g$/.test(p.id)).reduce((a, p) => a + lsMain(p).length, 0), "grammar point"],
  ].filter(x => x[0]) as [number, string][];
  box.append(lsEl("div", "ls-facts", ...facts.map(([n, what]) => lsEl("div", "", lsEl("b", "", String(n)), lsEl("small", "", what + (n === 1 ? "" : "s"))))));
  const top = Object.entries(t.miss).sort((a, b) => b[1] - a[1]).map(x => x[0]).slice(0, 4);
  if (top.length) {
    box.append(lsEl("p", "ls-sub", "Missed most. These come first in your reviews."), lsEl("div", "ls-tiles", ...top.map(w => {
      const b = lsTile([w]);
      b.onclick = () => lsWord(w, b);
      return b;
    })));
  }
  if (l.can && ls.half !== 1) {
    box.append(xcCan(l.can));
  }
  const up = lsUp();
  $("lsf").classList.add("ls-col");
  if (lsRiding()) {
    lsBtnMain(up ? up.t : "Go on", up ? up.go : () => {
      lsLeave();
      void rideNext();
    });
    if (up) {
      lsBtnQuiet("Stop for today", lsStop);
    }
    return;
  }
  const on = lsAfter();
  const next = () => void openLesson(on!.g, ls.did, on!.half);
  if (up) {
    lsBtnMain(up.t, up.go);
    lsBtnQuiet(on ? "On to " + on.t : "Close", on ? next : closeLesson);
  } else if (on) {
    lsBtnMain("Next: " + on.t, next);
    lsBtnQuiet("Close", closeLesson);
  } else {
    lsBtnMain("Done", closeLesson);
  }
}
/** the stop after this one on the line that is a lesson too */
function lsAfter(): { g: string; half?: 1 | 2; t: string } | null {
  const { book, n } = ls.l!;
  if (ls.half === 1) {
    return { g: ls.g, half: 2, t: `Lesson ${n}, part 2` };
  }
  const g = `B${book}L${pad2(n + 1)}`;
  if (!lsHas(g)) {
    return null;
  }
  return { g, half: lineStops(book - 1).some(s => s.lesson === n + 1 && s.plan?.half) ? 1 : undefined, t: "Lesson " + (n + 1) };
}

/* ---------- words ---------- */
/** the first line of the lesson's texts with this word, when it is short enough to read as an example */
function lsSeen(w: string) {
  return ls.l!.parts.flatMap(p => p.lines || []).filter(x => x.zh.split(" ").includes(w)).sort((a, b) => a.zh.length - b.zh.length).find(x => x.zh.length < 70);
}
/** the big card of a word */
function lsCard(w: string) {
  const [py, en, ps] = ls.l!.words[w];
  const cut = lsEl("div", "ls-hero");
  cut.lang = "zh-TW";
  cut.append(...lsOver(w, pyShow(w, py, en)));
  // the pitch line of each syllable, between it and its character
  const sy = pySyls(py);
  const cols = cut.querySelectorAll(".ls-k .ls-py");
  if (sy.length === cols.length) {
    cols.forEach((c, i) => c.insertAdjacentHTML("afterend", pitchSvg(sy[i].t)));
  }
  cut.classList.toggle("long", w.length > 3);
  const snd = lsBtn("ls-rd big", "", () => void lsSay(w));
  snd.innerHTML = ic("volume");
  snd.setAttribute("aria-label", "Hear it");
  const m = lsEl("p", "ls-mean", en);
  if (ps) {
    m.prepend(posChip(ps));
  }
  return lsEl("div", "ls-card", cut, snd, m);
}
/** the words met together, at the side on a computer */
function lsSide(g: string[], now: string) {
  $("lsr").append(lsEl("h3", "", "Words in this group"), ...g.map(w => {
    const [py, en] = ls.l!.words[w];
    const b = lsZhText(w, "b");
    const r = lsEl("div", "ls-wd" + (w === now ? " on" : ""), b, lsEl("span", "", pyNode(pyShow(w, py, en)), lsEl("small", "", en)), lsSnd(w));
    return r;
  }));
}
const lsDots = (n: number, of: number, what: string) => {
  const d = lsEl("div", "ls-dots", ...Array.from({ length: of }, (_, i) => lsEl("i", i <= n ? "on" : "")));
  d.setAttribute("role", "img");
  d.setAttribute("aria-label", `${what} ${n + 1} of ${of}`);
  return d;
};

/** a line of the dialogue just read, said aloud: listen, say it, compare. Never graded, and nothing of it is kept */
function lsAloudIt(box: HTMLElement, _p: LsPart, st: LsStep) {
  const { zh, en, au } = st.line!;
  const card = lsEl("div", "ls-aloud", lsZh(zh), lsEl("p", "ls-en", en));
  box.append(lsDots(st.n, st.of, "Line to say"), lsEl("p", "ls-ask", "Listen, say it, then compare."), card, lsListen("The recording", lsPlain(zh), au), lsRecord());
  const last = st.n === st.of - 1;
  lsBtnMain(last ? "Next" : "Next line", () => lsTo(lsw.s + 1));
  lsBtnQuiet("Skip speaking", () => lsTo(lsw.steps.findLastIndex(x => x.k === "say") + 1));
}

function lsMeet(box: HTMLElement, p: LsPart, st: LsStep) {
  const w = st.w!;
  const who = pplOf(ls.l, w);
  if (who) {
    box.append(lsDots(st.n, st.of, "Person"), lsEl("p", "ls-ask", st.of > 1 ? "Meet the people in the next dialogue" : "Meet someone in the next dialogue"), pplCard(who, w));
  } else {
    box.append(lsDots(st.n, st.of, "Word"), lsCard(w));
  }
  const x = lsSeen(w);
  if (x) {
    const line = lsLine(x.zh, lsEn() ? x.en : "", x.au);
    line.querySelectorAll<HTMLElement>(".ls-c").forEach(c => c.classList.toggle("hi", c.getAttribute("aria-label") === w));
    box.append(lsEl("div", "ls-seen", lsEl("p", "ls-sub", "You will meet it here"), line));
  }
  if (ls.known.has(w)) {
    const k = lsEl("p", "ls-know");
    k.innerHTML = ic("check");
    k.append("You know this one");
    box.append(k);
  }
  lsSide(st.g!, w);
  const left = st.g!.filter(x => !lsw.knew.has(x)).length;
  if (!who && !ls.known.has(w)) {
    lsBtnQuiet("I know this word", () => void lsKnow(w));
  }
  lsBtnMain(who ? st.n < st.of - 1 ? "Next person" : st.of > 1 ? "Who is who?" : "Who is this?" : st.n < st.of - 1 ? "Next word" : !left ? "Go on" : `Try the ${["", "word", "two", "three", "four", "five", "six", "seven"][left]}${left > 1 ? " words" : ""}`, () => lsTo(lsw.s + 1));
  if ($("ap").checked) {
    void lsSay(w);
  }
}

/** this word is known already: no check now, and its card comes back in about two weeks (knowWord) */
async function lsKnow(w: string) {
  lsw.knew.add(w);
  ls.known.add(w);
  const { did, g } = ls;
  const c = ls.l!.words[w]?.[3] || w;
  sfx("pick");
  lsTo(lsw.s + 1);
  metQ = metQ.then(async () => {
    const d = await dbGet("decks", did);
    const p: Prog = await progNow(did) || { id: did, c: {} };
    const m = d ? rideMode(d) : "h";
    const i = d ? metAt(d, g, c) : -1;
    const was = d && i >= 0 ? getRec(p, m, i) : null;
    if (d && i >= 0 && usable(d.cards[i], m, false) && (!was || isMet(was))) {
      knowSays(w, await knowWord(d, p, m, i));
    }
  }).catch(saveFail);
  await metQ;
}

/** these words are met: from tomorrow they come back as reviews (met.ts) */
const lsMakes = (ws: string[]) => metAdd(ls.did, ls.g, ws.map(w => ls.l!.words[w]?.[3] || w));

/** a check of a word just met: which one means this, which one is said, what this one means */
function lsTryIt(box: HTMLElement, p: LsPart, st: LsStep) {
  const w = st.w!;
  const { words } = ls.l!;
  const who = pplOf(ls.l, w);
  if (who) {
    lsTryWho(box, st, who);
    return;
  }
  const en = words[w][1];
  const far = [...lsMix(st.g!), ...lsMix(p.words!), ...lsMix(Object.keys(words))].filter((x, i, a) => a.indexOf(x) === i && words[x][1] && words[x][1] !== en && words[x][0] !== words[w][0]).slice(0, 3);
  const said = !!ls.cards.get(w)?.a || stVoice();
  const kind = LS_HAN.test(en) ? 1 : [0, 1, 2][st.n % 3];
  const k = kind === 1 && !said ? 0 : kind;
  const hz = k !== 2;
  if (k === 1) {
    box.append(lsEl("p", "ls-ask", "Which one do you hear?"), lsListen("Listen", w));
    void lsSay(w);
  } else if (k === 0) {
    box.append(lsEl("p", "ls-ask", `Which one is “${en}”?`));
  } else {
    box.append(lsEl("p", "ls-ask", "What does it mean?"), lsEl("div", "ls-q1", lsZh(w)));
  }
  lsPick(box, st, lsMix([w, ...far]).map(o => ({
    ok: o === w,
    el: hz ? lsOverBox(o) : document.createTextNode(words[o][1]),
    big: hz,
  })), (ok): LsSaid => ({ ok, t: ok ? "" : `It is ${w}, ${en}`, right: ok ? undefined : [w], say: w }));
  if (!st.again) {
    lsSide(st.g!, "");
    $("lsr").querySelectorAll(".ls-wd").forEach(e => e.remove());
    $("lsr").replaceChildren(lsEl("h3", "", "Keys"), lsEl("p", "", "1 to 4 picks, Enter goes on."));
  }
}
/** a check of a person just met: whose name is this? */
function lsTryWho(box: HTMLElement, st: LsStep, who: Person) {
  const w = st.w!;
  box.append(lsEl("p", "ls-ask", "Who is this?"), lsEl("div", "ls-q1", lsZh(w)));
  lsPick(box, st, lsMix([who, ...pplOthers(ls.l!.people!, who, ls.g)]).map(x => ({ ok: x === who, el: pplPick(x), pic: true })),
    (ok): LsSaid => ({ ok, t: ok ? "" : `It is ${who.en}`, right: ok ? undefined : [w], say: w }));
  if (!st.again) {
    $("lsr").replaceChildren(lsEl("h3", "", "Keys"), lsEl("p", "", "1 to 4 picks, Enter goes on."));
  }
}
const lsOverBox = (w: string) => {
  const c = lsEl("span", "ls-c");
  c.lang = "zh-TW";
  c.append(...lsOver(w, lsPy() ? pyShow(w, ls.l!.words[w][0], ls.l!.words[w][1]) : ""));
  return c;
};

/* ---------- the dialogue, or a reading ---------- */
function lsText(box: HTMLElement, p: LsPart) {
  const lines = p.lines!;
  const top = lsEl("div", "ls-top", lsZhText(p.zh, "b"), lsEl("span", "ls-sub", p.en));
  // what the lines show over and under the characters: the same two settings as in the menu
  const show = (k: string, name: string, on: boolean) => {
    const b = lsBtn("ls-tx-b", "", () => {
      LS.set(k, on ? "0" : "1");
      const y = $("lsm").scrollTop;
      const at = lsw.ln;
      lsDraw();
      lsMarkLine(at);
      $("lsm").scrollTop = y;
      document.querySelector<HTMLElement>(`#lsm [data-k="${k}"]`)?.focus({ preventScroll: true });
    });
    b.dataset.k = k;
    b.setAttribute("aria-pressed", String(on));
    b.innerHTML = ic("eye") + (on ? "Hide " : "Show ") + name;
    return b;
  };
  // read again without help: neither shows (lsPy, lsEn)
  if (lsw.v !== "again") {
    top.append(lsEl("div", "ls-eyes", show("lsPy", ({ p: "pinyin", z: "zhuyin", b: "reading" } as Record<string, string>)[pyMode()], lsPy()), show("lsEn", "English", lsEn())));
  }
  box.append(top);
  if (p.pic) {
    box.append(lsPic(p.pic));
  }
  box.append(...lines.map((x, i) => {
    const d = lsEl("div", "ls-say");
    if (x.who) {
      const who = lsZhText(x.who, "span");
      who.className = "ls-who";
      who.dataset.a = [...x.who][0];
      const p = pplOf(ls.l, x.who);
      if (p) {
        // their face over the character; a tap says who they are
        const b = lsBtn("ppl-b", "", () => pplTell(p, b));
        b.setAttribute("aria-label", "Who is " + x.who + "?");
        who.append(pplFace(p));
        b.append(who);
        d.append(b);
      } else {
        d.append(who);
      }
    }
    d.append(lsEl("div", "", lsZh(x.zh), ...(lsEn() && x.en ? [lsEl("p", "ls-en", x.en)] : [])));
    const one = lsBtn("ls-pl", "", () => {
      if (lsNow?.b === one) {
        lsHush();
      } else {
        lsPlayOn(i, true);
      }
    });
    one.innerHTML = ic("play");
    one.setAttribute("aria-label", "Play this line");
    d.append(one);
    d.onclick = e => {
      if (!(e.target as HTMLElement).closest(".ls-c,.ls-pl,.ppl-b")) {
        lsMove(i);
      }
    };
    return d;
  }));
  if (p.vol && p.page) {
    box.append(lsBook(p.vol, p.page));
  }
  const mine = ls.l!.parts[ls.l!.parts.indexOf(p) + 1]?.words;
  $("lsr").append(lsEl("h3", "", "Tap a word"), lsEl("p", "", "Its meaning and sound open below, so the line stays in view."));
  if (mine) {
    lsSide(mine, "");
    $("lsr").querySelectorAll("h3")[1].textContent = "Words of this text";
  }
  lsPlayer(lines);
  requestAnimationFrame(() => lsMarkLine(lsw.ln, false));
}
/** the line being read */
function lsMarkLine(i: number, look = true) {
  lsw.ln = i;
  document.querySelectorAll<HTMLElement>("#lsm .ls-say").forEach((d, k) => {
    d.classList.toggle("on", k === i);
    d.classList.toggle("past", k < i);
    if (k === i && look) {
      d.scrollIntoView({ block: "nearest", behavior: lessMotion() ? "auto" : "smooth" });
    }
  });
}
/** the word of line i said at t; before 0: none */
function lsMarkWord(i: number, t: number, w?: number[]) {
  const n = t < 0 || !w ? -1 : w.filter(x => x <= t).length - 1;
  const now = n < 0 ? undefined : document.querySelectorAll("#lsm .ls-say")[i]?.querySelectorAll(".ls-zh .ls-c")[n];
  const was = document.querySelector("#lsm .ls-c.now");
  if (was === now) {
    return;
  }
  was?.classList.remove("now");
  now?.classList.add("now");
  // a long text runs on under the edge: its words are followed, unless they were already scrolled out of view by hand
  const box = $("lsm").getBoundingClientRect();
  const seen = (e: Element) => {
    const r = e.getBoundingClientRect();
    return r.top >= box.top && r.bottom <= box.bottom;
  };
  if (now && !seen(now) && (n === 0 || was && seen(was))) {
    now.scrollIntoView({ block: "center", behavior: lessMotion() ? "auto" : "smooth" });
  }
}
/** to line i: what is playing, the whole text or one line, goes on from there */
function lsMove(i: number) {
  const b = lsNow?.b;
  if (b?.id === "lspl" || b?.classList.contains("ls-pl")) {
    lsPlayOn(i, b.id !== "lspl");
  } else {
    lsMarkLine(i);
  }
}
/** reads on from line i: in one go while its recording runs on, else line by line. one: that line only, by its own button */
function lsPlayOn(i: number, one = false) {
  const lines = ls.l!.parts[ls.at].lines!;
  const b = one ? document.querySelectorAll<HTMLButtonElement>("#lsm .ls-pl")[i] : document.getElementById("lspl") as HTMLButtonElement | null;
  if (!b) {
    return;
  }
  lsHush();
  lsMarkLine(i);
  const au = lines[i].au;
  if (!au || !lsRec()) {
    void lsSay(lsPlain(lines[i].zh));
    return;
  }
  let to = i;
  while (!one && !lsw.rep && lines[to + 1]?.au?.[0] === au[0] && lines[to + 1].au![1] >= lines[to].au![1]) {
    to++;
  }
  const name = b.getAttribute("aria-label")!;
  b.innerHTML = ic(one ? "stop" : "pause");
  b.setAttribute("aria-label", one ? "Stop" : "Pause");
  b.classList.toggle("on", one);
  lsNow = { b, end: () => {
    b.innerHTML = ic("play");
    b.setAttribute("aria-label", name);
    b.classList.remove("on");
    lsMarkWord(0, -1);
  } };
  const over = () => {
    const more = lsw.rep ? i : one ? lines.length : to + 1;
    lsHush();
    if (more < lines.length && $("lsm").querySelector(".ls-say")) {
      lsPlayOn(more, one);
    }
  };
  void lsPlay([au[0], au[1], lines[to].au![2]], over, t => {
    const k = lines.findIndex((x, n) => n >= i && n <= to && t >= x.au![1] && t < x.au![2]);
    if (k >= 0 && k !== lsw.ln) {
      lsMarkLine(k);
    }
    // between two lines the last word stays marked
    if (k >= 0) {
      lsMarkWord(k, t, lines[k].w);
    }
  }).then(ok => {
    if (!ok && lsNow?.b === b) {
      lsHush();
      void lsSay(lsPlain(lines[i].zh));
    }
  });
}
/** play, a line back, again and again, slower: in the footer, beside the way on */
function lsPlayer(lines: LsSay[]) {
  const round = (icon: string, name: string, f: () => void, cls = "") => {
    const b = lsBtn("ls-rd " + cls, "", f);
    b.innerHTML = ic(icon);
    b.setAttribute("aria-label", name);
    return b;
  };
  const back = round("undo", "Line before", () => {
    lsMove(Math.max(0, lsw.ln - 1));
  });
  const play = round("play", "Play", () => {
    if (lsNow?.b === play) {
      lsHush();
      return;
    }
    lsPlayOn(lsw.ln);
  }, "big");
  play.id = "lspl";
  const kids: HTMLElement[] = [back, play];
  if (lsRec() && lines.some(x => x.au)) {
    // the phone's or computer's own list: it opens where there is room, and Esc, a tap outside and the keys work by themselves
    const spd = document.createElement("select");
    spd.setAttribute("aria-label", "Speed");
    spd.append(...LS_RATES.map(r => new Option(r + "×", String(r))));
    spd.value = String(lsRate());
    spd.onchange = () => {
      LS.set("lsSpd", spd.value);
      aud.defaultPlaybackRate = aud.playbackRate = +spd.value;
    };
    const rep = round("repeat", "Repeat this line", () => {
      lsw.rep = !lsw.rep;
      rep.setAttribute("aria-pressed", String(lsw.rep));
      lsMove(lsw.ln);
    });
    rep.setAttribute("aria-pressed", "false");
    kids.unshift(lsEl("label", "ls-spd", spd));
    kids.push(rep);
  }
  $("lsfr").prepend(lsEl("div", "ls-pb", ...kids));
  lsBtnMain("Next", () => lsTo(lsw.s + 1));
}
/* ---------- a rule ---------- */
/** a pattern as its pieces: V 不 V, 是 … 的. The characters its English name has too are what to remember, else all of them */
function lsPattern({ zh, en }: LsSet) {
  const cs = zh!.split(" ").filter(x => x && !/^[？?。！!，,]$/.test(x));
  const han = cs.filter(c => LS_HAN.test(c));
  const key = han.some(c => en.includes(c)) ? han.filter(c => en.includes(c)) : han;
  const box = lsEl("div", "ls-pat", ...(cs.length > 1 && cs.length < 9 ? cs : [lsPlain(zh!)]).map(c => lsEl("span", key.includes(c) ? "x" : "", c)));
  box.lang = "zh-TW";
  return box;
}
/** what a rule says and shows; n: this many of its examples */
function lsRuleIn(s: LsSet, n = 9): HTMLElement[] {
  const out: HTMLElement[] = [];
  s.text?.forEach(x => out.push(lsEl("p", "", ...zhRuns(x))));
  s.ex?.slice(0, n).forEach(x => out.push(lsLine(x[0], x[1], x[2])));
  if (s.vid) {
    const a = lsEl("a", "ls-bk", "Watch the animation (YouTube)") as HTMLAnchorElement;
    a.href = "https://www.youtube.com/watch?v=" + encodeURIComponent(s.vid);
    a.target = "_blank";
    a.rel = "noopener";
    a.addEventListener("click", lsHush);
    out.push(a);
  }
  return out;
}
function lsRule(box: HTMLElement, p: LsPart, st: LsStep) {
  const s = st.s!;
  const rules = lsw.steps.filter(x => x.k === "rule");
  box.append(lsEl("p", "ls-sub", p.en + (rules.length > 1 ? ` ${rules.indexOf(st) + 1} of ${rules.length}` : "")), lsEl("h3", "ls-h3", ...zhRuns(s.en)));
  if (s.zh) {
    box.append(lsPattern(s));
  }
  box.append(...lsRuleIn(s, 2));
  const more = (s.ex || []).slice(2);
  if (more.length) {
    lsBtnQuiet("More examples", () => {
      $("lsq").classList.add("hid");
      const at = box.querySelector(".ls-bk");
      const add = more.map(x => lsLine(x[0], x[1], x[2]));
      for (const e of add) {
        if (at) {
          at.before(e);
        } else {
          box.append(e);
        }
      }
      add[0].scrollIntoView({ block: "nearest", behavior: lessMotion() ? "auto" : "smooth" });
    });
  }
  if (s.vol && s.page) {
    box.append(lsBook(s.vol, s.page));
  }
  lsBtnMain(s.items.length ? "Try it" : "Next", () => lsTo(lsw.s + 1));
}

/* ---------- a question ---------- */
function lsAsk(box: HTMLElement, p: LsPart, st: LsStep) {
  const s = st.s!;
  const it = st.it!;
  const top = lsEl("div", "ls-top", lsEl("span", "ls-sub", st.again ? "Once more" : `${st.n + 1} of ${st.of}`));
  if (lsDone(it.id)) {
    top.append(lsEl("span", "ls-was", "✓ Done before"));
  }
  if (s.text || s.ex) {
    const peek = lsBtn("ls-tx-b", "", () => {
      const on = !!box.querySelector(".ls-peek");
      box.querySelector(".ls-peek")?.remove();
      peek.setAttribute("aria-expanded", String(!on));
      if (!on) {
        top.after(lsEl("div", "ls-peek", ...(s.zh ? [lsPattern(s)] : []), ...lsRuleIn(s, 1)));
      }
    });
    peek.innerHTML = ic("bulb") + "The rule";
    peek.setAttribute("aria-expanded", "false");
    top.append(peek);
    $("lsr").append(lsEl("h3", "", "The rule"), ...(s.zh ? [lsPattern(s)] : []), ...lsRuleIn(s, 1));
  }
  top.append(lsBtn("ls-tx-b ls-sk", "Skip", () => lsTo(lsw.s + 1)));
  box.dataset.id = it.id;
  box.append(top, lsEl("p", "ls-ask", ...zhRuns(s.ask || s.en)));
  /* what the whole set is about: read, seen or heard */
  if (s.pic) {
    box.append(lsPic(s.pic));
  }
  if (s.read) {
    box.append(lsEl("div", "ls-read", ...[s.read].flat().map(x => lsLine(x, ""))));
  }
  const say = s.say || (s.hear ? [s.hear].flat() : undefined);
  const said = say && lsSaid(say, lsOkSet(s) === s.items.length || (!s.say && !stVoice()));
  if (s.au || said) {
    box.append(lsRow(s.au || s.hear ? lsListen("Listen", lsTurns(say || []), s.au) : undefined, said?.box));
  }
  const q = lsPrompt(it);
  box.append(...q.out);
  const show = () => {
    q.said?.show();
    if (lsOkSet(s) === s.items.length) {
      said?.show();
    }
  };
  if (it.k === "pick") {
    const all = lsChoices(it).map(o => {
      const el = it.py ? Object.assign(pyNode(o), { lang: "zh-Latn-pinyin" }) : it.op ? lsPic(it.op[it.o!.indexOf(o)]) : LS_HAN.test(o) ? lsZh(o, false) : document.createTextNode(o);
      return { ok: o === it.o![0], also: !!it.also?.includes(o), el, big: !it.op && !it.py && LS_HAN.test(o) && lsPlain(o).length < 5, pic: !!it.op };
    });
    lsPick(box, st, all, (ok, also) => ({
      ok, show,
      t: also ? "Right too. The book has " + lsPlain(it.o![0]) : "",
      why: ok ? "" : it.tip || lsWhy(s),
      say: LS_HAN.test(it.o![0]) ? lsPlain(it.o![0]) : "",
    }));
  } else if (it.k === "free") {
    lsFree(box, st, show);
  } else {
    lsBuild(box, st, show);
  }
}
/** why it is so, in a sentence: what the grammar point says first */
const lsWhy = (s: LsSet) => s.zh && s.text ? (/^.*?[.!?。](?=\s|$)/.exec(s.text[0]) || [s.text[0]])[0] : "";

/** what the book says not to say, next to how it is said */
function lsNot(box: HTMLElement, _p: LsPart, st: LsStep) {
  const [ok, no, en, why] = st.s!.not![st.n];
  box.append(lsEl("p", "ls-ask", "Which one is right?"));
  if (en) {
    box.append(lsEl("p", "ls-q1", ...zhRuns(en)));
  }
  lsPick(box, st, lsMix([ok, no]).map(x => ({ ok: x === ok, el: lsZh(x, false) })), (right): LsSaid => ({ ok: right, t: right ? "" : lsPlain(ok), why, say: lsPlain(ok) }));
}

/** choices to tap: the first tap is the answer */
function lsPick(box: HTMLElement, st: LsStep, all: { ok: boolean; also?: boolean; el: Node; big?: boolean; pic?: boolean }[], said: (ok: boolean, also: boolean) => LsSaid) {
  const row = lsEl("div", "ls-ops" + (all.every(o => o.big) ? " two" : all.some(o => o.pic) ? " pics" : ""));
  const sign = (b: HTMLElement, ok: boolean) => {
    const s = lsEl("span", "ls-sg");
    s.innerHTML = ic(ok ? "check" : "x");
    b.classList.add(ok ? "ok" : "bad");
    b.querySelector("kbd")!.replaceWith(s);
  };
  all.forEach((o, i) => {
    const b = lsBtn("ls-op", "", () => {
      if (lsw.told) {
        return;
      }
      const ok = o.ok || !!o.also;
      sign(b, ok);
      if (!ok) {
        sign(row.children[all.findIndex(x => x.ok)] as HTMLElement, true);
      }
      row.querySelectorAll("button").forEach(x => x.setAttribute("aria-disabled", "true"));
      lsTell(box, st, said(ok, !!o.also));
    });
    const key = lsEl("kbd", "", String(i + 1));
    key.setAttribute("aria-hidden", "true");
    b.append(o.el, key);
    row.append(b);
  });
  box.append(row);
  lsBtnMain("Pick one", () => undefined, true);
}

/** words of an answer without its punctuation */
const lsToks = (a: string) => a.split(" ").filter(x => /[\p{L}\p{N}]/u.test(x));
/** what to put together: only the words of a blank when the sentence around it is given */
function lsGoal(it: LsItem): string[] {
  const parts = (it.q || "").split("＿＿");
  const whole = lsToks(it.a![0]);
  if (it.k !== "type" || it.hz || parts.length < 2) {
    return whole;
  }
  if (parts.length === 2) {
    const [q, r] = parts.map(lsNorm);
    for (const a of it.a!) {
      const t = a.split(" ");
      if (!lsNorm(a).startsWith(q) || !lsNorm(a).endsWith(r) || lsNorm(a).length <= q.length + r.length) {
        continue;
      }
      let i = 0;
      let j = t.length;
      while (i < j && lsNorm(t.slice(0, i).join("")).length < q.length) {
        i++;
      }
      while (j > i && lsNorm(t.slice(j).join("")).length < r.length) {
        j--;
      }
      const mid = lsToks(t.slice(i, j).join(" "));
      if (mid.length && lsGrade(it, mid.join("")) === "ok") {
        return mid;
      }
    }
  }
  const short = [...it.a!].sort((a, b) => a.length - b.length)[0];
  return short.length < it.a![0].length * .6 ? lsToks(short) : whole;
}
/** what fits on the screen as tiles: words that stand together in the question stay together, and at most 12 pieces */
function lsPieces(goal: string[], q: string): string[][] {
  const ask = " " + lsToks(q).join(" ") + " ";
  let out: string[][] = [];
  for (let i = 0; i < goal.length;) {
    let n = 1;
    if (goal.length > 8) {
      while (i + n < goal.length && n < 5 && ask.includes(" " + goal.slice(i, i + n + 1).join(" ") + " ")) {
        n++;
      }
    }
    out.push(goal.slice(i, i + n));
    i += n;
  }
  while (out.length > 12) {
    const two = out;
    out = [];
    for (let i = 0; i < two.length; i += 2) {
      out.push([...two[i], ...(two[i + 1] || [])]);
    }
  }
  return out;
}
/** a few pieces too many: words of the set's other answers, then of the lesson */
function lsExtra(st: LsStep, goal: string[], n: number): string[] {
  const near = st.s!.items.filter(x => x !== st.it && x.k === "type" && !!x.hz === !!st.it!.hz).flatMap(lsGoal);
  const all = [...lsMix(near), ...lsMix(Object.keys(ls.l!.words))].flatMap(w => st.it!.hz ? [...w].filter(c => LS_HAN.test(c)) : [w]);
  return all.filter((w, i) => LS_HAN.test(w) && w.length < 5 && !goal.includes(w) && all.indexOf(w) === i).slice(0, n);
}
function lsTile(ws: string[]) {
  const b = lsBtn("ls-tile", "", () => undefined);
  const c = lsEl("span", "ls-c");
  c.lang = "zh-TW";
  ws.forEach((w, i) => {
    const cut = ls.l!.words[w] ? [w] : lsCut(w);
    cut.forEach((x, k) => c.append(...lsOver(x, lsPy() ? lsPin(x, cut[k + 1] || ws[i + 1]) : "")));
  });
  b.append(c);
  return b;
}
const lsTypes = () => LS.get("lsType", "0") === "1";

/** an answer put together from tiles, or typed by whoever likes to */
function lsBuild(box: HTMLElement, st: LsStep, show: () => void) {
  const it = st.it!;
  const goal = lsGoal(it);
  const hz = !!it.hz && goal.join("").length < 11;
  const typed = it.k === "type" && (!!it.py || !LS_HAN.test(it.a![0]) || lsTypes());
  /** the words given: whole, and as they are compared */
  let given = () => [] as string[];
  let raw = () => "";
  const check = () => {
    if (lsw.told || !raw().trim()) {
      return;
    }
    const v = raw();
    const kind = typed && it.hz && !LS_HAN.test(v) ? "This one needs characters." : it.py && LS_HAN.test(v) ? "This one needs pinyin." : "";
    if (kind) {
      toast(kind, 2600);
      return;
    }
    const r: Res = it.k === "order" ? it.a!.some(a => lsNorm(a) === lsNorm(v)) ? "ok" : "bad" : lsGrade(it, v);
    const ok = r !== "bad";
    const best = lsNearest(it, given());
    const listed = it.k === "order" || !LS_HAN.test(v) || lsListed(it, lsNorm(v));
    lsTell(box, st, {
      ok,
      show: ok ? show : undefined,
      t: !ok ? "" : !listed ? "Right pattern. Compare: " + lsPlain(it.a![0]) : r === "warn" ? "Tones aside: " + lsPlain(it.a![0]) : "",
      mine: ok ? undefined : given(),
      right: ok ? undefined : best,
      why: ok ? "" : it.tip || lsWhy(st.s!),
      say: LS_HAN.test(it.a![0]) ? lsPlain(it.a![0]) : "",
    });
  };
  const paint = () => {
    if (!lsw.told) {
      $("lsnx").disabled = !raw().trim();
    }
  };
  const wrap = lsEl("div", "ls-ans-b");
  box.append(wrap);
  if (typed) {
    const inp = document.createElement("input");
    inp.className = "ls-in";
    inp.id = "ls-" + it.id.replace(/\W/g, "-");
    inp.setAttribute("aria-label", "Your answer");
    inp.placeholder = it.hz ? "Type Chinese" : it.py ? "Type pinyin" : "Type Chinese or pinyin";
    inp.autocomplete = "off";
    inp.spellcheck = false;
    inp.setAttribute("autocapitalize", "off");
    inp.oninput = paint;
    inp.addEventListener("keydown", e => {
      // Enter while a Chinese keyboard is still composing picks the word, it doesn't send
      if (e.key === "Enter" && !e.isComposing) {
        e.preventDefault();
        e.stopPropagation();
        if (lsw.told) {
          lsw.next?.();
        } else {
          check();
        }
      }
    });
    raw = () => inp.value;
    given = () => LS_HAN.test(inp.value) ? lsCut(inp.value.replace(/[\s\p{P}]/gu, "")) : [inp.value.trim()];
    wrap.append(inp);
  } else {
    const slot = lsEl("div", "ls-slot");
    slot.setAttribute("aria-label", "Your sentence");
    const row = lsEl("div", "ls-tiles");
    slot.lang = row.lang = "zh-TW";
    const want = hz ? [...goal.join("")].map(c => [c]) : it.k === "order" ? goal.map(w => [w]) : lsPieces(goal, it.q || "");
    const flat = want.flat();
    const extra = it.k === "order" ? [] : lsExtra(st, flat, hz ? 4 : flat.length < 3 ? 3 : flat.length < 7 ? 2 : 0);
    let mix = lsMix([...want, ...extra.map(w => [w])]);
    if (mix.length === want.length && mix.join() === want.join()) {
      mix = [...mix.slice(1), mix[0]];
    }
    const ws = new Map<Element, string[]>();
    mix.forEach(p => {
      const b = lsTile(p);
      ws.set(b, p);
      b.dataset.w = p.join("");
      const gap = lsEl("span", "ls-gap");
      b.onclick = () => {
        if (lsw.told) {
          return;
        }
        // its place stays empty, so nothing else moves under the finger
        if (b.parentNode === row) {
          gap.style.width = b.offsetWidth + "px";
          b.replaceWith(gap);
          slot.append(b);
        } else {
          gap.replaceWith(b);
        }
        paint();
      };
      row.append(b);
    });
    given = () => [...slot.children].flatMap(b => ws.get(b)!);
    raw = () => given().join("");
    wrap.append(slot, row);
    if (it.k === "order" && it.end) {
      slot.dataset.end = it.end;
    }
  }
  if (it.k === "type" && !it.py && LS_HAN.test(it.a![0])) {
    lsBtnQuiet(typed ? "Use tiles" : "Type instead", () => {
      LS.set("lsType", typed ? "0" : "1");
      lsDraw();
      document.querySelector<HTMLElement>("#lsm .ls-in")?.focus();
    }, typed ? "" : "keys");
  }
  lsBtnMain("Check", check, true);
}
/** of the answers taken as right, the one nearest to what was given: what it takes to mend it */
function lsNearest(it: LsItem, mine: string[]): string[] {
  const cut = lsGoal(it).join("").length < lsToks(it.a![0]).join("").length;
  const all = cut ? it.a!.filter(a => a.length < it.a![0].length * .6).map(lsToks) : it.a!.map(lsToks);
  const goal = lsGoal(it);
  let best = goal;
  let top = lsDiff(mine, goal).b.filter(x => !x).length * 2 - goal.length;
  for (const a of all.slice(0, 60)) {
    const n = lsDiff(mine, a).b.filter(x => !x).length * 2 - a.length;
    if (n > top) {
      [best, top] = [a, n];
    }
  }
  return best;
}
/** two sentences word by word: what of a is too much, what of b was missing */
function lsDiff(a: string[], b: string[]) {
  const L = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  const same = (i: number, j: number) => lsNorm(a[i]) === lsNorm(b[j]);
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      L[i][j] = same(i, j) ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    }
  }
  const out = { a: a.map(() => true), b: b.map(() => true) };
  for (let i = 0, j = 0; i < a.length && j < b.length;) {
    if (same(i, j)) {
      out.a[i++] = false;
      out.b[j++] = false;
    } else if (L[i][j + 1] >= L[i + 1][j]) {
      j++;
    } else {
      i++;
    }
  }
  return out;
}
/** words in a row, the marked ones too much or missing */
function lsMarked(ws: string[], on: boolean[], cls: string) {
  const box = lsEl("div", "ls-zh");
  box.lang = "zh-TW";
  const cut = ws.flatMap((w, i) => (!LS_HAN.test(w) || ls.l!.words[w] ? [w] : lsCut(w)).map(x => ({ x, m: on[i] })));
  cut.forEach(({ x, m }, i) => {
    const c = lsEl("span", "ls-c" + (m ? " " + cls : ""));
    c.append(...lsOver(x, lsPy() && LS_HAN.test(x) ? lsPin(x, cut[i + 1]?.x) : ""));
    box.append(c);
  });
  return box;
}

/** speaking or writing freely: compared with an example, or only done */
function lsFree(box: HTMLElement, st: LsStep, show: () => void) {
  const it = st.it!;
  if (it.rec) {
    box.append(lsRecord());
  } else {
    const inp = document.createElement("textarea");
    inp.className = "ls-in";
    inp.id = "ls-" + it.id.replace(/\W/g, "-");
    inp.setAttribute("aria-label", "Your answer");
    inp.placeholder = "Type Chinese, or say it aloud";
    box.append(inp);
  }
  const over = () => {
    lsMark(it.id);
    show();
    lsw.told = true;
    lsNav();
    $("lsq").classList.add("hid");
    lsBtnMain("Next", () => lsTo(lsw.s + 1));
  };
  if (!it.a) {
    lsBtnMain("Done", () => {
      over();
      lsTo(lsw.s + 1);
    });
    return;
  }
  lsBtnMain(it.rec ? "Show an answer" : "Show an example", () => {
    const best = lsEl("div", "ls-best", lsEl("p", "ls-sub", "An example"), ...it.a!.map(x => lsLine(x, "")));
    box.append(best);
    over();
    best.scrollIntoView({ block: "nearest", behavior: lessMotion() ? "auto" : "smooth" });
  });
}

/* ---------- right or wrong ---------- */
/** the answer was checked: the footer says how it went, and a missed one comes back at the end of its group or set */
function lsTell(box: HTMLElement, st: LsStep, r: LsSaid) {
  const id = st.it?.id || lsw.steps[lsw.s].key;
  lsw.told = true;
  lsHush();
  sfx(r.ok ? "right" : "wrong");
  lsw.mile.push(...inkCount(r.ok));
  lsCount(st.it ? id : lsSpot() + id, r.ok);
  lsTried(id, r.ok, r.right && r.mine ? r.right.filter((_, i) => lsDiff(r.mine!, r.right!).b[i]) : r.right || []);
  if (r.ok && st.it) {
    lsMark(st.it.id);
  }
  if (st.k === "try") {
    lsMakes([st.w!]);
  }
  r.show?.();
  if (!r.ok && (st.again || 0) < 2) {
    let end = lsw.s + 1;
    while (end < lsw.steps.length && !lsw.late.has(lsw.steps[end].key) && lsw.steps[end].k === st.k && (st.g ? lsw.steps[end].g === st.g : lsw.steps[end].s === st.s)) {
      end++;
    }
    lsw.steps.splice(end, 0, { ...st, again: (st.again || 0) + 1 });
  }
  /* what was given, and what it should have been */
  if (r.mine && r.right) {
    const d = lsDiff(r.mine, r.right);
    box.querySelector(".ls-ans-b")?.replaceWith(lsEl("div", "ls-mend",
      lsEl("p", "ls-sub", "Your answer"), lsMarked(r.mine, d.a, "del"),
      lsEl("div", "ls-was-r", lsEl("p", "ls-sub", "Right answer"), lsMarked(r.right, d.b, "add"))));
  } else {
    box.querySelector(".ls-slot")?.classList.add("ok");
    const inp = box.querySelector<HTMLInputElement>("input.ls-in");
    if (inp) {
      inp.readOnly = true;
      inp.classList.add("ok");
    }
    box.querySelector(".ls-tiles")?.remove();
  }
  lsNote(r, !!st.again);
  lsBtnMain(r.ok ? "Next" : "Got it", () => lsTo(lsw.s + 1));
  $("lsq").classList.add("hid");
  lsNav();
  // the footer has grown: the answer stays in view
  requestAnimationFrame(() => box.querySelector(".ls-was-r,.ls-slot,input.ls-in,.ls-op.ok")?.scrollIntoView({ block: "nearest" }));
}
/** the footer turned into the answer's: right or not, what it means, why */
function lsNote(r: LsSaid, again = false) {
  const h = r.ok ? lsEl("h3", "", "Right ", lsZhText("對了")) : lsEl("h3", "", "Not yet");
  const text = lsEl("div", "ls-bt", h);
  if (r.t || r.sub) {
    text.append(lsEl("p", "", ...zhRuns(r.t || r.sub!)));
  }
  const { mark, says } = inkAnswer(r.ok, again);
  h.after(says);
  const row = lsEl("div", "ls-bh", mark, text);
  if (r.say) {
    const b = lsBtn("ls-rd", "", () => r.au ? lsHear(b, r.say!, r.au) : void lsSay(r.say!));
    b.innerHTML = ic("volume");
    b.setAttribute("aria-label", "Hear the answer");
    row.append(b);
  }
  $("lsbn").replaceChildren(row);
  if (r.why) {
    $("lsbn").append(lsEl("p", "ls-why", lsEl("b", "", "Why: "), ...zhRuns(r.why)));
  }
  $("lsbn").classList.remove("hid");
  $("lsf").className = "ls-f told " + (r.ok ? "ok" : "bad");
}

/* ---------- ⋯: the line, the reading aids, the book page ---------- */
$("lsmo").onclick = () => {
  const head = lsEl("p", "car-wn", lsZhText(ls.zh, "b"), lsEl("small", "", ls.en));
  if (ls.test || !ls.l) {
    carMenu($("lsmo"), [head]);
    return;
  }
  const item = (icon: string, t: string, f: () => void) => {
    const b = lsBtn("", "", () => {
      carMenuShut();
      f();
    });
    b.innerHTML = ic(icon);
    b.append(lsEl("span", "", t));
    return b;
  };
  const aid = (k: string, t: string, sub: string, on: boolean) => {
    const l = lsEl("label", "sw", lsEl("span", "", t, lsEl("small", "", sub)));
    const i = document.createElement("input");
    i.type = "checkbox";
    i.checked = on;
    i.dataset.k = k;
    i.onchange = () => {
      LS.set(k, i.checked ? "1" : "0");
      if (!lsw.told) {
        const { ln } = lsw;
        lsDraw();
        lsw.ln = ln;
      }
    };
    l.append(i);
    return l;
  };
  const p = ls.l.parts[ls.at];
  const part = lsw.v === "part" ? p : undefined;
  carMenu($("lsmo"), [head,
    lsw.v === "hub" || ls.solo ? null : item("map", ls.l.zy ? "All stops" : "All stops of this lesson", () => lsHub(ls.at)),
    !ls.solo && part?.words?.some(w => ls.cards.has(w)) ? item("keys", "Quiz me on these words", () => void lsQuiz(p.words!, lsPartDone(p))) : null,
    ...(ls.l.zy ? [] : [aid("lsPy", ({ p: "Pinyin", z: "Zhuyin", b: "Pinyin and zhuyin" } as Record<string, string>)[pyMode()], "Above the characters", lsPy()),
    aid("lsEn", "English", "Under the lines", lsEn())])]);
};

/* ---------- keys: a number picks, Enter goes on ---------- */
document.addEventListener("keydown", e => {
  if ($("ls").classList.contains("hid") || ls.test || !ls.l || e.metaKey || e.ctrlKey || e.altKey || document.getElementById("carmn")) {
    return;
  }
  const t = e.target as HTMLElement;
  if (t.closest("input,textarea,select")) {
    return;
  }
  if (/^[1-9]$/.test(e.key)) {
    document.querySelectorAll<HTMLElement>("#lsm .ls-ops .ls-op")[+e.key - 1]?.click();
  } else if (e.key === "Enter" && !t.closest("button,a,label") && !$("lsnx").disabled && !$("lsnx").classList.contains("hid")) {
    e.preventDefault();
    lsw.next?.();
  } else if (e.key === " " && document.getElementById("lspl") && !t.closest("button,a")) {
    e.preventDefault();
    $("lspl")!.click();
  }
});
