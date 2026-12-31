/* Reviews where the app picks the question (src/ask.ts): meaning, listening, pinyin, writing, on one schedule. */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { serveApp, openApp, closeBrowser, fixture, seed } from "./helpers/app.mjs";
import { startApi } from "./helpers/api.mjs";

const DAY = 864e5;
const T0 = Date.now() - 3 * DAY;
/** a record due now, at step b */
const R = (b, s = 4, x = {}) => ({ b, d: Date.now() - DAY, s, r: s, w: 0, t: T0, ...x });
const NAMES = new Set(["陳月美", "李明華", "王開文"]);
let app, cards;
before(async () => {
  app = await serveApp();
  cards = (await fixture("cards.json")).map((c, i) => ({ ...c, a: i + ".mp3", ...(NAMES.has(c.h) ? { nm: 1 } : {}) }));
});
after(async () => {
  await closeBrowser();
  await app.close();
});
const at = (h) => cards.findIndex((c) => c.h === h);
/** Home with these words due; h: the hanzi records, by word */
async function open({ h = {}, m = {}, local = {}, deck = cards, name, ...o } = {}) {
  const x = await openApp(app, o);
  const by = (r) => Object.fromEntries(Object.entries(r).map(([w, v]) => [at(w), v]));
  await seed(x.page, { cards: deck, ...(name ? { name } : {}), prog: { m: { ...Object.fromEntries(Object.entries(m).map(([k, r]) => [k, by(r)])), h: by(h) } }, local: { ob: "1", tipx: "1", ap: "0", stampsInit: "1", stamps: "{}", ask4: "1", ...local } });
  await x.page.evaluate(() => { window.said = []; aud.play = async () => { said.push(aud.src); }; window.getUrl = async (n) => "data:audio/mpeg," + n; });
  return x;
}
const go = async (page) => {
  await page.evaluate(() => runPile());
  await page.waitForFunction(() => cur_() === "quiz" && cur);
};
/** what is on screen: the question, the word asked, the strip */
const see = (page) => page.evaluate(() => ({ k: document.getElementById("ask").dataset.k, h: cur.c.h, cap: document.querySelector(".wp-cap")?.textContent, strip: document.querySelector(".wp-s")?.textContent }));
/** answers the word asked, right or not */
const pick = (page, ok) => page.evaluate((ok) => {
  shownAt = 0;
  const b = [...document.querySelectorAll("#ask .wp-k .ls-op")];
  b[ask.o.findIndex((c) => (c === cur.c) === ok)].click();
}, ok);
const type = async (page, v) => {
  await page.fill("#askin", v);
  await page.evaluate(() => askCheck());
};
/** once the last answer is saved */
const kept = (page) => page.evaluate(async () => { await lastRec?.p; await new Promise((r) => setTimeout(r, 50)); });
const rec = async (page, h, m = "h") => (await kept(page), page.evaluate(([i, m]) => dbGet("prog", "d1").then((p) => (p.m[m] || {})[i]), [at(h), m]));
const revs = async (page) => (await kept(page), page.evaluate(() => dbAll("revs").then((a) => a.sort((x, y) => x.t - y.t).map((r) => r.mode + r.g))));
const tomorrow = () => new Date(new Date().setHours(0, 0, 0, 0) + 36e5 * 25).toLocaleDateString("sv");
const dayOf = (t) => new Date(t).toLocaleDateString("sv");

test("how well a word is known picks its question; the answers stay on one schedule, and the review log says which was asked", async () => {
  const { page, errors } = await open({ h: { 你: R(0), 來: R(1), 小姐: R(2), 咖啡: R(3) } });
  await go(page);
  const got = {};
  for (let i = 0; i < 4; i++) {
    const q = await see(page);
    got[q.h] = q.k;
    if (q.k === "p") {
      await type(page, "xiao3jie3");
    } else {
      assert.equal(await page.evaluate(() => ask.o.length), 4);
      await pick(page, true);
    }
    await page.waitForTimeout(30);
  }
  assert.deepEqual(got, { 你: "m", 來: "l", 小姐: "p", 咖啡: "w" });
  await page.waitForFunction(() => cur_() === "ls");
  assert.match(await page.textContent("#lsm"), /4 of 4 words kept/);
  assert.deepEqual((await revs(page)).sort(), ["e3", "h3", "l3", "p3"]);
  for (const [w, b] of [["你", 1], ["來", 2], ["小姐", 3], ["咖啡", 4]]) {
    const r = await rec(page, w);
    assert.deepEqual([r.b, r.s], [b, 5], w);
    assert.ok(r.d > Date.now());
  }
  assert.deepEqual(await page.evaluate(() => dbGet("prog", "d1").then((p) => Object.keys(p.m))), ["h"], "one schedule");
  assert.deepEqual(errors, []);
  await page.context().close();
});

