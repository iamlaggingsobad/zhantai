/* ---------- Marks and notes on the book pages: the tools (2026-12-30) ----------
   The footer's marker button opens them: a row under the page on a phone, a column beside the book on a computer, with undo
   and redo in the top bar. Closed, the reader is as it was, and what is written stays on the pages. How marks are kept and
   synced is in marks.ts.

   Each tool is a file of its own that puts itself on the bar (mkAdd) and says what a press on a page does with it: "draw"
   from the first touch (the page doesn't turn under it, two fingers still zoom and move it), or "tap", with everything else
   as without tools. A pen drawing means the hand is resting: from then on only the pen draws, and fingers move the page.
   Each kind of mark says how it is drawn on a page (mkDraw). */

type MkToolId = "s" | "h" | "i" | "e" | "n" | "x";
/** a press on a page: which one, and where on it (0 to 1) */
interface MkSpot {
  cell: HTMLElement;
  /** the volume and page, as in BookMark */
  page: string;
  x: number;
  y: number;
}
/** what a press that draws goes on to do. moved: it has gone far enough to be more than a tap */
interface MkHand {
  /** it shows itself what it does, so the page isn't drawn anew with every move */
  own?: boolean;
  move?: (x: number, y: number, e: PointerEvent) => void;
  up?: (x: number, y: number, e: PointerEvent, moved: boolean) => void;
  drop?: () => void;
}
interface MkTool {
  id: MkToolId;
  icon: string;
  name: string;
  /** a line is drawn before it on the bar */
  gap?: boolean;
  /** its buttons, when it has more than its own (the marker's colours) */
  bar?: () => string;
  /** what a second press on its button opens */
  more?: () => string;
  draw?: (at: MkSpot, e: PointerEvent) => MkHand | null;
  tap?: (at: MkSpot) => void;
  /** it is put down */
  end?: () => void;
}
const MK_ORDER = "shienx";

const mk = {
  on: false,
  tool: "h" as MkToolId,
  /** the marker's colour */
  c: 0,
  /** the colours (or inks) of the tool in hand are open */
  more: false,
  /** a pen has drawn since the book was opened */
  pen: false,
  penAt: 0,
  hand: null as MkHand | null,
  undo: [] as { was: BookMark[]; now: BookMark[] }[],
  redo: [] as { was: BookMark[]; now: BookMark[] }[],
  /** marks shown as they would be, while a finger is still on them */
  as: new Map<string, BookMark>(),
  /** something came in meanwhile */
  stale: false,
  /** this press only ended the writing (mark-notes.ts) */
  shut: false,
};
const mkTools: MkTool[] = [];
const mkAdd = (t: MkTool) => {
  mkTools.push(t);
  mkTools.sort((a, b) => MK_ORDER.indexOf(a.id) - MK_ORDER.indexOf(b.id));
};
const mkTool = () => mk.on ? mkTools.find(t => t.id === mk.tool) : undefined;
/** a finger on the page draws */
const mkDraws = () => !!mkTool()?.draw;
/** something being written has the keys */
const mkTyping = (t: EventTarget | null) => t instanceof HTMLElement && (t.tagName === "TEXTAREA" || t.isContentEditable);

/** what else has to happen when tools close, pages turn, or Esc is pressed; Esc: true when it did something */
const mkLeaves: (() => void)[] = [];
const mkEscs: (() => boolean)[] = [];
/** when the page is zoomed or scrolled: what stands beside a mark follows it */
const mkPlaces: (() => void)[] = [];
/** and when the tools close */
const mkCloses: (() => void)[] = [];
const mkLeave = () => mkLeaves.forEach(f => f());
/** the page turns: what is open on it closes first, so it isn't on the paper that turns */
function mkTurn() {
  if (mkW.id || $("bps").querySelector(".mk-sf")) {
    mkLeave();
    mkFresh();
  }
}

/* ---- drawing them on the page ---- */

const mkEl = (cls: string, r: BookMark, tag = "div") => {
  const e = document.createElement(tag);
  e.className = cls;
  e.dataset.m = r.id;
  return e;
};
const mkPct = (n: number) => +(n * 100).toFixed(3) + "%";
/** how each kind looks on a page */
const mkDraw: Partial<Record<MarkKind, (r: BookMark) => Element[]>> = {
  h: r => r.look.b!.map(b => {
    const e = mkEl("mk-w", r);
    e.dataset.c = String(r.look.c || 0);
    [e.style.left, e.style.top, e.style.width, e.style.height] = b.map(mkPct);
    return e;
  }),
};
const MK_UNDER: MarkKind[] = ["h", "i", "x", "n"];

