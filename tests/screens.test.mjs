/* The key screens on a phone, checked twice: what must be on screen (the acceptance checks, as asserts), then a
   screenshot compared with the last good one (tests/helpers/screens.mjs). An iPhone in WebKit, an Android phone in
   Chromium: run `npm test` and `npm run test:webkit`.
   Screens: home, the answer card with the example sentence's pinyin and meaning, Hint and More help, the measure
   word drill, Settings. The clock and Math.random are fixed so the same screen always looks the same. */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { serveApp, openApp, closeBrowser, fixture, seed, startSession, PHONE, openLines } from "./helpers/app.mjs";
import { matchScreen } from "./helpers/screens.mjs";

let app, cards;
before(async () => {
  app = await serveApp();
  cards = await fixture("cards.json");
});
after(async () => {
  await closeBrowser();
  await app.close();
});

/* seenV: no "Updated to …" note, which would change with every release; iosTip: the iPhone tip already seen */
/* the same "random" numbers every run (mulberry32) */
const SEEDED = `(() => {
  let a = 12345;
  Math.random = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
})();`;
const NOW = new Date("2026-12-01T09:00:00+08:00");

async function phone(deck = cards) {
  const o = await openApp(app, { device: PHONE, clock: NOW, init: SEEDED, reducedMotion: "reduce" });
  await seed(o.page, { cards: deck, local: { si: "0", aa: "0", rb: "0", seenV: "v999.0.0", iosTip: "1" } });
  return o;
}
/* waits for fonts and for anything that fades in */
const settle = async (page) => {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(400);
};
const visibleText = (page, sel) => page.locator(sel).first().innerText();

test("home: the book, its counts and Start", async () => {
  const { page, context, errors } = await phone();
  await settle(page);
  await matchScreen(page, "home");
  /* acceptance: the installed book is listed under Trip, with what's due or new */
  await page.click("#tbtrip");
  await settle(page);
  await openLines(page);
  await settle(page);
  assert.match(await visibleText(page, "#decks"), /Book 1|ACICC/);
  await matchScreen(page, "trip");
  assert.deepEqual(errors, []);
  await context.close();
});

test("Home's timetable: a departure board, a row a day with what was answered, what comes back and a status; a phone has it on All stats", async () => {
  const o = await openApp(app, { device: PHONE, clock: NOW, init: SEEDED, reducedMotion: "reduce" });
  const back = { b: 2, d: new Date("2026-12-02T09:00:00").getTime(), s: 2, r: 2, w: 0, t: 1 };
  await seed(o.page, { cards, prog: { m: { h: { 3: back, 4: back } } }, logs: [{ id: "2026-11-29", n: 3, ok: 2 }, { id: "2026-11-30", n: 25, ok: 20 }, { id: "2026-12-01", n: 12, ok: 9 }], local: { si: "0", aa: "0", rb: "0", seenV: "v999.0.0", iosTip: "1" } });
  const { page, context, errors } = o;
  await settle(page);
  assert.equal(await page.isVisible("#hm"), false, "not on a phone's Home");
  await page.click("#gset");
  await page.waitForSelector("#sta:not(.hid) #stah .tt-r");
  const rows = () => page.$$eval("#hm .tt-r", (r) => r.map((e) => e.textContent.trim()));
  assert.deepEqual(await rows(), ["六 28 –休息 Rest", "日 29 3 cards 到站 Arrived", "一 30 25 cards 到站 Arrived", "二 1 12 cards 到站 Arrived", "三 2 2 cards 預定 Planned", "四 3 ––", "五 4 ––"]);
  /* today's row is red, a day ridden bright, a day to come turned low; real text (never drawn as dots), none cut off */
  const lit = (q) => page.$eval(q, (e) => getComputedStyle(e).color);
  assert.deepEqual([await lit(".tt-f.now"), await lit(".tt-f.met"), await lit(".tt-f.fut")], ["rgb(255, 106, 92)", "rgb(255, 181, 46)", "rgb(201, 143, 46)"]);
  assert.equal(await page.locator("#hm canvas").count(), 0);
  assert.deepEqual(await page.$$eval("#hm .tt-h > span, #hm .tt-f > span", (l) => l.filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent)), []);
  /* the month stands between the arrows: both months when a week has two, the year only when it isn't this one; no month
     moves the arrows or makes the board wider or taller */
  const month = () => page.innerText("#hm .tt-m");
  const boxes = () => page.$$eval("#hm, #hm .tt-n", (l) => l.map((e) => JSON.stringify(e.getBoundingClientRect())));
  // it stands low on All stats: scrolled to now, so the first press doesn't move the page
  await page.locator("#hm .tt-f").last().scrollIntoViewIfNeeded();
  const at = await boxes();
  assert.equal(await month(), "11月–12月 Nov–Dec");
  assert.equal(await page.isVisible("#hm .tt-now"), false, "no Today on this week");
  await page.click('#hm [aria-label="A week back"]');
  assert.match((await rows())[6], /^五 27/);
  assert.equal(await month(), "11月 Nov");
  assert.deepEqual(await boxes(), at);
  for (let i = 0; i < 6; i++) {
    await page.click('#hm [aria-label="A week on"]');
  }
  assert.equal(await month(), "2027年1月 Jan");
  assert.deepEqual(await boxes(), at);
  assert.equal(await page.locator("#hm .tt-f").count(), 7, "Reduce motion: nothing turns");
  await page.click("#hm .tt-now");
  assert.match((await rows())[3], /^二 1 /);
  await page.evaluate(() => appBack());
  assert.equal(await page.isVisible("#hm"), false, "back closes it");
  await page.setViewportSize({ width: 1280, height: 800 });
  /* a computer has it on Home (it moves a moment after the resize) */
  await page.waitForSelector("#td > #hm .tt-r");
  assert.equal(await page.locator("#stah #hm").count(), 0, "and not on All stats");
  assert.deepEqual(errors, []);
  await context.close();
});

