/* Zhàntái · Five of the tickets (line-ticket.ts: pf, fm, zs, al, qg), each drawn here after a real one: what was taken from which photo,
   and what differs on purpose, is in plan/design/TICKET-SOURCES.md. No photos, no real logos.
   One drawing on the phone's canvas, 420 x 280 (the sunrise train's stands, 212 x 372), scaled whole like the others. */

type EarnedTicket = "pf" | "fm" | "zs" | "al" | "qg";

/** a ticket you earn, as one SVG */
const ticketArt = (() => {
  /** what's printed: a ticket's words, with the ones these need worked out */
  interface Art extends TicketFace {
    /** a lesson's or a deck's, not a test's */
    les: boolean;
    /** its lesson, as a number ("" for an own deck), and how many words */
    n: string;
    words: string;
    /** today, 2026/12/29, and as a railway stamp has it, 115.12.29 */
    day: string;
    roc: string;
  }
  /** s sans, h heavy sans, e serif (Latin first), z serif (hanzi first) */
  type Face = "s" | "h" | "e" | "z";
  /** b weight, c colour, a anchor, max the width it may take, min the smallest size, g the gap between spread hanzi, x more attributes */
  interface Opt { f?: Face; b?: number; c?: string; a?: "middle" | "end"; max?: number; min?: number; g?: number; x?: string }
  /* SVG text doesn't wrap or shrink, so a name's width is worked out before it's drawn: a hanzi is as wide as it is tall,
     and these are Source Sans 3 (600) and Source Serif 4 (700), space to ~, in thousandths */
  const W = {
    s: "200,315,482,513,513,841,639,275,324,324,438,513,275,322,275,344,513,513,513,513,513,513,513,513,513,513,275,275,513,513,513,444,875,558,597,576,625,538,510,628,663,282,494,597,502,745,657,674,582,674,592,545,546,655,536,800,541,501,540,324,344,324,513,500,549,516,563,462,564,507,317,520,558,262,263,522,271,843,560,549,564,564,373,431,361,556,495,748,481,495,443,324,255,324,513".split(",").map(Number),
    e: "214,346,447,566,542,886,721,235,377,377,431,544,300,339,300,387,542,542,542,542,542,542,542,542,542,542,300,300,544,544,544,449,890,675,651,622,705,595,580,675,765,388,395,696,580,896,728,702,612,702,683,541,634,731,661,981,654,625,563,348,387,348,544,539,400,531,610,513,594,521,362,543,617,316,307,598,323,907,616,565,611,583,465,455,358,607,527,789,552,534,464,337,312,337,544".split(",").map(Number),
  };
  const F = { s: "'Source Sans 3','Noto Sans TC',sans-serif", h: "'Noto Sans TC','Source Sans 3',sans-serif", e: "'Source Serif 4','Noto Serif TC',serif", z: "'Noto Serif TC','Source Serif 4',serif" };
  const cw = (c: string, f: Face) => c < "\u0250" ? (W[f === "e" || f === "z" ? "e" : "s"][c.charCodeAt(0) - 32] || 550) / (f === "h" || f === "z" ? 900 : 1000) : c === "–" ? .5 : 1;
  const tw = (t: string, f: Face = "s") => [...t].reduce((n, c) => n + cw(c, f), 0);
  const r1 = (n: number) => Math.round(n * 10) / 10;
  const HID = ' aria-hidden="true"';
  const INK = '<g role="img" aria-label="Stamped"><g aria-hidden="true">';
  /* text at x,y (baseline). max: shrink to that width, never under min, then cut with … */
  function fit(t: string, s: number, f: Face, max = 0, min = 14): [string, number] {
    if (max) {
      s = Math.min(s, max / tw(t, f));
      if (s < min) {
        s = min;
        while (t && tw(t + "…", f) * s > max) t = [...t].slice(0, -1).join("").trimEnd();
        t += "…";
      }
    }
    return [t, r1(s)];
  }
  const lang = (t: string) => /[\u3000-\u9fff]/.test(t) ? ' lang="zh-TW"' : "";
  function T(x: number, y: number, s: number, t: string, o: Opt = {}) {
    const f = o.f || "s";
    [t, s] = fit(t, s, f, o.max, o.min);
    return `<text x="${r1(x)}" y="${r1(y)}" font-size="${s}" style="font-family:${F[f]}" font-weight="${o.b || 600}"${o.a ? ` text-anchor="${o.a}"` : ""}${o.c ? ` fill="${o.c}"` : ""}${o.x || ""}${lang(t)}>${escH(t)}</text>`;
  }
  /* hanzi spread evenly from x to x+w, as printed tickets do; long or Latin names are just centred and fitted */
  function S(x: number, y: number, s: number, t: string, w: number, o: Opt = {}) {
    const f = o.f || "z", ch = [...t];
    if (!ch.every(c => c > "\u2e80") || ch.length * s * 1.04 > w || ch.length < 2) return T(x + w / 2, y, s, t, { b: 700, ...o, f, a: "middle", max: w });
    const gap = Math.min((w - s) / (ch.length - 1), s * (o.g || 2.1)), x0 = x + (w - s - gap * (ch.length - 1)) / 2;
    return `<text x="${ch.map((_, i) => r1(x0 + gap * i)).join(" ")}" y="${y}" font-size="${s}" style="font-family:${F[f]}" font-weight="${o.b || 700}"${o.c ? ` fill="${o.c}"` : ""} lang="zh-TW">${escH(t)}</text>`;
  }
  /* a name with no hanzi lies on its side */
  const SIDE = (x: number, y: number, s: number, t: string, h: number, o: Opt) => { const [q, z] = fit(t, s, "e", h); return rot(90, r1(x), r1(y + h / 2), T(x, y + h / 2 + z * .33, z, q, { f: "e", b: 700, a: "middle", c: o.c })); };
  /* down the page, centred on x, from y (top) in h at most. Digits stay together, level */
  function V(x: number, y: number, s: number, t: string, h: number, o: Opt & { spread?: number; mid?: boolean; w?: number } = {}) {
    if (!/[\u3000-\u9fff]/.test(t)) return SIDE(x, y, s, t, h, o);
    const f = o.f || "z", cells: string[] = t.match(/[0-9A-Za-z.%–]+|[^\s/／]/g) || [], g = o.g || 1.08;
    let z = Math.min(s, h / (cells.length * g));
    const min = o.min || 14;
    if (z < min) {
      z = min;
      cells.splice(Math.max(1, Math.floor(h / (z * g)) - 1), 99, "⋮");
    }
    const st = o.spread ? Math.min(h / cells.length, z * o.spread) : z * g, y0 = y + (o.mid ? (h - st * cells.length) / 2 : 0);
    return `<g style="font-family:${F[f]}" font-weight="${o.b || 700}" text-anchor="middle"${o.c ? ` fill="${o.c}"` : ""} lang="zh-TW">` + cells.map((c, i) => {
      const q = c > "\u2e80" || c === "⋮" ? z : Math.min(z, (o.w || z * 1.4) / tw(c, f));
      return `<text x="${r1(x)}" y="${r1(y0 + st * i + st / 2 + q * (c > "\u2e80" ? .37 : .33))}" font-size="${r1(q)}">${escH(c)}</text>`;
    }).join("") + "</g>";
  }
  const P = (d: string, o: string) => `<path d="${d}" ${o}/>`;
  const R = (x: number, y: number, w: number, h: number, o: string) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" ${o}/>`;
  /* same speckle every time */
  function dots(n: number, w: number, h: number, seed: number, r0: number, r1_: number) {
    let a = seed, d = "";
    const rnd = () => (a = (a * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < n; i++) { const x = r1(rnd() * w), y = r1(rnd() * h), r = r1(r0 + rnd() * (r1_ - r0)); d += `M${x} ${y}h${r}v${r}h-${r}z`; }
    return d;
  }
  const svg = (w: number, h: number, body: string) => `<svg viewBox="0 0 ${w} ${h}" fill="#222">${body}</svg>`;
  const STA = (t: Art) => t.code ? "站" : "";
  const rot = (a: number, x: number, y: number, s: string) => `<g transform="rotate(${a} ${x} ${y})">${s}</g>`;

  /* outlined text: the same words twice, a thick light one underneath */
  const HALO = (x: number, y: number, s: number, t: string, o: Opt, hc: string, hw: number) => T(x, y, s, t, { ...o, c: hc, x: (o.x || "") + ` stroke="${hc}" stroke-width="${hw}" stroke-linejoin="round" aria-hidden="true"` }) + T(x, y, s, t, o);
  /* Taiwan's outline, small and simple, with its foot at 0,0 */
  const ISLE = "m1 0l-2-3-1-5-3-5-1-5 2-6 5-7 5-3 2 1-2 4 0 6-2 7-1 8z";
  const PALE = (c: string, y: number, h: number) => Array.from({ length: 24 }, (_, i) => R(0, y, r1(212 - i * 6.4), h, `fill="${c}" fill-opacity=".056"`)).join("");
  /* paper that breaks off unevenly, down one side */
  function torn(x: number, y0: number, y1: number, seed: number, d: number) { let a = seed, p = ""; const rnd = () => (a = (a * 16807) % 2147483647) / 2147483647; const n = Math.round(Math.abs(y1 - y0) / 9); for (let i = 1; i <= n; i++) p += `L${r1(x + rnd() * d)} ${r1(y0 + (y1 - y0) * i / n)}`; return p; }

  const DRAW: Record<EarnedTicket, (t: Art) => string> = {
    /* 月臺票, Taiwan Railway, 1965 */
    pf(t) {
      const red = "#c4252b", ink = "#332926", pur = "#4a38a6";
      let bg = "", em = "", is = "";
      for (let y = 3; y < 280; y += 4.4) bg += `M${y > 134 && y < 170 ? 19 : 0} ${r1(y)}H420`;
      // the real pattern: the island with a ring over its foot. Our own train front stands in the ring, not the emblem
      for (let j = 0; j < 7; j++) for (let i = 0; i < 9; i++) {
        const x = 6 + i * 51 + (j % 2 ? 25 : 0), y = 16 + j * 42;
        if (x < 34 && y > 120 && y < 180) continue;
        em += `M${x - 10} ${y}a10 10 0 1 0 20 0a10 10 0 1 0-20 0M${x - 4.5} ${y + 4}v-7q0-3 3-3h3q3 0 3 3v7zM${x - 4.5} ${y - 1}h9M${x - 3} ${y + 4}l-2 3M${x + 3} ${y + 4}l2 3`;
        is += `M${x + 13} ${y + 6}` + ISLE;
      }
      const fr = t.from ? t.from.zh + STA(t) : "起點", fe = t.from ? t.from.en : "Start";
      const [fz, fs] = fit(fr, 19, "z", Math.max(84, Math.min(150, 312 - tw(fe, "e") * 14.4)), 12);
      const fw = tw(fz, "z") * fs;
      // the widths table runs a few percent short on a long line, so the English name stops well before 至
      const w = t.les ? t.facts.find(f => f[1] === "單字") : undefined;
      const li = [t.no + "\u3000" + t.noEn, w ? `單字 ${w[0]} 個\u3000${w[0]} words` : t.facts.map(f => `${f[0]} ${f[1]}`).join("\u3000"), ...(t.title ? [t.title] : [])];
      const edge = "M0 0H420V280H0V171L5 169 4 165 14 167 19 159 17 152 19 146 11 143 10 137 4 138 0 134Z";
      const mt = t.code && [...t.zh].length < 5 ? t.zh + "站" : t.code || t.mark;
      return svg(420, 280,
        P(edge, 'fill="#f7d3c1"')
        + P(bg, 'fill="none" stroke="#dd8d80" stroke-width="1" opacity=".62"') + P(is, 'fill="#f7d3c1" stroke="#db8579" stroke-width="1"') + P(em, 'fill="#f7d3c1" stroke="#d97b70" stroke-width="1.1"')
        // the print sits on a paler ground, so the pattern never fights the words
        + R(22, 17, 370, 246, 'fill="#fbe3d6" fill-opacity=".7"')
        + P(edge, 'fill="none" stroke="#cf9a88" stroke-width="1"')
        + R(22, 17, 370, 246, `fill="none" stroke="${ink}" stroke-width="2"`) + R(22, 17, 370, 246, 'fill="none" stroke="#fbe3d6" stroke-width=".7" stroke-dasharray="1 7 2 11" opacity=".8"')
        + S(40, 41, 18, t.line + "月臺票", 278, { c: ink, g: 1.9, b: 600 })
        + T(150, 68, 17, (t.code || "").replace(/\d.*/, ""), { f: "e", b: 700, c: red, a: "end" }) + HALO(166, 71, 27, "№", { f: "e", b: 700, c: red }, red, .5) + T(208, 71, 27, t.code ? t.code.replace(/^\D+/, "").padStart(3, "0") : "001", { f: "e", b: 600, c: red, x: ' letter-spacing="3"' })
        + T(40, 94, fs, fz, { f: "z", b: 600, c: ink }) + T(40 + fw + 8, 94, 16, fe, { f: "e", c: ink, max: 346 - 40 - fw - 8, min: 12 }) + (t.mark ? "" : T(384, 94, 18, "至", { f: "z", b: 600, a: "end", c: ink }))
        + S(38, 139, 43, t.zh, t.mark ? 262 : 340, { c: ink, g: 1.75, b: 600 })
        + T(t.mark ? 169 : 208, 160, 17, t.en, { f: "e", a: "middle", c: ink, max: t.mark ? 262 : 340 })
        + [..."用票須知"].map((c, i) => T(44, 184 + i * 22, 17, c, { f: "z", a: "middle", c: ink })).join("") + P("M62 169V255", `stroke="${ink}" stroke-width="2.4"`)
        + li.map((l, i) => T(74, 184 + i * 22, 17, `${i + 1}. ${l}`, { f: "z", b: 600, c: ink, max: t.mark && i < 1 ? 224 : t.mark && i < 2 ? 240 : 308 })).join("")
        + T(118, 250, 17, "日\u3000期\u3000" + t.day.replaceAll("/", "."), { f: "z", b: 600, c: ink })
        // the box stamp runs off the paper, as on the real one
        + rot(1, 380, 34, R(330, 8, 110, 46, `fill="none" stroke="${pur}" stroke-width="2"`) + S(340, 42, 26, "站臺", 72, { f: "h", c: pur, b: 900 }))
        + (t.mark ? INK + rot(-3, 356, 150, `<circle cx="356" cy="150" r="54" fill="none" stroke="${pur}" stroke-width="2.6"/>` + P("M394 112A54 54 0 0 1 366 203", `fill="none" stroke="${pur}" stroke-width="5"`) + P("M304 135H408M304 164H408", `stroke="${pur}" stroke-width="2.2"`)
          + S(318, 113, 16, "站臺", 76, { f: "h", b: 900, c: pur, g: 1.9 }) + T(356, 131, 17, "已學完", { f: "h", b: 900, a: "middle", c: pur, x: ' letter-spacing="2"' }) + T(356, 156, 19, t.roc, { f: "h", b: 700, a: "middle", c: pur, max: 86 }) + T(356, 185, 20, mt, { f: "h", b: 900, a: "middle", c: pur, max: 84 })) + "</g></g>" : ""));
    },

    /* 補助補價票, Taitung line */
    fm(t) {
      const ink = "#38372c", red = "#d0443c", teal = "#2b7f99", pap = "#e8e2b9", X = 30, W = 350, hx = 82, dx = 316, cwid = (dx - hx) / 10;
      const num = t.les ? +t.words : 80, few = num < 100;
      const sn = t.code ? parseInt(t.code.replace(/^\D+/, ""), 10) : NaN;
      const ys = [55, 98, 143, 163, 183, 203, 223, 247], R0 = X + W;
      let g = `M${X} ${ys[0]}H${R0}V${ys[7]}H${X}ZM${hx} ${ys[0]}V${ys[7]}M64 ${ys[2]}V${ys[6]}M${dx} ${ys[2]}V${ys[6]}`;
      for (const i of [1, 2, 4, 6]) g += `M${X} ${ys[i]}H${R0}`;
      for (const i of [3, 5]) g += `M64 ${ys[i]}H${dx}`;
      for (let i = 1; i < 10; i++) g += `M${r1(hx + i * cwid)} ${ys[2]}V${ys[6]}`;
      const hole = (x: number, y: number) => rot(20, r1(x), y, `<ellipse cx="${r1(x)}" cy="${y}" rx="5.4" ry="5.6" style="fill:var(--paper)" stroke="#8d8453" stroke-width="1"/>`);
      const dig = (r: number, on: number) => Array.from({ length: 10 }, (_, i) => { const n = (i + 1) % 10, y = ys[r] + 15.5; return T(hx + cwid * i + (n === on ? 6.5 : cwid / 2), y, 16, String(n), { f: "e", a: "middle", c: ink, b: 600 }) + (n === on ? hole(hx + cwid * i + 17, y - 5.5) : ""); }).join("");
      const lab = (y: number, a: string, b: string, m: string) => T(X + 17, y + 25, 15, m, { f: "z", b: 700, a: "middle", c: ink }) + T(73, y + 15.5, 15, a, { f: "z", b: 700, a: "middle", c: ink }) + T(73, y + 35.5, 15, b, { f: "z", b: 700, a: "middle", c: ink });
      const row = (y: number, z: string, e: string, big = false) => T(hx + 8, y + (big ? 24 : 22), big ? 24 : 21, z, { f: "z", b: 700, c: ink, max: 230 }) + T(hx + 8, y + (big ? 40 : 38), 15, e, { f: "e", c: ink, max: 232 });
      const edge = "M9 14L30 3 410 0Q420 0 420 6V276Q420 280 414 280L36 279 14 280" + torn(12, 270, 150, 9, 6) + "L20 146 11 141" + torn(3, 136, 20, 5, 6) + "Z";
      return svg(420, 280,
        P(edge, `fill="${pap}"`) + P("M30 3L410 0V90Q200 60 20 120V20Z", 'fill="#f3efd0" opacity=".55"') + `<g transform="translate(22 8)">` + P(dots(200, 384, 250, 77, .5, 1.3), 'fill="#c3bb82" opacity=".55"') + "</g>" + P(edge, 'fill="none" stroke="#b9b07c" stroke-width="1"')
        // the hollow red letters printed across the middle
        + `<g opacity=".5" aria-hidden="true">` + [..."旅客持用"].map((c, i) => T(128 + i * 50, 152 - i * 2, 34, c, { f: "z", b: 700, c: "none", x: ` stroke="${red}" stroke-width=".9"` })).join("") + "</g>"
        + S(96, 22, 16, "站臺" + (t.line ? "（" + t.line + "）" : ""), 222, { c: ink, b: 600, g: 1.25 })
        + S(96, 47, 19, "補助補價票", 148, { c: ink, b: 700, g: 1.6 }) + T(412, 22, 15, t.day, { f: "e", c: ink, a: "end" })
        + T(262, 47, 20, (t.code || "").replace(/\d.*/, ""), { f: "e", b: 400, c: red }) + HALO(304, 47, 20, "№", { f: "e", b: 700, c: red }, red, .5) + T(334, 47, 21, t.code ? t.code.replace(/^\D+/, "").padStart(3, "0") : "001", { f: "e", b: 600, c: red, x: ' letter-spacing="3"' })
        + P(g, `fill="none" stroke="${ink}" stroke-width="1.1"`) + R(X, ys[0], W, ys[7] - ys[0], `fill="none" stroke="${ink}" stroke-width="2"`)
        + S(X + 6, ys[0] + 28, 17, "起站", 40, { c: ink }) + S(X + 6, ys[1] + 29, 17, "訖站", 40, { c: ink })
        + row(ys[0], t.from ? t.from.zh : "起點", t.from ? t.from.en : "Start") + row(ys[1], t.zh, t.en, true)
        + lab(ys[2], "十", "號", "站") + lab(ys[4], "十", t.les ? "個" : "%", t.les ? "字" : "分")
        + dig(2, isNaN(sn) ? -1 : Math.floor(sn / 10) % 10) + dig(3, isNaN(sn) ? -1 : sn % 10) + dig(4, few ? Math.floor(num / 10) : -1) + dig(5, few ? num % 10 : -1)
        + T((dx + R0) / 2, ys[2] + 26, 16, t.no, { f: "z", b: 700, a: "middle", c: ink, max: 60, min: 11.5 })
        // the conductor's seal
        + R(334, ys[4] + 4, 30, 32, `fill="none" stroke="${red}" stroke-width="2"`) + T(349, ys[4] + 18.5, 14, "站", { f: "h", b: 900, a: "middle", c: red }) + T(349, ys[4] + 33, 14, "臺", { f: "h", b: 900, a: "middle", c: red })
        + T(56, ys[6] + 18, 16, "課文", { f: "z", b: 700, a: "middle", c: ink }) + T(hx + 8, ys[6] + 18, 16, t.title, { f: "z", b: 700, c: ink, max: 280 })
        + V(400, 56, 15, "限乘一人隔次無效", 194, { c: red, spread: 1.6, mid: true, b: 600 })
        + T(R0, 265, 15, t.les ? `${t.noEn}, ${num} words` : `${t.noEn}, ${t.facts.map(f => /^[A-Z]/.test(f[2]) ? f[2] + " " + f[0] : f[0] + " " + f[2]).join(", ")}`, { f: "e", c: red, a: "end", max: 330 })
        // the station's stamp: a tall box, written downwards
        + (t.mark ? INK + rot(8, 350, 104, R(325, 59, 50, 90, `fill="${pap}" fill-opacity=".72" stroke="${teal}" stroke-width="2.6"`) + V(362, 63, 21, t.code && [...t.zh].length < 5 ? t.zh + "站" : t.no, 82, { f: "h", b: 900, c: teal, mid: true, w: 25 }) + V(338, 63, 21, "已學完", 82, { f: "h", b: 900, c: teal, mid: true })) + "</g></g>" : ""));
    },

    /* 阿里山, Japanese time */
    al(t) {
      const ink = "#2b221c", pen = "#41335f", D = 326, pap = "#c9aa87";
      const card = "M9 4L60 6 408 9Q413 10 414 15L417 62 416 200 414 262Q413 272 408 275L321 276 319 262 306 257 307 246 303 236 288 233 281 236 280 247 277 262 275 274 12 268Q5 267 5 262L8 150 11 60 6 10Q6 5 9 4Z";
      const fr = t.from ? t.from.zh : "起點", fe = t.from ? t.from.en : "Start", f3 = tw(fr, "z") <= 4;
      const w = tw(t.zh, "z"), f = t.les ? t.facts.find(f => f[1] === "單字") : undefined;
      return svg(420, 280,
        P(card, `fill="${pap}"`) + `<g transform="translate(14 12)">` + P(dots(700, 390, 246, 41, .5, 1.7), 'fill="#a5815c" opacity=".6"') + P(dots(420, 390, 246, 97, .5, 1.6), 'fill="#e2c9a6" opacity=".7"') + "</g>"
        + '<ellipse cx="112" cy="34" rx="13" ry="9" fill="#8a5f38" opacity=".35"/>'
        // creases where the card was held, and the rubbed edge
        + P("M9 26Q200 24 416 38M9 244Q150 247 278 243M322 244Q370 240 415 242", 'fill="none" stroke="#7d6046" stroke-width="1" opacity=".75"') + P("M9 27.5Q200 25.5 416 39.5", 'fill="none" stroke="#e6cfae" stroke-width="1" opacity=".7"')
        + P(card, 'fill="none" stroke="#7a5b3e" stroke-width="1.8"') + P("M8 40Q5 14 18 7M416 220Q416 262 404 272M396 11L412 24", 'fill="none" stroke="#5f452d" stroke-width="2.4" opacity=".45"')
        + (f3 ? S(26, 54, 22, fr, 150, { c: ink, g: 1.75 }) : T(26, 54, 20, fr, { f: "z", b: 700, c: ink, max: 190 })) + T(f3 ? 186 : 222, 54, 16, "至", { f: "z", b: 700, c: ink })
        + T(26, 73, 15, fe, { f: "e", c: ink, max: 236 })
        + S(20, 126, w > 4 ? 40 : 52, t.zh, 246, { c: ink, g: 1.6 })
        + T(143, 149, 18, t.en, { f: "e", b: 700, a: "middle", c: ink, max: 242 })
        + T(24, 174, 18, t.no, { f: "z", b: 700, c: ink }) + T(32 + tw(t.no, "z") * 18, 174, 16, t.noEn, { f: "e", c: ink })
        + T(24, 196, 17, f ? `單字 ${f[0]} 個` + (f[0].length > 2 ? "" : `\u3000${f[0]} words`) : t.facts.map(x => `${x[0]} ${x[1]}`).join("\u3000"), { f: "z", b: 700, c: ink, max: t.mark ? 160 : 236 })
        + T(24, 217, 16, t.title, { f: "z", b: 700, c: ink, max: t.mark ? 160 : 236 })
        + T(24, 238, 15, `${t.line}\u3000通用當日限`, { f: "z", b: 700, c: ink, max: 236 })
        // the lines a child's ticket was cut along, crossing, with the hole at the middle
        + `<g fill="none" stroke="${ink}">` + P("M318 46Q300 110 290 142T266 236", 'stroke-width="2.6"') + P("M278 48L311 232M286 50Q300 130 316 228", 'stroke-width="1.8" stroke-dasharray="7 3 2 3"') + P("M270 70L306 226", 'stroke-width="1.5" stroke-dasharray="5 3"') + P(`M${D} 42V262`, 'stroke-width="1.8" stroke-dasharray="8 4"') + "</g>"
        + P("M283 134Q289 128 297 131T302 141 294 148 284 145Z", 'style="fill:var(--paper)" stroke="#4d3725" stroke-width="2.4"')
        + V(D + 19, 48, 20, fr, 92, { c: ink }) + V(D + 19, 150, 20, t.zh, 96, { c: ink })
        + `<g transform="rotate(-82 392 236)">` + T(392, 236, 19, (t.code ? t.code + "  " : "") + t.day.slice(2).replaceAll("/", "."), { f: "e", b: 600, c: pen, max: 180, x: ' font-style="italic"' }) + "</g>"
        + (t.mark ? INK + rot(-8, 228, 200, `<circle cx="226" cy="201" r="34" fill="${pap}" fill-opacity=".8" stroke="${pen}" stroke-width="2.8"/>` + T(226, 197, 24, t.mark, { f: "z", b: 700, a: "middle", c: pen, max: 44 }) + T(226, 218, 16, "已學完", { f: "h", b: 700, a: "middle", c: pen })) + "</g></g>" : ""));
    },

    /* 祝山線, 2012 */
    zs(t) {
      const C = "#a3cdab", ink = "#20261f", D = "#3d5146";
      const wrap = (e: string, s: number, w: number): string[] => { if (tw(e, "e") * s <= w) return [e]; const q = e.split(" "); let a = ""; while (q.length > 1 && tw((a + " " + q[0]).trim(), "e") * s <= w) a = (a + " " + q.shift()!).trim(); return a ? [a, q.join(" ")] : [e]; };
      const fr = t.from || { zh: "起點", en: "Start" };
      // from → to on one line, as printed, when both fit. A long name stacks them, pushing up into the fading picture
      const zf = 20, wf = Math.max(tw(fr.zh, "z") * zf, 44, ...fr.en.split(" ").map(q => tw(q, "e") * 14)), col = 188 - wf - 26, zt = Math.min(32, col / tw(t.zh, "z"));
      const a1 = wrap(fr.en, 14, wf + 14), a2 = wrap(t.en, 15, col + 2);
      const side = zt >= 21 && a1.every(l => tw(l, "e") * 14 <= wf + 16) && a2.every(l => tw(l, "e") * 15 <= col + 2);
      let y = 350, out = "", top: number;
      out += T(14, y, 15, t.day, { f: "e", c: ink }); y -= 21;
      if (side) { out += T(14, y, 15, t.les ? t.fact.replace(/\D+/g, "") + " words" : "80% to pass", { f: "e", c: ink }); y -= 19; }
      out += T(14, y, 17, t.fact, { f: "z", b: 700, c: ink, max: 140 }); y -= side ? 29 : 23;
      if (side) {
        const n = Math.max(a1.length, a2.length); y -= (n - 1) * 15;
        const xt = 14 + wf + 26, by = y - 19;
        a1.forEach((l, i) => { out += T(14, y + i * 15, 14, l, { f: "e", c: ink }); }); a2.forEach((l, i) => { out += T(xt, y + i * 15, 15, l, { f: "e", c: ink }); });
        out += T(14, by, zf, fr.zh, { f: "z", b: 700, c: ink }) + T(xt, by, zt, t.zh, { f: "z", b: 700, c: ink })
          + P(`M${r1(14 + wf + 4)} ${by - 7}h13M${r1(14 + wf + 13)} ${by - 11}l5 4-5 4`, `fill="none" stroke="${ink}" stroke-width="2"`);
        top = by - 24;
      } else {
        const e1 = wrap(fr.en, 14, 150), e2 = wrap(t.en, 15, 184);
        for (const l of [...e2].reverse()) { out += T(14, y, 15, l, { f: "e", c: ink, max: 184 }); y -= 16; }
        out += T(14, y - 3, 28, t.zh, { f: "z", b: 700, c: ink, max: 184 }); y -= 34;
        for (const l of [...e1].reverse()) { out += T(14, y, 14, l, { f: "e", c: ink, max: 150 }); y -= 15; }
        out += T(14, y - 1, 19, fr.zh, { f: "z", b: 700, c: ink, max: 150 });
        out += P(`M176 ${y - 8}v22M170 ${y + 8}l6 7 6-7`, `fill="none" stroke="${ink}" stroke-width="2.2"`);
        top = y - 18;
      }
      const pic = 72;
      let s = 5; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
      // white cherry over dark leaves
      const lf = ["", "", "", ""];
      for (let i = 0; i < 620; i++) { const x = rnd() * 216 - 2, v = pic + rnd() * 74, r = .9 + rnd() * rnd() * 3.2, k = Math.floor(rnd() * 4); lf[k] += `M${r1(x - r)} ${r1(v)}q${r1(r)}-${r1(r * 1.3)} ${r1(2 * r)} 0-${r1(r)} ${r1(r * 1.1)}-${r1(2 * r)} 0`; }
      const bl = lf.map((d, i) => P(d, `fill="${["#eef0ea", "#d7ded0", "#9db396", "#ffffff"][i]}" opacity=".9"`)).join("");
      const br = P("M212 78Q160 96 120 92T40 108M212 108Q180 104 150 112M96 74Q84 96 60 100", 'fill="none" stroke="#5b6350" stroke-width="1.4" opacity=".55"');
      const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
      // coaches: near end at x=122, far end at the left edge; every upright is placed on those two lines
      const top0 = (x: number) => lerp(108, 122, (x + 6) / 128), bot0 = (x: number) => lerp(136, 176, (x + 6) / 128), at = (x: number, k: number) => r1(lerp(top0(x), bot0(x), k));
      const slab = (x1: number, x2: number, k1: number, k2: number, c: string) => P(`M${x1} ${at(x1, k1)}L${x2} ${at(x2, k1)}V${at(x2, k2)}L${x1} ${at(x1, k2)}Z`, `fill="${c}"`);
      let co = slab(-6, 52, 0, 1, "#e39a1f") + slab(56, 122, 0, 1, "#eea62a") + slab(52, 56, .08, 1, "#3b3327") + slab(-6, 122, -.1, .04, "#f3ead6") + slab(-6, 52, .82, .87, "#b87412") + slab(56, 122, .82, .87, "#b87412");
      for (let x = 0; x < 48; x += 8) co += slab(x, x + 4.6, .2, .5, "#4a3d2c");
      for (let x = 61; x < 117; x += 8) co += slab(x, x + 4.8, .2, .52, "#4a3d2c");
      const eng = P("M118 108L128 100V186L118 178Z", 'fill="#b8411f"')
        + P("M128 101L131 92Q164 80 199 94L203 104V186H128Z", 'fill="#e85a28"') + P("M128 101L131 92Q164 80 199 94L203 104Q166 90 128 101Z", 'fill="#5c4034"') + P("M131 92Q164 80 199 94", 'fill="none" stroke="#8a6a58" stroke-width="1.6"')
        + P("M134 107L160 101V120L134 124Z", 'fill="#2f3b3d" stroke="#7a2c12" stroke-width="1.6"') + P("M172 101L198 108V126L172 120Z", 'fill="#2f3b3d" stroke="#7a2c12" stroke-width="1.6"') + P("M137 109L148 106L139 121Z", 'fill="#8ea3a4"') + P("M175 104L185 107L176 118Z", 'fill="#8ea3a4"')
        + '<circle cx="166" cy="98" r="4" fill="#fff3c4" stroke="#4a2414" stroke-width="1.6"/><circle cx="166" cy="111" r="3.2" fill="#d8d2c2" stroke="#4a2414" stroke-width="1.4"/><circle cx="142" cy="133" r="3" fill="#3b6f9e" stroke="#27343c" stroke-width="1"/><circle cx="192" cy="136" r="2.6" fill="#3a3a38"/>'
        + R(157, 128, 20, 9, 'fill="#f4f1e6" stroke="#5a2a18" stroke-width="1"') + P("M160 132.5H174", 'stroke="#5a2a18" stroke-width="2.4" stroke-dasharray="3 1.4"')
        + P("M128 134Q148 142 165 168Q182 146 203 144V150Q184 153 165 176Q147 149 128 141Z", 'fill="#fff"') + P("M118 132L128 134V141L118 138Z", 'fill="#e9e4da"')
        + R(133, 158, 8, 16, 'fill="#cf4a1d" stroke="#8a3212" stroke-width="1"') + R(189, 162, 8, 14, 'fill="#cf4a1d" stroke="#8a3212" stroke-width="1"')
        + P("M118 178L128 185H204V197L196 206H136L120 194Z", 'fill="#2c2b28"') + P("M126 192H206M134 206L130 186M198 206L202 186M150 206V186M182 206V186", 'stroke="#55524b" stroke-width="1.6"') + R(159, 188, 14, 9, 'fill="#6b665c"') + '<circle cx="166" cy="192" r="3" fill="#24221f"/>';
      let rib = ""; for (let i = 0; i < 26; i++) { const k = i / 25, x = lerp(-4, 116, k); rib += `M${r1(x)} ${r1(152 + 34 * k * k)}V${r1(182 + 22 * k)}`; }
      const wall = P("M0 176L118 206V216H0Z", 'fill="#8b9a86"') + P("M-4 146Q60 146 116 182Q124 190 116 196L60 200 -4 190Z", 'fill="#8f978a"') + P(rib, 'stroke="#6f786c" stroke-width="1.1" opacity=".7"') + P("M-4 142Q62 140 118 178Q128 188 118 194Q122 187 114 183Q60 149 -4 150Z", 'fill="#e6e8df"');
      const fade = Array.from({ length: 14 }, (_, i) => R(0, r1(178 + i * 3.2), 212, r1(48 - i * 3.2), `fill="${C}" fill-opacity="${i < 7 ? .13 : .34}"`)).join("") + Array.from({ length: 5 }, (_, i) => R(0, pic - 2, 212, 4 + i * 4, `fill="${C}" fill-opacity=".22"`)).join("");
      const art = R(0, pic - 2, 212, 146, 'fill="#6f8a69"') + br + bl + co + wall + eng + fade;
      const sm = 'M12 0H200Q212 0 212 12V360Q212 372 200 372H12Q0 372 0 360V12Q0 0 12 0Z';
      const mt = t.code && [...t.zh].length < 5 ? t.zh + "站" : t.code || t.no, dy = Math.min(0, top - 214);
      return svg(212, 372,
        P(sm, `fill="${C}"`) + art + R(0, 222, 212, 20, `fill="${C}"`)
        + (top < 212 ? R(0, top - 2, 212, 224 - top, `fill="${C}" fill-opacity=".74"`) : "")
        // the big pale brush letters under the print
        + '<g aria-hidden="true">' + [..."站臺"].map((c, i) => rot(-10, 40 + i * 52, 292 + i * 26, T(14 + i * 50, 300 + i * 30, 62, c, { f: "z", b: 700, c: "#c3e2c8" }))).join("") + "</g>"
        + R(58, 8, 96, 20, `rx="2" fill="#f2f6ee" stroke="${D}" stroke-width="1.4"`) + T(106, 23.5, 15, t.no, { f: "h", b: 700, a: "middle", c: D, max: 88 })
        + PALE("#fff", 33, 39) + S(12, 51, 18, t.line, 188, { c: ink, g: 1.25, b: 700 }) + T(106, 67, 14, t.noEn, { f: "e", a: "middle", c: ink, x: ' letter-spacing=".6"' })
        + P("M212 292V360Q212 372 200 372H128Z", 'fill="#d9ecdc"')
        + out
        + T(206, 364, 15, "→ " + (t.code || t.no[0]), { f: "z", b: 700, a: "end", c: "#66796b", max: 58 })
        + '<circle cx="194" cy="336" r="6.4" style="fill:var(--paper)" stroke="#8fae96" stroke-width="1"/>'
        + P(sm, 'fill="none" stroke="#7da388" stroke-width="1.2"')
        + (t.mark ? INK + `<g transform="translate(0 ${r1(dy)})">` + rot(-7, 60, 184, R(11, 161, 98, 46, 'fill="#fff" fill-opacity=".9" stroke="#c8102e" stroke-width="2.6"') + P("M11 184H109", 'stroke="#c8102e" stroke-width="2"') + T(60, 179, 16, mt, { f: "h", b: 900, a: "middle", c: "#c8102e", max: 88 }) + T(60, 201.5, 16, "已學完", { f: "h", b: 900, a: "middle", c: "#c8102e" })) + "</g>" + "</g></g>" : ""));
    },

    /* the Qing stamp that was used as a ticket */
    qg(t) {
      const red = "#b23c33", soft = "#cf7768", pk = "#ecc0ab", pap = "#f0d9c3", ink = "#17120f", cream = "#f9ead9";
      let d = "M0 0"; const st = 10;
      for (let x = 0; x < 420; x += st) d += `H${x + 2}a3.2 3.4 0 0 0 6 0`; d += "H420";
      for (let y = 0; y < 280; y += st) d += `V${y + 2}a3.4 3.2 0 0 0 0 6`; d += "V280";
      for (let x = 420; x > 0; x -= st) d += `H${x - 2}a3.2 3.4 0 0 0-6 0`; d += "H0";
      for (let y = 280; y > 0; y -= st) d += `V${y - 2}a3.4 3.2 0 0 0 0-6`; d += "Z";
      const nr = t.les ? t.n : t.mark || t.no[0], hz = nr > "\u2e80";
      // a fat old-style figure: red with a light core, and a shadow line
      const cn = (x: number, y: number) => { const s = hz ? 34 : nr.length > 1 ? 41 : 46, by = y + (hz ? 35 : 39), o: Opt = { f: "e", b: 700, a: "middle" };
        return R(x, y, 52, 46, `fill="${pap}"`) + P(Array.from({ length: 11 }, (_, i) => `M${x} ${y + 2 + i * 4}h52`).join(""), 'stroke="#e3ab98" stroke-width=".8"') + T(x + 27.5, by + 1.5, s, nr, { ...o, c: "#e0a493", x: HID }) + HALO(x + 26, by, s, nr, { ...o, c: "#d98d7e" }, red, 2.6) + T(x + 26, by, s, nr, { ...o, c: red, x: ' fill-opacity=".35"' + HID }); };
      let lines = "", wv = ""; for (let y = 64; y < 218; y += 3.4) lines += `M66 ${r1(y)}H354`; for (let y = 18; y < 58; y += 3) wv += `M66 ${y}H354M66 ${y + 206}H354`;
      const bead = (y: number) => P(`M69 ${y}H352`, `stroke="${red}" stroke-width="3" stroke-dasharray=".1 6" stroke-linecap="round"`);
      const band = (y: number, w: string, s: number, max: number, ls: string) => { const [q, z] = fit(w, s, "e", max, 12), o: Opt = { f: "e", b: 700, a: "middle", x: ls }; return R(66, y, 288, 46, `fill="${soft}"`) + T(211.6, y + 33.6 - (s - z) * .35, z, q, { ...o, c: "#8f2a22", x: ls + HID }) + HALO(210, y + 32 - (s - z) * .35, z, q, { ...o, c: cream }, cream, .8); };
      const zi = t.les ? `單字${zhNum(+t.words)}個` : "八成及格";
      // the brush: heavy, each letter set down a little differently
      const brush = (x: number, y: number, s: number, name: string, h: number, wd: number) => { if (!/[\u3000-\u9fff]/.test(name)) return SIDE(x, y, s, name, h, { c: ink }); const c: string[] = name.match(/[0-9A-Za-z.%–]+|[^\s/／：、]/g) || [], cut = c.length > 8 ? [...c.slice(0, 7), "⋮"] : c, z = Math.min(s, h / cut.length), g = Math.min(h / cut.length, z * 1.02), y0 = y + (h - g * cut.length) / 2;
        return `<g style="font-family:${F.z}" font-weight="700" text-anchor="middle" fill="${ink}" stroke="${ink}" stroke-width="${r1(z * .035)}" stroke-linejoin="round" lang="zh-TW">` + cut.map((q, i) => { const k = q > "\u2e80" || q === "⋮" ? z : Math.min(z, wd / tw(q, "z")), cy = y0 + g * i + g / 2; return `<text x="${r1(x + [1, -1.2, .4, -.6][i % 4])}" y="${r1(cy + k * (q > "\u2e80" ? .37 : .33))}" font-size="${r1(k)}" transform="rotate(${[-2.5, 2, -1.2, 3][(i + Math.round(x)) % 4]} ${r1(x)} ${r1(cy)})">${escH(q)}</text>`; }).join("") + "</g>"; };
      return svg(420, 280,
        P(d, `fill="${pap}" stroke="#d2ab8e" stroke-width="1"`)
        + R(12, 12, 396, 256, `fill="${pk}" fill-opacity=".55" stroke="${soft}" stroke-width="1.2"`)
        + R(66, 62, 288, 156, 'fill="#f1cdb9"') + P(lines, 'stroke="#dd9f8c" stroke-width=".8" opacity=".6"')
        + `<g opacity=".62">${DRAGON(red, "#f1cdb9")}</g>`
        + band(14, t.noEn.toUpperCase(), 33, 268, t.noEn.length < 11 ? ' letter-spacing="4"' : "") + band(220, t.en.toUpperCase(), 30, 270, tw(t.en, "e") < 6 ? ' letter-spacing="4"' : "")
        + P(wv, `stroke="${red}" stroke-width=".7" opacity=".45"`) + bead(18) + bead(56) + bead(224) + bead(262)
        + P("M66 14V266M354 14V266M14 62H406M14 218H406", `stroke="${red}" stroke-width="1" opacity=".8"`)
        + cn(13, 14) + cn(355, 14) + cn(13, 220) + cn(355, 220)
        + V(381, 65, 22, "站臺" + t.line, 150, { c: red, mid: true, spread: 1.15 }) + V(39, 65, 24, zi, 150, { c: red, mid: true, spread: 1.2 })
        + T(72, 78, 15, t.day, { f: "e", b: 700, c: ink }) + T(348, 78, 16, t.code, { f: "e", b: 700, a: "end", c: ink })
        + T(74, 212, 16, t.title, { f: "z", b: 700, c: ink, max: 272 })
        + brush(242, 64, 46, (t.from ? t.from.zh : "起點") + (t.from && !lang(t.from.zh) ? "" : "至"), 130, 44) + brush(188, 64, 58, t.zh, 130, 50)
        + (t.mark ? INK + rot(-8, 312, 146, R(281, 102, 62, 86, 'fill="#a8241c"') + R(285, 106, 54, 78, 'fill="none" stroke="#f8e9da" stroke-width="1.6"') + V(312, 108, 24, "已學完", 74, { f: "h", b: 900, c: "#fbeee2", mid: true })) + "</g></g>" : ""));
    },
  };
  /* the dragon looks out from the middle, looped to both sides, over a galloping horse: our own, in plain strokes */
  function DRAGON(c: string, p: string) {
    const body = "M226 92C250 66 312 66 318 102S268 150 210 150 102 140 100 104 168 66 194 92", tail = "M318 102C346 96 352 120 338 130S330 152 344 150";
    const rib = (d: string, w: number) => P(d, `stroke="${c}" stroke-width="${w + 4}"`) + P(d, `stroke="${p}" stroke-width="${w}"`) + P(d, `stroke="${c}" stroke-width="${w - 2}" stroke-dasharray="1.3 4.4" opacity=".75"`);
    const claw = (x: number, y: number, s: number) => P(`M${x} ${y}q${-9 * s} 4 ${-13 * s} 13M${x - 13 * s} ${y + 13}l${-9 * s}-1M${x - 13 * s} ${y + 13}l${-7 * s} 6M${x - 13 * s} ${y + 13}l${-1 * s} 9`, `stroke="${c}" stroke-width="3"`);
    return `<g fill="none" stroke-linecap="round" stroke-linejoin="round">` + rib(tail, 6) + rib(body, 12) + claw(112, 138, 1) + claw(300, 144, -1) + claw(168, 154, 1)
      + P("M190 74Q184 60 172 60M230 74Q236 60 248 60M186 104Q160 116 150 104M234 104Q260 116 270 104", `stroke="${c}" stroke-width="2.4"`)
      + P("M188 78Q210 66 232 78L236 96Q228 116 210 118T184 96Z", `fill="${p}" stroke="${c}" stroke-width="2.6"`) + P("M194 88l10 3M226 88l-10 3M202 104q8 5 16 0M210 92v8", `stroke="${c}" stroke-width="2.4"`)
      // the horse
      + P("M112 176L122 164 134 160 146 166Q170 176 206 170 250 164 270 172L292 160Q312 160 322 170 306 166 294 172L286 180 300 190 318 192 320 198 298 198 270 186Q230 194 196 188L170 198 146 208 134 206 160 194 166 186 146 182 130 172 118 182Z", `fill="${p}" stroke="${c}" stroke-width="2.4"`) + P("M134 160Q142 156 152 160 160 158 166 166M250 186L236 204 224 206M188 188L180 206 168 210", `stroke="${c}" stroke-width="2.4"`) + "</g>";
  }
  /* what doesn't say anything new: a letter's outline, a pattern, the ink over the words (the ticket's label has it) */
  return (k: EarnedTicket, t: TicketFace) => {
    const d = new Date();
    const w = t.facts.find(f => f[1] === "單字");
    return DRAW[k]({ ...t, les: !!w, words: w?.[0] || "0", n: w ? t.facts.find(f => f[1] === "課")?.[0] || "" : "",
      day: `${d.getFullYear()}/${pad2(d.getMonth() + 1)}/${pad2(d.getDate())}`, roc: `${d.getFullYear() - 1911}.${d.getMonth() + 1}.${d.getDate()}` });
  };
})();
