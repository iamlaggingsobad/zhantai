/* Setting up (src/setup.ts): learned Chinese before or not, how long a day, a beginner's look at tones and a short drill, the 3-word first
   ride where there is no lesson to open and its finish, then the tour; what each Skip leaves; Set up again and Cards ask for in Settings. The book's download is tested elsewhere (deck-list, preview smoke): here it arrives at once. */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { serveApp, openApp, closeBrowser, fixture, seed } from "./helpers/app.mjs";

let app, cards;
before(async () => {
  app = await serveApp();
  cards = (await fixture("cards.json")).map((c, i) => ({ ...c, a: "w" + i + ".mp3" }));
});
after(async () => {
  await closeBrowser();
  await app.close();
});

const scr = (page, want) => page.waitForFunction((s) => document.documentElement.dataset.scr === s, want, { timeout: 8000 });
const ls = (page, ...ks) => page.evaluate((ks) => ks.map((k) => localStorage.getItem(k)), ks);
const pick = (page, box, n) => page.click(`#${box} .ob-o:nth-child(${n})`);
const count = (page, step) => page.innerText(`#${step} .ob-top small`);
/* a book arrives at once, or, while window.noBook is set, fails like a phone that is offline */
async function fresh(opts = {}) {
  const o = await openApp(app, opts);
  await o.page.evaluate((cards) => {
    ghInstall = async (names, opt) => {
      opt.on("Downloading 3 / 28 MB", 0.1);
      await new Promise((r) => setTimeout(r, 150));
      if (window.noBook) throw new TypeError("Failed to fetch");
      const n = names[0].match(/Book(\d)/)[1];
      await dbPut("decks", { id: "d" + n, name: "ACICC_Book" + n, cards: cards.map((c) => ({ ...c, g: (c.g || "").replace(/^B1/, "B" + n) })) });
    };
  }, cards);
  return o;
}
/* answers the card on screen rightly and goes on */
async function answer(page) {
  await page.waitForTimeout(750);
  if (await page.evaluate(() => !!sess.ask)) {
    // the app picks the question: shown first, then its meaning
    await page.evaluate(() => (cur.intro ? document.querySelector("#ask .btn") : document.querySelectorAll("#ask .ls-op")[ask.o.indexOf(cur.c)]).click());
    return;
  }
  const { m, c } = await page.evaluate(() => ({ m: sess.a, c: { h: cur.c.h, p: cur.c.p, e: cur.c.e } }));
  if (await page.locator("#ansbox .pick").count()) {
    await page.click(`#ansbox .pick button[data-v="${c.h}"]`);
  } else {
    await page.fill("#ansbox input", c[m]);
    await page.click("#go");
  }
  await page.waitForTimeout(100);
  if (await page.evaluate(() => checked && document.documentElement.dataset.scr === "quiz")) {
    await page.click("#go");
  }
}

for (const [n, min, words] of [[1, "10", "5"], [2, "20", "10"]]) {
  test(`a beginner, ${min} minutes a day: tones, five by ear, three words, the finish, then Home`, async () => {
    const { page, context, errors } = await fresh({ device: n === 1 ? "android" : null, colorScheme: n === 2 ? "dark" : "light" });
    await page.click("#obgo");
    assert.equal(await count(page, "obq2"), "1 of 2");
    await page.click("#obq2n");
    assert.equal(await count(page, "ob3"), "2 of 2");
    assert.match(await page.innerText("#obplan"), /20 minutes\s+A lesson a week, Book 1 in about 4 months/);
    await pick(page, "obplan", n);
    await page.click("#obdep");
    assert.equal(await page.locator("#obtng .gd-tn li").count(), 5, "the guide's five tones");
    await page.click("#obtry5");
    await scr(page, "tn");
    for (let i = 0; i < 5; i++) {
      await page.waitForTimeout(230);
      // right goes straight on; a miss is told first
      await page.locator("#topts button").nth(await page.evaluate((i) => tn.opts.findIndex((o) => o.ok === (i < 4)), i)).click();
    }
    assert.equal(await page.innerText("#tnext"), "On to your first ride");
    await page.click("#tnext");
    await scr(page, "quiz");
    assert.deepEqual(await ls(page, "mode", "mins", "nwcap", "nn", "ob", "pk"), ["h", min, words, words, "1", "1"]);
    // the book's own is written only when the choices are saved again with the book already here; without it, "mode" counts
    assert.ok([null, "h"].includes((await ls(page, "mode@d1"))[0]));
    for (let i = 0; i < 6; i++) await answer(page);
    await scr(page, "ls");
    assert.match(await page.innerText("#lsm"), /好的開始\s*A good start\s+Your first 3 words\. Today counts\./);
    assert.equal(await page.isVisible("#lsq"), false, "one way on");
    assert.deepEqual(await page.evaluate(async () => [Object.keys((await dbGet("prog", "d1")).m.h).length, (await dbAll("revs")).length, newCount()]), [3, 3, 3], "they count like any others");
    await page.click("#lsnx");
    await scr(page, "home");
    assert.deepEqual(errors, []);
    await context.close();
  });
}

