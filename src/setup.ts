/* Zhàntái · Setting up: the first run's questions (learned Chinese before, which lesson, how long a day), a look at tones for a beginner,
   and a first ride: the first lesson, or 3 words where there is none to open; "Set up again" in Settings. The steps and the
   lesson list are in shell.ts, the minutes in day.ts, the twelve words in word-check.ts, the lesson started at in start-lesson.ts.

   What to learn first isn't asked (filbert, 2026-12-30): a beginner can't judge it. Someone new starts with characters, picked
   from four. Skipping a step keeps its default: nothing yet (Book 1, lesson 1), 20 minutes a day. Nothing here needs an
   account; only getting the book needs the internet, once.
   LS "oblv": 0 new, 1 learned with these books, 2 learned another way. */

type AskMode = "h" | "p" | "e";
/** what each step holds before it is touched, for its Skip */
interface ObInit { know: number; line: number; from: number; plan: number }

/* setting up again, from Settings */
let obAgain = false;
/* nothing of theirs to keep: the first run, or setting up again without a book */
let obFresh = true;
/* the choices made by hand. Setting up again changes only these */
const obSet = new Set<"know" | "line" | "from" | "plan">();
let obKnow = 0;
/* the lesson is picked by hand after the twelve words */
let obHand = false;
let obInit: ObInit = { know: 0, line: 0, from: 1, plan: 1 };
/* setting up again while riding a deck of their own: it stays unless they pick a line */
let obOwn = "";
/* the book is on its way: no step back meanwhile */
let obBusy = false;
let obGot: Promise<Deck | null> | null = null;

/** the day as picked; else the one they have, from numbers set before there were minutes */
const obDay = (): DayPlan => DAY_PLANS[obPlan] || dayPlanOf(LS.get("lastDeck", ""));
/** new words a day to type, where there are no lessons: by the minutes picked */
const OB_TYPE: Record<number, number> = { 10: 5, 20: 10, 40: 20 };

/** progress on this device without a book (one they deleted): not someone new, so no first run */
async function obBeen() {
  const [l, p] = await Promise.all([dbAll("log"), dbAll("prog")]);
  return l.some(x => x.n > 0) || p.some(x => Object.keys(x.c || {}).length > 0 || Object.values(x.m || {}).some(m => Object.keys(m).length > 0));
}

/* the choices a new person starts from, or, setting up again, what they have now */
function obStart() {
  obSet.clear();
  obGot = null;
  obFresh = !obAgain || !allDecks.length;
  obOwn = "";
  obHand = false;
  ckStart();
  obInit = { know: 0, line: 0, from: 1, plan: 1 };
  if (!obFresh) {
    const d = allDecks.find(x => x.id === LS.get("lastDeck", "")) || allDecks[0];
    const li = acicc(d);
    const n = lessonNum(startOf(d)) || 1;
    obOwn = li < 0 ? d.id : "";
    obInit.line = Math.max(0, li);
    obInit.from = li >= 0 && n <= METRO_BOOKS[li].stations.length ? n : 1;
    obInit.know = Math.min(1, Math.max(+LS.get("oblv", "1") || 0, li !== 0 || obInit.from > 1 ? 1 : 0));
    obInit.plan = DAY_PLANS.findIndex(p => p.min === dayMins());
  }
  obKnow = obInit.know;
  obLine = obInit.line;
  obFrom = obInit.from;
  obPlan = obInit.plan;
}

/* ---------- the two questions: how much you know, and how long a day (day.ts) ---------- */
const OB_KNOW = [
  { t: "No, I’m new", s: "Start at Lesson 1, after a short look at tones" },
  { t: "Yes, with these books", s: "Pick the lesson you’re up to" },
  { t: "Yes, another way", s: "Find your place in about a minute" },
];
function obAsk() {
  obOpts($("obknow"), "obk", OB_KNOW, obKnow, i => {
    obKnow = i;
    obSet.add("know");
    obKnew();
    obCount();
  });
}
/* the line and the lesson follow from the answer, until they pick them */
function obKnew() {
  if (obKnow) {
    obSet.delete("line");
    obSet.delete("from");
    obLine = obInit.line;
    obFrom = obInit.from;
    obHand = false;
    ckStart();
  } else {
    obSet.add("line").add("from");
    obLine = 0;
    obFrom = 1;
  }
  setLine($("ob"), obLine);
}