/** the marks of a page, as they are shown now: the last made on top */
function mkOn(page: string): BookMark[] {
  const l: BookMark[] = [];
  mkRows?.forEach(r => {
    const s = mk.as.get(r.id) || r;
    if (s.page === page && !s.gone) {
      l.push(s);
    }
  });
  mk.as.forEach(s => s.page === page && !s.gone && !mkRows?.has(s.id) && l.push(s));
  return l;
}
/** page k of the section with everything on it. What is being written in stays the same element, so typing goes on */
function mkPaint(k: number) {
  const cell = bpCell(k);
  if (!cell?.querySelector("img")) {
    return;
  }
  const typed = cell.querySelector<HTMLElement>(".mk-l [contenteditable]:focus")?.closest<HTMLElement>("[data-m]");
  // only while it is being written in: once that ends it is drawn anew, closed, though it still has the keys for a moment
  const keep = typed?.dataset.m === mkW.id ? typed : undefined;
  const was = cell.querySelector<HTMLElement>(".mk-l");
  const l = was || document.createElement("div");
  l.className = "mk-l";
  const marks = mkOn(bpHlKey(k));
  const els = MK_UNDER.flatMap(kind => marks.filter(r => r.k === kind).flatMap(r => keep?.dataset.m === r.id ? [keep] : mkDraw[kind]?.(r) || []));
  if (keep && els.includes(keep)) {
    const r = marks.find(x => x.id === keep.dataset.m)!;
    keep.style.cssText = (mkDraw[r.k]!(r)[0] as HTMLElement).style.cssText;
    // moved in the document, it would lose the cursor: the others go around it
    const i = els.indexOf(keep);
    [...l.children].forEach(c => c !== keep && c.remove());
    keep.before(...els.slice(0, i));
    keep.after(...els.slice(i + 1));
  } else {
    l.replaceChildren(...els);
  }
  if (!was) {
    cell.append(l);
  }
}
const mkPaintAll = () => $("bps").querySelectorAll<HTMLElement>("[data-k]").forEach(c => mkPaint(+c.dataset.k!));
/** marks changed: here, by a sync or in another tab */
function mkFresh(_ids?: string[]) {
  if ($("bp").classList.contains("hid")) {
    return;
  }
  if (mk.hand) {
    mk.stale = true;
    return;
  }
  mkPaintAll();
  mkBar();
  mkFreshs.forEach(f => f());
}
const mkFreshs: (() => void)[] = [];
const mkGone = (r: BookMark): BookMark => ({ ...r, gone: 1 });

/* ---- undo: since the book was opened, on this device ---- */

/** what a kind has beside place, look and text (handwriting's strokes): from one state to another, whatever changed since */
const mkBackAs: Partial<Record<MarkKind, (now: BookMark, from: BookMark, to: BookMark) => BookMark>> = {};
/** A mark one step back or forth. Only what the step changed: what another device changed since stays. */
function mkBackTo(from: BookMark, to: BookMark): BookMark[] {
  const now = mkRows!.get(to.id);
  if (!now || now.gone || from.gone || to.gone) {
    // deleted elsewhere meanwhile: it isn't brought back by undoing something else
    return !from.gone && !to.gone ? [] : [to.gone && now ? mkGone(now) : to];
  }
  const r = { ...now, look: mkSame(from.look, to.look) ? now.look : to.look, ...(to.text === undefined ? {} : { text: from.text === to.text ? now.text : to.text }) };
  return [mkBackAs[r.k]?.(r, from, to) || r];
}

/** makes a change: one step back with undo */
function mkStep(now: BookMark[]) {
  mk.undo.push({ was: now.map(r => mkRows!.get(r.id) || mkGone(r)), now });
  mk.redo = [];
  mkSay(now);
}
function mkSay(l: BookMark[]) {
  mk.as.clear();
  void mkPut(l);
  mkFresh();
}
function mkBack(from: "undo" | "redo") {
  mkLeave();
  const s = mk[from].pop();
  if (!s) {
    return;
  }
  mk[from === "undo" ? "redo" : "undo"].push(s);
  const [a, b] = from === "undo" ? [s.now, s.was] : [s.was, s.now];
  mkSay(b.flatMap((r, i) => mkBackTo(a[i], r)));
}

