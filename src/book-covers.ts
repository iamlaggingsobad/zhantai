/* Zhàntái · The stamp book's covers: drawn after real Taiwanese stamp books, front and back, and the dialog that picks one;
   and the owner's name and signature on its first page.
   Layout and colours follow the real book; the title, crest and pictures are ours (no real logos). Each front was checked
   against photos, 2026-12-28 (plan/design/mockups/stamps-directions/SOURCES.md). The choice (bookCv) syncs like the card's
   (pickSet in cloud.ts); a cover earned is kept with the stamps ("cover:orange"). The name on it is the card's. */

/** what earns a cover: stations stamped, or whole lines (every stop with a lesson) */
type CoverNeed = "st" | "line";
interface BookCover {
  zh: string;
  en: string;
  /** the real book */
  of: string;
  /** the cloth and what is printed on it */
  cloth: string;
  foil: string;
  /** none: yours from the start */
  need?: [CoverNeed, number];
  /** the front, in 300 x 520; a wide band may run past its sides. n is the name, safe in HTML, or nothing */
  s: (n: string) => string;
  /** the back: the front's bands, marks and type carried round. No photo of a real back was found */
  b: string;
}

/** text down the page, a character each step */
const cvCol = (t: string, x: number, y: number, step: number, at = "") => [...t].map((c, i) => `<text x="${x}" y="${y + i * step}" ${at}>${c}</text>`).join("");
const cvText = (t: string, x: number, y: number, z: number, at = "") => `<text x="${x}" y="${y}" style="font-size:${z}px" ${at}>${t}</text>`;
/** our crest: 站 in a ring with a dot for each of the six lines, its middle at x, y */
const cvCrest = (x: number, y: number, k = 1) => `<g transform="translate(${x} ${y}) scale(${k})"><g class="o"><circle r="56"/><circle r="38"/></g>`
  + [...Array(6).keys()].map(i => `<circle class="f" cx="${(47 * Math.sin(i * Math.PI / 3)).toFixed(1)}" cy="${(-47 * Math.cos(i * Math.PI / 3)).toFixed(1)}" r="3.4"/>`).join("") + '<text class="z" y="17">站</text></g>';
const cvName = (n: string, x: number, y: number, end = false) => n && cvText(n, x, y, 20, `class="n${end ? " e" : ""}"`);

/** a metro line down each side of the middle, h long */
const cvRails = (y: number, h: number) => {
  const line = `<path d="M0 0V${h - 44}M10 44V${h}"/>` + [[0, 0], [0, (h - 44) / 2], [10, (h + 44) / 2], [10, h]].map(([x, c]) => `<circle cx="${x}" cy="${c}" r="5"/>`).join("");
  return `<g class="o"><g transform="translate(98 ${y})">${line}</g><g transform="translate(202 ${y}) scale(-1 1)">${line}</g></g>`;
};
/** the round stamp pressed on the 1940 cover, 164 wide, its middle at x, y */
const cvInk = (x: number, y: number, k: number, pic: string, t: string) => `<g transform="translate(${x} ${y}) scale(${k})"><g class="ink"><circle r="82"/><circle r="66"/>${pic}</g>${t}</g>`;

/** the island in the cloth's gold (the outline is metro.ts's), its middle at x, y and h tall */
const cvIsle = (x: number, y: number, h: number) => `<path class="f" stroke="var(--foil)" stroke-width="3" stroke-linejoin="round" d="M${TW_ISLAND.map(([lo, la]) => (x + (lo - 121) * h / 3.7).toFixed(1) + " " + (y + (23.6 - la) * h / 3.4).toFixed(1)).join("L")}z"/>`;
/** the red and white book's lower part: red, white stripes that stop at the words */
const cvStripes = (words: string) => '<rect x="-400" y="326" width="1100" height="400" fill="#d63f1c"/><path d="' + [340, 364, 388, 412].map(y => `M-400 ${y}H40M260 ${y}H700`).join("") + `" stroke="#f7f4ee" stroke-width="10"/><g style="--foil:#f7f4ee">${words}</g>`;

