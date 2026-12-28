/* LearnTW · Home screen, calendar and the deck screen */

/* ---------- activity calendar: month view, with a whole-year view ---------- */
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WD = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const ZM = ["一月", "二月", "三月", "四月", "五月", "六月", "七月", "八月", "九月", "十月", "十一月", "十二月"];
const pad2 = (n: number) => String(n).padStart(2, "0");
const dkey = (y: number, mo: number, d: number) => y + "-" + pad2(mo + 1) + "-" + pad2(d);
/** the calendar's state: year, month, v the view ("m" month, "y" year), sel the day tapped */
interface CalState {
  y: number;
  m: number;
  v: "m" | "y";
  sel: string | null;
}
let cal: CalState = { y: new Date().getFullYear(), m: new Date().getMonth(), v: "m", sel: null };

/** a day against the goal: today, still to come, goal met, some answers, none */
const dayRun = (k: string, tk: string, n: number, g: number) => k === tk ? "now" : k > tk ? "fut" : n >= g ? "met" : n ? "lo" : "off";

/** the month's lights over its words (led.ts): the title, the weekdays, the days and the line under them. A day is a lit
    block when the goal was met, a frame for a few answers, dim for none; today is red */
function ledCal() {
  const el = $("hm");
  el.querySelectorAll(".led-c").forEach(c => c.remove());
  const over = (q: string, draw: (x: CanvasRenderingContext2D, W: number, H: number) => void) => {
    const e = el.querySelector<HTMLElement>(q);
    if (e && e.clientWidth) {
      e.append(led(e.clientWidth, e.clientHeight, 2, draw));
    }
  };
  over(".cal-t", (x, W, H) => {
    const y = Math.round(H / 2) + 5;
    const e = ledText(x, cal.v === "y" ? cal.y + "年" : ZM[cal.m], 0, y, 14);
    if (cal.v === "m") {
      const long = MONTHS[cal.m] + " " + cal.y;
      ledText(x, e + 5 + ledWide(x, long, 11) <= W ? long : MONTHS[cal.m].slice(0, 3) + " " + cal.y, e + 5, y - 1, 11);
    }
  });
  over(".cal-w", (x, W, H) => {
    x.textAlign = "center";
    [..."一二三四五六日"].forEach((z, i) => ledText(x, z, Math.round((i + .5) * W / 7), Math.round(H / 2) + 4, 11, LED.low));
  });
  over(".cal-g", (x, W, H) => {
    const ds = [...el.querySelectorAll<HTMLElement>(".cd")];
    const h = H / (ds.length / 7);
    ds.forEach((b, i) => {
      const has = (c: string) => b.classList.contains(c);
      if (has("adj")) {
        return;
      }
      const X = Math.round((i % 7 + .5) * W / 7);
      const Y = Math.round((Math.floor(i / 7) + .5) * h);
      const col = has("now") ? LED.red : has("on") ? LED.on : LED.low;
      x.fillStyle = col;
      if (has("on")) {
        x.fillRect(X - 9, Y - 7, 18, 15);
        if (!has("met")) {
          x.clearRect(X - 8, Y - 6, 16, 13);
        }
      }
      ledNum(x, +b.textContent!, X, Y - 3, has("met") ? LED.board : col);
    });
  });
  over(".cal-s", (x, W, H) => {
    const s = el.querySelector(".cal-s span")!.textContent!;
    const px = Math.max(8, Math.min(11, Math.floor(11 * W / ledWide(x, s, 11))));
    x.textAlign = "center";
    ledText(x, s, Math.round(W / 2), Math.round(H / 2) + 4, px);
  });
}
/* again when its box changes size, and once the fonts are in */
{
  let w = 0;
  new ResizeObserver(() => requestAnimationFrame(() => {
    if ($("hm").clientWidth !== w) {
      w = $("hm").clientWidth;
      ledCal();
    }
  })).observe($("hm"));
  document.fonts.addEventListener("loadingdone", () => ledCal());
}

