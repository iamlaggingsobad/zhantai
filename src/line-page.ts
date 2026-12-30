/* Zhàntái · The line page: a book as a metro line you hold and slide.
   - The whole line on top: a wave stands over one station, and the ticket under it is that station's.
   - One main button: what comes next at that station (its words, its lesson, its test).
   - What is done and left there, then the line's words on a board and other ways to practise.
   Which stops there are and which one is next come from lineStamps() and nextStop() (stamps.ts), as on Trip and Home.
   Sliding only looks: it never changes the stations picked in Change ride. The ticket itself: line-ticket.ts. */

/** a stop, as this page shows it */
interface LpStop {
  /** its stamp */
  id: string;
  /** a lesson, a review (x: with earlier books), the side trip, the book review; deck: a deck without lessons, whole */
  k: StopPlan["k"] | "deck";
  /** its lesson, "B1L03" */
  g: string;
  n: number;
  half?: 1 | 2;
  plan?: StopPlan;
  st: MetroStop | null;
  zh: string;
  en: string;
  code: string;
  /** "Lesson 3", with its book where a deck holds more than one */
  label: string;
  title: string;
  /** its words: their places in the deck, how many are learned, how many begun but not learned yet */
  cards: number[];
  l: number;
  s: number;
  ok: boolean;
}
let lpS: LpStop[] = [];
/** the station looked at; "": the next one, also once that moves on */
let lpSel = "";
/** what Change ride last had picked, with the book: a new pick there moves the page to it */
let lpLr = "";
const lpWide = matchMedia("(min-width:1024px)");
/** wide enough for three columns beside the sidebar */
const lpThree = matchMedia("(min-width:1336px)");

const lpIsLes = (s: LpStop) => s.k === "les";
const lpIsTest = (s: LpStop) => s.k !== "les" && s.k !== "deck";

/** of these words, how many are learned, and how many begun but not learned yet */
function lpCount(p: Prog, cards: number[], L = learnedSet(p)): { l: number; s: number } {
  const maps = [p.c, ...Object.entries(p.m || {}).filter(([k]) => !k.startsWith("s:")).map(([, r]) => r)];
  const l = cards.filter(i => L.has(i)).length;
  return { l, s: cards.filter(i => !L.has(i) && maps.some(r => r[i])).length };
}
function lpStops(d: Deck, p: Prog): LpStop[] {
  const got = stampsGot();
  const L = learnedSet(p);
  const words = (cards: number[]) => ({ cards, ...lpCount(p, cards, L) });
  const ls = lineStamps(d, p);
  if (!ls.length) {
    const id = "D:" + d.name;
    const w = words(d.cards.map((_, i) => i));
    return [{ id, k: "deck", g: "", n: 0, st: null, zh: prettyDeck(d.name), en: OB_LINES[dkLine()].en, code: "", label: "Every word", title: "", ...w, ok: !!got[id] || w.l >= w.cards.length }];
  }
  return ls.map(o => {
    const st = stampStop(d, o) || null;
    const k = o.plan ? o.plan.k : "les";
    return { id: o.id, k, g: o.g, n: o.num || 0, half: o.plan?.half, plan: o.plan, st, zh: st ? st.zh : o.label, en: st ? st.en : "", code: st ? st.code : "",
      label: o.label, title: k === "les" && st ? st.title : "", ...words(k === "les" ? stopCards(d, o.g, o.plan) : []), ok: stamped(o, got) };
  });
}
/** the next station: in the stations picked in Change ride while one of those is left, else the line's next. -1: every
    one is stamped (a side trip aside) */
function lpNext(): number {
  const s = (lr && nextStop(lpS.filter(x => x.g && x.g >= lr![0] && x.g <= lr![1]), x => x.ok)) || nextStop(lpS, x => x.ok);
  return s ? lpS.indexOf(s) : -1;
}
function lpAt(): number {
  const i = lpSel ? lpS.findIndex(s => s.id === lpSel) : -1;
  const n = lpNext();
  return i >= 0 ? i : n >= 0 ? n : lpS.length - 1;
}
/** all stamped, and no station picked: the page is about the reviews */
const lpAllDone = () => !lpSel && lpNext() < 0;

/* ---------- the lessons' texts: how many parts a lesson has and which are done ---------- */
const lpText = new Map<string, Lesson>();
const lpTextKey = (g: string) => g + "?" + (bpVols()[`b${+/^B(\d+)/.exec(g)![1]}m`]?.rev || "");
/** the parts of a stop's lesson and how many are done; null: its text isn't here (yet) */
function lpParts(s: LpStop): { n: number; d: number; en: string } | null {
  const l = s.k === "les" && lsHas(s.g) ? lpText.get(lpTextKey(s.g)) : undefined;
  if (!l || !deck || !prog) {
    return null;
  }
  const parts = lsFit(l, s.half).parts;
  const fin = !!lsMap("lsFin")[s.g + (s.half || "")];
  // as Home's ride counts them: a word list is done once each of its words has been started
  const done = parts.filter(x => fin || lsPartDone(x) || x.type === "vocab" && !rideFresh(deck!, prog!, s.g, x.words).length).length;
  return { n: parts.length, d: done, en: l.en };
}
/** reads a lesson's text. near: only when it is on this device already */
async function lpLoad(g: string, near: boolean): Promise<boolean> {
  const k = lsHas(g) ? lpTextKey(g) : "";
  if (!k || lpText.has(k)) {
    return false;
  }
  const [, b, n] = /^B(\d+)L(\d+)$/.exec(g)!;
  try {
    if (near && !await (await caches.open(BP_CACHE)).match(bpReq(`b${+b}m`, +n, bpVols()[`b${+b}m`]!.rev))) {
      return false;
    }
    lpText.set(k, JSON.parse(await (await lsPage(`b${+b}m`, +n)).text()) as Lesson);
    return true;
  }
  catch (e) {
    // offline, or a slow server: the page does without the count
    return false;
  }
}
/** the texts on this device, then the one of the station shown; the page is drawn again with them */
async function lpLoadAll() {
  const id = deck!.id;
  const here = () => deck?.id === id && !$("dk").classList.contains("hid");
  const gs = [...new Set(lpS.map(s => s.g).filter(Boolean))];
  const got = await Promise.all(gs.map(g => lpLoad(g, true)));
  if (got.some(Boolean) && here()) {
    lpPaint();
  }
  if (here() && await lpLoad(lpS[lpAt()].g, false) && here()) {
    lpPaint();
  }
}
let lpAsk = 0;
/** a station rested on: its lesson's text, for the count. Not for every one slid past */
function lpAskText() {
  clearTimeout(lpAsk);
  lpAsk = window.setTimeout(async () => {
    const s = lpS[lpAt()];
    if (s && !$("dk").classList.contains("hid") && await lpLoad(s.g, false) && lpS[lpAt()]?.g === s.g) {
      lpPanel();
    }
  }, 400);
}

/* ---------- what a stop is, in words ---------- */
const lpHalf = (s: LpStop) => s.half ? `, part ${s.half} of 2` : "";
const lpKind = (s: LpStop) => s.k === "les" ? s.label + lpHalf(s) : s.k === "deck" ? s.label : s.k === "book" ? "Review of the whole book"
  : s.k === "side" ? `Side trip, ${s.plan!.hear ? "listening" : "tones"} (optional)` : "Review of " + stopSpan(s.plan!);
