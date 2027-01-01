/* ---------- Home's ride: what Depart does, stop by stop ----------
   The lesson first (filbert, 2026-12-30): today's pieces of it, planned from the minutes picked (day.ts). Then the reviews due.
   Its words come back as reviews from the next day (met.ts). Each stop offers the next one; none is forced. Without a lesson to open (lsHas) Depart
   rides words: the reviews, then new ones. home() plans it and draws it; depart() rides it. */

interface RideStop {
  k: "part" | "rev" | "words";
  zh: string;
  en: string;
  sub: string;
  min: number;
  /** done today: it stays on Home's list, ticked */
  done?: boolean;
  /** rev, words: how many of them are left in this ride */
  n?: number;
  /** part: today's piece of the lesson */
  day?: DayStop;
}
/** a lesson with something left: its parts (lsFit), which of them are done, and what is left as pieces (day.ts) */
interface RideLesson { g: string; l: Lesson; half?: 1 | 2; parts: LsPart[]; done: (p: LsPart) => boolean; pieces: DayPiece[] }
interface Ride {
  /** the book and the lesson it goes on with */
  did: string;
  g: string;
  half?: 1 | 2;
  /** the lesson's English title, once its text is here */
  en: string;
  stops: RideStop[];
  /** the lesson's parts, and the word lists done by typing them (known); met: the words of the lists walked through */
  parts?: LsPart[];
  met?: string[];
  known?: Set<string>;
  /** what is left of the lesson after today, for "One more piece" */
  les?: RideLesson;
  /** every lesson of this book that can be opened is done, and its review stations */
  all?: boolean;
  /** a review station is today's: its code (day.ts) */
  sta?: DayStation;
  /** new words wait for the reviews: how many wait, how many come today, and about how many days until they fit again */
  back?: { due: number; now: number; days: number };
  /** what the sessions of this ride came to */
  sum: { right: number; total: number; miss: EndMiss[] };
  /** the lesson takes about so many days, and today is this one of them */
  days?: [now: number, of: number];
  /** the stop being ridden */
  at: number;
  on: boolean;
}
let ride: Ride | null = null;
/** the last lesson asked for didn't come */
let rideMiss = false;
/** ms: how long Home waits for a lesson's text. On a weak signal the ride is words only, not a Home without Depart */
const RIDE_WAIT = 4000;
let rideBy = 0;
/** the lessons Home was drawn again for: once each, also where the device can't keep them */
const rideLate = new Set<string>();
/** a lesson's text, or an error once the wait is over. It still comes in: then Home is drawn again with it */
function rideText(vol: string, page: number): Promise<Blob> {
  const p = lsPage(vol, page);
  return new Promise((ok, no) => {
    const t = setTimeout(() => {
      no(new Error("slow"));
      p.then(() => {
        if (!rideLate.has(vol + page) && !ride?.on && !$("home").classList.contains("hid")) {
          rideLate.add(vol + page);
          void home();
        }
      }, () => undefined);
    }, Math.max(300, rideBy - Date.now()));
    p.then(ok, no).finally(() => clearTimeout(t));
  });
}

/** the answer mode a book was last ridden in */
/** the kind of answer a book's words keep their schedule under: the picked one, or, with the app picking each question, the one with
    the most answers (askMain) */
const rideMode = (d: Deck) => {
  const m = askOn(d) && askMain.get(d.id) || LS.get("mode@" + d.id, LS.get("mode", "h"));
  return /^[hpe]{1,3}$/.test(m) ? m : "h";
};
/** a lesson's words not started yet, by its cards; only: these words of it */
function rideFresh(d: Deck, p: Prog, g: string, only?: string[]) {
  const m = rideMode(d);
  return d.cards.filter((c, i) => c.g === g && (!only || only.includes(c.h)) && usable(c, m, false) && wordOn(c, m, false, false) && !getRec(p, m, i)).map(c => c.h);
}

