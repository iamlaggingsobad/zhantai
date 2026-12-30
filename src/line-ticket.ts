/* Zhàntái · The line page's ticket, each drawn after a real one (photos and what was taken from them:
   plan/design/TICKET-SOURCES.md): the three plain ones are yours from the start, the other seven are earned. The choice
   (lineTk) syncs like the ID card's; a ticket earned is kept with the stamps ("ticket:zs"), so it syncs and is never lost.
   A ticket is laid out once, in the real one's shape, and only ever scaled as a whole (css/line.css), so nothing on it
   is squeezed on a small screen. Its sizes are therefore px, not the app's type scale. */

type TicketKind = "hs" | "ho" | "mt" | "tc" | "tr" | EarnedTicket;
type TicketNeed = "days" | "tests" | "day" | "dawn" | "full" | "master";
/** whose ticket, and which one; need: what earns it (one of them is enough). In the chooser's order: the free ones, then the
    earned from easy to hard */
const TICKETS: Record<TicketKind, { zh: string; en: string; of: string; need?: [TicketNeed, number][] }> = {
  hs: { zh: "高鐵", en: "High Speed Rail", of: "white, 2018" },
  tc: { zh: "台鐵", en: "Taiwan Railway", of: "2008 to 2019" },
  fm: { zh: "補價票", en: "Extra-fare form", of: "the old Taitung line" },
  pf: { zh: "月台票", en: "Platform ticket", of: "Hsinchu, 1965", need: [["days", 3]] },
  tr: { zh: "台鐵", en: "Taiwan Railway", of: "small card ticket", need: [["tests", 1]] },
  ho: { zh: "高鐵", en: "High Speed Rail", of: "orange, before 2018", need: [["day", 50]] },
  mt: { zh: "台北捷運", en: "Taipei Metro", of: "the first one, 1996", need: [["tests", 5]] },
  zs: { zh: "祝山線", en: "Sunrise train", of: "Alishan, 2012", need: [["dawn", 10], ["full", 3]] },
  al: { zh: "阿里山", en: "Mountain ticket", of: "Alishan, before 1945", need: [["master", 100]] },
  qg: { zh: "清代車票", en: "The oldest one", of: "Taipei to Songshan, Qing dynasty", need: [["days", 100]] },
};
const ticketOk = (k: string): k is TicketKind => Object.hasOwn(TICKETS, k);
/** yours: free, or earned */
const ticketHas = (k: TicketKind) => !TICKETS[k].need || !!stampsGot()["ticket:" + k];
const ticketNow = (): TicketKind => {
  const k = LS.get("lineTk", "hs");
  return ticketOk(k) && ticketHas(k) ? k : "hs";
};
const ticketName = (k: TicketKind) => TICKETS[k].en + ", " + TICKETS[k].of;
/** stands upright, with the lesson or the buttons beside it */
const ticketUp = (k: TicketKind) => k === "tr" || k === "zs";

/* ---------- earning ---------- */
/** how far along each goal is; Home counts them, dawn by itself (ticketDawn) */
let tkF: Record<TicketNeed, number> = { days: 0, tests: 0, day: 0, dawn: 0, full: 0, master: 0 };
const TICKET_DO: Record<TicketNeed, (n: number) => string> = {
  days: n => `Study on ${n} different days`,
  tests: n => n === 1 ? "Pass a station test" : `Pass ${n} station tests`,
  day: n => `${n} answers in one day`,
  dawn: n => `${n} answers in one morning, 4 to 7 AM`,
  full: n => `滿分 at ${n} stations`,
  master: n => `Master ${n} words`,
};
/** what to do for a ticket, and how far you are */
function ticketGoal(k: TicketKind): string {
  const nd = TICKETS[k].need;
  if (!nd) {
    return "Yours from the start";
  }
  const all = nd.map(([what, n]) => TICKET_DO[what](n) + (ticketHas(k) ? "" : ` (${Math.min(tkF[what], n)} so far)`)).join(", or ");
  return ticketHas(k) ? all + ": earned" : all;
}
/** gives the tickets earned by now, and says so. after: ms to wait, so it doesn't talk over a card's news */
function ticketCheck(f: Partial<typeof tkF>, after = 0) {
  tkF = { ...tkF, ...f };
  /* these three were free on the Next site until 2026-12-29: one picked then is yours to keep */
  const was = LS.get("lineTk", "");
  // tickets locked by hand in the sandbox stay locked
  const off = sbxOn() ? sbxOffList() : [];
  if (["ho", "mt", "tr"].includes(was) && !off.includes("ticket:" + was)) {
    award("ticket:" + was);
  }
  const nw = (Object.keys(TICKETS) as TicketKind[]).filter(k => !ticketHas(k) && !off.includes("ticket:" + k) && TICKETS[k].need!.some(([what, n]) => tkF[what] >= n) && award("ticket:" + k));
  if (nw.length) {
    setTimeout(() => $("home").classList.contains("hid") || toast((nw.length > 1 ? nw.length + " new tickets" : "New ticket: " + TICKETS[nw[0]].en) + ". Pick it in Settings, Your ticket.", 5000), after);
  }
}
/** the most answers in one morning, from 4 to 7. The time of each answer is only in the review log, so it's read after Home
    is drawn: all of it the first time, then the days since */
