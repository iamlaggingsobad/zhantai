/* ---------- The end of a ride, of one stop on it, of practice and of a drill ----------
   One screen for all (filbert's pick, 2026-12-30): what was done as one line, like Home's: the lesson, the words kept with the
   missed ones opened inside it, and tomorrow. No stamp on a normal day, so the big one still means something; only a perfect
   one gets the teacher's 很棒. It is drawn on the lesson's screen (#ls), header and all. */

let missed: Item[] = [];

/** the drills: the board's words, the heading, and how to do it again */
const END_DRILL = {
  tone: ["聲調", "Tone drill", "Tone drill done", () => void tnStart()],
  mw: ["量詞", "Measure words", "Measure words done", () => void mwStart()],
  write: ["寫字", "Writing", "Writing done", () => void skStart()],
} as const;
/** how a session went. kind: for the drills, "tone" and "mw" (picked from choices) and "write" (drawn): not typed */
interface SessionResult {
  right: number;
  total: number;
  missed?: Item[];
  kind?: keyof typeof END_DRILL;
  title?: string;
}

/** a word missed: its card and the book it is in, for its sound; tn: missed for its tones alone */
type EndMiss = [did: string, c: Card, tn?: boolean];
/** from this many on, the tone drill is offered beside the count */
const END_TONES = 3;
interface EndShow {
  /** the board over it: red, then Chinese and English */
  led: [string, string, string];
  zh: string;
  h: string;
  /** how long it took */
  t?: string;
  note?: string;
  rows: (HTMLElement | null)[];
  /** the way on, and the quiet one under it. ×, Escape and a phone's back do the last of out */
  a: [string, () => void];
  b?: [string, () => void] | null;
  out: () => void;
}
/** the end shown last: what comes late is only for that one */
let endRun = 0;

/** a row of the line, drawn with the line page's parts (.lp-pts, line.css). As on Home: what is done is filled and
    ticked. next: the icon of what is still to come, in a ring; tomorrow's clock is grey */
function endRow(b: string, small: string, next = "") {
  const sign = lsEl("span", "lp-ci");
  sign.setAttribute("aria-hidden", "true");
  sign.innerHTML = ic(next || "check");
  return lsEl("li", !next ? "done dn" : next === "clock" ? "nx" : "nx todo", lsEl("div", "lp-pt", sign, lsEl("div", "ls-ec", lsEl("b", "", b), ...(small ? [lsEl("small", "", small)] : []))));
}
/** what a row holds beside its circle */
function endIn(li: HTMLElement): HTMLElement {
  return li.querySelector<HTMLElement>(".ls-ec")!;
}
/** adds a row to the end's line, in the line's colour from the done row above it */
function endAdd(ol: Element, li: HTMLElement) {
  li.classList.toggle("up", !!ol.lastElementChild?.classList.contains("done"));
  ol.append(li);
}
/** a word with its pinyin, meaning and sound */
function endWord([did, c]: EndMiss) {
  const snd = lsBtn("ls-snd", "", () => {
    Object.assign(ls, { did, cards: new Map([[c.h, c]]) });
    void lsSay(c.h);
  });
  snd.innerHTML = ic("volume");
  snd.setAttribute("aria-label", "Hear " + c.h);
  return lsEl("div", "ls-mr", wordB(c.h), lsEl("span", "", pyNode(pyMain(pyOf(c))), lsEl("small", "", c.e)), snd);
}
/** the tone drill, from the end of a ride: on the book with the most of the words missed for their tones, those first */
async function endDrill(miss: EndMiss[]) {
  const by = new Map<string, Card[]>();
  for (const [did, c] of miss) {
    by.set(did, [...(by.get(did) || []), c]);
  }
  const [did, cs] = [...by].reduce((a, b) => b[1].length > a[1].length ? b : a);
  const home = fromHome || !!ride?.on;
  // the day's ride is over or was stopped: the drill is no stop of it
  ride = null;
  await openDeck(did);
  fromHome = home;
  const hs = new Set(cs.map(c => c.h));
  if (!tnStart(undefined, deck!.cards.flatMap((c, i) => hs.has(c.h) ? [i] : []))) {
    fromHome = false;
  }
}
/** the words kept, and the missed ones: a few, and the rest a tap away. tones: at the end of a ride, the drill is offered when
    several were missed for their tones alone */