/** what is left of a lesson; null: nothing (then the lesson counts for its stamp, lsFin), or not readable here now. first: the
    half stood in last. Words are done once each has been started, wherever that was. */
async function rideLeft(d: Deck, p: Prog, g: string, first?: 1 | 2): Promise<RideLesson | null> {
  const [, b, n] = /^B(\d+)L(\d+)$/.exec(g)!;
  let l: Lesson;
  try {
    l = JSON.parse(await (await rideText(`b${+b}m`, +n)).text()) as Lesson;
  }
  catch (e) {
    rideMiss = true;
    return null;
  }
  for (const half of rideHalves(g, first)) {
    const spot = g + (half || "");
    const parts = lsFit(l, half).parts;
    const gone = metGone(d, p, g, l, spot);
    const done = (x: LsPart) => lsPartDone(x) || (!!x.words && (!rideFresh(d, p, g, x.words).length || [...new Set(lsCuts(x, false, l).map(s => s.g!))].every(w => gone(x, w))));
    const pieces = dayPieces(l, parts, done, gone);
    if (pieces.length) {
      return { g, l, half, parts, done, pieces };
    }
    if (!lsMap("lsFin")[spot]) {
      LS.set("lsFin", JSON.stringify({ ...lsMap("lsFin"), [spot]: 1 }));
      LS.set("lastEdit", String(Date.now()));
    }
  }
  return null;
}
/** a lesson's stops on the line: itself, or its two halves */
function rideHalves(g: string, first?: 1 | 2): (1 | 2 | undefined)[] {
  const [, b, n] = /^B(\d+)L(\d+)$/.exec(g)!;
  return !lineStops(+b - 1).some(s => s.lesson === +n && s.plan?.half) ? [undefined] : first === 2 ? [2, 1] : [1, 2];
}
/** a lesson was begun: something of it is done, or was open on this device. Extra questions (ids "o…", "y…") don't count:
    they can be answered in any lesson, from Practise or its station */
function rideBegun(g: string) {
  const [, b, n] = /^B(\d+)L(\d+)$/.exec(g)!;
  const id = `b${+b}.l${pad2(+n)}.`;
  return rideHalves(g).some(h => !!lsMap("lsSp")[g + (h || "")] || !!lsMap("lsFin")[g + (h || "")]) || Object.keys(lsMap("lsOk")).some(x => x.startsWith(id) && !/^[oy]/.test(x.slice(id.length)));
}

/** the lesson to go on with: the one stood in last, while something of it is left; else the next one, after it and not
    before the next new words (next); else the first one with something left, from where the book is started. null: each is done */
async function rideLesson(d: Deck, p: Prog, next: string) {
  const gs = deckGroups(d).filter((x): x is string => lsHas(x));
  const t = pickTimes();
  const from = startOf(d);
  // one before the start counts when it was opened since the start was picked
  const since = (k: string) => (t["at:" + k] || 1) > (t["from:" + startKey(d)] || 0);
  const [was, half] = Object.keys(lsMap("lsAt")).map(k => /^(B\d+L\d\d)([12]?)$/.exec(k)).filter(m => m && gs.includes(m[1]) && rideBegun(m[1]) && (m[1] >= from || since(m[0])))
    .sort((a, b) => (t["at:" + b![0]] || 1) - (t["at:" + a![0]] || 1) || (b![0] > a![0] ? 1 : -1)).map(m => m!.slice(1))[0] || [];
  const at = Math.max(gs.indexOf(was || "") + 1, gs.indexOf(next));
  // the lessons before the one the book is started at are never next by themselves
  for (const g of new Set([...(was ? [was] : []), ...[...gs.slice(at), ...gs].filter(x => x >= from)])) {
    if (rideHalves(g).every(h => lsMap("lsFin")[g + (h || "")])) {
      continue;
    }
    const left = await rideLeft(d, p, g, g === was && half ? +half as 1 | 2 : undefined);
    if (left) {
      return left;
    }
    if (rideMiss) {
      return null;
    }
  }
  return null;
}
/** the most reviews one ride takes from a book */
const rideRev = (id: string) => +LS.get("n@" + id, LS.get("n", "20")) || 20;
/** how many of the due reviews this ride takes, by book. A ride with a lesson takes what the day has room for (day.ts), less the
    ones answered today; without minutes picked, and on a ride of words only, it is so many from each book */
