/* LearnTW · Word types (part of speech) and people's names */

/* The ACICC books tag each word with its part of speech, in the book's own system (Vs, V-sep, …). It shows as a small
   label next to the meaning; tapping the label explains it. Words tagged Name that have no part of speech show
   "Name". Combined tags such as "N/V" mean the word can be either. */
/* label → [name, what it means, examples] */
const POS: Record<string, [string, string, string]> = {
  N: ["Noun", "A person, thing, place or idea.", "茶 tea, 老師 teacher"],
  V: ["Action verb", "Something you do to something: it takes an object.", "喝 drink, 看 look at"],
  Vi: ["Action verb, no object", "Something you do, with no object after it.", "休息 rest, 工作 work"],
  Vs: ["State verb", "Works like an adjective: 很 can go before it, and no 是 is needed.", "好 good, 忙 busy: 他很忙"],
  Vst: ["State verb with an object", "A feeling or state about something: it takes an object, and 很.", "喜歡 like, 覺得 feel"],
  Vaux: ["Helping verb", "Goes before another verb.", "想 want to, 會 can, 可以 may"],
  Vp: ["Change verb", "A change from one state to another, often with 了.", "開始 begin, 感冒 catch a cold"],
  Vpt: ["Change verb with an object", "A change that takes an object.", "認識 get to know, 變成 become"],
  "V-sep": ["Separable verb", "A verb and its object in one word: other words can go between the two parts.", "見面 → 見過面, 吃飯 → 吃了飯"],
  "Vs-sep": ["Separable state verb", "A state verb whose two parts can be split.", "生氣 → 生他的氣"],
  "Vp-sep": ["Separable change verb", "A change verb whose two parts can be split.", "結婚 → 結了婚, 畢業 → 畢了業"],
  "Vs-attr": ["Before a noun only", "A describing word that only goes right before a noun.", "私立 private: 私立大學"],
  "Vs-pred": ["After the noun only", "A describing word used only after what it describes.", "夠 enough: 錢不夠"],
  Adv: ["Adverb", "Goes before a verb to say how, when or how much.", "很 very, 也 also, 都 all"],
  Conj: ["Conjunction", "Joins words or parts of a sentence.", "和 and, 可是 but, 因為 because"],
  Det: ["Determiner", "Points out which one. Comes before a number or measure word.", "這 this, 那 that, 每 every"],
  M: ["Measure word", "Counts things: number + measure word + noun.", "本 in 一本書, 杯 in 兩杯茶"],
  Prep: ["Preposition", "Comes before a noun and links it to the verb.", "在 at, 跟 with, 給 for"],
  Ptc: ["Particle", "A small word that makes a question, sets the mood or marks an action as done.", "嗎, 呢, 吧, 了"],
  Ph: ["Phrase", "A set phrase of more than one word.", ""],
  Id: ["Idiom", "A fixed saying, often four characters (成語).", ""],
  Name: ["Name", "The name of a person, place, brand or event.", "台灣 Taiwan, 陳月美 (a person)"]
};

/* "N/V" → ["N", "V"]; parts the legend doesn't know are left out */
const posParts = (ps: string | null | undefined) => String(ps || "").split("/").filter(x => Object.hasOwn(POS, x));
/* a part of speech read from a deck file: short, no spaces (it is only ever shown as text) */
const posClean = (s: unknown) => String(s == null ? "" : s).replace(/\s+/g, "").slice(0, 16);

/* the label, as an inline element (not a button: the Back view disables buttons, and the label should still explain
   itself there). Tapping is handled below, for every label on the page. */
function posChip(ps: string): HTMLSpanElement {
  const s = document.createElement("span");
  s.className = "pos";
  s.textContent = ps;
  s.dataset.ps = ps;
  s.setAttribute("role", "button");
  s.tabIndex = 0;
  const L = posParts(ps);
  s.setAttribute("aria-label", "Word type " + ps + (L.length ? ": " + L.map(x => POS[x][0]).join(" or ") : ""));
  return s;
}