function endKept(ok: number, n: number, miss: EndMiss[], what = "words kept", tones = false): HTMLElement {
  const all = n > 0 && ok >= n;
  const tn = tones ? miss.filter(x => x[2]) : [];
  const drill = tn.length >= END_TONES;
  const li = endRow(`${ok} of ${n} ${what}`, all ? "Every one, first try" : `${miss.length} to look at again` + (drill ? `, ${tn.length} for tones` : ""));
  if (drill) {
    li.classList.add("ls-tn");
    endIn(li).append(lsBtn("btn2 ls-dr", "Tone drill", () => void endDrill(tn)));
  }
  if (all) {
    li.classList.add("ls-all");
    endIn(li).prepend(inkMark(INK_OK[4], true));
  }
  if (miss.length) {
    const few = lpWide.matches ? 6 : 4;
    const box = lsEl("div", "ls-w3", ...miss.slice(0, few).map(endWord));
    endIn(li).append(box);
    if (miss.length > few) {
      let open = false;
      const more = lsBtn("ls-more", "", () => paint(!open));
      const paint = (on: boolean) => {
        open = on;
        box.replaceChildren(...(on ? miss : miss.slice(0, few)).map(endWord));
        more.textContent = on ? "Show fewer" : `Show ${miss.length - few} more`;
        more.setAttribute("aria-expanded", String(on));
      };
      paint(false);
      endIn(li).append(more);
    }
  }
  return li;
}
/** stamps earned just now, pressed one after the other */
function endStamps(nw: Stamp[]): HTMLElement | null {
  if (!nw.length) {
    return null;
  }
  const got = stampsGot();
  const li = endRow(nw.length === 1 ? "A new stamp" : nw.length + " new stamps", "");
  const box = lsEl("div", "ls-st");
  /* a whole book, or a milestone that comes alone, is pressed big; the rest follow it, small */
  const top = nw.find(o => o.id.startsWith("D:")) || (nw.length === 1 && nw[0].art ? nw[0] : null);
  if (top) {
    box.append(lsEl("div", "ls-own" + (top.id.startsWith("D:") ? " bk" : ""), inkOwn(top.art!, top.ink!, top.label, top.shape), lsEl("b", "", top.label), lsEl("small", "", fmtDay(got[top.id] || today()))));
  }
  const rest = nw.filter(o => o !== top);
  rest.slice(0, 6).forEach((o, k) => {
    const sp = isStop(o) && o.dk ? stampStop(o.dk, o) : null;
    const c = lsEl("div", "scell");
    // the press is on the span, so a real stamp that comes in late lands with it
    const ink = lsEl("span", "press");
    ink.innerHTML = o.art ? ownStamp(o.art, o.ink!, o.rot) : artStamp(sp, o.li ?? 0, o.rot, o.num);
    c.append(ink, lsEl("b", "", sp ? zhSpan(sp.zh) : o.label.replace(/^Book \d+ · /, "")));
    const at = (top ? 1.3 : .5) + k * .28;
    ink.style.animationDelay = at + "s";
    box.append(c);
    /* each stamp lands with a tap; the last one also gets the two notes */
    sfx(k === Math.min(rest.length, 6) - 1 && !top ? "newst" : "newtap", at + .27);
  });
  if (rest.length > 6) {
    box.append(lsEl("p", "ls-sub", "+" + (rest.length - 6) + " more in Stamps"));
  }
  endIn(li).append(box);
  return li;
}