const COVERS: Record<string, BookCover> = {
  tie: {
    zh: "鐵印帳", en: "Rail stamp book", of: "Taiwan Railways’ 鐵印帳, 2025", cloth: "#702a8a", foil: "#e0bd62",
    s: n => cvCol("站臺", 150, 86, 46) + cvCol("集章冊", 150, 196, 46) + cvRails(48, 256) + cvCrest(150, 414) + cvName(n, 150, 508),
    b: cvCrest(150, 106) + cvCol("站臺", 150, 356, 46) + cvRails(296, 150),
  },
  blue: {
    zh: "藍皮", en: "Blue Train", of: "the railway stamp book by TR鐵道故事館, blue edition", cloth: "#22344f", foil: "#f4f1e8",
    s: n => '<rect x="-400" y="38" width="1100" height="34" fill="#f4f1e8"/><rect x="62" y="96" width="176" height="56" fill="#f4f1e8"/>'
      + cvText("站臺", 150, 138, 38, 'fill="#22344f" class="sp"') + cvCrest(150, 232, .82)
      + cvText("TAIWAN MANDARIN", 150, 334, 19, 'class="l"') + cvText("STAMP BOOK", 150, 368, 32, 'class="l"') + cvText("車站集章冊", 150, 404, 26) + cvName(n, 150, 470),
    b: '<rect x="-400" y="38" width="1100" height="34" fill="#f4f1e8"/>' + cvCrest(150, 232, .82) + '<rect x="98" y="424" width="104" height="36" fill="#f4f1e8"/>' + cvText("站臺", 150, 451, 24, 'fill="#22344f" class="sp"'),
  },
  red: {
    zh: "紅白", en: "Red and white", of: "the railway stamp book by TR鐵道故事館 with a strap, Keelung to Changhua", cloth: "#f7f4ee", foil: "#d63f1c", need: ["st", 10],
    s: n => '<rect x="75" y="52" width="150" height="50" fill="#d63f1c"/>' + cvText("站臺", 150, 90, 34, 'fill="#f7f4ee" class="sp"') + cvCrest(150, 172, .8)
      // the strap that holds it shut, from the back over the edge
      + '<path d="M700 238H250a25 25 0 0 0 0 50H700z" fill="#d63f1c"/><circle cx="254" cy="263" r="7" fill="#b02f12"/>'
      + cvStripes(cvText("TAIWAN MANDARIN", 150, 354, 17, 'class="l"') + cvText("STAMP BOOK", 150, 386, 28, 'class="l"') + cvText("車站集章冊", 150, 421, 26) + cvName(n, 150, 478)),
    b: cvCrest(150, 172, .8) + '<path d="M-400 238H60v50H-400z" fill="#d63f1c"/><path d="M52 246v34" stroke="#f7f4ee" stroke-width="2" stroke-dasharray="4 4"/>' + cvStripes(cvText("站臺", 150, 392, 34, 'class="sp"')),
  },
  orange: {
    zh: "鳴日", en: "Black and orange", of: "the same book by TR鐵道故事館, 鳴日 edition", cloth: "#221c1a", foil: "#ff7a24", need: ["st", 20],
    s: n => '<rect x="62" y="70" width="176" height="56" fill="#ff7a24"/>' + cvText("站臺", 150, 112, 38, 'fill="#221c1a" class="sp"') + cvCrest(150, 206, .82)
      + '<g fill="#ff7a24"><rect x="-400" y="276" width="1100" height="12"/><rect x="-400" y="306" width="1100" height="400"/></g>'
      + `<g style="--foil:#221c1a">${cvText("TAIWAN MANDARIN", 150, 348, 19, 'class="l"')}${cvText("STAMP BOOK", 150, 382, 32, 'class="l"')}${cvText("車站集章冊", 150, 418, 26)}${cvName(n, 150, 480)}</g>`,
    b: cvCrest(150, 160, .82) + '<g fill="#ff7a24"><rect x="-400" y="276" width="1100" height="12"/><rect x="-400" y="306" width="1100" height="400"/></g><rect x="98" y="424" width="104" height="36" fill="#221c1a"/>'
      + cvText("站臺", 150, 451, 24, 'fill="#ff7a24" class="sp"'),
  },
  old: {
    zh: "印章集", en: "1940", of: "臺灣鐵道印章集, 1940, in the National Museum of Taiwan History", cloth: "#22694f", foil: "#e6dfb4", need: ["line", 1],
    s: n => '<rect class="o1" x="22" y="26" width="58" height="282"/>' + cvCol("站", 51, 62, 0, 'style="font-size:28px"') + cvCol("臺", 51, 94, 0, 'style="font-size:28px"') + cvCol("車站集章冊", 51, 142, 38, 'style="font-size:34px"')
      // the round stamp pressed on the front, a mountain in it as on the real one: Jade Mountain, drawn here
      + cvInk(178, 318, 1, '<path d="M-62 22l28-34 12 10 26-44 20 30 12-10 26 48M4-46l-4 26 10 14-4 20M-34-12l2 16M36-26l-4 20M-60 32h120M-50 42h100"/>', '<text class="inkt" fill="#10231d" y="60">站臺</text>') + cvName(n, 278, 496, true),
    // the same stamp smaller with a train in it, and the title's box down to the shop's mark
    b: cvInk(150, 196, .8, '<path d="M-36 30V-26q0-12 12-12h48q12 0 12 12V30q0 8-8 8h-56q-8 0-8-8zM-26-24h52v26h-52zM0-24v26M-22 38l-14 18M22 38l14 18M-32 52h64"/><circle cx="-20" cy="20" r="5"/><circle cx="20" cy="20" r="5"/>', "")
      + '<rect class="o1" x="129" y="400" width="42" height="72"/>' + cvCol("站臺", 150, 430, 30, 'style="font-size:26px"'),
  },
  metro: {
    zh: "捷運篇", en: "Metro edition", of: "TR鐵道故事館’s travel passport for metro station stamps", cloth: "#1c5c34", foil: "#e8cf6a", need: ["line", 2],
    s: n => cvText("站臺", 150, 62, 34, 'class="sp"') + cvText("TAIWAN MANDARIN", 150, 90, 17, 'class="l b"') + cvIsle(150, 208, 196) + `<g style="--foil:#1c5c34">${cvCrest(152, 196, .42)}</g>`
      + cvText("車站集章冊", 150, 360, 36) + cvText("STAMP BOOK", 150, 390, 22, 'class="l b"') + cvText("捷運篇", 150, 432, 26, 'class="sp"') + cvText("METRO EDITION", 150, 456, 16, 'class="l b"') + cvName(n, 150, 500),
    b: cvIsle(150, 190, 120) + cvText("站臺", 150, 330, 34, 'class="sp"') + cvText("TAIWAN MANDARIN", 150, 358, 17, 'class="l b"')
      // six stops on a line, one for each metro line in the book
      + '<g class="o"><path d="M75 440H225"/>' + [0, 1, 2, 3, 4, 5].map(i => `<circle cx="${75 + i * 30}" cy="440" r="5"/>`).join("") + "</g>",
  },
  forest: {
    zh: "林鐵", en: "Forest railway", of: "the Alishan Forest Railway’s stamp passport, 2022", cloth: "#1d1a18", foil: "#cf9f4a", need: ["line", 3],
    s: n => '<g class="o1"><path d="M34 62H246M34 118H246"/></g>' + cvText("STAMP BOOK", 140, 100, 30, 'class="l b"') + cvCrest(140, 236, 1.05) + cvCol("站臺", 140, 344, 40, 'style="font-size:32px"')
      + cvName(n, 140, 440) + cvText("TAIWAN MANDARIN", 140, 488, 17, 'class="l b"'),
    b: '<g class="o1"><path d="M54 62H266M54 118H266"/></g>' + cvCrest(160, 236, 1.05) + cvText("站臺", 160, 101, 32, 'class="sp"') + cvText("TAIWAN MANDARIN", 160, 488, 17, 'class="l b"'),
  },
};

