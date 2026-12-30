/* Measure word drill: the pairing list matches the books, which words a drill uses, the choices offered, and a whole
   drill from start to the end screen. */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { serveApp, openApp, closeBrowser, fixture, seed, ROOT } from "./helpers/app.mjs";

let app;
before(async () => {
  app = await serveApp();
});
after(async () => {
  await closeBrowser();
  await app.close();
});

const card = (h, p, e, ps, g) => ({ h, p, e, ps, g, x: "", xe: "", xp: "", a: "" });
/* a small Book 1: four measure words and nouns that go with them, over three lessons */
const BOOK1 = [
  card("本", "běn", "measure word for books", "M", "B1L01"),
  card("書", "shū", "book", "N", "B1L01"),
  card("喝", "hē", "to drink", "V", "B1L01"),
  card("杯", "bēi", "cup", "M", "B1L02"),
  card("茶", "chá", "tea", "N", "B1L02"),
  card("咖啡", "kā fēi", "coffee", "N", "B1L02"),
  card("個", "ge", "general measure word", "M", "B1L03"),
  card("位", "wèi", "measure word for people (polite form)", "M", "B1L03"),
  card("朋友", "péng yǒu", "friend", "N", "B1L03"),
  card("人", "rén", "person", "N", "B1L03"),
  card("張", "zhāng", "measure word for flat objects", "M", "B1L03"),
  card("照片", "zhào piàn", "photo", "N", "B1L03"),
];
/* a later book on the same device */
const BOOK2 = [
  card("件", "jiàn", "measure word for clothing", "M", "B2L01"),
  card("衣服", "yī fú", "clothes", "N", "B2L01"),
];

async function book(local = {}) {
  const o = await openApp(app);
  await seed(o.page, { cards: BOOK1, local: { si: "0", aa: "0", ...local } });
  return o;
}
const openD = async (page, id = "d1") => {
  await page.evaluate((id) => openDeck(id), id);
  await page.waitForTimeout(250);
};
/* the button sits in the closed Practice modes list */
const drill = async (page) => {
  await page.evaluate(() => $("pmw").click());
  await page.waitForTimeout(300);
};
/* the question on screen: its noun, the right choice and every choice */
const shown = (page) => page.evaluate(() => ({ noun: mw.cur.noun.h, right: mw.cur.m.h, opts: mw.opts.map((o) => o.m.h), left: mw.qs.length - mw.k }));

test("the pairing list matches the books: every noun is a book word, every line has a measure word from the books", async () => {
  const meta = JSON.parse(await readFile(join(ROOT, "data", "deck-meta.json"), "utf8"));
  const bare = (h) => h.replace(/（[^）]*）|\([^)]*\)/g, "").replace(/[^㐀-鿿]/g, "");
  const words = new Set(Object.keys(meta.ps).map((k) => bare(k.split("|")[0])));
  const ms = new Set(Object.entries(meta.ps).filter(([, v]) => v.split("/").includes("M")).map(([k]) => bare(k.split("|")[0])));
  const { page, errors } = await openApp(app);
  const table = await page.evaluate(() => [...MW_FOR].map(([n, fit]) => [n, fit]));
  assert.ok(table.length > 150, "a good share of the books' nouns");
  const missing = table.filter(([n]) => !words.has(n)).map(([n]) => n);
  assert.deepEqual(missing, [], "nouns that aren't in the books");
  const noM = table.filter(([, fit]) => !fit.some((m) => ms.has(m))).map(([n]) => n);
  assert.deepEqual(noM, [], "nouns with no measure word from the books");
  /* every measure word from the books that counts things is drilled */
  for (const m of ["本", "杯", "張", "個", "位", "件", "條", "隻", "家", "輛", "雙", "把", "支", "座", "部", "間", "份", "碗", "塊"]) {
    assert.ok(table.some(([, fit]) => fit.includes(m)), m + " has nouns");
  }
  assert.deepEqual(errors, []);
});