test("a ride of new words only says how many: none of them has waited", async () => {
  const { page } = await open();
  await page.click("#allbtn");
  await page.waitForFunction(() => cur_() === "quiz" && cur);
  assert.match((await see(page)).strip, /^\d+ words\.$/);
  await page.context().close();
});

test("right goes straight on: the word before slides into the strip with its stamp and its day; a second tap is not an answer", async () => {
  const { page } = await open({ h: { 你: R(0), 來: R(0, 4, { d: Date.now() - 5e6 }) } });
  await go(page);
  assert.match((await see(page)).strip, /^2 words\. The ones that wait longest come first\.$/);
  await page.evaluate(() => { shownAt = performance.now(); document.querySelector("#ask .wp-k .ls-op").click(); });
  assert.equal(await page.evaluate(() => checked), false, "a tap within the first moment");
  await pick(page, true);
  await page.waitForFunction(() => /in \d+ days/.test(document.querySelector(".wp-s em")?.textContent));
  const s = await see(page);
  assert.equal(s.h, "來");
  assert.match(s.strip, /你nǐ.*you/);
  assert.equal(await page.$$eval(".wp-s .ik.ok", (x) => x.length), 1);
  await page.context().close();
});

test("missed: both words side by side, back three cards on as an easier question; right then, it is 有進步 and still first tomorrow", async () => {
  const { page } = await open({ h: { 來: R(1), 你: R(0, 4, { d: Date.now() - 5e6 }), 是: R(0, 4, { d: Date.now() - 4e6 }), 我: R(0, 4, { d: Date.now() - 3e6 }) } });
  await go(page);
  assert.equal((await see(page)).k, "l");
  await page.waitForFunction(() => said.length);
  assert.equal(await page.evaluate(() => said.length), 1, "a listening question says its word, also with sounds after answers off");
  await pick(page, false);
  const t = await page.textContent(".wp-n");
  assert.match(t, /Not yet.*It comes back in 3 cards, as an easier question\./);
  assert.match(t, /Answer.*來.*to come.*You picked/);
  assert.equal(await page.$$eval(".wp-n .ik.bad", (x) => x.length), 1);
  const r = await rec(page, "來");
  assert.deepEqual([r.b, r.w], [0, 1]);
  await page.click(".wp-n .btn");
  assert.match((await see(page)).strip, /來.*comes back$/);
  for (const w of ["你", "是", "我"]) {
    assert.equal((await see(page)).h, w);
    await pick(page, true);
  }
  const again = await see(page);
  assert.deepEqual([again.h, again.k], ["來", "m"]);
  assert.match(again.cap, /Second try, easier/);
  await pick(page, true);
  await page.waitForFunction(() => cur_() === "ls");
  assert.match(await page.textContent("#lsm"), /3 of 4 words kept/);
  assert.equal((await rec(page, "來")).s, 5, "the second try isn't another answer");
  assert.equal((await revs(page)).length, 4);
  await page.context().close();
});

