/* ---------- Home's ride: what Depart does, stop by stop ----------
   A short warm-up (the reviews due), the next part of the lesson on the lesson screen, then that part's new words, typed.
   Each stop leads on to the next. Without a book's lessons (lsHas) the new words follow the warm-up. home() plans it and
   draws it; depart() rides it. */

interface RideStop {
  k: "warm" | "part" | "words";
  zh: string;
  en: string;
  sub: string;
  min: number;
  /** warm: the books with reviews due */
  ids?: string[];
  /** part: where it is in the lesson (lsFit) */
  at?: number;
  /** words: the lesson part's new words; none: the next ones, as the line page rides them */
  ws?: string[];
}
interface Ride {
  /** the book and the lesson it goes on with */
  did: string;
  g: string;
  half?: 1 | 2;
  /** the lesson's English title, once its text is here */
  en: string;
  stops: RideStop[];
  /** its lesson part is the last one left of the lesson */
  end?: boolean;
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
const rideMode = (d: Deck) => {
  const m = LS.get("mode@" + d.id, LS.get("mode", "h"));
  return /^[hpe]{1,3}$/.test(m) ? m : "h";
};
/** a lesson's words not started yet, by its cards; only: these words of it */
function rideFresh(d: Deck, p: Prog, g: string, only?: string[]) {
  const m = rideMode(d);
  return d.cards.filter((c, i) => c.g === g && (!only || only.includes(c.h)) && usable(c, m, false) && wordOn(c, m, false, false) && !getRec(p, m, i)).map(c => c.h);
}

/** the first part of a lesson still to do; null: none left (then the lesson counts for its stamp, lsFin), or not readable
    here now. Words are done once each has been started, wherever that was. */
async function rideLeft(d: Deck, p: Prog, g: string) {
  const [, b, n] = /^B(\d+)L(\d+)$/.exec(g)!;
  let l: Lesson;
  try {
    l = JSON.parse(await (await rideText(`b${+b}m`, +n)).text()) as Lesson;
  }
  catch (e) {
    rideMiss = true;
    return null;
  }
  const halves: (1 | 2 | undefined)[] = lineStops(+b - 1).some(s => s.lesson === +n && s.plan?.half) ? [1, 2] : [undefined];
  for (const half of halves) {
    const parts = lsFit(l, half).parts;
    const done = (x: LsPart) => lsPartDone(x) || (x.type === "vocab" && !rideFresh(d, p, g, x.words).length);
    const at = parts.findIndex(x => !done(x));
    if (at >= 0) {
      return { l, half, parts, at, done };
    }
    if (!lsMap("lsFin")[g + (half || "")]) {
      LS.set("lsFin", JSON.stringify({ ...lsMap("lsFin"), [g + (half || "")]: 1 }));
      LS.set("lastEdit", String(Date.now()));
    }
  }
  return null;
}

/** the lesson to go on with: the last one begun up to the next new words, else theirs; with every word started, the first
    lesson never opened */
async function rideLesson(d: Deck, p: Prog, next: string) {
  const gs = deckGroups(d).filter((x): x is string => lsHas(x));
  const ids = Object.keys(lsMap("lsOk"));
  const begun = (g: string) => {
    const [, b, n] = /^B(\d+)L(\d+)$/.exec(g)!;
    return ids.some(x => x.startsWith(`b${+b}.l${pad2(+n)}.`));
  };
  const was = gs.filter(g => begun(g) && (!next || g <= next)).pop();
  for (const g of new Set([was, next || gs.find(x => !begun(x))])) {
    const left = g && gs.includes(g) ? await rideLeft(d, p, g) : null;
    if (g && left) {
      return { g, ...left };
    }
  }
  return null;
}

/** the most reviews a warm-up takes from a book */
const rideRev = (id: string) => +LS.get("n@" + id, LS.get("n", "20")) || 20;

/** what Depart rides now. due: the books with reviews; d: the book to go on with; cap: new words still allowed today */
async function planRide(due: { id: string; due: number }[], d: Deck, p: Prog, cap: number): Promise<Ride> {
  const stops: RideStop[] = [];
  const n = due.reduce((a, x) => a + Math.min(x.due, rideRev(x.id)), 0);
  if (n) {
    stops.push({ k: "warm", zh: "暖身", en: "Warm-up", sub: plural(n, "word") + " to review", min: rideMin(n, 0), ids: due.map(x => x.id) });
  }
  const nx = nextNew(d, p, LS.get("mode", "h"));
  rideMiss = false;
  rideBy = Date.now() + RIDE_WAIT;
  /* Reviews first (Settings): no new words while more of this book's reviews wait than the warm-up takes */
  const wait = LS.get("rf", "1") === "1" && (due.find(x => x.id === d.id)?.due || 0) > rideRev(d.id);
  const most = wait ? 0 : Math.min(+LS.get("nn@" + d.id, LS.get("nn", "10")) || 10, cap);
  const les = await rideLesson(d, p, nx?.g || "");
  const words = (ws: string[] | undefined, k: number, v?: LsPart) => {
    if (k > 0) {
      stops.push({ k: "words", zh: v ? v.zh : "生詞", en: v ? v.en.replace(/^Words/, "New words") : "New words", sub: plural(k, "new word") + " to type", min: rideMin(0, k), ws });
    }
  };
  if (!les) {
    words(undefined, nx ? Math.min(most, newInRide(d, p, LS.get("mode", "h"))) : 0);
    return { did: d.id, g: nx?.g || "", en: "", stops, at: 0, on: false };
  }
  const { l, g, half, parts, done } = les;
  /* words come first when they are what is next; with today's limit reached, the next part to read or answer instead */
  let at = les.at;
  if (parts[at].type === "vocab" && most <= 0) {
    at = parts.findIndex(x => x.type !== "vocab" && !done(x));
  }
  const x = parts[at];
  if (x && x.type !== "vocab") {
    const q = (x.sets || []).filter(s => !s.opt).reduce((a, s) => a + s.items.length - lsOkSet(s), 0);
    stops.push({ k: "part", zh: x.zh, en: x.en, at, sub: x.sets ? plural(q, "question") + " to answer" : "Listen and read", min: x.sets ? Math.max(1, Math.round(q * .4)) : Math.max(2, Math.round((x.lines || []).length * .75)) });
  }
  const v = x?.type === "vocab" ? x : parts[at + 1]?.type === "vocab" ? parts[at + 1] : undefined;
  const ws = v ? [...new Set(rideFresh(d, p, g, v.words))] : [];
  words(ws, Math.min(most, ws.length), v);
  return { did: d.id, g, half, en: l.en, stops, end: !!x && parts.every(y => y === x || done(y)), at: 0, on: false };
}

/** the stop after the one being ridden, on a ride from Home */
const rideThen = () => ride?.on ? ride.stops[ride.at + 1] : undefined;
/** the open lesson part is the ride's own */
const rideHere = () => !!ride?.on && ride.stops[ride.at]?.k === "part" && ls.g === ride.g && ls.half === ride.half && ls.at === ride.stops[ride.at].at;

/** starts Home's ride, at its first stop or the one tapped */
async function depart(at = 0) {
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
  // a second tap while the first one opens its stop changes nothing
  if (ride?.stops[at] && !ride.on) {
    ride.on = true;
    ride.at = at;
    await rideStep();
  }
}
async function rideNext() {
  ride!.at++;
  await rideStep();
}
async function rideStep() {
  const r = ride!;
  const s = r.stops[r.at];
  if (!s) {
    const fresh = await rideDone();
    await home();
    toast(fresh.length ? "Arrived. New stamp: " + fresh.map(x => x.label).join(", ") : "Arrived. That’s today’s ride done.", 3500);
    return;
  }
  if (s.k === "warm") {
    chain = [...s.ids!];
    await runChain();
    return;
  }
  // the reviews may have opened another book: this ride's is the one to go on with
  lineRidden(r.did);
  if (s.k === "part") {
    pickSet("at:" + r.g + (r.half || ""), String(s.at!));
    await openLesson(r.g, r.did, r.half);
    ls.from = "home";
    return;
  }
  if (!s.ws) {
    const d = (await dbGet("decks", r.did))!;
    const n = nextNew(d, (await dbGet("prog", r.did)) || { id: r.did, c: {} }, LS.get("mode", "h"));
    if (n && n.moved && n.g) {
      LS.set("lr_" + d.id, (n.a === n.b ? n.g : n.a) + "|" + n.g);
      toast(lessonName(n.a, d) + " has no new words left. On to " + lessonName(n.g, d) + ".", 2600);
    }
    await openDeck(r.did);
  } else {
    await openDeck(r.did);
    if ([...$("lf").options].some(x => x.value === r.g)) {
      pickLesson(r.g);
    }
    $("sm").checked = false;
    lsWords = new Set(s.ws);
  }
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
    rideBy = Date.now() + RIDE_WAIT;
    await rideLeft(d, (await dbGet("prog", r.did)) || { id: r.did, c: {} }, r.g);
  }
  return checkStamps();
}