let tkDawn: { from: number; best: number } | null = null;
async function ticketDawn() {
  if (ticketHas("zs")) {
    return;
  }
  const from = tkDawn?.from || 0;
  const rows = await tx("revs", "readonly", o => o.index("t").getAll(IDBKeyRange.lowerBound(from)) as IDBRequest<Rev[]>);
  const by: Record<string, number> = {};
  for (const r of rows) {
    const d = new Date(r.t);
    if (!r.x && d.getHours() >= 4 && d.getHours() < 7) {
      const k = d.toLocaleDateString("sv");
      by[k] = (by[k] || 0) + 1;
    }
  }
  tkDawn = { from: sod(), best: Math.max(tkDawn?.best || 0, ...Object.values(by)) };
  ticketCheck({ dawn: tkDawn.best });
}

/** what a ticket says */
interface TicketFace {
  /** the station it goes to, and the one before it (none: the line's start) */
  zh: string;
  en: string;
  code: string;
  from: { zh: string; en: string } | null;
  /** the line, 淡水信義線 */
  line: string;
  /** 第三課 Lesson 3, 複習 Review */
  no: string;
  noEn: string;
  /** the lesson's title, and what it is in English */
  title: string;
  sub: string;
  /** a number, what it counts in Chinese and in English: [37, "單字", "words"] */
  facts: [string, string, string][];
  /** the small card ticket has room for one of them, in Chinese */
  fact: string;
  /** stamped: the hanzi in its stamp */
  mark: string;
}

/** the button over a whole ticket: a press chooses another */
const TICKET_CHG = '<button class="lp-chg" type="button" aria-label="Choose your ticket" title="Choose your ticket"></button>';

/** a class for the length of a name, in hanzi (a Latin letter, a digit or a slash is about half of one): n4 and up step
    it down. Longer than any station's, so an own deck's name (lt-nx): two smaller lines */
function ticketLen(t: string): string {
  const n = Math.round([...t].reduce((w, c) => w + (c < "\u0250" ? .55 : 1), 0));
  return n > 6 ? "lt-n6 lt-nx" : "lt-n" + n;
}
const ticketZh = (t: string) => `<span lang="zh-TW">${escH(t)}</span>`;
const ticketCap = (t: string) => t[0].toUpperCase() + t.slice(1);