/* ---------- a beginner's look at tones: the guide's own chapter, then its drill, while the book downloads ---------- */
function obTones() {
  const g = $("obtng");
  g.replaceChildren(...[...document.querySelectorAll("#sp-g5 > .gd-x, #sp-g5 > .gd-tn, #sp-g5 > .gd-m")].map(x => x.cloneNode(true)));
  obTonesBtn(false);
  void obGet($("obst2")).then(d => obTonesBtn(!d));
}
let obBad = false;
function obTonesBtn(bad: boolean) {
  obBad = bad;
  $("obtry5").textContent = bad ? "Try again" : "Try 5 by ear";
  $("obtns").textContent = bad ? "Skip for now" : "Skip to your first " + (obLesson() ? "lesson" : "ride");
}
async function obTonesGo(drill: boolean) {
  if (obBad) {
    if (drill) {
      obTones();
    } else {
      await obLeave();
    }
    return;
  }
  /* pressed before the book is in: it goes on by itself once it is */
  const bs = [$("obtry5"), $("obtns")];
  bs.forEach(b => b.disabled = true);
  const d = await obGet($("obst2"));
  bs.forEach(b => b.disabled = false);
  if (!d || $("ob").classList.contains("hid") || obAt() !== "obtn") {
    return;
  }
  if (drill) {
    await openDeck(d.id);
    rideLine(deckLines.get(d.id) ?? 0);
    const w = obFirst();
    if (w.length && tnStart({ n: 5, g: w[0].c.g || "", then: () => void firstRide(d) })) {
      return;
    }
  }
  await firstRide(d);
}

/* ---------- saving the choices, and the book ---------- */
/** what every book's cards ask for (Settings › Cards and answers) */
async function setAsk(m: AskMode) {
  LS.set("mode", m);
  LS.set("modeT", String(Date.now()));
  for (const d of await dbAll("decks")) {
    LS.set("mode@" + d.id, m);
  }
  setModeChecks(m);
}
/* setting up again writes only what was picked; someone new gets the defaults too */
async function obSave() {
  if (obFresh) {
    /* characters are picked from four: a beginner has no Chinese keyboard yet */
    LS.set("pk", "1");
    $("pk").checked = true;
    await setAsk("h");
  }
  if (obFresh || obSet.has("plan")) {
    const { min } = DAY_PLANS[obPlan];
    await daySet(min);
  }
  if (obFresh || obSet.has("know")) {
    LS.set("oblv", String(obKnow));
  }
}
const obDone = () => LS.set("ob", "1");

/** the book for the line picked: already here, or downloaded once */
async function obBook(on: (t: string) => void): Promise<Deck> {
  const find = async () => {
    const ds = await dbAll("decks");
    return (obOwn && !obSet.has("line") ? ds.find(x => x.id === obOwn) : undefined) || ds.find(x => acicc(x) === obLine);
  };
  let d = await find();
  if (!d) {
    await ghInstall(["ACICC_Book" + (obLine + 1) + ".apkg"], { stay: true, on });
    d = await find();
    if (!d) {
      throw new Error("the book didn’t install");
    }
  }
  /* started at a later lesson: the ones before stay open and unstamped (start-lesson.ts) */
  if (acicc(d) >= 0 && (obFresh ? obFrom > 1 || startLate(d) : obSet.has("from")) && lessonNum(startOf(d)) !== obFrom) {
    startSet(d, obFrom);
  }
  return d;
}
/** saves the choices and gets the book, saying how it goes in st; null when it can't be had now */
function obGet(st: HTMLElement): Promise<Deck | null> {
  return obGot ||= (async () => {
    const backs = document.querySelectorAll<HTMLButtonElement>("#ob .ob-top button");
    obBusy = true;
    backs.forEach(b => b.disabled = true);
    try {
      st.textContent = "Getting the book ready…";
      await obSave();
      const d = await obBook(t => st.textContent = t);
      obDone();
      st.textContent = "";
      return d;
    }
    catch (e) {
      st.textContent = "Couldn’t get the book: " + (e instanceof Error ? e.message : String(e)) + ". Check the connection and try again.";
      return null;
    }
    finally {
      /* a step back may change the choices: the next press saves them again (the book itself is here by then) */
      obGot = null;
      obBusy = false;
      backs.forEach(b => b.disabled = false);
    }
  })();
}
/* out of setting up without a ride: the choices are kept for the first book */
async function obLeave(to: () => Promise<void> = trip) {
  await obSave();
  obDone();
  await to();
}

/* ---------- the first ride: the lesson (ride.ts). Without one to open (signed out, no access, offline), 3 new words from the
   book; they count like any others ---------- */
