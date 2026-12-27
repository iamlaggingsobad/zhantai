/* ---------- the real station stamps (車站紀念章, plan/BOOKS.md) ----------
   For everyone, signed in or not (server/src/art.ts, GET /art; not in the public repo). Downloaded at start, kept
   offline in the Cache Storage "zt-art" and shown through blob: URLs, one per station code (stamps/R28). Until it is
   in (first start offline, or no server set up) the app's own drawings show (landmarks.ts). */
const ART_CACHE = "zt-art";
/** stamps/R28 → a blob: URL of its image */
const artUrls = new Map<string, string>();
let artTried = false;

const artOk = () => "caches" in window;
const artReq = (key: string) => CL.api + "/art/" + key;

/** repaint what shows stamps, once new art is in */
function artRepaint() {
  if (!$("book").classList.contains("hid")) {
    const from = bookFrom;
    void openBook(bkSel || null).then(() => {
      bookFrom = from;
      $("bb").classList.toggle("hid", from !== "dk");
    });
  }
}

/** at start: the art kept on this device, then what is new on the server */
async function artOpen() {
  if (!artOk()) {
    return;
  }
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
    return;
  }
  if (artUrls.size) {
    artRepaint();
  }
  await artSync();
}

/** once per start (and again after a sync, if that one failed): download what is new or changed (most starts: one
    small list, nothing else). No account data goes with it, so the sandbox may ask too */
async function artSync() {
  if (artTried || !artOk() || !clOn() || !navigator.onLine) {
    return;
  }
  artTried = true;
  const get = (path: string) => fetch(CL.api + path);
  try {
    const r = await get("/art");
    if (!r.ok) {
      artTried = false;
      return;
    }
    const { items } = await r.json() as ArtList;
    const tags = JSON.parse(LS.get("artTags", "{}")) as Record<string, string>;
    const c = await caches.open(ART_CACHE);
    let changed = false;
    // what is new or changed, 40 files a request (one request each would run into the rate limit)
    const need = items.filter(it => tags[it.key] !== it.etag || !artUrls.has(it.key)).map(it => it.key);
    for (let i = 0; i < need.length; i += 40) {
      const f = await get("/art?keys=" + need.slice(i, i + 40).map(encodeURIComponent).join(","));
      if (!f.ok) {
        // the rest after the next sync
        artTried = false;
        break;
      }
      for (const it of (await f.json() as ArtList).items) {
        if (!it.body) {
          continue;
        }
        const blob = new Blob([Uint8Array.from(atob(it.body), ch => ch.charCodeAt(0))], { type: it.type || "image/png" });
        await c.put(artReq(it.key), new Response(blob, { headers: { "Content-Type": blob.type } }));
        const old = artUrls.get(it.key);
        if (old) {
          URL.revokeObjectURL(old);
        }
        artUrls.set(it.key, URL.createObjectURL(blob));
        tags[it.key] = it.etag;
        changed = true;
      }
    }
    // taken off the server: off the device too
    const keep = new Set(items.map(it => it.key));
    for (const key of [...artUrls.keys()].filter(k => !keep.has(k))) {
      await c.delete(artReq(key));
      URL.revokeObjectURL(artUrls.get(key)!);
      artUrls.delete(key);
      delete tags[key];
      changed = true;
    }
    LS.set("artTags", JSON.stringify(tags));
    if (changed) {
      artRepaint();
    }
  }
  catch (e) {
    // offline or the server is away: try again after the next sync, or next start
    artTried = false;
  }
}

/** forget all of it (tests; a fresh download next time) */
async function artClear() {
  artUrls.forEach(u => URL.revokeObjectURL(u));
  artUrls.clear();
  artTried = false;
  try {
    localStorage.removeItem("artTags");
    if (artOk()) {
      await caches.delete(ART_CACHE);
    }
  }
  catch (e) {
  }
}

let rsSeq = 0;

/** a station's real stamp in the line's ink, with the stamp grain; "" when this device has no art for it.
    The art is white ink on black: it masks a plate of the ink, so one image serves every line colour and dark mode. */
function realStamp(sp: MetroStop | null, ink: string, rot = 0) {
  const url = sp && sp.li < METRO_LINES.length ? artUrls.get("stamps/" + sp.code) : undefined;
  if (!sp || !url) {
    return "";
  }
  const id = "rs" + (++rsSeq);
  return `<svg class="st lm rs" viewBox="0 0 96 96" aria-hidden="true"><defs>`
    + `<mask id="${id}a" maskUnits="userSpaceOnUse" x="0" y="0" width="96" height="96"><image href="${url}" x="3" y="3" width="90" height="90" preserveAspectRatio="xMidYMid meet"/></mask>`
    + grainMask(id + "g", sp.code, 96, true) + `</defs>`
    + `<g transform="rotate(${rot} 48 48)"><g mask="url(#${id}g)" opacity=".94"><rect width="96" height="96" style="fill:${ink}" mask="url(#${id}a)"/></g></g></svg>`;
}

// once every script is in (cloud.js comes after this one)
document.addEventListener("DOMContentLoaded", () => void artOpen());
