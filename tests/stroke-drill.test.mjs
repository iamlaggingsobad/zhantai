/* Writing (stroke mode): a learned word is watched, traced, then written from memory; once written, from memory only. It uses the
   real hanzi-writer with small made-up stroke data (one straight stroke per character), so a mouse drag draws it. */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { serveApp, openApp, closeBrowser, seed } from "./helpers/app.mjs";

let app;
before(async () => {
  app = await serveApp();
});
after(async () => {
  await closeBrowser();
  await app.close();
});

const cards = [
  { h: "一", p: "yī", e: "one", g: "B1L01" },
  { h: "一丁", p: "yī dīng", e: "a little", g: "B1L01" },
  { h: "人", p: "rén", e: "person", g: "B1L01" },
  { h: "大", p: "dà", e: "big", g: "B1L01" },
  { h: "丁", p: "dīng", e: "a name", g: "B1L01", nm: 1 },
];
const STROKE = { strokes: ["M 100 430 L 924 430 L 924 470 L 100 470 Z"], medians: [[[100, 450], [520, 450], [924, 450]]], radStrokes: [] };
const rec = { b: 2, d: Date.now() + 5 * 864e5, s: 2, r: 2, w: 0, t: 1 };

/** the writing drill, with these cards (by index) learned and these characters having stroke data */
async function writing({ learned = [0], chars = ["一", "丁", "人"], local = {}, start = true, ...opts } = {}) {
  const o = await openApp(app, opts);
  await seed(o.page, { cards, prog: { m: { h: Object.fromEntries(learned.map((i) => [i, rec])) } }, local: { si: "0", ...local } });
  await o.page.evaluate(async ([chars, data]) => {
    for (const ch of chars) {
      await dbPut("media", { id: "d1|hw|" + ch, d: new TextEncoder().encode(JSON.stringify(data)), t: "application/json" });
    }
    await openDeck("d1");
  }, [chars, STROKE]);
  if (start) {
    await o.page.evaluate(() => skStart());
  }
  return o;
}
const at = (page, step, n = 0) => page.waitForFunction(([step, n]) => sk?.step === step && sk.n === n && !!document.querySelector("#skpad svg"), [step, n]);
/** draws across the pad: the right stroke, or one far too low */
async function draw(page, low = false) {
  const b = await page.locator("#skpad").boundingBox();
  const y = b.y + b.height * (low ? .9 : .44);
  await page.mouse.move(b.x + b.width * (low ? .8 : .16), y);
  await page.mouse.down();
  for (let k = 1; k <= 10; k++) {
    await page.mouse.move(b.x + b.width * (low ? .8 - .01 * k : .16 + .068 * k), y - (low ? b.height * .07 * k : 0));
  }
  await page.mouse.up();
}
const known = (page) => page.evaluate(() => Object.keys(skKnown()));
const ended = (page) => page.waitForFunction(() => /Writing done/.test($("lsm").textContent));
const kept = (page) => page.evaluate(async () => JSON.stringify([(await dbGet("prog", "d1")).m, await dbAll("revs")]));

test("a new character: watch, trace, then memory. It counts for the day, and no review moves", async () => {
  const { page, errors } = await writing();
  const before = await kept(page);
  await at(page, "watch");
  assert.match(await page.innerText("#skask"), /one[\s\S]*yī/);
  assert.ok(!(await page.innerText("#skask")).includes("一"), "the character isn't given away in text");
  await at(page, "trace");
  await draw(page);
  await at(page, "mem");
  await draw(page);
  await ended(page);
  assert.match(await page.innerText("#lsm"), /1 of 1 right/);
  assert.deepEqual(await known(page), ["一"]);
  assert.equal(await kept(page), before, "cards and the review log are as they were");
  assert.deepEqual(await page.evaluate(async () => (({ n, ok }) => [n, ok])(await dbGet("log", today()))), [1, 1]);
  await page.getByRole("button", { name: "Again" }).click();
  await at(page, "mem");
  assert.equal(await page.innerText("#skst"), "Memory", "the second time only from memory");
  assert.deepEqual(errors, []);
});

test("a character written before is asked from memory only; three misses show the stroke, and it is traced again next time", async () => {
  const { page, errors } = await writing({ local: { skOk: '{"一":20000}' } });
  await at(page, "mem");
  assert.equal(await page.innerText("#skst"), "Memory");
  for (let i = 0; i < 3; i++) {
    await draw(page, true);
    await page.waitForFunction((i) => /Not quite|Follow/.test(document.getElementById("skm").textContent) && (i < 2 || /Follow/.test(document.getElementById("skm").textContent)), i);
  }
  assert.match(await page.innerText("#skm"), /Follow the green stroke/);
  await draw(page);
  await ended(page);
  assert.match(await page.innerText("#lsm"), /0 of 1 right\s+1 to look at again/);
  assert.deepEqual(await known(page), []);
  assert.deepEqual(errors, []);
});

test("a hint is help too; a word of two characters keeps what is known of each", async () => {
  const { page, errors } = await writing({ learned: [1], local: { skOk: '{"一":20000,"丁":20000}' } });
  await at(page, "mem", 0);
  await draw(page);
  await at(page, "mem", 1);
  assert.equal(await page.innerText("#skc"), "一", "the one written shows, the next is an empty square");
  await page.click("#skh");
  await draw(page);
  await ended(page);
  assert.match(await page.innerText("#lsm"), /0 of 1 right/);
  assert.deepEqual(await known(page), ["一"]);
  assert.deepEqual(errors, []);
});

