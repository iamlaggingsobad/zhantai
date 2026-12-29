/* Zhàntái · Your card on Home: the front is the card itself (card-art.ts), the back has your picture, numbers and Edit card.
   The choices (idCard, idPic, idName, idStamp) sync and go in backups (pickSet in cloud.ts); the photo (idPhoto) never
   leaves this device. A card earned is kept with the stamps ("card:xigua"), so it syncs and is never lost. */

/** what the card shows, gathered by Home */
interface CardFacts {
  streak: number;
  best: number;
  ans: number;
  ok: number;
  words: number;
  /** the first day studied, YYYY-MM-DD */
  since: string;
  /** books with every word learned */
  books: number;
  got: number;
  all: number;
  /** the stations stamped, for the stamp on the back */
  stops: MetroStop[];
}
let cdF: CardFacts = { streak: 0, best: 0, ans: 0, ok: 0, words: 0, since: "", books: 0, got: 0, all: 0, stops: [] };

const cardHas = (k: string) => !CARDS[k].need || !!stampsGot()["card:" + k];
/** the card in use */
const cardNow = () => {
  const k = LS.get("idCard", "easy");
  return CARDS[k] && cardHas(k) ? k : "easy";
};
const cardName = () => {
  const u = clUser();
  return LS.get("idName", "").trim() || (u && (u.name || u.nickname)) || "乘客 Passenger";
};
/** your name for the front, cut to max letters (a hanzi counts two), safe in HTML */
function cardFit(max: number) {
  let w = 0;
  let s = "";
  for (const c of cardName()) {
    w += c.charCodeAt(0) > 0x2e80 ? 2 : 1;
    if (w > max) {
      return s.startsWith("乘客 ") ? "乘客" : escH(s.trimEnd() + "…");
    }
    s += c;
  }
  return escH(s);
}

/** how far along an earned card is */
function cardFar(k: string): number {
  const got = stampsGot();
  const by: Record<CardNeed, number> = { streak: cdF.best, ans: cdF.ans, words: cdF.words, tone: got.tone ? 1 : 0, perfect: got.perfect ? 1 : 0, book: cdF.books };
  return by[CARDS[k].need![0]];
}
/** what to do for a card, and how far you are */
function cardGoal(k: string): string {
  const nd = CARDS[k].need;
  if (!nd) {
    return "Yours from the start";
  }
  const [what, n] = nd;
  const N = n.toLocaleString("en");
  const to = { streak: N + "-day streak", ans: N + " answers", words: N + " words learned", tone: "Perfect tone drill", perfect: "Perfect ride, 10 or more cards", book: "Learn a whole book" }[what];
  return cardHas(k) ? to + ": earned" : n > 1 ? to + " (" + cardFar(k).toLocaleString("en") + " so far)" : to;
}
/** gives the cards earned by now; a streak that ends later doesn't take one back */
function cardCheck(): string[] {
  // cards locked by hand in the sandbox stay locked
  const off = sbxOn() ? sbxOffList() : [];
  return Object.keys(CARDS).filter(k => !cardHas(k) && !off.includes("card:" + k) && cardFar(k) >= CARDS[k].need![1] && award("card:" + k));
}

/** a built-in picture, standing on the box's bottom edge, or your initial on a seal, in the middle */
function cardPicSVG(k: string) {
  const p = CARD_PICS[k];
  const c = [...cardName()][0].toUpperCase();
  return `<svg viewBox="0 0 64 64" preserveAspectRatio="xMid${p ? "YMax" : "YMid"}" aria-hidden="true">` + (p ? p[3] : `<rect x="9" y="9" width="46" height="46" rx="7" fill="#b23a2c"/><rect x="12.5" y="12.5" width="39" height="39" rx="4" fill="none" stroke="#fff8ea" stroke-width="2"/><text x="32" y="44" text-anchor="middle" class="h" lang="zh-TW" font-size="33" fill="#fff8ea">${escH(c)}</text>`) + "</svg>";
}
const cardPicBox = (k: string) => `<span class="cd-av" style="--ab:${CARD_PICS[k]?.[2] || "#f7f0dd"}">${cardPicSVG(k)}</span>`;
const cardPhoto = () => {
  const p = LS.get("idPhoto", "");
  return p.startsWith("data:image/jpeg;base64,") ? p : "";
};
const cardPic = () => cardPhoto() ? `<span class="cd-av"><img src="${escH(cardPhoto())}" alt=""></span>` : cardPicBox(LS.get("idPic", "bear"));

