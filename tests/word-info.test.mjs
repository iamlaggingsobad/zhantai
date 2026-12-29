/* Word types (part of speech) and people's names: the label on the answer, its legend, the People's names setting,
   books installed before v1.4.0 getting the labels, and the importer reading them. */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { serveApp, openApp, closeBrowser, fixture, seed, startSession, ROOT } from "./helpers/app.mjs";

let app, cards;
before(async () => {
  app = await serveApp();
  cards = await fixture("cards.json");
});
after(async () => {
  await closeBrowser();
  await app.close();
});

/* a book as installed before v1.4.0: no labels, no mv */
async function fresh(local = {}) {
  const o = await openApp(app);
  await seed(o.page, { cards, local: { si: "0", aa: "0", ...local } });
  return o;
}
/* waits for something the page does in the background (an async check, polled) */
async function until(page, fn, arg) {
  for (let i = 0; i < 50; i++) {
    if (await page.evaluate(fn, arg)) {
      return;
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error("timed out waiting for " + fn);
}
/* waits until the background upgrade has given the seeded book its labels */
const upgraded = (page) => until(page, async () => ((await dbGet("decks", "d1")) || {}).mv === META_V);
/* a session big enough for the whole fixture (40 words, all new) */
async function startAll(page, mode) {
  await page.evaluate((m) => localStorage.setItem("mode@d1", m), mode);
  await page.evaluate(() => openDeck("d1"));
  await page.waitForTimeout(250);
  await page.evaluate(() => {
    $("n").value = "40";
    $("nn").value = "40";
    start();
  });
  await page.waitForTimeout(300);
}
const deckCard = (page, h) => page.evaluate(async (h) => (await dbGet("decks", "d1")).cards.find((k) => k.h === h), h);
const answer = async (page, v) => {
  await page.fill("#ansbox input", v);
  await page.click("#go");
  await page.waitForTimeout(350);
};
/* the session's words, in order: the card on screen, then the queue */
const sessionWords = (page) => page.evaluate(() => [cur, ...queue].map((x) => x.c.h));

test("the data file is well formed: its version matches the app, and every label is in the legend", async () => {
  const meta = JSON.parse(await readFile(join(ROOT, "data", "deck-meta.json"), "utf8"));
  const js = await readFile(join(ROOT, "src", "word-info.ts"), "utf8");
  assert.equal(+/const META_V = (\d+);/.exec(js)[1], meta.v, "META_V in src/word-info.ts matches data/deck-meta.json");
  assert.ok(Object.keys(meta.ps).length > 4000, "the six books' words");
  assert.ok(meta.nm.length > 50 && meta.nm.length < 120, "people's names only, not every proper noun");
  const { page, errors } = await openApp(app);
  const unknown = await page.evaluate((ps) => [...new Set(Object.values(ps))].filter((v) => posParts(v).length !== v.split("/").length), meta.ps);
  assert.deepEqual(unknown, [], "every part of speech has a legend entry");
  assert.deepEqual(errors, []);
});

test("a book installed before v1.4.0 gets its word types and people's names, and keeps its other fields", async () => {
  const { page, errors } = await fresh();
  await upgraded(page);
  const person = await deckCard(page, "陳月美");
  assert.equal(person.ps, "Name");
  assert.equal(person.nm, 1, "a character from the book is a person's name");
  assert.equal(person.x, cards[0].x, "the example sentence is kept");
  const place = await deckCard(page, "臺灣（＝台灣）");
  assert.equal(place.ps, "Name");
  assert.equal(place.nm, undefined, "Taiwan is a name, but not a person: it's learned like any word");
  assert.equal((await deckCard(page, "好喝")).ps, "Vs");
  assert.equal((await deckCard(page, "嗎")).ps, "Ptc");
  // 好 has more than one part of speech in the books: the meaning picks the right one
  assert.equal((await deckCard(page, "好")).ps, "Vs");
  const all = await page.evaluate(async () => (await dbGet("decks", "d1")).cards);
  assert.ok(all.every((k) => k.ps), "every word in the fixture has a label");
  assert.deepEqual(errors, []);
});

test("the label shows next to the meaning on the answer; tapping it explains it", async () => {
  const { page, errors } = await fresh({ aa: "1" });
  await upgraded(page);
  await startSession(page, "p");
  while ((await page.evaluate(() => cur.c.h)) !== "你") {
    await answer(page, await page.evaluate(() => cur.c.p));
    await page.click("#go");
    await page.waitForTimeout(250);
  }
  assert.equal(await page.locator("#qp .pos").count(), 0, "no label before the answer");
  await answer(page, await page.evaluate(() => cur.c.p));
  const chip = page.locator("#qp .pf-e .pos");
  assert.equal(await chip.textContent(), "N");
  // a right answer moves on by itself after a moment; opening the legend stops that
  await chip.click();
  await page.waitForTimeout(1600);
  assert.ok(await page.isVisible("#dlg"), "the legend is open");
  assert.equal(await page.textContent("#dlgt"), "N · Noun");
  assert.match(await page.textContent("#dlgb"), /person, thing, place or idea/);
  await page.click("#dlgo");
  await page.waitForTimeout(250);
  assert.equal(await page.evaluate(() => cur.c.h), "你", "still on the same card");
  assert.deepEqual(errors, []);
});

test("a combined label explains both parts", async () => {
  const { page, errors } = await openApp(app);
  await page.evaluate(() => posExplain("N/V"));
  await page.waitForTimeout(200);
  assert.equal(await page.textContent("#dlgt"), "N/V · Noun or Action verb");
  assert.match(await page.textContent("#dlgb"), /^N: .*\n[\s\S]*V: /);
  // a label the legend doesn't know (from someone's own deck) does nothing
  await page.click("#dlgo");
  await page.evaluate(() => posExplain("constructor"));
  await page.waitForTimeout(200);
  assert.ok(!(await page.isVisible("#dlg")));
  assert.deepEqual(errors, []);
});

test("the new-word intro card shows the label too", async () => {
  const { page, errors } = await fresh({ si: "1", names: "n" });
  await upgraded(page);
  await startSession(page, "p");
  assert.equal(await page.evaluate(() => !!cur.intro), true);
  assert.equal(await page.textContent("#qx .en .pos"), "Name");
  assert.deepEqual(errors, []);
});

test("People's names: last in their lesson unless changed; learn keeps the book's order; skip leaves them out", async () => {
  const people = ["陳月美", "李明華", "王開文"];
  const a = await fresh({ nn: "40", names: "n" });
  await upgraded(a.page);
  await startSession(a.page, "p");
  assert.deepEqual((await sessionWords(a.page)).slice(0, 3), people, "learn: in book order");
  assert.deepEqual(a.errors, []);

  const b = await fresh();
  await upgraded(b.page);
  await startAll(b.page, "p");
  const lastWords = await sessionWords(b.page);
  const first = cards.filter((x) => x.g === cards[0].g).length;
  assert.deepEqual(lastWords.slice(first - 3, first), people, "nothing picked: after their lesson's other new words, before the next lesson");
  assert.equal(lastWords.length, cards.length);
  // each lesson keeps its own names; what is picked changes the order only, never a card's saved progress
  const two = await b.page.evaluate(async () => {
    const list = [["B1L01", 1], ["B1L01"], ["B1L02", 1], ["B1L02"]].map(([g, nm], i) => ({ i, c: { g, nm } }));
    const before = JSON.stringify(await dbGet("prog", "d1"));
    const out = ["l", "n"].map((v) => {
      LS.set("names", v);
      return namesLast(list).map((x) => x.i);
    });
    return { out, same: before === JSON.stringify(await dbGet("prog", "d1")) };
  });
  assert.deepEqual(two, { out: [[1, 0, 3, 2], [0, 1, 2, 3]], same: true });

  const c = await fresh({ names: "s" });
  await upgraded(c.page);
  await startAll(c.page, "p");
  const skipped = await sessionWords(c.page);
  assert.ok(people.every((h) => !skipped.includes(h)), "skip: no people's names");
  assert.ok(skipped.includes("臺灣（＝台灣）") && skipped.includes("日本"), "places are still learned");
  // the book page's counts leave the skipped names out too
  assert.equal(await c.page.evaluate(() => stats(deck, prog, "p").tot), cards.length - people.length);
  assert.deepEqual([b.errors, c.errors], [[], []]);
});

test("a person's name is never asked from its English alone", async () => {
  // typing hanzi with only the English shown ("a woman from Vietnam" fits more than one person)
  const { page, errors } = await fresh({ sb: "0" });
  await upgraded(page);
  await startAll(page, "h");
  const words = await sessionWords(page);
  assert.ok(!words.includes("陳月美"), "left out when only the English is shown");
  assert.ok(words.includes("臺灣（＝台灣）"), "places are asked as usual");
  // with the pinyin shown as well, it's fine
  await page.evaluate(() => {
    localStorage.setItem("sb", "1");
    $("sb").checked = true;
  });
  await startAll(page, "h");
  assert.ok((await sessionWords(page)).includes("陳月美"), "asked when the pinyin is shown too");
  assert.deepEqual(errors, []);
});

test("typing the English for a person: their name in pinyin or just “name” counts as right", async () => {
  const { page, errors } = await fresh({ names: "n" });
  await upgraded(page);
  await startSession(page, "e");
  assert.equal(await page.evaluate(() => cur.c.h), "陳月美");
  await answer(page, "Chen Yuemei");
  assert.match(await page.getAttribute("#fb", "class"), /\bok\b/);
  const r = await page.evaluate(() => ({
    name: gradeField("e", "name", cur.c),
    desc: gradeField("e", "a woman from Vietnam", cur.c),
    other: gradeField("e", "Li Minghua", cur.c),
    notAPerson: gradeField("e", "name", deck.cards.find((k) => k.h === "臺灣（＝台灣）")),
  }));
  assert.deepEqual(r, { name: "ok", desc: "ok", other: "bad", notAPerson: "bad" });
  assert.deepEqual(errors, []);
});

test("importing a deck reads its part of speech field and fills in people's names", async () => {
  const { page, errors } = await openApp(app);
  const tsv = [
    "陳月美\tchén yuè měi\ta woman from Vietnam\t",
    "好喝\thǎo hē\tto be tasty (drinks)\tVs",
    "書\tshū\tbook\t N ",
    "自己的詞\tzì jǐ\tmy own word\t<b>ABCDEFGHIJKLMNOPQRST</b>",
  ].join("\n");
  await page.evaluate(() => {
    OWN_DECKS = true;
    $("new").click();
  });
  await page.setInputFiles("#file", { name: "Mine.tsv", mimeType: "text/tab-separated-values", buffer: Buffer.from(tsv) });
  await page.waitForTimeout(300);
  await page.selectOption("#fps", "3");
  await page.click("#save");
  await until(page, async () => (await dbAll("decks")).length === 1);
  const d = await page.evaluate(async () => (await dbAll("decks"))[0]);
  assert.equal(d.mv, await page.evaluate(() => META_V));
  const by = Object.fromEntries(d.cards.map((k) => [k.h, k]));
  assert.equal(by["好喝"].ps, "Vs");
  assert.equal(by["書"].ps, "N", "spaces trimmed");
  assert.equal(by["自己的詞"].ps, "ABCDEFGHIJKLMNOP", "plain text, at most 16 characters");
  assert.equal(by["陳月美"].ps, "Name", "no label in the file: from the books' data");
  assert.equal(by["陳月美"].nm, 1);
  assert.deepEqual(errors, []);
});

test("the books' own mistakes are corrected on the card; its progress, note and key stay, and answers match the new text", async () => {
  const wrong = [
    { h: "星期 + number", p: "xīng qī + n u m b e r", e: "week", x: "我星期三要去圖書館借書。", xe: "I need to go to the library to borrow books on Wednesday.", xp: "wǒ xīng qī sān yào qù tú shū guǎn jiè shū 。", g: "B1L09" },
    { h: "游艇", p: "yóu tǐng", e: "yacht", x: "", g: "B6L01" },
    { h: "教部（＝教育部）", p: "jiāo bù （ ＝ jiāo yù bù ）", e: "Ministry of Education", x: "", g: "B6L01" },
    { h: "強制", p: "qiǎng zhì", e: "by force into, coerced into", x: "", g: "B5L07" },
  ];
  const deck4 = [...wrong, ...cards.slice(0, 6)];
  const old = deck4.map((k) => k.h + "|" + k.p + "|" + k.e);
  const rec = (n) => ({ b: 2, d: Date.now() + 9e8, s: n, r: n, w: 0, t: 1700000000000 });
  const prog = { c: { 0: rec(3), 1: rec(4), 2: rec(5), 3: rec(6) }, m: { p: { 0: rec(7), 2: rec(8) } }, u: { 1: { t: "boat", at: 5 } } };
  const { page, errors } = await openApp(app);
  await seed(page, { cards: deck4, prog, local: { si: "0", aa: "0" } });
  await upgraded(page);
  const got = await page.evaluate(async () => {
    const d = await dbGet("decks", "d1");
    return { cards: d.cards.slice(0, 4), keys: d.cards.map((k) => kk(k)), prog: await dbGet("prog", "d1"), file: await buildExport() };
  });
  assert.deepEqual(got.cards.map((k) => [k.h, k.p, k.e]), [
    ["星期 + number", "xīng qí + number", "week"], ["遊艇", "yóu tǐng", "yacht"],
    ["教部（＝教育部）", "jiào bù （ ＝ jiào yù bù ）", "Ministry of Education"], ["強制", "qiǎng zhì", "by force, coerced"]]);
  assert.match(got.cards[0].xp, /^wǒ xīng qí sān /);
  assert.deepEqual(got.keys, old, "every key is still the deck file's: sync and backups find the same card");
  assert.deepEqual(got.prog.c, prog.c);
  assert.deepEqual(got.prog.m, prog.m);
  assert.deepEqual(got.prog.u, prog.u);
  assert.equal(got.file.decks[0].c[old[1]].s, 4, "a backup keeps the old key");
  const grades = await page.evaluate(async () => {
    const c = (await dbGet("decks", "d1")).cards;
    return [gradeField("p", "xīngqí number", c[0]), gradeField("p", "xīngqī number", c[0]), gradeField("h", "遊艇", c[1]), gradeField("p", "jiàobù", c[2]), gradeField("p", "jiao4 bu4", c[2]), gradeField("p", "jiāobù", c[2]), gradeField("e", "by force", c[3])];
  });
  assert.deepEqual(grades, ["ok", "bad", "ok", "ok", "ok", "bad", "ok"]);
  // correcting again changes nothing
  const again = await page.evaluate(async () => {
    const d = await dbGet("decks", "d1");
    const was = JSON.stringify(d.cards);
    deckMetaApply(d, await deckMetaGet());
    return JSON.stringify(d.cards) === was;
  });
  assert.ok(again);
  assert.deepEqual(errors, []);

  // the backup restored on a device that has the book, and on one that doesn't
  for (const has of [true, false]) {
    const b = await openApp(app);
    if (has) {
      await seed(b.page, { cards: deck4 });
      await upgraded(b.page);
    }
    const r = await b.page.evaluate(async (file) => {
      await importProgress(file);
      await deckMetaAll();
      const d = (await dbAll("decks"))[0];
      const p = await dbGet("prog", d.id);
      return { n: (await dbAll("decks")).length, h: d.cards[1].h, key: kk(d.cards[1]), s: [0, 1, 2, 3].map((i) => p.c[i].s), note: p.u[1].t };
    }, got.file);
    assert.deepEqual(r, { n: 1, h: "遊艇", key: old[1], s: [3, 4, 5, 6], note: "boat" });
    assert.deepEqual(b.errors, []);
  }
});

test("numbers are back in the example sentences' pinyin, on a book already corrected once too, and typed answers match", async () => {
  const meta = JSON.parse(await readFile(join(ROOT, "data", "deck-meta.json"), "utf8"));
  const long = Object.values(meta.fix).flatMap((f) => (f.xp || []).filter(([a]) => a.length > 20));
  assert.ok(long.length > 90);
  const tower = { h: "台北101", p: "tái běi 1 1", e: "Taipei 101, the tallest building in Taiwan. It was also the tallest building in the world from 2004 to 2010.", x: "台北101是台灣最高的建築，從2004年到2010年曾是世界第一高樓。", g: "B2L02" };
  const raw = "tái běi 1 1 shì tái wān zuì gāo de jiàn zhù ， cóng 2 4 nián dào 2 1 nián céng shì shì jiè dì yì gāo lóu 。";
  const { page, errors } = await openApp(app);
  for (const xp of [raw, raw.replace("1 1 shì", "101 shì")]) {
    await seed(page, { cards: [{ ...tower, xp }, ...cards.slice(0, 5)] });
    await upgraded(page);
    assert.equal((await deckCard(page, "台北101")).xp, "tái běi 101 shì tái wān zuì gāo de jiàn zhú ， cóng 2004 nián dào 2010 nián céng shì shì jiè dì yì gāo lóu 。");
  }
  const bad = await page.evaluate((all) => all.flatMap(([, p]) => {
    const c = { h: "", p, e: "" };
    const plain = p.normalize("NFD").replace(/[\u0300\u0301\u0304\u030c]/g, "").normalize("NFC");
    return gradeField("p", p, c) === "ok" && gradeField("p", p.replace(/ /g, " ").replace(/ ，/g, ","), c) === "ok" && gradeField("p", plain, c) !== "ok" ? [] : [p];
  }), long);
  assert.deepEqual(bad, [], "the right pinyin is right, without its tones it isn't");
  assert.deepEqual(errors, []);
});

test("wrong readings in the example sentences are corrected, only where they are wrong; the right answer is marked right", async () => {
  const list = JSON.parse(await readFile(join(ROOT, "scripts", "deck-readings.json"), "utf8"));
  assert.ok(Object.keys(list).length > 700);
  assert.ok(Object.values(list).flat().every(([k, was, now]) => Number.isInteger(k) && was !== now), "each one changes something");
  const garbage = { h: "丟", p: "diū", e: "to throw, to throw away (garbage)", x: "請將垃圾丟入垃圾桶裡。", xe: "Please throw the garbage in the bin.", xp: "qǐng jiāng lā jī diū rù lā jī tǒng lǐ 。", g: "B2L07" };
  const chase = { h: "追", p: "zhuī", e: "to run after, to chase", x: "小狗追著三隻蝴蝶在花園裡跑。", xe: "", xp: "xiǎo gǒu zhuī zhe sān zhǐ hú dié zài huā yuán lǐ pǎo 。", g: "B2L05" };
  const { page, errors } = await openApp(app);
  await seed(page, { cards: [garbage, chase, ...cards.slice(0, 5)] });
  await upgraded(page);
  const got = await page.evaluate(async () => {
    const [a, b] = (await dbGet("decks", "d1")).cards;
    return [a.xp, b.xp, gradeField("p", "xiǎo gǒu zhuī zhe sān zhī hú dié zài huā yuán lǐ pǎo", sCard(b))];
  });
  assert.deepEqual(got, ["qǐng jiāng lè sè diū rù lè sè tǒng lǐ 。", "xiǎo gǒu zhuī zhe sān zhī hú dié zài huā yuán lǐ pǎo 。", "ok"]);
  assert.deepEqual(errors, []);
});
