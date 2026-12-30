/* ---------- Marks and notes on the book pages: the tool to select (2026-12-30) ----------
   Press one thing, or draw a loop around several. What is selected has a frame: drag inside it to move it all, pull the square
   corner to make handwriting and text larger or smaller, and use the bar for colour, text size, a copy, or to delete.
   A second press on a note or a text box writes in it. Marker stays on its line of text: its corner makes it longer or
   shorter instead. Handwriting is picked up a piece at a time, or with a loop just the strokes in it: those become a piece of
   their own once something is done with them, and are erased from the one they were in. */

/** what is selected: a mark's id, with the strokes of a piece when it isn't all of it */
const mkSel = new Map<string, number[] | null>();
/** the colours are open on its bar */
let mkSelC = false;

/** what is selected as marks of their own, and what stays behind of the pieces some strokes are taken from */
function mkTaken(): { L: BookMark[]; rest: BookMark[] } {
  const L: BookMark[] = [];
  const rest: BookMark[] = [];
  mkSel.forEach((some, id) => {
    const r = mkRows?.get(id);
    if (!r || r.gone) {
      return;
    }
    if (!some) {
      L.push(r);
      return;
    }
    const ink = some.map(i => r.ink![i]);
    // the same strokes taken on two devices are the same piece
    L.push({ id: id.split("~")[0] + "~" + fp(JSON.stringify(ink)), page: r.page, k: "i", look: { ...r.look }, ink, t: 0, p: 0 });
    rest.push(mkOff(r, some));
  });
  return { L, rest };
}
function mkSelect(l: Iterable<[string, number[] | null]>) {
  mkSel.clear();
  for (const [id, some] of l) {
    mkSel.set(id, some);
  }
  mkSelC = false;
  mkFrame();
}
const mkUnselect = () => {
  if (mkSel.size) {
    mkSelect([]);
  }
};
/** changes what is selected, in one step; it stays selected */
function mkSelStep(L: BookMark[], rest: BookMark[]) {
  mkSel.clear();
  L.forEach(r => mkSel.set(r.id, null));
  mkStep([...L, ...rest]);
}

/* ---- where things are ---- */

type MkBox = [left: number, top: number, right: number, bottom: number];
function mkBoxOf(r: BookMark, cell: HTMLElement): MkBox {
  const l = r.look;
  if (r.k === "i") {
    return mkInkBox(r);
  }
  if (r.k === "h") {
    return [Math.min(...l.b!.map(b => b[0])), Math.min(...l.b!.map(b => b[1])), Math.max(...l.b!.map(b => b[0] + b[2])), Math.max(...l.b!.map(b => b[1] + b[3]))];
  }
  const { width, height } = cell.getBoundingClientRect();
  if (r.k === "n") {
    return [l.x! - 14 / width, l.y! - 14 / height, l.x! + 14 / width, l.y! + 14 / height];
  }
  const e = cell.querySelector<HTMLElement>(`.mk-x[data-m="${r.id}"]`);
  return [l.x!, l.y!, l.x! + l.w!, l.y! + (e?.offsetHeight || l.s! / 100 * 1.35 * width) / height];
}
const mkAround = (L: BookMark[], cell: HTMLElement): MkBox => L.map(r => mkBoxOf(r, cell)).reduce((a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]);
const mkIn = (b: MkBox, x: number, y: number, dx = 0, dy = dx) => x > b[0] - dx && x < b[2] + dx && y > b[1] - dy && y < b[3] + dy;
const mkCellOf = (page: string) => [...$("bps").querySelectorAll<HTMLElement>("[data-k]")].find(c => bpHlKey(+c.dataset.k!) === page);