const coverHas = (k: string) => !COVERS[k].need || !!stampsGot()["cover:" + k];
/** the cover on the book */
const coverNow = () => {
  const k = LS.get("bookCv", "tie");
  return Object.hasOwn(COVERS, k) && coverHas(k) ? k : "tie";
};
/** a cover's colours, for the book under it */
const coverInk = (k: string, el: HTMLElement) => {
  el.style.setProperty("--cloth", COVERS[k].cloth);
  el.style.setProperty("--foil", COVERS[k].foil);
};
/** the drawing: the front or the back */
const coverSVG = (k: string, back = false) => '<svg viewBox="0 0 300 520" aria-hidden="true" lang="zh-TW">'
  + (back ? COVERS[k].b : COVERS[k].s(LS.get("idName", "").trim() || clUser()?.name || clUser()?.nickname ? cardFit(18) : "")) + "</svg>";

/* ---------- earning ---------- */
/** stations stamped, and lines with every stop stamped; the Stamps tab counts them */
let cvF: Record<CoverNeed, number> = { st: 0, line: 0 };
function coverGoal(k: string) {
  const nd = COVERS[k].need;
  if (!nd) {
    return "Yours from the start";
  }
  const [what, n] = nd;
  const to = what === "st" ? "Stamp " + n + " stations" : n === 1 ? "Fill a whole line" : "Fill " + n + " whole lines";
  return to + (coverHas(k) ? ": earned" : n > 1 ? " (" + cvF[what] + " so far)" : "");
}
/** gives the covers earned by now, and says so */
function coverCheck(f: typeof cvF) {
  cvF = f;
  // covers locked by hand in the sandbox stay locked
  const off = sbxOn() ? sbxOffList() : [];
  const nw = Object.keys(COVERS).filter(k => !coverHas(k) && !off.includes("cover:" + k) && cvF[COVERS[k].need![0]] >= COVERS[k].need![1] && award("cover:" + k));
  if (nw.length) {
    toast((nw.length > 1 ? nw.length + " new covers" : "New cover: " + COVERS[nw[0]].en) + " for your stamp book. Pick one with Change cover, under the shut book.", 5000);
  }
}

