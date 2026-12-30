/* ---------- the real station stamps (車站紀念章, plan/BOOKS.md) ----------
   For everyone, signed in or not (server/src/art.ts, GET /art; not in the public repo). Only what is needed is downloaded
   (all 136 are 4.6 MB): the lines being studied, and any other stamp when it is drawn on a screen (artStamp). Kept offline
   in the Cache Storage "zt-art" and shown through blob: URLs, one per station code (stamps/R28). Until one is in, the
   line's blank frame shows with the station's code (waitStamp), and is swapped for it. */
const ART_CACHE = "zt-art";
/** stamps/R28 → a blob: URL of its image */
const artUrls = new Map<string, string>();
/** what the server has, key → tag: asked for once per start, when something is needed */
let artHas: Map<string, string> | null = null;
/** drawn on a screen without its art */
const artWant = new Set<string>();

const artOk = () => "caches" in window;
const artReq = (key: string) => CL.api + "/art/" + key;

/** repaint what shows stamps, once art is taken away */
function artRepaint() {
  if (!$("book").classList.contains("hid")) {
    const from = bookFrom;
    void openBook(bkSel || null).then(() => {
      bookFrom = from;
      $("bb").classList.toggle("hid", from !== "dk");
    });
  }
}

/** a station's real stamp in its line's ink (or ink). Not on this device yet: its line's frame with its code, or the lesson's
    number n, while it is fetched and then swapped in */
function artStamp(sp: MetroStop | null, li: number, rot = 0, n?: number, ink = lineInk(li)) {
  const s = realStamp(sp, ink, rot);
  const alt = () => waitStamp(li, ink, sp?.code || (n ? pad2(n) : ""), rot);
  if (s || !sp || sp.li >= METRO_LINES.length || !artOk() || !clOn()) {
    return s || alt();
  }
  const key = "stamps/" + sp.code;
  if (artHas && !artHas.has(key)) {
    // the server has none
    return alt();
  }
  if (!artWant.has(key)) {
    artWant.add(key);
    clearTimeout(artT);
    artT = window.setTimeout(() => void artSync(), 60);
  }
  return alt().replace("<svg ", `<svg data-art="${sp.code}" data-li="${sp.li}" data-ink="${escH(ink)}" data-rot="${rot || 0}" `);
}
let artT = 0;
/** the drawings on screen whose art is in now */
function artSwap() {
  document.querySelectorAll<SVGElement>("svg[data-art]").forEach(e => {
    const d = e.dataset;
    const s = realStamp(stopAtCode(+d.li!, d.art!), d.ink!, +d.rot!);
    if (s) {
      e.outerHTML = s;
    }
  });
}

/** ends when the art kept on this device is read */
let artKept: Promise<void> = Promise.resolve();
/** at start: the art kept on this device, then what else is needed or has changed */
async function artOpen() {
  if (!artOk()) {
    return;
  }
  await (artKept = artRead());
  artSwap();
  await artSync();
}
async function artRead() {
  try {
    // open() would create an empty cache on a device that never downloaded any art
    const c = await caches.has(ART_CACHE) ? await caches.open(ART_CACHE) : null;
    for (const r of c ? await c.keys() : []) {
      const res = await c!.match(r);
      const key = r.url.slice(r.url.indexOf("/art/") + 5);
      if (res && key && !artUrls.has(key)) {
        artUrls.set(key, URL.createObjectURL(await res.blob()));
      }
    }
  }
  catch (e) {
    // no cache here: the frames stay, or what is needed comes from the server
  }
}

/** the stamps of the lines being studied: a book ridden last, or with a word answered */
async function artLines() {
  const out: string[] = [];
  const last = LS.get("lastDeck", "");
  for (const d of await dbAll("decks")) {
    const li = acicc(d);
    if (li < 0) {
      continue;
    }
    const p = d.id === last ? null : await dbGet("prog", d.id);
    if (d.id === last || [p?.c, ...Object.values(p?.m || {})].some(r => Object.keys(r || {}).length)) {
      out.push(...lineStops(li).map(s => "stamps/" + s.code));
    }
  }
  return out;
}

let artRun: Promise<void> | null = null;
let artMore = false;
/** downloads what is needed and new or changed (most times nothing, or one small list). At start, after a sync or a ride,
    back online, and when a stamp is drawn without its art. No account data goes with it, so the sandbox may ask too */