test("only learned words with stroke data are asked, and a skipped one counts for nothing", async () => {
  const { page, errors } = await writing({ learned: [0, 3, 4], local: { skOk: '{"一":20000}' } });
  await at(page, "mem");
  assert.deepEqual(await page.evaluate(() => sk.qs.map((q) => q.c.h)), ["一"], "大 has no strokes, 人 isn't learned, 丁 is a name here");
  await page.click("#sksk");
  await ended(page);
  assert.match(await page.innerText("#lsm"), /1 word skipped/);
  assert.equal(await page.evaluate(async () => (await dbGet("log", today()))?.n || 0), 0);
  assert.deepEqual(await known(page), ["一"]);
  assert.deepEqual(errors, []);
});

test("ten words at most, and written ones come back among the new", async () => {
  const { page } = await writing({ start: false });
  const r = await page.evaluate(() => {
    const word = (h) => ({ c: { h }, i: 0, chars: [h] });
    LS.set("skOk", JSON.stringify(Object.fromEntries([..."甲乙丙丁戊"].map((ch, i) => [ch, 100 + i]))));
    const got = skPick([..."甲乙丙丁戊", ..."子丑寅卯辰巳午未申酉"].map(word)).map((x) => x.chars[0]);
    return [got.length, [..."甲乙丙丁戊"].filter((ch) => got.includes(ch)).join("")];
  });
  assert.deepEqual(r, [10, "甲乙丙"], "the three written longest ago");
});

test("nothing learned, or a book without strokes: it says so", async () => {
  for (const [o, says] of [[{ learned: [] }, /No words to write yet/], [{ chars: [] }, /No stroke data/]]) {
    const { page, context, errors } = await writing(o);
    await page.waitForFunction(() => !$("dlg").classList.contains("hid"));
    assert.match(await page.innerText("#dlg"), says);
    assert.deepEqual(errors, []);
    await context.close();
  }
});

test("Escape and × leave for the book; less motion skips the watching", async () => {
  const { page, errors } = await writing({ reducedMotion: "reduce" });
  await at(page, "trace");
  assert.equal(await page.innerText("#skst"), "Trace\nMemory");
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => cur_() === "dk" && !sk);
  await page.evaluate(() => skStart());
  await at(page, "trace");
  await page.click("#skq");
  await page.waitForFunction(() => cur_() === "dk" && !sk);
  assert.deepEqual(errors, []);
});

test("everything is on the screen at once and nothing overlaps, on phones and a computer", async () => {
  const { page, errors } = await writing({ learned: [1], viewport: { width: 360, height: 640 } });
  for (const [width, height] of [[360, 640], [390, 664], [390, 720], [412, 839], [430, 932], [1024, 768], [1280, 800], [1440, 900]]) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => $("skq").click());
    await page.evaluate(() => openDeck("d1"));
    await page.evaluate(() => skStart());
    await page.waitForFunction(() => !!sk && !!document.querySelector("#skpad svg"));
    await page.waitForTimeout(400);
    const r = await page.evaluate(() => {
      const box = (x) => document.getElementById(x).getBoundingClientRect();
      const order = ["skc", "skst", "skpad", "skm", "skh"].map(box);
      return {
        over: $("skask").scrollHeight - $("skask").clientHeight,
        order: order.every((b, i) => !i || b.top >= order[i - 1].bottom - 1) && order[0].top >= document.querySelector("#skask .wp-s").getBoundingClientRect().bottom,
        end: box("skh").bottom <= innerHeight,
        tall: ["skh", "sksk"].every((x) => box(x).height >= 44),
        pad: box("skpad").width >= 200,
      };
    });
    assert.deepEqual({ ...r, over: r.over <= 1 }, { over: true, order: true, end: true, tall: true, pad: true }, `${width} x ${height}: ${JSON.stringify(r)}`);
  }
  assert.deepEqual(errors, []);
});

test("a backup file keeps what was written by hand; the later writing wins, and nonsense is left out", async () => {
  const { page, errors } = await writing({ start: false, local: { skOk: '{"一":1790000000000,"人":-1790000000000}' } });
  const r = await page.evaluate(async () => {
    const file = JSON.parse(JSON.stringify(await buildExport()));
    LS.set("skOk", JSON.stringify({ 人: 1790000000009 }));
    file.lessons.wrote = { ...file.lessons.wrote, abc: 5, "<": 7, 大: "x", 丁: Date.now() + 1e9 };
    await importProgress(file);
    return skGot();
  });
  assert.deepEqual(r, { 人: 1790000000009, 一: 1790000000000 });
  assert.deepEqual(errors, []);
});

test("any words, none learned: written all the same, and no card is made", async () => {
  const { page, context, errors } = await writing({ learned: [], start: false });
  const before = await kept(page);
  await page.evaluate(() => skStart([0, 2, 4]));
  await at(page, "watch");
  assert.deepEqual(await page.evaluate(() => sk.qs.map((x) => x.c.h).sort()), ["一", "人"], "a name is left out");
  assert.doesNotMatch(await page.innerText("#skask"), /you have learned/);
  await page.evaluate(() => { skDone(false); skDone(false); });
  await ended(page);
  assert.equal(await kept(page), before);
  assert.deepEqual(errors, []);
  await context.close();
});