/** the thing at a point: the one on top */
function mkAtPoint(at: MkSpot, x = at.x, y = at.y): BookMark | undefined {
  const { width, height } = at.cell.getBoundingClientRect();
  const tall = height / width;
  const l = mkOn(at.page).reverse();
  return l.find(r => r.k === "n" && Math.hypot((r.look.x! - x) * width, (r.look.y! - y) * height) < 22)
    || l.find(r => r.k === "x" && mkIn(mkBoxOf(r, at.cell), x, y))
    || l.find(r => r.k === "i" && mkStrokes(r).some(([s]) => mkFar(mkAbs(r, s, tall), x * 1000, y * 1000 * tall) < Math.max(12, 14000 / width)))
    || l.find(r => r.k === "h" && r.look.b!.some(b => mkIn([b[0], b[1], b[0] + b[2], b[1] + b[3]], x, y, .004)));
}
/** what a loop holds: strokes that are mostly in it, and anything else whose middle is */
function mkLooped(at: MkSpot, q: number[][]): [string, number[] | null][] {
  const box = at.cell.getBoundingClientRect();
  const tall = box.height / box.width;
  const inside = (x: number, y: number) => q.reduce((n, a, i) => {
    const b = q[(i + 1) % q.length];
    return a[1] > y !== b[1] > y && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0] ? !n : n;
  }, false);
  return mkOn(at.page).flatMap((r): [string, number[] | null][] => {
    if (r.k !== "i") {
      const b = mkBoxOf(r, at.cell);
      return inside((b[0] + b[2]) * 500, (b[1] + b[3]) * 500 * tall) ? [[r.id, null]] : [];
    }
    const all = mkStrokes(r);
    const some = all.filter(([s]) => {
      // also between its points: a straight stroke has only two
      const p = mkAbs(r, s, tall);
      const on = p.flatMap((a, i) => [0, .25, .5, .75].map(t => p[i + 1] ? [a[0] + (p[i + 1][0] - a[0]) * t, a[1] + (p[i + 1][1] - a[1]) * t] : a));
      return on.filter(([x, y]) => inside(x, y)).length > on.length / 2;
    }).map(([, i]) => i);
    return some.length ? [[r.id, some.length === all.length ? null : some]] : [];
  });
}

/* ---- the frame and its bar ---- */

/** draws the frame around what is selected; L: as it would be, while it is dragged */
function mkFrame(L?: BookMark[]) {
  $("bps").querySelectorAll(".mk-sf,.mk-sb").forEach(e => e.remove());
  const drag = !!L;
  L ||= mkTaken().L;
  const cell = L.length ? mkCellOf(L[0].page) : undefined;
  if (!L.length || !cell?.querySelector("img")) {
    return;
  }
  const b = mkAround(L, cell);
  const only = (...ks: MarkKind[]) => L.every(r => ks.includes(r.k));
  const one = L.length === 1 ? L[0] : null;
  const grip = (g: string, name: string) => `<i class="mk-gr${g === "w" ? "" : " mk-gc"}" data-g="${g}" title="${name}"></i>`;
  const f = document.createElement("div");
  f.className = "mk-sf" + (one?.k === "x" ? " two" : "");
  [f.style.left, f.style.top, f.style.width, f.style.height] = [b[0], b[1], b[2] - b[0], b[3] - b[1]].map(mkPct);
  f.innerHTML = (one?.k === "x" ? grip("w", "Wider or narrower") : "") + (only("i", "x") ? grip("s", "Larger or smaller") : one?.k === "h" ? grip("e", "Longer or shorter") : "");
  cell.append(f);
  if (drag) {
    return;
  }
  const wash = only("h"), pens = only("i", "x");
  const bar = document.createElement("div");
  bar.className = "mk-sb";
  bar.setAttribute("role", "toolbar");
  bar.setAttribute("aria-label", "What is selected");
  const names = wash ? MK_INK : MK_PENS;
  const ink = (c: number) => wash ? `--p:var(--mk-${c})` : mkInk(c);
  const dot = (a: string, name: string, c: number, on?: boolean) => `<button class="ib" type="button" data-a="${a}" aria-label="${name}" title="${name}"${on === undefined ? "" : ` aria-pressed="${on}"`}><b class="mk-dot" style="${ink(c)}"></b></button>`;
  const x = L.find(r => r.k === "x");
  bar.innerHTML = mkSelC && (wash || pens) ? names.map((n, c) => dot("c" + c, n, c, L.every(r => (r.look.c || 0) === c))).join("")
    : (wash || pens ? dot("colour", "Colour", L[0].look.c || 0) : "") + (x ? mkAa(x.look.s!) : "") + (L.some(r => r.k === "h") ? "" : mkBtn({ a: "copy", icon: "copy", name: "Copy" })) + mkBtn({ a: "del", icon: "trash", name: "Delete" });
  cell.append(bar);
  /* above it, or under it near the top, and always in the part of the page that is on the screen */
  const c = cell.getBoundingClientRect(), v = $("bps").getBoundingClientRect();
  const w = bar.offsetWidth || bar.children.length * 44 + 8, h = 54;
  const [left, right] = [Math.max(0, v.left - c.left) + 4, Math.min(c.width, v.right - c.left) - w - 4];
  const [top, foot] = [Math.max(0, v.top - c.top) + 4, Math.min(c.height, v.bottom - c.top) - h - 4];
  const over = b[1] * c.height - h - 10, under = b[3] * c.height + 28;
  bar.style.left = Math.max(left, Math.min(right, (b[0] + b[2]) / 2 * c.width - w / 2)) + "px";
  bar.style.top = (over >= top ? Math.min(over, foot) : under <= foot ? under : top) + "px";
}
mkFreshs.push(() => {
  mkSel.forEach((some, id) => {
    const r = mkRows?.get(id);
    // deleted or rubbed out elsewhere meanwhile
    if (!r || r.gone || some?.some(i => r.off?.includes(i) || !r.ink?.[i])) {
      mkSel.delete(id);
    }
  });
  mkFrame();
});
mkPlaces.push(() => mkSel.size && !mk.hand && mkFrame());
mkLeaves.push(mkUnselect);
mkEscs.push(() => {
  const was = mkSel.size > 0;
  mkUnselect();
  return was;
});