test("the tour comes after the first ride", async () => {
  const { page, context, errors } = await fresh({ tips: true });
  await page.click("#obgo");
  await page.click("#obq2n");
  await page.click("#obdep");
  await page.click("#obtns");
  await scr(page, "quiz");
  await page.waitForSelector('#tipl[data-tip="card"]');
  assert.match(await page.innerText("#tipl"), /One word at a time/);
  await page.click("#tipgo");
  await page.waitForTimeout(100);
  await page.evaluate(() => $("quit").click());
  await page.waitForSelector('#tipl[data-tip="t-home"]', { timeout: 8000 });
  assert.deepEqual(errors, []);
  await context.close();
});

test("every Skip: characters, Book 1 from lesson 1, 20 minutes a day", async () => {
  const { page, context, errors } = await fresh();
  await page.click("#obgo");
  await pick(page, "obknow", 3);
  await page.click("#obq2s");
  await pick(page, "obplan", 3);
  await page.click("#ob3s");
  await page.click("#obtns");
  await scr(page, "quiz");
  assert.deepEqual(await ls(page, "mode", "pk", "mins", "nwcap", "oblv", "lastDeck"), ["h", "1", "20", "10", "0", "d1"]);
  assert.deepEqual(errors, []);
  await context.close();
});

test("offline: the tones still show, Skip for now keeps the choices; Skip setup goes Home", async () => {
  const a = await fresh();
  await a.page.evaluate(() => window.noBook = true);
  await a.page.click("#obgo");
  await a.page.click("#obq2n");
  await pick(a.page, "obplan", 3);
  await a.page.click("#obdep");
  await a.page.waitForFunction(() => /Couldn’t get the book/.test($("obst2").textContent));
  assert.equal(await a.page.innerText("#obtry5"), "Try again");
  await a.page.click("#obtns");
  await scr(a.page, "trip");
  assert.deepEqual(await ls(a.page, "mins", "ob"), ["40", "1"]);
  assert.deepEqual(a.errors, []);
  await a.context.close();
  const b = await fresh();
  await b.page.click("#obnone");
  await scr(b.page, "home");
  assert.deepEqual(await ls(b.page, "mode", "mins", "ob"), ["h", "20", "1"]);
  await b.context.close();
});

const LEARNT = { m: { p: { 3: { b: 1, d: Date.now() + 9e8, s: 1, r: 1, w: 0, t: 1 } } } };
const MINE = { ob: "1", mode: "p", "mode@d1": "p", nwcap: "15", nn: "15", "nn@d1": "15", lastDeck: "d1" };

test("people with progress never get the first run, and Set up again changes only what they pick", async () => {
  const { page, context, errors } = await openApp(app);
  await seed(page, { cards, prog: LEARNT, local: { ...MINE, ob: "0" } });
  await scr(page, "home");
  await page.click("#tbset");
  await page.click('#sp-main [data-go="plan"]');
  await page.click("#obagain");
  assert.equal(await count(page, "obq2"), "1 of 3", "no welcome");
  assert.equal(await page.locator("#obplan input:checked").count(), 0, "their own numbers stay until minutes are picked");
  for (const b of ["#obq2n", "#obonn", "#obdep"]) await page.click(b);
  await scr(page, "quiz");
  assert.deepEqual(await ls(page, "mode", "mode@d1", "mins", "nwcap", "nn@d1", "pk"), ["p", "p", null, "15", "15", null]);
  await page.click("#quit");
  await scr(page, "home");
  await page.click("#tbset");
  await page.click('#sp-main [data-go="plan"]');
  await page.click("#obagain");
  for (const b of ["#obq2n", "#obonn"]) await page.click(b);
  await pick(page, "obplan", 3);
  await page.click("#obdep");
  await scr(page, "quiz");
  assert.deepEqual(await ls(page, "mode", "mode@d1", "mins", "nwcap", "pk"), ["p", "p", "40", "20", null]);
  assert.deepEqual(errors, []);
  await context.close();
});

