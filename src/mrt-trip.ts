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

/** the first line lies flat, the second goes up from where they meet; each end runs into a plate in the line's colour with the
    way the trains go on. Stations wear the Trip map's tags (trip.ts): filled where the trip starts and ends, and their names
    there on ink; the two tags of the change share one frame */
function mtDraw(c: XCard): HTMLElement {
  const [from, change, to] = c.trip!;
  const one = mtLeg(from, change);
  const two = mtLeg(change, to);
  // the first line runs to the left when it does on the map
  const left = METRO_STATIONS[change].x < METRO_STATIONS[from].x;
  const W = 360;
  const DY = 46;
  const PH = 24;
  const x0 = 62;
  const xc = 236;
  const DX = (xc - x0) / (one.go.length - 1);
  const top = PH + 36;
  const y = top + (two.go.length - 1) * DY;
  const H = y + 97;
  const zh = (id: string) => METRO_STATIONS[id].zh;
  /** x as if the first line ran to the right */
  const X = (x: number) => left ? W - x : x;
  const text = (x: number, y: number, size: number, s: string, cls: string, fill = "") => `<text x="${f1(x)}" y="${f1(y)}" font-size="${size}" class="${cls}"${fill && ` style="fill:${fill}"`}>${s}</text>`;
  const line = (li: number, d: string) => `<path class="mt-l" style="stroke:${lnFill(li)}" d="${d}"/>`;
  /** the plate at an end of a line, in the middle of x, y; up: the way its arrow points */
  const plate = (li: number, x: number, y: number, up: boolean, id: string) => {
    const s = "往" + zh(id);
    const w = mmTextW(s, 13) + 30;
    return `<rect x="${f1(X(x) - w / 2)}" y="${f1(y - PH / 2)}" width="${f1(w)}" height="${PH}" rx="5" style="fill:${lnFill(li)}"/>`
      + `<path class="mt-a" style="stroke:${lnOn(li)}" d="M0 5V-5M-4 -1L0 -5L4 -1" transform="translate(${f1(X(x) - w / 2 + 13)} ${y})${up ? "" : " rotate(180)"}"/>`
      + text(X(x) + 8, y + 4.8, 13, s, "mt-w", lnOn(li));
  };
  /** a station's tag on one line, its middle at x, y */
  const tag = (li: number, id: string, x: number, y: number, on: boolean) => {
    const [head, num] = codeParts(METRO_STATIONS[id].codes.find(k => new RegExp(`^${METRO_LINES[li].code}\\d`).test(k))!);
    const ink = on ? lnOn(li) : lnText(li);
    return `<rect x="${f1(x - 11)}" y="${f1(y - 13)}" width="22" height="26" rx="4.5" style="fill:${on ? lnFill(li) : "var(--card)"};stroke:${lnFill(li)};stroke-width:2.5"/>`
      + text(x, y - 2.5, 9, head, "mt-n", ink) + text(x, y + 8.5, 11.5, num, "mt-n", ink);
  };
  /** a name with its middle at x, its baseline at y; on ink where the trip starts and ends */
  const name = (id: string, x: number, y: number) => {
    const w = mmTextW(zh(id), 14);
    const me = id === from || id === to;
    return (me ? `<rect x="${f1(x - w / 2 - 6)}" y="${f1(y - 16)}" width="${f1(w + 12)}" height="22" rx="4" class="mt-me"/>` : "")
      + text(x, y, 14, zh(id), me ? "mt-b" : "");
  };
  /** the same beside a station; out: 1 away from the first line, -1 over it */
  const beside = (id: string, x: number, y: number, out: number) => name(id, X(x + out * mmTextW(zh(id), 14) / 2), y);
  const svg = `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true" lang="zh-TW">`
    + line(one.li, `M${X(36)} ${y - 48}V${y - 16}Q${X(36)} ${y} ${X(52)} ${y}H${X(287)}Q${X(303)} ${y} ${X(303)} ${y + 16}V${y + 40}`)
    + line(two.li, `M${X(xc)} ${PH}V${y + 80}`)
    + plate(one.li, 36, y - 54, true, one.back) + plate(one.li, 303, y + 42, false, one.on)
    + plate(two.li, xc, PH / 2 + 1, true, two.on) + plate(two.li, xc, y + 84, false, two.back)
    + one.go.slice(0, -1).map((id, i) => tag(one.li, id, X(x0 + i * DX), y, id === from) + name(id, X(x0 + i * DX - (i ? 0 : 9)), y + 32)).join("")
    + two.go.slice(1).map((id, i) => tag(two.li, id, X(xc), y - (i + 1) * DY, id === to) + beside(id, xc + 24, y - (i + 1) * DY + 5, 1)).join("")
    + `<rect x="${X(xc) - 26}" y="${y - 17}" width="52" height="34" rx="7" class="mt-f"/>`
    + tag(one.li, change, X(xc - 11.8), y, false) + tag(two.li, change, X(xc + 11.8), y, false)
    + beside(change, xc - 16, y - 25, -1)
    + "</svg>";
  const box = lsEl("div", "mt");
  box.setAttribute("role", "img");
  box.setAttribute("aria-label", `${METRO_LINES[one.li].en}: ${one.go.map(id => METRO_STATIONS[id].en).join(", ")}. ${METRO_LINES[two.li].en}: ${two.go.map(id => METRO_STATIONS[id].en).join(", ")}.`);
  box.innerHTML = svg;
  const key = lsEl("p", "mt-k", ...[one.li, two.li].map(li => {
    const sq = lsEl("i", "", ...zhRuns(METRO_LINES[li].short));
    sq.setAttribute("aria-hidden", "true");
    sq.style.cssText = `background:${lnFill(li)};color:${lnOn(li)}`;
    return lsEl("span", "", sq, ...zhRuns(METRO_LINES[li].zh), " ", lsEl("small", "", METRO_LINES[li].en));
  }));
  return lsEl("div", "", key, box);
}
XC_DRAW.mrt = mtDraw;