function rideTake(due: DueBook[], day: Day | null): Map<string, number> {
  const x = day || { rv: { n: {} as Record<string, number> } };
  const plan = DAY_PLANS.find(p => p.min === dayMins());
  if (day && plan) {
    let left = Math.max(0, plan.revs - dayRevs(day));
    return new Map(due.map(b => {
      const n = Math.min(left, b.due);
      left -= n;
      return [b.id, n];
    }));
  }
  return new Map(due.map(b => [b.id, Math.min(b.due, Math.max(0, rideRev(b.id) - (x.rv.n[b.id] || 0)))]));
}
/** the reviews as a stop: the ones waiting longest first, the others wait. wait: new words stop until they are fewer */
function rideDue(due: DueBook[], day: Day | null, wait = false): RideStop | null {
  const n = [...rideTake(due, day).values()].reduce((a, x) => a + x, 0);
  const all = due.reduce((a, x) => a + x.due, 0);
  const was = day ? dayRevs(day) : 0;
  const min = rideMin(n, 0);
  if (!n) {
    return was ? { k: "rev", zh: "複習", en: "Reviews", n: 0, min: 0, done: true, sub: plural(was, "word") } : null;
  }
  return { k: "rev", zh: "複習", en: "Reviews", n, min, sub: was ? `${was} of ${was + n} done, ${min} min left` : n === all ? `${n} due, ${min} min` : `${n} of ${all}, ${min} min${wait ? ". New words wait" : ""}` };
}

/** what Depart rides now. due: the books with reviews; d: the book to go on with; cap: new words still allowed today (a ride of
    words only) */
