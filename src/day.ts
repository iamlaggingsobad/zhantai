/* ---------- The day's plan: minutes in, a list of lesson pieces and a number of reviews out ----------
   One ride a day: the lesson first, then the reviews, then done. The person picks 10, 20 or 40 minutes; the app picks where
   the lesson is cut. It is cut only where it can be left: after a group of words, a whole dialogue, a rule with its questions.
   The plan is made once a day and kept on this device (LS "day"), so Home shows the same list all day, with what is done.
   What is done is never kept only here: it is read from the lesson's ticks and the cards, so another device agrees. */

/** the choices: words: the most new words a day; revs: the most reviews */
const DAY_PLANS = [
  { min: 10, words: 8, revs: 16, t: "10 minutes", s: "A lesson in 2 to 3 weeks" },
  { min: 20, words: 15, revs: 32, t: "20 minutes", s: "A lesson a week, Book 1 in about 4 months" },
  { min: 40, words: 30, revs: 64, t: "40 minutes", s: "A lesson in 4 days, Book 1 in 2 months" },
];
interface DayPlan { min: number; words: number; revs: number }
/** the minutes picked, 0 until then */
const dayMins = () => DAY_PLANS.find(p => p.min === +LS.get("mins", "0"))?.min || 0;
/** what a day takes. Until minutes are picked, the numbers someone already had stay: their new words a day and reviews a ride */
function dayPlanOf(did: string): DayPlan {
  const p = DAY_PLANS.find(x => x.min === dayMins());
  if (p) {
    return p;
  }
  const words = +LS.get("nwcap", "0") || +LS.get("nn@" + did, LS.get("nn", "10")) || 10;
  return { min: words < 8 ? 10 : words <= 15 ? 20 : 40, words, revs: rideRev(did) };
}

/* ---------- a lesson as pieces ---------- */
/** a piece of a lesson, the least that can be done and left. a: its first step, z: the first step after it ("" : the part's
    end), by their keys (lsCuts). n: its words, lines or questions */
interface DayPiece { part: number; k: "w" | "t" | "q"; a: string; z: string; n: number; min: number }
const DAY_MIN = { word: .5, line: .75, q: .4, rule: .5, say: 1 };
/** a long set of questions is cut every so many; one a little longer stays whole */
const DAY_SET = 10;
const DAY_SET_MAX = 12;
const daySum = (xs: { min: number }[]) => xs.reduce((a, x) => a + x.min, 0);
const lsLineMin = (p: LsPart) => Math.max(2, (p.lines || []).length * DAY_MIN.line);

/** what is left of a lesson, in the order it is walked through. done: a part that is; gone: a group of words that was
    walked through */
function dayPieces(l: Lesson, parts: LsPart[], done: (p: LsPart) => boolean, gone: (p: LsPart, g: string[]) => boolean): DayPiece[] {
  const out: DayPiece[] = [];
  for (const part of lsOrder(parts)) {
    const p = parts[part];
    if (done(p)) {
      continue;
    }
    if (p.words) {
      const gs = [...new Set(lsCuts(p, false, l).map(s => s.g!))];
      const from = gs.findIndex(g => !gone(p, g));
      gs.forEach((g, i) => {
        if (i >= Math.max(0, from)) {
          out.push({ part, k: "w", a: "w" + g[0], z: i + 1 < gs.length ? "w" + gs[i + 1][0] : "", n: g.length, min: g.length * DAY_MIN.word });
        }
      });
    } else if (!p.sets) {
      out.push({ part, k: "t", a: lsCuts(p, false, l)[0].key, z: "", n: (p.lines || []).length, min: lsLineMin(p) + DAY_MIN.say });
    } else {
      const steps = lsCuts(p, false, l);
      const first = out.length;
      for (const s of lsMain(p)) {
        let left = s.items.filter(it => !lsDone(it.id));
        const whole = left.length === s.items.length;
        for (let cut = false; left.length; cut = true) {
          const n = left.length <= DAY_SET_MAX ? left.length : DAY_SET;
          const at = steps.findIndex(x => x.key === left[0].id);
          const rule = whole && !cut && steps[at - 1]?.k === "rule";
          out.push({ part, k: "q", a: rule ? steps[at - 1].key : left[0].id, z: "", n, min: n * DAY_MIN.q + (rule ? DAY_MIN.rule : 0) });
          left = left.slice(n);
        }
      }
      // each ends where the next one starts
      out.slice(first).forEach((x, i, a) => x.z = a[i + 1]?.a || "");
    }
  }
  return out;
}