/** draws an end on the lesson's screen. d: the book, for the line's colour. Gives its run (endRun) */
function endShow(x: EndShow, d: Deck | null = deck): number {
  const run = ++endRun;
  lsLeave();
  Object.assign(ls, { g: "", l: null, end: x.out, stop: null, zh: x.zh, en: x.h });
  if (d) {
    setLine($("ls"), deckLines.get(d.id) ?? lineOf(d, [d]));
  }
  lsBare();
  lsShut();
  $("lsn").replaceChildren();
  $("ls").dataset.v = "end";
  $("lsct").textContent = "";
  carIn("lscar");
  carSet({ key: "end" + run, to: "", from: "", gone: 1, left: 1, red: x.led[0], big: x.led[1], small: x.led[2], zh: "", en: "" });
  const h = lsEl("h2", "", lsZhText(x.zh), " ", lsEl("span", "e", x.h));
  h.tabIndex = -1;
  const box = lsEl("div", "ls-w ls-in-w ls-fin", lsEl("div", "ls-eh", h, lsEl("em", "", x.t || "")));
  if (x.note) {
    box.append(lsEl("p", "ls-sub", x.note));
  }
  const ol = lsEl("ol", "ls-el lp-pts");
  x.rows.forEach(r => r && endAdd(ol, r));
  box.append(ol);
  $("lsm").replaceChildren(box);
  if (ride?.stops.some(s => s.day)) {
    $("lsl").append(lsEl("h3", "", "Today"), dayLine());
  }
  $("lsf").classList.add("ls-col");
  lsBtnMain(...x.a);
  if (x.b) {
    lsBtnQuiet(...x.b);
  }
  show_("ls");
  // only once it is shown: a hidden screen keeps the place it was scrolled to
  $("lsm").scrollTop = 0;
  h.focus({ preventScroll: true });
  void cloudSync(true);
  // a line just begun: its stamps
  void artSync();
  return run;
}
/** tomorrow, once it is worked out: the last row of the end shown in run */
function endTomorrow(run: number, did: string, note = "") {
  void dayNext(did).then(([t, more]) => {
    if (run === endRun && ls.end) {
      const ol = $("lsm").querySelector(".ls-el");
      if (ol) {
        endAdd(ol, endRow("Tomorrow: " + t, [more, note].filter(Boolean).join(", "), "clock"));
      }
    }
  }, () => undefined);
}
/** the day's stops down their line, for the side on a computer and between two of them. now: the one that comes next; press: the last one done is stamped now */
function dayLine(now = ride?.stops.find(s => !s.done), press = false) {
  const just = press ? ride?.stops.findLast(s => s.done) : undefined;
  const ol = lsEl("ol", "ls-line lp-pts");
  let up = false;
  const add = (done: boolean, on: boolean, icon: string, ...kids: (Node | string)[]) => {
    const sign = lsEl("span", "lp-ci");
    sign.setAttribute("aria-hidden", "true");
    sign.innerHTML = ic(done ? "check" : icon);
    ol.append(lsEl("li", (done ? "done dn" : "to") + (on ? " next" : "") + (up ? " up" : ""), lsEl("div", "lp-pt", sign, ...kids)));
    up = done;
  };
  for (const s of ride?.stops || []) {
    add(!!s.done, s === now, RIDE_IC[s.k], lsZhText(s.zh, "b"), lsEl("small", "", s.en), s.done ? inkDone(s === just) : lsEl("em", "", s.sub));
  }
  add(!now, !now, "check", lsZhText("終點", "b"), lsEl("small", "", "Done for today"));
  return ol;
}

