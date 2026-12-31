/* Zhàntái · Your lines, the board beside Trip's map: its rows open in place, one at a time (filbert, 2026-12-28). A click on
   a closed row opens it (its next lesson, what's left today, Depart) and moves the map to its line; a click on the open one,
   anywhere but Depart, opens the line's card with every station, as a tap on the map's line does (openLine in trip.ts;
   filbert, 2026-12-29). Closing the card goes back to Your lines with no row open and the map zoomed out. A line not here yet
   has no card: its open row shuts instead. Looking changes no ride: the book you ride stays the one ridden last. The rows
   themselves are made in home.ts (lineRow) and deck-install.ts (More books). */

/** the row open ("" none): a book's id, or "gh:" and the file of one not here yet; the book ridden last when it was
    opened, as a ride since then opens that line's row again; shut: you shut it, so none is opened for you */
let rowOpen = { id: "", last: "", shut: false };
/** when it was opened (performance.now) */
let rowAt = 0;
/** what each row shows once open, made when it opens */
const rowMore = new WeakMap<HTMLElement, () => HTMLElement>();
let rowSlides: Animation[] = [];
const ROW_MS = 250;

const lineRows = () => [...document.querySelectorAll<HTMLElement>("#decks .deck, #ghnew .gh-row")];
const rowId = (r: HTMLElement) => r.dataset.id || "gh:" + r.dataset.n;
/** the row of the line you ride, unless that line is done */
const ridden = () => document.querySelector<HTMLElement>("#decks .deck.cur");

/** makes a row open in place. more: what it shows then; li: its line on the map; card: what a click does once it is open
    (none: it shuts) */
function rowOpens(r: HTMLElement, li: number, more: () => HTMLElement, card?: () => void) {
  rowMore.set(r, more);
  r.querySelector(".lb-r")!.setAttribute("aria-expanded", "false");
  r.onclick = e => {
    if ((e.target as Element).closest(".lb-go,.gh-in")) {
      return;
    }
    if (r.classList.contains("open")) {
      if (card) {
        card();
      } else {
        shutRow();
        leaveLine();
        // the mouse still resting on it doesn't light it again: it is off until the pointer has been somewhere else
        dropHover();
        tm.lit = +(r.dataset.li ?? -1);
      }
    } else {
      openRow(r);
      focusLine(li);
    }
  };
}

function setRow(r: HTMLElement, open: boolean) {
  r.classList.toggle("open", open);
  r.querySelector(".lb-r")!.setAttribute("aria-expanded", String(open));
  r.querySelector(":scope>.lb-x")?.remove();
  if (open) {
    r.append(rowMore.get(r)!());
  }
}

/** no row open, and none opened for you until another line is ridden */
function shutRow(slide = true) {
  openRow(null, slide);
  rowOpen.shut = true;
}

/** opens a row (none: null) and shuts the one that was open. Only transforms and fades move (DESIGN-RULES 12): the list is laid
    out for its end at once, the rows below start from where they were and slide, uncovering the row that opens and covering
    what the other one showed. A click meanwhile starts from wherever they are */