function artSync(): Promise<void> {
  if (artRun) {
    artMore = true;
    return artRun;
  }
  return artRun = artGet().catch(() => {
    // offline or the server is away: the next time
  }).then(() => {
    artRun = null;
    if (artMore) {
      artMore = false;
      return artSync();
    }
  });
}

async function artGet() {
  if (!artOk() || !clOn() || !navigator.onLine) {
    return;
  }
  await artKept;
  const want = new Set([...artWant, ...await artLines()]);
  if (artHas ? [...want].every(k => artUrls.has(k) || !artHas!.has(k)) : !want.size && !artUrls.size) {
    return;
  }
  const get = (path: string) => fetch(CL.api + path);
  const tags = JSON.parse(LS.get("artTags", "{}")) as Record<string, string>;
  if (!artHas) {
    const r = await get("/art");
    if (!r.ok) {
      return;
    }
    artHas = new Map((await r.json() as ArtList).items.map(it => [it.key, it.etag]));
  }
  const c = await caches.open(ART_CACHE);
  // what is on this device and changed, or is needed and isn't here; 40 files a request (one request each would run into
  // the rate limit)
  const need = [...artHas].filter(([k, tag]) => artUrls.has(k) ? tags[k] !== tag : want.has(k)).map(([k]) => k);
  // what is on a screen now comes first
  need.sort((a, b) => +artWant.has(b) - +artWant.has(a));
  for (let i = 0; i < need.length; i += 40) {
    const f = await get("/art?keys=" + need.slice(i, i + 40).map(encodeURIComponent).join(","));
    if (!f.ok) {
      // the rest next time
      break;
    }
    for (const it of (await f.json() as ArtList).items) {
      if (!it.body) {
        continue;
      }
      const blob = new Blob([Uint8Array.from(atob(it.body), ch => ch.charCodeAt(0))], { type: it.type || "image/png" });
      await c.put(artReq(it.key), new Response(blob, { headers: { "Content-Type": blob.type } }));
      const old = artUrls.get(it.key);
      artUrls.set(it.key, URL.createObjectURL(blob));
      if (old) {
        URL.revokeObjectURL(old);
      }
      tags[it.key] = it.etag;
      artWant.delete(it.key);
    }
    LS.set("artTags", JSON.stringify(tags));
    artSwap();
  }
  // taken off the server: off the device too. One that was never downloaded is not that
  const gone = [...artUrls.keys()].filter(k => !artHas!.has(k));
  for (const key of gone) {
    await c.delete(artReq(key));
    URL.revokeObjectURL(artUrls.get(key)!);
    artUrls.delete(key);
    delete tags[key];
  }
  if (gone.length) {
    LS.set("artTags", JSON.stringify(tags));
    artRepaint();
  }
}
addEventListener("online", () => void artSync());

/** forget all of it (tests; a fresh download next time) */
async function artClear() {
  artUrls.forEach(u => URL.revokeObjectURL(u));
  artUrls.clear();
  artWant.clear();
  artHas = null;
  LS.del("artTags");
  try {
    if (artOk()) {
      await caches.delete(ART_CACHE);
    }
  }
  catch (e) {
  }
}

let rsSeq = 0;

/* where each stamp's image goes in the 96 x 96 stamp box, "R28:<x>,<y>,<width>" in tenths: every shape covers the same area
   (a circle of STAMP_D) round the same middle, so a wide oval looks as big as a circle. Made by plan/stamps/tools/fit.py */