test("Home's timetable: a new week turns its rows like blocks, a press while they turn goes straight to the newest week, and a sideways swipe changes the week", async () => {
  const o = await openApp(app, { device: PHONE, clock: NOW, init: SEEDED });
  await seed(o.page, { cards, local: { si: "0", aa: "0", rb: "0", seenV: "v999.0.0", iosTip: "1" } });
  const { page, context, errors } = o;
  await settle(page);
  await page.click("#gset");
  await page.waitForSelector("#stah .tt-r");
  /* the presses land in one task, so they come while the rows turn; now: what the sides coming round say */
  const press = (...labels) => page.evaluate((ls) => {
    const hm = document.getElementById("hm");
    ls.forEach((l) => hm.querySelector(`[aria-label="${l}"]`).click());
    const a = hm.querySelector(".tt-g").getAnimations({ subtree: true });
    return { turning: a.length, dir: ttMove && (ttMove.on ? 1 : -1), ends: [...new Set(a.map((x) => x.effect.getComputedTiming().endTime))], tall: [...new Set([...hm.querySelectorAll(".tt-r")].map((r) => r.offsetHeight))], now: hm.querySelector(".tt-f:not([aria-hidden])").textContent.trim().slice(0, 4) };
  }, labels);
  const rest = async () => {
    await page.waitForFunction(() => document.querySelectorAll("#hm .tt-f").length === 7);
    return page.$eval("#hm .tt-r", (r) => r.textContent.trim().slice(0, 4));
  };
  const on = "A week on", back = "A week back";
  assert.deepEqual(await press(on), { turning: 14, dir: 1, ends: [500], tall: [36], now: "六 5 " });
  assert.equal(await rest(), "六 5 ");
  assert.deepEqual(await press(on, on, on), { turning: 14, dir: 1, ends: [500], tall: [36], now: "六 26" }, "no queue");
  assert.equal(await rest(), "六 26");
  /* back while it turns on: the same turn runs the other way */
  const r = await press(on, back);
  assert.deepEqual([r.turning, r.dir, r.now], [14, -1, "六 26"]);
  assert.equal(await rest(), "六 26");
  assert.equal(await page.$$eval("#hm .tt-f", (l) => l.filter((e) => getComputedStyle(e).transform !== "none").length), 0, "at rest nothing is transformed");
  const swipe = (dx, dy) => page.$eval("#hm .tt-g", (el, [x, y]) => {
    const b = el.getBoundingClientRect();
    [["pointerdown", 0], ["pointermove", .5], ["pointermove", 1], ["pointerup", 1]].forEach(([t, k]) => el.dispatchEvent(new PointerEvent(t, { pointerId: 9, isPrimary: true, pointerType: "touch", bubbles: true, clientX: b.x + b.width / 2 + x * k, clientY: b.y + 80 + y * k })));
  }, [dx, dy]);
  /* the month over them slides sideways too, with every week (led.ts); the arrows, the title and the labels don't move */
  const month = (label) => page.evaluate((l) => {
    const hm = document.getElementById("hm");
    const still = () => JSON.stringify([...hm.querySelectorAll(".tt-t,.tt-n,.tt-h,.tt-mw")].map((e) => e.getBoundingClientRect()));
    const was = still();
    if (l) {
      hm.querySelector(`[aria-label="${l}"]`).click();
    }
    const m = hm.querySelector(".tt-m");
    const x = m.getAnimations().map((a) => Math.sign(parseFloat(a.effect.getKeyframes()[0].transform.slice(11))));
    return { now: m.textContent, from: x[0] ?? 0, old: [...hm.querySelectorAll(".led-old")].map((e) => e.textContent), live: hm.querySelectorAll("[aria-live]").length, still: still() === was, turning: !!ttMove };
  }, label);
  const monthRests = () => page.waitForFunction(() => !document.querySelector("#hm .led-old"));
  await monthRests();
  assert.equal((await month()).now, "12月–1月 Dec–Jan");
  const still = { live: 1, still: true, turning: true };
  assert.deepEqual(await month(back), { now: "12月 Dec", from: -1, old: ["12月–1月 Dec–Jan"], ...still }, "a week back: from the left, over the turning rows");
  await rest();
  await monthRests();
  assert.deepEqual(await month(back), { now: "12月 Dec", from: -1, old: ["12月 Dec"], ...still }, "the same month slides too");
  await rest();
  await monthRests();
  await month(on);
  await rest();
  await monthRests();
  assert.deepEqual(await month(on), { now: "12月–1月 Dec–Jan", from: 1, old: ["12月 Dec"], ...still }, "a week on: from the right");
  await rest();
  await monthRests();
  await swipe(-90, 10);
  assert.equal((await month()).from, 1, "a swipe slides it too");
  assert.equal(await rest(), "六 2 ", "left: a week on, once a swipe");
  await swipe(90, 10);
  assert.equal(await rest(), "六 26", "right: a week back");
  await swipe(50, 120);
  assert.equal(await rest(), "六 26", "a scroll changes nothing");
  assert.equal(await page.$eval("#hm", (e) => getComputedStyle(e).touchAction), "pan-y pinch-zoom");
  assert.deepEqual(errors, []);
  await context.close();
});