async function planRide(due: DueBook[], d: Deck, p: Prog, cap: number): Promise<Ride> {
  const nx = nextNew(d, p);
  rideMiss = false;
  rideBy = Date.now() + RIDE_WAIT;
  const les = await rideLesson(d, p, nx?.g || "");
  // someone who may open the lessons rides the reviews of the line too, each at its place
  const mine = !rideMiss && deckGroups(d).some(g => lsHas(g));
  const sta = mine ? rideStation(d, les) : null;
  if (!les && !sta) {
    /* Reviews before new words (Settings): no new words while more of this book's reviews wait than one ride takes */
    const wait = LS.get("rf", "1") === "1" && (due.find(x => x.id === d.id)?.due || 0) > rideRev(d.id);
    const most = wait ? 0 : Math.min(+LS.get("nn@" + d.id, LS.get("nn", "10")) || 10, cap);
    const rev = rideDue(due, null, wait && cap > 0);
    const k = nx ? Math.min(most, newInRide(d, p)) : 0;
    const stops: RideStop[] = [...(rev ? [rev] : []), ...(k > 0 ? [{ k: "words", zh: "生詞", en: "New words", n: k, min: rideMin(0, k), sub: `${k} to type` } satisfies RideStop] : [])];
    return { did: d.id, g: nx?.g || "", en: "", stops, all: mine, sum: { right: 0, total: 0, miss: [] }, at: 0, on: false };
  }
  const all = due.reduce((a, x) => a + x.due, 0) + dayRevs(dayGet());
  const day = await dayMake(d, les, sta, all);
  const { l, g = "", half, parts = [], done } = les || {};
  const known = new Set(parts.filter(x => !lsPartDone(x) && done!(x)).map(x => x.id));
  const rev = rideDue(due, day);
  const stops = [...day.stops.map(s => ridePart(s, s.g === g && s.half === half ? les : null)), ...(rev ? [rev] : [])];
  const met = parts.filter(x => lsDone(x.id)).flatMap(x => x.words || []).map(w => l!.words[w]?.[3] || w);
  const at = Math.max(0, stops.findIndex(x => !x.done));
  const on = sta && day.stops.some(s => s.id === "S:" + sta.code || sta.g && s.g === sta.g) ? sta : undefined;
  return { did: d.id, g, half, en: l?.en || staName(sta!.p), stops, parts, known, met, les: les || undefined, sta: on, days: les ? dayOf(les, day, d.id) : undefined, back: day.pause && rev?.n ? await rideBack(day, all, rev.n) : undefined, sum: { right: 0, total: 0, miss: [] }, at, on: false };
}
/** how long until the reviews that piled up fit in a day again */
async function rideBack(day: Day, due: number, now: number) {
  const revs = DAY_PLANS.find(p => p.min === day.b)?.revs || now;
  return { due, now, days: dayClear(due, (await dueCards(addDays(sod(), 90))).filter(x => x.r.d > Date.now()).map(x => x.r.d), revs) };
}
/** a piece of a lesson as a stop. les: its lesson, when it is the one to go on with; it says how far it was walked */
function ridePart(s: DayStop, les: RideLesson | null): RideStop {
  const what = s.k === "w" ? "word" : s.k === "t" ? "line" : "question";
  const out: RideStop = { k: "part", zh: s.zh, en: s.en + (s.again ? " again" : ""), min: Math.max(1, Math.round(s.min)), day: s, sub: plural(s.n, what) };
  if (s.k === "s") {
    const code = s.id.slice(2);
    const p = METRO_BOOKS.map(b => b.stops?.[code]).find(x => !!x)!;
    const was = stLeft()[code];
    Object.assign(out, { sub: was ? `${was.at} of ${plural(was.qs.length, "question")} answered` : `${stopSpan(p)}, 80% for the stamp` });
  }
  if (dayDone(s)) {
    return { ...out, done: true, min: 0 };
  }
  const left = les ? dayAhead(s, les) : s.n;
  if (left < s.n) {
    return { ...out, sub: `${plural(left, what)} left of ${s.n}`, min: Math.max(1, Math.round(s.min * left / s.n)) };
  }
  if (s.again) {
    return { ...out, sub: "No new words today" };
  }
  if (s.k === "t") {
    const at = String(lsMap("lsSp")[s.g + (s.half || "")] ?? "");
    return { ...out, sub: at.startsWith(s.id + "|s") ? "Read, now say three lines" : s.n < 3 ? out.sub : out.sub + ", then say three" };
  }
  return s.n < s.of ? { ...out, sub: `${s.k === "w" && !s.z ? "last " : ""}${s.n} of ${plural(s.of, what)}` } : out;
}

/** today's lesson and reviews are done, or there is nothing to ride */
const rideOver = (r: Ride) => r.stops.every(s => s.done);
/** the stop after the one being ridden, on a ride from Home: the next one not done, whatever was ridden first */
function rideThen(): RideStop | undefined {
  if (!ride?.on) {
    return undefined;
  }
  const { stops, at } = ride;
  return stops.slice(at + 1).find(s => !s.done) || stops.slice(0, at).find(s => !s.done);
}
/** the open lesson is the one of the stop being ridden */
const rideIn = () => {
  const s = ride?.on ? ride.stops[ride.at]?.day : undefined;
  return s && !ls.test && ls.g === s.g && ls.half === s.half ? s : undefined;
};
/** the open lesson part is the ride's own: today's piece of it */
const rideHere = () => {
  const s = rideIn();
  return s?.part === ls.at ? s : undefined;
};

