/* ---------- Tones that change, and how pinyin is spelled ----------
   你好 is written nǐ hǎo and said ní hǎo. Book 1 explains this at the end of Lessons 1 and 2 (Notes on Pinyin and
   Pronunciation); here each rule comes right after the words that need it, as a card and two quick questions. They are
   steps of a word part (lsCuts in lesson-steps.ts), so nothing of their own is kept. Rules and examples are the book's. The ones with
   its sentences come with the lesson (tone of a word part), never from here.
   Its spelling rules (the same notes, Lessons 2 to 5, 7 and 8) are the same kind of card, from Lesson 3 on: one rule a card, where
   its words are known. */

/** a word: characters, pinyin as it is said, English; from: each character's own reading, shown over a question;
    g: a line in the groups it is said in, each with its pinyin; au: where the recording says it */
interface ToneWord { h: string; p: string; en: string; from?: string; g?: [string, string][]; au?: LsAu }
/** two: the rule side by side, each a pinyin and what it is; no: the wrong choices of a question; sp: about spelling, so its
    pinyin stands as plain letters: no tone colours, and never as zhuyin */
interface ToneRule {
  sp?: 1;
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
  "b1.l03.v1": {
    sp: 1,
    t: "i at the start is written y",
    p: ["With no consonant before it, i alone is written yi.", "Before a, o or e, the i turns into y."],
    two: [["iě", "the sound"], ["yě", "the spelling"]],
    rows: [{ h: "一", p: "yī", en: "one" }, { h: "也", p: "yě", en: "also" }],
    ask: [
      { h: "要", p: "yào", en: "to want", no: ["iào", "yiào"], why: "i before a turns into y" },
      { h: "有", p: "yǒu", en: "to have", no: ["iǒu", "yiǒu"], why: "i before o turns into y" },
    ],
  },
  "b1.l03.v2": {
    sp: 1,
    t: "ü loses its dots",
    p: ["After j, q and x, ü is written u.", "With no consonant before it, it is written yu."],
    two: [["jüé", "the sound"], ["jué", "the spelling"]],
    rows: [{ h: "覺得", p: "juéde", en: "to think, to feel" }, { h: "音樂", p: "yīnyuè", en: "music" }],
    ask: [
      { h: "學", p: "xué", en: "to learn", no: ["xüé", "xyué"], why: "After x, ü has no dots" },
      { h: "去", p: "qù", en: "to go", no: ["qǜ", "qyù"], why: "After q, ü has no dots" },
    ],
  },
  "b1.l04.v1": {
    sp: 1,
    t: "u at the start is written w",
    p: ["With no consonant before it, u alone is written wu.", "Before another vowel, the u turns into w."],
    two: [["uéi", "the sound"], ["wéi", "the spelling"]],
    rows: [{ h: "五", p: "wǔ", en: "five" }, { h: "我", p: "wǒ", en: "I, me" }, { h: "微波", p: "wéibō", en: "to microwave" }],
    ask: [
      { h: "外帶", p: "wàidài", en: "to go", no: ["uàidài", "wuàidài"], why: "u before a turns into w" },
      { h: "晚上", p: "wǎnshàng", en: "evening", no: ["uǎnshàng", "wuǎnshàng"], why: "u before a turns into w" },
    ],
  },
  "b1.l05.v1": {
    sp: 1,
    t: "zhi, chi, shi, zi, ci, si",
    p: ["zh, ch, sh, z, c and s can be a syllable of their own.", "Then an i is written after them."],
    two: [["shī", "sh alone"], ["zi", "z alone"]],
    rows: [{ h: "老師", p: "lǎoshī", en: "teacher" }, { h: "吃", p: "chī", en: "to eat" }, { h: "名字", p: "míngzi", en: "name" }],
    ask: [
      { h: "知道", p: "zhīdào", en: "to know", no: ["zhdào", "zhēdào"], why: "zh alone gets an i" },
      { h: "房子", p: "fángzi", en: "house", no: ["fángz", "fángze"], why: "z alone gets an i" },
    ],
  },
  "b1.l05.v2": {
    sp: 1,
    t: "ui, iu, un: a letter is hidden",
    p: ["After a consonant, uei is written ui, iou is written iu and uen is written un.", "The hidden e or o is still said."],
    two: [["duì", "say du(e)i"], ["niú", "say ni(o)u"]],
    rows: [{ h: "對不起", p: "duìbùqǐ", en: "I’m sorry" }, { h: "牛肉", p: "niúròu", en: "beef" }, { h: "春天", p: "chūntiān", en: "spring, in Lesson 14" }],
    ask: [
      { h: "會", p: "huì", en: "can, to know how to", no: ["huèi", "hwèi"], why: "uei after h is written ui" },
      { h: "舊", p: "jiù", en: "old (of things)", no: ["jiòu", "jyòu"], why: "iou after j is written iu" },
    ],
  },
  "b1.l06.v1": {
    sp: 1,
    t: "Where the tone mark goes",
    p: ["Over a vowel. If there are two or three: a first, then e or o, then i, u or ü.", "With i and u together, the last one gets it."],
    two: [["lái", "a before i"], ["duì", "u and i: the last"]],
    rows: [{ h: "照相", p: "zhàoxiàng", en: "to take a photo" }, { h: "都", p: "dōu", en: "all, both" }, { h: "網球", p: "wǎngqiú", en: "tennis" }],
    ask: [
      { h: "漂亮", p: "piàoliàng", en: "pretty", no: ["pìaolìang", "piaòliàng"], why: "a comes before i and o" },
      { h: "貴", p: "guì", en: "expensive", no: ["gùi"], why: "u and i together: the last one, i" },
    ],
  },
  "b1.l08.v1": {
    sp: 1,
    t: "yang and ying",
    p: ["At the start, i before ang turns into y: yang.", "There, i before eng drops the e: ying."],
    two: [["iàng", "the sound"], ["yàng", "the spelling"]],
    rows: [{ h: "歡迎", p: "huānyíng", en: "welcome" }, { h: "一樣", p: "yíyàng", en: "the same, in Lesson 13" }],
    ask: [
      { h: "電影", p: "diànyǐng", en: "movie", no: ["diànyěng", "diàniěng"], why: "i before eng drops the e" },
      { h: "怎麼樣", p: "zěnmeyàng", en: "how about it?", no: ["zěnmeiàng", "zěnmeyiàng"], why: "i before ang turns into y" },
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

/** pinyin as it stands, letter by letter */
const tonePlain = (p: string) => Object.assign(lsEl("span", "", p), { lang: "zh-Latn-pinyin" });

/** a word with its sound, where there is one: characters, how it is said, English */
function toneRow({ h, p, en, g, au }: ToneWord, show: (p: string) => Node = pyNode): HTMLElement {
  if (g) {
    // a whole line: its groups stand apart, each on a line of its own
    const line = lsEl("div", "tn-ln", ...g.map(([w, said]) => lsEl("span", "", ...lsOver(w, said))));
    line.lang = "zh-TW";
    return lsEl("div", "ls-ln tn-row", lsEl("div", "", line, lsEl("p", "ls-en", ...zhRuns(en))), lsSnd(h, au));
  }
  const row = lsEl("div", "ls-wd", lsZhText(h, "b"), lsEl("span", "", show(p), lsEl("small", "", ...zhRuns(en))));
  if (ls.cards.get(h)?.a || stVoice()) {
    row.append(lsSnd(h));
  }
  return row;
}

/** the rule: what changes, side by side, and in words */
function toneShow(box: HTMLElement, p: LsPart) {
  const r = toneFor(p)!;
  const show = r.sp ? tonePlain : (x: string) => pyNode(x);
  box.append(lsEl("p", "ls-sub", r.sp ? "How pinyin is spelled" : "How it is said"), lsEl("h3", "ls-h3", ...zhRuns(r.t)),
    lsEl("div", "zy-cmp two", ...r.two.map(([said, what]) => lsEl("div", "", lsEl("b", "", show(said)), lsEl("small", "", ...zhRuns(what))))),
    ...r.p.map(x => lsEl("p", "", ...zhRuns(x))), ...r.rows.map(x => toneRow(x, show)));
  lsBtnMain("Try two", () => lsTo(lsw.s + 1));
}

/** a word with its characters' own tones: which way is it said */
function toneAsk(box: HTMLElement, p: LsPart, st: LsStep) {
  const { sp, ask } = toneFor(p)!;
  const x = ask[st.n];
  const q = lsEl("div", "ls-q1 tn-q", ...(x.from ? lsOver(x.h, x.from) : [lsZhText(x.h)]));
  q.lang = "zh-TW";
  const heard = x.au || ls.cards.get(x.h)?.a || stVoice();
  box.append(lsEl("p", "ls-ask", sp ? "How is it spelled?" : "How is it said?"), q);
  if (sp) {
    q.after(lsEl("p", "ls-sub tn-en", x.en), ...(heard ? [lsListen("Listen", x.h)] : []));
  }
  lsPick(box, st, lsMix([x.p, ...x.no]).map(o => ({ ok: o === x.p, el: sp ? tonePlain(o) : pyNode(o) })), (ok): LsSaid => ({
    ok, t: `${x.h} ${x.p}, ${x.en}`, why: x.why, say: heard ? x.h : "", au: x.au,
  }));
}