/* ---------- the end of a session ---------- */
async function finishSession(o: SessionResult) {
  const tot = o.total || 0;
  /* the drills are no ride: no 滿分 seal */
  const drill = o.kind ? END_DRILL[o.kind] : null;
  if (tot >= 10 && o.right === tot && !drill) {
    award("perfect");
  }
  if (o.kind === "tone" && tot && o.right === tot) {
    award("tone");
  }
  const d = deck;
  const g = (!drill && cur && cur.c.g) || "";
  /* a perfect ride on a station: its stamp in the Stamps tab carries the 滿分 seal */
  if (!drill && !sess.free && tot >= 5 && o.right === tot && d && g) {
    award("M:" + d.name + ":" + g);
  }
  const rode = !!ride?.on && fromHome;
  const miss = (o.missed || []).map((x): EndMiss => [x.did || d?.id || "", x.c, x.tn]);
  if (rode) {
    const was = ride!.sum;
    ride!.sum = { right: was.right + o.right, total: was.total + tot, miss: [...was.miss, ...miss] };
    ride!.stops[ride!.at].done = true;
    if (!rideThen()) {
      await dayEnd();
      return;
    }
  }
  const nw = await checkStamps();
  if (tot && o.right / tot >= .7) {
    sfx("good");
  }
  // between two stops of a ride the way on is the next one: the drill waits for its end. So does a lesson, and the first words
  const kept = endKept(o.right, tot, miss, drill ? "right" : undefined, !drill && !rode && !lsRet && !sess.first);
  if (rode) {
    // the reviews were ridden first: the lesson is still there
    const s = rideThen()!;
    endShow({
      led: ["下一站", s.zh, s.en], zh: "複習完成", h: "Reviews done", rows: [kept, endStamps(nw), endRow("Next: " + s.en, `${s.sub}, ${s.min} min`, RIDE_IC[s.k])],
      a: ["Next: " + rideSays(s), () => void rideNext()], b: ["Stop for today", () => void dayEnd()], out: () => void home(),
    }, d);
    return;
  }
  /* the 3-word ride at the end of setting up: a warmer word, and one way on, to Home and its tour */
  const first = !!sess.first && !drill;
  const back = drill ? 0 : backTomorrow();
  const on = drill || fromHome || fromPrac || !rideThenGo ? null : lpOnTo();
  const again = rideThenGo || (() => start());
  endShow({
    led: drill ? ["支線", drill[0], drill[1]] : ["到了", d ? prettyDeck(d.name) : "", ""],
    zh: first ? "好的開始" : "完成", h: first ? "A good start" : drill ? drill[2] : "Practice done",
    note: first ? `Your first ${plural(tot, "word")}. Today counts.` : drill ? (o.title || "").split("\n").slice(1).join(" ") : "",
    rows: [tot ? kept : null, endStamps(nw), back ? endRow(plural(back, "word") + " back tomorrow", "The rest later, as well as you knew them", "clock") : null],
    ...(on ? { a: [on.t, again], b: ["Back to book", backFromSession] } : {
      a: [first ? "On to Home" : fromPrac ? "Back to Practise" : fromHome ? "Home" : lsRet ? "Back to the lesson" : "Back to book", backFromSession],
      b: first || fromHome || lsRet ? null : fromPrac ? ["Again", prAgain] : ["Again", drill ? drill[3] : again],
    }),
    out: backFromSession,
  }, d);
}
/** how many words of this session come back tomorrow */
function backTomorrow(): number {
  if (!deck || !prog) {
    return 0;
  }
  const m = sess.mk || sess.a;
  return [...seen].filter(i => {
    const r = typeof i === "number" ? getRec(prog!, m, i) : null;
    // a missed one is due at once, and asked again tomorrow
    return r && r.d < addDays(sod(), 2);
  }).length;
}