/* a line showing the meaning, with the word's label in front of it */
function withPos<E extends HTMLElement>(el: E, c: Card | null | undefined): E {
  if (c && c.ps) {
    el.prepend(posChip(c.ps));
  }
  return el;
}

function posExplain(ps: string): void {
  const L = posParts(ps);
  if (!L.length) {
    return;
  }
  /* reading the legend stops "Auto-advance when right" from moving on under it */
  clearTimeout(autoT);
  const one = L.length === 1;
  const line = (x: string) => (one ? "" : x + ": ") + POS[x][1] + (POS[x][2] ? "\nLike " + POS[x][2] + "." : "");
  void uiDialog({ title: ps + " · " + L.map(x => POS[x][0]).join(" or "), body: L.map(line).join("\n\n"), note: true, zi: "詞" });
}
document.addEventListener("click", e => {
  const t = e.target && (e.target as Element).closest && (e.target as Element).closest<HTMLElement>(".pos[data-ps]");
  if (t) {
    e.preventDefault();
    e.stopPropagation();
    posExplain(t.dataset.ps!);
  }
}, true);
document.addEventListener("keydown", e => {
  const t = e.target && (e.target as Element).closest && (e.target as Element).closest<HTMLElement>(".pos[data-ps]");
  if (t && (e.key === "Enter" || e.key === " ")) {
    e.preventDefault();
    e.stopPropagation();
    posExplain(t.dataset.ps!);
  }
}, true);

/* ---------- people's names ---------- */

/* Settings › People's names: "l" learn them after their lesson's other new words (unless changed), "n" in book order, "s" skip.
   Only the order of words not started yet: progress is kept by card, so a change never touches it */
const namesMode = () => {
  const v = LS.get("names", "l");
  return v === "n" || v === "s" ? v : "l";
};

/* Whether a card is asked in this mode. A person's English is only a description ("a woman from Taiwan" fits several
   people), so a name is never asked from its English alone; with "skip", names are never asked. Sentences aren't
   affected. */
function wordOn(c: Card, a: string, ao: boolean, sent?: boolean): boolean {
  if (sent || !c || !c.nm) {
    return true;
  }
  if (namesMode() === "s") {
    return false;
  }
  /* tested on hanzi only, with the other two fields shown: the pinyin is on the card too */
  const both = a.length === 1 && !ao && $("sb").checked && !!c.p;
  return promptOf(a, ao) !== "e" || both;
}

/* new words in book order, each lesson's names moved to its end when Settings says to learn them last */
function namesLast<T extends { c: Card }>(list: T[]): T[] {
  if (namesMode() !== "l") {
    return list;
  }
  const by = new Map<string, T[]>();
  for (const x of list) {
    const g = x.c.g || "";
    by.set(g, [...(by.get(g) || []), x]);
  }
  return [...by.values()].flatMap(xs => [...xs.filter(x => !x.c.nm), ...xs.filter(x => x.c.nm)]);
}

/* Typing the English for a person: the English is only a description, so the name itself (in pinyin, tones
   optional: "Chen Yuemei") or just "name" counts as right too. */
function nameAnswerOk(v: string, c: Card): boolean {
  if (!c || !c.nm || !c.p) {
    return false;
  }
  const n = norm(String(v || ""));
  if (/^(a)?(name|person)$/.test(n)) {
    return true;
  }
  const L = pin(n).L;
  return L.length > 1 && L === pin(c.p).L;
}

/* ---------- adding the labels to books installed before v1.4.0 ---------- */

/* data/deck-meta.json (made by scripts/deck-meta.mjs from decks/): ps maps "hanzi|pinyin" (or "hanzi|pinyin|meaning",
   where one word has two parts of speech) to its label; nm lists people's names as "hanzi|pinyin|meaning".
   xq lists the words (same key) whose example sentence is a question that the book ends with 。.
   fix corrects the books' own mistakes (same key): h, p, e the right text, xp [wrong, right] pairs in the example's pinyin.
   META_V must match its v: a book whose mv is lower gets the labels again. */
