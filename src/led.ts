/* ---------- An LED board's words slide sideways: the sign over a lesson (train.ts), the month on Home's timetable ----------
   The old words go out on one side and the new ones follow them in from the other, a small gap apart, as if the sign
   scrolled. The board, its frame and its unlit dots stay still: only the words move, cut off at the edges of the box they
   stand in (.led-w, home.css).
   They move in whole dots of the board's 4px grid and rest on whole dots, so they stay sharp. Only transforms, off the main
   thread. The new words are in the page at once; the old ones are a copy that screen readers don't get.
   A change while they slide starts from where they are: on again, the newest words join on behind; back, they turn round. */

/** in px: a dot of the board's grid (--led-bg), the gap between the old words and the new */
const LED_DOT = 4, LED_GAP = 24;
/** --t-slow in DESIGN-RULES.md, 12 */
const LED_MS = 400;

/** words on the move. go: how far they go, in dots (+: to the left), for all of them; olds: the copies on their way out and
    where each one started; the new words started at go and end at 0 */
interface LedMove { go: number; a: Animation[]; olds: { el: HTMLElement; x: number }[]; end?: () => void }
const ledMoves = new Map<HTMLElement, LedMove>();

/** quick at first, slow at the end: how much of the way is done at t, both 0 to 1 */
const ledWay = (t: number) => 1 - (1 - t) ** 2;
/** the dots done so far */
function ledGone(m: LedMove) {
  const t = Math.min(1, Math.max(0, Number(m.a[0].currentTime || 0) / LED_MS));
  return Math.round(Math.abs(m.go) * ledWay(t)) * Math.sign(m.go);
}
/** from x, go dots along: one still position after the other, a dot apart, or more where it is too fast to tell */
function ledSteps(x: number, go: number): Keyframe[] {
  const n = Math.abs(go);
  const at = (dots: number) => `translateX(${(x - Math.sign(go) * dots) * LED_DOT}px)`;
  const k: Keyframe[] = [{ offset: 0, transform: at(0), easing: "steps(1,end)" }];
  for (let i = 1, was = 0; i <= n; i++) {
    const t = 1 - Math.sqrt(1 - (i - .5) / n);
    if (t - was >= .01 || i === n) {
      k.push({ offset: t, transform: at(i), easing: "steps(1,end)" });
      was = t;
    }
  }
  k.push({ offset: 1, transform: at(n) });
  return k;
}

/** the words p shows now, as a copy that stands still over them, wherever their own scrolling had got to */
function ledCopy(p: HTMLElement) {
  const el = p.cloneNode(true) as HTMLElement;
  [el, ...el.querySelectorAll("*")].forEach(e => ["id", "aria-live"].forEach(a => e.removeAttribute(a)));
  el.setAttribute("aria-hidden", "true");
  el.classList.add("led-old");
  const [was, now] = [p, el].map(e => e.firstElementChild as HTMLElement | null);
  if (was && now) {
    now.style.transform = getComputedStyle(was).transform;
    now.style.animation = "none";
  }
  return el;
}

/** the words of p stand still, the newest ones, at once */
function ledRest(p: HTMLElement) {
  const m = ledMoves.get(p);
  if (m) {
    ledMoves.delete(p);
    m.a.forEach(a => a.cancel());
    m.olds.forEach(o => o.el.remove());
    m.end?.();
  }
}

/** new words in p, a box alone in its .led-w. put writes them; dir: 1 they come from the right, -1 from the left, 0 at once
    (as with less motion, or where nobody sees it); end: when they stand still */
function ledSlide(p: HTMLElement, dir: number, put: () => void, end?: () => void) {
  const w = p.offsetWidth;
  if (!dir || lessMotion() || !w) {
    ledRest(p);
    put();
    end?.();
    return;
  }
  const was = ledMoves.get(p);
  const gone = was ? ledGone(was) : 0;
  // where the words now in p are: 0, or still on their way in
  const at = was ? was.go - gone : 0;
  if (was && at * dir * LED_DOT >= w) {
    // not on the sign yet: nobody has seen them, so the newest take their place
    put();
    was.end = end;
    return;
  }
  const go = at + dir * Math.ceil((w + LED_GAP) / LED_DOT);
  if (!go) {
    // back before anything moved
    ledRest(p);
    put();
    end?.();
    return;
  }
  const olds = [...(was?.olds || []).map(o => ({ el: o.el, x: o.x - gone })), { el: ledCopy(p), x: at }];
  was?.a.forEach(a => a.cancel());
  const stay = olds.filter(o => {
    // still on the sign, and not where the new words are
    const on = Math.abs(o.x) * LED_DOT < w && (go - o.x) * dir > 0;
    if (!on) {
      o.el.remove();
    }
    return on;
  });
  put();
  p.after(...stay.map(o => o.el));
  const m: LedMove = { go, olds: stay, end, a: [{ el: p, x: go }, ...stay].map(o => o.el.animate(ledSteps(o.x, go), { duration: LED_MS, fill: "both" })) };
  ledMoves.set(p, m);
  m.a[0].onfinish = () => ledRest(p);
}
