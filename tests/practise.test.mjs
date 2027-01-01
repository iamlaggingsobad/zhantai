/* The Practise tab (src/practise.ts): the drills over the words met, what the lessons have beside a day's work, things to look
   up, and the one pick Home offers once the day is done. The lessons here are made up, never the book's own. */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { serveApp, openApp, closeBrowser, fixture, seed } from "./helpers/app.mjs";

const td = () => new Date().toLocaleDateString("sv");
const rec = { b: 3, d: Date.now() + 864e5, s: 3, w: 0 };
const lesson = (n, cards) => {
  const ws = cards.filter((c) => c.g === "B1L0" + n);
  const id = `b1.l0${n}.`;
  const q = (x) => ({ id: id + x, k: "pick", q: "你 好 。", o: ["right", "wrong"] });
  return {
    v: 1, book: 1, n, zh: "課" + n, en: "Lesson " + n, words: Object.fromEntries(ws.map((c) => [c.h, [c.p, c.e, "N"]])),
    parts: [
      { id: id + "t2", type: "text", zh: "對話二", en: "Dialogue 2", nopic: 1, lines: [{ who: "甲", zh: "你 好 。", en: "Hello." }], cards: [
        { id: "u", sub: "Useful words", t: "Stays in the lesson", p: ["Here."] },
        { id: "c", sub: "Culture", t: "Tea in lesson " + n, p: ["People drink 茶."], ask: [{ q: "What?", o: ["tea", "milk"] }] }] },
      { id: id + "g", type: "sets", zh: "文法", en: "Grammar", sets: [
        { en: "Point of lesson " + n, zh: "你 好", text: ["Say 你好."], items: [q("g1")] },
        { en: "More of lesson " + n, opt: 1, items: [q("g2")] }] },
    ],
  };
};

let app, cards;
before(async () => {
  app = await serveApp();
  cards = await fixture("cards.json");
});
after(async () => {
  await closeBrowser();
  await app.close();
});

/** lessons 1 and 2 open to this account. h: the words met; local: what is kept of the lessons */
async function open({ h = {}, local = {}, ...o } = {}) {
  const x = await openApp(app, { device: "android", ...o });
  await seed(x.page, { cards, prog: { m: { h } }, local: { ob: "1", tipx: "1", aa: "0", ap: "0", stampsInit: "1", stamps: "{}", lsMl: JSON.stringify({ ok: 5, d: td(), n: 1 }), ...local } });
  await x.page.evaluate((all) => {
    window.bpVols = () => ({ b1m: { rev: "a", pages: all.length, sections: all.map((l) => ({ n: l.n, from: l.n, to: l.n })) } });
    window.lsPage = async (_, k) => new Blob([JSON.stringify(all.find((l) => l.n === k))]);
    return home();
  }, [lesson(1, cards), lesson(2, cards)]);
  return x;
}
const tab = async (page) => {
  await page.click("#tbprac");
  await page.waitForSelector("#prm .pr-c");
};
const row = (page, t) => page.locator("#prm .lp-row", { hasText: t });
const done1 = { lsOk: JSON.stringify({ "b1.l01.t2": 1, "b1.l01.g1": 1 }) };
const met = Object.fromEntries([0, 1, 2, 3, 4, 5].map((i) => [i, rec]));
const kept = (page) => page.evaluate(() => JSON.stringify(["lsOk", "lsSp", "lsAt", "lsTry", "lsFin", "lastDeck"].map((k) => LS.get(k, ""))));

test("someone new: no drills and no pick yet, the extras open and none called New", async () => {
  const { page, context, errors } = await open();
  await tab(page);
  assert.match(await page.innerText("#prm"), /The drills use words you have met/);
  assert.equal(await page.locator("#prm .pr-one .lp-row").count(), 0);
  assert.equal(await row(page, "Extra questions").count(), 1);
  assert.equal(await page.locator("#prm .pr-n").count(), 0);
  await page.getByText("To today’s ride").click();
  assert.equal(await page.evaluate(() => cur_()), "home");
  assert.deepEqual(errors, []);
  await context.close();
});

test("every lesson's extras are there from the start, and only those of parts reached are called New or offered", async () => {
  const { page, context, errors } = await open({ h: met, local: { lsOk: JSON.stringify({ "b1.l01.t2": 1 }) } });
  const has = (f) => page.evaluate((f) => prNow.items.filter((x) => !f || x.met).map((x) => x.kind + x.g.at(-1)).sort(), f);
  await tab(page);
  assert.deepEqual(await has(), ["char1", "char2", "gram1", "gram2", "more1", "more2", "read1", "read2"]);
  assert.deepEqual(await has(true), ["char1", "read1"], "the grammar isn't done yet");
  // an extra answered in a lesson not reached doesn't count as reaching it
  await page.evaluate(() => LS.set("lsOk", JSON.stringify({ "b1.l01.t2": 1, "b1.l02.oq1.1": 1 })));
  assert.equal(await page.evaluate(() => rideBegun("B1L02")), false);
  assert.deepEqual(errors, []);
  await context.close();
});