const lpShort = (s: LpStop) => s.k === "les" ? s.label : s.k === "deck" ? "Whole deck" : stopKind(s.plan!).en;
/** the hanzi in its circle or stamp; a lesson has its number */
const lpZi = (s: LpStop) => s.k === "side" ? "支" : s.k === "book" ? "總" : "複";
const lpStampZi = (s: LpStop) => s.k === "les" && s.n ? zhNum(s.n) : s.k === "les" || s.k === "deck" || s.k === "book" ? "全" : lpZi(s);
const lpSay = (i: number) => `${lpS[i].zh} ${lpS[i].en}, ${lpKind(lpS[i])}${lpS[i].ok ? ", stamped" : i === lpNext() ? ", next" : ""}`;
const lpTestName = (s: LpStop) => s.k === "side" ? s.plan!.hear ? "listening practice" : "tone practice" : s.k === "book" ? "book test" : "station test";

/** what the ticket says for a stop */
function lpFace(i = lpAt()): TicketFace | null {
  const s = lpS[i];
  if (!s) {
    return null;
  }
  const p = s.plan;
  const parts = lpParts(s);
  const les = !lpIsTest(s);
  const facts: TicketFace["facts"] = les
    ? [...(s.n ? [[String(s.n), "課", s.half ? `Lesson, ${s.half} of 2` : "Lesson"]] : []), [String(s.cards.length), "單字", "words"], ...(parts ? [[String(parts.n), "部分", "parts"]] : [])] as TicketFace["facts"]
    : [s.k === "side" ? ["12", "題", "questions"] : p!.b ? [p!.a + "–" + p!.b, "課", "Lessons"] : [p!.bk!.join("、"), "冊", "Books"], ["80%", "及格", "to pass"]];
  const prev = lpS[i - 1];
  return { zh: s.zh, en: s.en, code: s.code, from: prev ? { zh: prev.zh, en: prev.en } : null, line: OB_LINES[dkLine()].zh,
    no: les ? s.n ? `第${zhNum(s.n)}課` : "單程票" : stopKind(p!).zh, noEn: les ? s.n ? "Lesson " + s.n : "Single" : stopKind(p!).en,
    title: les ? s.title || (s.st ? "" : prettyDeck(deck!.name)) : stopKind(p!).zh, sub: parts?.en || lpKind(s), facts,
    fact: les ? `單字 ${s.cards.length} 個` : "80% 及格", mark: s.ok ? lpStampZi(s) : "" };
}

/* ---------- a stop's parts, and the one main button ---------- */
type LpDo = "words" | "lesson" | "pages" | "test" | "stamp" | "lock" | "review" | "deck" | "onward" | "zhuyin";
interface LpPart { do: LpDo; ic?: string; zi?: string; t: string; d: string; done?: boolean; /** never ticked, never next */ free?: boolean; next?: boolean }

/** lessons and book pages here: open, behind "Request full access", or not offered */
const lpAccess = (g: string) => ({ les: lsHas(g), pages: bpHas(g), lock: !lsHas(g) && !bpHas(g) && !bpAny() && !!rideWhy(g)[1] });

/** the zhuyin branch leaves the line here: Book 1's first lesson */
const lpZy = (s: LpStop) => s.g === "B1L01" && s.half !== 2;

function lpList(s: LpStop): LpPart[] {
  const o: LpPart[] = [];
  if (lpIsTest(s)) {
    const side = s.k === "side";
    o.push({ do: "test", ic: "keys", t: ticketCap(lpTestName(s)), d: side ? "12 questions, 80% right to pass" : "80% right to pass", done: s.ok },
      { do: "stamp", zi: lpStampZi(s), t: "Stamp", d: s.ok ? "Stamped" : "Yours when you pass", done: s.ok });
  } else {
    const w = s.cards.length;
    const fresh = w - s.l - s.s;
    o.push({ do: "words", ic: "keys", t: "Words", d: fresh === w ? plural(w, "new word") : s.l === w ? `All ${w} learned` : `${s.l} of ${w} learned` + (fresh ? "" : ", the rest come back as reviews"), done: !fresh });
    const can = lpAccess(s.g);
    const p = lpParts(s);
    const all = p ? p.d >= p.n : !!lsMap("lsFin")[s.g + (s.half || "")];
    if (can.les) {
      o.push({ do: "lesson", ic: "volume", t: "Lesson", d: all ? p ? `All ${p.n} parts done` : "Done" : p && p.d ? `${p.d} of ${p.n} parts done` : (p ? p.n + " parts: " : "") + (s.half === 1 ? "dialogue, grammar" : "dialogue" + (s.half ? "" : "s") + ", grammar, listening, practice"), done: all });
    } else if (can.lock) {
      o.push({ do: "lock", ic: "lock", t: "Lesson", d: "Needs book access" });
    }
    if (can.pages) {
      o.push({ do: "pages", ic: "book", t: "Book pages", d: "Textbook, workbook and audio, any time", free: true });
    } else if (can.lock) {
      o.push({ do: "lock", ic: "lock", t: "Book pages", d: "Needs book access" });
    }
    o.push({ do: "stamp", zi: lpStampZi(s), t: "Stamp", d: s.ok ? "Stamped" : can.les ? "Finish the lesson, or learn every word" : "Learn every word", done: s.ok });
    if (lpZy(s)) {
      o.push({ do: "zhuyin", zi: "注", t: "Zhuyin branch", d: zySays(), free: true });
    }
  }
  const next = s.ok ? undefined : o.find(x => !x.done && !x.free && x.do !== "lock" && x.do !== "stamp");
  if (next) {
    next.next = true;
  }
  return o;
}

/** what a ride of a station's words would hold now, as start() in session.ts counts it */
function lpWords(s: LpStop) {
  const m = modeKey();
  const now = Date.now();
  const pool = s.cards.filter(i => usable(deck!.cards[i], m, false) && wordOn(deck!.cards[i], m, false, false));
  const rec = pool.map(i => getRec(prog!, m, i));
  const n = Math.max(1, +$("n").value || 20);
  const all = rec.filter(r => r && r.d <= now).length;
  const due = Math.min(all, n);
  const fresh = rec.filter(r => !r).length;
  const cap = newCap();
  const left = cap ? Math.max(0, cap - newCount()) : 1e9;
  const on = $("ln").checked && !($("rf").checked && all > due);
  return { due, fresh, nw: on ? Math.min(+$("nn").value || 0, n - due, left, fresh) : 0, had: Math.min(n, pool.length - fresh), capped: !left };
}
/** the line's reviews due now, in the way of answering picked */
function lpDue(): { due: number; weak: number } {
  const m = modeKey();
  const now = Date.now();
  const rec = deck!.cards.map((c, i) => usable(c, m, false) && wordOn(c, m, false, false) ? getRec(prog!, m, i) : null);
  return { due: rec.filter(r => r && r.d <= now).length, weak: rec.filter(isWeak).length };
}

/** the first station from i on that a ride can take new words from; -1: none */
const lpFresh = (i: number) => lpS.findIndex((s, k) => k >= i && lpIsLes(s) && lpWords(s).nw > 0);

