/* ---------- Where you start: the lesson of a book you get on at (filbert's pick, 2027-01-02) ----------
   Picked when setting up, or later under Change ride. The lessons before it stay open, aren't ticked and aren't stamped: the ride
   and the line just go on from here. It is a pick like the others (cloud.ts, "from:B2"), so every device starts at the same lesson.
   LS "lsFrom": the lesson by book ("B2": "4"). Before there was one, a later start was kept as the stations to ride, from it
   to the line's end (lr_), which still counts. */

/** how many lessons before the start get their words checked, a few a day, inside the reviews (met.ts) */
const START_NEAR = 3;
const startKey = (d: Deck) => "B" + (acicc(d) + 1);

/** the group of the lesson a book is started at, "" for a deck without one */
function startOf(d: Deck): string {
  const gs = deckGroups(d) as string[];
  if (acicc(d) < 0 || !gs.length) {
    return gs[0] || "";
  }
  const n = +(lsMap("lsFrom")[startKey(d)] ?? 0);
  if (n) {
    return gs.find(g => lessonNum(g) === n) || gs[0];
  }
  const [a, b] = LS.get("lr_" + d.id, "").split("|");
  return a !== b && b === gs.at(-1) && gs.includes(a) ? a : gs[0];
}
/** started further along than the first lesson */
const startLate = (d: Deck) => startOf(d) !== (deckGroups(d)[0] || "");
function startSet(d: Deck, n: number) {
  LS.set("lr_" + d.id, "");
  pickSet("from:" + startKey(d), String(n));
  if (deck?.id === d.id) {
    setupLessons();
  }
}
/** the stations a book's words come from, first and last: the ones picked in Change ride, else from the start to the line's end.
    "" twice: a deck without lessons */
function startRange(d: Deck): [string, string] {
  const gs = deckGroups(d) as string[];
  const [a, b] = LS.get("lr_" + d.id, "").split("|");
  return a ? [a, b || a] : gs.length ? [startOf(d), gs.at(-1)!] : ["", ""];
}
/** stations were picked by hand, and not only where to start */
const startPicked = () => !!lr && !(lr[0] === startOf(deck!) && lr[1] === deckGroups(deck!).at(-1));
/** the stops from the start on while one of them is left, else all of them: the lessons before it are never next until then */
function startStops<T extends { g?: string }>(d: Deck, ls: T[], done: (o: T) => boolean): T[] {
  const a = startOf(d);
  const i = ls.findIndex(o => !!o.g && o.g >= a);
  return i > 0 && nextStop(ls.slice(i) as unknown as Stamp[], o => done(o as unknown as T)) ? ls.slice(i) : ls;
}
/** the lessons just before the start */
function startNear(d: Deck): string[] {
  const gs = deckGroups(d) as string[];
  const i = gs.indexOf(startOf(d));
  return i > 0 && acicc(d) >= 0 ? gs.slice(Math.max(0, i - START_NEAR), i) : [];
}
/** "Lessons 1 to 7", the ones skipped */
function startSkipped(d: Deck): string {
  const n = lessonNum(startOf(d)) - 1;
  return n > 1 ? `Lessons 1 to ${n}` : "Lesson 1";
}

/* ---------- picking it: a book's lessons down its line, in setting up and in a sheet under Change ride ---------- */
/** what happens to the lessons before lesson n */
function startSays(n: number): string {
  const near = Math.min(START_NEAR, n - 1);
  return !near ? "You start at the beginning of the book."
    : `Earlier lessons stay open. Words from the ${near > 1 ? `${near} lessons` : "lesson"} before this one get a quick check in your reviews, a few a day.`;
}
function startList(box: HTMLElement, name: string, li: number, sel: number, on: (n: number) => void) {
  const mark = (n: number) => [...box.children].forEach((r, k) => {
    r.querySelector(".ob-tg")!.textContent = k + 1 === n ? "Start here" : "";
    r.classList.toggle("sk", k + 1 < n);
  });
  obOpts(box, name, METRO_BOOKS[li].stations.map((_, k) => {
    const sp = metroStopAt(li, k + 1)!;
    return { t: sp.title || sp.zh, lang: true, st: sp, e: METRO_BOOKS[li].en[k], s: `Lesson ${k + 1} · ${sp.zh} ${sp.en}` };
  }), sel - 1, i => {
    mark(i + 1);
    on(i + 1);
  });
  [...box.children].forEach(r => r.querySelector(".ob-ot")!.after(lsEl("span", "ob-tg")));
  mark(sel);
}

function openStart() {
  const d = deck!;
  const li = acicc(d);
  let n = lessonNum(startOf(d));
  const say = () => {
    $("stshn").textContent = startSays(n);
    $("stshg").textContent = "Start at Lesson " + n;
  };
  setLine($("stsh"), li);
  startList($("stshl"), "stl", li, n, x => {
    n = x;
    say();
  });
  say();
  $("stshg").onclick = () => {
    startSet(d, n);
    renderDeck();
    paintChange();
    closeStart();
  };
  const on = $("stshl").querySelector<HTMLInputElement>("input:checked")!;
  sheetOpen($("stsh"), on);
  on.parentElement!.scrollIntoView({ block: "center" });
}
const closeStart = () => sheetShut($("stsh"), $("rdst"));
$("rdst").onclick = openStart;
$("stshx").onclick = closeStart;
modalKeys($("stsh"), closeStart);
dragClose($("stsh"), closeStart);