/* ---------- picking one ---------- */
/** a cover looked at but not earned yet */
let cvLook = "";
let cvPrev: HTMLElement | null = null;
/** what a cover is, under the preview (as cardDesc) */
function coverDesc(k: string, locked: boolean) {
  const c = COVERS[k];
  return `<b>${escRuns(c.zh + " " + c.en)}</b><br>${locked ? "To earn it: " + coverGoal(k) + ".<br>" : ""}After ${escRuns(c.of)}.`;
}
/** held here, as cdDs is */
const cvDs = $("cvds");
const coverRoom = () => jkRoom(cvDs, Object.keys(COVERS).map(k => coverDesc(k, !coverHas(k))));
function coverPaint() {
  const k0 = cvLook || coverNow();
  const mini = (k: string, cls = "", back = false) => `<span class="bk-cv ${back ? "bk " : ""}${k === "forest" ? "flap " : ""}${cls}" data-cv="${k}">${coverSVG(k, back)}</span>`;
  $("cvpv").innerHTML = mini(k0) + mini(k0, "", true);
  cvDs.innerHTML = coverDesc(k0, !!cvLook);
  $("cvpn").innerHTML = '<div class="cd-cs cv-cs">'
    + Object.keys(COVERS).map(k => `<button type="button" data-k="${k}" aria-pressed="${k === k0}"${coverHas(k) ? "" : ' class="no"'}><span class="cd-mn">${mini(k, "cd-s")}${coverHas(k) ? "" : `<span class="cd-lk">${ic("lock")}</span>`}</span><b lang="zh-TW">${COVERS[k].zh}</b><small>${coverGoal(k)}</small></button>`).join("")
    + '</div><p class="pv">The name on the cover is the one on your card. Change it on Home: turn your card over, then Edit card.</p>';
  $("cvdlg").querySelectorAll<HTMLElement>("[data-cv]").forEach(e => coverInk(e.dataset.cv!, e));
  jkPlace(cvDs, $("cvpn"));
}
function openCovers() {
  cvPrev = document.activeElement as HTMLElement | null;
  cvLook = "";
  coverPaint();
  $("cvdlg").classList.remove("hid");
  coverRoom();
  $("cvpn").scrollTop = 0;
  $("cvok").focus({ preventScroll: true });
}
function closeCovers() {
  $("cvdlg").classList.add("hid");
  $("cvpv").innerHTML = $("cvpn").innerHTML = cvDs.innerHTML = "";
  bkPaint();
  paintSumm();
  cvPrev?.focus({ preventScroll: true });
}
$("cvok").onclick = closeCovers;
modalKeys($("cvdlg"), closeCovers);
pickEnter($("cvdlg"), closeCovers, coverHas);
$("cvpn").onclick = e => {
  const k = (e.target as Element).closest<HTMLElement>("[data-k]")?.dataset.k;
  if (k) {
    // one not earned yet is only shown
    cvLook = coverHas(k) ? "" : k;
    if (!cvLook) {
      pickSet("bookCv", k);
    }
    const top = $("cvpn").scrollTop;
    coverPaint();
    $("cvpn").scrollTop = top;
    $("cvpn").querySelector<HTMLElement>(`[data-k="${k}"]`)!.focus({ preventScroll: true });
    if (pickTwice(e, "Cover" + k) && !cvLook) {
      closeCovers();
    }
  }
};
$("bkcv").onclick = openCovers;
/* from Settings the stamp book may not have been open yet: count the stamps first, so what is earned is right */
$("cvrow").onclick = async () => {
  await bookFacts();
  openCovers();
};
/* the words' room follows the dialog's width */
addEventListener("resize", () => {
  if (!$("cddlg").classList.contains("hid")) {
    jkPlace(cdDs, $("cdpn"));
    cardRoom();
  }
  if (!$("cvdlg").classList.contains("hid")) {
    jkPlace(cvDs, $("cvpn"));
    coverRoom();
  }
});

