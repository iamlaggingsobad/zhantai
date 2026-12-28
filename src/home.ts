/* Zhàntái · Home screen, its timetable and the deck screen */

/* ---------- the timetable 時刻表: a station's departure board, a row a day (the board: .led-b, home.css) ---------- */
const pad2 = (n: number) => String(n).padStart(2, "0");
const dkey = (y: number, mo: number, d: number) => y + "-" + pad2(mo + 1) + "-" + pad2(d);
/** a day of the timetable: run says how it went ("now" today, "fut" to come, "met" goal reached, "lo" some answers,
    "off" none), n the cards answered or coming back, st its status */
interface TtRow {
  run: "now" | "fut" | "met" | "lo" | "off";
  wd: string;
  d: number;
  n: string;
  st: [zh: string, en: string];
}
/* the days shown: three back, today, three to come; ttAt moves them by whole weeks */
let ttAt = 0;
let ttRows: TtRow[] = [];

/** the timetable's days. due: how many words come back on a day, by its key */
function ttDays(L: Record<string, LogDay>, goal: number, due: Record<string, number>): TtRow[] {
  const tk = today();
  return [-3, -2, -1, 0, 1, 2, 3].map(i => {
    const dt = new Date(addDays(sod(), ttAt * 7 + i));
    const k = dkey(dt.getFullYear(), dt.getMonth(), dt.getDate());
    const n = L[k]?.n || 0;
    const met = n >= Math.max(1, goal);
    const o = { wd: "日一二三四五六"[dt.getDay()], d: dt.getDate() };
    if (k === tk) {
      return { ...o, run: "now", n: n + "/" + goal, st: met ? ["到站", "Arrived"] : ["候車", "Boarding"] };
    }
    if (k > tk) {
      const r = due[k] || 0;
      return { ...o, run: "fut", n: r ? String(r) : "", st: r ? ["預定", "Planned"] : ["", ""] };
    }
    return { ...o, run: met ? "met" : n ? "lo" : "off", n: n ? String(n) : "", st: met ? ["到站", "Arrived"] : n ? ["短程", "Short"] : ["休息", "Rest"] };
  });
}

/* a computer has it under your card; on a phone it opens from the streak flame, so Home stays short (2026-12-28) */
{
  const pc = matchMedia("(min-width:1024px)");
  const place = () => pc.matches ? $("td").append($("hm")) : $("gpop").append($("hm"));
  pc.addEventListener("change", place);
  place();
}

/** the month between ‹ and ›: "12月 Dec", or both when the week crosses into the next ("12月–1月 Dec–Jan"). The year is the
    one the week starts in, and only shows when that isn't this year */
function ttMonth(): [zh: string, en: string] {
  const [a, b] = [-3, 3].map(i => new Date(addDays(sod(), ttAt * 7 + i)));
  const y = a.getFullYear() === new Date().getFullYear() ? "" : a.getFullYear() + "年";
  const ms = a.getMonth() === b.getMonth() ? [a] : [a, b];
  return [y + ms.map(d => d.getMonth() + 1 + "月").join("–"), ms.map(d => WN_MON[d.getMonth()]).join("–")];
}

const ttZh = (t: string) => t ? '<span lang="zh-TW">' + t + "</span> " : "";
/** one day's words on a side of its row (a row is a block: .tt-r, its sides: .tt-f) */
function ttSide(f: Element, r: TtRow) {
  const none = '<i aria-hidden="true">–</i>';
  f.className = "tt-f " + r.run;
  f.innerHTML = "<span>" + ttZh(r.wd) + "<b>" + r.d + "</b> </span><span>"
    + (r.n ? r.n + '<i class="tt-k">' + (r.n === "1" ? " card " : " cards ") + "</i>" : none) + "</span><span>" + (r.st[1] ? ttZh(r.st[0]) + r.st[1] : none) + "</span>";
}

/* another week: every row turns a quarter on its long axis, like a block with a week on each side; the next week turns up,
   the week before turns down. 30 ms apart from the top, half a second in all. Only transforms move, off the main thread, and
   at rest nothing is transformed, so the words stay sharp. A press while it turns puts the newest week straight on the side
   that is coming round (on: the new side, else the old one, turned back by a press the other way): nothing queues. The month
   over them slides sideways meanwhile, also when it is the same one: in from the right for a week on, from the left for a
   week back (led.ts) */
const TT_STEP = 30, TT_MS = 320;
let ttMove: { a: Animation[]; dir: number; on: boolean } | null = null;
const ttSides = () => [...$("hm").querySelectorAll(".tt-r")].map(r => (ttMove && !ttMove.on ? r.firstElementChild : r.lastElementChild)!);
function ttRest() {
  if (ttMove) {
    ttSides().forEach(f => f.parentElement!.replaceChildren(f));
    ttMove.a.forEach(a => a.cancel());
    ttMove = null;
  }
}
function ttTurn(dir: number) {
  if (ttMove) {
    if ((dir === ttMove.dir) !== ttMove.on) {
      ttMove.on = !ttMove.on;
      ttMove.a.forEach(a => a.reverse());
    }
    return;
  }
  /* a side stands 18px, half the row's height, off the block's middle */
  const at = (deg: number) => "perspective(400px) translateZ(-18px) rotateX(" + deg + "deg) translateZ(18px)";
  const rows = [...$("hm").querySelectorAll(".tt-r")];
  const a = rows.flatMap((row, i) => {
    const old = row.firstElementChild!;
    const side = row.appendChild(document.createElement("div"));
    const t = { duration: TT_MS, delay: i * TT_STEP, endDelay: (rows.length - 1 - i) * TT_STEP, easing: "cubic-bezier(.35,.1,.2,1)", fill: "both" as const };
    return [old.animate([{ transform: at(0) }, { transform: at(dir * 90) }], t), side.animate([{ transform: at(dir * -90) }, { transform: at(0) }], t)];
  });
  ttMove = { a, dir, on: true };
  a[0].onfinish = ttRest;
}

/** the timetable, with ‹ › a week at a time; dir: which way it just moved (1 on, -1 back, 0 drawn afresh) */
let ttDraw = (_dir: number) => {
};
function paintTimetable(L: Record<string, LogDay>, goal: number, due: Record<string, number>) {
  ttDraw = dir => {
    const el = $("hm");
    const still = !dir || lessMotion() || !el.offsetWidth;
    ttRows = ttDays(L, goal, due);
    const [zh, en] = ttMonth();
    const m = (ttZh(zh) + en).replaceAll("–", "<i>–</i>");
    const mo = el.querySelector<HTMLElement>(".tt-m")!;
    if (!still || mo.innerHTML !== m) {
      ledSlide(mo, still ? 0 : dir, () => {
        // the same month isn't read out again
        if (mo.innerHTML !== m) {
          mo.innerHTML = m;
        }
      });
    }
    el.querySelector(".tt-now")!.classList.toggle("tt-off", !ttAt);
    if (!still) {
      ttTurn(dir);
    }
    else if (dir) {
      ttRest();
    }
    ttSides().forEach((f, i) => {
      ttSide(f, ttRows[i]);
      f.removeAttribute("aria-hidden");
      (f.previousElementSibling || f.nextElementSibling)?.setAttribute("aria-hidden", "true");
    });
  };
  ttDraw(0);
}

{
  const el = $("hm");
  el.innerHTML = '<div class="tt-b"><h2 class="tt-t"><span lang="zh-TW">時刻表</span> Timetable</h2><button class="tt-now tt-off" type="button">Today</button></div>'
    + '<div class="tt-w"><button class="tt-n" type="button" aria-label="A week back">‹</button><div class="led-w tt-mw"><div class="tt-m" aria-live="polite"></div></div><button class="tt-n" type="button" aria-label="A week on">›</button></div>'
    + '<div class="tt-h" aria-hidden="true">' + [["日期", "Day"], ["卡片", "Cards"], ["狀態", "Status"]].map(([z, en]) => "<span>" + ttZh(z) + en + "</span>").join("") + "</div>"
    + '<ul class="tt-g">' + '<li class="tt-r"><div class="tt-f"></div></li>'.repeat(7) + "</ul>";
  const go = (to: number) => {
    const d = Math.sign(to - ttAt);
    ttAt = to;
    ttDraw(d);
  };
  const [back, on] = el.querySelectorAll<HTMLButtonElement>(".tt-n");
  [back, on].forEach((b, i) => b.onclick = () => {
    sfx("pick");
    go(ttAt + (i ? 1 : -1));
  });
  el.querySelector<HTMLButtonElement>(".tt-now")!.onclick = () => {
    go(0);
    on.focus({ preventScroll: true }); /* Today hides itself: the keyboard goes on from the arrows */
  };
  /* a finger swiped sideways changes the week too, once a swipe; up and down still scrolls (touch-action, home.css) */
  let from: PointerEvent | null = null;
  el.addEventListener("pointerdown", e => {
    from = e.isPrimary && e.pointerType !== "mouse" && !(e.target as Element).closest("button") ? e : null;
  });
  el.addEventListener("pointermove", e => {
    const x = from ? e.clientX - from.clientX : 0;
    if (from && Math.abs(x) >= 32 && Math.abs(x) > 1.5 * Math.abs(e.clientY - from.clientY)) {
      from = null;
      go(ttAt - Math.sign(x));
    }
  });
  for (const t of ["pointerup", "pointercancel"] as const) {
    el.addEventListener(t, () => {
      from = null;
    });
  }
}