/* the month on Home: which days you studied, nothing more; a tap on a day tells its answers */
function paintCal(L: Record<string, LogDay>, goal: number, dir?: number) {
  const el = $("hm");
  el.textContent = "";
  const now = new Date();
  const tk = dkey(now.getFullYear(), now.getMonth(), now.getDate());
  const g = Math.max(1, goal);
  const shade = (n: number) => {
    if (!n) {
      return "";
    }
    const a = Math.min(1, .2 + .8 * n / g);
    return "background:color-mix(in srgb,var(--ac) " + Math.round(a * 100) + "%,var(--card));";
  };
  const info = (k: string): { n: number; ok?: number } => L[k] || { n: 0, ok: 0 };
  const off = (y: number, mo: number) => (new Date(y, mo, 1).getDay() + 6) % 7;
  const dim = (y: number, mo: number) => new Date(y, mo + 1, 0).getDate();
  const sum = (y: number, mo?: number) => {
    let n = 0;
    let ok = 0;
    let days = 0;
    for (let q = mo == null ? 0 : mo; q < (mo == null ? 12 : mo + 1); q++) {
      for (let d = 1; d <= dim(y, q); d++) {
        const r = info(dkey(y, q, d));
        if (r.n) {
          n += r.n;
          ok += r.ok || 0;
          days++;
        }
      }
    }
    return { n, ok, days };
  };
  const nav = (t: string, lab: string, fn: () => void) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "cal-n";
    b.textContent = t;
    b.setAttribute("aria-label", lab);
    b.onclick = fn;
    return b;
  };
  const step = (d: number) => {
    if (cal.v === "y") {
      cal.y += d;
    } else {
      cal.m += d;
      if (cal.m < 0) {
        cal.m = 11;
        cal.y--;
      }
      if (cal.m > 11) {
        cal.m = 0;
        cal.y++;
      }
    }
    cal.sel = null;
    paintCal(L, goal, d);
  };
  const top = document.createElement("div");
  top.className = "cal-x";
  const topIn = document.createElement("div");
  top.appendChild(topIn);
  const hd = document.createElement("div");
  hd.className = "cal-h";
  const tt = document.createElement("button");
  tt.type = "button";
  tt.className = "cal-t";
  tt.innerHTML = cal.v === "y" ? '<span class="zh" lang="zh-TW">' + cal.y + "年</span> " + cal.y : '<span class="zh" lang="zh-TW">' + ZM[cal.m] + "</span> " + MONTHS[cal.m] + " " + cal.y;
  tt.title = cal.v === "y" ? "Back to the month" : "Show the whole year";
  tt.onclick = () => {
    cal.v = cal.v === "y" ? "m" : "y";
    cal.sel = null;
    paintCal(L, goal, 0);
  };
  hd.append(tt);
  const isNow = cal.y === now.getFullYear() && (cal.v === "y" || cal.m === now.getMonth());
  if (!isNow) {
    const td = document.createElement("button");
    td.type = "button";
    td.className = "cal-td";
    td.textContent = "Today";
    td.onclick = () => {
      const d = (cal.y * 12 + cal.m) < (now.getFullYear() * 12 + now.getMonth()) ? 1 : -1;
      cal.y = now.getFullYear();
      cal.m = now.getMonth();
      cal.v = "m";
      cal.sel = null;
      paintCal(L, goal, d);
    };
    hd.append(td);
  }
  hd.append(nav("‹", cal.v === "y" ? "Previous year" : "Previous month", () => step(-1)), nav("›", cal.v === "y" ? "Next year" : "Next month", () => step(1)));
  topIn.appendChild(hd);
  el.appendChild(top);
  const bot = document.createElement("div");
  bot.className = "cal-x";
  const sm = document.createElement("div");
  sm.className = "cal-s";
  bot.appendChild(sm);
  const say = (s: string) => {
    const e = document.createElement("span");
    e.textContent = s;
    sm.replaceChildren(e);
  };
  if (cal.v === "y") {
    const grid = document.createElement("div");
    grid.className = "cal-y" + (dir ? " slide" + (dir > 0 ? "r" : "l") : "");
    for (let q = 0; q < 12; q++) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "cal-m" + (cal.y === now.getFullYear() && q === now.getMonth() ? " cur" : "");
      b.setAttribute("aria-label", MONTHS[q] + " " + cal.y);
      const t = document.createElement("b");
      t.innerHTML = '<span class="zh" lang="zh-TW">' + ZM[q] + "</span> " + MONTHS[q].slice(0, 3);
      const mg = document.createElement("div");
      mg.className = "mg";
      let h = "";
      for (let z = 0; z < off(cal.y, q); z++) {
        h += '<i class="z"></i>';
      }
      for (let d = 1; d <= dim(cal.y, q); d++) {
        const k = dkey(cal.y, q, d);
        h += '<i class="' + (k === tk ? "now" : "") + '" style="' + shade(info(k).n) + '"></i>';
      }
      mg.innerHTML = h;
      b.append(t, mg);
      b.onclick = () => {
        cal.m = q;
        cal.v = "m";
        cal.sel = null;
        paintCal(L, goal, 0);
      };
      grid.append(b);
    }
    el.append(grid);
    const t = sum(cal.y);
    say(t.days + (t.days === 1 ? " day" : " days") + " studied in " + cal.y);
    el.append(bot);
    ledCal();
    return;
  }
  const w = document.createElement("div");
  w.className = "cal-w";
  WD.forEach((x, i) => {
    const s2 = document.createElement("span");
    s2.innerHTML = '<span class="zh" lang="zh-TW">' + "一二三四五六日"[i] + "</span>";
    s2.setAttribute("aria-label", x);
    w.append(s2);
  });
  el.append(w);
  /* whole weeks, Monday first, with the neighbouring months' days in pencil so the current week is always complete */
  const first = new Date(cal.y, cal.m, 1, 12);
  const start = new Date(first.getTime() - off(cal.y, cal.m) * DAY);
  const cells: Date[] = [];
  for (let k = 0;; k++) {
    const d = new Date(start.getTime() + k * DAY);
    if (k % 7 === 0 && k > 0 && (d.getMonth() !== cal.m)) {
      break;
    }
    cells.push(d);
  }
  const gr = document.createElement("div");
  gr.className = "cal-g" + (dir ? " slide" + (dir > 0 ? "r" : "l") : "");
  cells.forEach(dt => {
    const k = dkey(dt.getFullYear(), dt.getMonth(), dt.getDate());
    const r = info(k);
    const adj = dt.getMonth() !== cal.m;
    const b = document.createElement("button");
    b.type = "button";
    const d = dt.getDate();
    const run = dayRun(k, tk, r.n, g);
    b.className = "cd " + run + (r.n ? " on" : "") + (run === "now" && r.n >= g ? " met" : "") + (adj ? " adj" : "") + (k === cal.sel ? " sel" : "");
    b.innerHTML = '<span class="dn">' + d + "</span>";
    b.setAttribute("aria-label", k + ": " + r.n + " answers");
    if (adj) {
      b.tabIndex = -1;
    }
    b.onclick = () => {
      if (adj) {
        return;
      }
      cal.sel = cal.sel === k ? null : k;
      paintCal(L, goal, 0);
    };
    gr.append(b);
  });
  el.append(gr);
  if (cal.sel) {
    const r = info(cal.sel);
    const dt = new Date(cal.sel + "T12:00:00");
    say(dt.toLocaleDateString("en", { month: "short", day: "numeric" }) + " · " + (r.n ? r.n + " answered · " + pct(r.ok || 0, r.n) + " correct" : "no practice"));
  } else {
    const t = sum(cal.y, cal.m);
    say(t.n ? t.days + (t.days === 1 ? " day" : " days") + " studied this month" : "No days studied this month");
  }
  el.append(bot);
  ledCal();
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