/** the main button: what comes next at a station */
function lpMain(i: number): { do: LpDo; t: string; d: string } {
  const s = lpS[i];
  if (lpAllDone()) {
    const { due } = lpDue();
    if (due) {
      const n = Math.min(due, +$("n").value || 20);
      return { do: "review", t: "Review " + plural(n, "word"), d: "Every station is stamped. " + (due > n ? due + " words are due today" : due === 1 ? "This word is due today" : "These words are due today") };
    }
  }
  if (lpIsTest(s)) {
    const t = lpTestName(s);
    return { do: "test", t: s.ok ? `Take the ${t} again` : stLeft()[s.code] ? `Go on with the ${t}` : `Start the ${t}`, d: s.k === "side" ? "Optional, 12 questions" : (s.k === "book" ? `Lessons ${s.plan!.a}–${s.plan!.b}` : stopSpan(s.plan!)) + ", 80% right to pass" };
  }
  const w = lpWords(s);
  const go: LpDo = s.k === "deck" ? "deck" : "words";
  if (w.nw) {
    const min = rideMin(w.due, w.nw);
    return { do: go, t: "Learn " + plural(w.nw, "word"), d: (w.fresh === s.cards.length ? w.fresh + "" : w.fresh + " left") + (s.k === "deck" ? " in this deck" : " at this station") + (w.due ? `, and ${w.due} to review` : "") + `, about ${min} min` };
  }
  if (lpAccess(s.g).les) {
    const p = lpParts(s);
    const L = "lesson" + (s.n ? " " + s.n : "");
    const begun = p ? p.d : Object.keys(lsMap("lsOk")).some(x => x.startsWith(s.g.toLowerCase().replace("l", ".l") + "."));
    if (p ? p.d < p.n : !lsMap("lsFin")[s.g + (s.half || "")]) {
      return { do: "lesson", t: begun ? "Go on with " + L : "Start " + L, d: p ? `Part ${p.d + 1} of ${p.n}` : lpKind(s) };
    }
    if (!w.due) {
      return { do: "lesson", t: "Repeat " + L, d: s.ok ? "Already stamped, so just for practice" : "Every part is done" };
    }
  }
  if (w.due) {
    return { do: go, t: "Review " + plural(w.due, "word"), d: "Due today at this station" };
  }
  /* every word begun, none due: this station is learned by waiting. The line's own next step meanwhile, unless this
     station was picked */
  if (!lpSel && s.k === "les") {
    const { due } = lpDue();
    if (due) {
      return { do: "review", t: "Review " + plural(Math.min(due, +$("n").value || 20), "word"), d: "Due today on this line" };
    }
    const j = lpFresh(i);
    if (j >= 0) {
      return { do: "onward", t: "Learn " + plural(lpWords(lpS[j]).nw, "word"), d: `From ${lpS[j].zh} ${lpS[j].en}, the next station with new words` };
    }
  }
  if (w.had) {
    return { do: go, t: "Review " + plural(w.had, "word"), d: w.fresh ? w.capped ? "Today’s limit for new words is reached" : "New words are off in Settings" : s.l === s.cards.length ? `All ${s.l} learned, so just for practice` : "None due yet. Learn them all for the stamp" };
  }
  return { do: go, t: "Learn " + plural(w.fresh, "word"), d: w.capped ? "Today’s limit for new words is reached" : "New words are off in Settings" };
}

/* ---------- doing it ---------- */
/** rides one station's words, whatever Change ride has picked */
function lpRide(i: number) {
  const s = lpS[i];
  const was = lr;
  lr = s.g ? [s.g, s.g] : null;
  $("sm").checked = false;
  $("cl").checked = false;
  lsWords = new Set(s.cards.map(k => deck!.cards[k].h));
  lsRet = "";
  rideOn = lpOnward;
  try {
    start();
  }
  finally {
    lr = was;
  }
}
/** "Next station" at the end of that ride: the first station, from this one on, with new words left */
async function lpOnward() {
  const from = cur?.c.g || "";
  await openDeck(deck!.id);
  const i = lpFresh(Math.max(0, lpS.findIndex(s => s.g >= from)));
  if (i < 0) {
    start();
    return;
  }
  lpSel = i === lpNext() ? "" : lpS[i].id;
  lpRide(i);
}
/** a ride over the whole line, whatever Change ride has picked */
function lpLineRide(f: () => void) {
  const was = lr;
  lr = null;
  $("sm").checked = false;
  $("cl").checked = false;
  try {
    f();
  }
  finally {
    lr = was;
  }
}
function lpGo(what: LpDo, i: number) {
  const s = lpS[i];
  const id = deck!.id;
  switch (what) {
    case "words":
      lpRide(i);
      break;
    case "deck":
      start();
      break;
    case "lesson":
      void openLesson(s.g, id, s.half);
      break;
    case "pages":
      openPages(s.g);
      break;
    case "test":
      void openStop(s.code, id);
      break;
    case "stamp":
      void openBook(deck!.name);
      break;
    case "lock":
      reqOpen();
      break;
    case "zhuyin":
      void openZhuyin();
      break;
    case "review":
      reviewsOnly();
      break;
    case "onward":
      lpRide(lpFresh(i));
      break;
  }
}

/* ---------- drawing it ---------- */
const lpBack = () => {
  const n = lpNext();
  return n >= 0 && n !== lpAt() ? `<button class="lnk" type="button" data-go="${n}">Back to ${ticketZh(lpS[n].zh)}</button>` : `<small>${lpWide.matches ? "Hold and slide, or click a station" : "Hold and slide"}</small>`;
};
const lpTag = (s: LpStop) => s.st ? stopTag(s.st, "lp-tag" + (s.ok ? " ok" : "") + (s.st.num.length > 2 ? " w" : "")) : "";