/** starts Home's ride, at its next stop or the one tapped */
async function depart(at?: number) {
  if (!ride) {
    // Home is being drawn again (a sync brought something in): its ride is there in a moment
    for (let h; h !== homeNow;) {
      h = homeNow;
      await h;
    }
    if (cur_() !== "home") {
      return;
    }
  }
  const s = ride?.stops[at ?? ride.at];
  // a second tap while the first one opens its stop changes nothing
  if (!s || ride!.on) {
    return;
  }
  if (s.done) {
    // done already: only a look at it, outside the ride
    if (s.day?.g) {
      await openLesson(s.day.g, ride!.did, s.day.half, s.day.part);
      ls.from = "home";
    }
    return;
  }
  ride!.on = true;
  ride!.at = at ?? ride!.at;
  await rideStep();
}
/** the stop being ridden is done: it is ticked, and its words come back tomorrow */
function rideOk() {
  const s = ride!.stops[ride!.at];
  s.done = true;
  if (s.day) {
    s.day.ok = 1;
    const x = dayGet();
    dayPut({ ...x, stops: x.stops.map(y => y.id === s.day!.id && y.a === s.day!.a && y.g === s.day!.g ? { ...y, ok: 1 } : y) });
  }
}
/** on to the next stop, or the end of the ride */
async function rideNext() {
  const s = rideThen();
  ride!.at = s ? ride!.stops.indexOf(s) : ride!.stops.length;
  await rideStep();
}
/** another part of the lesson is opened by hand: when it is on today's list, the ride goes on there */
function rideTo_(i: number) {
  const s = rideIn();
  const k = s ? ride!.stops.findIndex(x => !x.done && x.day?.g === s.g && x.day.half === s.half && x.day.part === i) : -1;
  if (k >= 0) {
    ride!.at = k;
  }
}
async function rideStep() {
  const r = ride!;
  const s = r.stops[r.at];
  if (!s) {
    await dayEnd();
    return;
  }
  if (s.k === "rev") {
    await runPile();
    return;
  }
  // the reviews may have opened another book: this ride's is the one to go on with
  lineRidden(r.did);
  if (s.day) {
    await (s.day.k === "s" ? openStop(s.day.id.slice(2), r.did) : openLesson(s.day.g, r.did, s.day.half, s.day.part));
    ls.from = "home";
    return;
  }
  const d = (await dbGet("decks", r.did))!;
  const n = nextNew(d, (await dbGet("prog", r.did)) || { id: r.did, c: {} });
  if (n && n.moved && n.g) {
    LS.set("lr_" + d.id, (n.a === n.b ? n.g : n.a) + "|" + n.g);
    toast(lessonName(n.a, d) + " has no new words left. On to " + lessonName(n.g, d) + ".", 2600);
  }
  await openDeck(r.did);
  lsRet = "";
  fromHome = true;
  start();
}

/** the ride's last stop is done: today's lesson is, and maybe the whole lesson. Gives the new stamps. */
async function rideDone(): Promise<Stamp[]> {
  const r = ride!;
  const d = r.en ? await dbGet("decks", r.did) : null;
  if (d) {
    pickSet("rideD", today());
  }
  if (d && r.g) {
    rideBy = Date.now() + RIDE_WAIT;
    await rideLeft(d, (await dbGet("prog", r.did)) || { id: r.did, c: {} }, r.g, r.half);
  }
  return checkStamps();
}

/* ---------- the reviews due, outside a ride, and what Depart opens after one ---------- */
interface DueBook { id: string; due: number }
interface DueCard extends Item { did: string; r: Rec }
/** the reviews due now, by book. One answered today isn't: missed, it comes back tomorrow. by: the ones due before then instead */
async function dueCards(by = 0): Promise<DueCard[]> {
  const now = by || Date.now();
  const day = sod();
  const out = await Promise.all((await dbAll("decks")).map(async d => {
    const p: Prog = (await dbGet("prog", d.id)) || { id: d.id, c: {} };
    askLearn(p);
    const m = rideMode(d);
    metAdopt(d, p);
    return d.cards.flatMap((c, i) => {
      const r = usable(c, m, false) && wordOn(c, m, false, false) ? getRec(p, m, i) : null;
      return r && r.d <= now && (by || (r.t || 0) < day) ? [{ did: d.id, i, c, r }] : [];
    });
  }));
  return out.flat();
}
async function dueBooks(): Promise<DueBook[]> {
  const n = new Map<string, number>();
  for (const x of await dueCards()) {
    n.set(x.did, (n.get(x.did) || 0) + 1);
  }
  return [...n].map(([id, due]) => ({ id, due }));
}
/** what a button that leads to stop s says */
const rideSays = (s: RideStop) => s.k === "part" ? s.en : plural(s.n!, s.k === "rev" ? "review" : "new word");
/** the ride a book holds now, as Home plans it */
async function rideNow(d: Deck) {
  const cap = newCap();
  return planRide(await dueBooks(), d, (await dbGet("prog", d.id)) || { id: d.id, c: {} }, LS.get("ln", "1") !== "1" ? 0 : cap ? Math.max(0, cap - newCount()) : 1e9);
}