const META_V = 4;
/* a full stop at the end, maybe after a question mark (？。); the same rule as QEND in scripts/deck-meta.mjs */
const QEND = /(\s*)(?:[？?]\s*)?[。.]\s*$/;
/** data/deck-meta.json, read: v its version, ps word types, nm the people's names, xq example questions, fix corrections */
interface DeckMeta {
  v: number;
  ps: Record<string, unknown>;
  nm: Set<string>;
  xq: Set<string>;
  fix: Record<string, CardFix>;
}
interface CardFix {
  h?: string;
  p?: string;
  e?: string;
  xp?: [string, string][];
}
let metaP: Promise<DeckMeta | null> | null = null;

function deckMetaGet(): Promise<DeckMeta | null> {
  return metaP || (metaP = fetch("data/deck-meta.json").then(r => {
    if (!r.ok) {
      throw new Error("HTTP " + r.status);
    }
    return r.json();
  }).then((m): DeckMeta => ({ v: +m.v || 0, ps: m.ps && typeof m.ps === "object" ? m.ps : {}, nm: new Set(Array.isArray(m.nm) ? m.nm : []), xq: new Set(Array.isArray(m.xq) ? m.xq : []), fix: m.fix && typeof m.fix === "object" ? m.fix : {} })).catch(() => {
    /* offline before the app was cached: try again next time */
    metaP = null;
    return null;
  }));
}

/* Fills in what the deck itself didn't have: a label from the deck file (a new import) is kept. Then corrects the
   book's mistakes; o keeps the file's text, which the card's key is made from. */
function deckMetaApply(d: Deck, m: DeckMeta): void {
  const get = (k: string) => Object.hasOwn(m.ps, k) && typeof m.ps[k] === "string" ? posClean(m.ps[k]) : "";
  for (const k of d.cards) {
    if (!k.ps) {
      const v = get(kk(k)) || get((k.o || k).h + "|" + (k.o || k).p);
      if (v) {
        k.ps = v;
      }
    }
    if (m.nm.has(kk(k))) {
      k.nm = 1;
    }
    /* only while the sentence still ends the book's way, so a sentence the learner edited is left alone */
    if (m.xq.has(kk(k)) && k.x && QEND.test(k.x)) {
      k.x = k.x.replace(QEND, "$1？");
      if (k.xp && QEND.test(k.xp)) {
        k.xp = k.xp.replace(QEND, "$1？");
      }
    }
    const f = Object.hasOwn(m.fix, kk(k)) ? m.fix[kk(k)] : null;
    if (f) {
      if (f.h || f.p || f.e) {
        k.o = k.o || { h: k.h, p: k.p, e: k.e };
        k.h = f.h || k.o.h;
        k.p = f.p || k.o.p;
        k.e = f.e || k.o.e;
      }
      for (const [a, b] of f.xp || []) {
        k.xp = (k.xp || "").replaceAll(a, b);
      }
    }
  }
  d.mv = m.v;
}

/* Every book on this device that doesn't have the current labels gets them. Each is read and written in one
   transaction, so an import landing in between can't be overwritten with the older copy. */
async function deckMetaAll(): Promise<void> {
  const old = (await dbAll("decks")).filter(d => !(d.mv! >= META_V));
  if (!old.length) {
    return;
  }
  const m = await deckMetaGet();
  if (!m) {
    return;
  }
  for (const x of old) {
    let done = false;
    await tx("decks", "readwrite", o => {
      const g = o.get(x.id) as IDBRequest<Deck | undefined>;
      g.onsuccess = () => {
        const d = g.result;
        if (!d || !Array.isArray(d.cards) || d.mv! >= m.v) {
          return;
        }
        deckMetaApply(d, m);
        o.put(d);
        done = true;
      };
    });
    /* the open book's copy in memory too, so its labels show without reopening it */
    if (done && deck && deck.id === x.id) {
      deckMetaApply(deck, m);
    }
  }
}
