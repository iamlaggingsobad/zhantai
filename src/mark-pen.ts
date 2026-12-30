/* ---------- Marks and notes on the book pages: the pen (2026-12-30) ----------
   Three inks and three widths. What is written in one go, close together, is one piece (a mark of its own, look and ink in
   shared/api.ts), so a word can be picked up whole; the eraser still takes one stroke at a time. A stroke is kept as the few
   points it needs, in half thousandths of the page's width from where its piece starts, and drawn as a smooth line
   through them: about 300 bytes a character, and sharp at every zoom.
   Strokes are only ever added to a piece, and erased ones listed (off): two devices' changes to it then simply add up. */

/** how wide each pen is, in thousandths of the page's width */
const MK_NIBS = [["Fine", 2.4], ["Medium", 4], ["Thick", 7]] as const;
/** written within this time (ms) and this near (thousandths of the page) of the stroke before: the same piece */
const MK_PAUSE = 2000;
const MK_NEAR = 90;
/** a piece gets no longer than this (the server takes 8,000 characters) */
const MK_PIECE = 6500;

const mkP = {
  c: 0,
  n: 1,
  last: null as { id: string; page: string; t: number; box: number[] } | null,
};
[mkP.c, mkP.n] = LS.get("mkI", "0,1").split(",").map(n => Math.min(2, Math.max(0, +n || 0)));

/** points as [x, y] pairs */
const mkPts = (s: number[]) => Array.from({ length: s.length / 2 }, (_, i): [number, number] => [s[2 * i], s[2 * i + 1]]);
const mkPaths = new WeakMap<number[], string>();
/** a stroke as a smooth line through its points; where it turns sharply it keeps the corner */
function mkSmooth(q: [number, number][]) {
  const f = (a: number[]) => a.map(n => +n.toFixed(1)).join(" ");
  if (q.length < 2) {
    return `M${f(q[0])}h.1`;
  }
  const len = (a: number[], b: number[]) => Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-6;
  const way = q.map((p, i) => {
    const a = q[i - 1], b = q[i + 1];
    if (!a || !b) {
      return [0, 0];
    }
    const u = [(p[0] - a[0]) / len(a, p), (p[1] - a[1]) / len(a, p)], v = [(b[0] - p[0]) / len(p, b), (b[1] - p[1]) / len(p, b)];
    if (u[0] * v[0] + u[1] * v[1] < .55) {
      return [0, 0];
    }
    const m = [u[0] + v[0], u[1] + v[1]], l = Math.hypot(...m);
    return [m[0] / l, m[1] / l];
  });
  return "M" + f(q[0]) + q.slice(1).map((p, i) => {
    const a = q[i], l = len(a, p) / 3;
    return `C${f([a[0] + way[i][0] * l, a[1] + way[i][1] * l])} ${f([p[0] - way[i + 1][0] * l, p[1] - way[i + 1][1] * l])} ${f(p)}`;
  }).join("");
}
/** the points a stroke needs: none left out is further than e from the line */
function mkThin(q: [number, number][], e: number): [number, number][] {
  if (q.length < 3) {
    return q;
  }
  const a = q[0], b = q[q.length - 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  let far = 0, at = 0;
  q.forEach((c, i) => {
    const d = len ? Math.abs((b[0] - a[0]) * (a[1] - c[1]) - (a[0] - c[0]) * (b[1] - a[1])) / len : Math.hypot(c[0] - a[0], c[1] - a[1]);
    if (d > far) {
      far = d;
      at = i;
    }
  });
  return far > e ? [...mkThin(q.slice(0, at + 1), e).slice(0, -1), ...mkThin(q.slice(at), e)] : [a, b];
}

const mkSvg = (tag: string, at: Record<string, string>) => {
  const e = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const k in at) {
    e.setAttribute(k, at[k]);
  }
  return e;
};
/** the strokes of a piece that aren't erased, by number */
const mkStrokes = (r: BookMark) => r.ink!.map((s, i) => [s, i] as const).filter(([, i]) => !r.off?.includes(i));
mkDraw.i = r => {
  const e = mkSvg("svg", { class: "mk-i", "data-m": r.id, "data-c": String(r.look.c || 0), viewBox: "0 0 2000 2000", "aria-hidden": "true", style: `left:${mkPct(r.look.x!)};top:${mkPct(r.look.y!)}` });
  const g = mkSvg("g", { transform: `scale(${r.look.f || 1})`, "stroke-width": String(2 * MK_NIBS[r.look.n ?? 1][1]) });
  g.append(...mkStrokes(r).map(([s, i]) => {
    let d = mkPaths.get(s);
    if (!d) {
      mkPaths.set(s, d = mkSmooth(mkPts(s)));
    }
    return mkSvg("path", { d, "data-s": String(i) });
  }));
  e.append(g);
  return [e];
};