test("一 is yí before a 4th tone and yì before the others, and the phrase has its pinyin", async () => {
  const { page } = await openApp(app);
  const r = await page.evaluate(() => [
    mwYi({ h: "個", p: "ge" }),
    mwYi({ h: "位", p: "wèi" }),
    mwYi({ h: "本", p: "běn" }),
    mwYi({ h: "杯", p: "bēi" }),
    mwYi({ h: "條", p: "tiáo" }),
    mwPhrase({ h: "本", p: "běn" }, { h: "書", p: "shū" }),
  ]);
  assert.deepEqual(r, ["yí", "yí", "yì", "yì", "yì", { h: "一本書", p: "yì běn shū" }]);
});

test("the drill is offered only for a book with measure words", async () => {
  const { page, errors } = await book();
  await openD(page);
  assert.equal(await page.evaluate(() => $("pmw").classList.contains("hid")), false, "shown for a book with measure words");
  await seed(page, { cards: await fixture("cards.json"), local: { si: "0" } });
  await openD(page);
  assert.equal(await page.evaluate(() => $("pmw").classList.contains("hid")), true, "hidden for a book without");
  assert.deepEqual(errors, []);
});

test("a drill asks each noun once, offers only choices that don't fit, and ends on the end screen", async () => {
  const { page, errors } = await book();
  await openD(page);
  await drill(page);
  assert.equal(await page.evaluate(() => cur_()), "mw");
  const asked = [];
  let wrongOnce = false;
  for (let k = 0; k < 20; k++) {
    const q = await shown(page);
    asked.push(q.noun);
    assert.ok(q.opts.includes(q.right), "the right one is a choice");
    assert.equal(new Set(q.opts).size, q.opts.length, "no choice twice");
    assert.equal(q.opts.length, 4, "four choices: the book has five measure words");
    const fit = await page.evaluate((n) => MW_FOR.get(n), q.noun);
    assert.deepEqual(q.opts.filter((m) => fit.includes(m)), [q.right], "only one choice fits (位 isn't a wrong choice for 朋友)");
    assert.equal(await page.innerText("#mwp"), "一＿" + q.noun);
    /* answer wrong once (by key), right otherwise (by tap) */
    if (!wrongOnce) {
      wrongOnce = true;
      const i = q.opts.findIndex((m) => m !== q.right);
      await page.keyboard.press(String(i + 1));
      /* the measure word missed comes first in the next drill (a right answer later takes it off again) */
      assert.equal((await page.evaluate(() => mwMissGet()))[q.right], 1);
    } else {
      await page.click(`#mwo button:nth-child(${q.opts.indexOf(q.right) + 1})`);
    }
    await page.waitForTimeout(80);
    assert.equal(await page.evaluate(() => $("mwo").querySelectorAll("button.ok").length), 1, "the right one is marked");
    assert.equal(await page.evaluate(() => $("mwo").querySelectorAll("button.ok > .ls-sg").length), 1, "with a tick");
    assert.equal(await page.evaluate(() => $("mwfb").querySelectorAll(":scope > .ik").length), 1, "and a lesson’s stamp on the answer");
    assert.match(await page.innerText("#mwfb"), /一/);
    if (q.left === 1) {
      break;
    }
    await page.keyboard.press("Enter");
    await page.waitForTimeout(80);
  }
  assert.deepEqual([...asked].sort(), ["人", "咖啡", "書", "朋友", "照片", "茶"].sort(), "every noun, once");
  await page.click("#mwnext");
  await page.waitForTimeout(400);
  assert.equal(await page.evaluate(() => cur_()), "ls");
  assert.match(await page.innerText("#lsm"), /Measure words done[\s\S]*5 of 6 right\s+1 to look at again/);
  assert.equal(await page.locator("#lsm .ls-mr").count(), 1);
  assert.deepEqual([await page.innerText("#lsnx"), await page.innerText("#lsq")], ["Back to book", "Again"]);
  const log = await page.evaluate(async () => await dbGet("log", today()));
  assert.equal(log.n, 6);
  assert.equal(log.ok, 5);
  assert.deepEqual(errors, []);
});

