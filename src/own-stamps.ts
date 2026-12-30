/* ---------- the app's own stamps: the milestones, a whole book, a deck you added ----------
   One set for the whole app: the stamp book, the end of a ride and a lesson draw the same files (icons/stamps). Drawn anew in
   the manner of the station stamps they stand beside (one ink, a thin frame the scene runs over, a small name), after
   the photos listed in plan/design/LESSON-STAMP-SOURCES.md. Each file is a mask, so one drawing serves every ink, light and dark. */

/** where each drawing sits in the 96 x 96 stamp box: x, y, width, height. A milestone covers about as much as a station's
    stamp, the bigger ones a little more, a whole book the most */
const OWN_FIT: Record<string, [number, number, number, number]> = {
  "first": [7.6, 9, 80.7, 78], "streak-3": [8.4, 10.8, 79.2, 74.4], "streak-7": [10.1, 10.9, 75.8, 74.3],
  "streak-14": [9.3, 11.5, 77.4, 73], "streak-30": [11.4, 10.4, 73.1, 75.2], "streak-100": [9.3, 5.9, 77.3, 84.2],
  "streak-365": [7.6, 7.5, 80.9, 81], "ans-100": [1.1, 14.8, 93.9, 66.4], "ans-500": [-0.7, 15, 97.4, 65.9],
  "ans-1000": [-2.9, 13.3, 101.8, 69.4], "ans-5000": [-3, 9.6, 101.9, 76.7], "ans-10000": [-3.9, 9.6, 103.7, 76.8],
  "perfect": [10.6, 4.8, 74.8, 86.4], "tone": [9.3, 6.5, 77.4, 83.1], "deck": [7.7, 8.3, 80.5, 79.4],
  "book-1": [-1.3, 1.9, 98.5, 92.2], "book-2": [-6, 12.7, 108, 70.7], "book-3": [-2, 4.1, 100, 87.8],
  "book-4": [5.1, 6.1, 85.7, 83.8], "book-5": [2.7, 2.7, 90.5, 90.5], "book-6": [14.4, -2, 67.1, 99.9],
};
/** the blank of one not earned yet: round for a thing done once, square for a streak, a burst for answers */
const OWN_FRAMES: Record<string, string> = {
  round: '<circle cx="48" cy="48" r="41"/>',
  square: '<rect x="11.5" y="11.5" width="73" height="73" rx="8"/>',
  burst: '<path d="M48.0 15.0L55.0 23.4L65.0 17.2L68.0 26.7L79.7 23.6L78.3 32.9L90.1 33.3L84.5 41.2L94.8 45.0L85.8 50.3L93.2 57.0L82.0 59.1L85.5 67.9L73.6 66.5L72.7 76.1L61.7 71.3L56.6 80.4L48.0 73.0L39.4 80.4L34.3 71.3L23.3 76.1L22.4 66.5L10.5 67.9L14.0 59.1L2.8 57.0L10.2 50.3L1.2 45.0L11.5 41.2L5.9 33.3L17.7 32.9L16.3 23.6L28.0 26.7L31.0 17.2L41.0 23.4Z"/>',
};
const ownUrl = (art: string) => new URL("icons/stamps/" + art + ".webp", document.baseURI).href;
let ownSeq = 0;

/** one of them in its ink, with the stamp grain */
function ownStamp(art: string, ink: string, rot = 0) {
  const [x, y, w, h] = OWN_FIT[art];
  const id = "os" + (++ownSeq);
  const all = 'x="-8" y="-8" width="112" height="112"';
  return `<svg class="st st-own" viewBox="0 0 96 96" aria-hidden="true"><defs>`
    + `<mask id="${id}a" maskUnits="userSpaceOnUse" ${all}><image href="${ownUrl(art)}" x="${x}" y="${y}" width="${w}" height="${h}"/></mask>`
    + grainMask(id + "g", art, 96, false, 8) + `</defs>`
    + `<g transform="rotate(${rot} 48 48)"><g mask="url(#${id}g)" opacity=".94"><rect ${all} style="fill:${ink}" mask="url(#${id}a)"/></g></g></svg>`;
}

/** not earned yet: a dashed outline in the stamp's shape with its number, and an arc in its ink for how far along it is */
function ownSlot(o: Stamp) {
  const sh = OWN_FRAMES[o.shape || ""] || BK_FRAMES[o.li ?? 0] || BK_FRAMES[0];
  // even a first step shows: never less than 2% of the way round. A double ring fills its outer one
  const f = o.prog && o.prog.l > 0 ? Math.max(2, Math.min(100, 100 * o.prog.l / o.prog.n)) : 0;
  // a circle's outline starts at three o'clock: a quarter back puts the start on top
  const n = o.big || "";
  const z = n.length > 5 ? 17 : n.length > 3 ? 20 : LS_HAN.test(n) ? (n.length > 2 ? 21 : 24) : 26;
  return `<span class="ms-sl" style="--c:${o.ink}"><svg viewBox="0 0 96 96" aria-hidden="true"><g class="ms-tr">${sh}</g>`
    + (f ? `<g class="ms-arc" stroke-dasharray="${f.toFixed(1)} ${(100 - f).toFixed(1)}"${/^<(circle|ellipse)/.test(sh) ? ' stroke-dashoffset="25"' : ""}>${sh.replace(/^(<\w+) ([^>]*>).*$/, '$1 pathLength="100" $2')}</g>` : "")
    + `<text x="48" y="${(48 + z * .35).toFixed(1)}" text-anchor="middle" font-size="${z}"${LS_HAN.test(n) ? ' lang="zh-TW"' : ""}>${escH(n)}</text></svg></span>`;
}
