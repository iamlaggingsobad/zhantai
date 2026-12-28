/* A book whose pages turn (2026-12-28): the stamp book uses it, the book reader can. It knows nothing of what is on the
   pages: it is handed them as elements, so a page whose pictures load late fills in wherever it is by then.
   Two pages side by side (opts.two) or one; a cover shuts it (on two pages the shut book stands in the middle).
   A turn is one leaf swung on the spine, on the compositor; it can be stopped, turned back or overtaken at any time, and
   a finger can hold it. With Reduce motion the pages just change. css/page-turn.css */
interface TurnView {
  /** says which page this is: a turn back to the page it came from picks up the same leaf */
  key: string;
  /** the left page (two pages only; none beside a cover) */
  left?: HTMLElement | null;
  right: HTMLElement;
  /** the shut book: `right` is its cover, a stiff board */
  cover?: boolean;
  /** how far through the book, 0 to 1: the page edges at the sides follow it */
  at?: number;
}
interface TurnOpts {
  two: () => boolean;
  /** the pages after (1) or before (-1) the ones showing; null at the ends */
  near: (dir: number) => TurnView | null;
  /** a finger turned the page: the book now shows near(dir) */
  moved: (dir: number) => void;
  /** what slides so the shut book stands in the middle: the book and what sticks out of it */
  slide: HTMLElement;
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
  const MS = 520;
  const swing = (t: number) => t * t * (3 - 2 * t);
  const settleEase = (t: number) => 1 - (1 - t) ** 3;
  const two = () => opts.two();
  const put = (el: HTMLElement, page?: HTMLElement | null) => el.replaceChildren(...(page ? [page] : []));
  /* one page: the leaf stands on its edge at the spine and is gone, halfway */
  const end = () => two() ? 1 : .5;
  const slideOf = (v: TurnView) => v.cover && two() ? -25 : 0;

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
    boards[0].hidden = edges[0].hidden = !two() || !!v.cover;
    put(slots[0], two() ? v.left : null);
    put(slots[1], v.right);
    paintEdges(v.at || 0);
    opts.slide.style.transform = slideOf(v) ? `translateX(${slideOf(v)}%)` : "";
  };
  const drop = () => {
    if (run) {
      run.anims.forEach(a => a.cancel());
      Object.values(run.els).forEach(e => e.remove());
      run = null;
    }
  };
  /** end the turn at once, where it was heading */
  const settle = () => {
    if (run) {
      const v = run.on ? run.to : run.from;
      drop();
      place(v);
    }
  };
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
    const leaf = `rotateY(${(-180 * p).toFixed(2)}deg) ` + (hard ? `scaleX(${(1 + (grow - 1) * p).toFixed(4)})` : `skewY(${(-2.4 * up).toFixed(2)}deg)`);
    const x = slideOf(early) + (slideOf(late) - slideOf(early)) * p;
    return {
      leaf: { transform: leaf },
      front: { opacity: (.14 * up).toFixed(3) },
      back: { opacity: (.12 * up).toFixed(3) },
      cast: { opacity: (.8 * up).toFixed(3) },
      ...(x || slideOf(early) || slideOf(late) ? { slide: { transform: `translateX(${x.toFixed(3)}%)` } } : {}),
    };
  };
  let grow = 1;
  const parts = (r: TurnRun): Record<string, HTMLElement> => ({ leaf: r.els.leaf, front: r.els.sf, back: r.els.sb, cast: r.els.cast, slide: opts.slide });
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
    const N = 16;
    const steps = [...Array(N + 1)].map((_, i) => pose(r, a + (b - a) * ease(i / N)));
    const els = parts(r);
    r.anims = Object.keys(steps[0]).map(k => els[k].animate(steps.map(s => s[k]), { duration: ms, fill: "forwards" }));
    r.anims[0].onfinish = settle;
  };
  /** lay the leaf over the book, at the end it starts from */
  const lift = (to: TurnView, dir: number) => {
    settle();
    const from = now!;
    const early = dir > 0 ? from : to, late = dir > 0 ? to : from;
    const hard = !!(early.cover || late.cover);
    const cast = add("pt-sh" + (hard ? " r" : ""));
    const leaf = add("pt-lf" + (hard ? " hard" : ""));
    const front = add("pt-f", leaf), back = add("pt-f b", leaf);
    // under the leaf: the earlier left page and the later right one
    put(slots[0], two() ? early.left : null);
    put(slots[1], late.right);
    box.classList.toggle("shut", false);
    boards[0].hidden = edges[0].hidden = !two() || hard;
    const pf = add("pt-in", front), pb = add("pt-in", back);
    put(pf, early.right);
    put(pb, two() ? late.left : null);
    const sf = add("pt-sd", front), sb = add("pt-sd", back);
    grow = hard && two() ? box.clientWidth / 2 / leaf.offsetWidth : 1;
    pb.style.transform = grow > 1 ? `scaleX(${1 / grow})` : "";
    run = { from, to, dir, on: true, p: dir > 0 ? 0 : end(), els: { cast, leaf, sf, sb }, anims: [] };
    hold(run.p);
  };
  /** turn to these pages; dir: 1 forward, -1 back */
  const turn = (to: TurnView, dir: number) => {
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
    lift(to, dir);
    swingTo(swing);
  };

  /* a finger: sideways it holds the leaf, let go past a quarter (or flung) the page turns; up and down the page scrolls */
  let grab: { id: number; x: number; y: number; dir: number; v: number; lx: number; lt: number; cut?: TurnView } | null = null;
  let dragged = 0;
  const reach = (g: { x: number; dir: number }, x: number) => Math.max(0, -g.dir * (x - g.x) - 8);
  const letGo = (turnIt: boolean) => {
    const g = grab;
    grab = null;
    if (!g || !g.dir) {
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
  box.addEventListener("pointerdown", e => {
    if (e.pointerType !== "mouse" && e.isPrimary) {
      grab = { id: e.pointerId, x: e.clientX, y: e.clientY, dir: 0, v: 0, lx: e.clientX, lt: e.timeStamp };
    } else if (!e.isPrimary) {
      letGo(false);
    }
  });
  box.addEventListener("pointermove", e => {
    const g = grab;
    if (!g || e.pointerId !== g.id) {
      return;
    }
    const dx = e.clientX - g.x;
    if (!g.dir) {
      if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(e.clientY - g.y)) {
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
      } else {
        lift(to, g.dir);
      }
      box.setPointerCapture(e.pointerId);
    }
    const dt = e.timeStamp - g.lt;
    if (dt > 0) {
      g.v = .6 * -g.dir * (e.clientX - g.lx) / dt + .4 * g.v;
      g.lx = e.clientX;
      g.lt = e.timeStamp;
    }
    if (run && !g.cut) {
      // the leaf's edge stays under the finger
      const c = reach(g, e.clientX) / run.els.leaf.offsetWidth;
      hold(Math.min(end(), Math.acos(Math.max(-1, Math.min(1, g.dir > 0 ? 1 - c : (two() ? -1 : 0) + c))) / Math.PI));
    }
  });
  const up = (e: PointerEvent, ok: boolean) => {
    const g = grab;
    if (g && e.pointerId === g.id) {
      const still = e.timeStamp - g.lt > 90;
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

  return { show, turn, settle };
}