test("a culture card is no step of its lesson; read on Practise it is ticked, and nothing of the lesson moves", async () => {
  const { page, context, errors } = await open({ h: met, local: done1 });
  assert.deepEqual(await page.evaluate(async () => lsCuts((await prLesson("B1L01")).parts[0]).map((s) => s.key).filter((k) => /^x|char/.test(k))), ["xu"]);
  const was = await kept(page);
  await tab(page);
  await row(page, "Short reads").click();
  assert.match(await row(page, "Tea in lesson 1").innerText(), /New/);
  await row(page, "Tea in lesson 1").click();
  await page.waitForFunction(() => cur_() === "ls" && ls.l);
  assert.match(await page.innerText("#lsm"), /People drink 茶/);
  await page.click("#lsnx");
  await page.locator("#lsm .ls-op", { hasText: "tea" }).click();
  await page.click("#lsnx");
  await page.waitForFunction(() => cur_() === "prac");
  await page.waitForSelector("#prm .pr-ok");
  assert.doesNotMatch(await row(page, "Tea in lesson 1").innerText(), /New/);
  assert.equal(await kept(page), was);
  await page.click("#prbk");
  assert.match(await page.innerText("#prh"), /^Practise/);
  assert.deepEqual(errors, []);
  await context.close();
});

test("a day planned before the cards moved still runs its whole part", async () => {
  const { page, context, errors } = await open({ h: met });
  await page.evaluate(() => openLesson("B1L01", "d1"));
  await page.waitForFunction(() => cur_() === "ls" && ls.l);
  assert.deepEqual(await page.evaluate(() => {
    const p = ls.l.parts[0];
    lsw.steps = lsCuts(p);
    return [lsToday(p, { a: "text", z: "xc" }) >= 0, lsw.late.size, lsToday(p, { a: "xc" })];
  }), [true, 0, 0]);
  assert.deepEqual(errors, []);
  await context.close();
});

test("extra questions are kept as the lesson keeps them; a grammar point opens alone; back goes list, tab, Home", async () => {
  const { page, context, errors } = await open({ h: met, local: done1 });
  await tab(page);
  // the day's pick can be the same thing: the list is the row in its own card
  await page.locator("#prm .lp-crd:not(.pr-one) .lp-row", { hasText: "Extra questions" }).click();
  await row(page, "More of lesson 1").click();
  await page.waitForFunction(() => cur_() === "ls" && ls.l);
  await page.locator("#lsm .ls-op", { hasText: "right" }).click();
  await page.click("#lsnx");
  await page.waitForFunction(() => cur_() === "prac");
  assert.equal(await page.evaluate(() => lsDone("b1.l01.g2")), true);
  await page.evaluate(() => prac("gram"));
  await row(page, "Point of lesson 1").click();
  await page.waitForFunction(() => cur_() === "ls" && ls.l);
  assert.equal(await page.innerText("#lsnx"), "Done");
  await page.click("#lsnx");
  await page.waitForFunction(() => cur_() === "prac");
  await page.goBack();
  await page.waitForFunction(() => cur_() === "prac" && !prView);
  await page.goBack();
  await page.waitForFunction(() => cur_() === "home");
  assert.deepEqual(errors, []);
  await context.close();
});