/** today's pieces, off the front of what is left. min: the lesson's minutes; words: the most new ones; pause: no new words */
function dayPick(left: DayPiece[], o: { min: number; words: number; pause: boolean }): DayPiece[] {
  const out: DayPiece[] = [];
  let t = 0;
  let words = 0;
  for (let i = 0; i < left.length; i++) {
    const x = left[i];
    const word = x.k === "w";
    if (word && (o.pause || (words > 0 && words + x.n > o.words))) {
      break;
    }
    // a little that would be left of the lesson joins today
    const last = !word && daySum(left.slice(i)) <= DAY_TAIL;
    if (t && !last && t + x.min > o.min * (t < o.min * .6 ? 1.35 : 1.15)) {
      break;
    }
    out.push(x);
    t += x.min;
    words += word ? x.n : 0;
    const rest = left.slice(i + 1);
    if (t >= o.min * .85 && !(daySum(rest) <= DAY_TAIL && rest.every(y => y.k !== "w"))) {
      break;
    }
  }
  return out;
}
/** minutes of a lesson too few to leave for another day */
const DAY_TAIL = 3;

/* ---------- the day, as kept ---------- */
/** a stop of the day: the pieces of one lesson part, one after the other. ok: walked through on this device; more: taken
    after the day was done; again: a dialogue already known, on a day without new words. of: how much the whole part has.
    k "s": a review station's test (stop.ts), by its stamp's id */
interface DayStop { g: string; half?: 1 | 2; id: string; part: number; k: "w" | "t" | "q" | "s"; a: string; z: string; n: number; of: number; min: number; zh: string; en: string; ws?: string[]; qs?: string[]; ok?: 1; more?: 1; again?: 1 }
/** d: the day; b: its minutes; pause: new words wait for the reviews; rv: the reviews answered on Home's ride,
    by book, and how many were right first try; miss: the ones missed, as [book, card], and 1 when only
    the tones were wrong */
interface Day { d: string; b: number; pause?: 1; stops: DayStop[]; rv: { n: Record<string, number>; ok: number; miss: [string, number, 1?][] } }

function dayGet(): Day {
  const x = lsMap("day") as unknown as Partial<Day>;
  return x.d === today() && x.stops && x.rv ? x as Day : { d: today(), b: 0, stops: [], rv: { n: {}, ok: 0, miss: [] } };
}
const dayPut = (x: Day) => LS.set("day", JSON.stringify(x));
const dayRevs = (x: Day) => Object.values(x.rv.n).reduce((a, n) => a + n, 0);

/** pieces next to each other in the same part are one stop */
function dayStops(l: Lesson, g: string, half: 1 | 2 | undefined, parts: LsPart[], ps: DayPiece[]): DayStop[] {
  const out: DayStop[] = [];
  for (const x of ps) {
    const p = parts[x.part];
    const steps = lsCuts(p, false, l);
    const range = steps.slice(steps.findIndex(s => s.key === x.a), x.z ? steps.findIndex(s => s.key === x.z) : undefined);
    const ws = x.k === "w" ? range.filter(s => s.k === "word").map(s => s.w!) : undefined;
    const qs = x.k === "q" ? range.filter(s => s.it && !lsDone(s.it.id)).map(s => s.it!.id) : undefined;
    const was = out.at(-1);
    if (was?.part === x.part) {
      Object.assign(was, { z: x.z, n: was.n + x.n, min: was.min + x.min, ws: ws && [...was.ws!, ...ws], qs: qs && [...was.qs!, ...qs] });
      continue;
    }
    out.push({ g, half, id: p.id, part: x.part, k: x.k, a: x.a, z: x.z, n: x.n, of: x.k === "w" ? p.words!.length : x.k === "t" ? x.n : lsHave(p)[1], min: x.min, zh: p.zh, en: p.en, ws, qs });
  }
  return out;
}
/** a stop is done: walked through here, or its part is done, wherever that was */
const dayDone = (s: DayStop) => !!s.ok || (s.k === "s" ? !!stampsGot()[s.id] : !s.again && (s.k === "q" ? s.qs!.every(id => lsDone(id)) : lsDone(s.id)));

