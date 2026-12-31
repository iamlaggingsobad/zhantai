/* ---------- How characters are built ----------
   Book 1 ends its first lessons with an Introduction to Chinese Characters: the eight strokes (Lesson 1), how the parts of a
   character stand (2), its components (3) and 35 common radicals (4). Here each comes at the end of a dialogue, as a card and two
   questions; the radicals are cut into four cards, by what they are about. They are steps of a dialogue part (lsCuts in
   lesson-steps.ts), so nothing of their own is kept. What they say, and every example, is the book's. */

/** name, pinyin, English, the way it is written (a path in a box of 48), an example */
type Stroke = [string, string, string, string, string];
const STROKES: Stroke[] = [
  ["橫", "héng", "horizontal", "M8 24H40", "不"],
  ["豎", "shù", "vertical", "M24 7V41", "叫"],
  ["撇", "piě", "brush left", "M35 8Q31 28 12 40", "你"],
  ["捺", "nà", "press, drag", "M12 9Q20 28 38 39", "人"],
  ["點", "diǎn", "dot", "M18 16L30 31", "文"],
  ["挑", "tiǎo", "flick", "M12 36L37 13", "接"],
  ["鉤", "gōu", "hook", "M29 7V39L17 29", "小"],
  ["折", "zhé", "corner fold", "M9 12H36V40", "日"],
];
/** the lines inside the square, and characters built that way */
const LAYOUTS: [string, string][] = [
  ["", "人日"], ["M24 6V42", "你姓"], ["M18 6V42M30 6V42", "謝們"],
  ["M6 24H42", "李是"], ["M6 18H42M6 30H42", "茶"], ["M16 16H32V32H16Z", "國"],
  ["M24 6V26H42", "這起"], ["M42 26H26V42", "房有"], ["M6 24H24V42", "包可"],
  ["M16 42V22H32V42", "問間"], ["M16 6V26H32V6", "幽"], ["M42 16H22V32H42", "區"],
];
/** a radical: how it looks (and its form beside other parts), pinyin, English, examples */
type Radical = [string, string, string, string];
/** a question: what is shown, the right choice and the wrong ones, as places in the card's list; why */
interface PartAsk { h: string; ok: number; no: number[]; why: string }
interface PartCard { k: "stroke" | "layout" | "parts" | "radical"; t: string; p: string; rads?: Radical[]; ask: PartAsk[] }

/** components: a character and what it is made of; the last ones are only wrong choices */
const PARTS: [string, string, string, string][] = [["好", "hǎo", "good", "女子"], ["樂", "lè", "happy", "白幺幺木"], ["姓", "", "", ""], ["是", "", "", ""], ["李", "", "", ""], ["你", "", "", ""]];

