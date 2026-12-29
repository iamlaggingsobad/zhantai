/* Grading: does the app accept what a learner means, and refuse what's wrong?
   Uses every word in the six books (tests/fixtures/words.json: hanzi, pinyin, zhuyin, English). */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { serveApp, openApp, closeBrowser, fixture } from "./helpers/app.mjs";

let app, page, words;
before(async () => {
  app = await serveApp();
  ({ page } = await openApp(app));
  words = await fixture("words.json"); // [hanzi, pinyin, zhuyin, english]
});
after(async () => {
  await closeBrowser();
  await app.close();
});

/** a small seeded random generator, so every run checks the same answers */
function rng(seed) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const meaningOk = (pairs) => page.evaluate((P) => P.map(([def, ans]) => meaningOk(ans, def)), pairs);

test("English: answers a learner would reasonably type are accepted", async () => {
  const cases = [
    ["fine, well", "good"],
    ["to be", "is"],
    ["to be", "am"],
    ["to be busy", "is busy"],
    ["a man from the US", "a man from america"],
    ["a man from the US", "a man from us"],
    ["America", "us"],
    ["a woman from the UK", "a woman from britain"],
    ["last name", "surname"],
    ["one's life", "your life"],
    ["to pick sb up", "pick someone up"],
    ["measure word for books", "classifier for books"],
    ["seven o'clock", "7 o'clock"],
    ["sentence-final particle", "sentencefinal particle"],
    ["series", "sereis"],
    ["fine, well", "fine and well"],
    ["how are you? hello.", "hello"],
    ["I'm sorry", "sorry"],
  ];
  const got = await meaningOk(cases);
  const missed = cases.filter((_, i) => !got[i]);
  assert.deepEqual(missed, [], "these should be accepted");
});

test("English: wrong answers that look close are refused", async () => {
  const cases = [
    ["basketball", "baseball"],
    ["to cook", "book"],
    ["to come", "to go"],
    ["to buy", "to sell"],
    ["big", "small"],
    ["morning", "evening"],
    ["hundred", "thousand"],
    ["mother", "father"],
    ["brother", "bother"],
    ["grades", "grapes"],
    ["dairy", "diary"],
    ["a well", "good"],
    ["fine (penalty)", "good"],
    ["let us", "america"],
    ["more", "more and more"],
    ["idea", "ideal"],
    ["thank you", "you"],
  ];
  const got = await meaningOk(cases);
  const wrong = cases.filter((_, i) => got[i]);
  assert.deepEqual(wrong, [], "these should be refused");
});

test("English: every meaning in the books accepts itself and ordinary variations", async () => {
  const rand = rng(1);
  const pairs = [];
  for (const [, , , e] of words) {
    const part = e.split(/[;,/]| or /)[0].replace(/\([^)]*\)/g, "").trim();
    if (!part || part.split(/\s+/).length > 6) continue;
    const lo = part.toLowerCase();
    pairs.push([e, e], [e, lo], [e, lo.replace(/^to /, "")], [e, lo.toUpperCase()]);
    const long = lo.split(/\s+/).filter((w) => /^[a-z]{6,}$/.test(w));
    if (long.length) {
      const w = long[Math.floor(rand() * long.length)], i = 1 + Math.floor(rand() * (w.length - 3));
      pairs.push([e, lo.replace(w, w.slice(0, i) + w[i + 1] + w[i] + w.slice(i + 2))]); // two letters swapped
    }
  }
  const got = await meaningOk(pairs);
  const rejected = pairs.filter((_, i) => !got[i]);
  const rate = 1 - rejected.length / pairs.length;
  assert.ok(rate >= 0.995, `accepted ${(rate * 100).toFixed(2)}% of ${pairs.length}; first misses: ${JSON.stringify(rejected.slice(0, 8))}`);
});