test("the answer shows the phrase, what the measure word is for, and the others that fit too", async () => {
  const { page, errors } = await book();
  await openD(page);
  await drill(page);
  /* find the 朋友 question: 個 and 位 both fit */
  await page.evaluate(() => {
    mw.qs.sort((a, b) => (b.noun.h === "朋友") - (a.noun.h === "朋友"));
    mwNext();
  });
  const q = await shown(page);
  assert.equal(q.noun, "朋友");
  await page.click(`#mwo button:nth-child(${q.opts.indexOf(q.right) + 1})`);
  await page.waitForTimeout(80);
  const t = await page.innerText("#mwfb");
  assert.match(t, /Right!/);
  const other = q.right === "個" ? "位" : "個";
  assert.match(t, new RegExp("Also right: 一" + other + "朋友"));
  assert.match(t, q.right === "個" ? /general measure word/ : /people \(polite form\)/);
  assert.deepEqual(errors, []);
});

test("only the lessons picked and those before them; a later book's words aren't used, an earlier book's are", async () => {
  const { page, errors } = await book();
  await page.evaluate(async (c) => dbPut("decks", { id: "d2", name: "ACICC_Book2", cards: c }), BOOK2);
  await openD(page);
  /* lesson 1 only: one question (一＿書), the wrong choices from the rest of the book */
  await page.evaluate(() => {
    $("lf").value = "B1L01";
    $("lt").value = "B1L01";
    calcLR();
  });
  await drill(page);
  const q = await shown(page);
  assert.equal(q.noun, "書");
  assert.equal(q.left, 1);
  /* Book 2 is later: its measure words aren't asked (they can still be a wrong choice, like the rest of Book 1) */
  assert.deepEqual(await page.evaluate(() => mw.pool.ms.map((m) => m.h)), ["本"]);
  assert.deepEqual(await page.evaluate(() => mw.pool.other.map((m) => m.h).sort()), ["件", "位", "個", "張", "杯"].sort());
  await page.click("#mwq");
  await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => cur_()), "dk", "the X goes back to the book");
  /* Book 2 has a single measure word of its own, and Book 1's come with it */
  await openD(page, "d2");
  await drill(page);
  const nouns = await page.evaluate(() => mw.qs.map((q) => q.noun.h).sort());
  assert.deepEqual(nouns, ["人", "咖啡", "書", "朋友", "照片", "茶", "衣服"].sort());
  assert.deepEqual(errors, []);
});

test("a lesson with no measure words says so instead of starting", async () => {
  const { page, errors } = await openApp(app);
  await seed(page, { cards: [card("喝", "hē", "to drink", "V", "B1L01"), card("本", "běn", "measure word for books", "M", "B1L02"), card("書", "shū", "book", "N", "B1L02"), card("杯", "bēi", "cup", "M", "B1L02")], local: { si: "0" } });
  await openD(page);
  await page.evaluate(() => {
    $("lf").value = "B1L01";
    $("lt").value = "B1L01";
    calcLR();
  });
  await drill(page);
  assert.equal(await page.evaluate(() => cur_()), "dk");
  assert.match(await page.innerText("#dlg"), /No measure words yet/);
  assert.deepEqual(errors, []);
});

test("Back on Android ends the drill and returns to the book", async () => {
  const { page, errors } = await book();
  await openD(page);
  await drill(page);
  assert.equal(await page.evaluate(() => appBack()), true);
  await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => cur_()), "dk");
  assert.deepEqual(errors, []);
});

test("a noun's meaning comes from its noun card, not a verb card with the same hanzi (工作 is a job here)", async () => {
  const { page, errors } = await openApp(app);
  await seed(page, { cards: [card("份", "fèn", "measure word for job", "M", "B1L12"), card("本", "běn", "measure word for books", "M", "B1L12"), card("工作", "gōng zuò", "to work", "Vi", "B1L12"), card("工作", "gōng zuò", "job, work", "N", "B1L12")], local: { si: "0" } });
  await openD(page);
  await drill(page);
  assert.equal(await page.innerText("#mwp"), "一＿工作");
  assert.match(await page.innerText("#mwn"), /job, work/);
  assert.deepEqual(errors, []);
});
