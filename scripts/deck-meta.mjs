/* Builds data/deck-meta.json from the books in decks/: each word's part of speech (the deck's POS field, or "Name"
   for names that have none) and which words are people's names. The app adds these to books installed before
   v1.4.0, so nobody has to download a book again. Run with `npm run deck-meta` after a deck in decks/ changes.
   Also data/check-words.json: a few plain words of every lesson, for the 12-word check in setting up (src/word-check.ts),
   which runs before any book is here.
   Needs Node 22.13+ (node:sqlite). */
import { readFile, readdir, writeFile, mkdtemp, rm } from "node:fs/promises";
import { join, dirname } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
/* the app's own copies of the libraries; package.json makes .js files ES modules, so they are loaded by hand */
async function lib(file) {
  const module = { exports: {} };
  new Function("module", "exports", await readFile(join(ROOT, "vendor", file), "utf8"))(module, module.exports);
  return module.exports;
}
const JSZip = await lib("jszip.min.js");
const { decompress } = await lib("fzstd.js");

/* Raise when the output changes in a way installed books should pick up (the app re-applies a newer version). */
const VERSION = 5;

/* People's names, checked by hand: the book's characters and real or famous people (and the pandas). Places,
   countries, languages, brands, festivals and surnames (林, 黃) are everyday words, so they are left out. */
const PEOPLE = `
  陳月美 李明華 王開文 張怡君 馬安同 田中誠一 白如玉
  美美 高美玲 李東健 馬丁 林愛麗
  安德思 羅珊蒂 何雅婷 陳敏萱 高橋健太 李文彥 美真 家華 吳寶春 愛林 鄭成功 蔣介石
  小玲 阿建 李雲真 李文麗 郭璞 邱吉爾 高來恩 博文 玉珍 何清源 林榮華 王麗華 魯亞 老張 何建明 小明 王安康 張定能
  海明威 歐巴馬 梅克爾
  葛瑞里 曾信哲 喬許．席爾佛 爾文．哈樂戴 許芳宜 勞勃．阿特曼 瑪莎．葛蘭姆 阿喀郎．汗 克理斯多福．惠爾敦 溫蒂．威倫
  羅斯．帕克斯 黑幼龍 卡內基 威廉．詹姆士 艾森豪 甜甜 美香 圓仔 武則天 天武天皇 宋美齡 尼克森 周恩來 玲玲 興興
  永永 迎新 亞力山大 盧希鵬 朱永光 李光耀
`.trim().split(/\s+/);

/* a full stop at the end, maybe after a question mark (？。); the same rule as QEND in src/word-info.ts */
const QEND = /(\s*)(?:[？?]\s*)?[。.]\s*$/;
/* translated as a question but a suggestion in Chinese (不妨 "might as well"), so it keeps its 。 */
const NOT_ASKS = ["天氣這麼好，我們不妨去公園散步。"];