/** the stamp on the back: the one picked, else the newest station; "-" is none */
function cardStop(): MetroStop | null {
  const k = LS.get("idStamp", "");
  return k === "-" ? null : cdF.stops.find(s => s.code === k) || cdF.stops[cdF.stops.length - 1] || null;
}
const cardStampSVG = (s: MetroStop | null) => s ? artStamp(s, "#b23a2c", -7, () => lmStamp(s, "#b23a2c", stationBig(0), -7) || stampSVG({ shape: "circle", ink: "#b23a2c", big: stationBig(0), label: s.zh, rot: -7 })) : "";

const cardFront = (k: string) => `<svg class="cd-s" viewBox="0 0 343 216" aria-hidden="true">${CARDS[k].s(cardFit)}</svg>`;
function cardBack(k: string) {
  const c = CARDS[k];
  const f = cdF;
  const d = f.since ? new Date(f.since + "T12:00:00") : null;
  const since = d ? d.toLocaleDateString("en", d.getFullYear() === new Date().getFullYear() ? { month: "short", day: "numeric" } : { month: "short", year: "numeric" }) : "Today";
  const st: [string, string][] = [[plural(f.streak, "day"), "Streak"], [plural(f.best, "day"), "Best"], [f.words.toLocaleString("en"), "Words"],
    [f.ans ? Math.round(100 * f.ok / f.ans) + "%" : "–", "Right"], [f.got + " / " + f.all, "Stamps"], [since, "Since"]];
  return `<div class="cd-bn"><b>${escRuns(cardName())}</b><span lang="zh-TW">${c.zh}</span></div>`
    + `<div class="cd-md">${cardPic()}<dl>${st.map(([v, l]) => `<div><dt>${l}</dt><dd>${v}</dd></div>`).join("")}</dl></div>`
    + `<p class="cd-no"><span lang="zh-TW">${c.note[0]}</span><small>${c.note[1]}</small></p>`
    + `<p class="cd-nr"><small lang="zh-TW">卡號</small>${cardNo()}</p><span class="cd-st">${cardStampSVG(cardStop())}</span>`;
}
/** the number printed on the back, as on a real card's (外觀卡號): 12 digits made from the first day studied, which syncs,
    so every device shows the same one. Only a decoration: nothing reads it */
function cardNo() {
  let h = 0x811c9dc5;
  for (const ch of (cdF.since || "zhantai") + "|no") {
    h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193) >>> 0;
  }
  const d = String(h % 1e8).padStart(8, "0") + String(Math.imul(h, 2654435761) >>> 0).slice(-4).padStart(4, "0");
  return d.replace(/(\d{4})(?=\d)/g, "$1 ");
}
/** text with its Chinese marked as Chinese, as HTML */
function escRuns(t: string) {
  const b = document.createElement("b");
  b.append(...zhRuns(t));
  return b.innerHTML;
}