const PART_CARDS: Record<string, PartCard> = {
  "b1.l01.t2": {
    k: "stroke", t: "The eight basic strokes", p: "Characters are written with these. The arrow shows which way each one goes. Under it is a character that has one.",
    ask: [{ h: "撇", ok: 2, no: [5, 3], why: "撇 goes down to the left, 挑 goes up" }, { h: "折", ok: 7, no: [6, 1], why: "折 goes right, then turns down" }],
  },
  "b1.l02.t2": {
    k: "layout", t: "How the parts fit together", p: "Simple or complicated, every character fills one square. Its parts fit together in one of these ways.",
    ask: [{ h: "你", ok: 1, no: [3, 0], why: "你 has two parts, side by side" }, { h: "國", ok: 5, no: [9, 4], why: "國 has one part all around the other" }],
  },
  "b1.l03.t2": {
    k: "parts", t: "Characters are made of parts", p: "A part, or component, is made of strokes. Seeing the parts makes a hard character easier to learn.",
    ask: [{ h: "女子", ok: 0, no: [2, 4], why: "好 is 女 and 子" }, { h: "白幺幺木", ok: 1, no: [3, 5], why: "樂 is 白, 幺 twice, and 木" }],
  },
  "b1.l04.t1": {
    k: "radical", t: "Radicals: people and the body", p: "A radical is a part that tells you what a character is about. It is usually on the left.",
    rads: [["人亻", "rén", "person", "來你"], ["女", "nǚ", "female", "好姐"], ["子", "zǐ", "child", "學"], ["口", "kǒu", "mouth", "吃喝"], ["手扌", "shǒu", "hand", "打接"], ["心忄", "xīn", "heart", "想怡"], ["目", "mù", "eye", "相看"], ["耳", "ěr", "ear", "聽"], ["足𧾷", "zú", "foot", "踢"]],
    ask: [{ h: "吃喝", ok: 3, no: [4, 7], why: "You eat and drink with your mouth" }, { h: "打接", ok: 4, no: [8, 5], why: "Beside other parts, 手 is written 扌" }],
  },
  "b1.l04.t2": {
    k: "radical", t: "Radicals: things", p: "In a dictionary you can look up a character by its radical, even when you can’t say it.",
    rads: [["金", "jīn", "metal", "錢"], ["貝", "bèi", "shell", "買貴"], ["玉𤣩", "yù", "jade", "玩球"], ["糸", "mì", "silk", "網"], ["巾", "jīn", "napkin", "常幫"], ["竹⺮", "zhú", "bamboo", "籃"], ["門", "mén", "door", "開闆"], ["戶", "hù", "household", "房"], ["戈", "gē", "spear", "我"]],
    ask: [{ h: "買貴", ok: 1, no: [0, 3], why: "買 and 貴 both have 貝 at the bottom" }, { h: "開闆", ok: 6, no: [7, 4], why: "Both stand inside a door, 門" }],
  },
  "b1.l05.t1": {
    k: "radical", t: "Radicals: nature", p: "Some look different next to other parts, like 氵 for 水 and 灬 for 火.",
    rads: [["日", "rì", "sun", "明是"], ["月", "yuè", "moon", "有"], ["夕", "xì", "sunset", "多外"], ["火灬", "huǒ", "fire", "照熱"], ["水氵", "shuǐ", "water", "波游"], ["木", "mù", "tree", "李杯"], ["土", "tǔ", "earth", "坐塊"], ["雨", "yǔ", "rain", "電"], ["白", "bái", "white", "百的"]],
    ask: [{ h: "波游", ok: 4, no: [3, 5], why: "氵 is 水 beside another part" }, { h: "照熱", ok: 3, no: [7, 5], why: "灬 is 火 under another part" }],
  },
  "b1.l05.t2": {
    k: "radical", t: "Radicals: doing and more", p: "The last eight of the book’s 35. A dictionary has 214.",
    rads: [["食飠", "shí", "eat", "飯"], ["言", "yán", "speech", "請謝"], ["見", "jiàn", "see", "覺"], ["走", "zǒu", "walk", "起越"], ["力", "lì", "strength", "動"], ["肉⺼", "ròu", "meat", "能"], ["大", "dà", "big", "天太"], ["寸", "cùn", "inch", "對"]],
    ask: [{ h: "請謝", ok: 1, no: [2, 0], why: "Asking and thanking are done with words, 言" }, { h: "起越", ok: 3, no: [1, 4], why: "走 is on the left of both, and under the other part" }],
  },
};
const partCard = (p: LsPart): PartCard | undefined => Object.hasOwn(PART_CARDS, p.id) ? PART_CARDS[p.id] : undefined;

/** the steps after a dialogue */
function partCuts(p: LsPart): LsStep[] {
  const c = partCard(p);
  return !c ? [] : [
    { k: "char", key: "char", n: 0, of: 1 },
    ...c.ask.map((_, n): LsStep => ({ k: "cask", key: "char" + n, n, of: c.ask.length })),
  ];
}