/* the same cleaning as strip() in js/core.js (these decks hold no HTML entities apart from a bare "&") */
const ENT = { amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'", nbsp: " " };
/* tags removed until none is left, so a nested one like "<<b>i>" can't leave a tag behind */
const untag = s => {
  let prev;
  do {
    prev = s;
    s = s.replace(/<[^>]*>/g, "");
  } while (s !== prev);
  return s;
};
const strip = s => untag(String(s ?? "").replace(/\[sound:[^\]]*\]/g, "").replace(/<br\s*\/?>|<\/div>|<\/p>/gi, " "))
  .replace(/&(#\d+|#x[0-9a-f]+|[a-z]+);/gi, (m, e) => e[0] === "#" ? String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e.toLowerCase()] ?? m)
  .replace(/\s+/g, " ").trim();

/* The books' own mistakes, checked against the textbook. The app shows these instead; the card keeps its key, so progress stays.
   Keyed by hanzi|pinyin as in the deck. Letters spelled out ("n u m b e r") are joined. */
const FIX = {
  "星期 + number|xīng qī + n u m b e r": { p: "xīng qí + number" },
  "女 + noun|nǚ + n o u n": { p: "nǚ + noun" },
  "男 + noun|nán + n o u n": { p: "nán + noun" },
  "number + 月|n u m b e r + yuè": { p: "number + yuè" },
  "number + 號|n u m b e r + hào": { p: "number + hào" },
  "KTV|K T V": { p: "KTV" },
  "台北101|tái běi 1 1": { p: "tái běi 101" },
  "EMBA（高級管理人員工商管理碩士）|E M B A （ gāo jí guǎn lǐ rén yuán gōng shāng guǎn lǐ shuò shì ）": { p: "EMBA （ gāo jí guǎn lǐ rén yuán gōng shāng guǎn lǐ shuò shì ）" },
  "強制|qiǎng zhì": { e: "by force, coerced" },
  "游艇|yóu tǐng": { h: "遊艇" },
  "教部（＝教育部）|jiāo bù （ ＝ jiāo yù bù ）": { p: "jiào bù （ ＝ jiào yù bù ）" },
  "固態光源（SSL）|gù tài guāng yuán （ S S L ）": { p: "gù tài guāng yuán （ SSL ）" },
  "發光二極體（LED）|fā guāng èr jí tǐ （ L E D ）": { p: "fā guāng èr jí tǐ （ LED ）" },
  "BBC|B B C": { p: "BBC" },
  "那邊|nà bian": { p: "nà biān" },
  "朝思暮想|zhāo sī mù xiǎng": { e: "to miss (someone or something) day and night" },
};
/* the same in the example sentences' pinyin, in every book */
const FIX_XP = [["xīng qī", "xīng qí"], ["bèi qiáng zhì", "bèi qiǎng zhì"], ["tái běi 1 1 ", "tái běi 101 "], ["K T V", "KTV"], ["E M B A", "EMBA"], ["S S L", "SSL"], ["L E D", "LED"], ["B B C", "BBC"], ["A y a k o", "Ayako"], ["W I H a r p e r", "WI Harper"]];

/* The decks' pinyin lost every 0 and 5 of a number ("2 2 4 nián" for 2024年): the sentence's pinyin with its numbers put back,
   or null when it has none wrong. One pinyin token goes with each character. */
function numbersBack(x, xp) {
  const half = t => t.replace(/[０-９]/g, d => String.fromCharCode(d.charCodeAt(0) - 0xfee0));
  const want = half(x).match(/\d+(?:[.,]\d+)*|[A-Za-z]+|\p{Script=Han}|[^\s]/gu) || [];
  const have = half(xp).split(" ").filter(Boolean);
  const out = [];
  let i = 0;
  for (const w of want) {
    if (/^\d/.test(w)) {
      while (i < have.length && /^[\d.,]+$/.test(have[i])) {
        i++;
      }
      out.push(w);
    } else if (/^[A-Za-z]/.test(w)) {
      let got = "";
      while (i < have.length && got.length < w.length) {
        got += have[i++];
      }
      if (got !== w) {
        return undefined;
      }
      out.push(w);
    } else if (/\p{Script=Han}/u.test(w)) {
      if (!/^\p{Script=Latin}/u.test(have[i] || "")) {
        return undefined;
      }
      out.push(have[i++]);
    } else {
      if (have[i] !== w) {
        return undefined;
      }
      out.push(have[i++]);
    }
  }
  if (i !== have.length) {
    return undefined;
  }
  const s = out.join(" ").replace(/(\d) %/g, "$1%");
  return s === xp ? null : s;
}

/* Wrong readings in the example sentences (都 "all" as dū, 隻 as zhǐ, Mainland readings where the word cards have Taiwan's),
   checked one by one: card ID → [which hanzi of the sentence, the reading it has, the right one]. */
const READINGS = JSON.parse(await readFile(join(ROOT, "scripts", "deck-readings.json"), "utf8"));

/* Where each hanzi's syllable is among the words of the sentence's pinyin (names and letters like KTV skipped). */
function hanAt(x, words) {
  const at = [];
  let i = 0;
  const next = () => {
    while (i < words.length && !/\p{Script=Latin}/u.test(words[i])) {
      i++;
    }
    return i++;
  };
  for (const w of x.match(/[A-Za-z]+|\p{Script=Han}/gu) || []) {
    if (/^[A-Za-z]/.test(w)) {
      for (let got = ""; got.length < w.length && i < words.length;) {
        got += words[next()] || "";
      }
    } else {
      at.push(next());
    }
  }
  return at;
}

/* The corrections as short [wrong, right] pieces of the pinyin, each with just enough words around it to be found once.
   Throws when one doesn't fit, so a changed deck can't be corrected in the wrong place. */
function readingPairs(id, x, xp) {
  const words = xp.split(" ");
  const at = hanAt(x, words);
  const out = [];
  for (const [k, was, right] of READINGS[id]) {
    const i = at[k];
    if (words[i] !== was) {
      throw new Error(`${id}: hanzi ${k} is read ${words[i]}, not ${was}`);
    }
    const before = words.join(" ");
    const now = words.with(i, right);
    let pair = null;
    for (let n = 1; n <= words.length && !pair; n++) {
      for (let a = Math.max(0, i - n); a <= i && !pair; a++) {
        const b = [words, now].map(t => t.slice(a, a + n + 1).join(" "));
        if (a + n >= i && before.replaceAll(b[0], b[1]) === now.join(" ") && !now.join(" ").includes(b[0])) {
          pair = b;
        }
      }
    }
    if (!pair) {
      throw new Error(`${id}: no piece of the pinyin finds hanzi ${k} alone`);
    }
    out.push(pair);
    words[i] = right;
  }
  /* applied a second time (a book that already has them) they must change nothing */
  const done = words.join(" ");
  if (out.reduce((t, [a, b]) => t.replaceAll(a, b), done) !== done) {
    throw new Error(`${id}: the corrections don't settle`);
  }
  return out;
}

async function notes(file) {
  const zip = await JSZip.loadAsync(await readFile(file));
  const name = ["collection.anki21b", "collection.anki21", "collection.anki2"].find(n => zip.file(n));
  let data = await zip.file(name).async("uint8array");
  if (name.endsWith("21b")) {
    data = decompress(data);
  }
  const dir = await mkdtemp(join(tmpdir(), "deck-meta-"));
  try {
    const path = join(dir, "c.db");
    await writeFile(path, data);
    const db = new DatabaseSync(path, { readOnly: true });
    const models = JSON.parse(db.prepare("select models from col").get().models);
    const out = [];
    for (const n of db.prepare("select mid, flds, tags from notes").all()) {
      const fields = (models[n.mid]?.flds || []).map(f => f.name);
      const at = k => fields.indexOf(k);
      const parts = String(n.flds).split("\x1f");
      if (at("POS") < 0 || parts.length !== fields.length) {
        continue;
      }
      const f = k => at(k) < 0 ? "" : strip(parts[at(k)]);
      out.push({ id: f("ID"), h: f("Chinese"), p: f("Pinyin"), e: f("Meaning"), pos: f("POS"), x: f("Example sentence chinese"), xe: f("Example sentence translation"), xp: f("Example sentence pinyin"), tags: String(n.tags).trim().split(/\s+/) });
    }
    db.close();
    return out;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

const books = (await readdir(join(ROOT, "decks"))).filter(f => /\.apkg$/i.test(f)).sort();
const byHP = new Map();
const people = new Set();
const seenPeople = new Set();
/* example sentences that are questions in English but end in 。 in Chinese: the app puts a ？ there */
const asks = new Set();
const fix = {};
const fixed = new Set();
const odd = [];
let numbers = 0;
const reread = new Set();
/* the check's words: two or three characters, no name, a short meaning in English alone, and new in their lesson */
const CHECK_N = 5;
const lessons = {};
const met = new Set();
for (const b of books) {
  for (const n of await notes(join(ROOT, "decks", b))) {
    if (!n.h) {
      continue;
    }
    if (/\?\s*$/.test(n.xe) && QEND.test(n.x) && !NOT_ASKS.includes(n.x)) {
      asks.add(n.h + "|" + n.p + "|" + n.e);
      if (process.env.SHOW) {
        console.log(n.x, "|", n.xp, "|", n.xe);
      }
    }
    const f = FIX[n.h + "|" + n.p];
    const [, bk, les] = /^B(\d)L(\d+)/.exec(n.id) || [];
    if (bk) {
      const at = ((lessons["B" + bk] ||= [])[les - 1] ||= []);
      const e = f?.e || n.e;
      if (!met.has(n.h) && /^\p{Script=Han}{2,3}$/u.test(n.h) && n.pos && !n.tags.includes("Name") && !n.tags.includes("Character") && /^[a-z][a-z ,;'’-]{2,25}$/.test(e)) {
        at.push([n.h, e]);
      }
      met.add(n.h);
    }
    const xp = FIX_XP.filter(([a]) => n.xp.includes(a));
    if (/[\d０-９]/.test(n.x)) {
      const was = xp.reduce((t, [a, b]) => t.replaceAll(a, b), n.xp);
      const now = numbersBack(n.x, was);
      if (now === undefined) {
        odd.push(n.h + ": " + n.x + " | " + n.xp);
      } else if (now) {
        xp.push([was, now].map(t => t.replace(/\s*[。？！]$/, "")));
        numbers++;
      }
    }
    if (READINGS[n.id]) {
      xp.push(...readingPairs(n.id, n.x, xp.reduce((t, [a, b]) => t.replaceAll(a, b), n.xp)));
      reread.add(n.id);
    }
    if (f || xp.length) {
      fix[n.h + "|" + n.p + "|" + n.e] = { ...f, ...(xp.length ? { xp } : {}) };
    }
    if (f) {
      fixed.add(n.h + "|" + n.p);
    }
    const ps = n.pos || (n.tags.includes("Name") ? "Name" : "");
    const hp = n.h + "|" + n.p;
    (byHP.get(hp) || byHP.set(hp, []).get(hp)).push({ e: n.e, ps });
    if (n.tags.includes("Character") || (n.tags.includes("Name") && PEOPLE.includes(n.h))) {
      people.add(hp + "|" + n.e);
      seenPeople.add(n.h);
    }
  }
}
/* keyed by hanzi|pinyin; when one hanzi and pinyin has different parts of speech, by hanzi|pinyin|meaning instead */
const ps = {};
let split = 0;
for (const [hp, list] of byHP) {
  const kinds = new Set(list.map(x => x.ps));
  if (kinds.size === 1) {
    if (list[0].ps) {
      ps[hp] = list[0].ps;
    }
  } else {
    split++;
    for (const x of list) {
      if (x.ps) {
        ps[hp + "|" + x.e] = x.ps;
      }
    }
  }
}
const missing = PEOPLE.filter(h => !seenPeople.has(h));
if (missing.length) {
  throw new Error("Not found among the Name-tagged words: " + missing.join(" "));
}
const unused = Object.keys(FIX).filter(k => !fixed.has(k));
if (unused.length) {
  throw new Error("Corrections for cards the decks don't have: " + unused.join(", "));
}
if (odd.length) {
  throw new Error("Numbers in example sentences that don't line up with their pinyin:\n" + odd.join("\n"));
}
const lost = Object.keys(READINGS).filter(id => !reread.has(id));
if (lost.length) {
  throw new Error("Readings for cards the decks don't have: " + lost.join(", "));
}
const check = Object.fromEntries(Object.entries(lessons).map(([b, ls]) => [b, ls.map((ws, i) => {
  if (ws.length < CHECK_N) {
    throw new Error(`${b} lesson ${i + 1} has only ${ws.length} words for the check`);
  }
  return Array.from({ length: CHECK_N }, (_, k) => ws[Math.floor((k + .5) * ws.length / CHECK_N)]);
})]));
await writeFile(join(ROOT, "data", "check-words.json"), JSON.stringify(check) + "\n");
const out = { v: VERSION, ps, nm: [...people].sort(), xq: [...asks].sort(), fix };
await writeFile(join(ROOT, "data", "deck-meta.json"), JSON.stringify(out) + "\n");
console.log(`data/deck-meta.json: ${Object.keys(ps).length} words with a part of speech (${split} split by meaning), ${people.size} people, ${asks.size} example questions, ${fixed.size} cards and ${Object.keys(fix).length} in all corrected (${numbers} with numbers, ${reread.size} with other readings), from ${books.length} books`);
