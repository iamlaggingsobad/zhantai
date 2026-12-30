/* Zhàntái · Your lines: their order and their pins (filbert, 2026-12-31). The lines stand in book order until you move one,
   and nothing you ride or finish sorts them. Any of them can be pinned: the pinned ones come first, in an order of their
   own, and a line changes places only within its group. A line is moved by holding it (a finger) or pulling it (a mouse);
   held still, or right-clicked, it shows a small menu instead, which also moves it a place without dragging. The automatic
   pin (on until it is turned off) puts the line you ride first while you ride it; one you pinned yourself stays where you
   put it. The switch and Back to book order are behind the title's ⋯, the switch also in the menu of the line you ride.
   What is kept: three picks (cloud.ts), so they sync, the newest change of each wins, and they go in backups; Reset clears
   them. They name decks as the sync does (deckKey), and one that isn't on this device stays in the list. The line
   you ride (lastDeck) is each device's own. The rows are made in home.ts and open in board.ts. */

const LN_PICKS = ["lnOrd", "lnPins", "lnAuto"];
/** what a list of lines may be: a JSON list of names, short enough for the server (4,000 characters a note) */
function linesOk(v: string) {
  if (v.length > 3900) {
    return false;
  }
  try {
    const l: unknown = JSON.parse(v);
    return Array.isArray(l) && l.every(x => typeof x === "string" && x.length > 0) && new Set(l).size === l.length;
  }
  catch (e) {
    return false;
  }
}
const lnGet = (k: "lnOrd" | "lnPins"): string[] => {
  const v = LS.get(k, "[]");
  return linesOk(v) ? JSON.parse(v) as string[] : [];
};
const lnAuto = () => LS.get("lnAuto", "1") !== "0";
const lnKeep = (k: "lnOrd" | "lnPins", l: string[]) => pickSet(k, JSON.stringify(l));

/** book order: the six books, then your own decks by the line they ride */
const lnBooks = (ds: Deck[]) => [...ds].sort((a, b) => (acicc(a) + 9) % 9 - (acicc(b) + 9) % 9 || (deckLines.get(a.id) ?? 0) - (deckLines.get(b.id) ?? 0) || a.name.localeCompare(b.name));

/** every line's own place, by name: as you put them, a book added since after the book before it, a new deck last */
function lnPlaces(): string[] {
  const books = lnBooks(allDecks);
  const out = lnGet("lnOrd");
  for (const d of books) {
    const k = deckKey(d);
    if (out.includes(k)) {
      continue;
    }
    if (acicc(d) < 0) {
      out.push(k);
      continue;
    }
    const before = books.filter(x => acicc(x) >= 0 && acicc(x) < acicc(d)).map(x => out.indexOf(deckKey(x))).filter(i => i >= 0);
    out.splice(before.length ? before.at(-1)! + 1 : 0, 0, k);
  }
  return out;
}

interface LnGroups {
  /** the pinned lines and the others, by deck id, as they stand */
  pin: string[];
  rest: string[];
  /** the line the app pins, "" for none: first of the pinned */
  auto: string;
}
function lnGroups(): LnGroups {
  const ids = (ks: string[]) => ks.flatMap(k => allDecks.filter(d => deckKey(d) === k).map(d => d.id));
  const mine = ids(lnGet("lnPins"));
  const ride = LS.get("lastDeck", "");
  const auto = lnAuto() && !mine.includes(ride) && allDecks.some(d => d.id === ride) ? ride : "";
  const pin = auto ? [auto, ...mine] : mine;
  return { pin, rest: ids(lnPlaces()).filter(id => !pin.includes(id)), auto };
}
const lnKey = (id: string) => deckKey(allDecks.find(d => d.id === id)!);
/** the lines one can change places with, itself among them, and the first place it can have: under the line the app pins */
function lnGroup(id: string) {
  const g = lnGroups();
  const on = g.pin.includes(id);
  return { ...g, on, ids: on ? g.pin : g.rest, lo: on && g.auto && id !== g.auto ? 1 : 0 };
}

/** puts a line at a place in its group. The line the app pins, moved among your pins, becomes one of them. Only the line itself
    moves in the list: every other one, those of the other group and of decks not on this device too, stays by its neighbours */