test("Settings, Cards and answers: Cards ask for sets every book; none is marked when books differ", async () => {
  const { page, context, errors } = await openApp(app, { viewport: { width: 1280, height: 860 } });
  await seed(page, { cards, local: { ...MINE, "mode@d1": "hp" } });
  await page.click("#tbset");
  await page.click('#sp-main [data-go="card"]');
  assert.equal(await page.locator("#rkseg input:checked").count(), 0);
  await page.click("#rkseg label:nth-child(4)");
  await page.waitForFunction(() => localStorage.getItem("mode@d1") === "e");
  assert.deepEqual(await ls(page, "mode"), ["e"]);
  assert.deepEqual(errors, []);
  await context.close();
});

test("computer: Enter goes on with the first run, Escape goes one step back", async () => {
  const { page, context, errors } = await openApp(app, { device: "desktop" });
  await page.waitForSelector("#ob1", { state: "visible" });
  const at = () => page.evaluate(() => obAt());
  const press = async (k) => {
    await page.keyboard.press(k);
    await page.waitForTimeout(80);
    return at();
  };
  assert.equal(await press("Escape"), "ob1", "nothing before the welcome");
  assert.equal(await press("Enter"), "obq2");
  await page.focus("#obknow input");
  const next = await press("Enter");
  assert.notEqual(next, "obq2", "on a choice too");
  assert.equal(await press("Escape"), "obq2");
  assert.equal(await press("Escape"), "ob1");
  assert.deepEqual(errors, []);
  await context.close();
});

test("learned with these books: the lesson picked is where the book starts", async () => {
  const { page, context, errors } = await fresh();
  await page.click("#obgo");
  await pick(page, "obknow", 2);
  await page.click("#obq2n");
  await pick(page, "obons", 4);
  await page.click("#obonn");
  await page.click("#obdep");
  await scr(page, "quiz");
  assert.deepEqual(await page.evaluate(() => [LS.get("oblv", ""), pickGet("from:B1"), LS.get("lr_d1", ""), cur.c.g]), ["1", "4", "", "B1L04"]);
  assert.deepEqual(errors, []);
  await context.close();
});

test("learned another way: twelve words find a lesson, which can be changed; knowing none is Lesson 1 with the tones", async () => {
  const { page, context, errors } = await fresh();
  const run = (upTo) => page.evaluate((upTo) => {
    for (let i = 0; i < 12; i++) {
      const right = [...document.querySelectorAll("#obcko button")].find((b) => b.textContent === ckQ.w[1]);
      (ckQ.k < upTo ? right : $("obckn")).click();
    }
  }, upTo);
  await page.click("#obgo");
  await pick(page, "obknow", 3);
  await page.click("#obq2n");
  await page.waitForSelector("#obcko button");
  assert.equal(await count(page, "obck"), "Question 1 of 12");
  assert.equal(await page.locator("#obcko button").count(), 4);
  await run(0);
  assert.match(await page.innerText("#obrsl"), /Book 1, Lesson 1$/);
  await page.click("#obrsn");
  assert.equal(await page.innerText("#obdep"), "Next", "the tones come next");
  await page.click("#ob3b");
  await page.click("#obrsb");
  assert.equal(await count(page, "obck"), "Question 1 of 12", "back: the words again");
  await run(20);
  const [li, n] = await page.evaluate(() => [ckRes.li, ckRes.n]);
  assert.ok(Math.abs((li * 15 + n) - 21) <= 2, `near Book 2, Lesson 6: ${li + 1}, ${n}`);
  await page.click("#obrso");
  assert.equal(await page.innerText("#obonn"), "Start at Lesson " + n, "the list opens at it");
  await pick(page, "obons", 2);
  await page.click("#obonn");
  await page.click("#obdep");
  await scr(page, "quiz");
  assert.deepEqual(await page.evaluate((b) => [LS.get("oblv", ""), pickGet("from:B" + b)], li + 1), ["2", "2"]);
  assert.deepEqual(errors, []);
  await context.close();
});