test("answer card: a wrong answer shows the word and the example sentence with its pinyin and meaning", async () => {
  const { page, context, errors } = await phone([cards[1]]);
  // nothing by chance outside the window: the same picture every time
  await page.evaluate(() => { carEvent = () => ""; });
  await startSession(page, "e");
  await page.fill("#ansbox input", "a woman from Vietnam");
  await page.click("#go");
  await page.waitForSelector("#fb.bad");
  await settle(page);
  const card = await page.innerText("#quiz");
  /* acceptance: the right answer, the example in hanzi, its pinyin and its English are all on screen */
  for (const t of ["a man from Taiwan", "李明華是來自台灣的優秀工程師", "yōu xiù gōng chéng shī", "Li Minghua is an outstanding engineer from Taiwan."]) {
    assert.ok(card.includes(t), "on the answer card: " + t + "\n---\n" + card);
  }
  await matchScreen(page, "answer-card");
  assert.deepEqual(errors, []);
  await context.close();
});

test("Hint, then More help: part of the answer, never all of it", async () => {
  const { page, context, errors } = await phone([cards[1]]);
  await startSession(page, "h");
  await page.click("#hint");
  await settle(page);
  /* acceptance: Hint shows a start of the word, not the word */
  const hint = await page.textContent("#hb");
  assert.ok(!hint.includes("李明華"), "Hint gives the answer away: " + hint);
  await matchScreen(page, "hint");
  await page.click("#hint");
  await settle(page);
  /* acceptance: More help shows the rest of the card with the answer half blanked out */
  const ip = await page.innerText("#ip");
  assert.ok(!ip.includes("李明華"), "More help gives the answer away: " + ip);
  assert.ok(ip.includes("李明"), "More help shows the start of the hanzi: " + ip);
  await matchScreen(page, "more-help");
  assert.deepEqual(errors, []);
  await context.close();
});

test("measure word drill: a noun and the measure words to choose from", async () => {
  const card = (h, p, e, ps) => ({ h, p, e, ps, g: "B1L01", x: "", xe: "", xp: "", a: "" });
  const deck = [
    card("本", "běn", "measure word for books", "M"),
    card("書", "shū", "book", "N"),
    card("杯", "bēi", "cup", "M"),
    card("茶", "chá", "tea", "N"),
    card("個", "ge", "general measure word", "M"),
    card("朋友", "péng yǒu", "friend", "N"),
    card("張", "zhāng", "measure word for flat objects", "M"),
    card("照片", "zhào piàn", "photo", "N"),
  ];
  const { page, context, errors } = await phone(deck);
  await page.evaluate(() => openDeck("d1"));
  await page.waitForTimeout(250);
  await page.evaluate(() => $("pmw").click());
  await page.waitForFunction(() => typeof mw === "object" && mw && mw.cur);
  await settle(page);
  /* acceptance: the noun is shown and the right measure word is one of the choices */
  const q = await page.evaluate(() => ({ noun: mw.cur.noun.h, right: mw.cur.m.h, opts: mw.opts.map((o) => o.m.h) }));
  assert.ok(q.opts.includes(q.right), JSON.stringify(q));
  assert.ok((await page.innerText("body")).includes(q.noun), "the noun is on screen");
  await matchScreen(page, "measure-word-drill");
  assert.deepEqual(errors, []);
  await context.close();
});

test("Settings", async () => {
  const { page, context, errors } = await phone();
  await page.evaluate(() => openSettings());
  await settle(page);
  /* acceptance: Settings is open and readable */
  assert.match(await page.innerText("body"), /Settings/);
  /* the build (a commit hash) changes with every commit: keep it out of the picture */
  await page.evaluate(() => {
    $("setv").textContent = $("setv").textContent.replace(/ \(\S+\)$/, "");
  });
  await matchScreen(page, "settings");
  assert.deepEqual(errors, []);
  await context.close();
});