test("tones left out get one more go, then the word comes back tomorrow; a wrong tone is wrong and is named", async () => {
  const { page } = await open({ h: { 小姐: R(2), 咖啡: R(2, 4, { d: Date.now() - 5e6 }), 喜歡: R(2, 4, { d: Date.now() - 4e6 }) } });
  await go(page);
  await page.evaluate(() => askCheck());
  assert.equal(await page.evaluate(() => checked), false, "Check with nothing typed is no answer");
  await type(page, "xiaojie");
  assert.match(await page.textContent("#ask"), /The letters are right\. Now the tones/);
  assert.equal((await rec(page, "小姐")).s, 4, "not an answer yet");
  await page.evaluate(() => document.querySelectorAll(".wp-t button")[2].click());
  assert.equal(await page.inputValue("#askin"), "xiǎojie");
  await page.evaluate(() => { document.querySelectorAll(".wp-t button")[2].click(); askCheck(); });
  await page.waitForFunction(() => cur.c.h === "咖啡");
  await page.waitForFunction(() => document.querySelector(".wp-s em").textContent === "tomorrow");
  const r = await rec(page, "小姐");
  assert.deepEqual([r.b, r.s, dayOf(r.d)], [2, 5, tomorrow()]);
  // numbers become marks as they are typed
  await page.fill("#askin", "ka1");
  assert.equal(await page.inputValue("#askin"), "kā");
  await type(page, "ka1fei2");
  const t = await page.textContent(".wp-n");
  assert.match(t, /You typed.*fēi is tone 1/);
  assert.equal(await page.$$eval(".wp-n .ls-c.del", (x) => x.map((e) => e.textContent).join()), "féi");
  assert.equal((await rec(page, "咖啡")).tw, 1);
  assert.equal(await page.evaluate(() => JSON.parse(LS.get("toneConf"))["1>2"]), 1);
  // the grader was wrong: counted right after all
  await page.click(".wp-ov");
  await page.waitForFunction(() => cur.c.h === "喜歡");
  const k = await rec(page, "咖啡");
  assert.deepEqual([k.b, k.w], [3, 0]);
  assert.equal(await page.evaluate(() => queue.length), 0, "and it doesn't come back in this ride");
  await page.context().close();
});

test("the light tone is a dot before its syllable, tapped or typed as 5, and judged as before", async () => {
  const { page } = await open({ h: { 喜歡: R(2) } });
  await go(page);
  const tone = (n) => page.evaluate((n) => document.querySelectorAll(".wp-t button")[n - 1].click(), n);
  const box = () => page.inputValue("#askin");
  await page.fill("#askin", "xi3huan");
  await tone(5);
  assert.equal(await box(), "xǐ·huan");
  await tone(5);
  assert.equal(await box(), "xǐ·huan", "one dot, however often");
  await tone(1);
  assert.equal(await box(), "xǐhuān", "another tone takes the dot away");
  await page.fill("#askin", "xi3huan5");
  assert.equal(await box(), "xǐ·huan");
  await page.press("#askin", "End");
  await page.press("#askin", "Backspace");
  await page.keyboard.type("n ma5");
  assert.equal(await box(), "xǐ·huan ·ma");
  // the grader reads the dot as it read the 5
  const judged = await page.evaluate(() => [["péng·you", "péngyou"], ["péng·you", "péngyǒu"], ["xǐ·huan", "xǐhuan"], ["xǐ·huan", "xǐhuān"], ["·ma", "ma"]]
    .map(([v, a]) => pyGrade(v, a) + " " + pyGrade(v.replace(/·(\p{L}+)/u, "$15"), a)));
  assert.deepEqual(judged, ["ok ok", "warn warn", "ok ok", "warn warn", "ok ok"]);
  await page.context().close();
});

test("a light tone already dotted is passed over when tapping the missing tones", async () => {
  const { page } = await open({ h: { 喜歡: R(2) } });
  await go(page);
  await page.fill("#askin", "xihuan5");
  assert.equal(await page.inputValue("#askin"), "xi·huan");
  await page.evaluate(() => { ask.st = "tones"; document.querySelectorAll(".wp-t button")[2].click(); });
  assert.equal(await page.inputValue("#askin"), "xǐ·huan");
  await page.context().close();
});