/* ---------- Home: your card, the ride (ride.ts) and the word of the day ---------- */
/* about how long a ride takes: a review is quick, a new word takes about a minute */
const rideMin = (rev: number, nw: number) => Math.max(1, Math.round(rev / 4 + nw));
const lessonNum = (g: string | undefined) => +((/L(\d+)/i.exec(g || "") || ["", "0"])[1]);
/* the screen's line colour: the accent of everything on it */
function setLine(el: HTMLElement, li: number) {
  const l = OB_LINES[li];
  el.style.setProperty("--ln", l.c);
  el.style.setProperty("--on-ln", l.on);
  el.style.setProperty("--ln-soft", "color-mix(in srgb," + l.c + " 14%,var(--card))");
  el.style.setProperty("--ln-tx", l.tx);
  el.style.setProperty("--bt", "var(--l" + (li + 1) + "-bt)");
  el.style.setProperty("--on-bt", ALL_LINES[li].inkOn ? "var(--on-bt-lt)" : "var(--on-bt-dk)");
}

const bookName = (d: Deck) => acicc(d) >= 0 ? "Book " + (acicc(d) + 1) : prettyDeck(d.name);

/** a book's row on the Trip board (C, 2026-12-28): the line's square with the book's number, its name, its next stop and
    its stamps. A tap opens it in place (src/board.ts) with its next lesson, what's due, its new words today and Depart; the
    next tap opens its card. rides: its stations by line; dn of n stamped; cur: the book you ride; fresh: new words left
    today */
function lineRow(d: Deck, li: number, s: ReturnType<typeof stats>, rides: MapLine[], dn: number, n: number, cur: boolean, fresh: number) {
  const l = OB_LINES[li];
  const bk = acicc(d);
  const name = bookName(d);
  // the line it goes on with
  const ml = rides.find(x => x.les.some(y => !y.ok));
  const x = ml && dn < n ? ml.les[ml.at] : undefined;
  const st = ml && x ? netOf(ml.li).st[x.sid] : undefined;
  const due = s.due ? s.due + " due" : "";
  const el = document.createElement("div");
  el.className = "deck stg" + (cur ? " cur" : "");
  el.dataset.id = d.id;
  el.dataset.li = String(li);
  setLine(el, li);
  el.innerHTML = '<button class="lb-r" type="button"><span class="lb-sq" aria-hidden="true"><b></b>' + (bk >= 0 ? "<i>" + (bk + 1) + "</i>" : "") + "</span>"
    + '<span class="nm"><b lang="zh-TW"></b><small></small></span><span class="lb-nx"><b></b><small></small></span>'
    + (n ? '<span class="lb-n' + (dn ? "" : " z") + '"><span><b>' + dn + "</b>/" + n + '</span><span class="lb-bar"><i style="width:' + (100 * dn / n).toFixed(1) + '%"></i></span></span>' : "") + "</button>";
  ziSet(el.querySelector(".lb-sq b")!, li);
  el.querySelector(".nm b")!.textContent = l.zh;
  el.querySelector(".nm small")!.textContent = name;
  const nx = el.querySelector<HTMLElement>(".lb-nx b")!;
  const sub = el.querySelector(".lb-nx small")!;
  if (ml && x && st) {
    nx.textContent = st.zh;
    nx.lang = "zh-TW";
    nx.style.setProperty("--sz", stopSize(st.zh));
    sub.textContent = codeOn(netOf(ml.li), x.sid, ml.li) + " " + st.en;
  } else if (n) {
    nx.textContent = dn === n ? "All stamped" : "No station yet";
    sub.textContent = due;
  } else {
    // a deck with no lessons has no stations: its words instead
    nx.textContent = s.m + " of " + (s.tot || 0);
    sub.textContent = "words mastered" + (due ? ", " + due : "");
  }
  el.querySelector(".lb-r")!.setAttribute("aria-label", l.en + ", " + prettyDeck(d.name) + ": " + (n ? dn + " of " + n + " stations stamped" : s.m + " of " + (s.tot || 0) + " words mastered") + (st ? ", next stop " + st.en : "") + (due ? ", " + due : "") + ", " + s.n + " new");
  rowOpens(el, (ml ?? rides[0])?.li ?? li, () => {
    const more = document.createElement("div");
    more.className = "lb-x";
    more.innerHTML = rowLesson(x ? stopTitle(x) : "", x ? stopSays(x) : "") + '<button class="btn lb-go" type="button">Depart</button>';
    const nw = fresh ? fresh + " new today" : "";
    const small = more.querySelector("small")!;
    if (x) {
      small.textContent = [due, nw].filter(Boolean).join(", ");
    } else {
      // no next stop (the line is done, or a deck without lessons): the row itself says how far and what's due
      small.textContent = nw || (s.due ? "Ride it to review" : "Nothing due: ride ahead to review early");
    }
    const go = more.querySelector<HTMLButtonElement>(".lb-go")!;
    go.setAttribute("aria-label", "Depart, " + (st ? st.en : prettyDeck(d.name)));
    go.onclick = e => {
      // the second click of a double click on a row that just slid up under the mouse isn't meant for Depart
      if (e.detail && performance.now() - rowAt < 350) {
        return;
      }
      void (ml && x ? goStop(ml, x) : openDeck(d.id).then(() => start()));
    };
    return more;
  }, () => {
    // its card, with every stop; a deck with none goes straight to its page
    const on = ml ?? rides[0];
    if (on) {
      openLine(on.li, false, el);
    } else {
      void openDeck(d.id);
    }
  });
  return el;
}

/** an open row's lesson, the same three lines in every row: its title, on one line of its own as long names wouldn't fit beside
    Depart; which lesson it is; and (small) what's due and new */
const rowLesson = (title: string, says: string) => (title ? `<b class="lb-ti" lang="zh-TW">${escH(title)}</b>` : "") + `<span class="lb-le">${says ? `<span>${escH(says)}</span>` : ""}<small></small></span>`;

/* the whole app takes the colour of the line you ride; kept so the next start paints it before the first frame (index.html) */
function rideLine(li: number) {
  setLine(document.documentElement, li);
  LS.set("rideln", String(li));
}

/** a station name's width in characters for a phone ticket's side: a Chinese character counts 1, a letter, digit or
    sign about half that (台北101/世貿 is about 6) */
function nameW(zh: string): string {
  return String(Math.max(3, [...zh].reduce((n, c) => n + (c.charCodeAt(0) > 0x2e80 ? 1 : .6), 0)));
}

/* Where you are (Home on a computer): its link opens Trip; the map itself moves and zooms (trip.ts), and trip.js, loaded
   after this, redraws it when its box changes size */
$("tdmpo").onclick = () => trip();

