/* Zhàntái · The stamp book's covers: drawn after real Taiwanese stamp books, front and back, and the dialog that picks one.
   Layout and colours follow the real book; the title, crest and pictures are ours (no real logos). Each was checked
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
}

/** text down the page, a character each step */
const cvCol = (t: string, x: number, y: number, step: number, at = "") => [...t].map((c, i) => `<text x="${x}" y="${y + i * step}" ${at}>${c}</text>`).join("");
const cvText = (t: string, x: number, y: number, z: number, at = "") => `<text x="${x}" y="${y}" style="font-size:${z}px" ${at}>${t}</text>`;
/** our crest: 站 in a ring with a dot for each of the six lines, its middle at x, y */
const cvCrest = (x: number, y: number, k = 1) => `<g transform="translate(${x} ${y}) scale(${k})"><g class="o"><circle r="56"/><circle r="38"/></g>`
  + [...Array(6).keys()].map(i => `<circle class="f" cx="${(47 * Math.sin(i * Math.PI / 3)).toFixed(1)}" cy="${(-47 * Math.cos(i * Math.PI / 3)).toFixed(1)}" r="3.4"/>`).join("") + '<text class="z" y="17">站</text></g>';
const cvName = (n: string, x: number, y: number, end = false) => n && cvText(n, x, y, 20, `class="n${end ? " e" : ""}"`);