function mkSelDel() {
  const l = [...mkSel].flatMap(([id, some]) => {
    const r = mkRows?.get(id);
    return r ? [some ? mkOff(r, some) : mkGone(r)] : [];
  });
  mkSel.clear();
  if (l.length) {
    mkStep(l);
  }
}
$("bps").addEventListener("click", e => {
  const b = (e.target as Element).closest<HTMLElement>(".mk-sb button");
  if (!b) {
    return;
  }
  const { L, rest } = mkTaken();
  const a = b.dataset.a || "";
  if (b.dataset.by) {
    const l = L.map(r => r.k === "x" ? { ...r, look: { ...r.look, s: mkSizeTo(r.look.s!, +b.dataset.by!) } } : r);
    LS.set("mkS", String(l.find(r => r.k === "x")!.look.s));
    mkSelStep(l, rest);
  } else if (a === "colour") {
    mkSelC = true;
    mkFrame();
    $("bps").querySelector<HTMLElement>(".mk-sb button")?.focus({ preventScroll: true });
  } else if (/^c\d$/.test(a)) {
    mkSelC = false;
    mkSelStep(L.map(r => ({ ...r, look: { ...r.look, c: +a[1] } })), rest);
  } else if (a === "del") {
    mkSelDel();
  } else if (a === "copy" && mkRoom(L.reduce((n, r) => n + mkSize(r), 0))) {
    const l = L.map(r => ({ ...r, id: newId(), t: 0, p: 0, dup: undefined }));
    mkSelStep(mkShift(l, mkCellOf(l[0].page)!, .04, .03), []);
  }
});
document.addEventListener("keydown", e => {
  if ((e.key === "Delete" || e.key === "Backspace") && mkSel.size && !mkTyping(e.target) && !$("bp").classList.contains("hid")) {
    e.preventDefault();
    mkSelDel();
  }
});

/* ---- moving and sizing ---- */

/** things moved by a part of the page, as far as they stay on it; marker stays on its line */
function mkShift(L: BookMark[], cell: HTMLElement, dx: number, dy: number, b = mkAround(L.filter(r => r.k !== "h"), cell)): BookMark[] {
  dx = Math.max(-Math.max(0, b[0]), Math.min(Math.max(0, 1 - b[2]), dx));
  dy = Math.max(-Math.max(0, b[1]), Math.min(Math.max(0, 1 - b[3]), dy));
  return L.map(r => r.k === "h" ? r : { ...r, look: { ...r.look, x: r5(r.look.x! + dx), y: r5(r.look.y! + dy) } });
}
const r5 = (n: number) => Math.round(n * 1e5) / 1e5;
/** things made k times as large, from the corner (x, y) */
const mkGrow = (L: BookMark[], k: number, x: number, y: number): BookMark[] => L.map(r => {
  const l = r.look;
  const at = { ...l, x: r5(x + (l.x! - x) * k), y: r5(y + (l.y! - y) * k) };
  return { ...r, look: r.k === "i" ? { ...at, f: r5((l.f || 1) * k) } : { ...at, w: r5(l.w! * k), s: Math.round(l.s! * k * 100) / 100 } };
});
/** a marker mark up to a point: along the lines it is on, or just longer */
function mkUpTo(r: BookMark, x: number, y: number): BookMark {
  const L = mkLinesOf(r.page), b = r.look.b![0];
  const i = L.findIndex(l => Math.abs(l[1] - b[1]) < .0006 && b[0] > l[0] - .01 && b[0] < l[0] + l[2] + .01);
  let to: typeof r.look.b = [[b[0], b[1], r4(Math.max(.01, x - b[0])), b[3]]];
  if (i >= 0) {
    const near = mkLineAt(L, x, y, L[i][4]);
    // never back past where it starts
    const j = L[near][1] < L[i][1] ? i : near;
    to = mkBoxes(L, i, b[0], j, j === i ? Math.max(x, b[0] + .015) : x);
  }
  return to.length ? { ...r, look: { ...r.look, b: to } } : r;
}