/* ---------- drawing it on Home ---------- */
const RIDE_IC = { warm: "refresh", part: "book", words: "keys" };

/** why today's ride leaves the lesson out, and what may help: "sign" signing in (or asking for access), "req" asking for
    full access; "": nothing, or that isn't known yet */
function rideWhy(g: string): [string, "" | "sign" | "req"] {
  const m = /^B(\d+)L\d+$/.exec(g);
  if (!m) {
    return ["", ""];
  }
  if (lsHas(g)) {
    return [rideMiss ? (navigator.onLine ? "The lesson didn’t load" : "You’re offline and the lesson isn’t on this device") + ", so this ride is words only." : "", ""];
  }
  if (bpWho()) {
    // signed in: said once the server has listed this account's books
    const no = LS.get("books", "") && !bpVols()[`b${+m[1]}m`];
    return no ? ["Lessons are for invited accounts and this one isn’t, so this ride is words only.", bpSbx() ? "" : "req"] : ["", ""];
  }
  if (/^wip-/.test(location.hostname)) {
    return ["This test link has no sign-in, so no lessons: this ride is words only.", ""];
  }
  return clOn() ? ["Lessons need an invited account. Until you sign in, this ride is words only.", "sign"] : ["", ""];
}

/** the lesson, its stops down the line and Depart. done: today's ride is over, or there is nothing to ride */
function drawRide(d: Deck, li: number, done: boolean) {
  const r = ride!;
  const sp = deckStop(d, r.g);
  const min = r.stops.reduce((a, s) => a + s.min, 0);
  const num = lessonNum(r.g);
  const h = $("tkln");
  h.innerHTML = (sp ? stopTag(sp) : '<span class="td-sq" aria-hidden="true"></span>') + '<span class="rd-t"><b></b><small></small></span><span class="rd-m"></span>' + ic("chev");
  if (!sp) {
    ziSet(h.querySelector(".td-sq")!, li);
  }
  const t = h.querySelector(".rd-t b")!;
  t.textContent = sp?.title || sp?.zh || lessonName(r.g, d) || prettyDeck(d.name);
  (t as HTMLElement).lang = sp ? "zh-TW" : "";
  h.querySelector(".rd-t small")!.replaceChildren(...(num ? ["Lesson " + num, " · "] : []), ...(r.en ? [r.en] : sp ? [zhSpan(sp.zh), " " + sp.en] : [prettyDeck(d.name)]));
  h.querySelector(".rd-m")!.textContent = min && !done ? min + " min" : "";
  h.title = "Open " + prettyDeck(d.name);
  h.onclick = () => void openDeck(d.id);
  h.classList.remove("hid");
  const ol = $("tdl");
  ol.replaceChildren(...r.stops.map((s, i) => {
    const row = document.createElement("li");
    row.className = "rl-s";
    row.innerHTML = '<button type="button"><span class="rl-d" aria-hidden="true">' + ic(RIDE_IC[s.k]) + '</span><span class="rl-t"><b><span lang="zh-TW"></span> <span></span></b><small></small></span><span class="rl-m"></span></button>';
    const [zh, en] = row.querySelectorAll("b>span");
    zh.textContent = s.zh;
    en.textContent = s.en;
    row.querySelector("small")!.textContent = s.sub;
    row.querySelector(".rl-m")!.textContent = s.min + " min";
    const b = row.querySelector("button")!;
    b.title = i ? "Start the ride here" : "Depart";
    b.onclick = () => void depart(i);
    return row;
  }));
  const end = document.createElement("li");
  end.className = "rl-s rl-e";
  end.innerHTML = '<span class="rl-d" aria-hidden="true">' + ic("check") + '</span><span class="rl-t"><span><span lang="zh-TW">終點</span> Done for today</span></span>';
  ol.append(end);
  ol.classList.toggle("hid", done);
  const [why, help] = done || r.en ? ["", ""] : rideWhy(r.g);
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
  if (help) {
    if (reqSt() === "open") {
      n.append(" Your request for full access is sent.");
    } else {
      lnk("Request full access", reqOpen);
    }
  }
  n.classList.toggle("hid", !why);
  const b = $("allbtn");
  departText(b, sp ? sp.zh : "");
  b.onclick = () => void depart();
  b.classList.toggle("hid", done);
}