/** how much of a stop is left, from where its lesson was left on this device */
function dayAhead(s: DayStop, les: RideLesson): number {
  if (s.k === "s") {
    return s.n;
  }
  if (s.k === "q") {
    return s.qs!.filter(id => !lsDone(id)).length;
  }
  const [id, key] = String(lsMap("lsSp")[s.g + (s.half || "")] ?? "").split("|");
  if (s.k === "t" || id !== s.id) {
    return s.n;
  }
  const keys = lsCuts(les.parts[s.part], false, les.l).map(x => x.key);
  const at = keys.indexOf(key);
  // a word counts once it was checked
  return s.ws!.filter(w => keys.indexOf("t" + w) >= at).length;
}

/** the lesson minutes of a day: what the reviews leave of it, and never less than most of it. The first day of all is short: about
    nine words (new: nothing was ever answered here) */
const dayLesson = (p: DayPlan, due: number, fresh: boolean) => fresh ? 5 : Math.max(p.min * .6, p.min - Math.min(due, p.revs) / 4);
/** more reviews wait than today and tomorrow take: no new words until they fit in a day again */
const dayPause = (p: DayPlan, due: number) => due - p.revs > p.revs;

/** the plan of today for the lesson to go on with: the one kept, while it still fits what is left, else a new one for the minutes
    that remain. due: the reviews due on every book, before any were answered today */
async function dayMake(d: Deck, les: RideLesson | null, sta: DayStation | null, due: number): Promise<Day> {
  const plan = dayPlanOf(d.id);
  let x = dayGet();
  if (x.b !== plan.min && !x.stops.some(dayDone)) {
    // other minutes were picked before anything was done
    x = { ...x, stops: [] };
  }
  const left = x.stops.filter(s => !dayDone(s));
  if (x.stops.length && left.every(s => s.again || (s.k === "s" ? s.id === "S:" + sta?.code : s.g === les?.g && s.half === les.half))) {
    return x;
  }
  const done = x.stops.filter(dayDone);
  const pause = dayPause(plan, due);
  if (sta && !done.length) {
    // a day of its own: the next lesson is tomorrow's
    x = { ...x, b: plan.min, stops: [await dayStation(d, sta)].filter(s => !!s) };
    dayPut(x);
    return x;
  }
  if (!les) {
    return x;
  }
  const fresh = !done.length && !(await dbAll("log")).some(l => l.n > 0 && l.id < today());
  // an old dialogue already on today's plan stays on it
  const old = pause ? null : left.find(s => s.again && s.g !== les.g) || (done.length ? null : await dayWeek(d, les));
  const min = Math.max(dayLesson(plan, due, fresh) - daySum(done) - (old?.min || 0), old ? plan.min * .4 : -Infinity);
  const words = Math.max(fresh ? 10 : 0, plan.words) - done.reduce((a, s) => a + (s.k === "w" ? s.n : 0), 0);
  const ps = min > 0 ? dayPick(les.pieces, { min, words, pause: pause || (words <= 0 && done.length > 0) }) : [];
  const stops = dayStops(les.l, les.g, les.half, les.parts, ps);
  if (!stops.length && pause && !done.length) {
    const again = await dayAgain(d, les);
    stops.push(...(again ? [again] : []));
  }
  x = { ...x, b: plan.min, stops: [...done, ...stops, ...(old ? [old] : [])], ...(pause ? { pause: 1 } : {}) };
  dayPut(x);
  return x;
}
/** a dialogue known already, for a day without new words: the last one read of this lesson, or of the lesson before */
async function dayAgain(d: Deck, les: RideLesson): Promise<DayStop | null> {
  const here = dayKnown(les.l, les.g, les.half, les.parts);
  const gs = deckGroups(d);
  const g = gs[gs.indexOf(les.g) - 1];
  return here || !g || !lsHas(g) ? here : dayOld(g);
}
/** days between two old dialogues */
const DAY_OLD = 7;
/** once a week, a dialogue of a lesson finished before the last one: the one not read for longest. LS "lsRe": the day each was on a plan,
    by lesson, on this device only */