mkAdd({
  id: "s", icon: "select", name: "Select",
  end: mkUnselect,
  draw: (at, e) => {
    if (mkW.id) {
      mkLeave();
      mkFresh();
    }
    const how = (e.target as HTMLElement).closest<HTMLElement>(".mk-sf [data-g]")?.dataset.g;
    let { L, rest } = mkTaken();
    let b = L.length && L[0].page === at.page ? mkAround(L, at.cell) : null;
    let fresh = false;
    if (!how && !(b && mkIn(b, at.x, at.y, .015, .01))) {
      const hit = mkAtPoint(at);
      if (!hit) {
        return mkLoop(at);
      }
      mkSelect([[hit.id, null]]);
      ({ L, rest } = mkTaken());
      b = mkAround(L, at.cell);
      fresh = true;
    }
    const box = b!;
    const still = how ? null : L.some(r => r.k !== "h") ? mkAround(L.filter(r => r.k !== "h"), at.cell) : null;
    let to: BookMark[] | null = null;
    let frame = 0;
    const k = +at.cell.dataset.k!;
    return {
      own: true,
      move: (x, y) => {
        const [dx, dy] = [x - at.x, y - at.y];
        if (how === "w") {
          to = L.map(r => ({ ...r, look: { ...r.look, w: r4(Math.min(1 - r.look.x!, Math.max(.05, r.look.w! + dx))) } }));
        } else if (how === "s") {
          const [w, h] = [box[2] - box[0], box[3] - box[1]];
          const big = Math.min((1 - box[0]) / w, (1 - box[1]) / h, Math.max(.3, (w + dx) / w, (h + dy) / h));
          /* letters and writing stay well within what the server takes, however often they are made smaller or larger:
             one it refuses would hold up every sync */
          const s = L.map(r => r.k === "x" ? [r.look.s!, 1, 20] : [r.look.f || 1, .05, 50]);
          to = mkGrow(L, Math.max(Math.min(big, ...s.map(([n, , most]) => most / n)), ...s.map(([n, least]) => Math.min(1, least / n))), box[0], box[1]);
        } else if (how === "e") {
          to = [mkUpTo(L[0], x, y)];
        } else if (still) {
          to = mkShift(L, at.cell, dx, dy, still);
        } else {
          return;
        }
        [...to, ...rest].forEach(r => mk.as.set(r.id, r));
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(() => {
          mkPaint(k);
          mkFrame(to!);
        });
      },
      drop: () => cancelAnimationFrame(frame),
      up: (x, y) => {
        cancelAnimationFrame(frame);
        if (to) {
          mk.as.clear();
          mkSelStep(to, rest);
          return;
        }
        if (fresh || how) {
          return;
        }
        const one = L.length === 1 ? L[0] : null;
        if (one && (one.k === "n" || one.k === "x")) {
          mkWrite(one, false);
          return;
        }
        // pressed again inside the frame: the one thing there, or nothing
        const hit = mkAtPoint(at, x, y);
        mkSelect(hit ? [[hit.id, null]] : []);
      },
    };
  },
});
/** a loop drawn around things; a press on nothing lets go of what was selected */
function mkLoop(at: MkSpot): MkHand {
  mkUnselect();
  const box = at.cell.getBoundingClientRect();
  const tall = box.height / box.width;
  const q = [[at.x * 1000, at.y * 1000 * tall]];
  const svg = mkSvg("svg", { class: "mk-i mk-lo", viewBox: "0 0 1000 1000", "aria-hidden": "true" });
  const path = mkSvg("path", { d: "" });
  svg.append(path);
  at.cell.append(svg);
  return {
    own: true,
    move: (x, y) => {
      q.push([x * 1000, y * 1000 * tall]);
      path.setAttribute("d", "M" + q.map(a => a.map(n => n.toFixed(1)).join(" ")).join("L") + "Z");
    },
    drop: () => svg.remove(),
    up: (_x, _y, _e, moved) => {
      svg.remove();
      if (moved) {
        mkSelect(mkLooped(at, q));
      }
    },
  };
}
