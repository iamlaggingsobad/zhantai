/* Setting up (src/setup.ts): what to learn first with a word to try, how much you know, a beginner's look at tones and a
   short drill, the 3-word first ride and its finish, then the tour; what each Skip leaves; Set up again and Cards ask for
   in Settings. The book's download is tested elsewhere (deck-list, preview smoke): here it arrives at once. */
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

for (const [n, m, asks] of [[1, "h", "Pick the hanzi"], [2, "p", "Type the pinyin"], [3, "e", "Type the English"]]) {
  test(`a beginner, ${m}: tones, five by ear, three words asked that way, the finish, then Home`, async () => {
    const { page, context, errors } = await fresh({ device: n === 1 ? "android" : null, colorScheme: n === 2 ? "dark" : "light" });
    await page.click("#obgo");
    await pick(page, "obmode", n);
    assert.equal(await page.innerText("#obtryl"), asks);
    await page.click("#obq1n");
    await page.click("#obq2n");
    assert.equal(await count(page, "ob3"), "Step 3 of 4");
    await pick(page, "obplan", 1);
    await page.click("#obdep");
    assert.equal(await page.locator("#obtng .gd-tn li").count(), 5, "the guide's five tones");
    await page.click("#obtry5");
    await scr(page, "tn");
    for (let i = 0; i < 5; i++) {
      await page.locator("#topts button").nth(await page.evaluate(() => tn.opts.findIndex((o) => o.ok))).click();
      if (i === 4) assert.equal(await page.innerText("#tnext"), "On to your first ride");
      await page.click("#tnext");
    }
    await scr(page, "quiz");
    assert.deepEqual(await ls(page, "mode", "mode@d1", "nwcap", "nn", "ob", "pk"), [m, m, "5", "5", "1", m === "h" ? "1" : null]);
    for (let i = 0; i < 6; i++) await answer(page);
    await scr(page, "done");
    await page.waitForFunction(() => $("dm").textContent);
    assert.match(await page.innerText("#dm"), /好的開始\s*A good start/);
    assert.equal(await page.innerText("#dsub"), "Your first 3 words, and a stamp for today.");
    assert.equal(await page.isVisible("#again"), false, "one way on");
    assert.deepEqual(await page.evaluate(async (m) => [Object.keys((await dbGet("prog", "d1")).m[m]).length, (await dbAll("revs")).length, newCount()], m), [3, 3, 3], "they count like any others");
    await page.click("#dgo");
    await scr(page, "home");
    assert.deepEqual(errors, []);
    await context.close();
  });
}

test("the tour comes after the first ride", async () => {
  const { page, context, errors } = await fresh({ tips: true });
  await page.click("#obgo");
  await page.click("#obq1n");
  await page.click("#obq2n");
  await page.click("#obdep");
  await page.click("#obtns");
  await scr(page, "quiz");
  await page.waitForSelector('#tipl[data-tip="card"]');
  await page.click("#tipgo");
  await page.waitForSelector('#tipl[data-tip="type"]');
  assert.match(await page.innerText("#tipl"), /Pick the characters/);
  await page.click("#tipgo");
  await page.evaluate(() => $("quit").click());
  await page.waitForSelector('#tipl[data-tip="t-home"]', { timeout: 8000 });
  assert.deepEqual(errors, []);
  await context.close();
});

test("Try it: right, almost and wrong are said in words, and nothing is counted", async () => {
  const { page, context, errors } = await fresh();
  await page.click("#obgo");
  await page.click("#obtrya button:nth-child(1)");
  assert.match(await page.innerText("#obtryf"), /Not quite/);
  await page.click("#obtrya button:nth-child(2)");
  assert.match(await page.innerText("#obtryf"), /Right: 茶 is tea/);
  await pick(page, "obmode", 2);
  await page.fill("#obtrya input", "cha");
  await page.keyboard.press("Enter");
  assert.match(await page.innerText("#obtryf"), /add the tone/);
  await page.fill("#obtrya input", "cha2");
  await page.keyboard.press("Enter");
  assert.match(await page.innerText("#obtryf"), /Right/);
  assert.equal(await page.evaluate(async () => (await dbAll("log")).length), 0);
  assert.deepEqual(errors, []);
  await context.close();
});