function lnMove(id: string, to: number) {
  const g = lnGroup(id);
  const was = g.ids.indexOf(id);
  const l = g.ids.filter(x => x !== id);
  const at = Math.max(g.lo, Math.min(l.length, to));
  if (at === was) {
    // nowhere to go: nothing is chosen, and the line the app pins doesn't become your own pin
    return;
  }
  const k = lnKey(id);
  const all = (g.on ? lnGet("lnPins") : lnPlaces()).filter(x => x !== k);
  // down: under the line now over it; up: over the line now under it
  all.splice(at > was ? all.indexOf(lnKey(l[at - 1])) + 1 : all.indexOf(lnKey(l[at])), 0, k);
  lnKeep(g.on ? "lnPins" : "lnOrd", all);
}
/** pins a line under the ones pinned before it (the line you ride: where it is), or takes its pin away: it goes back to its place */
function lnPin(id: string) {
  const k = lnKey(id);
  const l = lnGet("lnPins");
  lnKeep("lnPins", l.includes(k) ? l.filter(x => x !== k) : id === lnGroups().auto ? [k, ...l] : [...l, k]);
}
/** book order, in both groups; the pins stay */
function lnReset() {
  const ks = lnBooks(allDecks).map(deckKey);
  const pins = lnGet("lnPins");
  lnKeep("lnOrd", []);
  lnKeep("lnPins", [...ks.filter(k => pins.includes(k)), ...pins.filter(k => !ks.includes(k))]);
}
/** both groups are in book order already */
function lnPlain() {
  const ids = lnBooks(allDecks).map(d => d.id);
  const g = lnGroups();
  return [g.pin.filter(id => id !== g.auto), g.rest].every(l => l.every((id, i) => !i || ids.indexOf(id) > ids.indexOf(l[i - 1])));
}

/* ---------- the rows ---------- */

/** what each row's button says without its pin */
const lnSay = new WeakMap<Element, string>();

/** puts the rows in their order, marks the pinned ones, and draws the lines' squares on a phone's shut bar in the same
    order. slide: the rows glide to their places, 250 ms, by transform only, from where they are now, or were (from) */
function linesPlace(slide = false, from?: Map<HTMLElement, number>) {
  const box = $("decks");
  const rows = new Map([...box.querySelectorAll<HTMLElement>(":scope>.deck")].map(r => [r.dataset.id!, r]));
  if (!rows.size) {
    return;
  }
  if (!slide && lnMenu?.id) {
    // drawn again: the row it hung from is gone
    lnMenuShut();
  }
  const g = lnGroups();
  const ids = [...g.pin, ...g.rest].filter(id => rows.has(id));
  const all = [...rows.values()];
  const y0 = all.map(r => from?.get(r) ?? r.getBoundingClientRect().top);
  const at = document.activeElement;
  rowSlides.forEach(a => a.cancel());
  rowSlides = [];
  ids.forEach((id, i) => {
    const r = rows.get(id)!;
    r.style.transform = "";
    if (box.children[i] !== r) {
      box.insertBefore(r, box.children[i] ?? null);
    }
    if (slide) {
      // its arrival is over: put in another place it would play again
      r.classList.remove("stg");
    }
    r.style.setProperty("--i", String(i));
    const on = g.pin.includes(id);
    r.classList.toggle("lp", on && id === g.pin.at(-1) && i < ids.length - 1);
    r.querySelector(".lb-pn")?.remove();
    const b = r.querySelector(".lb-r")!;
    if (!lnSay.has(b)) {
      lnSay.set(b, b.getAttribute("aria-label") || "");
    }
    b.setAttribute("aria-label", lnSay.get(b)! + (!on ? "" : id === g.auto ? ", pinned while you ride it" : ", pinned"));
    if (on) {
      const m = document.createElement("span");
      m.className = "lb-pn" + (id === g.auto ? "" : " mine");
      m.setAttribute("aria-hidden", "true");
      m.innerHTML = ic("pushpin");
      r.querySelector(".nm small")!.prepend(m);
    }
  });
  if (at instanceof HTMLElement && at !== document.activeElement && box.contains(at)) {
    at.focus({ preventScroll: true });
  }
  const sq = $("trlsq");
  sq.innerHTML = "";
  [...new Set(ids.map(id => deckLines.get(id) ?? 0))].slice(0, 6).forEach(li => {
    const b = document.createElement("span");
    b.className = "ln-bd";
    ziSet(b, li);
    b.style.setProperty("--c", OB_LINES[li].c);
    b.style.setProperty("--on", OB_LINES[li].on);
    sq.appendChild(b);
  });
  if (!slide) {
    return;
  }
  trlOne();
  if (lessMotion()) {
    return;
  }
  all.forEach((r, i) => {
    const d = y0[i] - r.getBoundingClientRect().top;
    if (Math.abs(d) > .5) {
      rowSlides.push(r.animate([{ transform: `translateY(${d.toFixed(1)}px)` }, { transform: "none" }], { duration: ROW_MS, easing: "cubic-bezier(.2,.75,.2,1)" }));
    }
  });
}
/** says where a line is now, for a screen reader */
function lnTell(id: string) {
  const g = lnGroup(id);
  const d = allDecks.find(x => x.id === id)!;
  $("lnsay").textContent = `${bookName(d)}: ${g.ids.indexOf(id) + 1} of ${g.ids.length} ${g.on ? "pinned" : "not pinned"}`;
}

