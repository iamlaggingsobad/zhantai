/* ---------- Tones that change ----------
   你好 is written nǐ hǎo and said ní hǎo. Book 1 explains this at the end of Lessons 1 and 2 (Notes on Pinyin and
   Pronunciation); here each rule comes right after the words that need it, as a card and two quick questions. They are
   steps of a word part (lsCuts in lesson-steps.ts), so nothing of their own is kept. Rules and examples are the book's. The ones with
   its sentences come with the lesson (tone of a word part), never from here. */

/** a word: characters, pinyin as it is said, English; from: each character's own reading, shown over a question;
    g: a line in the groups it is said in, each with its pinyin; au: where the recording says it */
interface ToneWord { h: string; p: string; en: string; from?: string; g?: [string, string][]; au?: LsAu }
/** two: the rule side by side, each a pinyin and what it is; no: the wrong choices of a question */
interface ToneRule {
  t: string;
  p: string[];
  two: [string, string][];
  rows: ToneWord[];
  ask: (ToneWord & { no: string[]; why: string })[];
}
/** by the word part they follow */
const TONE_RULES: Record<string, ToneRule> = {
  "b1.l01.v1": {
    t: "Two ˇ together: the first goes up",
    p: ["你 and 好 both have the 3rd tone. Said together, the first one is said with the 2nd tone.", "It is still written ˇ, here and in the book. Only your voice changes."],
    two: [["nǐ hǎo", "written"], ["ní hǎo", "said"]],
    rows: [{ h: "你好", p: "ní hǎo", en: "hello" }, { h: "很好", p: "hén hǎo", en: "very good" }, { h: "我很好", p: "wǒ hén hǎo", en: "I’m fine. 很好 belong together, so 很 goes up" }],
    ask: [
      { h: "小姐", from: "xiǎo jiě", p: "xiáojiě", en: "Miss, Ms.", no: ["xiǎojiě", "xiàojiě"], why: "Two ˇ together: 小 goes up" },
      { h: "李小姐", from: "lǐ xiǎo jiě", p: "Lǐ xiáojiě", en: "Miss Li", no: ["Lǐ xiǎojiě", "Lǐ xiǎojié"], why: "小姐 belong together, so only 小 goes up" },
    ],
  },
  "b1.l01.v2": {
    t: "不 before a 4th tone is said bú",
    p: ["不 is bù. Before a 4th tone it goes up: bú.", "This one is also written as it is said."],
    two: [["bú yào", "before a 4th tone"], ["bù hē", "before the others"]],
    rows: [{ h: "不是", p: "bú shì", en: "is not" }, { h: "不客氣", p: "búkèqì", en: "you’re welcome" }, { h: "不來", p: "bù lái", en: "not coming" }, { h: "不喜歡", p: "bù xǐhuān", en: "to not like" }],
    ask: [
      { h: "不姓", from: "bù xìng", p: "bú xìng", en: "to not be surnamed", no: ["bù xìng", "bǔ xìng"], why: "姓 has the 4th tone, so 不 goes up" },
      { h: "不好", from: "bù hǎo", p: "bù hǎo", en: "not good", no: ["bú hǎo", "bǔ hǎo"], why: "好 has the 3rd tone, so 不 stays bù" },
    ],
  },
  "b1.l02.v1": {
    t: "The light tone: short and soft",
    p: ["Some syllables have no tone of their own. Say them short and soft. They get no mark.", "Learn it with the word: 媽媽 ends light, but in 天天 tiāntiān, every day, both are full."],
    two: [["mā", "full"], ["ma", "light"]],
    rows: [{ h: "媽媽", p: "māma", en: "mum" }, { h: "爸爸", p: "bàba", en: "dad" }, { h: "我們", p: "wǒmen", en: "we, us" }, { h: "謝謝", p: "xièxie", en: "thank you" }],
    ask: [
      { h: "妹妹", p: "mèimei", en: "younger sister", no: ["mèimèi", "méimei"], why: "The second 妹 is light" },
      { h: "什麼", p: "shénme", en: "what", no: ["shénmé", "shènme"], why: "麼 is light" },
    ],
  },
  "b1.l02.v2": {
    t: "一 changes too",
    p: ["一 is yī. Before a 4th tone, and before 個, it is said yí. Before the other tones it is said yì.", "In names and in “first, second” it stays yī: 誠一 Chéngyī, 第一課 dì yī kè, Lesson 1."],
    two: [["yí ge", "before a 4th tone, 個"], ["yì zhāng", "before the others"]],
    rows: [{ h: "一個", p: "yí ge", en: "one (person, thing)" }, { h: "一共", p: "yígòng", en: "in total, in Lesson 4" }, { h: "一張", p: "yì zhāng", en: "one (photo, ticket)" }, { h: "一起", p: "yìqǐ", en: "together, in Lesson 3" }],
    ask: [
      { h: "一百", from: "yī bǎi", p: "yì bǎi", en: "one hundred", no: ["yī bǎi", "yí bǎi"], why: "百 has the 3rd tone, so 一 is yì" },
      { h: "一萬", from: "yī wàn", p: "yí wàn", en: "ten thousand", no: ["yī wàn", "yì wàn"], why: "萬 has the 4th tone, so 一 goes up" },
    ],
  },
};