/* ---------- on Home ---------- */
let cdTurned = false;
function cardTurn(on: boolean) {
  cdTurned = on;
  const el = $("idc");
  el.classList.toggle("t", on);
  const [f, b] = [el.querySelector<HTMLElement>(".cd-f")!, el.querySelector<HTMLElement>(".cd-b")!];
  f.inert = on;
  b.inert = !on;
}
function paintIdCard() {
  const k = cardNow();
  const c = CARDS[k];
  const el = $("idc");
  el.style.setProperty("--cc", c.c);
  el.style.setProperty("--co", c.on);
  el.classList.toggle("cd-cut", k === "mando");
  el.innerHTML = `<div class="cd-f">${cardFront(k)}<button class="cd-hit" type="button"></button></div>`
    + `<div class="cd-b">${cardBack(k)}<button class="cd-hit" type="button" aria-label="Turn the card back"></button><button class="cd-ed" type="button" id="cded">${ic("pen")}Edit card</button></div>`;
  const hits = el.querySelectorAll<HTMLButtonElement>(".cd-hit");
  hits[0].setAttribute("aria-label", c.en + " card, " + cardName() + ". Turn over for your numbers");
  hits.forEach((b, i) => {
    b.onclick = () => {
      if (!i) {
        // the stamps' art may have come in since the card was drawn
        el.querySelector(".cd-st")!.innerHTML = cardStampSVG(cardStop());
      }
      cardTurn(!i);
      hits[i ? 0 : 1].focus({ preventScroll: true });
    };
  });
  el.querySelector<HTMLButtonElement>(".cd-ed")!.onclick = () => openCardEd();
  cardTurn(cdTurned);
  // Home with no book has no card, also after Edit card from Settings
  el.classList.toggle("hid", $("td").classList.contains("td-0"));
}
/** Home's call: the facts are in, draw the card and give what was earned. True: it said so */
function paintCard(f: CardFacts) {
  cdF = f;
  const nw = cardCheck();
  paintIdCard();
  if (nw.length && !$("home").classList.contains("hid")) {
    toast((nw.length > 1 ? nw.length + " new cards" : "New card: " + CARDS[nw[0]].en) + ". Turn your card over to change it.", 5000);
    return true;
  }
  return false;
}

/* ---------- Edit card ---------- */
const CD_TABS = ["Card", "Picture", "Name", "Stamp"] as const;
let cdTab: typeof CD_TABS[number] = "Card";
/** a card looked at but not earned yet */
let cdLook = "";
let cdPrev: HTMLElement | null = null;

function cardPreview() {
  const k = cdLook || cardNow();
  const pv = $("cdpv");
  const back = cdTab === "Picture" || cdTab === "Stamp";
  pv.style.setProperty("--cc", CARDS[k].c);
  pv.style.setProperty("--co", CARDS[k].on);
  pv.classList.toggle("cd-cut", k === "mando");
  pv.innerHTML = back ? `<div class="cd-b">${cardBack(k)}</div>` : `<div class="cd-f">${cardFront(k)}</div>`;
}
/** what a card is, under the preview; locked: one looked at but not earned yet */
function cardDesc(k: string, locked: boolean) {
  const c = CARDS[k];
  return `<b>${escRuns(c.zh + " " + c.en)}</b><br>${locked ? "To earn it: " + cardGoal(k) + ".<br>" : ""}After ${c.of}. ${escRuns(c.joke)}`;
}
/** the words under a preview keep the room of the longest of them (all: each one as HTML), so picking another moves
    nothing under them. Worked out at the dialog's width, again when the window changes; larger text can still grow it */
function jkRoom(el: HTMLElement, all: string[]) {
  const now = el.innerHTML;
  el.style.minHeight = "";
  let h = 0;
  for (const t of all) {
    el.innerHTML = t;
    h = Math.max(h, el.offsetHeight);
  }
  el.innerHTML = now;
  el.style.minHeight = h + "px";
}
/** where the words go: beside the preview on a computer; on a phone at the top of the choices, so they scroll away with
    them and the choices keep the room */