function openRow(to: HTMLElement | null, slide = true) {
  const was = lineRows().find(r => r.classList.contains("open")) ?? null;
  rowOpen = { id: to ? rowId(to) : "", last: LS.get("lastDeck", ""), shut: false };
  if (was === to) {
    return;
  }
  rowAt = performance.now();
  const two = [was, to].filter((r): r is HTMLElement => !!r);
  if (!slide || lessMotion() || !to?.offsetWidth && !was?.offsetWidth) {
    two.forEach(r => setRow(r, r === to));
    return;
  }
  const all = [...lineRows(), ...document.querySelectorAll<HTMLElement>("#ghnew .gh-h, #new, #trlb .lb-key")];
  const y0 = all.map(r => r.getBoundingClientRect().top);
  // the words that grow or shrink with their row
  const bits = two.flatMap(r => [...r.querySelectorAll<HTMLElement>(".lb-r :is(.lb-sq b,.lb-sq i,.nm,.lb-nx b,.lb-nx small,.due,.lb-n),.gh-in")].map(e => ({ r, e, a: e.getBoundingClientRect(), top: r.getBoundingClientRect().top })));
  rowSlides.forEach(a => a.cancel());
  rowSlides = [];
  // what the row that shuts showed, its height then, and the box it stays in
  let left: { g: HTMLElement; in: HTMLElement; h: number } | null = null;
  if (was) {
    // what it showed stays behind it while the rows below slide over
    const g = document.createElement("div");
    g.className = "lb-g";
    g.inert = true;
    const kept = document.createElement("div");
    left = { g, in: kept, h: was.offsetHeight };
    g.style.height = kept.style.height = left.h + "px";
    kept.append(...was.querySelectorAll(":scope>.lb-x"));
    g.append(kept);
    setRow(was, false);
    was.append(g);
    g.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ROW_MS, easing: "ease-in", fill: "forwards" });
    setTimeout(() => g.remove(), ROW_MS);
  }
  if (to) {
    to.querySelector(".lb-g")?.remove();
    setRow(to, true);
  }
  /* all of the row that opened is in view: in the sheet on a phone at once, as part of the slide; on a computer the page
     scrolls to it, only when it has to */
  const box = $("trlb");
  const over = to ? to.getBoundingClientRect().bottom - (trlDock() ? box.getBoundingClientRect().bottom : innerHeight) + 8 : 0;
  if (trlDock() && trlO === 1) {
    trlOne();
  } else if (over > 0 && trlDock()) {
    box.scrollTop += over;
  }
  const ease = "cubic-bezier(.2,.75,.2,1)";
  const go = (e: HTMLElement, from: string) => rowSlides.push(e.animate([{ transform: from }, { transform: "none" }], { duration: ROW_MS, easing: ease }));
  all.forEach((r, i) => {
    const d = y0[i] - r.getBoundingClientRect().top;
    if (Math.abs(d) > .5) {
      go(r, `translateY(${d.toFixed(1)}px)`);
    }
    /* the row that shuts moves down (the one opening is above it): what it showed stays where it was, under the row's own
       words as they come down over it, rather than sinking with it past its new place */
    if (r === was && left && d < -.5) {
      const cut = was.offsetHeight;
      left.g.style.top = cut + "px";
      left.g.style.height = Math.max(0, left.h - cut) + "px";
      rowSlides.push(left.in.animate([{ transform: "none" }, { transform: `translateY(${d.toFixed(1)}px)` }], { duration: ROW_MS, easing: ease, fill: "forwards" }));
    }
  });
  for (const { r, e, a, top } of bits) {
    const b = e.getBoundingClientRect();
    if (!a.height || !b.height) {
      continue;
    }
    // both measured in their own row; the row's own slide, just begun, is still in b
    const [dx, dy, k] = [a.left - b.left, a.top - top - (b.top - r.getBoundingClientRect().top), a.height / b.height];
    if (Math.abs(dx) > .5 || Math.abs(dy) > .5 || Math.abs(k - 1) > .01) {
      go(e, `translate(${dx.toFixed(1)}px,${dy.toFixed(1)}px) scale(${k.toFixed(3)})`);
    }
  }
  if (over > 0 && !trlDock()) {
    scrollBy({ top: over, behavior: "smooth" });
  }
}

/** the line page opened from its row's card, and whether by keyboard: going back returns to that row */
let rowPage: { id: string; li: number; kb: boolean } | null = null;
/** back from a line's page: Trip, and where the page was opened from its row, that row open and in view with the map on its line */
async function lineBack() {
  const from = rowPage;
  rowPage = null;
  await trip();
  const r = from && lineRows().find(x => rowId(x) === from.id && x.classList.contains("open"));
  if (!r || cur_() !== "trip") {
    return;
  }
  if (trlDock() && !trlO) {
    trlSet(1);
  }
  r.scrollIntoView({ block: "nearest" });
  focusLine(from.li);
  if (from.kb) {
    r.querySelector<HTMLElement>(".lb-r")!.focus({ preventScroll: true });
  }
}

/** Esc: back to the line you ride, and the map out to all of it */
function foldRow() {
  const r = ridden();
  if (lineRows().find(x => x.classList.contains("open")) !== (r ?? undefined)) {
    const kb = $("trlb").contains(document.activeElement);
    openRow(r);
    if (kb) {
      r?.querySelector<HTMLElement>(".lb-r")!.focus();
    }
  }
  leaveLine();
}

/** the board was drawn again: the row that was open stays open, unless another line was ridden since; at first it is the line
    you ride. gh: More books was, which comes a moment later; each forgets only a row of its own, as the other list may just be
    empty while it is drawn again */
function keepRow(gh = false) {
  const last = LS.get("lastDeck", "");
  if (rowOpen.shut && rowOpen.last === last) {
    return;
  }
  if (rowOpen.id !== last && rowOpen.last !== last) {
    rowOpen.id = "";
  }
  if (rowOpen.id.startsWith("gh:")) {
    // installed meanwhile: its row is one of your lines now
    const base = nk(rowOpen.id.slice(3).replace(/\.[^.]+$/, ""));
    rowOpen.id = allDecks.find(d => nk(d.src || d.name) === base)?.id ?? rowOpen.id;
  }
  const r = lineRows().find(x => rowOpen.id && rowId(x) === rowOpen.id && rowMore.has(x));
  if (r) {
    openRow(r, false);
  } else if (!rowOpen.id || rowOpen.id.startsWith("gh:") === gh) {
    openRow(ridden(), false);
  }
}