test("“I don’t know” counts as missed and shows the answer; Undo takes an answer back and asks it again", async () => {
  const { page } = await open({ h: { 咖啡: R(3), 你: R(0, 4, { d: Date.now() - 5e6 }) } });
  await go(page);
  await page.evaluate(() => [...document.querySelectorAll(".wp-f button")].find((b) => /know/.test(b.textContent)).click());
  assert.match(await page.textContent(".wp-n"), /Answer.*咖.*coffee/);
  assert.equal(await page.$$eval(".wp-n .yo,.wp-ov", (x) => x.length), 0);
  await page.click("#undo");
  await page.waitForFunction(() => !checked && cur.c.h === "咖啡");
  assert.deepEqual([(await rec(page, "咖啡")).b, (await revs(page)).length], [3, 0]);
  assert.equal((await see(page)).k, "w");
  await pick(page, true);
  await page.click("#undo");
  await page.waitForFunction(() => cur.c.h === "咖啡");
  assert.equal((await rec(page, "咖啡")).b, 3);
  assert.equal(await page.evaluate(() => queue.length), 1);
  // typed instead of picked
  await page.evaluate(() => [...document.querySelectorAll(".wp-f button")].find((b) => /Type it/.test(b.textContent)).click());
  await type(page, "咖啡");
  assert.deepEqual(await revs(page), ["h3"]);
  await page.context().close();
});

test("“Can’t listen now”: no listening until tomorrow, with an Undo; a word without a recording is asked another way", async () => {
  const { page } = await open({ h: { 來: R(1), 你: R(1, 4, { d: Date.now() - 5e6 }), 茶: R(1, 4, { d: Date.now() - 4e6 }) }, deck: cards.map((c) => c.h === "茶" ? { ...c, a: "" } : c) });
  await go(page);
  const press = (re) => page.evaluate((re) => [...document.querySelectorAll("#ask button")].find((b) => new RegExp(re).test(b.textContent)).click(), re);
  await press("listen now");
  let q = await see(page);
  assert.deepEqual([q.h, q.k], ["來", "m"]);
  assert.match(await page.textContent("#ask"), /Sound off today.*No listening questions until tomorrow/);
  await press("^Undo$");
  assert.equal((await see(page)).k, "l");
  await press("listen now");
  await pick(page, true);
  assert.deepEqual([(await see(page)).h, (await see(page)).k], ["你", "m"]);
  assert.doesNotMatch(await page.textContent("#ask"), /until tomorrow/);
  assert.deepEqual(await revs(page), ["e3"]);
  await page.evaluate(() => LS.set("hush", "2020-01-01"));
  await pick(page, true);
  q = await see(page);
  assert.deepEqual([q.h, q.k], ["茶", "m"], "no recording");
  await page.context().close();
});

test("a name with a person of the book is asked by who they are, on the same schedule, and again the same way when missed", async () => {
  const { page, errors } = await open({ h: { 李明華: R(2), 王開文: R(1, 4, { d: Date.now() - 5e6 }) } });
  await page.evaluate(async () => {
    const d = await dbGet("decks", "d1");
    const g = d.cards.find((c) => c.h === "李明華").g;
    const n = acicc(d) + 1;
    const p = (zh, en) => ({ zh, as: [], g, en, say: "", vol: `b${n}t`, page: 1, fig: [0, 0, 1, 1], face: [0, 0, 1, 1] });
    const people = [p("李明華", "a man from Taiwan"), p("陳月美", "a woman from Vietnam"), p("來", "not a name")];
    window.bpVols = () => ({ [`b${n}m`]: { pages: 1, sections: [{ n: 1, from: 1, to: 1 }] } });
    window.lsPage = async (vol) => { if (vol[2] !== "m") throw new Error("offline"); return new Blob([JSON.stringify({ people })]); };
    await askMeet(d);
  });
  await go(page);
  const first = await see(page);
  assert.deepEqual([first.h, first.k, first.cap], ["李明華", "n", "Who is this?"]);
  assert.match(await page.innerText("#ask .wp-q"), /李明華|明/);
  assert.deepEqual((await page.locator("#ask .ppl-o").allInnerTexts()).sort(), ["a man from Taiwan", "a woman from Vietnam"]);
  await pick(page, false);
  assert.match(await page.innerText("#ask .wp-n"), /Not yet[\s\S]*a man from Taiwan[\s\S]*a woman from Vietnam/);
  assert.doesNotMatch(await page.innerText("#ask .wp-n"), /easier/);
  await page.click("#ask .wp-n .btn");
  // someone the book has no picture of: as before
  const second = await see(page);
  assert.deepEqual([second.h, second.k], ["王開文", "l"]);
  await pick(page, true);
  const third = await see(page);
  assert.deepEqual([third.h, third.k], ["李明華", "n"]);
  await pick(page, true);
  assert.equal((await revs(page))[0][0], "e", "the server knows the letter in the log");
  assert.equal((await rec(page, "李明華")).w, 1);
  assert.deepEqual(errors, []);
  await page.context().close();
});