/* ---------- the end of Home's ride, whole or not ---------- */
/** what today's lesson pieces came to: "11 new words, 1 dialogue" */
function daySays(stops: DayStop[]) {
  const n = (k: DayStop["k"]) => stops.filter(s => s.k === k && !s.again).reduce((a, s) => a + (k === "t" ? 1 : s.n), 0);
  const sta = stops.some(s => s.k === "s");
  const again = stops.some(s => s.again);
  return [n("w") && plural(n("w"), "new word"), n("t") && plural(n("t"), "dialogue"), n("q") && plural(n("q"), "question"), sta && "a review station", again && "a dialogue again"].filter(Boolean).join(", ");
}
/** the ride is over, or is stopped for today */
async function dayEnd() {
  const r = ride!;
  const whole = rideOver(r);
  const was = LS.get("rideD", "") === today();
  const nw = whole ? await rideDone() : await checkStamps();
  const d = (await dbGet("decks", r.did))!;
  const day = dayGet();
  const done = day.stops.filter(dayDone);
  const next = r.stops.find(s => !s.done);
  const rev = r.stops.find(s => s.k === "rev" && !s.done);
  /* a ride with a lesson counts the day's reviews, over every ride of it; one of words only, what it asked */
  const n = r.en ? dayRevs(day) : r.sum.total;
  const ok = r.en ? day.rv.ok : r.sum.right;
  const miss = r.en ? await dayMissed(day) : r.sum.miss;
  const min = Math.round(daySum(done) + n / 4);
  const num = lessonNum(r.g);
  const left = r.parts?.filter(p => lsPartDone(p) || r.known!.has(p.id)).length || 0;
  const part = next?.day && r.les && next.day.g === r.les.g ? next.day.n - dayAhead(next.day, r.les) : 0;
  let les: HTMLElement | null = null;
  if (done.length) {
    const { g, k, id, zh } = done.at(-1)!;
    les = endRow(daySays(done), k === "s" ? stampsGot()[id] ? `${zh} is stamped` : `${zh} comes again in a few days` : g !== r.g || lsMap("lsFin")[r.g + (r.half || "")] ? `Lesson ${lessonNum(g)}${g === r.g && r.half ? ", part " + r.half : ""} is done` : `Lesson ${num}: ${left} of ${r.parts!.length} stops done`);
  } else if (part) {
    les = endRow(plural(part, next!.day!.k === "w" ? "new word" : "question"), `${next!.en} waits where you stopped`);
  }
  const kept = n ? endKept(ok, n, miss, undefined, true) : null;
  if (whole ? !n || ok / n >= .7 : n > 0) {
    sfx("good");
  }
  const back = () => void home();
  const on = () => {
    r.at = r.stops.indexOf(next!);
    void rideStep();
  };
  if (whole) {
    // more taken after the day was done
    const more = done.filter(s => s.more);
    const extra = was && more.length > 0;
    const hard = !extra && n >= 5 && ok < n * .6;
    const run = endShow({
      led: ["終點", "今天完成", "Done for today"], zh: extra ? "多坐一站" : "終點", h: extra ? "One more done" : "Done for today", t: min && !extra ? min + " min" : "",
      note: extra ? "Today was already done. This was extra." : hard ? `A hard day. The ${miss.length} you missed come back tomorrow.` : "",
      rows: [extra ? endRow(daySays(more), "") : les, extra ? null : kept, endStamps(nw)],
      a: ["Finish", back], b: hard || !r.en ? null : ["One more piece", () => void dayExtra(r.did)], out: back,
    }, d);
    endTomorrow(run, r.did, hard ? "the missed ones first" : "");
    return;
  }
  const wait = next === rev && done.length > 0;
  const any = n > 0 || done.length > 0 || ((await dbGet("log", today()))?.n || 0) > 0;
  const run = endShow({
    led: wait ? ["下一站", "複習", "Reviews"] : ["下一站", next!.zh, next!.en], zh: wait ? "課文完成" : "先到這裡", h: wait ? "Today’s lesson is done" : "A short one", t: min ? min + " min" : "",
    note: any ? "Today counts for your streak." : "",
    rows: [les, kept, endStamps(nw), wait ? endRow(plural(rev!.n!, "review") + (rev!.n === 1 ? " is waiting" : " are waiting"), rev!.min + " min, tonight or tomorrow", "refresh") : endRow(next!.en + (part ? " from where you stopped" : " is next"), "Nothing is added on top tomorrow", RIDE_IC[next!.k])],
    a: ["Finish", back], b: [wait ? "Do the " + plural(rev!.n!, "review") : "Go on: " + rideSays(next!), on], out: back,
  }, d);
  if (wait) {
    endTomorrow(run, r.did);
  }
}
/** the words missed in today's reviews */
async function dayMissed(day: Day): Promise<EndMiss[]> {
  const books = new Map<string, Deck | undefined>();
  for (const id of new Set(day.rv.miss.map(m => m[0]))) {
    books.set(id, await dbGet("decks", id));
  }
  return day.rv.miss.flatMap(([id, i, tn]): EndMiss[] => {
    const c = books.get(id)?.cards[i];
    return c ? [[id, c, !!tn]] : [];
  });
}