test("English: another word's meaning is never accepted", async () => {
  const rand = rng(7);
  const first = (e) => e.replace(/\([^)]*\)/g, "").split(/[;,/]| or /)[0].replace(/^to /, "").trim().toLowerCase();
  const pairs = [];
  for (const [, , , e] of words) {
    for (let k = 0; k < 3; k++) {
      const o = words[Math.floor(rand() * words.length)][3];
      const a = first(o);
      // skip true synonyms: the other meaning appears inside this one
      if (!a || o === e || e.toLowerCase().includes(a) || first(e) === a) continue;
      pairs.push([e, a]);
    }
  }
  const got = await meaningOk(pairs);
  const accepted = pairs.filter((_, i) => got[i]);
  // a handful of the deck's meanings really are near-synonyms ("to like" / "to enjoy"); none should be plain errors
  assert.ok(accepted.length <= pairs.length * 0.001, `${accepted.length} of ${pairs.length} wrong answers accepted: ${JSON.stringify(accepted.slice(0, 10))}`);
});

test("Pinyin: any normal way of typing it is right; wrong tones or letters are not", async () => {
  const result = await page.evaluate((W) => {
    sess = { a: "p", sent: false, cl: false };
    const g = (h, p, v) => gradeField("p", v, { h, p, e: "" });
    const out = { checked: 0, fails: [] };
    const expect = (h, p, v, want, kind) => {
      out.checked++;
      const got = g(h, p, v);
      if (got !== want && out.fails.length < 15) out.fails.push({ kind, h, p, v, want, got });
    };
    for (const [h, p] of W) {
      if (!/^[a-zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜü ]+$/.test(p)) continue;
      const syl = pySyls(p);
      const num = syl.map((s) => pyBase(s.s) + (s.t < 5 ? s.t : "")).join(" ");
      const allNeutral = syl.every((s) => s.t === 5);
      expect(h, p, p, "ok", "marks");
      expect(h, p, p.replace(/ /g, ""), "ok", "no spaces");
      expect(h, p, num, "ok", "numbers");
      expect(h, p, num.replace(/ /g, ""), "ok", "numbers, no spaces");
      expect(h, p, num.replace(/ü/g, "v"), "ok", "v for ü");
      expect(h, p, syl.map((s) => pyBase(s.s)).join(" "), allNeutral ? "ok" : "warn", "no tones");
      const i = syl.findIndex((s) => s.t < 5 && !"一不".includes([...h][syl.indexOf(s)] || ""));
      if (i >= 0) {
        const wrong = syl.map((s, k) => pyBase(s.s) + (k === i ? (s.t % 4) + 1 : s.t < 5 ? s.t : "")).join(" ");
        expect(h, p, wrong, "bad", "one wrong tone");
      }
      if (syl.length > 1) expect(h, p, syl.slice(0, -1).map((s) => s.s).join(" "), "bad", "missing a syllable");
    }
    return out;
  }, words);
  assert.deepEqual(result.fails, [], `${result.fails.length} of ${result.checked} pinyin checks wrong`);
});

test("Pinyin: the converter spells every syllable in the books exactly as the deck's zhuyin does", async () => {
  const r = await page.evaluate((W) => {
    let n = 0;
    const bad = [];
    for (const [, p, z] of W) {
      const ps = pySyls(p);
      const zs = z.split(/\s+/).filter((t) => /[ㄅ-ㄯ]/.test(t)).map((t) => t.replace(/[^ㄅ-ㄯㆠ-ㆿˊˇˋ˙]/g, ""));
      if (ps.length !== zs.length) continue;
      ps.forEach((x, i) => {
        n++;
        if (x.z !== zs[i] && bad.length < 10) bad.push([x.s, x.z, zs[i]]);
      });
    }
    return { n, bad };
  }, words);
  assert.ok(r.n > 9000, `only ${r.n} syllables compared`);
  assert.deepEqual(r.bad, []);
});