/** the whole page */
function lpPaint() {
  if (!deck || !prog) {
    return;
  }
  lpS = lpStops(deck, prog);
  const key = deck.id + "|" + (lr || []).join("|");
  if (key !== lpLr) {
    const was = lpLr.startsWith(deck.id + "|");
    lpLr = key;
    /* one station picked in Change ride: the page goes to it. One picked long ago counts until it is stamped */
    const mine = lr && lr[0] === lr[1] ? lpS.filter(s => s.g === lr![0]) : [];
    const to = mine.find(s => !s.ok) || (was ? mine[0] : undefined);
    lpSel = to && lpS.indexOf(to) !== lpNext() ? to.id : "";
  }
  if (lpS.findIndex(s => s.id === lpSel) === lpNext()) {
    lpSel = "";
  }
  lpStrip();
  lpPanel();
  lpFoot();
}
/** the station's ticket, button and list */
function lpPanel() {
  const i = lpAt();
  const s = lpS[i];
  if (!s) {
    return;
  }
  const k = ticketNow();
  const tk = `<div class="lp-tkb">${ticketCanvas(k, lpFace(i)!, lpThree.matches)}${TICKET_CHG}</div>`;
  /* a ticket that stands upright has the lesson beside it */
  $("lptk").innerHTML = !ticketUp(k) ? tk : `<div class="lp-tra">${tk}<div class="lp-inf"><span class="lp-tn">${lpTag(s)}<small>${escH(lpIsTest(s) ? s.k === "side" ? "Optional" : ticketCap(lpTestName(s)) : lpKind(s))}</small></span>`
    + `<b lang="zh-TW">${escH(lpIsTest(s) ? stopKind(s.plan!).zh : s.title || s.zh)}</b><small>${escH(lpParts(s)?.en || lpKind(s))}</small></div></div>`;
  const m = lpMain(i);
  $("start").textContent = m.t;
  $("start").dataset.do = m.do;
  $("lpsub").textContent = m.d;
  const ps = lpList(s);
  $("lppts").innerHTML = ps.map((x, n) => {
    const c = [x.done ? "done" : x.next ? "next" : x.do === "lock" ? "lock" : s.ok ? "open" : "", n && (s.ok || ps[n - 1].done) ? "up" : "", s.ok || x.done ? "dn" : ""].filter(Boolean).join(" ");
    const id = x.do === "lesson" ? ' id="lsgo"' : x.do === "pages" ? ' id="bpgo"' : "";
    return `<li class="${c}"><button class="lp-pt" type="button"${id} data-do="${x.do}"><span class="lp-ci${x.zi ? " lp-sp" : ""}" aria-hidden="true">${x.zi ? ticketZh(x.zi) : ic(x.done ? "check" : x.ic!)}</span>`
      + `<span class="lp-tx"><b>${x.t}</b><small>${x.d}</small></span><span class="lp-r">${x.next ? '<span class="lp-nx">Next</span>' : x.done && x.do !== "stamp" ? "Again" : ""}${ic("chev")}</span></button></li>`;
  }).join("");
  lpCover(s);
  lpFit();
}
const LP_TONES = [["ˉ", "First", "high and level"], ["ˊ", "Second", "rising"], ["ˇ", "Third", "low"], ["ˋ", "Fourth", "falling"]];
/** a station with only a test on it: what the test is about, in the room that leaves. A phone shows a review's lessons only */
function lpCover(s: LpStop) {
  const el = $("lpcov");
  const p = s.plan;
  el.className = "lp-cov" + (lpIsTest(s) ? "" : " hid") + (s.k === "side" || s.k === "book" || p && !p.b ? " lp-pc" : "") + (s.k === "book" ? " n15" : "") + (s.k === "side" && !p!.hear ? " tones" : "");
  if (!p || !lpIsTest(s)) {
    el.textContent = "";
    return;
  }
  if (s.k === "side") {
    el.innerHTML = p.hear ? "<p>You hear a word from this book and pick it out of four.</p>"
      : "<small>The four tones you’ll hear</small><div>" + LP_TONES.map(t => `<p><i aria-hidden="true">${t[0]}</i><b>${t[1]}</b><small>${t[2]}</small></p>`).join("") + "</div>";
    return;
  }
  if (!p.b) {
    el.innerHTML = `<p>Words and grammar from ${stopSpan(p)}.</p>`;
    return;
  }
  const in_ = lpS.map((x, k) => ({ x, k })).filter(({ x }) => lpIsLes(x) && x.n >= p.a && x.n <= p.b);
  el.innerHTML = `<small>Lessons in this test${p.bk ? ", with " + stopSpan({ ...p, b: 0 }) : ""}</small><div>` + (s.k === "book"
    ? [...new Set(in_.map(({ x }) => x.n))].map(n => {
      const a = in_.filter(({ x }) => x.n === n);
      return `<button type="button" data-go="${a[0].k}"${a.every(({ x }) => x.ok) ? ' class="ok"' : ""} aria-label="Lesson ${n}, ${escH(a[0].x.en)}">${n}</button>`;
    }).join("")
    : in_.map(({ x, k }) => `<button type="button" data-go="${k}"${x.ok ? ' class="ok"' : ""}><b lang="zh-TW">${escH(x.zh)}</b><small>${escH(x.label + (x.half ? ", part " + x.half : ""))}</small></button>`).join("")) + "</div>";
}

/** a part of the line's words, as a whole percent that never says 0 for some */
const lpPct = (n: number, all: number) => (n && n < all / 200 ? "<1" : Math.round(100 * n / Math.max(1, all))) + "%";
const LP_BAR = 40;
let lpMore = false;
/** the words board, the reviews, and the other ways to practise */
function lpFoot() {
  const sum = deck!.cards.length;
  const { l, s: st } = lpCount(prog!, deck!.cards.map((_, i) => i));
  const row = (c: string, z: string, e: string, n: number) => `<li${c ? ` class="${c}"` : ""}><span>${ticketZh(z)} ${e}</span><b>${n}</b><b>${lpPct(n, sum)}</b></li>`;
  $("lpled").innerHTML = row("", "學會", "Learned", l) + row("mid", "學習中", "Started", st) + row("low", "未學", "New", sum - l - st);
  const a = l && Math.max(1, Math.round(LP_BAR * l / sum));
  const b = st && Math.max(1, Math.round(LP_BAR * st / sum));
  $("lppx").innerHTML = Array.from({ length: LP_BAR }, (_, i) => `<i${i < a ? ' class="a"' : i < a + b ? ' class="m"' : ""}></i>`).join("");
  $("lpsum").textContent = String(sum);
  const { due, weak } = lpDue();
  const n = Math.min(due, +$("n").value || 20);
  const put = (id: "rvgo" | "weak" | "lstb", t: string, d: string, on: boolean) => {
    const x = $(id);
    x.querySelector("b")!.textContent = t;
    x.querySelector("small")!.textContent = d;
    x.disabled = !on;
  };
  put("rvgo", due ? "Review " + plural(n, "word") : "Reviews", due > n ? due + " are due on this line today" : due ? "Due today on this line" : l + st ? "Nothing due now" : "They start after your first words", !!due);
  put("weak", weak ? "Practise " + plural(weak, "weak spot") : "Weak spots", weak ? "The words you miss most" : "None yet", !!weak);
  const got = lpS.filter(s => s.ok).length;
  put("lstb", "Stamp book", got ? `${got} of ${plural(lpS.length, "stamp")}` : "No stamps yet", true);
  // the main button already offers the reviews
  const main = $("start").dataset.do === "review";
  const show = { rvgo: !weak || !!due && !main, weak: !!weak, lstb: !(weak && due && !main) };
  (["rvgo", "weak", "lstb"] as const).forEach(id => $(id).classList.toggle("hid", !show[id]));
  $("rvgo").classList.toggle("lp-pc", !due || main);
  const rows = +(!!due && !main) + +!!weak;
  $("lpprc").classList.toggle("bare", !rows);
  const six = [...$("lpsix").children].filter(x => !x.classList.contains("hid")).length;
  $("lpprc").classList.toggle("open", lpMore);
  $("lpmo").setAttribute("aria-expanded", String(lpMore));
  $("lpmo").textContent = lpMore ? "Fewer ways to practise" : six + (rows ? " more" : "") + " ways to practise";
}

/** the ticket is scaled as one piece to the room its column gives it */
function lpFit() {
  const el = $("lptk");
  const w = el.clientWidth;
  if (!w) {
    return;
  }
  const big = lpThree.matches;
  const k = w / (big ? 440 : 420);
  const kt = .887 * (big ? k : 1);
  for (const [n, v] of [["--k", k.toFixed(4)], ["--kh", ((big ? 290 : 280) * k).toFixed(1) + "px"], ["--kt", kt.toFixed(4)], ["--tw", (212 * kt).toFixed(1) + "px"], ["--th", (372 * kt).toFixed(1) + "px"]]) {
    el.style.setProperty(n, v);
  }
}

