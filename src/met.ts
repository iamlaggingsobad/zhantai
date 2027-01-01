/* ---------- Words met in a lesson become review cards ----------
   A word is met once: its lesson shows it and checks it, and that makes its card, due the next day. The first review is its first
   real answer, and only that starts its schedule. A card made here has no answers (s 0) and no time (t 0), so an answer from
   any device wins over it (clPull, and the server's merge). A word practised before gets nothing: its dates don't move. */

const metRec = (): Rec => ({ b: 0, d: addDays(sod(), 1), s: 0, r: 0, w: 0, t: 0 });
/** a card made by a lesson and never answered */
const isMet = (r: Rec | null | undefined) => !!r && !r.s && !r.t;
/** the words of finished lessons that become cards a day, for lessons done before the app made them (metJoin) */
const MET_JOIN = 5;

/** the words of a deck answered before, in any kind of question but sentences: by how they are written and said */
function metKnown(d: Deck, p: Prog): Set<string> {
  const known = new Set<string>();
  for (const R of [p.c || {}, ...Object.entries(p.m || {}).filter(([m]) => !m.startsWith("s:")).map(x => x[1])]) {
    for (const i in R) {
      const c = d.cards[i as unknown as number];
      if (c && R[i]?.s) {
        known.add(metKey(c));
      }
    }
  }
  return known;
}
const metKey = (c: Card) => c.h + "|" + norm(c.p || "");

/** the cards still to make for words of lesson g: ones that can be asked, and weren't practised, here or in another lesson */
function metNew(d: Deck, p: Prog, g: string, words: string[]): number[] {
  const m = rideMode(d);
  const known = metKnown(d, p);
  return words.flatMap(w => {
    const k = metAt(d, g, w);
    const c = d.cards[k];
    return c && usable(c, m, false) && wordOn(c, m, false, false) && !getRec(p, m, k) && !known.has(metKey(c)) ? [k] : [];
  });
}

/* one at a time: each reads the progress just before it changes it */
let metQ: Promise<unknown> = Promise.resolve();
/** makes the cards of these words, met just now in lesson g of a deck. "Learn new words" off (Settings) makes none */
function metAdd(did: string, g: string, words: string[]) {
  metQ = metQ.then(async () => {
    const d = LS.get("ln", "1") === "1" && words.length ? await dbGet("decks", did) : null;
    if (d) {
      await metPut(d, (p) => metNew(d, p, g, words));
    }
  }).catch(saveFail);
}
async function metPut(d: Deck, which: (p: Prog) => number[]) {
  const p: Prog = await progNow(d.id) || { id: d.id, c: {} };
  const add = which(p);
  if (!add.length) {
    return 0;
  }
  const R = MP(p, rideMode(d));
  for (const i of add) {
    R[i] = metRec();
  }
  LS.set("lastEdit", String(Date.now()));
  await dbKeep("prog", p);
  return add.length;
}

/** words met but without a card: of the lessons finished before the app made cards, of the last ones skipped when starting further
    along (startNear: known or not, a few are asked), and of the lists walked through in the open
    one. Five a day, the oldest lesson first, and only on a day with room (due: the reviews waiting; cap: what a day takes) */
function metJoin(ds: Deck[], open: { did: string; g: string; words: string[] } | null, due: number, cap: number) {
  metQ = metQ.then(async () => {
    const [day, was] = LS.get("metJ", "").split("|");
    let left = MET_JOIN - (day === today() ? +was || 0 : 0);
    if (due >= cap || left <= 0 || LS.get("ln", "1") !== "1") {
      return;
    }
    const fin = lsMap("lsFin");
    for (const d of ds) {
      const gs = deckGroups(d).filter((g): g is string => !!g && /^B\d+L\d+$/.test(g) && rideHalves(g).every(h => fin[g + (h || "")]));
      // the nearest skipped lesson first
      const near = startNear(d).filter(g => !gs.includes(g)).reverse();
      if (left > 0 && (gs.length || near.length || open?.did === d.id)) {
        left -= await metPut(d, p => [
          ...[...gs, ...near].flatMap(g => metNew(d, p, g, namesLast(d.cards.filter(c => c.g === g).map(c => ({ c }))).map(x => x.c.h))),
          ...(open?.did === d.id ? metNew(d, p, open.g, open.words) : []),
        ].filter((x, i, a) => a.indexOf(x) === i).slice(0, left));
      }
    }
    LS.set("metJ", today() + "|" + (MET_JOIN - left));
  }).catch(saveFail);
}
/** a card made while another kind of answer was the main one: it is there for this kind too, on its day. True: some were */
function metAdopt(d: Deck, p: Prog) {
  const m = rideMode(d);
  let some = false;
  for (const [k, R] of Object.entries(p.m || {})) {
    if (k === m || k.startsWith("s:")) {
      continue;
    }
    for (const i in R) {
      const c = d.cards[i as unknown as number];
      if (isMet(R[i]) && c && usable(c, m, false) && !getRec(p, m, i)) {
        MP(p, m)[i] = { ...R[i] };
        some = true;
      }
    }
  }
  return some;
}
/** how often a word was missed in its lesson, on this device: the ones missed most are asked first */
function metMiss(c: Card): number {
  const t = lsMap("lsTry") as unknown as Record<string, LsTry | undefined>;
  return Math.max(0, ...["", "1", "2"].map(h => t[c.g + h]?.miss[c.h] || 0));
}
/** was a group of words of a list walked through? By its cards, or by where the lesson was left on this device (spot) */
function metGone(d: Deck, p: Prog, g: string, l: Lesson, spot: string) {
  const m = rideMode(d);
  const known = metKnown(d, p);
  const [id, key] = String(lsMap("lsSp")[spot] ?? "").split("|");
  return (x: LsPart, ws: string[]) => {
    if (id === x.id) {
      const keys = lsCuts(x, false, l).map(s => s.key);
      if (keys.indexOf(key) > Math.max(...ws.map(w => keys.indexOf("t" + w)))) {
        return true;
      }
    }
    const has = ws.map(w => {
      const i = metAt(d, g, l.words[w]?.[3] || w);
      const c = d.cards[i];
      return !c || !usable(c, m, false) || !wordOn(c, m, false, false) ? null : !!getRec(p, m, i) || known.has(metKey(c));
    });
    return has.every(v => v !== false) && has.some(v => v);
  };
}
/** a word's place in its deck: its card in this lesson, else the one of another lesson */
function metAt(d: Deck, g: string, w: string) {
  const i = d.cards.findIndex(c => c.h === w && c.g === g);
  return i < 0 ? d.cards.findIndex(c => c.h === w) : i;
}
