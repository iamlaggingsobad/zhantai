/* Zhàntái · The line page's ticket: five to choose from, each drawn after a real one (photos and what was taken from
   them: plan/design/TICKET-SOURCES.md). The choice (lineTk) syncs like the ID card's.
   A ticket is laid out once, in the real one's shape, and only ever scaled as a whole (css/line.css), so nothing on it
   is squeezed on a small screen. Its sizes are therefore px, not the app's type scale. */

type TicketKind = "hs" | "ho" | "mt" | "tc" | "tr";
/** whose ticket, and which one */
const TICKETS: Record<TicketKind, { zh: string; en: string; of: string }> = {
  hs: { zh: "高鐵", en: "High Speed Rail", of: "white, 2018" },
  ho: { zh: "高鐵", en: "High Speed Rail", of: "orange, before 2018" },
  mt: { zh: "台北捷運", en: "Taipei Metro", of: "the first one, 1996" },
  tc: { zh: "台鐵", en: "Taiwan Railway", of: "2008 to 2019" },
  tr: { zh: "台鐵", en: "Taiwan Railway", of: "small card ticket" },
};
const ticketOk = (k: string): k is TicketKind => Object.hasOwn(TICKETS, k);
const ticketNow = (): TicketKind => {
  const k = LS.get("lineTk", "hs");
  return ticketOk(k) ? k : "hs";
};
const ticketName = (k: TicketKind) => TICKETS[k].en + ", " + TICKETS[k].of;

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
      + `<div class="lt-g3 lt-e"><span>${two.map(f => `<b>${escH(f[0])}</b> ${ticketZh(f[1])}`).join(" ")}</span><span>${en.map(f => `${escH(ticketCap(f[2]))}. ${escH(f[0])}`).join(" ")}</span></div>${title}${proof(t.zh)}${hole}</div>`;
  }
  // a deck's own name, or "Lesson 40" past the line's end, is no station
  const end = t.code ? "<i>站</i>" : "";
  return `<div class="${cls}"><span class="lt-day">${now.getFullYear() - 1911}.${now.getMonth() + 1}.${now.getDate()}</span><span class="lt-co" lang="zh-TW">${escH(t.line)}</span><b class="lt-cl" lang="zh-TW">${escH(t.no)}</b>`
    + `<div class="${ticketLen(from.zh)}"><b lang="zh-TW">${escH(from.zh)}${t.from ? end : ""}</b><span>${escH(from.en)}</span></div><span class="lt-z" lang="zh-TW">至</span>`
    + `<div class="lt-big ${ticketLen(t.zh)}"><b lang="zh-TW">${escH(t.zh)}${end}</b><span>${escH(t.en)}</span></div><span class="lt-pr0" lang="zh-TW">${escH(t.fact)}</span>${hole}`
    + `${proof([...t.zh].length > 2 && t.code ? t.code : t.zh)}</div>`;
}
/** a ticket on the canvas that is scaled as one piece. wide: a computer's, with finer print; the small card ticket
    stands upright */
const ticketCanvas = (k: TicketKind, t: TicketFace, wide = false) => `<div class="lt-cv ${k === "tr" ? "lt-sm lt-up" : wide ? "lt-lg" : "lt-sm"}">${ticketDraw(k, t)}</div>`;

/* ---------- choosing one ---------- */
/** Settings has no station of its own open: 竹圍, the third of the first line, stands in */
function ticketSample(): TicketFace {
  const s = metroStopAt(0, 3)!;
  const b = metroStopAt(0, 2)!;
  return { zh: s.zh, en: s.en, code: s.code, from: b, line: METRO_LINES[0].zh, no: "第三課", noEn: "Lesson 3", title: s.title, sub: "Lesson 3", facts: [["3", "課", "Lesson"], ["40", "單字", "words"]], fact: "單字 40 個", mark: "" };
}
let tkPrev: HTMLElement | null = null;
function openTickets() {
  dmenu(false);
  tkPrev = document.activeElement as HTMLElement | null;
  const face = $("dk").classList.contains("hid") ? ticketSample() : lpFace() || ticketSample();
  const now = ticketNow();
  $("tkls").innerHTML = (Object.keys(TICKETS) as TicketKind[]).map(k => `<button type="button" role="radio" aria-checked="${k === now}" tabindex="${k === now ? 0 : -1}" data-k="${k}">`
    + `<span class="tkp-t" aria-hidden="true">${ticketCanvas(k, face)}</span><span class="tkp-n"><b lang="zh-TW">${TICKETS[k].zh}</b><small>${ticketName(k)}</small></span></button>`).join("");
  sheetOpen($("tkp"), $("tkls").querySelector<HTMLElement>('[aria-checked="true"]')!);
}
const closeTickets = () => sheetShut($("tkp"), tkPrev);
function pickTicket(k: string) {
  if (ticketOk(k) && k !== ticketNow()) {
    pickSet("lineTk", k);
    sfx("pick");
    lpPaint();
    paintSumm();
  }
}
$("tkls").onclick = e => {
  const b = (e.target as Element).closest<HTMLElement>("[data-k]");
  if (b) {
    pickTicket(b.dataset.k!);
    closeTickets();
  }
};
/* arrows move between the tickets without choosing yet, so one press can't close the sheet by surprise */
$("tkls").onkeydown = e => {
  const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
  if (by) {
    e.preventDefault();
    const all = [...$("tkls").querySelectorAll<HTMLElement>("[data-k]")];
    const at = all.indexOf(document.activeElement as HTMLElement);
    all[(at + by + all.length) % all.length].focus();
  }
};
$("tkx").onclick = () => closeTickets();
modalKeys($("tkp"), () => closeTickets());
dragClose($("tkp"), () => closeTickets());
$("tkrow").onclick = () => openTickets();
$("dtkt").onclick = () => openTickets();