/* ---------- the line you hold and slide: its stops and the track between them, all moved by transforms ---------- */
/** a name down the line, one character under the other; a number stays together (台北101) */
const lpCells = (t: string) => (t.match(/\d+|[^\d]/g) || []).map(c => `<i${/\d|\//.test(c) ? ' class="t"' : ""}>${escH(c)}</i>`).join("");
function lpStrip() {
  const N = lpS.length;
  $("lpln").classList.toggle("hid", N < 2);
  if (N < 2) {
    return;
  }
  const n = lpNext();
  const a = lpAt();
  $("lpall").textContent = "All " + N;
  const el = $("lpwv");
  el.innerHTML = lpS.slice(1).map(s => `<i class="lp-sg${s.ok ? " ok" : ""}"></i>`).join("")
    + lpS.map((s, i) => `<span class="lp-nd${s.ok ? " ok" : ""}${i === n ? " cur" : ""}"><b>${lpIsLes(s) ? s.n || "" : ticketZh(lpZi(s))}</b></span>`).join("")
    + lpS.map((s, i) => `<span class="lp-v${s.ok || i === n ? "" : " far"}" lang="zh-TW" aria-hidden="true">${lpCells(s.zh)}</span>`).join("");
  el.setAttribute("aria-valuemin", "1");
  el.setAttribute("aria-valuemax", String(N));
  lpMarks(a);
  // another book, or fewer stops than before: the wave stands still at the station, it doesn't come from the old one
  if (lpW.key !== deck!.id + N) {
    lpW.key = deck!.id + N;
    lpW.f = null;
  }
  lpPut();
  lpRun();
}
/** the strip's marks for the station shown */
function lpMarks(i: number) {
  const N = lpS.length;
  const el = $("lpwv");
  el.setAttribute("aria-valuenow", String(i + 1));
  el.setAttribute("aria-valuetext", lpSay(i));
  el.querySelectorAll(".on").forEach(e => e.classList.remove("on"));
  el.children[N - 1 + i]?.classList.add("on");
  el.children[2 * N - 1 + i]?.classList.add("on");
  $("lpbk").disabled = !i;
  $("lpfw").disabled = i === N - 1;
  $("lphint").innerHTML = lpBack();
}

/** where the stops stand. x, y: from the strip's left and its line; k: how big; n and o: how much of its number and name
    shows; v: how big the name is */
interface LpSpot { x: number; y: number; k: number; n: number; v: number; o: number }
/** the wave with its top over f (0 to N-1), standing a high (0 to 1), on a strip w wide; X: where its top is.
    A crowded line is a lens: stops near the finger spread out and show their number and name, the ends stay put.
    Otherwise every stop shows both, and those beside the top only make room */
function lpWave(N: number, f: number, a: number, w: number, wide: boolean): { q: LpSpot[]; X: number } {
  const p = w / N;
  const at = (f + .5) * p;
  const bell = (d: number, s: number) => Math.exp(-d * d / (2 * s * s));
  const show = (v: number) => Math.max(0, Math.min(1, v));
  const at_ = Array.from({ length: N }, (_, i) => i);
  if (p >= (wide ? 17 : 34)) {
    // smaller circles where they would touch, as on a line of 40 stops
    const base = Math.min(.667, (p - 3) / (wide ? 33 : 26));
    const v = wide ? .78 : .9;
    return { X: at, q: at_.map(i => {
      const d = i - f;
      const g = bell(d, 1.3) * a;
      const k = base + (1 - base) * g;
      return { x: (i + .5) * p + 16 * a * Math.tanh(d / 1.5) * Math.exp(-d * d / 50), y: -14 * g, k, n: base < .6 ? show((k - .5) / .1) : 1, v: v + (1 - v) * g, o: 1 };
    }) };
  }
  /* close to an end there is little room, so the lens leans inwards a bit */
  const lean = (n: number) => 20 * Math.exp(-(((n - 2) / 4) ** 2)) * a;
  const X = at + lean(f) - lean(N - 1 - f);
  return { X, q: at_.map(i => {
    const d = i - f;
    const n = (d < 0 ? f : N - 1 - f) + .5;
    const room = d < 0 ? X : w - X;
    const t = Math.abs(d) / n;
    const L = Math.max(0, 26 * n / room - 1) * a;
    const gap = room * (L + 1) / n / (1 + L * t) ** 2;
    const g = bell(d, 1.25) * a;
    const small = Math.min(.31, .8 * p / 26) * (1 - .35 * a * (1 - bell(d, 4)));
    const k = small + (1 - small) * g;
    return { x: X + Math.sign(d) * room * (L + 1) * t / (L * t + 1), y: -12 * g, k, n: show((k - .48) / .2), v: .88 + .12 * g, o: show((1.3 - Math.abs(d) / 2.3) * a) * show((gap - 13) / 4) };
  }) };
}
/** f: the stop the wave's top is over (null: not placed yet), a: how high it stands, p: where the marker points; over:
    where the finger or the mouse is; hold: it holds the line */
const lpW = { key: "", f: null as number | null, a: 0, p: 0, over: null as number | null, hold: false, raf: 0, t: 0 };
/** what the wave is heading for: the finger, the mouse, or the station shown */
const lpAim = (): [number, number, number] => lpW.hold && lpW.over != null ? [lpW.over, 1, lpW.over]
  : lpW.over != null ? [lpW.over, .85, lpAt()] : [lpAt(), $("lpwv").matches(":focus-visible") ? 1 : lpWide.matches ? .55 : .8, lpAt()];