test("a name is heard or spelled, never asked for its English; the choices never mean or sound the same", async () => {
  const { page } = await open({ h: { 李明華: R(0), 王開文: R(3, 4, { d: Date.now() - 5e6 }) } });
  await go(page);
  assert.equal((await see(page)).k, "l");
  assert.deepEqual((await page.$$eval("#ask .ls-op", (b) => b.map((x) => x.firstChild.textContent))).sort(), ["李明華", "王開文", "陳月美"].sort());
  await pick(page, true);
  assert.equal((await see(page)).k, "p");
  assert.doesNotMatch(await page.textContent(".wp-q"), /man from/);
  const bad = await page.evaluate(() => {
    const out = [];
    for (const c of deck.cards) {
      for (const k of ["m", "l", "w"]) {
        for (const x of askOthers(c, k)) {
          if (x.e === c.e || norm(x.p) === norm(c.p) || !!x.nm !== !!c.nm) {
            out.push(c.h + x.h);
          }
        }
      }
    }
    return out;
  });
  assert.deepEqual(bad, []);
  // the same letters in other tones are the first ones to tell apart by ear
  assert.ok(await page.evaluate(() => {
    const c = deck.cards.find((x) => x.h === "是");
    deck.cards.push({ h: "十", p: "shí", e: "ten", g: "B1L05", a: "s" });
    return askOthers(c, "l").some((x) => x.h === "十");
  }));
  await page.context().close();
});

test("the schedule with the most answers is the one that goes on, whatever kind is picked; nothing moves", async () => {
  const { page } = await open({ m: { e: { 你: R(4, 9), 來: R(2, 7) }, p: { 你: R(1, 2, { d: Date.now() + 9 * DAY }) } }, h: { 是: R(1, 1) }, local: { mode: "h" } });
  assert.equal(await page.evaluate(() => rideMode({ id: "d1", name: "ACICC_Book1", cards: [] })), "e");
  await go(page);
  assert.equal(await page.evaluate(() => 1 + queue.length), 2, "the reviews of that schedule");
  const p0 = await rec(page, "你", "p");
  while (await page.evaluate(() => cur_() === "quiz")) {
    const h = (await see(page)).h;
    const k = (await see(page)).k;
    if (k === "p") {
      await type(page, cards[at(h)].p);
    } else {
      await pick(page, true);
    }
    await page.waitForTimeout(30);
  }
  assert.equal((await rec(page, "你", "e")).s, 10);
  assert.deepEqual(await rec(page, "你", "p"), p0);
  await page.context().close();
});

test("own decks, and a kind picked by hand, are asked on the practice screen as before", async () => {
  for (const o of [{ name: "My words" }, { local: { ask4: "0" } }]) {
    const { page } = await open({ h: { 你: R(3) }, ...o });
    await go(page);
    assert.equal(await page.evaluate(() => !!sess.ask || $("quiz").classList.contains("asks")), false);
    assert.equal(await page.$$eval("#ansbox input", (x) => x.length), 1);
    await page.context().close();
  }
});