/** how high a page is for its width */
function mkTall(page: string) {
  const c = [...$("bps").querySelectorAll<HTMLElement>("[data-k]")].find(x => x.querySelector("img") && bpHlKey(+x.dataset.k!) === page)?.getBoundingClientRect();
  return c?.width && c.height ? c.height / c.width : 1.414;
}
/** where a stroke's points are on the page: thousandths of its width, both ways */
const mkAbs = (r: BookMark, s: number[], tall: number) => mkPts(s).map(([x, y]) => [r.look.x! * 1000 + x / 2 * (r.look.f || 1), r.look.y! * 1000 * tall + y / 2 * (r.look.f || 1)]);
/** how far a point is from a line through points */
function mkFar(q: number[][], x: number, y: number) {
  return Math.min(...q.map((a, i) => {
    const b = q[i + 1] || a;
    const l = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2;
    const t = l ? Math.min(1, Math.max(0, ((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1])) / l)) : 0;
    return Math.hypot(x - a[0] - t * (b[0] - a[0]), y - a[1] - t * (b[1] - a[1]));
  }));
}
/** a piece without some of its strokes; with none left it is gone */
function mkOff(r: BookMark, more: number[]): BookMark {
  const off = [...new Set([...(r.off || []), ...more])].sort((a, b) => a - b);
  return off.length === r.ink!.length ? mkGone({ ...r, off }) : { ...r, off };
}
mkRub.i = (r, x, y, box) => {
  const tall = box.height / box.width;
  const hit = mkStrokes(r).filter(([s]) => mkFar(mkAbs(r, s, tall), x * 1000, y * 1000 * tall) < 8 + MK_NIBS[r.look.n ?? 1][1] * (r.look.f || 1) / 2).map(([, i]) => i);
  return hit.length ? mkOff(r, hit) : null;
};
/* undo and redo can't take a stroke off the list of erased ones, as another device may have erased it too: what the step
   took away is written again, and what it added is erased */
mkBackAs.i = (now, from, to) => {
  const has = (r: BookMark) => mkStrokes(r).map(([s]) => JSON.stringify(s));
  const [f, t] = [has(from), has(to)];
  const add = mkStrokes(to).map(([s]) => s).filter(s => !f.includes(JSON.stringify(s)) && !has(now).includes(JSON.stringify(s)));
  const out = mkStrokes(now).filter(([s]) => f.includes(JSON.stringify(s)) && !t.includes(JSON.stringify(s))).map(([, i]) => i);
  return mkOff({ ...now, ink: [...now.ink!, ...add] }, out);
};

/* ---- writing ---- */