test("every Skip: characters, Book 1 from lesson 1, 10 words a day", async () => {
  const { page, context, errors } = await fresh();
  await page.click("#obgo");
  await pick(page, "obmode", 3);
  await page.click("#obq1s");
  await pick(page, "obknow", 3);
  await page.click("#obq2s");
  await pick(page, "obplan", 3);
  await page.click("#ob3s");
  await page.click("#obtns");
  await scr(page, "quiz");
  assert.deepEqual(await ls(page, "mode", "pk", "nwcap", "oblv", "lastDeck"), ["h", "1", "10", "0", "d1"]);
  assert.deepEqual(errors, []);
  await context.close();
});

test("offline: the tones still show, Skip for now keeps the choices; Skip setup goes Home", async () => {
  const a = await fresh();
  await a.page.evaluate(() => window.noBook = true);
  await a.page.click("#obgo");
  await pick(a.page, "obmode", 3);
  await a.page.click("#obq1n");
  await a.page.click("#obq2n");
  await a.page.click("#obdep");
  await a.page.waitForFunction(() => /Couldn’t get the book/.test($("obst2").textContent));
  assert.equal(await a.page.innerText("#obtry5"), "Try again");
  await a.page.click("#obtns");
  await scr(a.page, "trip");
  assert.deepEqual(await ls(a.page, "mode", "ob"), ["e", "1"]);
  assert.deepEqual(a.errors, []);
  await a.context.close();
  const b = await fresh();
  await b.page.click("#obnone");
  await scr(b.page, "home");
  assert.deepEqual(await ls(b.page, "mode", "nwcap", "ob"), ["h", "10", "1"]);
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
  assert.equal(await count(page, "obq1"), "Step 1 of 5", "no welcome");
  assert.equal(await page.locator("#obmode input:checked").inputValue(), "1", "what they have now");
  for (const b of ["#obq1n", "#obq2n", "#ob2n", "#obonn", "#obdep"]) await page.click(b);
  await scr(page, "quiz");
  assert.deepEqual(await ls(page, "mode", "mode@d1", "nwcap", "nn@d1", "pk"), ["p", "p", "15", "15", null]);
  await page.click("#quit");
  await scr(page, "home");
  await page.click("#tbset");
  await page.click('#sp-main [data-go="plan"]');
  await page.click("#obagain");
  await pick(page, "obmode", 1);
  for (const b of ["#obq1n", "#obq2n", "#ob2n", "#obonn", "#obdep"]) await page.click(b);
  await scr(page, "quiz");
  assert.deepEqual(await ls(page, "mode", "mode@d1", "nwcap", "pk"), ["h", "h", "15", "1"]);
  assert.deepEqual(errors, []);
  await context.close();
});

test("Settings, Cards and answers: Cards ask for sets every book; none is marked when books differ", async () => {
  const { page, context, errors } = await openApp(app, { viewport: { width: 1280, height: 860 } });
  await seed(page, { cards, local: { ...MINE, "mode@d1": "hp" } });
  await page.click("#tbset");
  await page.click('#sp-main [data-go="card"]');
  assert.equal(await page.locator("#rkseg input:checked").count(), 0);
  await page.click("#rkseg label:nth-child(3)");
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
  assert.equal(await press("Enter"), "obq1");
  assert.equal(await press("Enter"), "obq2", "what is picked already is kept");
  await page.focus("#obknow input");
  const next = await press("Enter");
  assert.notEqual(next, "obq2", "on a choice too");
  assert.equal(await press("Escape"), "obq2");
  assert.equal(await press("Escape"), "obq1");
  assert.deepEqual(errors, []);
  await context.close();
});