test("looking back changes nothing, and a word still to come stays covered; keys: 1 to 4, Enter, B, Escape", async () => {
  const { page } = await open({ h: { 你: R(0), 來: R(0, 4, { d: Date.now() - 5e6 }), 是: R(0, 4, { d: Date.now() - 4e6 }) } });
  await go(page);
  const key = (k, x = {}) => page.evaluate(([k, x]) => { shownAt = 0; (document.activeElement || document.body).dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true, ...x })); }, [k, x]);
  await key(String(1 + await page.evaluate(() => ask.o.indexOf(cur.c))));
  assert.equal((await see(page)).h, "來");
  await key(String(1 + await page.evaluate(() => ask.o.findIndex((c) => c !== cur.c))));
  assert.equal((await see(page)).k, "no");
  await page.click(".wp-n .btn");
  assert.equal((await see(page)).h, "是");
  await key("b");
  assert.match(await page.textContent("#ask"), /The card before\. Only looking.*來 is still to come in this ride\. Its answer stays covered/);
  assert.doesNotMatch(await page.textContent("#ask"), /to come[^ ]|lái/);
  await key("b");
  assert.match(await page.textContent("#ask"), /2 cards back.*nǐ.*you/);
  assert.equal(await page.evaluate(() => document.querySelectorAll("#ask #more").length), 1, "its note and strokes");
  await key("Enter");
  assert.equal((await see(page)).h, "是");
  assert.equal(await page.evaluate(() => document.querySelectorAll("#more").length + document.querySelectorAll("#draw").length), 2);
  await key("Escape");
  await page.waitForFunction(() => cur_() === "home", null, { timeout: 5000 });
  await page.context().close();
});

test("a new word in a ride of words is shown first, then asked for its meaning", async () => {
  const { page } = await open({ local: { nn: "2", n: "2" } });
  await page.evaluate(() => openDeck("d1").then(() => { $("si").checked = true; start(); }));
  await page.waitForFunction(() => cur_() === "quiz");
  const q = await see(page);
  assert.equal(q.k, "new");
  await page.click("#ask .wp-f .btn");
  await page.click("#ask .wp-f .btn");
  assert.notEqual((await see(page)).k, "new");
  await page.context().close();
});

test("an answer of a word only heard reaches the other devices; one that was too old to take it reads the log again once", async () => {
  const api = await startApi(app.url.replace(/\/$/, ""));
  const cloud = { api: api.url, googleClientId: api.clientId };
  const sign = async (page) => page.evaluate((c) => onGoogle({ credential: c }), await api.googleToken("ask-l"));
  const A = await open({ cloud, h: { 來: R(1) } });
  await sign(A.page);
  await go(A.page);
  await pick(A.page, true);
  await A.page.evaluate(() => cloudSync(true));
  const B = await open({ cloud });
  await sign(B.page);
  await B.page.evaluate(() => cloudSync(true));
  assert.deepEqual(await revs(B.page), ["l3"]);
  // as an app from before left it: without the answer, and the log marked as read
  await B.page.evaluate(() => tx("revs", "readwrite", (o) => o.clear()).then(() => { LS.set("clRevSince", String(Date.now() + 1e6)); LS.set("lastEdit", String(Date.now())); return cloudSync(true); }));
  assert.deepEqual(await revs(B.page), [], "read once already");
  await B.page.evaluate(() => { LS.set("clRevSince", String(Date.now() + 1e6)); LS.del("revL"); LS.set("lastEdit", String(Date.now())); return cloudSync(true); });
  assert.deepEqual(await revs(B.page), ["l3"]);
  await api.close();
  await A.context.close();
  await B.context.close();
});

test("the tone drill looks the same: right goes straight on, a miss shows both by their tones, and it ends on the one end screen", async () => {
  const { page, errors } = await open({ deck: [...cards, { h: "哪", p: "nà", e: "that", g: "B1L06", a: "n" }] });
  await page.evaluate(() => openDeck("d1").then(() => tnStart()));
  await page.waitForFunction(() => cur_() === "tn");
  const n = await page.evaluate(() => tn.qs.length);
  assert.equal(await page.textContent("#tleft"), `1 / ${n}`);
  assert.match(await page.textContent(".wp-s"), /The tones you mix up come first/);
  const key = (ok) => page.evaluate((ok) => { tn.t = 0; document.body.dispatchEvent(new KeyboardEvent("keydown", { key: String(1 + tn.opts.findIndex((o) => o.ok === ok)), bubbles: true })); }, ok);
  await key(true);
  assert.equal(await page.textContent("#tleft"), `2 / ${n}`);
  assert.match(await page.textContent("#tnask .wp-s"), /1 right$/);
  assert.equal(await page.$$eval("#tnask .wp-s .ik.ok", (x) => x.length), 1);
  const want = await page.evaluate(() => [tn.cur.c.h, wordText(tn.opts.find((o) => !o.ok).w)]);
  await key(false);
  const t = await page.textContent("#tnask");
  assert.match(t, /You heard.*Not yet.*Answer.*You picked/);
  assert.ok(t.includes(want[1]), "what was picked");
  assert.match(await page.textContent("#tnask .ls-why"), /(stays high|rises|dips and rises|falls|is light), .*(stays high|rises|dips and rises|falls|is light)\.$/);
  assert.ok(await page.evaluate(() => Object.keys(tn.conf).length > 0), "the mix-up is counted");
  await page.click("#tnext");
  assert.match(await page.textContent("#tnask .wp-s"), /missed$/);
  for (let i = 2; i < n; i++) {
    await key(true);
  }
  await page.waitForFunction(() => cur_() === "ls");
  assert.match(await page.textContent("#lsm"), new RegExp(`${n - 1} of ${n}`));
  assert.deepEqual(errors, []);
  await page.context().close();
});