/* ---- the bar ---- */

const mkBtn = (o: { a: string; icon: string; name: string; on?: boolean; cls?: string; style?: string; more?: boolean }) =>
  `<button class="ib ${o.cls || ""}" type="button" data-a="${o.a}" aria-label="${o.name}" title="${o.name}"${o.on === undefined ? "" : ` aria-pressed="${o.on}"`}${o.more === undefined ? "" : ` aria-expanded="${o.more}"`}${o.style ? ` style="${o.style}"` : ""}>${ic(o.icon)}</button>`;

/** the bar, and undo and redo in the top bar */
function mkBar() {
  $("bph").setAttribute("aria-pressed", String(mk.on));
  $("bp").classList.toggle("mk", mk.on);
  $("bps").classList.toggle("hl", mkDraws());
  $("bps").dataset.tool = mk.on ? mk.tool : "";
  $("mkt").classList.toggle("hid", !mk.on);
  $("mku").classList.toggle("hid", !mk.on);
  $("mkr").classList.toggle("hid", !mk.on);
  ($("mku") as HTMLButtonElement).disabled = !mk.undo.length;
  ($("mkr") as HTMLButtonElement).disabled = !mk.redo.length;
  if (!mk.on) {
    return;
  }
  const had = document.activeElement?.closest("#mkt") ? (document.activeElement as HTMLElement).dataset.a : "";
  $("mkt").innerHTML = mkTools.map(t => {
    const on = mk.tool === t.id;
    return (t.gap ? "<hr>" : "") + (t.bar ? t.bar() : mkBtn({ a: t.id, icon: t.icon, name: t.name, on })) + (on && mk.more && t.more ? `<div class="mk-po" role="group" aria-label="${t.name}" data-for="${t.id}">${t.more()}</div>` : "");
  }).join("");
  // beside the button it belongs to
  const po = $("mkt").querySelector<HTMLElement>(".mk-po");
  const b = po && $("mkt").querySelector<HTMLElement>(`[data-a="${po.dataset.for}"]`);
  if (po && b) {
    po.style.setProperty("--at", b.offsetTop + "px");
  }
  if (had) {
    $("mkt").querySelector<HTMLElement>(`[data-a="${had}"]`)?.focus({ preventScroll: true });
  }
}
/** the buttons on the bar that aren't tools: colours and such. "h2": the one named h, with 2 */
const mkActs: Record<string, (n: number) => void> = {};

function mkPick(t: MkToolId) {
  mkLeave();
  const again = mk.tool === t;
  mk.more = again && !mk.more && !!mkTool()?.more;
  if (!again) {
    mkTool()?.end?.();
    mk.tool = t;
  }
  mkFresh();
}
$("mkt").onclick = e => {
  const a = (e.target as Element).closest<HTMLElement>("[data-a]")?.dataset.a || "";
  if (mkTools.some(t => t.id === a)) {
    mkPick(a as MkToolId);
  } else {
    mkActs[a.replace(/\d+$/, "")]?.(+a.replace(/^\D+/, ""));
  }
};
$("mku").onclick = () => mkBack("undo");
$("mkr").onclick = () => mkBack("redo");

/** opens or closes the tools */
function mkToggle(on = !mk.on) {
  if (on === mk.on) {
    return;
  }
  bpTnEnd();
  if (on && bp.tool) {
    bpTool(bp.tool);
  }
  if (on) {
    // when they weren't there yet as the book opened, or didn't come
    mkLineLoad();
  }
  mkLeave();
  mkTool()?.end?.();
  mk.on = on;
  if (!on) {
    mkCloses.forEach(f => f());
  }
  mk.more = false;
  mkFresh();
  // the pages got a little less room, or more
  bpGo(bpSl(), false);
  if (bp.fit) {
    bpFit();
  }
  if (on && !LS.get("mkTip", "")) {
    LS.set("mkTip", "1");
    toast("Drag over the text to mark it. " + (clSignedIn() ? "Your marks are on all your devices." : "Sign in to have your marks on all your devices."), 5000);
  }
}
/** the book opens: its marks are read again, as another tab may have changed them */
function mkOpen() {
  mk.pen = false;
  mk.undo = [];
  mk.redo = [];
  void mkLoad(true).then(() => mkFresh());
  mkBar();
}
function mkClose() {
  mkToggle(false);
  void mkSyncNow();
}