/** a drawing in a box of 48. arrow: which way the stroke goes; without: the square a character fills, and its parts */
function partDraw(d: string, arrow: boolean): HTMLElement {
  const box = lsEl("span", "cp-d");
  if (!arrow) {
    box.innerHTML = `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M6 6H42V42H6Z${d}"/></svg>`;
    return box;
  }
  const n = (d.match(/-?\d+/g) || []).map(Number);
  // the last bend before the end gives the head its direction; H and V name one number only
  const end = d.endsWith("H40") ? [40, 24, 0] : d.endsWith("V41") ? [24, 41, 90] : d.endsWith("V40") ? [36, 40, 90] : (() => {
    const [bx, by, x, y] = d.includes("V39L") ? [29, 39, n[3], n[4]] : n.slice(-4);
    return [x, y, Math.atan2(y - by, x - bx) * 180 / Math.PI];
  })();
  box.innerHTML = `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="${d}"/><path class="cp-h" d="M-7 -6L0 0L-7 6" transform="translate(${end[0]} ${end[1]}) rotate(${end[2].toFixed(1)})"/></svg>`;
  return box;
}

/** the parts put together: 女 + 子 */
function partSum(parts: string): HTMLElement {
  return lsZhText([...parts].join(" + "), "b");
}

function partShow(box: HTMLElement, p: LsPart) {
  const c = partCard(p)!;
  box.append(lsEl("p", "ls-sub", "How characters are built"), lsEl("h3", "ls-h3", c.t), lsEl("p", "", ...zhRuns(c.p)));
  const say = (py: string, en: string) => [pyNode(py), lsEl("small", "", en)];
  if (c.k === "parts") {
    PARTS.filter(x => x[3]).forEach(([h, py, en, of]) => box.append(lsEl("div", "ls-wd cp-eq", lsZhText(h, "b"), lsEl("span", "", partSum(of), lsEl("small", "", pyNode(py), " " + en)))));
  } else {
    box.append(lsEl("div", "cp-g " + c.k,
      ...(c.k === "stroke" ? STROKES.map(([h, py, en, d, x]) => lsEl("div", "", partDraw(d, true), lsZhText(h, "b"), ...say(py, en), lsZhText(x, "i")))
        : c.k === "layout" ? LAYOUTS.map(([d, x]) => lsEl("div", "", partDraw(d, false), lsZhText([...x].join(" "), "b")))
          : c.rads!.map(([h, py, en, x]) => lsEl("div", "", lsZhText([...h].join(" "), "b"), ...say(py, en), lsZhText([...x].join(" "), "i"))))));
  }
  lsBtnMain("Try two", () => lsTo(lsw.s + 1));
}

function partAsk(box: HTMLElement, p: LsPart, st: LsStep) {
  const c = partCard(p)!;
  const x = c.ask[st.n];
  const q = lsEl("div", "ls-q1 cp-q", c.k === "parts" ? partSum(x.h) : lsZhText(c.k === "radical" ? [...x.h].join(" ") : x.h));
  box.append(lsEl("p", "ls-ask", { stroke: "Which way is it written?", layout: "How do its parts fit together?", parts: "Which character is it?", radical: "Which radical do they share?" }[c.k]), q);
  if (c.k === "stroke") {
    q.append(pyNode(STROKES[x.ok][1]));
  }
  const pic = c.k !== "radical";
  const el = (i: number) => c.k === "stroke" ? partDraw(STROKES[i][3], true) : c.k === "layout" ? partDraw(LAYOUTS[i][0], false) : c.k === "parts" ? lsZhText(PARTS[i][0])
    : lsEl("span", "cp-o", lsZhText([...c.rads![i][0]].join(" "), "b"), c.rads![i][2]);
  const r = c.rads?.[x.ok];
  const t = c.k === "stroke" ? `${x.h} ${STROKES[x.ok][1]}, ${STROKES[x.ok][2]}` : c.k === "layout" ? x.h : c.k === "parts" ? `${PARTS[x.ok][0]} ${PARTS[x.ok][1]}, ${PARTS[x.ok][2]}` : `${[...r![0]][0]} ${r![1]}, ${r![2]}`;
  lsPick(box, st, lsMix([x.ok, ...x.no]).map(i => ({ ok: i === x.ok, el: el(i), pic })), (ok): LsSaid => ({ ok, t, why: x.why }));
  if (pic) {
    box.querySelector(".ls-ops")!.classList.add("cp-3");
  }
}
