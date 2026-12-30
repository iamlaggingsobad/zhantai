/* ---------- The zhuyin branch: bopomofo in ten short stops ----------
   An optional side line off Lesson 1, for someone who reads some pinyin: hear a symbol, know it again, type it. It runs on the
   lesson's own screen (lesson-steps.ts) as a lesson made here, so it needs no book access and no network.
   Symbols, their order, the tone marks and where they go follow the Ministry of Education's 國語注音符號手冊; readings are the
   app's own pinyin put through toZhuyin (tones.ts). Done stops are lsOk's "b0.zy.g1", the stop open is lsAt's "B0L00", so
   they sync and go in backups as a lesson's do. The words are heard from the installed book's recordings. */

/** the 37 recordings of single symbols are in vendor/zhuyin; scripts/zhuyin-audio.mjs fetches them and turns this on. Until then
    a symbol is heard in its word */
const ZY_AUDIO = false;
/** the 37, in the order they are taught in Taiwan and numbered in the manual */
const ZY_ALL = "ㄅㄆㄇㄈㄉㄊㄋㄌㄍㄎㄏㄐㄑㄒㄓㄔㄕㄖㄗㄘㄙㄚㄛㄜㄝㄞㄟㄠㄡㄢㄣㄤㄥㄦㄧㄨㄩ";
const ZY_FIRST = ZY_ALL.slice(0, 21);
const ZY_MARKS = "ˊˇˋ˙";

/** a symbol: its pinyin, a word met in the book's first lessons (pinyin, English), and what to watch for */
type ZySym = [like: string, word: string, py: string, en: string, note?: string];
const ZY_SYMS: Record<string, ZySym> = {
  ㄅ: ["b", "不", "bù", "not"], ㄆ: ["p", "漂亮", "piàoliàng", "pretty"], ㄇ: ["m", "嗎", "ma", "asks yes or no"], ㄈ: ["f", "咖啡", "kāfēi", "coffee"],
  ㄚ: ["a", "他", "tā", "he, him"],
  ㄉ: ["d", "多", "duō", "many"], ㄊ: ["t", "聽", "tīng", "to listen"], ㄋ: ["n", "你", "nǐ", "you"], ㄌ: ["l", "來", "lái", "to come"],
  ㄧ: ["i, or y at the start", "踢", "tī", "to kick"],
  ㄍ: ["g", "貴", "guì", "expensive"], ㄎ: ["k", "看", "kàn", "to look"], ㄏ: ["h", "好", "hǎo", "good"], ㄜ: ["e", "喝", "hē", "to drink"],
  ㄨ: ["u, or w at the start", "五", "wǔ", "five"],
  ㄐ: ["j", "叫", "jiào", "to be called"], ㄑ: ["q", "請", "qǐng", "please"], ㄒ: ["x", "小", "xiǎo", "small"],
  ㄩ: ["ü, or yu at the start", "去", "qù", "to go"], ㄝ: ["e in ye, jie, xue", "也", "yě", "also"],
  ㄓ: ["zh", "這", "zhè", "this"], ㄔ: ["ch", "吃", "chī", "to eat"], ㄕ: ["sh", "是", "shì", "to be"], ㄖ: ["r", "人", "rén", "person"],
  ㄗ: ["z", "坐", "zuò", "to sit"], ㄘ: ["c", "菜", "cài", "dish"], ㄙ: ["s", "傘", "sǎn", "umbrella"],
  ㄛ: ["o", "我", "wǒ", "I, me"], ㄞ: ["ai", "買", "mǎi", "to buy"], ㄟ: ["ei", "杯", "bēi", "cup"], ㄠ: ["ao", "要", "yào", "to want"],
  ㄡ: ["ou", "有", "yǒu", "to have"],
  ㄢ: ["an", "山", "shān", "mountain", "After ㄧ and ㄩ it sounds more like en: ㄧㄢ is yan."], ㄣ: ["en, or n after i and u", "很", "hěn", "very"],
  ㄤ: ["ang", "忙", "máng", "busy"], ㄥ: ["eng, or ng after i and o", "冷", "lěng", "cold"], ㄦ: ["er", "二", "èr", "two"],
  "ˊ": ["tone 2, rising", "沒", "méi", "not"], "ˇ": ["tone 3, low", "你", "nǐ", "you"], "ˋ": ["tone 4, falling", "不", "bù", "not"],
  "˙": ["the light tone", "嗎", "ma", "asks yes or no"],
};
/** what goes wrong when you come from pinyin: a word, its zhuyin, and the mistake */
interface ZyTrap { t: string; p: string; h: string; py: string; no: string; why: string }
const ZY_TRAPS: Record<string, ZyTrap> = {
  mark: { t: "Where the tone goes", p: "Tones 2, 3 and 4 go after the last symbol, at its upper right. Tone 1 has no mark.", h: "你", py: "nǐ", no: "ㄋˇㄧ", why: "mark too early" },
  dot: { t: "The dot goes first", p: "A light syllable has a dot: on top where symbols stand in a column, in front on a line. You still type it last.", h: "嗎", py: "ma", no: "ㄇㄚ˙", why: "dot at the end" },
  yu: { t: "ü hides in pinyin", p: "After j, q, x and y, pinyin writes u, but the sound is ㄩ.", h: "去", py: "qù", no: "ㄑㄨˋ", why: "not ㄨ" },
  alone: { t: "These stand alone", p: "No vowel is written after ㄓㄔㄕㄖ. Pinyin adds an i that has no sound of its own.", h: "是", py: "shì", no: "ㄕㄧˋ", why: "no ㄧ" },
  alone2: { t: "These three too", p: "ㄗㄘㄙ also stand alone: zi, ci and si have no ㄧ.", h: "字", py: "zì", no: "ㄗㄧˋ", why: "no ㄧ" },
  mid: { t: "ㄧㄨㄩ can stand in the middle", p: "xiao is three symbols: ㄒ, ㄧ, ㄠ. Read them fast, as one.", h: "小", py: "xiǎo", no: "ㄒㄠˇ", why: "ㄧ is missing" },
};
/** the ten stops: their symbols, what to watch for, and words to read and to type, made of symbols met by then. A word is
    "字 pinyin English"; tone marks come at stop 4, so the words before it are first tone */