/* ---- the lines of text on a page, when they are known (scripts/books/lines.py): the volume b1l, page 1 for the textbook and 2
   for the workbook, each {"12": [[left, top, width, height, column], …]} in ten thousandths of the page ---- */

type MkLine = [x: number, y: number, w: number, h: number, col: number];
const mkLineVols = new Map<string, Record<string, MkLine[]>>();
function mkLineLoad() {
  const vol = `b${bp.book}l`, key = `b${bp.book}${bp.kind}`;
  if (mkLineVols.has(key) || !bpVols()[vol]) {
    return;
  }
  mkLineVols.set(key, {});
  lsPage(vol, bp.kind === "t" ? 1 : 2).then(b => b.text()).then(t => {
    const all = JSON.parse(t) as Record<string, MkLine[]>;
    for (const p in all) {
      all[p] = all[p].map(l => l.map((n, i) => i < 4 ? n / 1e4 : n) as MkLine);
    }
    mkLineVols.set(key, all);
  }).catch(() => mkLineVols.delete(key));
}
const mkLinesOf = (page: string): MkLine[] => {
  const [vol, n] = page.split("/");
  return mkLineVols.get(vol)?.[n] || [];
};
/** The line at a point, or in its own column the one nearest to it; -1: none. page: how large it is on screen, as a finger that
    starts a little before a line or under it means that line, however small the page is. */
function mkLineAt(L: MkLine[], x: number, y: number, col?: number, page?: DOMRect) {
  let best = -1;
  let far = 9;
  const dx = Math.max(.03, 28 / (page?.width || 1e4)), dy = Math.max(.012, 14 / (page?.height || 1e4));
  L.forEach((l, i) => {
    const up = Math.max(l[1] - y, y - l[1] - l[3], 0), side = Math.max(l[0] - x, x - l[0] - l[2], 0);
    if (col === undefined ? side > dx || up > dy : l[4] !== col) {
      return;
    }
    // of two beside each other, the one under the hand
    const d = up + side / (col === undefined ? 4 : 1000);
    if (d < far) {
      best = i;
      far = d;
    }
  });
  return best;
}
const r4 = (n: number) => Math.round(Math.min(1, Math.max(0, n)) * 1e4) / 1e4;
/** the boxes over the text from x0 on line i to x1 on line j, whichever comes first */
function mkBoxes(L: MkLine[], i: number, x0: number, j: number, x1: number): [number, number, number, number][] {
  if (j < i || i === j && x1 < x0) {
    [i, x0, j, x1] = [j, x1, i, x0];
  }
  const out: [number, number, number, number][] = [];
  if (i === j) {
    // along one row: also what is beside it in a column of its own (a number and its sentence, a table), once the stroke is well over it
    const m = L[i];
    const over = (l: MkLine) => Math.min(l[0] + l[2], x1) - Math.max(l[0], x0);
    const row = L.filter(l => Math.min(l[1] + l[3], m[1] + m[3]) - Math.max(l[1], m[1]) > Math.min(l[3], m[3]) / 2 && (l === m ? over(l) > .004 : over(l) > Math.min(.03, l[2] * .6)));
    return row.sort((a, b) => a[0] - b[0]).slice(0, 60).map(l => {
      const a = Math.max(l[0] - .004, x0), b = Math.min(l[0] + l[2] + .004, x1);
      return [r4(a), r4(l[1]), r4(b - a), r4(l[3])];
    });
  }
  for (let n = i; n <= j; n++) {
    const [x, y, w, h, col] = L[n];
    // a column can hold two halves side by side, under one wide line: what is beside both ends isn't meant
    const under = (o: MkLine) => x < o[0] + o[2] && x + w > o[0];
    if (col !== L[i][4] || !under(L[i]) && !under(L[j])) {
      continue;
    }
    const l = x - .004, r = x + w + .004;
    const a = n === i ? Math.min(r, Math.max(l, x0)) : l;
    const b = n === j ? Math.max(l, Math.min(r, x1)) : r;
    if (b - a > .004) {
      out.push([r4(a), r4(y), r4(b - a), r4(h)]);
    }
  }
  return out.slice(0, 60);
}