/* ---------- the tone drill, offered at the end of a ride ---------- */
/** answers Home's reviews to their end: a word in no is typed that way the first time it is asked, the rest is right */
const through = (page, no) => page.evaluate(async (no) => {
  for (let k = 0; k < 40 && cur_() === "quiz"; k++) {
    const h = cur.c.h;
    const kind = document.getElementById("ask").dataset.k;
    shownAt = 0;
    if (kind === "p" || kind === "w" && !document.querySelector("#ask .wp-k .ls-op")) {
      const v = no[h] || (kind === "p" ? cur.c.p : h);
      delete no[h];
      ask.val = document.getElementById("askin").value = v;
      askCheck();
    } else {
      [...document.querySelectorAll("#ask .wp-k .ls-op")][ask.o.indexOf(cur.c)].click();
    }
    await lastRec.p;
    document.querySelector("#ask .wp-n .btn")?.click();
    await new Promise((r) => setTimeout(r, 20));
  }
}, no);
const count = (page) => page.$eval("#lsm .ls-el>li .ls-w3", (b) => [b.parentElement.querySelector("b").textContent, b.parentElement.querySelector("small").textContent, b.parentElement.querySelector(".ls-dr")?.textContent || ""]);

test("three words missed for their tones alone: the end of the ride offers the tone drill beside the count, and it starts with them", async () => {
  const h = { 你: R(2), 來: R(2), 是: R(2), 小姐: R(2), 咖啡: R(2) };
  const { page, context, errors } = await open({ h });
  await go(page);
  await through(page, { 你: "ni2", 來: "lai4", 是: "shi2", 小姐: "xxx" });
  await page.waitForFunction(() => cur_() === "ls");
  assert.deepEqual(await count(page), ["1 of 5 words kept", "4 to look at again, 3 for tones", "Tone drill"]);
  assert.equal(await page.innerText("#lsnx"), "Home", "the main button stays the way out");
  assert.deepEqual(await page.evaluate(() => dayGet().rv.miss.map(([, i, tn]) => deck.cards[i].h + (tn || "")).sort()), ["你1", "來1", "是1", "小姐"].sort(), "the day knows which were for tones");
  await page.click("#lsm .ls-dr");
  await page.waitForFunction(() => cur_() === "tn");
  assert.deepEqual((await page.evaluate(() => tn.qs.slice(0, 3).map((q) => q.c.h))).sort(), ["你", "來", "是"].sort());
  assert.ok(await page.evaluate(() => tn.qs.length > 3), "and goes on with others");
  await page.click("#tq");
  await page.waitForFunction(() => cur_() === "home", null, { timeout: 5000 });
  assert.deepEqual(errors, []);
  await context.close();
});

test("two for tones and one missed otherwise: no drill offered", async () => {
  const { page, context, errors } = await open({ h: { 你: R(2), 來: R(2), 是: R(2), 咖啡: R(2) } });
  await go(page);
  await through(page, { 你: "ni2", 來: "lai4", 是: "xxx" });
  await page.waitForFunction(() => cur_() === "ls");
  assert.deepEqual(await count(page), ["1 of 4 words kept", "3 to look at again", ""]);
  assert.deepEqual(errors, []);
  await context.close();
});