interface ZyStop { syms: string; en: string; size: string; traps: string[]; read: string[]; type: string[] }
const ZY_STOPS: ZyStop[] = [
  { syms: "ㄅㄆㄇㄈㄚ", en: "Stop 1", size: "5 symbols", traps: [], read: [], type: ["八 bā eight", "媽 mā mum", "發 fā to send out"] },
  { syms: "ㄉㄊㄋㄌㄧ", en: "Stop 2", size: "5 symbols", traps: [], read: [], type: ["他 tā he, him", "踢 tī to kick", "低 dī low"] },
  { syms: "ㄍㄎㄏㄜㄨ", en: "Stop 3", size: "5 symbols", traps: [], read: [], type: ["喝 hē to drink", "花 huā flower", "哭 kū to cry"] },
  { syms: "ˊˇˋ˙", en: "Tone marks", size: "4 marks", traps: ["mark", "dot"], read: ["你 nǐ you", "大 dà big"], type: ["拿 ná to take", "五 wǔ five", "不 bù not", "嗎 ma asks yes or no"] },
  { syms: "ㄐㄑㄒㄩㄝ", en: "Stop 5", size: "5 symbols", traps: ["yu"], read: ["也 yě also", "寫 xiě to write"], type: ["接 jiē to pick up", "去 qù to go", "學 xué to learn"] },
  { syms: "ㄓㄔㄕㄖ", en: "Stop 6", size: "4 symbols", traps: ["alone"], read: ["這 zhè this", "茶 chá tea"], type: ["是 shì to be", "吃 chī to eat", "熱 rè hot"] },
  { syms: "ㄗㄘㄙ", en: "Stop 7", size: "3 symbols", traps: ["alone2"], read: ["四 sì four", "租 zū to rent"], type: ["字 zì character", "次 cì time, turn", "詞 cí word"] },
  { syms: "ㄛㄞㄟㄠㄡ", en: "Stop 8", size: "5 symbols", traps: [], read: ["買 mǎi to buy", "誰 shéi who"], type: ["我 wǒ I, me", "好 hǎo good", "有 yǒu to have"] },
  { syms: "ㄢㄣㄤㄥㄦ", en: "Stop 9", size: "5 symbols", traps: [], read: ["很 hěn very", "忙 máng busy"], type: ["人 rén person", "冷 lěng cold", "二 èr two"] },
  { syms: "", en: "Whole words", size: "8 words", traps: ["mid"], read: ["國 guó country", "月 yuè month", "漂亮 piàoliàng pretty", "咖啡 kāfēi coffee"], type: ["小 xiǎo small", "想 xiǎng to want", "臺灣 Táiwān Taiwan", "朋友 péngyǒu friend"] },
];
/** Taiwan's standard keyboard (大千), row by row: the key, then its symbol */
const ZY_KEYS = [
  "1ㄅ 2ㄉ 3ˇ 4ˋ 5ㄓ 6ˊ 7˙ 8ㄚ 9ㄞ 0ㄢ -ㄦ", "qㄆ wㄊ eㄍ rㄐ tㄔ yㄗ uㄧ iㄛ oㄟ pㄣ", "aㄇ sㄋ dㄎ fㄑ gㄕ hㄘ jㄨ kㄜ lㄠ ;ㄤ", "zㄈ xㄌ cㄏ vㄒ bㄖ nㄙ mㄩ ,ㄝ .ㄡ /ㄥ",
].map(r => r.split(" ").map(k => [k[0], k.slice(1)]));
const ZY_CODES: Record<string, string> = { "-": "Minus", ";": "Semicolon", ",": "Comma", ".": "Period", "/": "Slash" };
/** a key of a computer's keyboard, by where it is and not by what its language types → its symbol */
const zyCode = new Map(ZY_KEYS.flat().map(([k, z]) => [ZY_CODES[k] || (/\d/.test(k) ? "Digit" : "Key") + k.toUpperCase(), z]));