/** the open book's next new words, up to n: from one lesson, people's names last, within today's limit */
function obFirst(n = 3) {
  const m = modeKey();
  const left = newCap() ? Math.max(0, newCap() - newCount()) : n;
  if (!$("ln").checked || !+$("nn").value) {
    return [];
  }
  const w = namesLast(deck!.cards.map((c, i) => ({ c, i })).filter(x => usable(x.c, m, false) && inL(x.c, deck) && wordOn(x.c, m, false, false) && !getRec(prog!, m, x.i)));
  return w.filter(x => x.c.g === w[0].c.g).slice(0, Math.min(n, left));
}
/** the lesson picked can be opened: setting up ends in it */
const obLesson = () => lsHas("B" + (obLine + 1) + "L" + pad2(obFrom));
async function firstRide(d: Deck) {
  if (obLesson()) {
    const st = [$("obst"), $("obst2")];
    st.forEach(x => x.textContent = "Getting your lesson…");
    const r = await rideNow(d);
    st.forEach(x => x.textContent = "");
    if (r.stops[r.at]?.day) {
      rideLine(lineOf(d, await dbAll("decks")));
      ride = r;
      await depart();
      return;
    }
  }
  await openDeck(d.id);
  // the book just picked is yours, also with no words left to ride today
  lineRidden(d.id);
  rideLine(deckLines.get(d.id) ?? 0);
  const w = obFirst();
  if (!w.length) {
    await home();
    toast("You’re set up. No new words are left for today.", 2600);
    return;
  }
  ride = null;
  chain = [];
  fromHome = true;
  lsWords = new Set(w.map(x => x.c.h));
  $("sm").checked = false;
  $("ao").checked = false;
  /* only this lesson's cards, this once: the book's own stations stay as picked */
  const was = lr;
  const g = w[0].c.g;
  if (g) {
    lr = [g, g];
  }
  try {
    start();
    sess.first = true;
  }
  finally {
    lr = was;
  }
}

/* ---------- the buttons ---------- */
$("obgo").onclick = $("obq2n").onclick = $("obrsn").onclick = $("obonn").onclick = obNext;
(["obq2b", "obckb", "obrsb", "obonb", "ob3b", "obtnb"] as const).forEach(id => $(id).onclick = () => obBack());
/* Skip: the step goes back to its default and on to the next one */
$("obq2s").onclick = () => {
  obSet.delete("know");
  obSet.delete("line");
  obSet.delete("from");
  obKnow = obInit.know;
  obLine = obInit.line;
  obFrom = obInit.from;
  obAsk();
  setLine($("ob"), obLine);
  obNext();
};
$("obonx").onclick = () => {
  obSet.delete("line");
  obSet.delete("from");
  obLine = obInit.line;
  obFrom = obInit.from;
  setLine($("ob"), obLine);
  obNext();
};
/* the twelve words, skipped: the lesson is picked by hand */
const obByHand = () => {
  obHand = true;
  obStep("obon");
};
$("obcks").onclick = () => {
  ckStart();
  obByHand();
};
$("obrso").onclick = obByHand;
$("ob3s").onclick = () => {
  obSet.delete("plan");
  obPlan = obInit.plan;
  obPaint();
  obTicket();
  $("obdep").click();
};
/* all of it: straight to Home */
$("obnone").onclick = () => void obLeave(home);
/* your own Anki deck, or no book yet: the list of books under Trip */
$("obown").onclick = $("obskip").onclick = () => void obLeave();
$("obcode").onclick = () => {
  obDone();
  void trip();
  $("achave").click();
};
/* Depart: install the book (it downloads once), then the first ride. A beginner sees the tones first */
$("obdep").onclick = async () => {
  if (obNew()) {
    obNext();
    return;
  }
  const b = $("obdep");
  b.disabled = true;
  $("obskip").classList.add("hid");
  const d = await obGet($("obst"));
  b.disabled = false;
  if (!d) {
    b.textContent = "Try again";
    $("obskip").classList.remove("hid");
    return;
  }
  await firstRide(d);
};
$("obtry5").onclick = () => void obTonesGo(true);
$("obtns").onclick = () => void obTonesGo(false);

/* ---------- Settings ---------- */
/* Cards and answers › Cards ask for: the app picks (ask.ts), or every deck's kind, when they agree; Change ride can still set one */
function paintAsks() {
  const auto = ASK4 && LS.get("ask4", "1") === "1";
  $("rkauto").classList.toggle("hid", !ASK4);
  const ms = new Set(auto ? ["a"] : allDecks.length ? allDecks.map(rideMode) : [LS.get("mode", "h")]);
  document.querySelectorAll<HTMLInputElement>("#rkseg input").forEach(i => i.checked = ms.size === 1 && ms.has(i.value));
}
document.querySelectorAll<HTMLInputElement>("#rkseg input").forEach(i => i.onchange = () => {
  LS.set("ask4", i.value === "a" ? "1" : "0");
  if (i.value !== "a") {
    void setAsk(i.value as AskMode);
  }
});
$("obagain").onclick = () => {
  aud.pause();
  drawStop();
  tn = null;
  chain = [];
  closeSettings();
  obAgain = true;
  obShow();
};