/* one word a day from the book: one already met when there are a few, otherwise one from its first lesson */
function paintWord(d: Deck, p: Prog) {
  const box = $("tdwd");
  const met = (i: number) => !!(p.c && p.c[i]) || Object.values(p.m || {}).some(R => R && R[i]);
  const ok = d.cards.map((c, i) => ({ c, i })).filter(x => x.c.h && x.c.p && x.c.e && [...x.c.h].length <= 4 && !x.c.nm);
  let pool = ok.filter(x => met(x.i));
  if (pool.length < 3) {
    const g0 = ok.length ? ok[0].c.g : "";
    pool = ok.filter(x => x.c.g === g0);
  }
  if (!pool.length) {
    box.classList.add("hid");
    return;
  }
  let h = 0;
  for (const ch of today() + d.id) {
    h = (h * 31 + ch.charCodeAt(0)) | 0;
  }
  const c = pool[Math.abs(h) % pool.length].c;
  box.classList.remove("hid");
  box.innerHTML = '<small class="wd-k">Word of the day</small><span class="wd-h" lang="zh-TW"></span><span class="wd-p"></span><span class="wd-e"><span></span><span class="wd-k2"> · word of the day</span></span>' + (c.a ? '<button class="ib wd-a" type="button">' + ic("volume") + "</button>" : "");
  box.querySelector(".wd-h")!.textContent = c.h;
  box.querySelector(".wd-p")!.append(pyNode(c.p));
  box.querySelector(".wd-e span")!.textContent = c.e;
  const a = box.querySelector<HTMLButtonElement>(".wd-a");
  if (a) {
    a.setAttribute("aria-label", "Play " + c.h);
    a.onclick = async () => {
      const r = await dbGet("media", d.id + "|" + c.a);
      if (r) {
        new Audio(URL.createObjectURL(new Blob([r.d as BlobPart], { type: r.t }))).play().catch(() => {
        });
      }
    };
  }
}

/** the words that come back tomorrow, over every book */
const dueTom = (ds: Deck[], P: Map<string, Prog>) => ds.reduce((a, d) => a + Object.values((P.get(d.id)!.m || {})[rideMode(d)] || {}).filter(r => dueTomorrow(r.d)).length, 0);