/** a word written "字 pinyin English" */
interface ZyWord { h: string; p: string; en: string; z: PySyl[] }
function zyWord(t: string): ZyWord {
  const [h, p, ...en] = t.split(" ");
  return { h, p, en: en.join(" "), z: pySyls(p) };
}
/** the keys of a syllable in the order they are typed: its tone last, the light one's dot too */
const zyType = (x: PySyl) => x.t === 5 ? [...x.z.slice(1), "˙"] : [...x.z];
/** symbols met up to stop i */
const zyMet = (i: number) => ZY_STOPS.slice(0, i + 1).map(s => s.syms).join("");

const ZY_G = "B0L00";
const zyPart = (i: number) => "b0.zy.g" + (i + 1);
/** the course as a lesson */
function zyCourse(): Lesson {
  return {
    book: 0, n: 0, zh: "注音支線", en: "Zhuyin branch", words: {}, zy: 1,
    parts: ZY_STOPS.map((s, i) => ({ id: zyPart(i), type: "zy", zh: s.syms || "小國月", en: s.en, zy: s })),
  };
}
const zyDone = () => ZY_STOPS.filter((_, i) => !!lsMap("lsOk")[zyPart(i)]).length;
/** how far it is, in words */
const zySays = () => {
  const n = zyDone();
  return n === ZY_STOPS.length ? "All 10 stops done" : n ? `${n} of 10 stops done` : "Optional, 10 short stops";
};

/** opens the branch, at the stop last open */
async function openZhuyin() {
  const run = ++ls.run;
  const from = cur_() || "home";
  if (from !== "ls") {
    ls.from = from;
  }
  Object.assign(ls, { g: ZY_G, half: undefined, test: null, zh: "注音支線", en: "Zhuyin branch", l: zyCourse(), at: 0, stop: metroStopAt(0, 1) });
  setLine($("ls"), 0);
  lsShut();
  const ds = await dbAll("decks");
  if (run !== ls.run) {
    return;
  }
  const d = ds.find(x => acicc(x) === 0) || ds.find(x => acicc(x) > 0);
  ls.did = d?.id || "";
  ls.cards = new Map((d?.cards || []).filter(c => c.a).map(c => [c.h, c]));
  show_("ls");
  lsOpen();
}