const mkInk = (c: number) => `--p:var(--pen-${c})`;
mkActs.ic = c => {
  mkP.c = c;
  LS.set("mkI", mkP.c + "," + mkP.n);
  mkBar();
};
mkActs.iw = n => {
  mkP.n = n;
  LS.set("mkI", mkP.c + "," + mkP.n);
  mk.more = false;
  mkBar();
};
mkAdd({
  id: "i", icon: "pen", name: "Pen",
  bar: () => mkBtn({ a: "i", icon: "pen", name: `Pen, ${MK_PENS[mkP.c].toLowerCase()}, ${MK_NIBS[mkP.n][0].toLowerCase()}`, cls: "mk-nb", on: mk.tool === "i", more: mk.tool === "i" && mk.more, style: mkInk(mkP.c) }),
  more: () => MK_PENS.map((name, c) => `<button class="ib" type="button" data-a="ic${c}" aria-label="${name}" title="${name}" aria-pressed="${mkP.c === c}"><b class="mk-dot" style="${mkInk(c)}"></b></button>`).join("") + "<hr>" +
    MK_NIBS.map(([name, w], n) => `<button class="ib" type="button" data-a="iw${n}" aria-label="${name}" title="${name}" aria-pressed="${mkP.n === n}"><b class="mk-wd" style="height:${w}px"></b></button>`).join(""),
  draw: (at, e) => {
    const box = at.cell.getBoundingClientRect();
    const tall = box.height / box.width;
    const q: [number, number][] = [[at.x * 1000, at.y * 1000 * tall]];
    // the stroke under the pen is drawn on its own, so the page isn't drawn anew with every move
    const svg = mkSvg("svg", { class: "mk-i now", "data-c": String(mkP.c), viewBox: "0 0 1000 1000", "aria-hidden": "true" });
    const path = mkSvg("path", { d: mkSmooth(q), "stroke-width": String(MK_NIBS[mkP.n][1]) });
    svg.append(path);
    at.cell.append(svg);
    return {
      own: true,
      move: (x, y) => {
        q.push([x * 1000, y * 1000 * tall]);
        path.setAttribute("d", mkSmooth(q));
      },
      drop: () => svg.remove(),
      up: (_x, _y, u) => {
        svg.remove();
        if (!mkRoom(400)) {
          return;
        }
        const near = mkP.last;
        const b = [Math.min(...q.map(p => p[0])), Math.min(...q.map(p => p[1])), Math.max(...q.map(p => p[0])), Math.max(...q.map(p => p[1]))];
        const was = near && near.page === at.page && e.timeStamp - near.t < MK_PAUSE && b[0] < near.box[2] + MK_NEAR && b[2] > near.box[0] - MK_NEAR && b[1] < near.box[3] + MK_NEAR && b[3] > near.box[1] - MK_NEAR ? mkRows!.get(near.id) : undefined;
        const same = was && !was.gone && was.look.c === mkP.c && was.look.n === mkP.n && !was.look.f && JSON.stringify(was.ink).length < MK_PIECE;
        const x0 = same ? was.look.x! * 1000 : q[0][0], y0 = same ? was.look.y! * 1000 * tall : q[0][1];
        /* so long a scribble that it wouldn't fit is thinned more */
        let s: number[] = [];
        for (let e = .8; !s.length || JSON.stringify(s).length > MK_PIECE / 6.5 && e < 20; e *= 1.5) {
          s = mkThin(q, e).flatMap(([x, y]) => [Math.round((x - x0) * 2), Math.round((y - y0) * 2)]);
        }
        const r: BookMark = same ? { ...was, ink: [...was.ink!, s] } : { id: newId(), page: at.page, k: "i", look: { c: mkP.c, n: mkP.n, x: Math.round(x0 * 100) / 1e5, y: Math.round(y0 / tall * 100) / 1e5 }, ink: [s], t: 0, p: 0 };
        mkP.last = { id: r.id, page: at.page, t: u.timeStamp, box: same ? near!.box.map((n, i) => i < 2 ? Math.min(n, b[i]) : Math.max(n, b[i])) : b };
        mkStep([r]);
      },
    };
  },
});
mkListed.splice(1, 0, { k: "i", name: "Pen", icon: "pen" });
/** the room a piece of handwriting takes on its page: left, top, right, bottom */
function mkInkBox(r: BookMark): [number, number, number, number] {
  const tall = mkTall(r.page);
  const q = mkStrokes(r).flatMap(([s]) => mkAbs(r, s, tall));
  const w = MK_NIBS[r.look.n ?? 1][1] * (r.look.f || 1) / 2;
  const [x, y] = [q.map(p => p[0]), q.map(p => p[1])];
  return [(Math.min(...x) - w) / 1000, (Math.min(...y) - w) / 1000 / tall, (Math.max(...x) + w) / 1000, (Math.max(...y) + w) / 1000 / tall];
}