let homeRun = 0;
/** ends when Home, as last asked for, is drawn */
let homeNow: Promise<void> = Promise.resolve();
/* Home, or with to "trip" the Trip tab: both are drawn together, they share the list of books */
function home(to?: "trip"): Promise<void> {
  return homeNow = drawHome(to);
}
async function drawHome(to?: "trip") {
  const back = to === "trip" && $("trip").classList.contains("hid");
  show_(to === "trip" ? "trip" : "home");
  if (back) {
    tripBack();
  }
  updSync();
  lr = null;
  // before anything is awaited: a ride started meanwhile must not be wiped
  chain = [];
  ride = null;
  const run = ++homeRun;
  let ds;
  try {
    ds = await dbAll("decks");
    allDecks = ds;
    ds.forEach(d => deckLines.set(d.id, lineOf(d, ds!)));
  }
  catch (e) {
    $("today").textContent = "Storage isn’t available in this browser, so progress can’t be saved. Try Chrome, Edge or Firefox.";
    return;
  }
  const m = await logs();
  const t = m[today()] || { n: 0, ok: 0 };
  const mk = LS.get("mode", "h");
  const goal = Math.max(1, +LS.get("goal", "20") || 20);
  const sk = streak(m);
  {
    const pc = Math.min(100, 100 * t.n / goal);
    const g = $("gset"), pop = $("gpop");
    /* the streak's days by a flame that fills with today's share of the goal; a tap shows the goal under it */
    $("tdstk").textContent = sk ? String(sk) : "";
    (g.firstElementChild as HTMLElement).style.setProperty("--p", pc + "%");
    g.classList.toggle("hid", !ds.length);
    g.classList.toggle("full", t.n >= goal);
    g.title = g.ariaLabel = (sk ? sk + "-day streak. " : "") + t.n + " of " + goal + " answers today" + (t.n >= goal ? ". Goal reached" : "");
    $("tdgb").style.width = pc + "%";
    $("tdgt").innerHTML = (t.n >= goal ? '<span class="mini-st">達</span>' : "") + "<span><b>" + t.n + "</b> / " + goal + " answers</span>";
    $("tdgr").textContent = t.n ? pct(t.ok, t.n) + " right today" : "No answers yet today";
    const shut = (e?: Event) => {
      if (e && e.type === "keydown" && (e as KeyboardEvent).key !== "Escape") {
        return;
      }
      if (e && e.type === "pointerdown" && (pop.contains(e.target as Node) || g.contains(e.target as Node))) {
        return;
      }
      pop.classList.add("hid");
      g.ariaExpanded = "false";
      document.removeEventListener("pointerdown", shut, true);
      document.removeEventListener("keydown", shut);
    };
    g.onclick = () => {
      if (!pop.classList.contains("hid")) {
        return shut();
      }
      pop.classList.remove("hid");
      g.ariaExpanded = "true";
      document.addEventListener("pointerdown", shut, true);
      document.addEventListener("keydown", shut);
    };
    $("gchg").onclick = async () => {
      shut();
      const r = await uiPrompt("Daily goal", "How many answers a day? Reaching it earns the 達 stamp.", goal, { type: "number", zi: "達" });
      const v = Math.round(+r!);
      if (r != null && v > 0) {
        LS.set("goal", String(v));
        void home();
      }
    };
  }
  $("hm").classList.toggle("hid", !ds.length);
  $("decks").innerHTML = "";
  const dueList: { id: string; due: number }[] = [];
  const newN: Record<string, number> = {};
  /* stamps, over every station of the six books and of your own decks, as the Stamps tab counts them */
  let nSt = 0;
  /* the stations stamped, newest last, and the books learned whole: for your card */
  const stops: { s: MetroStop; day: string }[] = [];
  let words = 0;
  let books = 0;
  let nAll = METRO_BOOKS.reduce((a, _, i) => a + lineStops(i).length, 0);
  setTimeout(() => {
    if (!ghInst) {
      void ghNewDecks();
    }
  }, 50);
  const P = new Map((await Promise.all(ds.map(d => dbGet("prog", d.id)))).map((x, i) => [ds[i].id, x || { id: ds[i].id, c: {} }]));
  /* the days to come on the timetable: how many words come back on each */
  const due: Record<string, number> = {};
  for (const d of ds) {
    for (const c of Object.values((P.get(d.id)!.m || {})[rideMode(d)] || {})) {
      if (c.d >= addDays(sod(), 1) && c.d < 8e15) {
        const k = new Date(c.d).toLocaleDateString("sv");
        due[k] = (due[k] || 0) + 1;
      }
    }
  }
  paintTimetable(m, goal, due);
  const pre = { m, ds, P };
  const gotS = stampsGot();
  const mapL = new Map<number, MapLine>();
  const lastId = LS.get("lastDeck", "");
  /* the line of the next lesson of the deck ridden last */
  let nextLine = -1;
  /* Your lines (C, 2026-12-28): the book you ride opens the board with its next lesson and Depart; then the lines you've
     started, those still to start, and the finished ones */
  const curId = ds.some(x => x.id === lastId) ? lastId : ds.length ? ds[0].id : "";
  const board: { el: HTMLElement; k: number }[] = [];
  for (const d of ds) {
    const mkd = LS.get("mode@" + d.id, mk);
    const p = P.get(d.id)!;
    const dueAt = new Set<number>();
    const s = stats(d, p, /^[hpe]{1,3}$/.test(mkd) ? mkd : "h", undefined, undefined, dueAt);
    const fresh = newLeft(d.id, s.n);
    if (s.due > 0) {
      dueList.push({ id: d.id, due: s.due });
    }
    newN[d.id] = s.n;
    /* a line on the board: its square, line name and book, its next stop, how far along (stamps) */
    const li = deckLines.get(d.id) ?? 0;
    // a book moved to another line's colour keeps only its lessons there
    const ls: (Stamp & { g: string })[] = acicc(d) === li ? lineStamps(d, p) : lessonStamps(d, p);
    const dn = ls.filter(o => stamped(o, gotS)).length;
    const mine = lineStamps(d, p);
    nSt += mine.filter(o => stamped(o, gotS)).length;
    nAll += acicc(d) < 0 ? mine.length : 0;
    for (const o of mine) {
      const s = o.code && stamped(o, gotS) ? stopAtCode(acicc(d), o.code) : null;
      if (s) {
        stops.push({ s, day: gotS[o.id] || "" });
      }
    }
    const nw = learnedSet(p).size;
    words += nw;
    books += d.cards.length > 0 && nw >= d.cards.length ? 1 : 0;
    /* the map: each lesson at its station, by line (a long deck's carry on onto the next free line); one deck per
       line, the one ridden last when two share it */
    const byLine = new Map<number, MapLine["les"]>();
    const r = deckRoute(d);
    const gs = r ? deckGroups(d) : [];
    const cardsOf = new Map<string, number[]>();
    d.cards.forEach((c, i) => cardsOf.set(c.g || "", [...cardsOf.get(c.g || "") || [], i]));
    ls.forEach((o, i) => {
      const h: Hop | undefined = o.code ? [li, stopAtCode(li, o.code)!.id] : r ? r[gs.indexOf(o.g)] : METRO_BOOKS[li] && METRO_BOOKS[li].stations[i] ? [li, METRO_BOOKS[li].stations[i]] : undefined;
      if (!h) {
        return;
      }
      const n = r ? gs.indexOf(o.g) + 1 : o.code ? o.num || 0 : i + 1;
      const words = o.prog?.n || 0;
      // a lesson in two parts: the first part has its first words, the second the rest (stamps.ts)
      const of = cardsOf.get(o.g) || [];
      const due = !o.g ? 0 : (o.plan?.half === 1 ? of.slice(0, words) : words ? of.slice(-words) : of).filter(k => dueAt.has(k)).length;
      const x: MapStop = { g: o.g, words, due, ok: stamped(o, gotS), sid: h[1], n, title: r || !n ? "" : METRO_BOOKS[li].titles[n - 1] || "", code: o.code, plan: o.plan };
      byLine.set(h[0], [...(byLine.get(h[0]) || []), x]);
      if (d.id === lastId && x.g && !x.ok && nextLine < 0) {
        nextLine = h[0];
      }
    });
    const rides: MapLine[] = [];
    byLine.forEach((les, k) => {
      let at = les.findIndex(x => x.g && !x.ok);
      if (at < 0) {
        at = les.findIndex(x => x.plan?.k !== "side" && !x.ok);
      }
      const ml = { li: k, id: d.id, name: bookName(d), bk: acicc(d) + 1, due: s.due, fresh, les, at: at < 0 ? les.length - 1 : at };
      rides.push(ml);
      if (!mapL.has(k) || d.id === lastId) {
        mapL.set(k, ml);
      }
    });
    /* answers are kept by mode (p.m); p.c only has those from before modes */
    const begun = dn > 0 || [p.c, ...Object.values(p.m || {})].some(R => Object.keys(R || {}).length > 0);
    const over = ls.length > 0 && dn === ls.length;
    const isCur = d.id === curId && !over;
    board.push({ el: lineRow(d, li, s, rides, dn, ls.length, isCur, fresh), k: isCur ? 0 : over ? 3 : begun ? 1 : 2 });
  }
  board.sort((a, b) => a.k - b.k).forEach(({ el }, i) => {
    el.style.setProperty("--i", String(i));
    $("decks").appendChild(el);
  });
  keepRow();
  $("tmap").classList.toggle("hid", !ds.length);
  /* the docked bar over the map (phone Trip A): your lines' squares and what's due, so it says enough shut */
  $("trw").classList.toggle("dock", ds.length > 0);
  {
    const sq = $("trlsq");
    sq.innerHTML = "";
    [...new Set(ds.map(d => deckLines.get(d.id) ?? 0))].slice(0, 6).forEach(li => {
      const b = document.createElement("span");
      b.className = "ln-bd";
      ziSet(b, li);
      b.style.setProperty("--c", OB_LINES[li].c);
      b.style.setProperty("--on", OB_LINES[li].on);
      sq.appendChild(b);
    });
    const due = dueList.reduce((a, x) => a + x.due, 0);
    $("trldue").textContent = due ? due + " due" : "";
  }
  trlSync();
  if (ds.length) {
    const lastD = ds.find(d => d.id === LS.get("lastDeck", "")) || ds[0];
    paintTripMap([...mapL.values()], lastD.id === lastId && nextLine >= 0 ? nextLine : deckLines.get(lastD.id) ?? 0);
  }
  const stampsReady = LS.get("stampsInit", "0") === "1" ? Promise.resolve() : checkStamps(pre).then(() => LS.set("stampsInit", "1"));
  const N = dueList.reduce((a, x) => a + x.due, 0);
  const cap = newCap();
  // Learn new words off (Settings): the ride has reviews, and a lesson's parts to read or answer
  const lnOn = LS.get("ln", "1") === "1";
  const leftNew = !lnOn ? 0 : cap ? Math.max(0, cap - newCount()) : 1e9;
  const last = ds.find(d => d.id === lastId && newN[d.id] > 0) || ds.find(d => newN[d.id] > 0);
  $("today").textContent = "";
  /* no book yet: one column, so the welcome sits in the middle of a computer's screen */
  $("td").classList.toggle("td-0", !ds.length);
  if (!ds.length) {
    (["idc", "tkln", "tdl", "rdwhy", "allbtn", "tdwd", "tdmp"] as const).forEach(id => $(id).classList.add("hid"));
    $("home").removeAttribute("style");
    ["--ln", "--ln-tx", "--on-ln", "--ln-soft", "--bt", "--on-bt"].forEach(k => document.documentElement.style.removeProperty(k));
    LS.set("rideln", "");
    $("decks").innerHTML = `<div class="empty"><svg class="seal lg" aria-hidden="true"><use href="#logo"/></svg><b>No books yet</b>Install a book below, or import an Anki deck.<br><button class="btn" type="button" id="empt">${ic("plus")}Add a deck</button></div>`;
    $("empt")!.onclick = () => $("new").click();
    $("today").innerHTML = `<div class="empty"><span class="emp-ic" aria-hidden="true"><img src="icons/favicon-192.png" alt=""><img src="icons/favicon-192-dark.png" alt=""></span><b>Welcome to Zhàntái</b>Pick a book to ride: each one is a line, each lesson a station.<br><button class="btn" type="button" id="emptt">${ic("map")}Choose a line</button></div>`;
    $("emptt")!.onclick = () => trip();
    return;
  }
  /* the book ridden last, while it has new words or lessons left; else the next one with new words */
  const mine = ds.find(d => d.id === lastId);
  const go = async (d: Deck) => planRide(dueList, d, P.get(d.id)!, leftNew);
  let rideD = mine || last || ds[0];
  const paint = () => {
    const li = lineOf(rideD, ds);
    setLine($("home"), li);
    rideLine(li);
    paintWord(rideD, P.get(rideD.id)!);
    return li;
  };
  paint();
  const lg = Object.values(m).filter(x => x.n > 0);
  paintCard({
    streak: sk, best: Math.max(bestStreak(m), sk), ans: lg.reduce((a, x) => a + x.n, 0), ok: lg.reduce((a, x) => a + (x.ok || 0), 0), words, books,
    since: Object.keys(m).filter(k => m[k].n > 0).sort()[0] || "", got: nSt, all: nAll, stops: stops.sort((a, b) => a.day < b.day ? -1 : a.day > b.day ? 1 : 0).map(x => x.s),
  });
  /* a lesson's text may still have to come from the server: the rest of the screen is there meanwhile */
  let r = await go(rideD);
  if (last && last !== rideD && !r.stops.some(x => x.k !== "warm")) {
    rideD = last;
    r = await go(last);
  }
  await stampsReady;
  if (run !== homeRun) {
    // drawn again meanwhile
    return;
  }
  ride = r;
  const li = paint();
  const over = !r.stops.length || (N === 0 && !!r.en && LS.get("rideD", "") === today());
  drawRide(rideD, li, over);
  carAhead(deckStop(rideD, ride!.g));
  $("tdmp").classList.remove("hid");
  /* trip.js may not have run yet on the first paint: its size watcher draws the map then */
  if (typeof paintWhere === "function") {
    paintWhere();
  }
  if (!over) {
    void guideHome();
    return;
  }
  /* all done: the last stamp earned, when the next train is, and the way on for anyone who wants more */
  const got = stampsGot();
  const lst = lessonStamps(rideD, P.get(rideD.id)!).filter(o => stamped(o, got)).pop();
  const tom = dueTom(ds, P);
  const more = r.stops.length ? "Ride on: " + r.stops[0].en : last && lnOn ? "Ride 5 extra new words" : "";
  $("today").innerHTML = '<div class="td-done"><span class="td-ds"></span><b>All done for today</b><p></p>' + (more ? '<button class="btn2" id="tdx" type="button"></button>' : "") + "</div>";
  $("today").querySelector(".td-ds")!.innerHTML = lst ? stampSVG({ shape: "circle", ink: "var(--ln-tx)", rot: hashRot(lst.id), big: zhNum(lst.num || 0) }) : stampSVG({ shape: "circle", ink: "var(--ln)", rot: -6, big: "到" });
  $("today").querySelector("p")!.textContent = (tom ? "Next train tomorrow: " + plural(tom, "word") + " to review." : "Next train tomorrow.") + (more ? " Want more now?" : "");
  if (more) {
    $("tdx")!.textContent = more;
    $("tdx")!.onclick = async () => {
      if (!r.stops.length) {
        const [d, x] = LS.get("nwx", "").split("|");
        LS.set("nwx", today() + "|" + ((d === today() ? +x || 0 : 0) + 5));
        await home();
      }
      await depart();
    };
  }
}

