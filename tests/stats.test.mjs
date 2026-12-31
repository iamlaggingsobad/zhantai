/* All stats behind the flame, and the trickiest words (src/all-stats.ts). */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { serveApp, openApp, closeBrowser, fixture, seed } from "./helpers/app.mjs";

const DAY = 864e5;
const key = (ago) => new Date(Date.now() - ago * DAY).toLocaleDateString("sv");
const rec = (x = {}) => ({ b: 1, d: Date.now() + 2 * DAY, s: 6, r: 3, w: 0, t: Date.now() - DAY, ...x });
let app, cards;
before(async () => {
  app = await serveApp();
  cards = (await fixture("cards.json")).map((c, i) => ({ ...c, a: i + ".mp3" }));
});
after(async () => {
  await closeBrowser();
  await app.close();
});
/** Home with days answered ([days ago, answers]) and a review log: mode, right, how many, days ago */
async function open({ logs = [], revs = [], h = {}, local = {}, ...o } = {}) {
  const x = await openApp(app, o);
  await seed(x.page, { cards, prog: { m: { h } }, logs: logs.map(([ago, n]) => ({ id: key(ago), n, ok: n })), local: { ob: "1", tipx: "1", ap: "0", ask4: "1", mins: "20", stampsInit: "1", stamps: "{}", ...local } });
  await x.page.evaluate(async (revs) => {
    let n = 0;
    for (const [mode, g, many, ago] of revs) {
      for (let i = 0; i < many; i++) {
        await revPut({ id: "r" + n++, deck: "d", card: "c", mode, t: sod() - ago * 864e5 + 36e6 + n, g, v: 0, el: 0, iv: 1, q: 0, ms: 30000 });
      }
    }
    await home();
  }, revs);
  await x.page.waitForSelector("#gset:not(.hid)");
  return x;
}
const stats = async (page) => {
  await page.click("#gset");
  await page.waitForSelector("#sta:not(.hid)");
};
const text = (page, q) => page.$$eval(q, (l) => l.map((e) => e.textContent));

test("the flame opens All stats: a week of minutes with a line at the day's minutes, a free day said; back returns", async () => {
  // four days, a free one, then two more; the second is all lesson answers, so its time is worked out
  const { page, context, errors } = await open({ logs: [[0, 20], [1, 25], [2, 40], [3, 4], [5, 10], [6, 10]], revs: [["e", 4, 20, 0], ["l", 4, 40, 2]] });
  assert.equal(await page.textContent("#tdstk"), "6");
  assert.equal(await page.evaluate(() => $("gset").classList.contains("full")), true, "today counts, so the flame is filled");
  await stats(page);
  assert.equal(await page.textContent("#stad"), "6 days");
  assert.equal((await text(page, ".sa-w h2"))[0], "Last 7 days");
  assert.deepEqual(await text(page, ".sa-p em"), ["4", "4", "–", "2", "20", "10", "10"]);
  assert.equal(await page.textContent(".sa-n"), "About 50 min on 6 days");
  assert.equal(await page.textContent(".sa-l"), "20");
  const free = new Date(Date.now() - 4 * DAY).toLocaleDateString("en", { weekday: "long" });
  assert.equal(await page.textContent(".sa-w .sa-s"), `The line is your 20 minutes. ${free} was a free day, so your streak goes on.`);
  assert.equal((await text(page, ".sa-d small")).at(-1), "Today");
  assert.equal(await page.evaluate(() => document.querySelector('#tabs [aria-current="page"]').id), "tbhome");
  assert.equal(await page.evaluate(() => appBack()), true);
  assert.equal(await page.evaluate(() => cur_()), "home");
  // from another tab, back to that tab
  await page.evaluate(() => home("trip"));
  await stats(page);
  await page.click("#stab");
  assert.equal(await page.evaluate(() => cur_()), "trip");
  assert.deepEqual(errors, []);
  await context.close();
});

test("All stats: each skill from the last 30 days, the weakest offers its drill", async () => {
  const { page, context, errors } = await open({ logs: [[0, 90]], revs: [["e", 4, 18, 1], ["e", 1, 2, 1], ["l", 4, 12, 1], ["l", 1, 8, 1], ["p", 4, 5, 1], ["pe", 4, 5, 2], ["p", 1, 30, 40]], h: { 0: rec({ w: 4, tw: 3 }) } });
  await stats(page);
  assert.deepEqual(await text(page, ".sa-kt b"), ["閱讀 Reading", "聽力 Listening", "拼音 Pinyin", "寫字 Writing"]);
  assert.deepEqual(await text(page, ".sa-kp"), ["92%", "60%", "100%"], "one from 40 days ago isn't counted; a card typed two ways counts for both");
  assert.match((await text(page, ".sa-kt small"))[3], /^Starts about seven weeks in/);
  assert.match(await page.textContent(".sa-kd"), /^Your weakest: most misses were the tones\./);
  await page.evaluate(() => { window.drill = 0; window.tnStart = () => { drill++; return true; }; });
  assert.equal(await page.textContent(".sa-kd .btn2"), "Tone drill");
  assert.deepEqual(errors, []);
  await context.close();
});

test("All stats on the first days: no weakest from a few answers, and nothing to fix yet", async () => {
  const { page, context, errors } = await open({ logs: [[0, 6]], revs: [["e", 1, 6, 0]] });
  await stats(page);
  assert.equal((await text(page, ".sa-w h2"))[0], "Your first days");
  assert.equal(await page.locator(".sa-d").count(), 3);
  assert.equal(await page.locator(".sa-kd").count(), 0);
  assert.equal(await page.textContent(".sa-t .sa-s"), "Words you miss twice show up here.");
  assert.deepEqual(errors, []);
  await context.close();
});