const lpNear = (f: number) => Math.max(0, Math.min(lpS.length - 1, Math.round(f)));
function lpPut() {
  const el = $("lpwv");
  const N = lpS.length;
  const w = el.offsetWidth;
  if (N < 2 || !w || el.children.length !== 3 * N - 1) {
    return;
  }
  if (lpW.f == null) {
    [lpW.f, lpW.a, lpW.p] = lpAim();
  }
  const wide = lpWide.matches;
  const { q, X } = lpWave(N, lpW.f, lpW.a, w, wide);
  const pw = w / N;
  const k = el.children as HTMLCollectionOf<HTMLElement>;
  for (let i = 0; i < N - 1; i++) {
    const x = q[i + 1].x - q[i].x;
    const y = q[i + 1].y - q[i].y;
    k[i].style.transform = `translate(${q[i].x.toFixed(1)}px,${q[i].y.toFixed(1)}px) rotate(${Math.atan2(y, x).toFixed(4)}rad) scaleX(${(Math.hypot(x, y) / 100).toFixed(4)})`;
  }
  q.forEach((o, i) => {
    const nd = k[N - 1 + i];
    const v = k[2 * N - 1 + i];
    nd.style.transform = `translate(${o.x.toFixed(1)}px,${o.y.toFixed(1)}px) scale(${o.k.toFixed(3)})`;
    (nd.firstChild as HTMLElement).style.opacity = o.n.toFixed(2);
    v.style.transform = `translate(${o.x.toFixed(1)}px,${(o.y * .5).toFixed(1)}px) scale(${o.v.toFixed(3)})`;
    v.style.opacity = o.o.toFixed(2);
  });
  const mark = $("lpptr");
  if (!wide) {
    mark.style.transform = `translateX(${(16 + X + (lpW.p - lpW.f) * pw).toFixed(1)}px)`;
  } else {
    /* a computer's ticket isn't under every station, so a frame stands round the station instead of an arrow. Its top is
       the circle's, a little bigger, and rises with it; its foot stays put. Between two stations it is between their
       shapes. In three pieces (cap, middle, foot), so that only transforms change */
    const i = Math.max(0, Math.min(N - 2, Math.floor(lpW.p)));
    const t = lpW.p - i;
    const mid = (n: "x" | "y" | "k") => q[i][n] + (q[i + 1][n] - q[i][n]) * t;
    const z = mid("k");
    const top = 42 + mid("y") - 19 * z;
    const h = (182 - top) / z;
    const [, b, c] = mark.children as HTMLCollectionOf<HTMLElement>;
    mark.style.transform = `translate(${(16 + mid("x")).toFixed(1)}px,${top.toFixed(1)}px) scale(${z.toFixed(3)})`;
    b.style.transform = `translateY(18.5px) scaleY(${((h - 30) / 100).toFixed(3)})`;
    c.style.transform = `translateY(${(h - 12).toFixed(1)}px)`;
  }
  const bub = $("lpbub");
  bub.classList.toggle("see", lpW.over != null);
  if (lpW.over != null) {
    const s = lpS[lpW.hold ? lpAt() : lpNear(lpW.over)];
    if (bub.dataset.id !== s.id) {
      bub.dataset.id = s.id;
      bub.innerHTML = `<b lang="zh-TW">${escH(s.zh)}</b><span>${escH(s.en)}</span><small>${escH(lpShort(s))}</small>`;
    }
    bub.style.transform = `translateX(${Math.max(8, Math.min(w + 24 - bub.offsetWidth, 16 + X - bub.offsetWidth / 2)).toFixed(1)}px)`;
  }
}
/** a step of the wave towards where it's heading; it sleeps once it's there */
function lpTick(now: number) {
  const dt = Math.min(50, now - (lpW.t || now - 16));
  lpW.t = now;
  lpW.raf = 0;
  if ($("dk").classList.contains("hid") || lpS.length < 2) {
    return;
  }
  if (lpW.f == null) {
    lpPut();
    return;
  }
  const to = lpAim();
  const ease = (T: number) => lessMotion() ? 1 : 1 - Math.exp(-dt / T);
  const T = lpW.hold ? 55 : 110;
  lpW.f += (to[0] - lpW.f) * ease(T);
  lpW.a += (to[1] - lpW.a) * ease(130);
  lpW.p += (to[2] - lpW.p) * ease(T);
  if (Math.max(Math.abs(to[0] - lpW.f), Math.abs(to[1] - lpW.a), Math.abs(to[2] - lpW.p)) < .003) {
    [lpW.f, lpW.a, lpW.p] = to;
  } else {
    lpRun();
  }
  lpPut();
}
const lpRun = () => {
  lpW.raf ||= requestAnimationFrame(lpTick);
};
/** the wave wakes up after a rest: the time it slept isn't a step */
const lpWake = () => {
  if (!lpW.raf) {
    lpW.t = 0;
  }
  lpRun();
};

/** shows station i: only the ticket, its list and the strip's marks change, so the wave never starts anew */
function lpPick(i: number) {
  const was = lpAt();
  if (i === was || i < 0 || i >= lpS.length) {
    return;
  }
  const main = $("start").dataset.do;
  lpSel = i === lpNext() ? "" : lpS[i].id;
  $("lppan").className = "lp-two " + (i > was ? "go-r" : "go-l");
  lpPanel();
  lpMarks(i);
  if (main !== $("start").dataset.do) {
    lpFoot();
  }
  lpAskText();
  lpWake();
}
/** where on the line a finger or the mouse is, as a stop */
const lpUnder = (e: PointerEvent) => {
  const r = $("lpwv").getBoundingClientRect();
  return Math.max(0, Math.min(lpS.length - 1, (e.clientX - r.left) / (r.width || 1) * lpS.length - .5));
};
{
  const el = $("lpwv");
  let down: { id: number; x: number; f: number } | null = null;
  let wait = 0;
  const grab = () => {
    clearTimeout(wait);
    if (!down) {
      return;
    }
    lpW.hold = true;
    lpW.over = down.f;
    el.classList.add("held");
    try {
      el.setPointerCapture(down.id);
    }
    catch (e) {
      // let go of meanwhile
    }
    lpPick(lpNear(lpW.over));
    lpWake();
  };
  el.addEventListener("pointerdown", e => {
    if (e.button) {
      return;
    }
    down = { id: e.pointerId, x: e.clientX, f: lpUnder(e) };
    /* a finger may only be scrolling past, so it has to rest a moment or move sideways first */
    if (e.pointerType === "touch") {
      wait = window.setTimeout(grab, 120);
    } else {
      grab();
    }
  });
  el.addEventListener("pointermove", e => {
    if (down && e.pointerId === down.id) {
      down.f = lpUnder(e);
      if (!lpW.hold) {
        if (Math.abs(e.clientX - down.x) > 6) {
          grab();
        }
        return;
      }
      lpW.over = down.f;
      /* half a stop isn't enough to change it back, so the ticket never flickers between two */
      if (Math.abs(lpW.over - lpAt()) > .6) {
        lpPick(lpNear(lpW.over));
      }
      lpRun();
    } else if (!down && e.pointerType === "mouse") {
      lpW.over = lpUnder(e);
      lpWake();
    }
  });
  const drop = (e: PointerEvent) => {
    if (!down || e.pointerId !== down.id) {
      return;
    }
    if (!lpW.hold && e.type === "pointerup") {
      lpPick(lpNear(down.f));
    }
    clearTimeout(wait);
    down = null;
    lpW.hold = false;
    if (e.pointerType !== "mouse" || e.type !== "pointerup") {
      lpW.over = null;
    }
    el.classList.remove("held");
    lpWake();
  };
  el.addEventListener("pointerup", drop);
  el.addEventListener("pointercancel", drop);
  el.addEventListener("pointerleave", () => {
    if (!down) {
      lpW.over = null;
      lpWake();
    }
  });
  /* the page stays put under a finger that holds the line */
  el.addEventListener("touchmove", e => {
    if (lpW.hold && e.cancelable) {
      e.preventDefault();
    }
  }, { passive: false });
  el.addEventListener("contextmenu", e => e.preventDefault());
  el.addEventListener("focus", lpWake);
  el.addEventListener("blur", lpWake);
  el.addEventListener("keydown", e => {
    const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 5, PageDown: -5, Home: -1e3, End: 1e3 }[e.key];
    if (by) {
      e.preventDefault();
      lpPick(lpNear(lpAt() + by));
    }
  });
}
const lpStep = (by: 1 | -1) => {
  lpPick(lpAt() + by);
  sfx("pick");
  // the arrow at an end switches off and would drop the focus
  if ($(by > 0 ? "lpfw" : "lpbk").disabled) {
    $("lpwv").focus({ preventScroll: true });
  }
};
$("lpbk").onclick = () => lpStep(-1);
$("lpfw").onclick = () => lpStep(1);
/* a frame later, as on Trip: laid out in the observer's own round, WebKit reports a "ResizeObserver loop" error */
new ResizeObserver(() => requestAnimationFrame(() => {
  lpFit();
  lpPut();
})).observe($("lp"));
for (const q of [lpWide, lpThree]) {
  q.addEventListener("change", () => {
    if (deck && !$("dk").classList.contains("hid")) {
      lpW.f = null;
      lpPaint();
    }
  });
}