/* back: from what was opened from its page, so it is where it was left */
async function openDeck(id: string, back?: boolean) {
  fromHome = false;
  deck = (await dbGet("decks", id))!;
  /* a book installed before v1.4.0 gets its word types and names (once; in the background) */
  if (!(deck.mv! >= META_V)) {
    deckMetaAll().then(() => {
      if (deck && deck.id === id && !$("dk").classList.contains("hid")) {
        renderDeck();
      }
    }).catch(() => {
    });
  }
  prog = (await dbGet("prog", id)) || { id, c: {} };
  logM = await logs();
  if (!deckLines.has(id)) {
    const ds = await dbAll("decks");
    deckLines.set(id, lineOf(deck!, ds));
  }
  dmenu(false);
  closeRide(true);
  const at = cur_() === "dk" ? scrollY : back && scrAt.dk || 0;
  show_("dk", back);
  LS.set("lastDeck", id);
  $("dt").textContent = prettyDeck(deck!.name);
  setModeChecks(bookGet("mode", "h"));
  $("n").value = bookGet("n", "20");
  $("nn").value = bookGet("nn", "10");
  $("ao").checked = LS.get("ao", "0") === "1";
  $("ln").checked = LS.get("ln", "1") === "1";
  $("si").checked = LS.get("si", "1") === "1";
  setupLessons();
  syncLn();
  $("ap").checked = LS.get("ap", "1") === "1";
  $("rf").checked = LS.get("rf", "1") === "1";
  $("sb").checked = LS.get("sb", "1") === "1";
  $("sx").checked = LS.get("sx", "1") === "1";
  $("sm").checked = LS.get("sm", "0") === "1";
  $("rb").checked = LS.get("rb", "1") === "1";
  $("pk").checked = LS.get("pk", "0") === "1";
  $("aa").checked = LS.get("aa", "1") === "1";
  renderDeck();
  // drawing it anew moved it a little in Safari
  scrollTo(0, at);
}
/** new progress came in by sync while the line's page is open. Change ride, when open, stays as it is: only the numbers
    behind it are read again, so the ride it starts has them */
async function deckSynced() {
  const id = deck!.id;
  if (rideOpen()) {
    const [p, l] = await Promise.all([dbGet("prog", id), logs()]);
    if (rideOpen() && deck?.id === id) {
      prog = p || { id, c: {} };
      logM = l;
      renderDeck();
    }
    return;
  }
  await openDeck(id);
}
function renderDeck() {
  syncSt();
  const m = modeKey();
  const sent = isSent();
  const key = (sent ? "s:" : "") + m;
  const s = stats(deck!, prog!, m, key, sent);
  const tot = s.tot || 1;
  $("mcap").classList.toggle("hid", m.length === 1 && !$("ao").checked && !sent);
  $("mcap").textContent = modeLabel(m, $("ao").checked) + (sent ? (s.tot ? "  ·  sentences" : "  ·  no sentences found: re-import this deck so its sentences, translations and pinyin load (your progress is kept)") : "");
  paintWeak(sent, m, key);
  mwPaint();
  paintLineHead();
  paintLessonStrip();
  bpRow();
  {
    /* this line's numbers (S1): due now, right, learned and mastered on a board, then its words by stage */
    let tom = 0;
    viewOf(deck!, sent).forEach((k, i) => {
      const c = usable(k, m, false) && inL(k, deck) ? getRec(prog!, key, i) : null;
      if (c && dueTomorrow(c.d)) {
        tom++;
      }
    });
    const lrn = learnedSet(prog!).size;
    const st: [number | string, string, string, string][] = [[s.due, "待複習", "Due", "due now"], [pct(s.ok, s.s), "正確", "Right", "right"], [lrn, "已學", "Learned", "words learned"], [s.m, "熟練", "Mastered", "words mastered"]];
    $("lbd").innerHTML = st.map(([v, zh, l, t]) => `<div class="ws" title="${v} ${t}"><span class="zh" lang="zh-TW">${zh}</span><b>${v}</b><small>${l}</small></div>`).join("");
    $("lsxm").textContent = tom + " due tomorrow";
    const seg: [number, string, string][] = [[s.m, "var(--ok)", "Mastered"], [s.r, "var(--gold)", "Reviewing"], [s.l, "var(--ln)", "Learning"], [s.n, "var(--rule)", "New"]];
    $("lsg").innerHTML = '<div class="lsg-b" aria-hidden="true">' + seg.map(([n, c]) => n ? `<i style="width:${100 * n / tot}%;background:${c}"></i>` : "").join("") + '</div><div class="lsg-k">'
      + seg.map(([n, c, l]) => `<span><i style="background:${c}"></i>${l} <b>${n}</b></span>`).join("") + "</div>";
  }
  const w: [Card, Rec][] = [];
  viewOf(deck!, sent).forEach((k, i) => {
    const c = getRec(prog!, key, i);
    if (c && c.w > 0) {
      w.push([k, c]);
    }
  });
  w.sort((x, y) => y[1].w - x[1].w);
  const W = w.slice(0, 60);
  /* the words missed most: five, then the rest in their own scroll area */
  $("ltw").classList.toggle("hid", !W.length);
  $("lsxw").classList.toggle("one", !W.length);
  if (!W.length) {
    sxTab(false);
  }
  $("ltwm").textContent = w.length + " missed";
  $("dw").innerHTML = W.length ? "<div class='trk-l'></div>" : "";
  W.forEach(([k, c], wi) => {
    const r = document.createElement("div");
    r.className = "tw stg";
    r.style.setProperty("--i", wi);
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
    $("dw").querySelector(".trk-l")!.appendChild(r);
  });
  paintTrk(W.length);
  paintDkTicket();
}

/* a computer's numbers card: This line or Trickiest, one at a time (a phone shows both) */
function sxTab(tw: boolean) {
  $("lsxw").classList.toggle("tw", tw);
  if (tw) {
    trkFit();
  }
  ([["lswa", !tw], ["lswb", tw]] as const).forEach(([id, on]) => {
    const b = $(id);
    b.setAttribute("aria-selected", String(on));
    b.tabIndex = on ? 0 : -1;
  });
}
$("lswa").onclick = () => sxTab(false);
$("lswb").onclick = () => sxTab(true);
$("lsw").onkeydown = (e: KeyboardEvent) => {
  if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
    const tw = !$("lsxw").classList.contains("tw");
    sxTab(tw);
    $(tw ? "lswb" : "lswa").focus();
    e.preventDefault();
  }
};

/* show five, then open the rest in its own scroll area */

function paintTrk(n: number) {
  const l = document.querySelector<HTMLElement>("#dw .trk-l");
  if (!l) {
    return;
  }
  l.classList.toggle("has-more", n > 5);
  l.onscroll = () => trkEnd(l);
  requestAnimationFrame(trkFit);
  if (n <= 5) {
    return;
  }
  const b = document.createElement("button");
  b.type = "button";
  b.className = "ob trk-m";
  b.setAttribute("aria-expanded", "false");
  const lab = (o: boolean) => b.innerHTML = "<span>" + (o ? "Show fewer" : "Show all " + n) + "</span>" + ic("chev");
  lab(false);
  b.onclick = () => {
    const o = !l.classList.contains("all");
    l.classList.toggle("all", o);
    b.setAttribute("aria-expanded", o);
    lab(o);
    if (!o) {
      l.scrollTop = 0;
    }
  };
  l.after(b);
}
/* the list's height for five rows (and all of them), measured while it shows: on a computer it can be behind the
   Trickiest switch when painted, so the switch measures it again. On a computer the list instead fills the card to the
   ticket's height and scrolls; "end" drops its fade once the last row shows (2026-12-16) */