/** one ticket, as HTML */
function ticketDraw(k: TicketKind, t: TicketFace): string {
  if (k === "pf" || k === "fm" || k === "zs" || k === "al" || k === "qg") {
    return `<div class="lt lt-art lt-x-${k}">${ticketArt(k, t)}</div>`;
  }
  const now = new Date();
  const day = `${now.getFullYear()}/${pad2(now.getMonth() + 1)}/${pad2(now.getDate())}`;
  const from = t.from || { zh: "起點", en: "Start" };
  const cls = `lt lt-${k}${t.mark ? " lt-st" : ""}`;
  const name = (c: string, s: { zh: string; en: string }) => `<div class="${c} ${ticketLen(s.zh)}${s.en.length > 20 ? " lt-en" : ""}"><b lang="zh-TW">${escH(s.zh)}</b><span>${escH(s.en)}</span></div>`;
  const fr = name("lt-fm", from);
  const to = name("lt-to", t);
  const title = `<div class="lt-r4"><b lang="zh-TW">${escH(t.title)}</b><small>${escH(t.sub)}</small></div>`;
  const hole = '<span class="lt-hole"></span>';
  const mark = t.mark ? `<span class="lt-mk" lang="zh-TW" role="img" aria-label="Stamped">${t.mark}</span>` : "";
  /* 台鐵 stamps the ticket you keep with the station's name and 證明用 (proof): ours says you've learned it */
  const proof = (st: string) => t.mark ? `<span class="lt-pf" lang="zh-TW" role="img" aria-label="Stamped">${t.code ? `<i>${escH(st)}站</i>` : ""}<i>已學完</i></span>` : "";
  if (k === "hs") {
    return `<div class="${cls}"><div class="lt-r1"><span>${day}</span><span>${t.code ? `${ticketZh("車站")} Station <b>${escH(t.code)}</b>` : ""}</span>${ticketZh("單程票")}</div>`
      + `<div class="lt-r2">${fr}<svg class="lt-aw" viewBox="0 0 32 16" aria-hidden="true"><path d="M1 8h28M22 1.5 29 8l-7 6.5"/></svg>${to}</div>`
      + '<svg class="lt-sw" viewBox="0 0 560 40" preserveAspectRatio="none" aria-hidden="true"><path class="lt-g" d="M0 38H330C400 38 430 18 480 14 520 11 545 16 560 20V26C540 22 515 20 485 24 440 30 410 40 340 40H0Z"/>'
      + '<path class="lt-c" d="M0 32H300C380 32 420 8 480 3 520 0 548 6 560 10V17C540 12 512 11 482 15 430 22 400 36 330 36H0Z"/></svg>'
      + `<div class="lt-r3">${t.facts.map(f => `<span><b>${escH(f[0])}</b><i>${ticketZh(f[1])}${escH(f[2])}</i></span>`).join("")}</div>${title}${mark}${hole}</div>`;
  }
  if (k === "ho") {
    return `<div class="${cls}"><div class="lt-g2">${ticketZh("單程票")}<span></span><span>${day}</span><span>${t.code ? `${ticketZh("車站")} / Station ${escH(t.code)}` : ""}</span></div>`
      + `<div class="lt-r2">${fr}<svg class="lt-aw" viewBox="0 0 36 20" aria-hidden="true"><path d="M0 7h20V0l16 10-16 10v-7H0Z"/></svg>${to}</div>`
      + `<div class="lt-g2">${t.facts.map(f => `<span>${ticketZh(f[1])} / ${escH(ticketCap(f[2]))} <b>${escH(f[0])}</b></span>`).join("")}</div>${title}${mark}${hole}</div>`;
  }
  if (k === "mt") {
    return `<div class="${cls}"><svg class="lt-bg" viewBox="0 0 560 300" preserveAspectRatio="none" aria-hidden="true"><path class="lt-w" d="M-10 310V112H262q12 0 20-9L362 14q8-9 20-9H570V214H520q-12 0-19 9L436 310Z"/>`
      + '<path class="lt-n" d="M-10 310V118H264q14 0 23-10L365 20q8-9 20-9H570V208H518q-14 0-22 10L428 310Z"/><path class="lt-h" d="M352 58h52M347 64h52M342 70h52M337 76h52M332 82h52M327 88h52"/>'
      + '<path class="lt-w" d="M560 46H436q-12 0-20 9l-34 39h30q12 0 19-8l14-16q8-9 20-9H560Z"/></svg>'
      + '<div class="lt-r1"><div><b lang="zh-TW">單程票</b><i>SINGLE JOURNEY TICKET</i></div><svg class="lt-aw" viewBox="0 0 48 40" aria-hidden="true"><path d="M20 2 4 20l16 18M4 20h42"/></svg>'
      + `<div><b>${day}</b><i>${t.code ? escH(t.code) + " STATION" : ""}</i></div></div>`
      + `<div class="lt-r2">${fr}<span class="lt-ar" aria-hidden="true">→</span>${to}</div>`
      + `<div class="lt-r3">${t.facts.map(f => `<span>${ticketZh(f[1])} ${escH(f[2])} <b>${escH(f[0])}</b></span>`).join("")}</div>${title}`
      + `<span class="lt-ln5" lang="zh-TW" aria-hidden="true">${[...t.line].map(x => `<i>${escH(x)}</i>`).join("")}</span>${mark}${hole}</div>`;
  }
  if (k === "tc") {
    const two = t.facts.slice(-2);
    // a test's says only what it takes to pass: both don't fit in half the ticket
    const en = t.no.startsWith("第") ? two : two.slice(-1);
    return `<div class="${cls}"><div class="lt-g3"><span>${day.replaceAll("/", ".")}</span>${ticketZh(t.line)}</div>`
      + `<div class="lt-g3 lt-c"><span>${ticketZh(t.no)} <small>${escH(t.noEn)}</small></span><span>${t.code ? `${escH(t.code)} ${ticketZh("站")}` : ""}</span></div>`
      + `<div class="lt-r2">${fr}<span class="lt-ar" aria-hidden="true">→</span>${to}</div>`
      + `<div class="lt-g3 lt-e"><span>${two.map(f => `<b>${escH(f[0])}</b> ${ticketZh(f[1])}`).join(" ")}</span><span>${en.map(f => `${escH(ticketCap(f[2]))}. ${escH(f[0])}`).join(" ")}</span></div>${title}${proof([...t.zh].length > 5 && t.code ? t.code : t.zh)}${hole}</div>`;
  }
  // a deck's own name, or "Lesson 40" past the line's end, is no station
  const end = t.code ? "<i>站</i>" : "";
  return `<div class="${cls}"><span class="lt-day">${now.getFullYear() - 1911}.${now.getMonth() + 1}.${now.getDate()}</span><span class="lt-co" lang="zh-TW">${escH(t.line)}</span><b class="lt-cl" lang="zh-TW">${escH(t.no)}</b>`
    + `<div class="${ticketLen(from.zh)}"><b lang="zh-TW">${escH(from.zh)}${t.from ? end : ""}</b><span>${escH(from.en)}</span></div><span class="lt-z" lang="zh-TW">至</span>`
    + `<div class="lt-big ${ticketLen(t.zh)}"><b lang="zh-TW">${escH(t.zh)}${end}</b><span>${escH(t.en)}</span></div><span class="lt-pr0" lang="zh-TW">${escH(t.fact)}</span>${hole}`
    + `${proof([...t.zh].length > 2 && t.code ? t.code : t.zh)}</div>`;
}
/** a ticket on the canvas that is scaled as one piece. wide: a computer's, with finer print; two of them stand upright */
const ticketCanvas = (k: TicketKind, t: TicketFace, wide = false) => `<div class="lt-cv ${ticketUp(k) ? "lt-sm lt-up" : wide ? "lt-lg" : "lt-sm"}">${ticketDraw(k, t)}</div>`;