/* ---------- drawing it on Home ---------- */
const RIDE_IC: Record<RideStop["k"], string> = { part: "book", rev: "refresh", words: "keys" };

/** why Depart opens words and not a lesson, and what may help: "sign" signing in (or asking for access), "req" asking for
    full access; "": nothing, or that isn't known yet */
function rideWhy(g: string, d?: Deck, all?: boolean): [string, "" | "sign" | "req"] {
  const li = d ? acicc(d) : -1;
  const m = /^B(\d+)L\d+$/.exec(g || (li >= 0 ? `B${li + 1}L01` : ""));
  if (!m) {
    return [d ? "This deck has no lessons, so Depart opens its words." : "", ""];
  }
  if (all) {
    const late = d && startLate(d);
    return [`${late ? "Every lesson from your start to the end" : "Every lesson"} of Book ${+m[1]} is done.`, ""];
  }
  if (lsHas(m[0])) {
    return [rideMiss ? (navigator.onLine ? "The lesson didn’t load" : "You’re offline and the lesson isn’t on this device") + ", so Depart opens words." : "", ""];
  }
  if (bpWho()) {
    // signed in: said once the server has listed this account's books
    const no = LS.get("books", "") && !bpVols()[`b${+m[1]}m`];
    return no ? ["Lessons are for invited accounts and this one isn’t, so Depart opens words.", bpSbx() ? "" : "req"] : ["", ""];
  }
  if (/^wip-/.test(location.hostname)) {
    return ["This test link has no sign-in, so no lessons: Depart opens words.", ""];
  }
  return clOn() ? ["Lessons need an invited account. Until you sign in, Depart opens words.", "sign"] : ["", ""];
}

/** the lesson, its stops down the line and Depart. done: today's ride is over, or there is nothing to ride; tom: the words
    that come back tomorrow; wait: the reviews still due once the day is done */