/* ---------- the owner: name and signature on the book's first page (2026-12-28) ----------
   Like a passport's holder page: the name is the card's, the signature one you draw. It is kept as strokes of a path in a
   600 x 200 box ("M12,40l3,-2l..."), at most SIG_MAX letters, so it syncs and goes in backups like the cover (bookSig,
   pickSet in cloud.ts). Empty: not signed. */
const SIG_W = 600;
const SIG_H = 200;
const SIG_MAX = 3000;
const sigOk = (v: string) => v.length <= SIG_MAX && /^(M\d{1,3},\d{1,3}(l-?\d{1,3},-?\d{1,3})*)*$/.test(v);
const sigNow = () => {
  const v = LS.get("bookSig", "");
  return sigOk(v) ? v : "";
};
/** half the pen's width in the box's units (the stroke of .bk-sv's svg is 7 of them) */
const SIG_PEN = 3.5;
/** the signature cut to its ink, so it starts at the name's left edge and rests on the line wherever on the pad it was
    drawn. As big as in the whole box: its height is its share of the box's */
function sigSVG(d: string) {
  const pts = sigParse(d).flat();
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const x = Math.min(...xs) - SIG_PEN, y = Math.min(...ys) - SIG_PEN;
  const w = Math.max(...xs) + SIG_PEN - x, h = Math.max(...ys) + SIG_PEN - y;
  return `<svg viewBox="${x} ${y} ${w} ${h}" height="${+(100 * h / SIG_H).toFixed(2)}%" preserveAspectRatio="xMinYMax" aria-hidden="true"><path d="${d}"/></svg>`;
}
/** the box at the foot of the first page; a tap anywhere on the signature's row signs */
function bkOwner() {
  const el = document.createElement("div");
  el.className = "bk-ow";
  el.innerHTML = '<div class="bk-or"><span class="bk-ol"><span lang="zh-TW">姓名</span>Name</span><b><span></span></b></div>'
    + '<button type="button" class="bk-or bk-sg"><span class="bk-ol"><span lang="zh-TW">簽名</span>Signature</span><span class="bk-sv"></span></button>';
  const nm = el.querySelector("b>span")!;
  nm.append(...zhRuns(cardName()));
  const b = el.querySelector<HTMLButtonElement>(".bk-sg")!;
  const d = sigNow();
  // the pen comes after the words, so the words start where the name does
  b.querySelector(".bk-sv")!.innerHTML = d ? sigSVG(d) : `<span class="bk-sp"><span>Sign here</span>${ic("pen")}</span>`;
  b.setAttribute("aria-label", d ? "Your signature. Sign again" : "Sign your stamp book");
  b.onclick = () => openSign();
  return el;
}