test("Trickiest words: the most missed first, by tones, one that rests isn't practised; practice isn't the day's reviews", async () => {
  const now = Date.now();
  const rest = new Date(new Date().setHours(0, 0, 0, 0) + 3 * DAY).getTime();
  const { page, context, errors } = await open({ logs: [[1, 5]], h: { 0: rec({ w: 2 }), 1: rec({ w: 5, tw: 3 }), 2: rec({ w: 6, t: now, d: rest }), 3: rec({ w: 1 }), 4: rec({ w: 3, tw: 2 }), 5: rec({ w: 2 }) } });
  await stats(page);
  assert.equal(await page.locator(".sa-t .ls-tile").count(), 4);
  assert.equal(await page.textContent(".sa-t .ls-tx-b"), "All 5", "missed once isn't tricky");
  await page.click(".sa-t .ls-tx-b");
  assert.deepEqual(await text(page, "#dw .trk-r > b"), [2, 1, 4, 0, 5].map((i) => cards[i].h));
  const say = await text(page, "#dw .trk-r em");
  assert.match(say[0], /^6×rests to /);
  assert.deepEqual(say.slice(1), ["5×3 for tones", "3×2 for tones", "2×missed", "2×missed"]);
  assert.equal(await page.textContent("#trkgo"), "Practise 4 words");
  assert.deepEqual(await text(page, ".trk-f button"), ["All 5", "Mostly tones 2"]);
  await page.click(".trk-f button:nth-child(2)");
  assert.equal(await page.textContent("#trkgo"), "Practise 2 words");
  assert.equal(await page.locator("#dw .trk-r").count(), 2);
  await page.click("#trkgo");
  await page.waitForFunction(() => cur_() === "quiz" && cur);
  assert.deepEqual(await page.evaluate(() => [cur.c.h, ...queue.map((q) => q.c.h)]), [cards[1].h, cards[4].h]);
  assert.equal(await page.evaluate(() => $("trk").classList.contains("hid") && !document.documentElement.classList.contains("noscroll")), true);
  await page.evaluate(() => { shownAt = 0; const b = [...document.querySelectorAll("#ask .wp-k .ls-op")]; b[ask.o.findIndex((c) => c === cur.c)].click(); });
  await page.waitForFunction(async () => (await logs())[today()]?.n === 1);
  assert.deepEqual(await page.evaluate(() => dayGet().rv.n), {}, "the day's reviews are as they were");
  assert.deepEqual(errors, []);
  await context.close();
});

/** long two-form words and two with a second reading, all missed, with a recording each in the book "d1" */
const TWO = [["臺灣（＝台灣）", "tái wān （ ＝ tái wān ）", "Taiwan"], ["公共汽車（公車）", "gōng gòng qì chē （ gōng chē ）", "bus"], ["這", "zhè", "this"], ["那邊", "nà biān", "over there, yonder"], ["那", "nà", "then, in that case"]];
async function openTwo(o) {
  const x = await openApp(app, o);
  const two = [...TWO.map(([h, p, e], i) => ({ h, p, e, x: "", xe: "", xp: "", g: "B1L01", a: i + ".mp3" })), ...cards.slice(5, 20)];
  const h = Object.fromEntries(two.map((_, i) => [i, rec({ w: 3 })]));
  await seed(x.page, { cards: two, prog: { m: { h, hpel: h, hp: h } }, logs: [{ id: key(1), n: 5, ok: 5 }], local: { ob: "1", tipx: "1", ap: "0", ask4: "1", stampsInit: "1", stamps: "{}" } });
  await x.page.evaluate(async () => {
    for (let i = 0; i < 5; i++) {
      await dbPut("media", { id: "d1|" + i + ".mp3", d: new Uint8Array(64), t: "audio/mpeg" });
    }
    await home();
  });
  await x.page.waitForSelector("#gset:not(.hid)");
  await stats(x.page);
  return x;
}

test("Trickiest words from All stats play, with no book open: the recording is the word's own book's", async () => {
  const { page, context, errors } = await openTwo();
  assert.equal(await page.evaluate(() => deck), null);
  await page.click(".sa-t .ls-tile");
  await page.waitForFunction(() => aud.src.startsWith("blob:"));
  const first = await page.evaluate(() => aud.src);
  await page.click(".sa-t .ls-tx-b");
  await page.locator("#dw .trk-r .ls-snd").nth(1).click();
  await page.waitForFunction((was) => aud.src.startsWith("blob:") && aud.src !== was, first);
  assert.deepEqual(errors, []);
  await context.close();
});

test("a word written two ways keeps to its row, the other form small under it; two readings are both shown", async () => {
  const { page, context, errors } = await openTwo({ viewport: { width: 360, height: 700 } });
  await page.click(".sa-t .ls-tx-b");
  const rows = await page.$$eval("#dw .trk-r", (l) => l.map((r) => ({
    word: r.querySelector("b").firstChild.textContent,
    other: r.querySelector("b .wf")?.textContent || "",
    py: r.querySelector(".pyx").textContent,
    fits: r.scrollHeight <= r.clientHeight + 1 && r.scrollWidth <= r.clientWidth + 1,
  })));
  const of = (w) => rows.find((r) => r.word === w);
  assert.deepEqual([of("臺灣").other, of("臺灣").py], ["（＝台灣）", "tái wān"]);
  assert.equal(of("公共汽車").other, "（公車）");
  assert.equal(of("這").py, "zhè / zhèi");
  assert.equal(of("那邊").py, "nà biān / nèi biān");
  assert.equal(of("那").py, "nà", "那 \"then\" has one reading");
  assert.deepEqual(rows.filter((r) => !r.fits), [], "no row's word runs over the next");
  assert.deepEqual(errors, []);
  await context.close();
});