/* ---- the marker ---- */

const MK_INK = ["Yellow", "Orange", "Pink", "Blue"];
const mkPens = () => MK_INK.map((n, i) => mkBtn({ a: "hc" + i, icon: "pen2", name: n + " marker", cls: "mk-pn", on: mk.tool === "h" && mk.c === i, style: `--p:var(--mk-${i})` })).join("");
mkActs.hc = i => {
  mkLeave();
  if (mk.tool !== "h") {
    mkTool()?.end?.();
  }
  mk.tool = "h";
  mk.c = i;
  mk.more = false;
  LS.set("mkC", String(i));
  mkFresh();
};
mk.c = Math.min(3, +LS.get("mkC", "0") || 0);
mkAdd({
  id: "h", icon: "pen2", name: "Marker", gap: true,
  // all four on a computer; on a phone one, whose second press shows them
  bar: () => mkBtn({ a: "h", icon: "pen2", name: `Marker, ${MK_INK[mk.c].toLowerCase()}`, cls: "mk-pn mk-1", on: mk.tool === "h", more: mk.tool === "h" && mk.more, style: `--p:var(--mk-${mk.c})` }) + `<span class="mk-4">${mkPens()}</span>`,
  more: mkPens,
  draw: (at) => {
    const L = mkLinesOf(at.page);
    const page = at.cell.getBoundingClientRect();
    const on = L.some(l => at.x >= l[0] && at.x <= l[0] + l[2] && at.y >= l[1] && at.y <= l[1] + l[3]);
    const r: BookMark = { id: newId(), page: at.page, k: "h", look: { c: mk.c, b: [] }, t: 0, p: 0 };
    return {
      move: (x, y) => {
        /* over text it covers whole lines from here to there; elsewhere it is a straight stroke, as high as a line */
        // begun beside the text, it means the line it goes to, not one it leaves
        const reach = on ? 0 : 28 / page.width;
        const i = mkLineAt(L, Math.max(at.x - reach, Math.min(at.x + reach, x)), at.y, undefined, page);
        const j = i < 0 ? -1 : mkLineAt(L, x, y, L[i][4]);
        r.look = { c: mk.c, b: i < 0 ? [[r4(Math.min(at.x, x)), r4(at.y - .012), r4(Math.abs(x - at.x)), .024]] : mkBoxes(L, i, at.x, j, x) };
        mk.as.set(r.id, r.look.b!.length ? r : mkGone(r));
      },
      up: (_x, _y, _e, moved) => {
        mk.as.clear();
        if (moved && r.look.b!.some(b => b[2] > .005) && mkRoom(200)) {
          mkStep([r]);
        }
      },
    };
  },
});

/* ---- the eraser: takes away what it is drawn over, a whole mark (or stroke) at a time ---- */

/** how a kind is rubbed at a point: the mark as it is after that, or null when it isn't there. cell: the page's size on screen */
const mkRub: Partial<Record<MarkKind, (r: BookMark, x: number, y: number, box: DOMRect) => BookMark | null>> = {
  h: (r, x, y) => r.look.b!.some(b => x > b[0] - .006 && x < b[0] + b[2] + .006 && y > b[1] - .004 && y < b[1] + b[3] + .004) ? mkGone(r) : null,
};
mkAdd({
  id: "e", icon: "eraser", name: "Eraser",
  draw: at => {
    const box = at.cell.getBoundingClientRect();
    const hit = (x: number, y: number) => mkOn(at.page).forEach(r => {
      const to = mkRub[r.k]?.(r, x, y, box);
      if (to) {
        mk.as.set(r.id, to);
      }
    });
    let [px, py] = [at.x, at.y];
    hit(px, py);
    return {
      move: (x, y) => {
        // a quick hand skips: every few pixels on the way count
        const n = Math.ceil(Math.hypot((x - px) * box.width, (y - py) * box.height) / 6);
        for (let i = 1; i <= n; i++) {
          hit(px + (x - px) * i / n, py + (y - py) * i / n);
        }
        [px, py] = [x, y];
      },
      up: () => {
        const l = [...mk.as.values()];
        mk.as.clear();
        if (l.length) {
          mkStep(l);
        }
      },
    };
  },
});

/* ---- hands on the page ---- */

