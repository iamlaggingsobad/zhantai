/* ---------- A trip on two metro lines ----------
   The drawing of an extra card (XC_DRAW, extra-cards.ts) with trip: [from, change, to], station ids of metro.ts. Only the
   stretch of the two lines the trip needs, every station on it with its name, and at each end the way the trains go on (往…,
   the last station of the line). Lines, colours, stations and their order are the Trip map's own data. */

/** the line that has both stations: its place in METRO_LINES and its main path, stations only */
function mtLine(a: string, b: string): [number, string[]] {
  for (let i = 0; i < METRO_LINES.length; i++) {
    const path = METRO_ROUTES[METRO_LINES[i].code][0].filter(p => typeof p === "string");
    if (path.includes(a) && path.includes(b)) {
      return [i, path];
    }
  }
  throw new Error(`no line has ${a} and ${b}`);
}
/** the stations from a to b, and the last station past b and past a */
function mtLeg(a: string, b: string) {
  const [li, path] = mtLine(a, b);
  const [i, j] = [path.indexOf(a), path.indexOf(b)];
  const go = i < j ? path.slice(i, j + 1) : path.slice(j, i + 1).reverse();
  const [first, last] = [path[0], path.at(-1)!];
  return { li, go, on: i < j ? last : first, back: i < j ? first : last };
}

/** the first line lies flat, the second goes up from where they meet */
function mtDraw(c: XCard): HTMLElement {
  const [from, change, to] = c.trip!;
  const one = mtLeg(from, change);
  const two = mtLeg(change, to);
  // the first line runs to the left when it does on the map
  const left = METRO_STATIONS[change].x < METRO_STATIONS[from].x;
  const W = 340;
  const DX = 48;
  const DY = 38;
  const y = 44 + two.go.length * DY;
  const zh = (id: string) => METRO_STATIONS[id].zh;
  /** x as if the first line ran to the right */
  const X = (x: number) => left ? W - x : x;
  const x0 = 58;
  const xc = x0 + (one.go.length - 1) * DX;
  const end = left ? "end" : "start";
  const other = left ? "start" : "end";
  const line = (li: number, x1: number, y1: number, x2: number, y2: number) => `<path class="mt-l" style="stroke:var(--l${li + 1})" d="M${X(x1)} ${y1}L${X(x2)} ${y2}"/>`;
  /** an arrow head at x, y; turn: degrees from pointing up */
  const tip = (li: number, x: number, y: number, turn: number) => `<path class="mt-a" style="fill:var(--l${li + 1})" d="M-9 2L0 -10L9 2Z" transform="translate(${X(x)} ${y}) rotate(${left ? -turn : turn})"/>`;
  const text = (x: number, y: number, anchor: string, s: string, cls = "") => `<text x="${X(x)}" y="${y}" text-anchor="${anchor}" class="${cls}">${s}</text>`;
  const dot = (x: number, y: number, cls = "") => `<circle cx="${X(x)}" cy="${y}" r="${cls ? 9 : 6}" class="mt-s ${cls}"/>`;
  /** a name written downwards, under its station */
  const down = (x: number, id: string, cls: string) => [...zh(id)].map((ch, i) => text(x, y + 30 + i * 16, "middle", ch, cls)).join("");
  const top = y - (two.go.length - 1) * DY;
  const long = Math.max(...one.go.slice(0, -1).map(id => zh(id).length));
  const H = Math.max(y + 74, y + 24 + long * 16);
  const svg = `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true" lang="zh-TW">`
    + line(one.li, 20, y, xc + 50, y) + line(two.li, xc, y + 40, xc, top - 26)
    + tip(one.li, 18, y, -90) + tip(one.li, xc + 52, y, 90) + tip(two.li, xc, y + 42, 180) + tip(two.li, xc, top - 28, 0)
    + text(4, y - 18, end, "往" + zh(one.back), "mt-w") + text(xc + 18, y + 24, end, "往" + zh(one.on), "mt-w")
    + text(xc + 18, y + 50, end, "往" + zh(two.back), "mt-w") + text(xc + 18, top - 26, end, "往" + zh(two.on), "mt-w")
    + one.go.slice(0, -1).map((id, i) => dot(x0 + i * DX, y, i ? "" : "me") + down(x0 + i * DX, id, i ? "" : "mt-b")).join("")
    + two.go.slice(1).map((id, i) => dot(xc, y - (i + 1) * DY, id === to ? "me" : "") + text(xc + 18, y - (i + 1) * DY + 5, end, zh(id), id === to ? "mt-b" : "")).join("")
    + dot(xc, y) + text(xc - 14, y - 14, other, zh(change))
    + "</svg>";
  const box = lsEl("div", "mt");
  box.setAttribute("role", "img");
  box.setAttribute("aria-label", `${METRO_LINES[one.li].en}: ${one.go.map(id => METRO_STATIONS[id].en).join(", ")}. ${METRO_LINES[two.li].en}: ${two.go.map(id => METRO_STATIONS[id].en).join(", ")}.`);
  box.innerHTML = svg;
  const key = lsEl("p", "mt-k", ...[one.li, two.li].map(li => {
    const s = lsEl("span", "", ...zhRuns(METRO_LINES[li].zh), " ", lsEl("small", "", METRO_LINES[li].en));
    s.style.setProperty("--ln", `var(--l${li + 1})`);
    return s;
  }));
  return lsEl("div", "", key, box);
}
XC_DRAW.mrt = mtDraw;
