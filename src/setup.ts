/* Zhàntái · Setting up: the first run's questions (what to learn first, how much you know), a look at tones for a
   beginner, and a first ride of 3 words; "Set up again" in Settings. The steps and the line, station and pace choices are
   in shell.ts.

   What to learn first is the card mode the app already has (Change ride's 字 拼 A): characters = "h" with Pick the hanzi,
   speaking = "p", meaning = "e". Skipping a step keeps its default: characters, nothing yet (Book 1, lesson 1), 10 words
   a day. Nothing here needs an account; only getting the book needs the internet, once.
   LS "oblv": how much they said they know (0 nothing yet, 1 a little, 2 some). */

type AskMode = "h" | "p" | "e";
/** what each step holds before it is touched, for its Skip */
interface ObInit { mode: AskMode; know: number; line: number; from: number; plan: number }

/* setting up again, from Settings */
let obAgain = false;
/* nothing of theirs to keep: the first run, or setting up again without a book */
let obFresh = true;
/* the choices made by hand. Setting up again changes only these */
const obSet = new Set<"mode" | "know" | "line" | "from" | "plan">();
let obMode: AskMode = "h";
let obKnow = 0;
let obInit: ObInit = { mode: "h", know: 0, line: 0, from: 1, plan: 1 };
/* setting up again while riding a deck of their own: it stays unless they pick a line */
let obOwn = "";
/* the book is on its way: no step back meanwhile */
let obBusy = false;
let obGot: Promise<Deck | null> | null = null;

/** new words a day, as picked; else what Settings has */
const obWords = () => obPlan >= 0 ? OB_PLANS[obPlan].n : +LS.get("nwcap", "0") || +LS.get("nn", "10") || 10;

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
  obInit = { mode: "h", know: 0, line: 0, from: 1, plan: 1 };
  if (!obFresh) {
    const d = allDecks.find(x => x.id === LS.get("lastDeck", "")) || allDecks[0];
    const li = acicc(d);
    const n = lessonNum(LS.get("lr_" + d.id, "").split("|")[0]) || 1;
    obOwn = li < 0 ? d.id : "";
    obInit.mode = rideMode(d)[0] as AskMode;
    obInit.line = Math.max(0, li);
    obInit.from = li >= 0 && n <= METRO_BOOKS[li].stations.length ? n : 1;
    obInit.know = Math.max(+LS.get("oblv", "1") || 0, li !== 0 || obInit.from > 1 ? 1 : 0);
    obInit.plan = OB_PLANS.findIndex(p => p.n === +LS.get("nwcap", "0"));
  }
  obMode = obInit.mode;
  obKnow = obInit.know;
  obLine = obInit.line;
  obFrom = obInit.from;
  obPlan = obInit.plan;
}

/* ---------- the two questions ---------- */
const OB_ASK: { m: AskMode; zi: string; t: string; s: string }[] = [
  { m: "h", zi: "字", t: "Reading characters", s: "See chá, tea. Pick 茶." },
  { m: "p", zi: "拼", t: "Speaking, with pinyin", s: "See 茶, tea. Type its sound, cha2." },
  { m: "e", zi: "A", t: "Understanding the meaning", s: "See 茶, chá. Type tea." },
];
const OB_KNOW = [
  { t: "Nothing yet", s: "Start at Book 1, after a short look at tones" },
  { t: "A little", s: "Pick the lesson to start from" },
  { t: "Some", s: "Pick a later book" },
];
/* the line a level starts from: Book 2 for someone who knows some, else Book 1; setting up again, the one they ride */
const obLineFor = () => obFresh ? (obKnow === 2 ? 1 : 0) : obInit.line;

function obAsk() {
  obOpts($("obmode"), "obm", OB_ASK.map(a => ({ t: a.t, s: a.s, bd: { zi: a.zi, c: "var(--ac-soft)", on: "var(--ac-tx)" } })), OB_ASK.findIndex(a => a.m === obMode), i => {
    obMode = OB_ASK[i].m;
    obSet.add("mode");
    obTry();
  });
  obOpts($("obknow"), "obk", OB_KNOW, obKnow, i => {
    obKnow = i;
    obSet.add("know");
    obKnew();
    obCount();
  });
}
/* the line and the station follow from how much they know, until they pick them */
function obKnew() {
  if (obKnow) {
    obSet.delete("line");
    obSet.delete("from");
    obLine = obLineFor();
    obFrom = obInit.from;
  } else {
    obSet.add("line").add("from");
    obLine = 0;
    obFrom = 1;
  }
  obLs();
}

/* ---------- Try it: one word, 茶, asked the way the picked choice asks. Nothing is counted ---------- */
const OB_WORD = { h: "茶", p: "chá", e: "tea" };
const OB_PICK = ["花", "茶", "菜", "草"];