/* ---------- the steps of a stop ---------- */
/** a word can be heard from a person's recording */
const zyHas = (h: string) => !!ls.cards.get(h)?.a;
/** the sound of one symbol */
function zyPlay(s: string) {
  lsHush();
  aud.src = `vendor/zhuyin/${ZY_ALL.indexOf(s) + 1}.wav`;
  aud.defaultPlaybackRate = aud.playbackRate = 1;
  void aud.play().catch(() => undefined);
}
const zyHears = (s: string) => ZY_AUDIO && !ZY_MARKS.includes(s);

function zyCuts(p: LsPart): LsStep[] {
  const { syms, traps, read, type } = p.zy!;
  const all = [...syms];
  const row = (k: LsStep["k"], ws: string[]) => ws.map((w, n): LsStep => ({ k, key: k + w, w, n, of: ws.length }));
  /* heard: the symbol itself, or a word of one syllable that starts or ends with it */
  const hear = all.filter(s => zyHears(s) || (zyHas(ZY_SYMS[s][1]) && ZY_SYMS[s][1].length === 1 && zyEdge(s) >= 0));
  return [
    ...row("zsym", all),
    ...row("ztrap", traps),
    ...row("zpick", lsMix(all)),
    ...row("zhear", lsMix(hear).slice(0, 4)),
    ...row("zread", read),
    ...row("ztype", type),
  ];
}
/** where a symbol stands in its own word: 0 first, 1 last, -1 in the middle */
function zyEdge(s: string): number {
  const core = [...pySyls(ZY_SYMS[s][2])[0].z].filter(c => ZY_ALL.includes(c));
  return core[0] === s ? 0 : core.at(-1) === s ? 1 : -1;
}

/* ---------- drawing ---------- */
/** a syllable's symbols in a column, as they stand beside a character in a book: the mark at the last one's upper right, the
    light tone's dot on top */
function zyCol(x: PySyl): HTMLElement {
  const col = lsEl("span", "zv tn" + x.t);
  const mark = /[ˊˇˋ]/.exec(x.z)?.[0];
  if (x.t === 5) {
    col.append(lsEl("i", "zv-d", "˙"));
  }
  const cs = [...x.z].filter(c => !ZY_MARKS.includes(c));
  cs.forEach((c, i) => {
    const u = lsEl("i", "", c);
    if (mark && i === cs.length - 1) {
      u.append(lsEl("i", "zv-t", mark));
    }
    col.append(u);
  });
  return col;
}
/** a word with its zhuyin at the right of each character, and what it means */
function zyShow(w: ZyWord, big = false): HTMLElement {
  const box = lsEl("span", "zw" + (big ? " big" : ""), ...[...w.h].map((c, i) => lsEl("span", "zw-c", lsEl("b", "", c), zyCol(w.z[i]))));
  box.lang = "zh-TW";
  return box;
}
function zyLine(w: ZyWord): HTMLElement {
  const line = lsEl("div", "zw-l", zyShow(w), lsEl("span", "", pyNode(w.p), lsEl("small", "", w.en)));
  if (zyHas(w.h) || stVoice()) {
    line.append(lsSnd(w.h));
  }
  return line;
}
const zySymWord = (s: string): ZyWord => {
  const [, h, p, en] = ZY_SYMS[s];
  return { h, p, en, z: pySyls(p) };
};