const jkWide = matchMedia("(min-width:1024px)");
function jkPlace(ds: HTMLElement, pn: HTMLElement) {
  if (jkWide.matches) {
    pn.parentElement!.previousElementSibling!.append(ds);
  } else {
    pn.prepend(ds);
  }
}
/** held here: on a phone they sit in the choices, which are drawn anew, so the page can't always find them by id */
const cdDs = $("cdds");
const cardRoom = () => jkRoom(cdDs, Object.keys(CARDS).map(k => cardDesc(k, !cardHas(k))));
function cardPanel() {
  const on = (b: boolean) => ` aria-pressed="${b}"`;
  const pn = $("cdpn");
  cdDs.classList.toggle("hid", cdTab !== "Card");
  if (cdTab === "Card") {
    const k0 = cdLook || cardNow();
    cdDs.innerHTML = cardDesc(k0, !!cdLook);
    pn.innerHTML = '<div class="cd-cs">'
      + Object.keys(CARDS).map(k => `<button type="button" data-k="${k}"${on(k === k0)}${cardHas(k) ? "" : ' class="no"'}><span class="cd-mn">${cardFront(k)}${cardHas(k) ? "" : `<span class="cd-lk">${ic("lock")}</span>`}</span><b lang="zh-TW">${CARDS[k].zh}</b><small>${cardGoal(k)}</small></button>`).join("") + "</div>";
  } else if (cdTab === "Picture") {
    const cur = cardPhoto() ? "" : LS.get("idPic", "bear");
    const one = (k: string) => {
      const [zh, en] = CARD_PICS[k] || ["印章", "Your initial"];
      return `<button type="button" data-k="${k}"${on(k === cur)}>${cardPicBox(k)}<b lang="zh-TW">${zh}</b><small>${en}</small></button>`;
    };
    pn.innerHTML = CARD_PIC_SETS.map(([zh, en, ids]) => `<h3 class="cd-gh"><span lang="zh-TW">${zh}</span> <small>${en}</small></h3><div class="cd-ps">${ids.map(one).join("")}</div>`).join("")
      + `<label class="ob cd-up">${ic("upload")}${cardPhoto() ? "Change photo" : "Use my photo"}<input type="file" id="cdph" accept="image/*"></label><p class="pv">Your photo stays on this device. It is never uploaded.</p>`;
  } else if (cdTab === "Name") {
    pn.innerHTML = '<label for="cdnm">Name on the card</label><input type="text" id="cdnm" maxlength="24" autocomplete="off" spellcheck="false"><p class="pv">Chinese or English. Leave it empty for your account’s name.</p>';
    const i = pn.querySelector<HTMLInputElement>("#cdnm")!;
    i.value = LS.get("idName", "");
    i.placeholder = cardName();
    i.oninput = () => {
      pickSet("idName", i.value);
      cardPreview();
    };
  } else {
    const cur = cardStop();
    pn.innerHTML = cdF.stops.length ? '<div class="cd-ps">' + [...cdF.stops].reverse().map(s => `<button type="button" data-k="${s.code}"${on(s === cur)}><span class="cd-so">${cardStampSVG(s) || s.code}</span><small lang="zh-TW">${s.zh}</small></button>`).join("")
      + `<button type="button" data-k="-"${on(!cur)}><span class="cd-so">–</span><small>None</small></button></div>` : '<p class="pv">Finish a lesson to get your first station stamp. It goes on the back of your card.</p>';
  }
  jkPlace(cdDs, pn);
}
function cardTabs() {
  $("cdtabs").innerHTML = CD_TABS.map(t => `<button type="button" data-t="${t}" aria-pressed="${t === cdTab}">${t}</button>`).join("");
}
function openCardEd() {
  cdPrev = document.activeElement as HTMLElement | null;
  cdTab = "Card";
  cdLook = "";
  cardTabs();
  cardPreview();
  cardPanel();
  $("cddlg").classList.remove("hid");
  cardRoom();
  $("cdok").focus({ preventScroll: true });
}
function closeCardEd() {
  $("cddlg").classList.add("hid");
  // the drawings are heavy: none stay in the page
  $("cdpv").innerHTML = $("cdpn").innerHTML = cdDs.innerHTML = "";
  cdTurned = false;
  paintIdCard();
  paintSumm();
  (cdPrev && cdPrev.isConnected ? cdPrev : $("idc").querySelector<HTMLElement>(".cd-hit")!).focus({ preventScroll: true });
}
$("cdok").onclick = closeCardEd;
$("idrow").onclick = () => openCardEd();
/** a dialog like Edit card: Escape and a tap beside it close it, Tab stays inside. Heard on the whole page: a click on
    its picture or words leaves nothing in it focused */