function trkFit() {
  const l = document.querySelector<HTMLElement>("#dw .trk-l");
  if (!l) {
    return;
  }
  const cap = ([...l.children] as HTMLElement[]).slice(0, 5).reduce((a, r) => a + r.offsetHeight, 0);
  if (!cap) {
    return;
  }
  l.style.setProperty("--cap", cap + "px");
  l.style.setProperty("--full", l.scrollHeight + "px");
  trkEnd(l);
}
function trkEnd(l: HTMLElement) {
  l.classList.toggle("end", l.scrollTop + l.clientHeight >= l.scrollHeight - 2);
}

/* where the next new word comes from. If the lessons picked on that book have none left, the next lesson that has some
   (so "Just Lesson 1" moves on to Lesson 2 once Lesson 1 is all started). */

function nextNew(d: Deck, p: Prog, mk: string): { g: string; moved: false } | { g: string; moved: true; a: string; b: string } | null {
  try {
    const mkd = LS.get("mode@" + d.id, mk);
    const m = /^[hpe]{1,3}$/.test(mkd) ? mkd : "h";
    const r = LS.get("lr_" + d.id, "").split("|");
    const a = r[0] || "";
    const b = r[1] || a;
    const inR = (g: string | undefined) => !a || !g || (g >= a && g <= b);
    const fresh = d.cards.map((c, i) => ({ c, i })).filter(x => usable(x.c, m, false) && wordOn(x.c, m, false, false) && !getRec(p, m, x.i));
    if (!fresh.length) {
      return null;
    }
    const inside = fresh.find(x => inR(x.c.g));
    if (inside) {
      return { g: inside.c.g || "", moved: false };
    }
    const gs = fresh.map(x => x.c.g).filter(Boolean).sort() as string[];
    const g = gs.find(x => x > b) || gs[0] || "";
    return { g, moved: true, a, b };
  }
  catch (e) {
    return null;
  }
}

/* how many new words Depart can take from this book: those in the stations the ride covers (the picked stations, or
   the next one when they have none left, as Depart moves on), all of them when no station is picked. The line's
   ticket counts the same way. */
function newInRide(d: Deck, p: Prog, mk: string) {
  const mkd = LS.get("mode@" + d.id, mk);
  const m = /^[hpe]{1,3}$/.test(mkd) ? mkd : "h";
  const r = LS.get("lr_" + d.id, "").split("|");
  let a = r[0] || "";
  let b = r[1] || a;
  const n = nextNew(d, p, mk);
  if (n && n.moved && n.g) {
    a = n.a === n.b ? n.g : n.a;
    b = n.g;
  }
  return d.cards.filter((c, i) => usable(c, m, false) && wordOn(c, m, false, false) && !getRec(p, m, i) && (!a || !c.g || (c.g >= a && c.g <= b))).length;
}

function nextLesson(d: Deck, p: Prog, mk: string) {
  const n = nextNew(d, p, mk);
  const ln = n && lessonName(n.g, d);
  return ln ? ", " + ln : "";
}

/* the lessons ("B1L01"...) that have reviews due in this book */

function dueGroups(d: Deck, p: Prog, mk: string) {
  const mkd = LS.get("mode@" + d.id, mk);
  const m = /^[hpe]{1,3}$/.test(mkd) ? mkd : "h";
  const now = Date.now();
  const gs = new Set<string>();
  d.cards.forEach((k, i) => {
    if (!k.g || !usable(k, m, false)) {
      return;
    }
    const c = getRec(p, m, i);
    if (c && c.d <= now) {
      gs.add(k.g);
    }
  });
  return [...gs].sort();
}

/* a short name for a set of lessons: "Lesson 1", "Lessons 1–3", "Lessons 1, 4" or "6 lessons" */

function lessonSpan(gs: (string | undefined)[], d: Deck) {
  const u = [...new Set(gs.filter((g): g is string => /^B\d+L\d+/i.test(g || "")))].sort();
  if (!u.length) {
    return "";
  }
  if (u.length === 1) {
    return lessonName(u[0], d);
  }
  const books = new Set(u.map(g => /^B(\d+)/i.exec(g)![1]));
  if (books.size > 1) {
    return u.length + " lessons";
  }
  const first = lessonName(u[0], d);
  const nums = u.map(g => +/L(\d+)/i.exec(g)![1]);
  const run = nums.every((x, i) => !i || x === nums[i - 1] + 1);
  const pre = first.replace(/Lesson \d+$/, "");
  if (run) {
    return pre + "Lessons " + nums[0] + "–" + nums[nums.length - 1];
  }
  return nums.length <= 3 ? pre + "Lessons " + nums.join(", ") : nums.length + " lessons";
}

/* ---------- the line page: header, station map, ticket, side trips, this week; options in the ⋯ menu; the ride's
   settings in the Change ride sheet ---------- */
/* round buttons, one per line, as a radio group: the six books' lines for an ACICC book, the free lines for any other deck */
const lineChoices = (d: Deck) => acicc(d) >= 0 ? OB_LINES.slice(0, BOOK_LINES).map((_, i) => i) : FREE_LINES.map((_, i) => BOOK_LINES + i);
function swatches(box: HTMLElement, cur: number, pick: (i: number) => void, lis: number[] = OB_LINES.map((_, i) => i)) {
  box.textContent = "";
  lis.forEach((i, j) => {
    const l = OB_LINES[i];
    const b = document.createElement("button");
    b.type = "button";
    b.className = "sw-c";
    b.setAttribute("role", "radio");
    b.setAttribute("aria-checked", String(i === cur));
    b.setAttribute("aria-label", l.zh + " (" + l.en + ")");
    b.tabIndex = i === cur ? 0 : -1;
    b.style.setProperty("--c", l.c);
    b.style.setProperty("--on", l.on);
    b.lang = "zh-TW";
    b.textContent = l.zi;
    b.classList.toggle("z2", l.zi.length > 1);
    b.onclick = () => pick(i);
    b.onkeydown = e => {
      const d = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
      if (d) {
        e.preventDefault();
        const k = (j + d + lis.length) % lis.length;
        pick(lis[k]);
        box.querySelectorAll<HTMLElement>(".sw-c")[k]?.focus();
      }
    };
    box.appendChild(b);
  });
}
const dkLine = () => (deck && deckLines.get(deck.id)) || 0;

function paintLineHead() {
  if (!deck) {
    return;
  }
  const li = dkLine();
  setLine($("dk"), li);
  setLine($("ride"), li);
  $("dz").textContent = OB_LINES[li].zh;
  $("de").textContent = OB_LINES[li].en;
  ziSet($("dsq"), li);
  $("dt").textContent = prettyDeck(deck.name);
  const ls = lineStamps(deck, prog!);
  const got = stampsGot();
  $("dsb").textContent = (ls.length ? ls.filter(o => stamped(o, got)).length + " of " + ls.length + " stamps · " : "") + deck.cards.length + " words";
  swatches($("dcol"), li, i => {
    LS.set("line@" + deck!.id, String(i));
    // another free line: the deck's stations are worked out again from its first station
    LS.set("route@" + deck!.id, "null");
    deckLines.set(deck!.id, acicc(deck!) >= 0 ? i : lineOf(deck!, allDecks.length ? allDecks : [deck!]));
    paintLineHead();
    paintDkTicket();
  }, lineChoices(deck));
}

/** a ticket's band and its two sides, from pv to z: the line page's, and the one setting up shows (obTicket, shell.ts).
    run: from the first of a picked run of stations to its last; one: a picked station; next: the next one */