/* ---------- choosing one ---------- */
/** Settings has no station of its own open: 竹圍, the third of the first line, stands in */
function ticketSample(): TicketFace {
  const s = metroStopAt(0, 3)!;
  const b = metroStopAt(0, 2)!;
  return { zh: s.zh, en: s.en, code: s.code, from: b, line: METRO_LINES[0].zh, no: "第三課", noEn: "Lesson 3", title: s.title, sub: "Lesson 3", facts: [["3", "課", "Lesson"], ["41", "單字", "words"]], fact: "單字 41 個", mark: "" };
}
let tkPrev: HTMLElement | null = null;
/** a ticket looked at but not earned yet */
let tkLook: TicketKind | "" = "";
/** what the tickets here say: the line page's own, the station's on Trip, or a stand-in in Settings */
const ticketShown = () => ($("dk").classList.contains("hid") ? cur_() === "trip" && tm.face : lpFace()) || ticketSample();
/** what a ticket is, under the preview (as cardDesc) */
function ticketDesc(k: TicketKind, locked: boolean) {
  const c = TICKETS[k];
  return `<b>${escRuns(c.zh + " " + c.en)}</b><br>${locked ? "To earn it: " + escRuns(ticketGoal(k)) + ".<br>" : ""}After the real one: ${escRuns(c.of)}.`;
}
/** held here, as cdDs is */
const tkDs = $("tkds");
const ticketDsRoom = () => jkRoom(tkDs, (Object.keys(TICKETS) as TicketKind[]).map(k => ticketDesc(k, !ticketHas(k))));
/** a ticket is one piece, 420px wide as laid out: --f is what scales it into its box */
function ticketScale() {
  for (const [at, box] of [[$("tkpv"), $("tkpv")], [$("tkpn"), $("tkpn").querySelector<HTMLElement>(".tk-box")!]]) {
    at.style.setProperty("--f", String(box.clientWidth / 420));
  }
}
function ticketPaint() {
  const k0 = tkLook || ticketNow();
  const face = ticketShown();
  $("tkpv").innerHTML = ticketCanvas(k0, face);
  $("tkpv").setAttribute("role", "img");
  $("tkpv").setAttribute("aria-label", ticketName(k0));
  tkDs.innerHTML = ticketDesc(k0, !!tkLook);
  $("tkpn").innerHTML = '<div class="cd-cs">'
    + (Object.keys(TICKETS) as TicketKind[]).map(k => `<button type="button" data-k="${k}" aria-pressed="${k === k0}" aria-label="${ticketName(k)}. ${ticketGoal(k)}"${ticketHas(k) ? "" : ' class="no"'}><span class="cd-mn tk-box" aria-hidden="true">${ticketCanvas(k, face)}${ticketHas(k) ? "" : `<span class="cd-lk">${ic("lock")}</span>`}</span><b lang="zh-TW">${TICKETS[k].zh}</b><small>${escRuns(ticketGoal(k))}</small></button>`).join("")
    + '</div><p class="pv">All drawn from real ones. Your pick shows on every line.</p>';
  jkPlace(tkDs, $("tkpn"));
}
function openTickets() {
  dmenu(false);
  tkPrev = document.activeElement as HTMLElement | null;
  tkLook = "";
  ticketPaint();
  $("tkp").classList.remove("hid");
  ticketScale();
  ticketDsRoom();
  $("tkpn").scrollTop = 0;
  $("tkok").focus({ preventScroll: true });
}
/** back to where it was opened: a new pick drew the ticket, and the button over it, again */
function closeTickets() {
  $("tkp").classList.add("hid");
  // the drawings are heavy: none stay in the page
  $("tkpv").innerHTML = $("tkpn").innerHTML = tkDs.innerHTML = "";
  (tkPrev?.isConnected ? tkPrev : [...document.querySelectorAll<HTMLElement>(".lp-chg")].find(b => b.offsetParent))?.focus({ preventScroll: true });
}
function pickTicket(k: TicketKind) {
  if (k !== ticketNow()) {
    pickSet("lineTk", k);
    sfx("pick");
    lpPaint();
    stationTop();
    paintSumm();
  }
}
$("tkpn").onclick = e => {
  const k = (e.target as Element).closest<HTMLElement>("[data-k]")?.dataset.k;
  if (k && ticketOk(k)) {
    // one not earned yet is only shown
    tkLook = ticketHas(k) ? "" : k;
    if (!tkLook) {
      pickTicket(k);
    }
    const top = $("tkpn").scrollTop;
    ticketPaint();
    $("tkpn").scrollTop = top;
    $("tkpn").querySelector<HTMLElement>(`[data-k="${k}"]`)!.focus({ preventScroll: true });
    if (pickTwice(e, "Ticket" + k) && !tkLook) {
      closeTickets();
    }
  }
};
$("tkok").onclick = () => closeTickets();
modalKeys($("tkp"), () => closeTickets());
pickEnter($("tkp"), () => closeTickets(), k => ticketOk(k) && ticketHas(k));
addEventListener("resize", () => {
  if (!$("tkp").classList.contains("hid")) {
    jkPlace(tkDs, $("tkpn"));
    ticketScale();
    ticketDsRoom();
  }
});
$("tkrow").onclick = () => openTickets();
$("dtkt").onclick = () => openTickets();
