/* A book whose pages turn (2026-12-28): the stamp book uses it, the book reader can. It knows nothing of what is on the
   pages: it is handed them as elements, so a page whose pictures load late fills in wherever it is by then.
   Two pages side by side (opts.two) or one; a cover shuts it (on two pages the shut book stands in the middle).
   A turn is one leaf swung on the spine, on the compositor; it can be stopped, turned back or overtaken at any time, and
   a finger can hold it. With opts.fold, holding or dragging a page's corner or outer edge folds the paper over, with its
   back and the page behind on view; let go past the middle it turns, before that it falls back (a finger or a mouse).
   With Reduce motion the pages just change. css/page-turn.css */
interface TurnView {
  /** says which page this is: a turn back to the page it came from picks up the same leaf */
  key: string;
  /** the left page (two pages only; none beside a cover) */
  left?: HTMLElement | null;
  right?: HTMLElement;
  /** the shut book: `right` is its cover, a stiff board */
  cover?: boolean;
  /** how far through the book, 0 to 1: the page edges at the sides follow it */
  at?: number;
  /** how far these pages stand off their place, in percent of the book: a lone page is brought to the middle */
  slide?: number;
}
interface TurnOpts {
  two: () => boolean;
  /** the pages after (1) or before (-1) the ones showing; null at the ends */
  near: (dir: number) => TurnView | null;
  /** a finger turned the page: the book now shows near(dir) */
  moved: (dir: number) => void;
  /** what slides so the shut book stands in the middle: the book and what sticks out of it */
  slide: HTMLElement;
  /** corners and outer edges fold over */
  fold?: boolean;
  /** a turn has ended, wherever it was heading */
  done?: () => void;
}
type Pt = [x: number, y: number];
/** a page folding over. Points are measured from the spine outward and from the page's top */
interface TurnFold {
  from: TurnView;
  to: TurnView;
  dir: number;
  /** the page's size, the spine's x and the page's top in the book */
  w: number;
  h: number;
  spine: number;
  top: number;
  /** where the paper was taken hold of, and where that point is now */
  c: Pt;
  f: Pt;
  /** let go: on to the next page, or back */
  on: boolean;
  /** only a corner lifted under the mouse */
  hint: boolean;
  raf: number;
  els: Record<"over" | "page" | "flap" | "cast" | "edge" | "fold" | "rim", HTMLElement>;
}
interface TurnRun {
  from: TurnView;
  to: TurnView;
  dir: number;
  /** where it is heading: on to `to`, or back to `from` */
  on: boolean;
  p: number;
  els: Record<string, HTMLElement>;
  anims: Animation[];
  path?: { a: number; b: number; ms: number; ease: (t: number) => number };
}