function tkFace(tk: HTMLElement, li: number, pv: MetroStop | null, z: MetroStop | null, kind: "run" | "one" | "next") {
  const q = <E extends HTMLElement = HTMLElement>(c: string) => tk.querySelector<E>(c)!;
  const run = kind === "run";
  /* the band: the line's square and where it's headed */
  const sg = q(".tk-t");
  sg.innerHTML = '<span class="td-sq" role="img"></span><span class="tk-to2"></span>';
  ziSet(sg.querySelector(".td-sq")!, li);
  sg.querySelector(".td-sq")!.setAttribute("aria-label", OB_LINES[li].zh);
  if (z) {
    const to = sg.querySelector(".tk-to2")!;
    to.innerHTML = '<span lang="zh-TW">往</span> ';
    to.append(z.to.en.split("/")[0]);
  }
  q(".tk-kd").innerHTML = run ? '<span lang="zh-TW">乘車</span> Ride' : '<span lang="zh-TW">單程票</span> Single';
  /* From: the station before, or the first of a picked run */
  const fr = q(".tk-from");
  fr.textContent = "";
  if (pv) {
    fr.innerHTML = '<span class="tk-k"><span lang="zh-TW">起</span> From</span><b lang="zh-TW"></b><span class="tk-e">' + stopTag(pv) + "<span></span></span>";
    const b = fr.querySelector("b")!;
    b.textContent = pv.zh;
    b.style.setProperty("--sz", stopSize(pv.zh));
    b.style.setProperty("--n", nameW(pv.zh));
    fr.querySelector(".tk-e>span:last-child")!.textContent = pv.en;
  }
  tk.classList.toggle("no-from", !pv);
  tk.classList.toggle("tk-rt", run);
  q(".tk-kt").classList.toggle("hid", !run);
  q(".tk-to .tk-k").innerHTML = run ? '<span lang="zh-TW">迄</span> To' : kind === "one" ? '<span lang="zh-TW">乘車</span> Your ride' : '<span lang="zh-TW">下一站</span> Next<span class="tk-kx"> station</span>';
  const kt = q(".tk-tt");
  kt.textContent = z ? z.zh : "";
  kt.lang = z ? "zh-TW" : "";
  kt.style.setProperty("--sz", z ? stopSize(z.zh) : "1");
  kt.style.setProperty("--n", z ? nameW(z.zh) : "4");
  const en = q(".tk-to .tk-e");
  en.innerHTML = z ? stopTag(z, "") + "<span></span>" : "";
  if (z) {
    en.lastElementChild!.textContent = z.en;
  }
}

/* the ticket for this line (2026-12-15): the two-sided ticket A. The next station (or the one picked) from the
   station before it; a picked run of stations from its first to its last; the lesson, the words and the minutes */
function paintDkTicket() {
  if (!deck || !prog) {
    return;
  }
  const li = dkLine();
  const m = modeKey();
  const sent = isSent();
  const s = stats(deck, prog, m, (sent ? "s:" : "") + m, sent);
  const o = [...$("lf").options].map(x => x.value);
  const one = !!lr && lr[0] === lr[1];
  const g = one ? lr![0] : o.length ? curLesson(o) : "";
  const many = !!lr && !one;
  const gs = deckGroups(deck);
  const sp = many ? null : deckStop(deck, g);
  const a = many ? deckStop(deck, lr![0]) : null;
  const b = many ? deckStop(deck, lr![1]) : null;
  const two = !!a && !!b;
  const k = gs.indexOf(g);
  const pv = two ? a : sp && k > 0 ? deckStop(deck, gs[k - 1]) : null;
  const z = two ? b : sp;
  tkFace($("dktx"), li, pv, z, two ? "run" : one ? "one" : "next");
  $("dkkn").textContent = two ? (gs.indexOf(lr![1]) - gs.indexOf(lr![0]) + 1) + " stations" : "";
  if (!z) {
    $("dksg").querySelector(".tk-to2")!.textContent = prettyDeck(deck.name);
    $("dkt").textContent = many ? $("lrs").textContent.split(" · ")[0] : lessonName(g, deck).replace(/^Book \d+ · /, "") || prettyDeck(deck.name);
  }
  /* the lesson: its number on the label, its title under it; a run says how many stations */
  const num = lessonNum(g);
  $("dklk").textContent = two ? "Stations" : sp ? "Lesson " + sp.no : num ? "Lesson " + num : "Lesson";
  $("dkl").textContent = two ? $("lrs").textContent.split(" · ")[0] : sp ? sp.title || "" : "";
  $("dkl").lang = sp ? "zh-TW" : "";
  $("dklw").classList.toggle("hid", !$("dkl").textContent);
  const cap = newCap();
  const left = cap ? Math.max(0, cap - newCount()) : 1e9;
  const nw = $("ln").checked && !sent ? Math.min(+$("nn").value || 0, s.n, left) : 0;
  const rev = Math.min(s.due, +$("n").value || 20);
  const ws = $("dks");
  ws.textContent = rev || nw ? [rev ? rev + " to review" : "", nw ? nw + " new" : ""].filter(Boolean).join(" · ") : "Ride ahead";
  ws.title = rev || nw ? "" : "Nothing due here: ride ahead to review early";
  const mins = rev || nw ? rideMin(rev, nw) : 0;
  $("dkm").innerHTML = mins ? "<b>" + mins + "</b><small>min</small>" : "";
  /* Depart names the station the ride goes to */
  departText($("start"), z ? z.zh : "");
}

/* ⋯: line colour, rename, reset, delete, all settings */
function dmenu(open?: boolean) {
  const m = $("dmenu");
  const o = open ?? m.classList.contains("hid");
  m.classList.toggle("hid", !o);
  $("dmo").setAttribute("aria-expanded", String(o));
  if (o) {
    m.querySelector<HTMLElement>('.sw-c[aria-checked="true"]')?.focus();
  }
}
$("dmo").onclick = e => {
  e.stopPropagation();
  dmenu();
};
document.addEventListener("click", e => {
  if (!$("dmenu").classList.contains("hid") && !$("dmenu").contains(e.target as Node)) {
    dmenu(false);
  }
});
$("dmenu").addEventListener("click", e => {
  if ((e.target as Element).closest(".dm-i")) {
    dmenu(false);
  }
});

/* Change ride: what you type, which stations, how long, how many new words */
function paintRideLen() {
  const n = +$("n").value;
  $("rdlen").querySelectorAll<HTMLElement>("button").forEach(b => b.setAttribute("aria-checked", String(+b.dataset.n! === n)));
}
function openRide() {
  const r = $("ride");
  if (!r.classList.contains("hid") || !deck) {
    return;
  }
  dmenu(false);
  paintRideLen();
  r.className = "sheet ride";
  sfx("sopen");
  document.documentElement.classList.add("noscroll");
  setTimeout(() => $("rdx").focus(), 60);
  guideModes();
}
function closeRide(now?: boolean) {
  const r = $("ride");
  if (r.classList.contains("hid")) {
    return;
  }
  document.documentElement.classList.remove("noscroll");
  const end = () => {
    r.className = "sheet ride hid";
    paintDkTicket();
  };
  if (now) {
    end();
    return;
  }
  r.classList.add("out");
  sfx("sclose");
  setTimeout(() => {
    end();
    $("dcr").focus();
  }, 220);
}
const rideOpen = () => !$("ride").classList.contains("hid");
$("dcr").onclick = () => openRide();
$("rdx").onclick = () => closeRide();
dragClose($("ride"), () => closeRide());
$("ride").addEventListener("click", e => {
  if ((e.target as Element).id === "ride") {
    closeRide();
  }
});
document.addEventListener("keydown", e => {
  if (e.key !== "Escape" || !$("dlg").classList.contains("hid")) {
    return;
  }
  if (rideOpen()) {
    e.preventDefault();
    closeRide();
  } else if (!$("dmenu").classList.contains("hid")) {
    dmenu(false);
    $("dmo").focus();
  }
});
$("rdlen").querySelectorAll<HTMLElement>("button").forEach(b => b.onclick = () => {
  $("n").value = b.dataset.n!;
  syncSt();
  bookSet("n", b.dataset.n!);
  paintRideLen();
});
(["nm", "np"] as const).forEach(id => $(id).addEventListener("click", paintRideLen));
$("rdrst").onclick = () => {
  setModeChecks("h");
  bookSet("mode", "h");
  $("n").value = "20";
  $("nn").value = "10";
  bookSet("n", "20");
  bookSet("nn", "10");
  syncSt();
  if (!$("lrow").classList.contains("hid")) {
    $("lqa").click();
  } else {
    renderDeck();
  }
  paintRideLen();
  toast("Ride reset: hanzi, all stations, 20 words, 10 new");
};
$("rdgo").onclick = () => {
  closeRide(true);
  start();
};
$("lstb").onclick = () => openBook(deck && deck.name);

/* ---------- import: name the line and pick its line, then the new line ---------- */
let imCol = 0;
let imTouched = false;
/* the decks already here, and the new one's lesson count, for the line picker */
let imDs: Deck[] = [];
let imLessons = 0;
let imAll = false;
/* an ACICC book from More books keeps its book's line, and its colour can be picked; a file you import yourself rides a
   free line whatever it's called (the Taipei Metro is the app's own books') (MT6-Import) */