/** your card: your name, the line you ride, how far you are */
function paintCard(li: number, d: Deck, days: number, got: number, all: number) {
  const u = clUser();
  const nm = (u && (u.name || u.nickname)) || "";
  $("idn").replaceChildren(...(nm ? zhRuns(nm) : [zhSpan("乘客"), " Passenger"]));
  $("idl").textContent = OB_LINES[li].zh;
  $("idf").replaceChildren(...([[acicc(d) >= 0 ? "Book " + (acicc(d) + 1) : prettyDeck(d.name), "Level"], [plural(days, "day"), "Streak"], [got + " / " + all, "Stamps"]]).map(([v, l]) => {
    const x = document.createElement("div");
    x.innerHTML = "<dt></dt><dd></dd>";
    x.firstElementChild!.textContent = l;
    x.lastElementChild!.textContent = v;
    return x;
  }));
  $("idc").classList.remove("hid");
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
/* Home, or with to "trip" the Trip tab: both are drawn together, they share the list of books */
async function home(to?: "trip") {
  show_(to === "trip" ? "trip" : "home");
  updSync();
  lr = null;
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
  paintCal(m, goal);
  $("hm").classList.toggle("hid", !ds.length);
  $("decks").innerHTML = "";
  const dueList: { id: string; due: number }[] = [];
  const newN: Record<string, number> = {};
  /* stamps, over every station of the six books and of your own decks, as the Stamps tab counts them */
  let nSt = 0;
  let nAll = METRO_BOOKS.reduce((a, _, i) => a + lineStops(i).length, 0);
  setTimeout(() => {
    if (!ghInst) {
      void ghNewDecks();
    }
  }, 50);
  const P = new Map((await Promise.all(ds.map(d => dbGet("prog", d.id)))).map((x, i) => [ds[i].id, x || { id: ds[i].id, c: {} }]));
  const pre = { m, ds, P };
  const gotS = stampsGot();
  const mapL = new Map<number, MapLine>();
  const lastId = LS.get("lastDeck", "");
  /* the line of the next lesson of the deck ridden last */
  let nextLine = -1;
  // new words still allowed today (the daily cap), for "5 new today" under a line you've started
  const capT = newCap();
  const leftT = capT ? Math.max(0, capT - newCount()) : 0;
  for (const d of ds) {
    const mkd = LS.get("mode@" + d.id, mk);
    const p = P.get(d.id)!;
    const s = stats(d, p, /^[hpe]{1,3}$/.test(mkd) ? mkd : "h");
    if (s.due > 0) {
      dueList.push({ id: d.id, due: s.due });
    }
    newN[d.id] = s.n;
    /* a line in the list: its badge, line name, book and the line in English, how far along (stamps, or words mastered
       when the deck has no lessons) */
    const li = deckLines.get(d.id) ?? 0;
    // a book moved to another line's colour keeps only its lessons there
    const ls: (Stamp & { g: string })[] = acicc(d) === li ? lineStamps(d, p) : lessonStamps(d, p);
    const dn = ls.filter(o => stamped(o, gotS)).length;
    const mine = lineStamps(d, p);
    nSt += mine.filter(o => stamped(o, gotS)).length;
    nAll += acicc(d) < 0 ? mine.length : 0;
    const n0 = ls.length ? dn : s.m;
    const n1 = ls.length ? ls.length : s.tot || 0;
    const el = document.createElement("div");
    el.className = "deck";
    el.tabIndex = 0;
    el.setAttribute("role", "button");
    el.innerHTML = '<span class="ln-bd" aria-hidden="true"></span><div class="nm"><b><span lang="zh-TW"></span> <small></small></b><span class="ln-bar" aria-hidden="true"><i></i></span><span class="due"></span></div><span class="ln-n"></span><span class="dk-op" title="Line page">' + ic("chev") + "</span>";
    const l = OB_LINES[li];
    const bd = el.querySelector<HTMLElement>(".ln-bd")!;
    ziSet(bd, li);
    bd.style.setProperty("--c", l.c);
    bd.style.setProperty("--on", l.on);
    el.querySelector("b span")!.textContent = l.zh;
    el.querySelector("b small")!.textContent = acicc(d) >= 0 ? "Book " + (acicc(d) + 1) : prettyDeck(d.name);
    el.querySelector<HTMLElement>(".ln-bar i")!.style.cssText = "width:" + (n1 ? 100 * n0 / n1 : 0) + "%;background:" + l.c;
    /* compact T1: "12 due · 5 new today" on a line you've started, "657 new · not started" on one you haven't */
    const begun = Object.keys(p.c || {}).length > 0;
    el.querySelector(".due")!.innerHTML = (s.due ? "<em>" + s.due + " due</em> · " : "") + (!begun ? s.n + " new · not started" : capT ? Math.min(s.n, leftT) + " new today" : s.n + " new");
    const nn = el.querySelector<HTMLElement>(".ln-n")!;
    nn.innerHTML = n0 + "<span>/" + n1 + "</span>";
    nn.classList.toggle("z", !n0);
    el.setAttribute("aria-label", l.en + ", " + prettyDeck(d.name) + ": " + (ls.length ? dn + " of " + ls.length + " stations stamped" : s.m + " of " + n1 + " words mastered") + (s.due ? ", " + s.due + " due" : "") + ", " + s.n + " new");
    /* a tap shows the book's line on the map with its card (Y1, 2026-12-16); the chevron, or a book with no stations on
       the map, opens the line page */
    el.dataset.id = d.id;
    el.onkeydown = e => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        if (!showDeckLine(d.id)) {
          void openDeck(d.id);
        }
      }
    };
    el.classList.add("stg");
    el.style.setProperty("--i", $("decks").children.length);
    el.onclick = e => {
      if ((e.target as Element).closest(".dk-op") || !showDeckLine(d.id)) {
        void openDeck(d.id);
      }
    };
    $("decks").appendChild(el);
    /* the map: each lesson at its station, by line (a long deck's carry on onto the next free line); one deck per
       line, the one ridden last when two share it */
    const byLine = new Map<number, MapLine["les"]>();
    const r = deckRoute(d);
    const gs = r ? deckGroups(d) : [];
    ls.forEach((o, i) => {
      const h: Hop | undefined = o.code ? [li, stopAtCode(li, o.code)!.id] : r ? r[gs.indexOf(o.g)] : METRO_BOOKS[li] && METRO_BOOKS[li].stations[i] ? [li, METRO_BOOKS[li].stations[i]] : undefined;
      if (!h) {
        return;
      }
      const n = r ? gs.indexOf(o.g) + 1 : o.code ? o.num || 0 : i + 1;
      const x: MapStop = { g: o.g, words: o.prog?.n || 0, ok: stamped(o, gotS), sid: h[1], n, title: r || !n ? "" : METRO_BOOKS[li].titles[n - 1] || "", code: o.code, plan: o.plan };
      byLine.set(h[0], [...(byLine.get(h[0]) || []), x]);
      if (d.id === lastId && x.g && !x.ok && nextLine < 0) {
        nextLine = h[0];
      }
    });
    byLine.forEach((les, k) => {
      if (!mapL.has(k) || d.id === lastId) {
        let at = les.findIndex(x => x.g && !x.ok);
        if (at < 0) {
          at = les.findIndex(x => x.plan?.k !== "side" && !x.ok);
        }
        mapL.set(k, { li: k, id: d.id, name: prettyDeck(d.name), les, at: at < 0 ? les.length - 1 : at });
      }
    });
  }
  $("decks").classList.toggle("ln-list", ds.length > 0);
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
  const leftNew = cap ? Math.max(0, cap - newCount()) : 1e9;
  const last = ds.find(d => d.id === lastId && newN[d.id] > 0) || ds.find(d => newN[d.id] > 0);
  chain = [];
  ride = null;
  $("today").textContent = "";
  /* no book yet: one column, so the welcome sits in the middle of a computer's screen */
  $("td").classList.toggle("td-0", !ds.length);
  if (!ds.length) {
    (["idc", "tkln", "tdl", "allbtn", "tdwd", "tdmp"] as const).forEach(id => $(id).classList.add("hid"));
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
    paintCard(li, rideD, sk, nSt, nAll);
    paintWord(rideD, P.get(rideD.id)!);
    return li;
  };
  paint();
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
  $("tdmp").classList.remove("hid");
  /* trip.js may not have run yet on the first paint: its size watcher draws the map then */
  if (typeof paintWhere === "function") {
    paintWhere();
  }
  if (!over) {
    guideTicket();
    return;
  }
  /* all done: the last stamp earned, when the next train is, and the way on for anyone who wants more */
  const got = stampsGot();
  const lst = lessonStamps(rideD, P.get(rideD.id)!).filter(o => stamped(o, got)).pop();
  const tom = dueTom(ds, P);
  const more = r.stops.length ? "Ride on: " + r.stops[0].en : last ? "Ride 5 extra new words" : "";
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