async function dayWeek(d: Deck, les: RideLesson): Promise<DayStop | null> {
  const re = lsMap("lsRe");
  const now = dayNo(today());
  if (Object.values(re).some(x => now - x < DAY_OLD)) {
    return null;
  }
  const gs = deckGroups(d) as string[];
  const was = gs[gs.indexOf(les.g) - 1];
  const fin = lsMap("lsFin");
  const g = gs.filter(x => x !== les.g && x !== was && lsHas(x) && rideHalves(x).every(h => fin[x + (h || "")])).sort((a, b) => (re[a] || 0) - (re[b] || 0))[0];
  const s = g ? await dayOld(g) : null;
  if (s) {
    LS.set("lsRe", JSON.stringify({ ...re, [g]: now }));
  }
  return s;
}
/** the last dialogue read of a lesson, once more */
function dayKnown(l: Lesson, g: string, half: 1 | 2 | undefined, parts: LsPart[]): DayStop | null {
  const part = parts.findLastIndex(p => !!p.lines && lsDone(p.id));
  const p = parts[part];
  return p ? { g, half, id: p.id, part, k: "t", a: "text", z: xcCuts(p)[0]?.key || "", n: p.lines!.length, of: p.lines!.length, min: lsLineMin(p), zh: p.zh, en: p.en, again: 1 } : null;
}
async function dayOld(g: string): Promise<DayStop | null> {
  const half = rideHalves(g).at(-1);
  try {
    const [, b, n] = /^B(\d+)L(\d+)$/.exec(g)!;
    const l = JSON.parse(await (await rideText(`b${+b}m`, +n)).text()) as Lesson;
    return dayKnown(l, g, half, lsFit(l, half).parts);
  }
  catch (e) {
    return null;
  }
}

/* ---------- the review stations, at their place on the line ---------- */
/** a station's test that today is for. gs: not passed yet, so today is for a dialogue of a lesson missed in it instead */
interface DayStation { code: string; sp: MetroStop; p: StopPlan; g?: string }
/** the tests not passed: when, and the lessons missed most (stop.ts) */
type DayFails = Record<string, { d: string; gs: string[] }>;
/** whole days between a test not passed and the next try */
const DAY_RETRY = 3;
/** the station to ride before lesson les: the review between the last lesson done and it. les null: every lesson is done, so any of
    this line's reviews not stamped yet, the book's own last. Side trips are never on the ride */
function rideStation(d: Deck, les: RideLesson | null): DayStation | null {
  const li = acicc(d);
  if (li < 0 || !METRO_BOOKS[li].stops) {
    return null;
  }
  const all = lineStops(li);
  // the lesson before it is done: someone who got on at a later station isn't asked about the ones before
  const on = all.filter((x, i) => {
    const was = all.slice(0, i).findLast(y => !!y.lesson);
    return !!x.plan && ["rev", "x", "book"].includes(x.plan.k) && !stampsGot()["S:" + x.code]
      // a book's own test asks about all of it, so not while its first lessons are skipped
      && !(x.plan.k === "book" && startLate(d))
      && !!was && !!lsMap("lsFin")[`B${li + 1}L${pad2(was.lesson)}${was.plan?.half || ""}`]
      // and the next one is today's
      && (!les || all.slice(i).find(y => !!y.lesson) === all.find(y => y.lesson === lessonNum(les.g) && y.plan?.half === les.half));
  });
  const fails = lsMap("stF") as unknown as DayFails;
  const ago = (x: LineStop) => fails[x.code] ? dayNo(today()) - dayNo(fails[x.code].d) : 99;
  const give = (x: LineStop, g?: string): DayStation => ({ code: x.code, sp: stopAtCode(li, x.code)!, p: x.plan!, g });
  const next = on.find(x => ago(x) > DAY_RETRY);
  if (next) {
    return give(next);
  }
  // only a book's test holds the line: until its next try, a dialogue a day from the lessons missed
  const book = les ? undefined : on.find(x => x.plan!.k === "book" && ago(x) > 0);
  const gs = book && fails[book.code].gs;
  return gs?.length ? give(book!, gs[(ago(book!) - 1) % gs.length]) : null;
}
const staName = (p: StopPlan) => p.k === "book" ? "Book test" : "Review station";
async function dayStation(d: Deck, { code, sp, p, g }: DayStation): Promise<DayStop | null> {
  if (g) {
    return dayOld(g);
  }
  return { g: "", id: "S:" + code, part: -1, k: "s", a: "", z: "", n: 1, of: 1, min: p.k === "book" ? 15 : 8, zh: sp.zh, en: staName(p) };
}

