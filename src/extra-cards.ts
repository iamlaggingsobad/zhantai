/* ---------- Extra cards ----------
   What a book has beside its texts, words and grammar: a culture page in short, words for a rent ad, a map, questions to think about.
   Cards come with the lesson (cards of a text or word part), so what they say is never in this file. They stand before (at) or
   after what the part has, and may end with quick questions. They are steps of the part (lsCuts in lesson-steps.ts), so nothing
   of their own is kept, and a finished part stays finished.
   The nice-to-know ones (XC_OUT) are no step of a lesson: they are on the Practise tab once their part is done (practise.ts).
   Some have a drawing of their own (w): XC_DRAW, by its name. */

/** a quick question. q: in English; zh: what it is about, in words; o: the choices, the right one first; pics: a place in
    the pages for each choice; see: the card's picture or drawing stays under the question */
interface XAsk { q: string; zh?: string; o: string[]; pics?: LsPic[]; why?: string; see?: 1 }
interface XCard {
  /** its name in the part */
  id: string;
  at?: "start";
  /** the small line over the title: what kind of card it is */
  sub: string;
  t: string;
  p?: string[];
  pic?: LsPic;
  /** the picture is there to be read (a form, a menu): as wide as the text */
  read?: 1;
  /** what comes after "mainland" in its English and its questions is simplified: the mainland's word beside Taiwan's */
  cn?: 1;
  /** a drawing of XC_DRAW */
  w?: string;
  /** a metro trip to draw (mrt-trip.ts): station ids, from, where to change, to */
  trip?: [string, string, string];
  /** words: characters, pinyin, English; more: this many are shown at first */
  rows?: [string, string, string][];
  more?: number;
  /** sentences: in words, and their English */
  ex?: [string, string][];
  /** questions to think about or answer aloud; nothing checks them */
  talk?: [string, string][];
  ask?: XAsk[];
  /** the page it is from */
  vol?: string;
  page?: number;
}
/** the kinds of card that wait on the Practise tab, by their sub (filbert, 2027-01-01) */
const XC_OUT = new Set(["Culture", "Taiwan words", "Taiwan on the map"]);
const XC_DRAW: Record<string, (c: XCard) => HTMLElement> = {};

/** the steps of a part's cards, before (at: "start") or after what it has. g: the words of the last group, in a word part */
function xcCuts(p: LsPart, at?: "start", g?: string[]): LsStep[] {
  return (p.cards || []).filter(c => c.at === at && !XC_OUT.has(c.sub)).flatMap(c => xcSteps(c, g));
}
const xcSteps = (c: XCard, g?: string[]): LsStep[] => [
  { k: "card", key: "x" + c.id, card: c, g, n: 0, of: 1 },
  ...(c.ask || []).map((_, n): LsStep => ({ k: "cardq", key: `x${c.id}.${n}`, card: c, g, n, of: c.ask!.length })),
];

/** English with simplified words in it: our own font lacks most of those characters, so they all get the device's */
function xcCn(c: XCard, e: HTMLElement) {
  if (c.cn) {
    const all = [...e.childNodes];
    const from = all.findIndex(x => x instanceof Text && x.data.includes("mainland"));
    all.slice(from).forEach(x => x instanceof HTMLElement && (x.lang = "zh-Hans"));
  }
  return e;
}

/** the card's picture */
const xcSee = (c: XCard): HTMLElement[] => {
  const pic = c.pic ? [lsPic(c.pic)] : [];
  if (c.read) {
    pic[0]?.classList.add("xc-read");
  }
  return pic;
};

function xcShow(box: HTMLElement, _p: LsPart, st: LsStep) {
  const c = st.card!;
  box.append(lsEl("p", "ls-sub", c.sub), lsEl("h3", "ls-h3", ...zhRuns(c.t)));
  box.append(...xcSee(c), ...(c.p || []).map(x => lsEl("p", "", ...zhRuns(x))));
  if (c.w) {
    box.append(XC_DRAW[c.w](c));
  }
  const row = ([h, p, en]: [string, string, string]) => {
    const r = toneRow({ h, p, en });
    xcCn(c, r.querySelector("small")!);
    return r;
  };
  const rows = (c.rows || []).map(row);
  const later = c.more ? rows.splice(c.more) : [];
  box.append(...rows, ...(c.ex || []).map(x => lsLine(x[0], x[1])));
  if (later.length) {
    lsBtnQuiet("More words", () => {
      $("lsq").classList.add("hid");
      rows.at(-1)!.after(...later);
      later[0].scrollIntoView({ block: "nearest", behavior: lessMotion() ? "auto" : "smooth" });
    });
  }
  if (c.talk) {
    box.append(...c.talk.map(x => lsLine(x[0], x[1])), lsRecord());
  }
  if (c.vol && c.page) {
    box.append(lsBook(c.vol, c.page));
  }
  const n = c.ask?.length || 0;
  lsBtnMain(n ? n === 1 ? "Try one" : n === 2 ? "Try two" : "Try it" : "Next", () => lsTo(lsw.s + 1));
}

function xcAsk(box: HTMLElement, _p: LsPart, st: LsStep) {
  const c = st.card!;
  const x = c.ask![st.n];
  box.append(xcCn(c, lsEl("p", "ls-ask", ...zhRuns(x.q))));
  if (x.zh) {
    box.append(lsLine(x.zh, ""));
  }
  // under the question: a menu can be taller than the screen
  if (x.see) {
    box.append(...xcSee(c), ...(c.w ? [XC_DRAW[c.w](c)] : []));
  }
  const say = LS_HAN.test(x.o[0]) ? lsPlain(x.o[0]) : "";
  lsPick(box, st, lsMix(x.o.map((o, i) => ({ o, i }))).map(({ o, i }) => ({
    ok: !i, pic: !!x.pics, el: x.pics ? lsPic(x.pics[i]) : LS_HAN.test(o) ? lsZh(o, false) : document.createTextNode(o),
  })), (ok): LsSaid => ({ ok, t: ok ? "" : say || x.o[0], why: x.why, say }));
}

/** at the end of a lesson: what its book says you can do now. Ticks are only for now */
function xcCan(can: string[]): HTMLElement {
  const n = lsEl("em", "", `0 of ${can.length}`);
  const rows = can.map(t => {
    const b = lsBtn("xc-can", "", () => {
      b.setAttribute("aria-pressed", String(b.getAttribute("aria-pressed") !== "true"));
      n.textContent = `${rows.filter(r => r.getAttribute("aria-pressed") === "true").length} of ${can.length}`;
    });
    b.setAttribute("aria-pressed", "false");
    const i = lsEl("i", "");
    i.innerHTML = ic("check");
    b.append(i, lsEl("span", "", ...zhRuns(t)));
    return b;
  });
  return lsEl("div", "xc-cans", lsEl("h3", "", "I can… ", n), ...rows);
}