function modalKeys(dlg: HTMLElement, close: () => void) {
  dlg.onclick = e => {
    if (e.target === dlg) {
      close();
    }
  };
  document.addEventListener("keydown", e => {
    if (dlg.classList.contains("hid") || !$("dlg").classList.contains("hid")) {
      return;
    }
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close();
    } else if (e.key === "Tab") {
      // what a narrow screen hides takes no focus
      const f = [...dlg.querySelectorAll<HTMLElement>("button,input")].filter(x => x.getClientRects().length);
      const at = f.indexOf(document.activeElement as HTMLElement);
      if (e.shiftKey ? at <= 0 : at < 0 || at === f.length - 1) {
        e.preventDefault();
        f[e.shiftKey ? f.length - 1 : 0].focus();
      }
    }
  }, true);
}
modalKeys($("cddlg"), closeCardEd);
/** the option clicked last in Edit card or Change cover, and when */
let pkLast = "";
let pkAt = 0;
/** the second click or tap of a double one on the same option. Counted here: each pick draws the options anew, so the
    browser's own dblclick can't be relied on, and an iPhone's taps all say 1. Space on a button (detail 0) isn't one */
function pickTwice(e: MouseEvent, k: string) {
  const two = e.detail > 0 && k === pkLast && e.timeStamp - pkAt < 500;
  pkLast = two || !e.detail ? "" : k;
  pkAt = e.timeStamp;
  return two;
}
/** Enter in a dialog of options: on an option it picks it and closes, as Done does; in its text box it closes. One not
    earned yet is only shown (free: may this one be used?) */
function pickEnter(dlg: HTMLElement, close: () => void, free: (k: string) => boolean) {
  dlg.addEventListener("keydown", e => {
    const t = e.target as HTMLElement;
    const b = t.closest<HTMLElement>("[data-k]");
    if (e.key !== "Enter" || e.isComposing || e.repeat || !b && !t.matches("input[type=text]")) {
      return;
    }
    e.preventDefault();
    b?.click();
    if (!b || free(b.dataset.k!)) {
      close();
    }
  });
}
pickEnter($("cddlg"), closeCardEd, k => cdTab !== "Card" || cardHas(k));
$("cdtabs").onclick = e => {
  const t = (e.target as Element).closest<HTMLElement>("[data-t]")?.dataset.t as typeof cdTab | undefined;
  if (t) {
    cdTab = t;
    cdLook = "";
    cardTabs();
    cardPreview();
    cardPanel();
    if (t === "Card") {
      cardRoom();
    }
    $("cdpn").scrollTop = 0;
    $("cdtabs").querySelector<HTMLElement>(`[data-t="${t}"]`)!.focus();
  }
};
$("cdpn").onclick = e => {
  const k = (e.target as Element).closest<HTMLElement>("[data-k]")?.dataset.k;
  if (!k) {
    return;
  }
  if (cdTab === "Card") {
    // one not earned yet is only shown
    cdLook = cardHas(k) ? "" : k;
    if (!cdLook) {
      pickSet("idCard", k);
    }
  } else if (cdTab === "Picture") {
    pickSet("idPic", k);
    LS.set("idPhoto", "");
  } else {
    pickSet("idStamp", k);
  }
  cardPreview();
  const top = $("cdpn").scrollTop;
  cardPanel();
  $("cdpn").scrollTop = top;
  $("cdpn").querySelector<HTMLElement>(`[data-k="${k}"]`)?.focus({ preventScroll: true });
  if (pickTwice(e, cdTab + k) && !cdLook) {
    closeCardEd();
  }
};
$("cdpn").onchange = async e => {
  const i = e.target as HTMLInputElement;
  const f = i.type === "file" && i.files && i.files[0];
  if (!f) {
    return;
  }
  try {
    // a small square of it: about 15 KB, and no place or camera data
    const b = await createImageBitmap(f);
    const z = Math.min(b.width, b.height);
    const c = document.createElement("canvas");
    c.width = c.height = 240;
    c.getContext("2d")!.drawImage(b, (b.width - z) / 2, (b.height - z) / 2, z, z, 0, 0, 240, 240);
    b.close();
    const u = c.toDataURL("image/jpeg", .85);
    LS.set("idPhoto", u);
    if (cardPhoto() !== u) {
      throw new Error("not saved");
    }
  }
  catch (err) {
    toast("That photo couldn’t be used. Try another one.", 3500);
    return;
  }
  if (cdTab === "Picture" && !$("cddlg").classList.contains("hid")) {
    cardPreview();
    cardPanel();
  }
};