/* ---------- presses ---------- */
$("start").onclick = () => {
  const i = lpAt();
  if (lpS[i]) {
    lpGo(lpMain(i).do, i);
  }
};
/** a station named somewhere on the page, or in the list of all */
function lpTo(i: number) {
  lpPick(i);
  $("start").focus({ preventScroll: true });
}
$("lp").addEventListener("click", e => {
  const b = (e.target as Element).closest<HTMLElement>("button");
  if (b?.dataset.go) {
    lpTo(+b.dataset.go);
  } else if (b?.classList.contains("lp-pt")) {
    lpGo(b.dataset.do as LpDo, lpAt());
  } else if (b?.classList.contains("lp-chg")) {
    openTickets();
  }
});
$("rvgo").onclick = () => reviewsOnly();
$("weak").onclick = () => lpLineRide(() => start(true));
$("lstb").onclick = $("dsb").onclick = () => void openBook(deck && deck.name);
$("lpmo").onclick = () => {
  lpMore = !lpMore;
  lpFoot();
};

/* ---------- a station on Trip: its ticket and its main button, without leaving the map ---------- */
/** the day a stop was stamped, "12 Dec"; an old stamp may have none */
function lpStampDay(s: LpStop): string {
  const d = stampsGot()[s.id];
  return /^\d{4}-\d\d-\d\d$/.test(d || "") ? new Date(d + "T12:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : "Yes";
}
/** what this page would say of one stop of a book that isn't open here (as onWh in trip.ts: the page's own numbers are put
    in place and back at once, so nothing here may wait). Looking changes nothing */
function lpLook(d: Deck, p: Prog, is: (s: LpStop) => boolean): { face: TicketFace; main: LpDo; t: string; can: ReturnType<typeof lpAccess>; kind: string; rows: [string, string][] } | null {
  const was = [deck, prog, lpS, lpSel, lr] as const;
  const set = [modeKey(), $("n").value, $("nn").value, $("ln").checked, $("rf").checked] as const;
  [deck, prog, lr] = [d, p, null];
  try {
    setModeChecks(bookGet("mode", "h"));
    $("n").value = bookGet("n", "20");
    $("nn").value = bookGet("nn", "10");
    $("ln").checked = LS.get("ln", "1") === "1";
    $("rf").checked = LS.get("rf", "1") === "1";
    lpS = lpStops(d, p);
    const i = lpS.findIndex(is);
    if (i < 0) {
      return null;
    }
    lpSel = i === lpNext() ? "" : lpS[i].id;
    const m = lpMain(i);
    const s = lpS[i];
    const parts = lpParts(s);
    // how far you are there: beside a ticket that stands upright
    const rows: [string, string][] = [lpIsTest(s) ? ["To pass", "80%"] : ["Learned", `${s.l}/${s.cards.length}`],
      parts && !s.ok ? ["Parts done", `${parts.d}/${parts.n}`] : ["Stamp", s.ok ? lpStampDay(s) : "Not yet"]];
    return { face: lpFace(i)!, main: m.do, t: m.t, can: lpAccess(s.g), kind: lpIsTest(s) ? lpShort(s) : s.half ? `${s.label} (${s.half}/2)` : s.label, rows };
  }
  finally {
    [deck, prog, lpS, lpSel, lr] = was;
    setModeChecks(set[0]);
    [$("n").value, $("nn").value, $("ln").checked, $("rf").checked] = [set[1], set[2], set[3], set[4]];
  }
}
/** opens a book's page at a stop, and with what, starts that there */
async function lpOpenAt(id: string, is: (s: LpStop) => boolean, what?: LpDo) {
  await openDeck(id);
  const i = lpS.findIndex(is);
  if (i >= 0) {
    lpSel = i === lpNext() ? "" : lpS[i].id;
    lpPaint();
    if (what) {
      lpGo(what, i);
    }
  }
}

/* ---------- the page's sheets ---------- */
function sheetOpen(s: HTMLElement, f: HTMLElement) {
  clearTimeout(s._t);
  s.classList.remove("hid", "out");
  sfx("sopen");
  document.documentElement.classList.add("noscroll");
  setTimeout(() => f.focus({ preventScroll: true }), 60);
}
function sheetShut(s: HTMLElement, back?: HTMLElement | null) {
  if (s.classList.contains("hid") || s.classList.contains("out")) {
    return;
  }
  s.classList.add("out");
  sfx("sclose");
  // Settings may still be open under it
  if (!document.querySelector(".sheet:not(.hid):not(.out)")) {
    document.documentElement.classList.remove("noscroll");
  }
  s._t = window.setTimeout(() => {
    s.classList.add("hid");
    s.classList.remove("out");
    back?.focus({ preventScroll: true });
  }, 220);
}
/** a phone's back button: shuts the one that is open */
function lineSheetShut(): boolean {
  for (const [id, shut] of [["tkp", closeTickets], ["lpls", closeStations], ["trk", closeTrickiest]] as const) {
    if (!$(id).classList.contains("hid")) {
      shut();
      return true;
    }
  }
  return false;
}

/* ---------- every station of the line ---------- */
/** the stations in groups: the lessons one review goes over, with it. A line without reviews: ten at a time */
function lpGroups(): number[][] {
  const o: number[][] = [];
  const tests = lpS.some(lpIsTest);
  lpS.forEach((s, i) => {
    if (!o.length || (tests ? lpIsTest(lpS[i - 1]) && !lpIsTest(s) : o[o.length - 1].length === 10)) {
      o.push([]);
    }
    o[o.length - 1].push(i);
  });
  return o;
}
function lpSpan(g: number[]): [string, string] {
  const n = g.map(i => lpS[i]).filter(s => lpIsLes(s) && s.n).map(s => s.n);
  const [a, b] = [n[0], n[n.length - 1]];
  return !n.length ? ["Stations", String(g[0] + 1)] : a === b ? ["Lesson " + a, String(a)] : [`Lessons ${a}–${b}`, `${a}–${b}`];
}
/** the groups in up to three columns, as even as they go without breaking one or changing their order */
function lpColumns(gs: number[][]): number[][][] {
  const high = (c: number[][]) => c.reduce((a, g) => a + g.length + .7, 0);
  let best = [gs];
  let least = high(gs);
  for (let i = 1; i < gs.length; i++) {
    for (let j = i; j < gs.length; j++) {
      const c = [gs.slice(0, i), gs.slice(i, j), gs.slice(j)].filter(x => x.length);
      const h = Math.max(...c.map(high));
      if (h < least) {
        least = h;
        best = c;
      }
    }
  }
  return best;
}
const lpRow = (i: number, now: number, next: number) => {
  const s = lpS[i];
  return `<li><button class="lpls-r${i === now ? " on" : ""}" type="button" data-go="${i}"${i === now ? ' aria-current="true"' : ""}><span class="lpls-l" aria-hidden="true"></span>${lpTag(s) || `<span class="tag lp-tag solo${s.ok ? " ok" : ""}"><b>${s.n || ""}</b></span>`}`
    + `<span class="lpls-n"><b lang="zh-TW">${escH(s.zh)}</b><span>${escH(s.en)}</span></span><span class="lpls-e"><small>${escH(lpShort(s) + (s.half ? `, ${s.half}/2` : ""))}</small>${s.ok ? `<span role="img" aria-label="Stamped">${ic("check")}</span>` : i === next ? '<span class="lp-nx">Next</span>' : ""}</span></button></li>` + (lpZy(s) ? `<li class="lpls-b"><button class="lpls-r" type="button" data-zy><svg class="lpls-z" viewBox="0 0 32 40" aria-hidden="true"><path d="M2 0V12Q2 30 16 30H20"/><circle cx="24" cy="30" r="5"/></svg><span class="lpls-l" aria-hidden="true"></span>`
    + `<span class="lpls-n"><b lang="zh-TW">注音支線</b><span>Zhuyin branch</span></span><span class="lpls-e"><small>${zyDone() ? `${zyDone()} of 10` : "Optional"}</small></span></button></li>` : "");
};
function openStations() {
  const now = lpAt();
  const next = lpNext();
  const gs = lpGroups();
  const to = next < 0 ? lpS.length - 1 : next;
  $("lplst").textContent = `All ${lpS.length} stations`;
  $("lplsm").textContent = (lpWide.matches ? "Click" : "Tap") + " one to see its ticket";
  const group = (g: number[]) => {
    const [t] = lpSpan(g);
    return `<section class="lpls-g" style="flex-grow:${g.length}"><h3>${t}<small>${g.filter(i => lpS[i].ok).length} of ${g.length} stamped</small></h3><ol>${g.map(i => lpRow(i, now, next)).join("")}</ol></section>`;
  };
  $("lplsb").innerHTML = lpWide.matches ? lpColumns(gs).map(c => `<div>${c.map(group).join("")}</div>`).join("") : gs.map(group).join("");
  $("lpls").style.setProperty("--n", String(lpColumns(gs).length));
  for (const id of ["lplsg", "lplsn"] as const) {
    $(id).innerHTML = `<span>${next < 0 ? "Last stop" : "Next stop"}: ${ticketZh(lpS[to].zh)}</span>`;
    $(id).dataset.go = String(to);
  }
  $("lplsj").innerHTML = gs.length > 1 ? gs.map((g, k) => `<button type="button" data-j="${k}" aria-label="${lpSpan(g)[0]}">${lpSpan(g)[1]}</button>`).join("") : "";
  $("lplsjh").classList.toggle("hid", gs.length < 2);
  setLine($("lpls"), dkLine());
  const on = $("lplsb").querySelector<HTMLElement>(".on")!;
  sheetOpen($("lpls"), on);
  // the station shown, in view and clear of its group's heading
  $("lplsb").scrollTop = on.getBoundingClientRect().top - $("lplsb").getBoundingClientRect().top - 112;
  lpJumpMark();
}
const closeStations = () => sheetShut($("lpls"), $("lpall"));
const lpHeads = () => [...$("lplsb").querySelectorAll<HTMLElement>(".lpls-g")];
/** the bar at the foot marks the lessons in view */
function lpJumpMark() {
  const b = $("lplsb");
  const g = lpHeads();
  let k = 0;
  g.forEach((e, i) => {
    if (e.offsetTop - g[0].offsetTop <= b.scrollTop + 40) {
      k = i;
    }
  });
  if (b.scrollTop && b.scrollTop + b.clientHeight >= b.scrollHeight - 2) {
    k = g.length - 1;
  }
  [...$("lplsj").children].forEach((e, i) => e.classList.toggle("on", i === k));
}
$("lplsb").addEventListener("scroll", lpJumpMark, { passive: true });
const lpJump = (k: number, soft: boolean) => {
  const g = lpHeads();
  $("lplsb").scrollTo({ top: g[k].offsetTop - g[0].offsetTop, behavior: soft && !lessMotion() ? "smooth" : "instant" });
};
{
  /* a finger may run along the bar, as along the letters of a phone book */
  const el = $("lplsj");
  let run: { x: number; on: boolean } | null = null;
  el.addEventListener("pointerdown", e => {
    run = { x: e.clientX, on: false };
  });
  el.addEventListener("pointermove", e => {
    if (run && (run.on || Math.abs(e.clientX - run.x) > 8)) {
      if (!run.on) {
        run.on = true;
        el.setPointerCapture(e.pointerId);
      }
      const r = el.getBoundingClientRect();
      const n = el.children.length;
      lpJump(Math.max(0, Math.min(n - 1, Math.floor((e.clientX - r.left) / r.width * n))), false);
    }
  });
  el.addEventListener("click", e => {
    const j = (e.target as Element).closest<HTMLElement>("[data-j]")?.dataset.j;
    if (j && !run?.on) {
      lpJump(+j, true);
    }
    run = null;
  });
  el.addEventListener("pointercancel", () => {
    run = null;
  });
}
$("lpall").onclick = () => openStations();
$("lplsx").onclick = $("lplsc").onclick = () => closeStations();
$("lpls").addEventListener("click", e => {
  if ((e.target as Element).closest("[data-zy]")) {
    sheetShut($("lpls"));
    void openZhuyin();
    return;
  }
  const go = (e.target as Element).closest<HTMLElement>("[data-go]")?.dataset.go;
  if (go) {
    lpPick(+go);
    scrollTo(0, 0);
    sheetShut($("lpls"), $("start"));
  }
});
$("lplsb").addEventListener("keydown", e => {
  const row = (e.target as Element).closest<HTMLElement>(".lpls-r");
  if (row && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
    e.preventDefault();
    const all = [...$("lplsb").querySelectorAll<HTMLElement>(".lpls-r")];
    all[all.indexOf(row) + (e.key === "ArrowUp" ? -1 : 1)]?.focus();
  }
});

/* ---------- the words missed most, from the ⋯ menu ---------- */
/** the words missed in the way of answering picked, the most missed first */
function lpMissed(): [Card, Rec][] {
  const m = modeKey();
  return deck!.cards.map((c, i) => [c, getRec(prog!, m, i)] as [Card, Rec | null]).filter((x): x is [Card, Rec] => !!x[1] && x[1].w > 0).sort((x, y) => y[1].w - x[1].w);
}
function openTrickiest() {
  const w = lpMissed();
  $("trkm").textContent = w.length + " missed";
  $("dw").replaceChildren(...w.slice(0, 60).map(([k, c]) => {
    const r = document.createElement("div");
    r.className = "tw";
    const h = document.createElement("span");
    h.className = "tw-h";
    h.lang = "zh-TW";
    h.appendChild(rubyNode(k.h, k.p) || document.createTextNode(k.h));
    const e = document.createElement("span");
    e.className = "tw-e";
    e.lang = "en";
    e.textContent = (rubyNode(k.h, k.p) ? "" : k.p + "  ") + k.e;
    const n = document.createElement("span");
    n.className = "tw-c";
    n.title = "Missed " + c.w + "×" + (c.tw ? " (" + c.tw + " for tones)" : "") + (c.w >= LEECH ? ". Leech: paused for 3 days" : "");
    n.innerHTML = (c.w >= LEECH ? '<span class="lc" lang="zh-TW" aria-label="leech">難</span>' : '<span class="zi" lang="zh-TW">錯</span>') + "<span>" + c.w + "×</span>";
    r.append(h, e, n);
    return r;
  }));
  setLine($("trk"), dkLine());
  sheetOpen($("trk"), $("trkx"));
}
const closeTrickiest = () => sheetShut($("trk"), $("dmo"));
$("dtrk").onclick = () => openTrickiest();
$("trkx").onclick = () => closeTrickiest();
modalKeys($("lpls"), () => closeStations());
modalKeys($("trk"), () => closeTrickiest());
dragClose($("lpls"), () => closeStations());
dragClose($("trk"), () => closeTrickiest());