/** a symbol, met: what it is like in pinyin, how it sounds, and a word it is in */
function zyMeet(box: HTMLElement, p: LsPart, st: LsStep) {
  const s = st.w!;
  const [like, , , , note] = ZY_SYMS[s];
  const sym = lsEl("div", "zy-sym", s);
  sym.lang = "zh-TW";
  const card = lsEl("div", "ls-card", sym, lsEl("p", "zy-eq", lsEl("small", "", ZY_MARKS.includes(s) ? "" : "like"), like));
  if (zyHears(s)) {
    const b = lsBtn("ls-rd big", "", () => zyPlay(s));
    b.innerHTML = ic("volume");
    b.setAttribute("aria-label", "Hear it");
    card.append(b);
  }
  if (note) {
    card.append(lsEl("p", "ls-sub", ...zhRuns(note)));
  }
  box.append(lsDots(st.n, st.of, "Symbol"), card, lsEl("div", "ls-seen", lsEl("p", "ls-sub", "In a word you know"), zyLine(zySymWord(s))));
  const row = lsEl("div", "zy-row", ...[...p.zy!.syms].map(c => {
    const b = lsBtn("zy-s" + (c === s ? " on" : ""), c, () => lsTo(lsw.steps.findIndex(x => x.k === "zsym" && x.w === c)));
    b.lang = "zh-TW";
    b.setAttribute("aria-pressed", String(c === s));
    return b;
  }));
  box.append(row);
  lsBtnMain(st.n < st.of - 1 ? (ZY_MARKS.includes(s) ? "Next mark" : "Next symbol") : lsw.steps[lsw.s + 1]?.k === "ztrap" ? "Next" : "Try them", () => lsTo(lsw.s + 1));
  if ($("ap").checked && zyHears(s)) {
    zyPlay(s);
  }
}

/** what to watch for, right beside wrong */
function zyTrap(box: HTMLElement, p: LsPart, st: LsStep) {
  const t = ZY_TRAPS[st.w!];
  const w = { h: t.h, p: t.py, en: "as it stands in a book", z: pySyls(t.py) };
  const side = (ok: boolean, z: string, what: string) => {
    const b = lsEl("b", "", z);
    b.lang = "zh-TW";
    const s = lsEl("small", "");
    s.innerHTML = ic(ok ? "check" : "x");
    s.append(what);
    return lsEl("div", ok ? "ok" : "bad", b, s);
  };
  box.append(lsEl("p", "ls-sub", "Watch out"), lsEl("h3", "ls-h3", ...zhRuns(t.t)), lsEl("p", "", ...zhRuns(t.p)),
    lsEl("div", "zy-cmp", side(true, w.z[0].z, t.py), side(false, t.no, t.why)), lsEl("div", "ls-seen", zyLine(w)));
  lsBtnMain("Got it", () => lsTo(lsw.s + 1));
}

/** four symbols of a kind to choose from: this one, then those met last */
function zyFour(s: string, at: number): string[] {
  const kind = (c: string) => ZY_MARKS.includes(c) ? 2 : +ZY_FIRST.includes(c);
  const met = [...zyMet(at)].filter(c => c !== s);
  const near = [...lsMix(met.filter(c => kind(c) === kind(s) && ZY_STOPS[at].syms.includes(c))), ...lsMix(met.filter(c => kind(c) === kind(s))), ...lsMix(met.filter(c => (kind(c) === 2) === (kind(s) === 2)))];
  return lsMix([s, ...[...new Set(near)].slice(0, 3)]);
}
const zySymEl = (s: string) => {
  const e = lsEl("span", "zy-o", s);
  e.lang = "zh-TW";
  return e;
};
/** know a symbol again: by its pinyin (zpick), or by ear (zhear) */
function zyPickIt(box: HTMLElement, p: LsPart, st: LsStep) {
  const s = st.w!;
  const w = zySymWord(s);
  const by = st.k === "zhear";
  if (by && zyHears(s)) {
    const b = lsBtn("btn2 ls-hear", "", () => zyPlay(s));
    b.innerHTML = ic("volume") + "Listen";
    box.append(lsEl("p", "ls-ask", "Which one do you hear?"), b);
    zyPlay(s);
  } else if (by) {
    box.append(lsEl("p", "ls-ask", zyEdge(s) ? "Which sound does it end with?" : "Which sound does it start with?"), lsListen("Listen", w.h));
    void lsSay(w.h);
  } else {
    box.append(lsEl("p", "ls-ask", ZY_MARKS.includes(s) ? `Which mark is ${ZY_SYMS[s][0]}?` : `Which one is like “${ZY_SYMS[s][0]}”?`));
  }
  lsPick(box, st, zyFour(s, ls.at).map(c => ({ ok: c === s, el: zySymEl(c), big: true })), (ok): LsSaid => ({
    ok, t: ok ? "" : `${s} is ${ZY_SYMS[s][0]}`, sub: ok ? `As in ${w.h} ${w.p}, ${w.en}` : "", say: zyHas(w.h) ? w.h : "",
  }));
}