function drawRide(d: Deck, li: number, done: boolean, tom = 0, wait = 0) {
  const r = ride!;
  const sp = r.sta && !r.sta.g ? r.sta.sp : deckStop(d, r.g || deckGroups(d).filter(g => lsHas(g || "")).at(-1));
  const min = r.stops.reduce((a, s) => a + s.min, 0);
  const num = lessonNum(r.g);
  const h = $("tkln");
  h.innerHTML = (sp ? stopTag(sp) : '<span class="td-sq" aria-hidden="true"></span>') + '<span class="rd-t"><b></b><small></small></span><span class="rd-m"></span>' + ic("chev");
  if (!sp) {
    ziSet(h.querySelector(".td-sq")!, li);
  }
  const t = h.querySelector(".rd-t b")!;
  t.textContent = (r.sta ? "" : sp?.title) || sp?.zh || lessonName(r.g, d) || prettyDeck(d.name);
  (t as HTMLElement).lang = sp ? "zh-TW" : "";
  const [day, of] = r.days || [1, 1];
  h.querySelector(".rd-t small")!.replaceChildren(...(r.sta ? [`${staName(r.sta.p)}, ${stopSpan(r.sta.p)}`] : r.en ? [`Lesson ${num}${of > 1 ? `, day ${day} of about ${of}` : ""}`] : [...(num ? ["Lesson " + num, " · "] : []), ...(sp ? [zhSpan(sp.zh), " " + sp.en] : [prettyDeck(d.name)])]));
  const begun = !done && r.stops.some(s => s.done);
  h.querySelector(".rd-m")!.textContent = min && !done ? min + (begun ? " min left" : " min") : "";
  h.title = "Open " + prettyDeck(d.name);
  h.onclick = () => void openDeck(d.id);
  h.classList.remove("hid");
  const ol = $("tdl");
  ol.replaceChildren(...r.stops.map((s, i) => {
    const row = document.createElement("li");
    row.className = "rl-s" + (s.k === "rev" ? " rl-rv" : "") + (s.done ? " dn" : "");
    row.innerHTML = '<button type="button"><span class="rl-d" aria-hidden="true">' + ic(s.done ? "check" : RIDE_IC[s.k]) + '</span><span class="rl-t"><b><span lang="zh-TW"></span> <span></span></b><small></small></span><span class="rl-m"></span></button>';
    const [zh, en] = row.querySelectorAll("b>span");
    zh.textContent = s.zh;
    en.textContent = s.en;
    row.querySelector("small")!.textContent = s.sub;
    // the reviews have a button of their own, wherever they stand on the ride
    row.querySelector(".rl-m")!.textContent = s.done ? "Done" : s.k === "rev" ? "Review" : s.min + " min";
    const b = row.querySelector("button")!;
    b.title = s.done ? "Look at it again" : s.k === "rev" ? "Review now" : i !== r.at ? "Start the ride here" : "Depart";
    b.disabled = !!s.done && !s.day?.g;
    b.onclick = () => void depart(i);
    return row;
  }));
  const end = document.createElement("li");
  end.className = "rl-s rl-e";
  end.innerHTML = '<span class="rl-d" aria-hidden="true">' + ic("check") + '</span><span class="rl-t"><span><span lang="zh-TW">終點</span> Done for today</span></span>';
  ol.append(end);
  ol.classList.toggle("hid", done);
  /* none due is said too, so the reviews are never out of sight */
  const none = !done && !r.stops.some(s => s.k === "rev");
  $("tdrv").classList.toggle("hid", !none && !(done && wait));
  $("tdrv").textContent = none ? "No reviews due now" + (tom ? ", " + tom + " tomorrow." : ".") : "";
  if (done && wait) {
    // more than a day takes: they come first tomorrow, and can be done now
    const b = lsBtn("lnk", "Review more now", () => {
      ride = null;
      void runPile();
    });
    $("tdrv").append(`${plural(wait, "more review")} ${wait === 1 ? "is" : "are"} waiting. `, b);
  }
  const [why, help] = done && !r.all || r.en ? ["", ""] : rideWhy(r.g, d, r.all);
  const n = $("rdwhy");
  n.replaceChildren(why);
  const lnk = (t: string, go: () => void) => {
    const s = document.createElement("button");
    s.type = "button";
    s.className = "lnk";
    s.textContent = t;
    s.onclick = go;
    n.append(" ", s);
  };
  if (help === "sign") {
    lnk("Sign in", () => openSettings("sync"));
  }
  const li2 = acicc(d) + 1;
  if (r.all && why && METRO_BOOKS[li2]) {
    lnk(`Get Book ${li2 + 1}`, () => void trip());
  }
  if (r.all && why && startLate(d)) {
    lnk(`Ride ${startSkipped(d)}`, () => {
      startSet(d, 1);
      void home();
    });
  }
  if (help) {
    if (reqSt() === "open") {
      n.append(" Your request for full access is sent.");
    } else {
      lnk("Request full access", reqOpen);
    }
  }
  n.classList.toggle("hid", !why);
  const b = $("allbtn");
  const s0 = r.stops[r.at];
  departText(b, s0 ? rideSays(s0) : "", begun);
  b.onclick = () => void depart();
  b.classList.toggle("hid", done);
}