const ART_FIT = ""
  + "BL01:13,99,957 BL02:-9,101,949 BL03:4,103,950 BL04:-10,90,983 BL05:-13,81,956 BL06:19,99,929 BL07:3,81,962 BL08:11,83,965 BL09:4,126,942 BL10:11,115,919 BL11:-2,156,964 BL12:-2,161,966 BL13:-2,94,948 BL14:0,164,960 BL15:-4,160,979 BL16:-10,80,974 BL17:17,92,944 BL18:48,82,915 BL19:-5,89,961 BL20:-15,109,988 BL21:33,108,910 BL22:-18,92,959 BL23:-2,176,966 "
  + "BR01:187,-6,596 BR02:162,-2,623 BR03:175,17,615 BR04:162,1,625 BR05:163,-6,616 BR06:159,-2,626 BR07:165,-4,629 BR08:165,22,624 BR09:-4,157,966 BR10:-4,160,979 BR11:0,160,968 BR12:161,-5,627 BR13:191,-14,596 BR14:170,26,620 BR15:166,4,625 BR16:178,0,605 BR17:184,8,605 BR18:163,19,627 BR19:173,26,616 BR20:162,2,628 BR21:164,22,625 BR22:157,27,634 BR23:171,-3,615 BR24:-2,176,966 "
  + "G01:-4,148,966 G02:-6,168,979 G03:-26,166,994 G03A:-2,141,966 G04:-9,147,981 G05:-19,148,987 G06:-16,160,980 G07:-4,160,968 G08:-15,139,981 G09:-2,160,966 G10:-2,163,974 G11:-13,144,988 G12:-2,156,973 G13:-6,142,986 G14:-2,159,964 G15:0,149,962 G16:0,160,968 G17:-15,147,989 G18:-19,145,987 G19:-22,145,1003 "
  + "O01:48,103,855 O02:100,87,776 O03:83,96,797 O04:81,99,790 O05:-2,159,966 O06:-2,166,970 O07:0,164,960 O08:0,149,962 O09:59,94,823 O10:87,108,787 O11:-8,159,981 O12:96,115,775 O13:104,88,766 O14:94,83,784 O15:87,102,811 O16:88,89,815 O17:75,93,817 O18:82,101,811 O19:75,115,803 O20:72,98,832 O21:100,88,763 O50:61,91,823 O51:54,124,830 O52:74,87,801 O53:82,96,784 O54:76,92,800 "
  + "R01:64,88,863 R02:56,49,854 R03:34,69,868 R04:64,55,839 R05:-4,157,966 R06:55,44,858 R07:-2,166,970 R08:-2,167,970 R09:72,45,856 R10:-4,161,968 R11:-2,159,964 R12:48,60,873 R13:-8,159,981 R14:54,53,881 R15:70,51,816 R16:44,61,864 R17:35,61,848 R18:61,52,822 R19:52,69,901 R20:88,52,790 R21:74,71,817 R22:53,70,874 R22A:30,83,868 R23:56,37,856 R24:57,52,900 R25:53,37,847 R26:50,71,871 R27:30,49,848 R28:32,40,914 "
  + "Y07:71,71,818 Y08:71,71,819 Y09:71,71,818 Y10:71,71,819 Y11:71,70,819 Y12:71,71,819 Y13:71,71,819 Y14:71,71,818 Y15:71,71,819 Y16:71,71,819 Y17:71,71,819 Y18:71,71,818 Y19:71,71,819 Y20:71,71,819 ";
const artFits = new Map(ART_FIT.trim().split(" ").map(t => {
  const [code, at] = t.split(":");
  return [code, at.split(",").map(n => +n / 10)] as const;
}));
/** a round stamp's size in its 96-unit box; the other shapes match its area */
const STAMP_D = 82;

/** a station's real stamp in the line's ink, with the stamp grain; "" when this device has no art for it.
    The art is white ink on black: it masks a plate of the ink, so one image serves every line colour and dark mode. */
function realStamp(sp: MetroStop | null, ink: string, rot = 0) {
  const url = sp && sp.li < METRO_LINES.length ? artUrls.get("stamps/" + sp.code) : undefined;
  if (!sp || !url) {
    return "";
  }
  const id = "rs" + (++rsSeq);
  // a stamp added since the table was made: inside the round stamps' size
  const at = artFits.get(sp.code);
  const o = (96 - STAMP_D) / 2;
  const img = at ? `x="${at[0]}" y="${at[1]}" width="${at[2]}" height="200" preserveAspectRatio="xMinYMin meet"` : `x="${o}" y="${o}" width="${STAMP_D}" height="${STAMP_D}"`;
  // no class of a route row (lm, rs): their padding made the stamps small, their hover tint showed behind them
  return `<svg class="st st-real" viewBox="0 0 96 96" aria-hidden="true"><defs>`
    + `<mask id="${id}a" maskUnits="userSpaceOnUse" x="-2" y="-2" width="100" height="100"><image href="${url}" ${img}/></mask>`
    + grainMask(id + "g", sp.code, 96, false) + `</defs>`
    + `<g transform="rotate(${rot} 48 48)"><g mask="url(#${id}g)" opacity=".94"><rect x="-2" y="-2" width="100" height="100" style="fill:${ink}" mask="url(#${id}a)"/></g></g></svg>`;
}

// once every script is in (cloud.js comes after this one)
document.addEventListener("DOMContentLoaded", () => void artOpen());