function pageTurn(box: HTMLElement, opts: TurnOpts) {
  const add = (cls: string, to: HTMLElement = box) => {
    const e = document.createElement("div");
    e.className = cls;
    to.appendChild(e);
    return e;
  };
  box.classList.add("pt");
  const boards = [add("pt-bd l"), add("pt-bd r")];
  const edges = [add("pt-ed l"), add("pt-ed r")];
  const slots = [add("pt-pg l"), add("pt-pg r")];
  let now: TurnView | null = null;
  let run: TurnRun | null = null;
  let bend: TurnFold | null = null;
  const MS = 520;
  const swing = (t: number) => t * t * (3 - 2 * t);
  const settleEase = (t: number) => 1 - (1 - t) ** 3;
  const two = () => opts.two();
  const put = (el: HTMLElement, page?: HTMLElement | null) => el.replaceChildren(...(page ? [page] : []));
  /* one page: the leaf stands on its edge at the spine and is gone, halfway */
  const end = () => two() ? 1 : .5;
  /** the back cover: the book shut, lying on the left of its spine */
  const isBack = (v: TurnView) => !!v.cover && !v.right;
  const slideOf = (v: TurnView) => v.slide ?? (v.cover && two() ? isBack(v) ? 25 : -25 : 0);
  const shift = (x: number) => x ? `translateX(${x.toFixed(3)}%)` : "";

  /** the page edges at the sides: more on the right at the start of the book, on the left at its end */
  const paintEdges = (at: number) => {
    const n = two() ? 4 : 3;
    const l = Math.round(Math.max(0, Math.min(1, at)) * n);
    edges[0].style.setProperty("--n", String(two() ? l : 0));
    edges[1].style.setProperty("--n", String(two() ? n - l : Math.max(1, n - l)));
  };
  const place = (v: TurnView) => {
    now = v;
    box.classList.toggle("one", !two());
    box.classList.toggle("shut", !!v.cover);
    box.classList.toggle("rear", isBack(v));
    boards[0].hidden = edges[0].hidden = !two() || !!v.cover && !isBack(v);
    boards[1].hidden = edges[1].hidden = two() && isBack(v);
    put(slots[0], two() ? v.left : null);
    put(slots[1], two() ? v.right : v.right || v.left);
    paintEdges(v.at || 0);
    opts.slide.style.transform = shift(slideOf(v));
  };
  const drop = () => {
    if (bend) {
      cancelAnimationFrame(bend.raf);
      bend.els.over.remove();
      bend = null;
    }
    if (run) {
      run.anims.forEach(a => a.cancel());
      Object.values(run.els).forEach(e => e.remove());
      opts.slide.style.willChange = "";
      run = null;
    }
  };
  /** end the turn at once, where it was heading; more: another turn follows at once, so this is not the end */
  const land = (more: boolean) => {
    const r = run || bend;
    if (r) {
      const v = r.on ? r.to : r.from;
      drop();
      place(v);
      if (!more) {
        opts.done?.();
      }
    }
  };
  const settle = () => land(false);
  const show = (v: TurnView) => {
    drop();
    place(v);
  };

  /** the look at p (0: the earlier pages, 1: the later ones) of each moving part */
  const pose = (r: TurnRun, p: number): Record<string, Keyframe> => {
    const early = r.dir > 0 ? r.from : r.to, late = r.dir > 0 ? r.to : r.from;
    const up = Math.sin(Math.PI * p);
    const hard = early.cover || late.cover;
    // paper lifts a little at its outer edge; a cover is stiff, and grows by the page edges it leaves behind
    const rear = isBack(late), over = rear && !two();
    // one page: the back cover comes down over the last page, from a spine on the right
    const leaf = `rotateY(${(over ? 90 - 180 * p : -180 * p).toFixed(2)}deg) ` + (hard ? `scaleX(${(1 + (grow - 1) * (rear ? 1 - p : p)).toFixed(4)})` : `skewY(${(-2.4 * up).toFixed(2)}deg)`);
    const x = slideOf(early) + (slideOf(late) - slideOf(early)) * p;
    return {
      leaf: { transform: leaf },
      front: { opacity: (.14 * up).toFixed(3) },
      back: { opacity: (.12 * up).toFixed(3) },
      cast: { opacity: (.8 * up).toFixed(3) },
      // one side at a time: WebKit doesn't always hide a side that faces away. By opacity, not visibility: a hidden side is
      // only drawn once it comes into view, and on the first opening that was too late (the cover's inside missing, or cut
      // at its outer edge, for a few frames; 2026-12-31)
      face: { opacity: p < .5 || over ? "1" : "0" },
      rear: { opacity: p < .5 || over ? "0" : "1" },
      ...(x || slideOf(early) || slideOf(late) ? { slide: { transform: `translateX(${x.toFixed(3)}%)` } } : {}),
    };
  };
  let grow = 1;
  const parts = (r: TurnRun): Record<string, HTMLElement> => ({ leaf: r.els.leaf, front: r.els.sf, back: r.els.sb, cast: r.els.cast, face: r.els.sf.parentElement!, rear: r.els.sb.parentElement!, slide: opts.slide });
  const hold = (p: number) => {
    const r = run!;
    r.p = p;
    const q = pose(r, p), els = parts(r);
    for (const k in q) {
      Object.assign(els[k].style, q[k]);
    }
  };
  const where = (r: TurnRun) => {
    if (r.path && r.anims[0]) {
      const t = Math.min(1, Number(r.anims[0].currentTime || 0) / r.path.ms);
      return r.path.a + (r.path.b - r.path.a) * r.path.ease(t);
    }
    return r.p;
  };
  /** swing from where the leaf is to the end it is heading for */
  const swingTo = (ease: (t: number) => number) => {
    const r = run!;
    const a = where(r);
    const b = (r.dir > 0) === r.on ? end() : 0;
    r.anims.forEach(x => x.cancel());
    hold(a);
    const ms = Math.max(120, MS * (two() ? 1 : .8) * Math.sqrt(Math.abs(b - a) / end()));
    r.path = { a, b, ms, ease };
    const steps = [...Array(33)].map((_, i) => pose(r, a + (b - a) * ease(i / 32)));
    const els = parts(r);
    r.anims = Object.keys(steps[0]).map(k => els[k].animate(steps.map(s => k === "face" || k === "rear" ? { ...s[k], easing: "step-end" } : s[k]), { duration: ms, fill: "forwards" }));
    r.anims[0].onfinish = settle;
  };
  /** lay the leaf over the book, at the end it starts from */
  const lift = (to: TurnView, dir: number) => {
    land(true);
    const from = now!;
    const early = dir > 0 ? from : to, late = dir > 0 ? to : from;
    const hard = !!(early.cover || late.cover);
    const rear = isBack(late), over = rear && !two();
    const cast = add("pt-sh" + (rear ? " l" : hard ? " r" : ""));
    const leaf = add("pt-lf" + (hard ? " hard" : "") + (rear ? " rear" : ""));
    const front = add("pt-f", leaf), back = add("pt-f b", leaf);
    // under the leaf: the earlier left page and the later right one
    put(slots[0], two() ? early.left : null);
    put(slots[1], over ? early.right : late.right);
    box.classList.toggle("shut", false);
    box.classList.toggle("rear", rear);
    boards[0].hidden = edges[0].hidden = !two() || hard && !rear;
    boards[1].hidden = edges[1].hidden = two() && rear;
    const pf = add("pt-in", front), pb = add("pt-in", back);
    put(pf, over ? late.left : early.right);
    put(pb, two() ? late.left : null);
    const sf = add("pt-sd", front), sb = add("pt-sd", back);
    grow = hard && two() ? box.clientWidth / 2 / leaf.offsetWidth : 1;
    (rear ? pf : pb).style.transform = grow > 1 ? `scaleX(${1 / grow})` : "";
    run = { from, to, dir, on: true, p: dir > 0 ? 0 : end(), els: { cast, leaf, sf, sb }, anims: [] };
    // a layer of its own only while it slides: left on, Chromium keeps it a fraction of a pixel off the screen's, which blurs
    // it and leaves a line behind where something in it moved (the bookmarks' afterimage; 2026-12-31)
    if (slideOf(from) !== slideOf(to)) {
      opts.slide.style.willChange = "transform";
    }
    hold(run.p);
  };
  /** turn to these pages; dir: 1 forward, -1 back; y: the height the paper is taken at (0: its top) */
  const turn = (to: TurnView, dir: number, y = Infinity) => {
    if (!now || lessMotion() || !box.offsetWidth) {
      show(to);
      return;
    }
    if (run && dir === (run.on ? -run.dir : run.dir) && to.key === (run.on ? run.from : run.to).key) {
      // turned back halfway: the same leaf swings the other way
      if (run.on) {
        run.from = to;
      } else {
        run.to = to;
      }
      run.on = !run.on;
      swingTo(settleEase);
      return;
    }
    if (bend && !bend.hint && dir === (bend.on ? -bend.dir : bend.dir) && to.key === (bend.on ? bend.from : bend.to).key) {
      if (bend.on) {
        bend.from = to;
      } else {
        bend.to = to;
      }
      fall(!bend.on);
      return;
    }
    if (take(dir, y, false, to)) {
      const on = dir === bend!.dir;
      bend!.on = on;
      bendBy([on ? -bend!.w : bend!.w, bend!.c[1]], two() ? 640 : 560, settle, swing, true);
      return;
    }
    lift(to, dir);
    swingTo(swing);
  };

  /* ---- the fold ---- */
  const px = (n: number) => n.toFixed(1) + "px";
  const poly = (ps: Pt[]) => ps.length > 2 ? `polygon(${ps.map(q => px(q[0]) + " " + px(q[1])).join(",")})` : "polygon(0 0,0 0,0 0)";
  /** the paper, folded so that c lies at f: the fold runs halfway between them, square to the line that joins them */
  const bendTo = (to: Pt) => {
    const b = bend!, { w, h, c } = b;
    let [x, y] = to;
    // paper doesn't stretch: f stays as near to both ends of the spine as c is
    for (let i = 0; i < 2; i++) {
      for (const sy of [0, h]) {
        const far = Math.hypot(c[0], c[1] - sy), d = Math.hypot(x, y - sy);
        if (d > far) {
          x *= far / d;
          y = sy + (y - sy) * far / d;
        }
      }
    }
    b.f = [x, y];
    // flat it is `from`, all the way over it is `to`: a lone page slides to its place on the way
    const a = slideOf(b.from), z = slideOf(b.to);
    if (a || z) {
      opts.slide.style.transform = shift(a + (z - a) * Math.min(1, Math.max(0, (w - x) / (2 * w))));
    }
    const len = Math.hypot(x - c[0], y - c[1]);
    const n: Pt = len > .5 ? [(x - c[0]) / len, (y - c[1]) / len] : [-1, 0];
    const m: Pt = [(x + c[0]) / 2, (y + c[1]) / 2];
    const side = (q: Pt) => (q[0] - m[0]) * n[0] + (q[1] - m[1]) * n[1];
    /* the page cut along the fold: what still lies flat, and what is folded over */
    const cut = (keep: number) => {
      const ps: Pt[] = [[0, 0], [w, 0], [w, h], [0, h]], out: Pt[] = [];
      ps.forEach((q, i) => {
        const r = ps[(i + 1) % 4], u = side(q) * keep, v = side(r) * keep;
        if (u >= 0) {
          out.push(q);
        }
        if (u * v < 0) {
          const t = u / (u - v);
          out.push([q[0] + (r[0] - q[0]) * t, q[1] + (r[1] - q[1]) * t]);
        }
      });
      return out;
    };
    const fwd = b.dir > 0;
    const flat = cut(1).map(([a, d]): Pt => [fwd ? a : w - a, d]);
    const over = len > .5 ? cut(-1).map(([a, d]): Pt => [fwd ? w - a : a, d]) : [];
    b.els.page.style.clipPath = poly(flat);
    b.els.flap.style.clipPath = b.els.cast.style.clipPath = poly(over);
    /* the back of the page, mirrored over the fold */
    const at = (u: number, v: number): Pt => {
      const q: Pt = [fwd ? w - u : u, v], k = 2 * side(q);
      return [b.spine + b.dir * (q[0] - k * n[0]), b.top + q[1] - k * n[1]];
    };
    const o = at(0, 0), i = at(1, 0), j = at(0, 1);
    const mx = [i[0] - o[0], i[1] - o[1], j[0] - o[0], j[1] - o[1]].map(v => v.toFixed(5)).join();
    b.els.flap.style.transform = `matrix(${mx},${o[0].toFixed(2)},${o[1].toFixed(2)})`;
    b.els.cast.style.transform = `matrix(${mx},${(o[0] - 3 * b.dir).toFixed(2)},${(o[1] + 5).toFixed(2)})`;
    /* the shadow on the page behind, along the fold */
    b.els.edge.style.transform = `translate(${px(fwd ? m[0] : w - m[0])},${px(m[1])}) rotate(${Math.atan2(-n[1], -n[0] * b.dir).toFixed(4)}rad)`;
    /* the shade on the back, by the fold; the shadows go as the page comes to lie flat, so nothing changes when it lands */
    const low = Math.min(1, len / 60, Math.max(0, (x + w) / (.6 * w))).toFixed(3);
    b.els.fold.style.transform = `translate(${px(fwd ? w - m[0] : m[0])},${px(m[1])}) rotate(${Math.atan2(-n[1], n[0] * b.dir).toFixed(4)}rad)`;
    b.els.edge.style.opacity = b.els.cast.style.opacity = b.els.fold.style.opacity = b.els.rim.style.opacity = low;
  };
  /** how far a corner is off the straight line when the paper is this far over (0 to 1): it lifts, then comes down */
  const arc = (k: number) => (bend!.c[1] < bend!.h / 2 ? 1 : -1) * .17 * bend!.h * Math.sin(Math.PI * k);
  /** move f to a point, in ms, straight or lifting on the way; then `done` */
  const bendBy = (to: Pt, ms: number, done?: () => void, ease = settleEase, lifts = false) => {
    const b = bend!, a = b.f, t0 = performance.now();
    cancelAnimationFrame(b.raf);
    const step = (now: number) => {
      const t = Math.min(1, Math.max(0, now - t0) / ms), k = ease(t);
      bendTo([a[0] + (to[0] - a[0]) * k, a[1] + (to[1] - a[1]) * k + (lifts ? arc(k) : 0)]);
      if (t < 1) {
        b.raf = requestAnimationFrame(step);
      } else if (done) {
        done();
      }
    };
    b.raf = requestAnimationFrame(step);
  };
  /** take hold of the page to turn that way at height y (0: its top); false: it can't fold. One page at a time, turning
      back unfolds the page before from the spine: the same fold as forward, run the other way */
  const take = (way: number, y: number, hint = false, next?: TurnView) => {
    if (!opts.fold || !now || lessMotion()) {
      return false;
    }
    land(true);
    const to = next || opts.near(way);
    if (!to || to.cover || now.cover) {
      return false;
    }
    const early = way > 0 ? now : to, late = way > 0 ? to : now;
    const dir = two() ? way : 1;
    const s = slots[dir > 0 ? 1 : 0], w = s.offsetWidth, h = s.offsetHeight;
    const over = add("pt-fo"), held = add("pt-fp " + (dir > 0 ? "f" : "b"), over);
    const page = add("pt-in", held), edge = add("pt-fe", held), cast = add("pt-fc", over), flap = add("pt-fl", over);
    const back = add("pt-in", flap), fold = add("pt-fs", flap), rim = add("pt-fr", flap);
    held.insertBefore(edge, page);
    Object.assign(held.style, { left: px(s.offsetLeft), top: px(s.offsetTop), width: px(w), height: px(h) });
    for (const e of [cast, flap]) {
      Object.assign(e.style, { width: px(w), height: px(h) });
    }
    put(slots[0], two() ? early.left : null);
    put(slots[1], late.right);
    put(page, dir > 0 ? early.right : late.left);
    put(back, dir > 0 ? two() ? late.left : null : early.right);
    flap.classList.add(dir > 0 ? "b" : "f");
    // near a corner, the corner itself
    const cy = y < 72 ? 0 : y > h - 72 ? h : y;
    const at: Pt = [way === dir ? w : -w, cy];
    bend = { from: way === dir ? now : to, to: way === dir ? to : now, dir, w, h, spine: s.offsetLeft + (dir > 0 ? 0 : w), top: s.offsetTop, c: [w, cy], f: at, on: way !== dir, hint, raf: 0, els: { over, page, flap, cast, edge, fold, rim } };
    bendTo(at);
    return true;
  };
  /** how a held corner lifts by itself */
  const lifted = (): Pt => {
    const { c, h } = bend!;
    return [c[0] - 34, c[1] + (c[1] === 0 ? 22 : c[1] === h ? -22 : 0)];
  };
  const fall = (on: boolean) => {
    const b = bend!;
    b.on = on;
    b.hint = false;
    const x = on ? -b.w : b.w;
    bendBy([x, b.c[1]], Math.max(140, 460 * Math.sqrt(Math.abs(x - b.f[0]) / (2 * b.w))), settle);
  };

  /* a finger: sideways it holds the leaf, let go past a quarter (or flung) the page turns; up and down the page scrolls.
     On a corner or an outer edge, a finger or the mouse folds the page */
  let grab: { id: number; x: number; y: number; dir: number; v: number; lx: number; lt: number; cut?: TurnView; edge: number; py: number; at?: Pt; wait: number; mine?: boolean; free?: boolean } | null = null;
  let dragged = 0;
  const reach = (g: { x: number; dir: number }, x: number) => Math.max(0, -g.dir * (x - g.x) - 8);
  const letGo = (turnIt: boolean) => {
    const g = grab;
    grab = null;
    if (!g) {
      return;
    }
    clearTimeout(g.wait);
    if (bend && (g.mine || bend.hint)) {
      dragged = performance.now();
      const dir = g.dir || bend.dir;
      fall(turnIt === (dir === bend.dir));
      if (turnIt) {
        opts.moved(dir);
      }
      return;
    }
    if (!g.dir) {
      return;
    }
    dragged = performance.now();
    if (g.cut) {
      if (turnIt) {
        show(g.cut);
        opts.moved(g.dir);
      }
    } else if (run) {
      run.on = turnIt;
      swingTo(settleEase);
      if (turnIt) {
        opts.moved(g.dir);
      }
    }
  };
  /** the side whose outer edge is under x (1 right, -1 left), 0 for none */
  const edgeAt = (x: number) => {
    const r = box.getBoundingClientRect();
    return r.right - x < 32 ? 1 : x - r.left < 32 && two() ? -1 : 0;
  };
  /** the paper is held: from here it follows the pointer */
  const seize = (g: NonNullable<typeof grab>, x: number, y: number) => {
    clearTimeout(g.wait);
    // a page still on its way (not one this pointer lifted) lands first
    if (!bend || !bend.hint && !g.mine) {
      if (!take(g.edge, g.py)) {
        g.edge = 0;
        g.free = true;
        return false;
      }
    }
    g.mine = true;
    cancelAnimationFrame(bend!.raf);
    bend!.hint = false;
    // from here on the paper moves as far as the pointer does
    g.at = [bend!.f[0], bend!.f[1]];
    g.x = x;
    g.y = y;
    box.setPointerCapture(g.id);
    return true;
  };
  box.addEventListener("pointerdown", e => {
    if (!e.isPrimary) {
      letGo(false);
      return;
    }
    if (e.button) {
      return;
    }
    const co = (e.target as Element).closest(".pt-co");
    const edge = opts.fold && !lessMotion() && now && !now.cover ? co ? co.classList.contains("l") ? -1 : 1 : edgeAt(e.clientX) : 0;
    const free = !!now && !!now.cover;
    if (e.pointerType === "mouse" && !edge && !free) {
      return;
    }
    const g: NonNullable<typeof grab> = grab = { free, id: e.pointerId, x: e.clientX, y: e.clientY, dir: 0, v: 0, lx: e.clientX, lt: e.timeStamp, edge, py: e.clientY - slots[1].getBoundingClientRect().top, wait: 0 };
    if (edge && bend && bend.hint) {
      return;
    }
    if (edge) {
      // held still: the paper lifts by itself
      g.wait = window.setTimeout(() => {
        if (grab === g && !g.dir && take(edge, g.py)) {
          g.mine = true;
          bendBy(lifted(), 180);
        }
      }, 170);
    }
  });
  box.addEventListener("pointermove", e => {
    const g = grab;
    if (!g || e.pointerId !== g.id) {
      return;
    }
    const dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (g.edge && !g.at) {
      const corner = (e.target as Element).classList?.contains("pt-co");
      if (Math.hypot(dx, dy) < 6 || !bend && !corner && e.pointerType !== "mouse" && Math.abs(dx) < Math.abs(dy)) {
        return;
      }
      if (seize(g, e.clientX, e.clientY)) {
        return;
      }
    }
    if (e.pointerType === "mouse" && !g.at && !g.free) {
      return;
    }
    if (!g.at && !g.dir) {
      if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy)) {
        return;
      }
      settle();
      const to = opts.near(dx < 0 ? 1 : -1);
      if (!to || !now) {
        grab = null;
        return;
      }
      g.dir = dx < 0 ? 1 : -1;
      if (lessMotion()) {
        g.cut = to;
      } else if (take(g.dir, g.py < slots[1].offsetHeight / 3 ? 0 : Infinity, false, to)) {
        g.mine = true;
      } else {
        lift(to, g.dir);
      }
      box.setPointerCapture(e.pointerId);
    }
    const dt = e.timeStamp - g.lt;
    if (dt > 0) {
      g.v = .6 * -(g.at && bend ? bend.dir : g.dir) * (e.clientX - g.lx) / dt + .4 * g.v;
      g.lx = e.clientX;
      g.lt = e.timeStamp;
    }
    if (g.at && bend) {
      const b = bend, to: Pt = [g.at[0] + b.dir * dx, g.at[1] + dy];
      cancelAnimationFrame(b.raf);
      b.raf = requestAnimationFrame(() => bendTo(to));
    } else if (g.mine && bend) {
      // the fold goes along with the finger
      const b = bend, k = Math.min(1, reach(g, e.clientX) / b.w);
      cancelAnimationFrame(b.raf);
      b.raf = requestAnimationFrame(() => bendTo([(g.dir === b.dir ? 1 - 2 * k : 2 * k - 1) * b.w, b.c[1] + arc(k)]));
    } else if (run && !g.cut) {
      // the leaf's edge stays under the finger
      const c = Math.min(1, reach(g, e.clientX) / run.els.leaf.offsetWidth);
      if (!two() && isBack(run.dir > 0 ? run.to : run.from)) {
        hold(.5 - Math.acos(g.dir > 0 ? c : 1 - c) / Math.PI);
        return;
      }
      hold(Math.min(end(), Math.acos(Math.max(-1, Math.min(1, g.dir > 0 ? 1 - c : (two() ? -1 : 0) + c))) / Math.PI));
    }
  });
  const up = (e: PointerEvent, ok: boolean) => {
    const g = grab;
    if (!g || e.pointerId !== g.id) {
      return;
    }
    const still = e.timeStamp - g.lt > 90;
    if (g.at && bend) {
      const x = g.at[0] + bend.dir * (e.clientX - g.x);
      letGo(ok && (x < (two() ? 0 : .35 * bend.w) && (still || g.v > -.1) || !still && g.v > .5));
    } else if (!g.dir && bend) {
      // a click on a lifted corner turns the page; a hold let go falls back
      letGo(ok && bend.hint);
    } else {
      letGo(ok && (reach(g, e.clientX) > .25 * slots[1].offsetWidth && (still || g.v > -.1) || !still && g.v > .4));
    }
  };
  box.addEventListener("pointerup", e => up(e, true));
  box.addEventListener("pointercancel", e => up(e, false));
  /* the end of a drag is not a tap on what lies there */
  box.addEventListener("click", e => {
    if (dragged && performance.now() - dragged < 60) {
      e.stopPropagation();
      e.preventDefault();
    }
  }, true);
  if (opts.fold) {
    /* the corners: no scrolling from there, so the paper goes any way; under the mouse they lift a little; a tap turns */
    ["l t", "l", "r t", "r"].forEach(k => {
      const e = add("pt-co " + k), dir = k[0] === "r" ? 1 : -1;
      const y = () => k.endsWith("t") ? 0 : slots[1].offsetHeight;
      e.addEventListener("pointerenter", ev => {
        if (ev.pointerType === "mouse" && !ev.buttons && !grab && !run && !bend && take(dir, y(), true)) {
          bendBy(lifted(), 180);
        }
      });
      e.addEventListener("pointerleave", () => {
        if (bend && bend.hint && !grab) {
          fall(false);
        }
      });
      e.addEventListener("click", () => {
        settle();
        const to = opts.near(dir);
        if (to) {
          turn(to, dir, y());
          opts.moved(dir);
        }
      });
    });
  }

  return { show, turn, settle };
}