test("Pinyin and hanzi: special cases", async () => {
  const got = await page.evaluate(() => {
    sess = { a: "h", sent: false, cl: false };
    const T = [
      ["h", "臺灣（＝台灣）", "", "台灣", "ok"],
      ["h", "公共汽車（公車）", "", "公車", "ok"],
      ["h", "忘（了）", "", "忘記", "bad"],
      ["h", "你", "", "妳", "ok"],
      ["h", "裡面", "", "裏面", "ok"],
      ["p", "", "nǐ hǎo", "ni3 hao3", "ok"],
      ["p", "", "nǐ hǎo", "ni2 hao3", "bad"],
      ["p", "", "nǐ hǎo", "ni hao", "warn"],
      ["p", "", "nǐ hǎo", "ni3hao", "warn"],
      ["p", "", "lǜ", "lu:4", "ok"],
      ["p", "", "lǜ", "lu4", "bad"],
      ["p", "", "xiè xie", "xie4 xie4", "ok"],
      ["p", "一個", "yí ge", "yi1 ge", "ok"],
      ["p", "不是", "bú shì", "bu4 shi4", "ok"],
      ["p", "", "nǐ hǎo", "ㄋㄧˇ ㄏㄠˇ", "ok"],
      ["p", "", "nǐ hǎo", "ㄋㄧ ㄏㄠ", "warn"],
      // a light tone: the full one is right too, in zhuyin as in pinyin
      ["p", "", "péng you", "ㄆㄥˊ ㄧㄡˇ", "ok"],
      ["p", "", "péng you", "ㄆㄥˊ ˙ㄧㄡ", "ok"],
      ["p", "", "péng you", "ㄆㄥˇ ㄧㄡˇ", "bad"],
      ["p", "", "péng you", "ㄆㄥˊ ㄧㄠˇ", "bad"],
      ["p", "", "péng you", "ㄆㄥ ㄧㄡ", "warn"],
      ["p", "", "péng yǒu", "ㄆㄥˊ ˙ㄧㄡ", "bad"],
      // the book's second readings; 那 "then" has only one
      ["p", "這", "zhè", "zhèi", "ok", "this"],
      ["p", "這", "zhè", "ㄓㄟˋ", "ok", "this"],
      ["p", "這", "zhè", "zhè", "ok", "this"],
      ["p", "哪國", "nǎ guó", "nei3 guo2", "ok", "Which country?"],
      ["p", "那", "nà", "nèi", "ok", "that"],
      ["p", "那", "nà", "nèi", "bad", "then, in that case"],
    ];
    return T.map(([f, h, p, v, want, e = ""]) => [h || p, v, want, gradeField(f, v, { h, p, e })]);
  });
  assert.deepEqual(got.filter((x) => x[2] !== x[3]), []);
});

const meaningOkH = (rows) => page.evaluate((R) => R.map(([h, def, ans]) => meaningOk(ans, def, h)), rows);

test("B4: right answers in other words (不客氣 → no problem), with typos; still refuses half of them", async () => {
  const yes = [
    ["不客氣", "You're welcome.", "no problem"],
    ["不客氣", "You're welcome.", "No problem!"],
    ["不客氣", "You're welcome.", "no problm"],
    ["不客氣", "You're welcome.", "don't mention it"],
    ["不客氣", "You're welcome.", "you're welcome"],
  ];
  const no = [
    ["不客氣", "You're welcome.", "problem"],
    ["不客氣", "You're welcome.", "welcome"],
    ["謝謝", "Thank you.", "no problem"],
  ];
  const got = await meaningOkH([...yes, ...no]);
  assert.deepEqual(yes.filter((_, i) => !got[i]), [], "these should be accepted");
  assert.deepEqual(no.filter((_, i) => got[yes.length + i]), [], "these should be refused");
});

test("B5: one close synonym in the meaning is enough; loose families still need two", async () => {
  const yes = [
    ["pretty", "beautiful"],
    ["pretty", "lovely"],
    ["beautiful", "pretty"],
    ["fast", "quick"],
    ["large", "big"],
    ["to begin, to start", "commence"],
    ["happy", "glad"],
  ];
  const no = [
    ["a little", "small"],
    ["a well", "good"],
    ["fine (penalty)", "good"],
    ["large", "huge"],
    ["pretty", "ugly"],
  ];
  const got = await meaningOk([...yes, ...no]);
  assert.deepEqual(yes.filter((_, i) => !got[i]), [], "these should be accepted");
  assert.deepEqual(no.filter((_, i) => got[yes.length + i]), [], "these should be refused");
});