/* ---------- the menus: a held line's, and the title's ⋯. They lie over the list and take no room in it ---------- */

/** the menu that is up: the line it is for ("" the title's), and what gets the focus back */
let lnMenu: { id: string; from: HTMLElement } | null = null;

const lnSwitch = () => `<label class="sw"><span>Pin the line I’m riding<small>On top while you ride it</small></span><input type="checkbox" id="lnauto"${lnAuto() ? " checked" : ""}></label>`;
const lnItem = (k: string, icon: string, t: string, off = false) => `<button class="dm-i" type="button" role="menuitem" data-k="${k}"${off ? " disabled" : ""}>${ic(icon)}${t}</button>`;
function lnMenuHtml(id: string) {
  if (!id) {
    return lnSwitch() + lnItem("reset", "undo", "Back to book order", lnPlain()) + "<p>Hold a line to move or pin it.</p>";
  }
  const g = lnGroup(id);
  const at = g.ids.indexOf(id);
  const mine = lnGet("lnPins").includes(lnKey(id));
  const ride = id === LS.get("lastDeck", "");
  return lnItem("pin", "pushpin", ride && lnAuto() ? mine ? "Don’t keep pinned" : "Keep pinned" : mine ? "Unpin" : "Pin to the top")
    + lnItem("up", "up", "Move up", at <= g.lo) + lnItem("down", "down", "Move down", at === g.ids.length - 1) + (ride ? lnSwitch() : "");
}
/** shuts it; says whether one was up (the back button, navigation.ts) */
function lnMenuShut(focus = false) {
  if (!lnMenu) {
    return false;
  }
  const { from } = lnMenu;
  lnMenu = null;
  $("lnm").classList.add("hid");
  $("trlmo").setAttribute("aria-expanded", "false");
  if (focus) {
    from.focus({ preventScroll: true });
  }
  return true;
}
function lnMenuOpen(from: HTMLElement, id: string, focus = false) {
  lnMenuShut();
  const m = $("lnm");
  m.innerHTML = lnMenuHtml(id);
  m.classList.remove("hid");
  m.setAttribute("aria-label", id ? bookName(allDecks.find(d => d.id === id)!) : "Order and pins");
  lnMenu = { id, from };
  $("trlmo").setAttribute("aria-expanded", String(!id));
  /* under what it is for, or over it where there's no room, and never over the tabs */
  const a = from.getBoundingClientRect();
  const end = innerHeight - 8 - (trlDock() ? trlTabs() : 0);
  const h = m.offsetHeight;
  m.style.right = Math.max(8, document.documentElement.clientWidth - a.right + (id ? 8 : 0)) + "px";
  m.style.top = Math.max(8, a.bottom + 4 + h > end ? Math.min(a.top - 4, end) - h : a.bottom + 4) + "px";
  if (focus) {
    m.querySelector<HTMLElement>("button:not(:disabled),input")?.focus({ preventScroll: true });
  }
}
$("lnm").addEventListener("click", e => {
  const k = (e.target as Element).closest<HTMLElement>("[data-k]")?.dataset.k;
  if (!k || !lnMenu) {
    return;
  }
  const { id } = lnMenu;
  if (k === "pin") {
    lnPin(id);
  } else if (k === "reset") {
    lnReset();
  } else {
    lnMove(id, lnGroup(id).ids.indexOf(id) + (k === "up" ? -1 : 1));
  }
  sfx("pick");
  linesPlace(true);
  lnMenuShut(true);
  if (id) {
    lnTell(id);
  } else {
    $("lnsay").textContent = "Back to book order";
  }
});
$("lnm").addEventListener("change", e => {
  pickSet("lnAuto", (e.target as HTMLInputElement).checked ? "1" : "0");
  linesPlace(true);
  if (lnMenu?.id) {
    lnMenuShut(true);
  } else {
    // whether the lines are in book order can have changed with it
    $("lnm").querySelector<HTMLButtonElement>('[data-k="reset"]')!.disabled = lnPlain();
  }
});
$("trlmo").onclick = () => {
  if (lnMenu && !lnMenu.id) {
    lnMenuShut();
  } else {
    lnMenuOpen($("trlmo"), "", true);
  }
};
document.addEventListener("click", e => {
  if (lnMenu && !$("lnm").contains(e.target as Node) && !(e.target as Element).closest("#trlmo")) {
    lnMenuShut();
  }
});
// a line's menu goes when the list under it is scrolled
addEventListener("scroll", () => lnMenu?.id && lnMenuShut(), { capture: true, passive: true });
addEventListener("resize", () => lnMenuShut());
/* before the screen's own Esc (navigation.ts, trip.ts), which would leave the line */
addEventListener("keydown", e => {
  if (!lnMenu) {
    return;
  }
  if (e.key === "Escape" || e.key === "Tab") {
    e.stopImmediatePropagation();
    e.preventDefault();
    lnMenuShut(true);
  } else if ((e.key === "ArrowUp" || e.key === "ArrowDown") && $("lnm").contains(document.activeElement)) {
    e.preventDefault();
    e.stopImmediatePropagation();
    const l = [...$("lnm").querySelectorAll<HTMLElement>("button:not(:disabled),input")];
    l[(l.indexOf(document.activeElement as HTMLElement) + (e.key === "ArrowUp" ? -1 : 1) + l.length) % l.length].focus();
  }
}, true);