/** a part's rule: the one that came with it, or one of these */
const toneFor = (p: LsPart): ToneRule | undefined => p.tone ?? (Object.hasOwn(TONE_RULES, p.id) ? TONE_RULES[p.id] : undefined);

/** the steps after the last ordinary words of a part. g: those words, which they go with when a day is cut (day.ts) */
function toneCuts(p: LsPart, g: string[]): LsStep[] {
  const r = toneFor(p);
  return !r ? [] : [
    { k: "tone", key: "tone", w: p.id, g, n: 0, of: 1 },
    ...r.ask.map((_, n): LsStep => ({ k: "tsaid", key: "tone" + n, w: p.id, g, n, of: r.ask.length })),
  ];
}

/** a word with its sound, where there is one: characters, how it is said, English */
function toneRow({ h, p, en, g, au }: ToneWord): HTMLElement {
  if (g) {
    // a whole line: its groups stand apart, each on a line of its own
    const line = lsEl("div", "tn-ln", ...g.map(([w, said]) => lsEl("span", "", ...lsOver(w, said))));
    line.lang = "zh-TW";
    return lsEl("div", "ls-ln tn-row", lsEl("div", "", line, lsEl("p", "ls-en", ...zhRuns(en))), lsSnd(h, au));
  }
  const row = lsEl("div", "ls-wd", lsZhText(h, "b"), lsEl("span", "", pyNode(p), lsEl("small", "", ...zhRuns(en))));
  if (ls.cards.get(h)?.a || stVoice()) {
    row.append(lsSnd(h));
  }
  return row;
}

/** the rule: what changes, side by side, and in words */
function toneShow(box: HTMLElement, p: LsPart) {
  const r = toneFor(p)!;
  box.append(lsEl("p", "ls-sub", "How it is said"), lsEl("h3", "ls-h3", ...zhRuns(r.t)),
    lsEl("div", "zy-cmp two", ...r.two.map(([said, what]) => lsEl("div", "", lsEl("b", "", pyNode(said)), lsEl("small", "", ...zhRuns(what))))),
    ...r.p.map(x => lsEl("p", "", ...zhRuns(x))), ...r.rows.map(toneRow));
  lsBtnMain("Try two", () => lsTo(lsw.s + 1));
}

/** a word with its characters' own tones: which way is it said */
function toneAsk(box: HTMLElement, p: LsPart, st: LsStep) {
  const x = toneFor(p)!.ask[st.n];
  const q = lsEl("div", "ls-q1 tn-q", ...(x.from ? lsOver(x.h, x.from) : [lsZhText(x.h)]));
  q.lang = "zh-TW";
  box.append(lsEl("p", "ls-ask", "How is it said?"), q);
  const heard = x.au || ls.cards.get(x.h)?.a || stVoice();
  lsPick(box, st, lsMix([x.p, ...x.no]).map(o => ({ ok: o === x.p, el: pyNode(o) })), (ok): LsSaid => ({
    ok, t: `${x.h} ${x.p}, ${x.en}`, why: x.why, say: heard ? x.h : "", au: x.au,
  }));
}