const COVERS: Record<string, BookCover> = {
  tie: {
    zh: "鐵印帳", en: "Rail stamp book", of: "Taiwan Railways’ 鐵印帳, 2025 (the real one is purple)", cloth: "#1f4d3f", foil: "#dcb95f",
    s: n => {
      const line = '<path d="M0 0V212M10 44V256"/><circle cx="0" cy="0" r="5"/><circle cx="0" cy="106" r="5"/><circle cx="10" cy="150" r="5"/><circle cx="10" cy="256" r="5"/>';
      return cvCol("站臺", 150, 86, 46) + cvCol("集章冊", 150, 196, 46)
        + `<g class="o"><g transform="translate(98 48)">${line}</g><g transform="translate(202 48) scale(-1 1)">${line}</g></g>` + cvCrest(150, 414) + cvName(n, 150, 508);
    },
  },
  blue: {
    zh: "藍皮", en: "Blue Train", of: "the railway stamp book by TR鐵道故事館, blue edition", cloth: "#22344f", foil: "#f4f1e8",
    s: n => '<rect x="-400" y="38" width="1100" height="34" fill="#f4f1e8"/><rect x="62" y="96" width="176" height="56" fill="#f4f1e8"/>'
      + cvText("站臺", 150, 138, 38, 'fill="#22344f" class="sp"') + cvCrest(150, 232, .82)
      + cvText("TAIWAN MANDARIN", 150, 334, 19, 'class="l"') + cvText("STAMP BOOK", 150, 368, 32, 'class="l"') + cvText("車站集章冊", 150, 404, 26) + cvName(n, 150, 470),
  },
  orange: {
    zh: "鳴日", en: "Black and orange", of: "the same book by TR鐵道故事館, 鳴日 edition", cloth: "#221c1a", foil: "#ff7a24", need: ["st", 20],
    s: n => '<rect x="62" y="70" width="176" height="56" fill="#ff7a24"/>' + cvText("站臺", 150, 112, 38, 'fill="#221c1a" class="sp"') + cvCrest(150, 206, .82)
      + '<g fill="#ff7a24"><rect x="-400" y="276" width="1100" height="12"/><rect x="-400" y="306" width="1100" height="400"/></g>'
      + `<g style="--foil:#221c1a">${cvText("TAIWAN MANDARIN", 150, 348, 19, 'class="l"')}${cvText("STAMP BOOK", 150, 382, 32, 'class="l"')}${cvText("車站集章冊", 150, 418, 26)}${cvName(n, 150, 480)}</g>`,
  },
  old: {
    zh: "印章集", en: "1940", of: "臺灣鐵道印章集, 1940, in the National Museum of Taiwan History", cloth: "#22694f", foil: "#e6dfb4", need: ["line", 1],
    s: n => '<rect class="o1" x="22" y="26" width="58" height="282"/>' + cvCol("站", 51, 62, 0, 'style="font-size:28px"') + cvCol("臺", 51, 94, 0, 'style="font-size:28px"') + cvCol("車站集章冊", 51, 142, 38, 'style="font-size:34px"')
      // the round stamp pressed on the front, a mountain in it as on the real one: Jade Mountain, drawn here
      + '<g class="ink"><circle cx="178" cy="318" r="82"/><circle cx="178" cy="318" r="66"/><path d="M116 340l28-34 12 10 26-44 20 30 12-10 26 48M182 272l-4 26 10 14-4 20M144 306l2 16M214 292l-4 20M118 350h120M128 360h100"/></g>'
      + '<text class="inkt" fill="#10231d" x="178" y="378">站臺</text>' + cvName(n, 278, 496, true),
  },
  forest: {
    zh: "林鐵", en: "Forest railway", of: "the Alishan Forest Railway’s stamp passport, 2022", cloth: "#1d1a18", foil: "#cf9f4a", need: ["line", 3],
    s: n => '<g class="o1"><path d="M34 62H246M34 118H246"/></g>' + cvText("STAMP BOOK", 140, 100, 30, 'class="l b"') + cvCrest(140, 236, 1.05) + cvCol("站臺", 140, 344, 40, 'style="font-size:32px"')
      + cvName(n, 140, 440) + cvText("TAIWAN MANDARIN", 140, 488, 17, 'class="l b"'),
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
/** the drawing: the front, or the back as on real ones: the same cloth, the crest above the middle, the name down under it */
const coverSVG = (k: string, back = false) => '<svg viewBox="0 0 300 520" aria-hidden="true" lang="zh-TW">'
  + (back ? cvCrest(150, 170) + cvCol("站臺", 150, 288, 46) : COVERS[k].s(LS.get("idName", "").trim() || clUser()?.name || clUser()?.nickname ? cardFit(18) : "")) + "</svg>";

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
function coverPaint() {
  const k0 = cvLook || coverNow();
  const c = COVERS[k0];
  const mini = (k: string, cls = "", back = false) => `<span class="bk-cv ${back ? "bk " : ""}${k === "forest" && !back ? "slip " : ""}${cls}" data-cv="${k}">${coverSVG(k, back)}</span>`;
  $("cvpv").innerHTML = mini(k0) + mini(k0, "", true);
  $("cvpn").innerHTML = `<p class="cd-jk"><b>${escRuns(c.zh + " " + c.en)}</b><br>${cvLook ? "To earn it: " + coverGoal(k0) + ".<br>" : ""}After ${escRuns(c.of)}.</p><div class="cd-cs cv-cs">`
    + Object.keys(COVERS).map(k => `<button type="button" data-k="${k}" aria-pressed="${k === k0}"${coverHas(k) ? "" : ' class="no"'}><span class="cd-mn">${mini(k, "cd-s")}${coverHas(k) ? "" : `<span class="cd-lk">${ic("lock")}</span>`}</span><b lang="zh-TW">${COVERS[k].zh}</b><small>${coverGoal(k)}</small></button>`).join("")
    + '</div><p class="pv">The name on the cover is the one on your card. Change it on Home: turn your card over, then Edit card.</p>';
  $("cvdlg").querySelectorAll<HTMLElement>("[data-cv]").forEach(e => coverInk(e.dataset.cv!, e));
}
function openCovers() {
  cvPrev = document.activeElement as HTMLElement | null;
  cvLook = "";
  coverPaint();
  $("cvdlg").classList.remove("hid");
  $("cvpn").scrollTop = 0;
  $("cvok").focus({ preventScroll: true });
}
function closeCovers() {
  $("cvdlg").classList.add("hid");
  $("cvpv").innerHTML = $("cvpn").innerHTML = "";
  bkPaint();
  cvPrev?.focus({ preventScroll: true });
}
$("cvok").onclick = closeCovers;
modalKeys($("cvdlg"), closeCovers);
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
  }
};
$("bkcv").onclick = openCovers;