function obTry() {
  const m = obMode;
  $("obtryl").textContent = { h: "Pick the hanzi", p: "Type the pinyin", e: "Type the English" }[m];
  const q = $("obtryq");
  q.textContent = "";
  const line = (cls: string, ...x: (Node | string)[]) => {
    const d = document.createElement("div");
    d.className = cls;
    d.append(...x);
    q.append(d);
  };
  line("ob-tyw", m === "h" ? pyNode(OB_WORD.p) : m === "p" ? zhSpan(OB_WORD.h) : rubyNode(OB_WORD.h, OB_WORD.p) || zhSpan(OB_WORD.h));
  if (m !== "e") {
    line("ob-tye", OB_WORD.e);
  }
  const f = $("obtryf");
  f.className = "ob-tyf";
  f.textContent = m === "p" ? "Add the tone as a number: cha2 becomes chá." : "";
  const box = $("obtrya");
  box.textContent = "";
  box.lang = m === "h" ? "zh-TW" : "";
  /* the same marks as a ride: a tick or a cross with the words, never colour alone */
  const say = (r: Res, t: string) => {
    f.className = "ob-tyf " + r;
    f.innerHTML = ic(r === "ok" ? "check" : r === "warn" ? "bulb" : "x");
    /* one box: the line is a flex row, and loose words in it would wrap one by one */
    const s = document.createElement("span");
    s.append(...zhRuns(t));
    f.append(s);
    sfx(r === "ok" ? "right" : r === "warn" ? "almost" : "wrong");
  };
  if (m === "h") {
    const g = document.createElement("div");
    g.className = "pick";
    OB_PICK.forEach(z => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = z;
      b.onclick = () => {
        const ok = z === OB_WORD.h;
        g.querySelectorAll("button").forEach(x => x.className = x === b ? (ok ? "ok" : "bad") : "");
        say(ok ? "ok" : "bad", ok ? "Right: 茶 is tea." : "Not quite. Tea is 茶.");
      };
      g.append(b);
    });
    box.append(g);
    return;
  }
  const row = document.createElement("form");
  row.className = "ob-tyr";
  const inp = document.createElement("input");
  inp.type = "text";
  inp.className = "ans";
  inp.autocomplete = "off";
  inp.autocapitalize = "off";
  inp.setAttribute("autocorrect", "off");
  inp.spellcheck = false;
  inp.setAttribute("aria-label", m === "p" ? "Pinyin for tea" : "English for chá");
  inp.placeholder = m === "p" ? "cha2" : "tea";
  const go = document.createElement("button");
  go.className = "btn2";
  go.textContent = "Check";
  row.onsubmit = e => {
    e.preventDefault();
    if (!inp.value.trim()) {
      inp.focus();
      return;
    }
    const r: Res = m === "p" ? (ZYRE.test(inp.value) ? zyGrade(inp.value, OB_WORD.p) : pyGrade(inp.value, OB_WORD.p, OB_WORD.h)) : meaningOk(inp.value, OB_WORD.e, OB_WORD.h) ? "ok" : "bad";
    inp.classList.remove("r-ok", "r-warn", "r-bad");
    inp.classList.add("r-" + r);
    say(r, r === "ok" ? "Right: 茶 is " + (m === "p" ? "chá." : "tea.") : r === "warn" ? "Almost: add the tone, cha2." : "Not quite. Type " + (m === "p" ? "cha2." : "tea."));
  };
  row.append(inp, go);
  box.append(row);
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
  $("obtns").textContent = bad ? "Skip for now" : "Skip to your first ride";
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
/** what every book's cards ask for (Settings › Cards and answers, and the first question) */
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
  if (obFresh || obSet.has("mode")) {
    /* characters are picked from four: a beginner has no Chinese keyboard yet. Someone who typed them already goes on */
    if (obMode === "h" && (obFresh || obInit.mode !== "h")) {
      LS.set("pk", "1");
      $("pk").checked = true;
    }
    await setAsk(obMode);
  }
  if (obFresh || obSet.has("plan")) {
    const n = String(obWords());
    LS.set("nwcap", n);
    LS.set("nn", n);
    for (const d of await dbAll("decks")) {
      LS.set("nn@" + d.id, n);
    }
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
  /* got on at a later station: ride from it to the line's end; the stations before stay unstamped */
  if (obFresh ? obFrom > 1 : obSet.has("from")) {
    const gs = deckGroups(d) as string[];
    const a = gs.find(g => lessonNum(g) === obFrom);
    LS.set("lr_" + d.id, obFrom > 1 && a ? a + "|" + gs[gs.length - 1] : "");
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

/* ---------- the first ride: 3 new words from the book, asked as picked; they count like any others ---------- */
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
async function firstRide(d: Deck) {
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
$("obgo").onclick = $("obq1n").onclick = $("obq2n").onclick = $("ob2n").onclick = $("obonn").onclick = obNext;
(["obq1b", "obq2b", "ob2b", "obonb", "ob3b", "obtnb"] as const).forEach(id => $(id).onclick = () => obBack());
/* Skip: the step goes back to its default and on to the next one */
$("obq1s").onclick = () => {
  obSet.delete("mode");
  obMode = obInit.mode;
  obAsk();
  obNext();
};
$("obq2s").onclick = () => {
  obSet.delete("know");
  obSet.delete("line");
  obSet.delete("from");
  obKnow = obInit.know;
  obLine = obLineFor();
  obFrom = obInit.from;
  obAsk();
  obLs();
  obNext();
};
$("ob2s").onclick = () => {
  obSet.delete("line");
  obSet.delete("from");
  obLine = obLineFor();
  obFrom = obInit.from;
  obLs();
  obNext();
};
$("obonx").onclick = () => {
  if (!obSet.has("line")) {
    obSet.delete("from");
  }
  obFrom = obSet.has("line") ? 1 : obInit.from;
  obNext();
};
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
  if (!obKnow) {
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
/* Cards and answers › Cards ask for: every book's mode, when they agree; Change ride can still set one book */
function paintAsks() {
  const ms = new Set(allDecks.length ? allDecks.map(rideMode) : [LS.get("mode", "h")]);
  document.querySelectorAll<HTMLInputElement>("#rkseg input").forEach(i => i.checked = ms.size === 1 && ms.has(i.value));
}
document.querySelectorAll<HTMLInputElement>("#rkseg input").forEach(i => i.onchange = () => void setAsk(i.value as AskMode));
$("obagain").onclick = () => {
  aud.pause();
  drawStop();
  tn = null;
  chain = [];
  closeSettings();
  obAgain = true;
  obShow();
};