/** one more piece, after the day is done: about a third of a day, new words too */
async function dayExtra(did: string) {
  const d = await dbGet("decks", did);
  const les = await dayLeft(did);
  const sta = d && !rideMiss ? rideStation(d, les) : null;
  const more = sta && !sta.g ? [(await dayStation(d!, sta))!] : les ? dayStops(les.l, les.g, les.half, les.parts, dayPick(les.pieces, { min: dayPlanOf(did).min * .3, words: 0, pause: false })) : [];
  if (!more.length) {
    toast(rideMiss ? "The next lesson didn’t load. Try again when you’re online." : "Every lesson here is done.", 3000);
    await home();
    return;
  }
  const x = dayGet();
  dayPut({ ...x, stops: [...x.stops.filter(dayDone), ...more.map((s): DayStop => ({ ...s, more: 1 }))] });
  await home();
  await depart();
}
/** the lesson to go on with, as it stands now */
async function dayLeft(did: string): Promise<RideLesson | null> {
  const d = await dbGet("decks", did);
  if (!d) {
    return null;
  }
  const p = (await dbGet("prog", did)) || { id: did, c: {} };
  rideMiss = false;
  rideBy = Date.now() + RIDE_WAIT;
  return rideLesson(d, p, nextNew(d, p)?.g || "");
}
/** what tomorrow holds: its lesson pieces, and about how many reviews */
async function dayNext(did: string): Promise<[string, string]> {
  const d = await dbGet("decks", did);
  const les = await dayLeft(did);
  const sta = d && !rideMiss ? rideStation(d, les) : null;
  const plan = dayPlanOf(did);
  const all = (await dueCards(addDays(sod(), 2))).length;
  const due = Math.min(plan.revs, all);
  const revs = due ? `and about ${plural(due, "review")}` : "";
  if (sta && !sta.g) {
    return [sta.p.k === "book" ? "the book test" : `the review at ${sta.sp.en}`, revs];
  }
  const stops = les ? dayStops(les.l, les.g, les.half, les.parts, dayPick(les.pieces, { min: dayLesson(plan, due, false), words: plan.words, pause: dayPause(plan, all) })) : [];
  if (!stops.length) {
    return [due ? `about ${plural(due, "review")}` : "a new day", ""];
  }
  const at = ride && ride.g !== les!.g && lessonNum(les!.g) ? `Lesson ${lessonNum(les!.g)}, ` : "";
  return [at + stops.slice(0, 2).map(s => s.en).join(" and ") + (stops.length > 2 ? ", and more" : ""), revs];
}
/** about how many days a lesson takes, and which of them today is. What today did still counts as today */
function dayOf(les: RideLesson, day: Day, did: string): [number, number] {
  const plan = dayPlanOf(did);
  const all = daySum(dayPieces(les.l, les.parts, () => false, () => false));
  const gone = all - daySum(les.pieces) - daySum(day.stops.filter(s => s.g === les.g && s.half === les.half && dayDone(s)));
  const a = plan.min * .75;
  const of = Math.max(1, Math.ceil(all / a));
  return [Math.min(of, Math.floor(Math.max(0, gone) / a) + 1), of];
}

/* ---------- coming back after days away ---------- */
/** about how many days until the reviews waiting fit in one day again: the ones due taken so many a day, the cards due meanwhile added at
    their own dates, and one in five answered back the next day */
function dayClear(due: number, at: number[], revs: number): number {
  let left = due;
  let again = 0;
  const t0 = addDays(sod(), 1);
  for (let k = 1; k < 90; k++) {
    left -= revs;
    const from = addDays(t0, k - 1);
    left += again + at.filter(t => t >= from && t < addDays(from, 1)).length;
    again = Math.round(revs * .2);
    if (left <= revs) {
      return k;
    }
  }
  return 90;
}
const daySpan = (n: number) => n < 2 ? "by tomorrow" : n < 6 ? `in about ${n} days` : n < 10 ? "in about a week" : n < 46 ? `in about ${Math.round(n / 7)} weeks` : "in a couple of months";