/** the strokes drawn so far, in the box's units */
let sgStrokes: [number, number][][] = [];
let sgPrev: HTMLElement | null = null;
/** strokes as the path kept; step: the least move kept between two points (a bigger one when it would be too long) */
function sigPath(step: number) {
  let out = "";
  for (const st of sgStrokes) {
    let [x, y] = st[0];
    out += "M" + x + "," + y;
    let dot = true;
    for (const [px, py] of st.slice(1)) {
      if (Math.hypot(px - x, py - y) >= step) {
        out += "l" + (px - x) + "," + (py - y);
        [x, y] = [px, py];
        dot = false;
      }
    }
    // a dot: a path that goes nowhere is only drawn with a line in it
    if (dot) {
      out += "l0,0";
    }
  }
  return out;
}
function sigDraw() {
  const c = $("sgpad") as HTMLCanvasElement;
  const r = c.getBoundingClientRect();
  const k = devicePixelRatio || 1;
  if (c.width !== Math.round(r.width * k)) {
    c.width = Math.round(r.width * k);
    c.height = Math.round(r.height * k);
  }
  const g = c.getContext("2d")!;
  g.setTransform(c.width / SIG_W, 0, 0, c.height / SIG_H, 0, 0);
  g.clearRect(0, 0, SIG_W, SIG_H);
  // the line to sign on
  g.strokeStyle = getComputedStyle(c).getPropertyValue("--sg-ln") || "#8f897d";
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(24, 160);
  g.lineTo(SIG_W - 24, 160);
  g.stroke();
  g.strokeStyle = getComputedStyle(c).color;
  g.lineWidth = 6;
  g.lineCap = g.lineJoin = "round";
  for (const st of sgStrokes) {
    g.beginPath();
    g.moveTo(...st[0]);
    // a dot shows too
    g.lineTo(st[0][0] + .1, st[0][1]);
    st.slice(1).forEach(([x, y]) => g.lineTo(x, y));
    g.stroke();
  }
  ($("sgun") as HTMLButtonElement).disabled = ($("sgcl") as HTMLButtonElement).disabled = !sgStrokes.length;
}
/** the strokes of a kept path, to draw on again */
function sigParse(d: string) {
  const out: [number, number][][] = [];
  for (const m of d.matchAll(/([Ml])(-?\d+),(-?\d+)/g)) {
    if (m[1] === "M") {
      out.push([[+m[2], +m[3]]]);
    } else {
      const st = out[out.length - 1];
      const [x, y] = st[st.length - 1];
      st.push([x + +m[2], y + +m[3]]);
    }
  }
  return out;
}
function openSign() {
  sgPrev = document.activeElement as HTMLElement | null;
  sgStrokes = sigParse(sigNow());
  $("sgdlg").classList.remove("hid");
  sigDraw();
  $("sgok").focus({ preventScroll: true });
}
function closeSign() {
  $("sgdlg").classList.add("hid");
  sgStrokes = [];
  (sgPrev && sgPrev.isConnected ? sgPrev : $("bkb")).focus({ preventScroll: true });
}
$("sgno").onclick = closeSign;
modalKeys($("sgdlg"), closeSign);
$("sgun").onclick = () => {
  sgStrokes.pop();
  sigDraw();
};
$("sgcl").onclick = () => {
  sgStrokes = [];
  sigDraw();
};
$("sgok").onclick = () => {
  let step = 3;
  let d = sigPath(step);
  while (d.length > SIG_MAX && step < 60) {
    step *= 1.5;
    d = sigPath(step);
  }
  // too long: the one kept before stays
  if (d.length > SIG_MAX) {
    toast("That signature is too long to keep. Try a shorter one.", 3500);
    return;
  }
  if (d !== sigNow()) {
    pickSet("bookSig", d);
  }
  closeSign();
  // the first page shows it at once
  bkPaint();
};
{
  const c = $("sgpad") as HTMLCanvasElement;
  const at = (e: PointerEvent): [number, number] => {
    const r = c.getBoundingClientRect();
    const x = Math.round((e.clientX - r.left) / r.width * SIG_W);
    const y = Math.round((e.clientY - r.top) / r.height * SIG_H);
    return [Math.max(0, Math.min(SIG_W - 1, x)), Math.max(0, Math.min(SIG_H - 1, y))];
  };
  // the finger drawing; a second one, or the palm, draws nothing
  let down = 0;
  c.onpointerdown = e => {
    if (down || e.button) {
      return;
    }
    down = e.pointerId;
    c.setPointerCapture(e.pointerId);
    sgStrokes.push([at(e)]);
    sigDraw();
  };
  c.onpointermove = e => {
    if (e.pointerId === down) {
      // the points the browser gathered between two frames too, for a smooth line
      const all = e.getCoalescedEvents?.() || [];
      for (const p of all.length ? all : [e]) {
        sgStrokes[sgStrokes.length - 1].push(at(p));
      }
      sigDraw();
    }
  };
  c.onpointerup = c.onpointercancel = e => {
    if (e.pointerId === down) {
      down = 0;
    }
  };
}
addEventListener("resize", () => {
  if (!$("sgdlg").classList.contains("hid")) {
    sigDraw();
  }
});