/* ---------- holding and pulling ---------- */

/** how long a finger rests on a line before it is held: less is a tap, and moving first is a scroll */
const LN_HOLD = 400;
/** a press on a line that isn't a pull yet */
let lnPress: { r: HTMLElement; x: number; y: number; mouse: boolean; held: boolean; t: number } | null = null;
/** the line being pulled. tops, hs: where its group's rows were, from the first one's top; to: the place it has now */
let lnPull: { r: HTMLElement; rows: HTMLElement[]; tops: number[]; hs: number[]; i: number; to: number; lo: number; y: number; at: number; box: Element; s0: number } | null = null;
/** the click that ends a hold or a pull isn't one on the row */
let lnMute = false;

function lnLift(e: PointerEvent) {
  const p = lnPress!;
  lnPress = null;
  clearTimeout(p.t);
  lnMenuShut();
  const g = lnGroup(p.r.dataset.id!);
  const rows = [...$("decks").querySelectorAll<HTMLElement>(":scope>.deck")].filter(r => g.ids.includes(r.dataset.id!));
  // their arrival (an animation that keeps its last frame) would hold them where they are
  rows.forEach(r => r.classList.remove("stg"));
  const hs = rows.map(r => r.offsetHeight);
  const i = rows.indexOf(p.r);
  const box = trlDock() ? $("trlb") : document.scrollingElement!;
  lnPull = { r: p.r, rows, hs, tops: hs.map((_, k) => hs.slice(0, k).reduce((a, h) => a + h, 0)), i, to: i, lo: g.lo, y: p.y, at: e.clientY, box, s0: box.scrollTop };
  // it keeps the pointer, so letting go over the map still ends here
  p.r.setPointerCapture(e.pointerId);
  $("decks").classList.add("pull");
  p.r.classList.add("mv");
  lnFollow();
  requestAnimationFrame(lnEdge);
}
/** the line is under the finger; past the end of its group it only gives a little. The others make room */
function lnFollow() {
  const { r, rows, tops, hs, i, lo, y, at, box, s0 } = lnPull!;
  const want = at - y + box.scrollTop - s0;
  const [min, max] = [tops[lo] - tops[i], tops.at(-1)! + hs.at(-1)! - hs[i] - tops[i]];
  const dy = want < min ? Math.max(min - 10, min + (want - min) / 6) : want > max ? Math.min(max + 10, max + (want - max) / 6) : want;
  r.style.transform = `translateY(${dy.toFixed(1)}px)`;
  const top = tops[i] + dy;
  let to = i;
  rows.forEach((_, k) => {
    const mid = tops[k] + hs[k] / 2;
    if (k > i && top + hs[i] > mid) {
      to = Math.max(to, k);
    } else if (k < i && k >= lo && top < mid) {
      to = Math.min(to, k);
    }
  });
  lnPull!.to = to;
  rows.forEach((x, k) => {
    if (k !== i) {
      x.style.transform = k > i && k <= to ? `translateY(${-hs[i]}px)` : k < i && k >= to ? `translateY(${hs[i]}px)` : "";
    }
  });
}
/** near the edge of the list the rest of it comes in */
function lnEdge() {
  if (!lnPull) {
    return;
  }
  const { box, at } = lnPull;
  const b = trlDock() ? box.getBoundingClientRect() : { top: 0, bottom: innerHeight };
  const over = Math.min(0, at - b.top - 70) || Math.max(0, at - b.bottom + 40);
  if (over) {
    const was = box.scrollTop;
    box.scrollTop += Math.max(-9, Math.min(9, over / 4));
    if (box.scrollTop !== was) {
      lnFollow();
    }
  }
  requestAnimationFrame(lnEdge);
}
function lnEnd(ok: boolean) {
  if (lnPress) {
    clearTimeout(lnPress.t);
    lnMute = lnPress.held;
    lnPress = null;
  }
  if (lnPull) {
    const { r, rows, i, to } = lnPull;
    const id = r.dataset.id!;
    lnPull = null;
    lnMute = true;
    if (ok && to !== i && r.isConnected) {
      lnMove(id, to);
      sfx("pick");
      lnTell(id);
    }
    const tops = new Map(rows.map(x => [x, x.getBoundingClientRect().top]));
    // without the class first, so that taking the transforms away isn't itself a slide
    $("decks").classList.remove("pull");
    r.classList.remove("mv");
    rows.forEach(x => x.style.transform = "");
    linesPlace(true, tops);
    // it had the pointer, wherever that is now: the next move lights what is under it (trip.ts)
    dropHover();
    litLine(-1);
  }
  if (lnMute) {
    setTimeout(() => lnMute = false, 60);
  }
}
{
  const box = $("decks");
  box.addEventListener("pointerdown", e => {
    const r = (e.target as Element).closest<HTMLElement>(".deck");
    if (!r || e.button || !e.isPrimary || lnPull || (e.target as Element).closest(".lb-go")) {
      return;
    }
    lnPress = { r, x: e.clientX, y: e.clientY, mouse: e.pointerType === "mouse", held: false, t: window.setTimeout(() => {
      if (lnPress && r.isConnected) {
        lnPress.held = true;
        lnMenuOpen(r.querySelector<HTMLElement>(".lb-r")!, r.dataset.id!);
      }
    }, LN_HOLD) };
  });
  addEventListener("pointermove", e => {
    if (lnPull) {
      if (!lnPull.r.isConnected) {
        // the list was drawn again meanwhile (a sync)
        lnEnd(false);
        return;
      }
      lnPull.at = e.clientY;
      lnFollow();
    } else if (lnPress && Math.hypot(e.clientX - lnPress.x, e.clientY - lnPress.y) >= 6) {
      if ((lnPress.held || lnPress.mouse) && lnPress.r.isConnected && lnGroup(lnPress.r.dataset.id!).ids.length > 1) {
        lnLift(e);
      } else if (!lnPress.held) {
        // a scroll, or a line with nowhere to go
        clearTimeout(lnPress.t);
        lnPress = null;
      }
    }
  });
  addEventListener("pointerup", () => lnEnd(true));
  addEventListener("pointercancel", () => lnEnd(false));
  // once a line is held, the finger moves it and no longer scrolls
  box.addEventListener("touchmove", e => {
    if ((lnPull || lnPress?.held) && e.cancelable) {
      e.preventDefault();
    }
  }, { passive: false });
  box.addEventListener("click", e => {
    if (lnMute) {
      lnMute = false;
      e.stopPropagation();
      e.preventDefault();
    }
  }, true);
  /* a right click or the menu key. Android sends it for a long press too, when the menu is up already */
  box.addEventListener("contextmenu", e => {
    const r = (e.target as Element).closest<HTMLElement>(".deck");
    if (!r) {
      return;
    }
    e.preventDefault();
    if (!lnPress && !lnPull && lnMenu?.id !== r.dataset.id) {
      lnMenuOpen(r.querySelector<HTMLElement>(".lb-r")!, r.dataset.id!, r.contains(document.activeElement));
    }
  });
  box.addEventListener("keydown", e => {
    const r = (e.target as Element).closest<HTMLElement>(".lb-r")?.closest<HTMLElement>(".deck");
    if (r && e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
      e.preventDefault();
      const id = r.dataset.id!;
      lnMove(id, lnGroup(id).ids.indexOf(id) + (e.key === "ArrowUp" ? -1 : 1));
      linesPlace(true);
      lnTell(id);
    }
  });
}