/** read a word written in zhuyin: which pinyin is it */
function zyRead(box: HTMLElement, p: LsPart, st: LsStep) {
  const w = zyWord(st.w!);
  const z = lsEl("div", "zy-read", ...w.z.map(x => lsEl("span", "tn" + x.t, x.z)));
  z.lang = "zh-TW";
  box.append(lsEl("p", "ls-ask", "How is this read?"), z);
  /* wrong ones: the same syllables in other tones, then other words */
  const other = (d: number) => w.z.map((x, i) => i ? x.s : sylMark(pyBase(x.s).replace(/ü/g, "v"), (x.t + d) % 4 + 1)).join("");
  const more = ZY_STOPS.flatMap(s => [...s.read, ...s.type]).map(zyWord).filter(x => x.z.length === w.z.length).map(x => x.p);
  const bad = [...new Set([other(0), other(1), ...lsMix(more), other(2)])].filter(x => x !== w.p).slice(0, 3);
  lsPick(box, st, lsMix([w.p, ...bad]).map(x => ({ ok: x === w.p, el: lsEl("span", "", x) })), (ok): LsSaid => ({
    ok, t: `${w.h} ${w.p}, ${w.en}`, say: zyHas(w.h) ? w.h : "",
  }));
}

/* ---------- typing ---------- */
/** what is asked for now: its keys, how many are in, and how the help went */
const zyT = { keys: [] as string[], n: 0, miss: 0, helped: false, over: () => undefined as void };
/** the standard keyboard: a phone taps it, a computer's own keys press it */
function zyBoard(met: string): HTMLElement {
  const kb = lsEl("div", "zy-kb", ...ZY_KEYS.map(r => lsEl("div", "", ...r.map(([k, z]) => {
    const b = lsBtn("zy-k" + ((met + ZY_MARKS).includes(z) ? "" : " off"), "", () => zyPress(z));
    b.dataset.z = z;
    b.append(lsEl("small", "", k.toUpperCase()), z);
    b.setAttribute("aria-label", z);
    return b;
  }))));
  kb.setAttribute("role", "group");
  kb.setAttribute("aria-label", "Zhuyin keyboard");
  kb.lang = "zh-TW";
  return kb;
}
function zyTyping(box: HTMLElement, p: LsPart, st: LsStep) {
  const w = zyWord(st.w!);
  Object.assign(zyT, { keys: w.z.flatMap(zyType), n: 0, miss: 0, helped: false });
  const hz = lsEl("b", "zy-hz", w.h);
  hz.lang = "zh-TW";
  const top = lsEl("div", "zy-top", hz, lsEl("span", "", pyNode(w.p), lsEl("small", "", w.en)));
  if (zyHas(w.h)) {
    top.append(lsSnd(w.h));
    void lsSay(w.h);
  }
  const slots = lsEl("div", "zy-box", ...w.z.map(x => lsEl("span", "", ...zyType(x).map(() => lsEl("i", "")))));
  slots.lang = "zh-TW";
  slots.setAttribute("aria-live", "polite");
  const tone = w.z.some(x => x.t > 1);
  const tip = lsEl("p", "ls-sub zy-tip", (matchMedia("(pointer:fine)").matches ? "Your own keyboard works too. " : "") + (tone ? "The tone comes last." : "Tone 1 has no mark."));
  box.append(lsEl("p", "ls-ask", "Type how it sounds"), top, slots, tip, zyBoard(zyMet(ls.at)));
  zyT.over = () => {
    lsTell(box, st, { ok: true, t: `${w.h} ${w.z.map(x => x.z).join(" ")}, ${w.en}`, say: zyHas(w.h) ? w.h : "" });
    box.querySelector(".zy-kb")?.classList.add("done");
    if (zyT.helped && !st.again) {
      // with help this time: once more before the stop ends
      lsw.steps.push({ ...st, again: 1 });
      lsNav();
      lsBtnMain("Next", () => lsTo(lsw.s + 1));
    }
  };
  zyMark();
  lsBtnQuiet("Show me", () => {
    zyT.helped = true;
    zyMark(true);
  });
  lsBtnMain("Next", () => undefined, true);
}
/** the box being filled, and with help its key */
function zyMark(show = false) {
  document.querySelectorAll<HTMLElement>("#lsm .zy-box i").forEach((e, i) => {
    e.textContent = i < zyT.n ? zyT.keys[i] : "";
    e.classList.toggle("at", i === zyT.n);
  });
  document.querySelectorAll<HTMLElement>("#lsm .zy-k").forEach(b => {
    b.classList.toggle("nx", show && b.dataset.z === zyT.keys[zyT.n]);
    b.classList.remove("no");
  });
}
/** a key, tapped or pressed: only the right one goes in, and after two wrong ones it lights up */
function zyPress(z: string) {
  if (lsw.told || lsw.steps[lsw.s]?.k !== "ztype") {
    return;
  }
  if (z === zyT.keys[zyT.n]) {
    zyT.n++;
    zyT.miss = 0;
    sfx("pick");
    zyMark();
    if (zyT.n === zyT.keys.length) {
      zyT.over();
    }
    return;
  }
  zyT.miss++;
  zyT.helped = true;
  zyMark(zyT.miss > 1);
  const b = document.querySelector<HTMLElement>(`#lsm .zy-k[data-z="${z}"]`)!;
  b.classList.add("no");
  setTimeout(() => b.classList.remove("no"), 350);
}
document.addEventListener("keydown", e => {
  const z = zyCode.get(e.code);
  if (!z || !ls.l?.zy || $("ls").classList.contains("hid") || lsw.v !== "part" || lsw.steps[lsw.s]?.k !== "ztype" || e.metaKey || e.ctrlKey || e.altKey || document.getElementById("carmn")) {
    return;
  }
  e.preventDefault();
  zyPress(z);
});