async function openDeck(id: string) {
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
  show_("dk");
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
  const tk = $("dktx");
  /* the band: the line's square and where it's headed */
  const sg = $("dksg");
  sg.innerHTML = '<span class="td-sq" role="img"></span><span class="tk-to2"></span>';
  ziSet(sg.querySelector(".td-sq")!, li);
  sg.querySelector(".td-sq")!.setAttribute("aria-label", OB_LINES[li].zh);
  const to = sg.querySelector<HTMLElement>(".tk-to2")!;
  if (z) {
    to.innerHTML = '<span lang="zh-TW">往</span> ';
    to.append(z.to.en.split("/")[0]);
  } else {
    to.textContent = prettyDeck(deck.name);
  }
  $("dkkd").innerHTML = two ? '<span lang="zh-TW">乘車</span> Ride' : '<span lang="zh-TW">單程票</span> Single';
  /* From: the station before, or the first of a picked run */
  const fr = $("dkfr");
  fr.textContent = "";
  if (pv) {
    fr.innerHTML = '<span class="tk-k"><span lang="zh-TW">起</span> From</span><b lang="zh-TW"></b><span class="tk-e">' + stopTag(pv) + "<span></span></span>";
    fr.querySelector("b")!.textContent = pv.zh;
    fr.querySelector("b")!.style.setProperty("--sz", stopSize(pv.zh));
    fr.querySelector("b")!.style.setProperty("--n", nameW(pv.zh));
    fr.querySelector(".tk-e>span:last-child")!.textContent = pv.en;
  }
  tk.classList.toggle("no-from", !pv);
  tk.classList.toggle("tk-rt", two);
  $("dkkt").classList.toggle("hid", !two);
  $("dkkn").textContent = two ? (gs.indexOf(lr![1]) - gs.indexOf(lr![0]) + 1) + " stations" : "";
  $("dkk").innerHTML = two ? '<span lang="zh-TW">迄</span> To' : one ? '<span lang="zh-TW">乘車</span> Your ride' : '<span lang="zh-TW">下一站</span> Next<span class="tk-kx"> station</span>';
  const kt = $("dkt");
  kt.textContent = z ? z.zh : many ? $("lrs").textContent.split(" · ")[0] : lessonName(g, deck).replace(/^Book \d+ · /, "") || prettyDeck(deck.name);
  kt.lang = z ? "zh-TW" : "";
  kt.style.setProperty("--sz", z ? stopSize(z.zh) : "1");
  kt.style.setProperty("--n", z ? nameW(z.zh) : "4");
  const en = $("dken");
  en.innerHTML = z ? stopTag(z, "") + "<span></span>" : "";
  if (z) {
    en.lastElementChild!.textContent = z.en;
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