const imFree = () => !ghInst || acicc({ name: $("dn").value, src: $("dn").value } as Deck) < 0;
function paintImCol() {
  const free = imFree();
  $("imcol").classList.toggle("hid", free);
  $("impick").classList.toggle("hid", !free);
  $("imlh").textContent = free ? "Line name" : "Line name and colour";
  if (free && !isFree(imCol)) {
    imCol = freeOrder(imDs, "")[0];
  }
  if (!free && isFree(imCol)) {
    imCol = 0;
  }
  if (free) {
    paintImPick();
  } else {
    swatches($("imcol"), imCol, i => {
      imCol = i;
      imTouched = true;
      paintImCol();
    }, OB_LINES.slice(0, BOOK_LINES).map((_, i) => i));
  }
  setLine($("imp"), imCol);
  ziSet($("imz"), imCol);
}
/* the free lines, the suggested one first: the first three, and the rest behind "N more lines"; then how the lessons
   map onto the line picked */
function paintImPick() {
  const order = freeOrder(imDs, "");
  const taken = linesTaken(imDs, "");
  const sug = order[0];
  const lis = order.filter(x => !taken.has(x));
  const list = lis.length ? lis : order;
  const shown = imAll ? list : list.slice(0, 3);
  if (!shown.includes(imCol)) {
    shown.push(imCol);
  }
  const box = $("impl");
  box.textContent = "";
  shown.forEach(li => {
    const l = OB_LINES[li];
    const r = document.createElement("label");
    r.className = "imo";
    r.style.setProperty("--c", l.c);
    r.style.setProperty("--on", l.on);
    r.innerHTML = '<input type="radio" name="imo"><span class="imo-r" aria-hidden="true"></span><span class="imo-bd" aria-hidden="true" lang="zh-TW"></span><span class="imo-t"><b><span lang="zh-TW"></span></b><small></small></span>';
    ziSet(r.querySelector(".imo-bd")!, li);
    r.querySelector("b span")!.textContent = l.zh;
    if (li === sug) {
      const s = document.createElement("em");
      s.className = "imo-sg";
      s.textContent = "Suggested";
      r.querySelector("b")!.append(" ", s);
    }
    r.querySelector("small")!.textContent = l.en + " · " + lineStations(li).length + " stations" + (taken.has(li) ? " · another deck rides it" : "");
    const inp = r.querySelector("input")!;
    inp.value = String(li);
    inp.checked = li === imCol;
    inp.onchange = () => {
      imCol = li;
      imTouched = true;
      paintImCol();
      box.querySelector<HTMLElement>("input:checked")?.focus();
    };
    box.appendChild(r);
  });
  const more = list.length - 3;
  $("immore").classList.toggle("hid", imAll || more <= 0);
  $("immore").textContent = more + " more line" + (more === 1 ? "" : "s");
  $("immore").onclick = () => {
    imAll = true;
    paintImPick();
    box.querySelectorAll<HTMLElement>("input")[3]?.focus();
  };
  paintImStations();
}
/* "Your 10 lessons become": the first stations of the route, with where a long deck carries on */
function paintImStations() {
  const n = imLessons;
  $("imsh").textContent = n ? "Your " + n + " lesson" + (n === 1 ? "" : "s") + " become" : "Your lessons become";
  const ol = $("imst");
  ol.textContent = "";
  ol.style.setProperty("--ln", OB_LINES[imCol].c);
  const hops = planRoute(Math.max(n, 1), imCol, imDs, "");
  const show = n ? hops.slice(0, 5) : hops.slice(0, 1);
  show.forEach((h, k) => {
    const sp = freeStop(h[0], h[1], k + 1)!;
    const li = document.createElement("li");
    li.innerHTML = stopTag(sp) + '<span class="st-nm"></span><small></small>';
    stopName(li.querySelector(".st-nm")!, sp, "");
    li.querySelector("small")!.textContent = n ? "Lesson " + (k + 1) : "Lesson 1";
    ol.appendChild(li);
  });
  const foot = document.createElement("li");
  foot.className = "imst-f";
  const on = lineStations(imCol).length;
  const over = hops.find(h => h[0] !== imCol);
  if (!n) {
    foot.textContent = "Your deck has no lesson tags, so it rides as one line without stations.";
    ol.textContent = "";
  } else if (over) {
    const k = hops.indexOf(over) + 1;
    foot.textContent = "Lessons " + k + "–" + Math.min(n, hops.length) + " carry on onto " + OB_LINES[over[0]].zh + ".";
    foot.lang = "zh-TW";
  } else if (n > 5) {
    foot.textContent = "and " + (n - 5) + " more station" + (n - 5 === 1 ? "" : "s") + ", in line order";
  } else {
    foot.textContent = on - n + " station" + (on - n === 1 ? "" : "s") + " left on the line for later lessons";
  }
  if (n > hops.length) {
    foot.textContent += " Lessons " + (hops.length + 1) + "–" + n + " have no station yet.";
  }
  ol.appendChild(foot);
}
/* the file is read: show what was found, with the line it would ride */
async function imPrep() {
  imDs = await dbAll("decks");
  const nm = $("dn").value;
  const nd = { id: "d" + Date.now(), name: nm, src: nm, cards: [] } as unknown as Deck;
  imAll = false;
  imCol = acicc(nd) >= 0 ? acicc(nd) : freeOrder(imDs, "")[0];
  imTouched = false;
  $("impk").classList.add("hid");
  $("grpw").classList.toggle("hid", $("grp").options.length < 2);
  imCount();
  paintImCol();
}
function imCount() {
  const g = groups[+$("grp").value];
  if (!g) {
    return;
  }
  const [a, b, c, gi] = (["fh", "fp", "fe", "fg"] as const).map(id => +$(id).value);
  const ok = g.rows.filter(r => r[a] && (r[b] || r[c]));
  const st = gi >= 0 ? new Set(ok.map(r => lessonOf(r[gi])).filter(Boolean)).size : 0;
  const w = ok.length + " word" + (ok.length === 1 ? "" : "s");
  $("imn").textContent = $("dn").value || "My deck";
  $("imc").textContent = w + (st ? ", " + st + " station" + (st === 1 ? "" : "s") : "");
  $("save").textContent = "Import " + w;
  if (st !== imLessons) {
    imLessons = st;
    if (!$("impick").classList.contains("hid")) {
      paintImStations();
    }
  }
}
/* Enter in the name imports, as the button under it does */
$("dn").addEventListener("keydown", e => {
  if (e.key === "Enter" && !e.isComposing && !e.repeat) {
    e.preventDefault();
    $("save").click();
  }
});
$("dn").addEventListener("input", () => {
  imCount();
  // only a More books install takes a book's colours; anything else stays on the free lines
  if (imFree() !== !$("impick").classList.contains("hid")) {
    paintImCol();
  }
});
(["fg", "grp"] as const).forEach(id => $(id).addEventListener("change", imCount));
/* saved from Import a deck: the new line, ready to ride */
function impDone(d: Deck, upd: boolean) {
  if (!upd || imTouched) {
    LS.set("line@" + d.id, String(imCol));
    // a new line for an updated deck: its stations are worked out again from that line's first station
    LS.set("route@" + d.id, "null");
  }
  const ds = [...imDs.filter(x => x.id !== d.id), d];
  const li = upd && !imTouched ? deckLines.get(d.id) ?? lineOf(d, ds) : acicc(d) >= 0 ? imCol : lineOf(d, ds);
  deckLines.set(d.id, li);
  setLine($("imp"), li);
  $("impk").classList.add("hid");
  $("map").classList.add("hid");
  const st = lineStamps(d, { c: {} }).length;
  $("imdp").textContent = d.cards.length + " word" + (d.cards.length === 1 ? "" : "s") + (st ? ", " + st + " station" + (st === 1 ? "" : "s") : "") + (upd ? ". Your progress is kept." : ".");
  const k = Math.max(1, Math.min(st, 6));
  $("imrt").innerHTML = '<span class="imz" lang="zh-TW"></span>' + '<i></i><span class="d"></span>'.repeat(k);
  ziSet($("imrt").querySelector(".imz")!, li);
  $("imrt").querySelector(".d")!.classList.add("c");
  const g1 = deckGroups(d)[0];
  const s1 = g1 ? deckStop(d, g1) : null;
  $("imdl").textContent = OB_LINES[li].zh + ", " + prettyDeck(d.name) + (s1 ? ": " + s1.zh + " " + s1.code + " next" : st ? ": station 01 next" : "");
  $("imdone").classList.remove("hid");
  $("imgo").onclick = async () => {
    await openDeck(d.id);
    start();
  };
  $("imhm").onclick = () => home();
  setTimeout(() => $("imgo").focus(), 60);
}