test("an extra is also at its place in the book: at its station, and after its part in the lesson's stops", async () => {
  const { page, context, errors } = await open({ h: met, local: { lsOk: JSON.stringify({ "b1.l01.t2": 1 }) } });
  const station = async (g) => {
    await page.evaluate(async (x) => {
      await openDeck("d1");
      await lpLoad(x, false);
      lpPick(lpS.findIndex((s) => s.g === x && s.k === "les"));
      lpPanel();
    }, g);
  };
  await station("B1L01");
  const rows = page.locator("#lpxt .lp-row");
  const firsts = () => rows.locator("b").allInnerTexts();
  assert.equal((await firsts()).includes("Tea in lesson 1"), true);
  assert.equal((await firsts()).includes("More of lesson 1"), true, "there before its part is done");
  assert.doesNotMatch(await rows.filter({ hasText: "More of lesson 1" }).innerText(), /New/);
  assert.match(await rows.filter({ hasText: "Tea in lesson 1" }).innerText(), /Culture, after Dialogue 2[\s\S]*New/);
  await station("B1L02");
  assert.equal((await firsts()).includes("More of lesson 2"), true, "a lesson not begun has them too");
  assert.doesNotMatch(await page.innerText("#lpxt"), /New/);
  await station("B1L01");
  const was = await kept(page);
  const read = async () => {
    await page.waitForFunction(() => cur_() === "ls" && ls.solo && lsw.steps.length);
    await page.click("#lsnx");
    await page.locator("#lsm .ls-op", { hasText: "tea" }).click();
    await page.click("#lsnx");
  };
  await rows.filter({ hasText: "Tea in lesson 1" }).click();
  await read();
  await page.waitForFunction(() => cur_() === "dk");
  assert.doesNotMatch(await rows.filter({ hasText: "Tea in lesson 1" }).innerText(), /New/);
  assert.equal(await kept(page), was);
  await page.evaluate(async () => {
    await openLesson("B1L01", "d1");
    lsHub(0);
  });
  const order = await page.locator("#lsm .ls-line li").allInnerTexts();
  assert.match(order[0], /Dialogue 2/);
  assert.ok(order.findIndex((x) => /Extra: Tea in lesson 1/.test(x)) < order.findIndex((x) => /Grammar/.test(x)), "right after its dialogue");
  const mid = await kept(page);
  await page.getByText("Extra: Tea in lesson 1").click();
  await read();
  await page.waitForFunction(() => cur_() === "ls" && !ls.solo && lsw.v === "hub");
  assert.equal(await kept(page), mid);
  assert.deepEqual(errors, []);
  await context.close();
});

test("the drills ask only words met, and lead back to Practise, left early or ended", async () => {
  const { page, context, errors } = await open({ h: met, local: done1 });
  await tab(page);
  await row(page, "Flashcards").click();
  await page.waitForFunction(() => cur_() === "quiz");
  assert.deepEqual(await page.evaluate(() => {
    const h = new Set(prNow.met.map((i) => prNow.d.cards[i].h));
    return [cur, ...queue].filter((x) => x.intro || !h.has(x.c.h)).map((x) => x.c.h);
  }), [], "no new words");
  await page.evaluate(() => appBack());
  await page.waitForFunction(() => cur_() === "prac");
  await page.evaluate(() => { prLast = "listen"; fromPrac = true; return finishSession({ right: 3, total: 4, kind: "mw", title: "Measure words" }); });
  assert.equal(await page.innerText("#lsnx"), "Back to Practise");
  await page.click("#lsnx");
  await page.waitForFunction(() => cur_() === "prac");
  assert.equal(await page.evaluate(() => fromPrac), false);
  assert.deepEqual(errors, []);
  await context.close();
});

test("one pick: what is missed or new, the same one until it is started; Home offers it only once the day is done", async () => {
  const { page, context, errors } = await open({ h: met, local: done1 });
  assert.equal(await page.locator("#tdpr").count(), 0, "the day isn't done");
  const r = await page.evaluate(async () => {
    const b = await prBook((await dbAll("decks"))[0], { id: "d1", c: {}, m: {} });
    const base = { ...b, met: [], items: [], weak: 0, tones: 0 };
    const read = b.items.filter((x) => x.kind === "read");
    const a = [prPick(base), prPick({ ...base, tones: 3 }).k, prPick({ ...base, weak: 5 }).k, prPick({ ...base, items: read }).t];
    prMark("weak");
    return [...a, prPick({ ...base, weak: 5 })];
  });
  assert.deepEqual(r, [null, "tone", "weak", "Tea in lesson 1", null]);
  await page.evaluate(() => { LS.set("rideD", today()); return home(); });
  await page.waitForSelector("#tdpr");
  assert.match(await page.innerText("#tdpr"), /順路[\s\S]*only if you like/);
  await page.click("#tdpr");
  await page.waitForFunction(() => ["ls", "tn", "quiz", "sk", "mw"].includes(cur_()));
  assert.deepEqual(errors, []);
  await context.close();
});

test("no sideways scroll and nothing cut, on a narrow phone and a computer", async () => {
  for (const [width, height] of [[360, 740], [1024, 768], [1440, 900]]) {
    const { page, context, errors } = await open({ h: met, local: done1, device: undefined, viewport: { width, height } });
    await tab(page);
    for (const v of ["", "read", "gram"]) {
      await page.evaluate((x) => prac(x), v);
      await page.waitForSelector("#prm .lp-row");
      assert.deepEqual(await page.evaluate(() => [document.documentElement.scrollWidth > innerWidth, [...document.querySelectorAll("#prm b, #prm small")].filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== "inline").map((e) => e.textContent)]), [false, []], width + " " + v);
    }
    assert.deepEqual(errors, []);
    await context.close();
  }
});