/* ---------- the end: how the app shows readings from now on ---------- */
function zyEnd(box: HTMLElement) {
  box.classList.add("ls-end");
  const { mark } = inkAnswer(true, false);
  mark.classList.add("zy-st");
  const [h, p] = ["我在臺灣喝咖啡", "wǒ zài Táiwān hē kāfēi"];
  const seg = lsEl("div", "seg", ...([["p", "Pinyin"], ["z", "Zhuyin"], ["b", "Both"]] as const).map(([k, t]) => {
    const i = document.createElement("input");
    i.type = "radio";
    i.name = "zyaid";
    i.value = k;
    i.checked = pyMode() === k;
    i.onchange = () => {
      LS.set("py", k);
      applyReading();
      paintReading();
      see();
    };
    return lsEl("label", "", i, lsEl("small", "", t));
  }));
  const show = lsEl("div", "zy-see");
  const see = () => {
    show.replaceChildren(...[rubyNode(h, p) || [lsEl("span", "", h), pyNode(p)]].flat());
    show.lang = "zh-TW";
    lsBtnMain("Keep " + { p: "pinyin", z: "zhuyin", b: "both" }[pyMode()], closeLesson);
  };
  box.append(mark, lsEl("h2", "", "You can read all 37 symbols"), lsEl("p", "ls-sub", "Show readings in the whole app as"), seg, show, lsEl("p", "ls-sub", "You can change it any time in Settings, under Pinyin and zhuyin."));
  see();
}