/** kinds that can be pressed themselves (a note's pin, a text box): whether the press is theirs */
const mkPress: ((el: HTMLElement, at: MkSpot, e: PointerEvent) => MkHand | null)[] = [];
{
  const box = $("bps");
  const down = new Set<number>();
  let at: MkSpot | null = null;
  let from = [0, 0];
  let moved = false;
  /** the pointer that draws */
  let who = -1;
  let frame = 0;
  const spot = (cell: HTMLElement, e: PointerEvent): [number, number] => {
    const r = cell.getBoundingClientRect();
    return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))];
  };
  const end = () => {
    mk.hand = null;
    at = null;
    who = -1;
    cancelAnimationFrame(frame);
    if (mk.stale) {
      mk.stale = false;
      mkFresh();
    }
  };
  const drop = () => {
    const h = mk.hand;
    if (h) {
      h.drop?.();
      mk.as.clear();
      mk.stale = true;
    }
    end();
  };
  /** a finger while a pen writes: it moves the page, or turns it with a swipe */
  const pan = (e: PointerEvent): MkHand => {
    const view = $("bps").children[bpSl()];
    let [x, y] = [e.clientX, e.clientY];
    const t = e.timeStamp;
    return {
      move: (_x, _y, m) => {
        view.scrollBy(x - m.clientX, y - m.clientY);
        [x, y] = [m.clientX, m.clientY];
      },
      up: (_x, _y, u) => {
        const dx = u.clientX - e.clientX, dy = u.clientY - e.clientY;
        if (bp.zoom === 1 && Math.abs(dx) > 1.5 * Math.abs(dy) && (Math.abs(dx) > 60 || Math.abs(dx) > 24 && u.timeStamp - t < 250)) {
          bpGo(bpSl() + (dx < 0 ? 1 : -1));
        }
      },
    };
  };
  box.addEventListener("pointerdown", e => {
    if (bp.tool === "lens") {
      bpLens(e);
      return;
    }
    if (e.pointerType === "touch") {
      down.add(e.pointerId);
    }
    // two fingers zoom and move the page: what the first began is let go
    if (down.size > 1 && e.pointerType === "touch") {
      if (mk.hand && who !== -1 && down.has(who)) {
        drop();
      }
      return;
    }
    /* a page still turning is there at once for a hand that wants to write: meanwhile its place may be empty */
    let t = e.target as Element;
    if (mk.on && !bpTnBox.hidden) {
      bpTnEnd();
      t = document.elementFromPoint(e.clientX, e.clientY) || t;
    }
    const cell = t.closest<HTMLElement>(".bp-c");
    if (!mk.hand) {
      at = null;
    }
    if (mk.hand || e.button || !cell?.querySelector("img") || t.closest(".ba-b,.mk-xb,.mk-sb")) {
      return;
    }
    const pen = e.pointerType === "pen";
    const [x, y] = spot(cell, e);
    at = { cell, page: bpHlKey(+cell.dataset.k!), x, y };
    from = [e.clientX, e.clientY];
    moved = false;
    const on = t.closest<HTMLElement>("[data-m]");
    /* a press beside what is being written ends the writing, and does nothing else unless it draws */
    mk.shut = !!mkW.id && on?.dataset.m !== mkW.id;
    if (mk.shut) {
      mkLeave();
      mkFresh();
    }
    let h: MkHand | null = null;
    if (mk.more) {
      mk.more = false;
      mkBar();
    }
    for (const f of on ? mkPress : []) {
      h ||= f(on!, at, e);
    }
    // a tap on something written makes nothing new there
    mk.shut ||= !!on && !h;
    if (!h && on && mkTyping(e.target)) {
      // in the text being written: the browser puts the cursor there
      return;
    }
    if (!h && mkDraws()) {
      if (pen) {
        mk.pen = true;
        mk.penAt = e.timeStamp;
      } else if (mk.pen && e.pointerType === "touch") {
        // the side of the hand that writes, not a finger
        if (e.timeStamp - mk.penAt < 400) {
          return;
        }
        mk.hand = pan(e);
      }
      h = mk.hand || mkTool()!.draw!(at, e);
    }
    if (!h) {
      return;
    }
    mk.hand = h;
    who = e.pointerId;
    if (!mkTyping(e.target)) {
      e.preventDefault();
    }
    box.setPointerCapture(e.pointerId);
  });
  box.addEventListener("pointermove", e => {
    if (bp.tool === "lens") {
      bpLens(e);
      return;
    }
    if (!mk.hand || e.pointerId !== who || !at) {
      return;
    }
    if (e.pointerType === "pen") {
      mk.penAt = e.timeStamp;
    }
    moved ||= Math.hypot(e.clientX - from[0], e.clientY - from[1]) > (mk.tool === "i" && mk.on ? 0 : 5);
    if (!moved) {
      return;
    }
    const { cell } = at;
    // a quick hand sends several points at once
    const l = e.getCoalescedEvents?.() || [];
    (l.length ? l : [e]).forEach(m => mk.hand!.move?.(...spot(cell, m), m));
    if (!mk.hand.own) {
      cancelAnimationFrame(frame);
      const k = +cell.dataset.k!;
      frame = requestAnimationFrame(() => mkPaint(k));
    }
  });
  /* After a finger's tap the browser sends a click too, to whatever is there by then: the sheet that just opened under the
     finger, or a button of the bar beside what was just selected. That one isn't meant for them, and would take the keys away */
  let tapped = { x: 0, y: 0, t: -1000 };
  const ghost = (e: MouseEvent) => {
    if (performance.now() - tapped.t < 500 && Math.hypot(e.clientX - tapped.x, e.clientY - tapped.y) < 12 && (e.target as Element).closest?.("#bp")) {
      e.preventDefault();
      e.stopPropagation();
    }
  };
  document.addEventListener("mousedown", ghost, true);
  document.addEventListener("click", ghost, true);
  const up = (e: PointerEvent) => {
    down.delete(e.pointerId);
    if (at && e.type === "pointerup" && e.pointerType !== "mouse" && (mk.hand ? e.pointerId === who : mk.on)) {
      tapped = { x: e.clientX, y: e.clientY, t: performance.now() };
    }
    if (mk.hand && e.pointerId === who && at) {
      const h = mk.hand, s = at;
      if (e.type === "pointercancel") {
        drop();
        return;
      }
      end();
      h.up?.(...spot(s.cell, e), e, moved);
      mk.as.clear();
      mkPaint(+s.cell.dataset.k!);
      return;
    }
    if (e.type === "pointerup" && at && !mk.hand && who === -1 && !down.size && mk.on && Math.hypot(e.clientX - from[0], e.clientY - from[1]) < 8) {
      const s = at;
      at = null;
      if (!mk.shut) {
        mkTool()?.tap?.(s);
      }
    }
  };
  // also when it ends outside the pages
  addEventListener("pointerup", up);
  addEventListener("pointercancel", up);
  let placed = 0;
  box.addEventListener("scroll", () => {
    cancelAnimationFrame(placed);
    placed = requestAnimationFrame(() => mkPlaces.forEach(f => f()));
  }, { passive: true, capture: true });
  box.addEventListener("pointerleave", () => $("bpz").classList.add("hid"));
  /* two fingers with a drawing tool: they move the page too, which the browser does otherwise. The zoom is in book-pages.ts */
  let mid = [0, 0];
  const middle = (t: TouchList) => [(t[0].clientX + t[1].clientX) / 2, (t[0].clientY + t[1].clientY) / 2];
  box.addEventListener("touchstart", e => {
    if (e.touches.length === 2) {
      mid = middle(e.touches);
    }
  }, { passive: true });
  box.addEventListener("touchmove", e => {
    if (e.touches.length === 2 && mkDraws()) {
      const m = middle(e.touches);
      box.children[bpSl()].scrollBy(mid[0] - m[0], mid[1] - m[1]);
      mid = m;
    }
  }, { passive: true });
}
document.addEventListener("keydown", e => {
  if ($("bp").classList.contains("hid") || !(e.ctrlKey || e.metaKey) || e.altKey || mkTyping(e.target) || !mk.on) {
    return;
  }
  const key = e.key.toLowerCase();
  if (key === "z" || key === "y") {
    e.preventDefault();
    mkBack(key === "y" || e.shiftKey ? "redo" : "undo");
  }
});
/** Esc: the tools' own things go first, then the tools. False: nothing was open */
function mkEsc(): boolean {
  if (mkEscs.some(f => f())) {
    return true;
  }
  if (mk.more) {
    mk.more = false;
    mkBar();
  } else if (mk.on) {
    mkToggle(false);
  } else {
    return false;
  }
  return true;
}
