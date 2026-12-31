/* One ride (src/ride.ts, src/lesson-steps.ts, src/day.ts): a day is one ride, the lesson and then its reviews.
   The lessons here are made up, never the book's own. With the owner's private files beside the code (plan/lessons) the
   checks over every lesson run on the real ones too. */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { serveApp, openApp, closeBrowser, fixture, seed, ROOT } from "./helpers/app.mjs";
import { startApi } from "./helpers/api.mjs";

const pick = (id) => ({ id, k: "pick", q: "你 來 。", o: ["來", "不 來"] });
/** a lesson of book 1 made of the test deck's own words: two word lists, two dialogues, grammar and practice */
const lesson = (n, cards, x = {}) => {
  const ws = cards.filter((c) => c.g === "B1L0" + n);
  const id = `b1.l0${n}.`;
  const words = { 你: ["nǐ", "you", "N"], 來: ["lái", "to come", "V"], 不: ["bù", "not", "Adv"], ...Object.fromEntries(ws.map((c) => [c.h, [c.p, c.e, c.nm ? "Name" : "N"]])) };
  const [a, b] = [ws.slice(0, 4), ws.slice(4)].map((l) => l.map((c) => c.h));
  return {
    v: 1, book: 1, n, zh: "測試", en: "Test lesson " + n, words,
    parts: [
      { id: id + "t1", type: "text", zh: "對話一", en: "Dialogue 1", lines: [{ who: "甲", zh: "你 來 。", en: "Come." }, { who: "乙", zh: "不 來 。", en: "No." }] },
      { id: id + "v1", type: "vocab", zh: "生詞一", en: "Words 1", words: a },
      { id: id + "t2", type: "text", zh: "對話二", en: "Dialogue 2", lines: [{ who: "甲", zh: "你 不 來 。", en: "You don’t." }] },
      { id: id + "v2", type: "vocab", zh: "生詞二", en: "Words 2", words: b },
      { id: id + "g", type: "sets", zh: "文法", en: "Grammar", sets: [{ zh: "不 ＋ V", en: "Not: 不", text: ["不 says no."], items: [pick(id + "g1.1"), pick(id + "g1.2")] }] },
      { id: id + "w", type: "sets", zh: "練習", en: "Practice", sets: [{ en: "Pick", items: [pick(id + "w1.1")] }] },
    ],
    ...x,
  };
};
/** the book's own lessons, where the private files are */
const REAL = ["b1", "b2", "b3", "b4", "b5", "b6"].map((b) => join(ROOT, "plan", "lessons", b)).filter(existsSync)
  .flatMap((d) => readdirSync(d).filter((f) => /^\d+\.json$/.test(f)).map((f) => JSON.parse(readFileSync(join(d, f), "utf8"))));
const td = () => new Date().toLocaleDateString("sv");

let app, cards;
before(async () => {
  app = await serveApp();
  cards = await fixture("cards.json");
});
after(async () => {
  await closeBrowser();
  await app.close();
});

/** Home with lessons 1 to n open to this account. h: the hanzi records, by card */
async function open({ n = 2, h = {}, local = {}, logs = [], prog = {}, ...o } = {}) {
  const x = await openApp(app, o);
  await seed(x.page, { cards, prog: { m: { h }, ...prog }, logs, local: { ob: "1", tipx: "1", aa: "0", ap: "0", stampsInit: "1", stamps: "{}", lsMl: JSON.stringify({ ok: 5, d: td(), n: 1 }), ...local } });
  await lessons(x.page, Array.from({ length: n }, (_, i) => lesson(i + 1, cards)));
  return x;
}
/** these lessons can be opened, as the server would give them; Home is drawn with them */
const lessons = (page, ls) => page.evaluate((ls_) => {
  window.bpVols = () => ({ b1m: { rev: "a", pages: ls_.length, sections: ls_.map((l) => ({ n: l.n, from: l.n, to: l.n })) } });
  window.lsPage = async (_, k) => new Blob([JSON.stringify(ls_.find((l) => l.n === k))]);
  return home();
}, ls);
const parts = (n, ...ids) => Object.fromEntries(ids.map((x) => [`b1.l0${n}.${x}`, 1]));
/** answers the question or check on the lesson screen */
const say = (page, ok) => page.evaluate((right) => {
  const st = lsw.steps[lsw.s];
  const want = st.it ? lsPlain(st.it.o[0]) : st.w;
  const en = st.w && ls.l.words[st.w][1];
  const bs = [...document.querySelectorAll("#lsm .ls-op")];
  const text = (b) => [b.querySelector(".ls-c")?.getAttribute("aria-label"), [...b.querySelectorAll(".ls-k")].map((k) => k.lastChild.textContent).join(""), b.firstChild.textContent];
  const is = (b) => text(b).some((t) => t && [want, en].includes(t));
  bs.find((b) => is(b) === right).click();
}, ok);
const day = (page) => page.evaluate(async () => {
  const l = (await dbGet("log", today())) || { n: 0, ok: 0 };
  return [l.n, l.ok];
});
const onLesson = (page) => page.waitForFunction(() => cur_() === "ls" && ls.l);

/* ---------- 1. answers in a lesson count ---------- */
test("a lesson's questions and word checks count as the day's answers: the first try only, once a day", async () => {
  const { page, errors } = await open({ local: { lsOk: JSON.stringify(parts(1, "v1", "t1", "v2", "t2")) } });
  await page.evaluate(() => openLesson("B1L01", "d1"));
  await onLesson(page);
  await page.evaluate(() => lsGo(4));
  await page.click("#lsnx"); // the rule
  await say(page, false);
  assert.deepEqual(await day(page), [1, 0], "a first try, wrong");
  await page.click("#lsnx");
  await say(page, true);
  assert.deepEqual(await day(page), [2, 1]);
  await page.click("#lsnx");
  assert.equal(await page.evaluate(() => lsw.steps[lsw.s].again), 1, "the missed one comes back");
  await say(page, true);
  assert.deepEqual(await day(page), [2, 1], "a second try adds none");
  // opened again the same day
  await page.evaluate(() => { closeLesson(); return openLesson("B1L01", "d1").then(() => { lsw.redo = true; lsGo(4); }); });
  await page.click("#lsnx");
  await say(page, true);
  assert.deepEqual(await day(page), [2, 1], "nor does the same question later today");
  // a word check
  await page.evaluate(() => { lsGo(1); lsw.s = lsw.steps.findIndex((s) => s.k === "try"); lsDraw(); });
  await say(page, true);
  assert.deepEqual(await day(page), [3, 2]);
  assert.equal(await page.evaluate(async () => streak(await logs())), 1, "and keep the streak");
  await page.evaluate(() => home());
  assert.equal(await page.textContent("#hm .tt-f.now span:nth-child(2)"), "3 cards ", "and stand in the timetable");
  assert.deepEqual(errors, []);
});

/* ---------- 2. words before their dialogue ---------- */
/** the order Depart opens a lesson's parts in, from nothing done to all done; was: the part last stood in, by the file */
const walk = (page, l, half, was) => page.evaluate(async ([l, half, was]) => {
  const g = `B${l.book}L${pad2(l.n)}`;
  const spot = g + (half || "");
  LS.set("lsOk", "{}");
  LS.set("lsFin", "{}");
  LS.set("lsAt", JSON.stringify(was < 0 ? {} : { [spot]: was }));
  const old = window.lsPage;
  window.lsPage = async () => new Blob([JSON.stringify(l)]);
  const out = [];
  try {
    for (let i = 0; i < 40; i++) {
      rideBy = Date.now() + 4000;
      const x = await rideLeft({ id: "x", name: "x", cards: Object.entries(l.words).map(([h, [p, e]]) => ({ h, p, e, g })) }, { id: "x", c: {} }, g, half);
      if (!x || x.half !== (half || undefined)) {
        break;
      }
      const at = x.pieces[0].part;
      const p = x.parts[at];
      out.push(p.id);
      lsAdd("lsOk", [p.id, ...(p.sets || []).filter((s) => !s.opt).flatMap((s) => s.items.map((y) => y.id))]);
      LS.set("lsAt", JSON.stringify({ [spot]: at }));
    }
  }
  finally {
    window.lsPage = old;
  }
  return out;
}, [l, half, was]);
function wordsFirst(l, order, name) {
  l.parts.forEach((p, i) => {
    if (p.type === "text" && l.parts[i + 1]?.type === "vocab" && order.includes(p.id)) {
      assert.ok(order.indexOf(l.parts[i + 1].id) >= 0 && order.indexOf(l.parts[i + 1].id) < order.indexOf(p.id), `${name}: ${p.id} opened before its words: ${order}`);
    }
  });
}
test("Depart never opens a dialogue before its words, wherever the lesson was left", async () => {
  const { page, errors } = await open();
  const l = lesson(1, cards);
  for (const was of [-1, 0, 2, 4]) {
    const order = await walk(page, l, undefined, was);
    assert.equal(order.length, l.parts.length, "every part once");
    wordsFirst(l, order, "from " + was);
  }
  for (const real of REAL) {
    const halves = await page.evaluate(([b, n]) => rideHalves(`B${b}L${pad2(n)}`).map((h) => h || 0), [real.book, real.n]);
    for (const h of halves) {
      for (const was of [-1, 0]) {
        wordsFirst(real, await walk(page, real, h || undefined, was), `Book ${real.book} lesson ${real.n}`);
      }
    }
  }
  assert.deepEqual(errors, []);
});

/* ---------- 3. no second "New word" card ---------- */
test("a word met in its lesson is asked straight away; one that wasn't is shown first", async () => {
  const { page, errors } = await open({ local: { lsOk: JSON.stringify(parts(1, "v1")) } });
  const asked = () => page.evaluate(() => [cur, ...queue].map((x) => x.c.h + (x.intro ? " new" : "")));
  await page.evaluate(() => openLesson("B1L01", "d1"));
  await onLesson(page);
  await page.evaluate(() => lsQuiz(["你", "王開文"], true));
  await page.waitForFunction(() => cur_() === "quiz" && cur);
  assert.deepEqual((await asked()).sort(), ["你", "王開文"]);
  assert.match(await page.textContent("#ql"), /^Type the hanzi$|^Pick the hanzi$/);
  // the list of an open lesson not walked through yet, by "Quiz me on these words"
  await page.evaluate(() => openLesson("B1L01", "d1"));
  await onLesson(page);
  await page.evaluate(() => lsQuiz(["來"], false));
  await page.waitForFunction(() => cur_() === "quiz" && cur);
  assert.deepEqual(await asked(), ["來 new"]);
  // and any other ride of new words, as before
  await page.evaluate(() => start());
  assert.match((await asked())[0], / new$/);
  assert.deepEqual(errors, []);
});

/* ---------- 4. words met in a lesson become review cards ---------- */
const recs = (page, m = "h") => page.evaluate(async (k) => {
  await metQ;
  const p = await dbGet("prog", "d1");
  return Object.fromEntries(Object.entries(p.m?.[k] || {}).map(([i, r]) => [i, [r.s, r.t, Math.round((r.d - sod()) / DAY)]]));
}, m);
/** walks through the open word list, every check right */
const wordsDone = async (page) => {
  for (let i = 0; i < 40 && await page.evaluate(() => lsw.v === "part"); i++) {
    if (await page.evaluate(() => lsw.steps[lsw.s].k === "try")) {
      await say(page, true);
    }
    // how tones change comes among the words, with questions of its own
    await page.evaluate(() => {
      const st = lsw.steps[lsw.s];
      if (st.k === "tsaid") {
        [...document.querySelectorAll("#lsm .ls-op")].find((b) => b.textContent.includes(TONE_RULES[st.w].ask[st.n].p)).click();
      }
    });
    await page.evaluate(() => {
      while (lsw.mile.length) {
        lsw.mile.pop();
      }
    });
    await page.click("#lsnx");
  }
};
const OLD = { b: 3, d: new Date().setHours(1, 0, 0, 0) + 9 * 864e5, s: 4, r: 4, w: 0, t: Date.now() - 864e5 };

test("a word checked in its lesson has a card for tomorrow; one practised before is known, and its day doesn't move", async () => {
  const { page, errors } = await open({ h: { 3: OLD } });
  await page.evaluate(() => depart());
  await onLesson(page);
  assert.deepEqual(await recs(page), { 3: [4, OLD.t, 9] }, "seeing a word makes nothing yet");
  const known = async () => [await page.evaluate(() => lsw.steps[lsw.s].w), await page.locator(".ls-know").count()];
  assert.deepEqual(await known(), ["陳月美", 0]);
  for (let i = 0; i < 3; i++) {
    await page.click("#lsnx");
  }
  assert.deepEqual(await known(), ["你", 1]);
  assert.match(await page.textContent(".ls-know"), /You know this one/);
  await wordsDone(page);
  assert.deepEqual(await recs(page), { 0: [0, 0, 1], 1: [0, 0, 1], 2: [0, 0, 1], 3: [4, OLD.t, 9] });
  assert.equal(await page.evaluate(() => newCount()), 0, "not one of the day's new words to type");
  // walked through again: nothing changes
  await page.evaluate(() => metAdd("d1", "B1L01", ["你", "陳月美"]));
  assert.deepEqual((await recs(page))[3], [4, OLD.t, 9]);
  // the next day: the word missed in the lesson first, no "New word" card, and the answer is its first
  await page.evaluate(async () => {
    const p = await dbGet("prog", "d1");
    for (const i of [0, 1, 2]) {
      p.m.h[i].d = Date.now() - 1000;
    }
    p.m.h[3].d = Date.now() - 9 * DAY;
    await dbPut("prog", p);
    LS.set("lsTry", JSON.stringify({ B1L01: { n: 9, ok: 5, miss: { 王開文: 2, 李明華: 1 } } }));
    await home();
    await depart(ride.stops.findIndex((s) => s.k === "rev"));
  });
  await page.waitForFunction(() => cur_() === "quiz" && cur);
  assert.deepEqual(await page.evaluate(() => [cur, ...queue].map((x) => x.c.h + (x.intro ? " new" : ""))), ["王開文", "李明華", "陳月美", "你"]);
  assert.equal(await page.locator("#qtag .qnew").count(), 0);
  const el = await page.evaluate(async () => {
    const rv = await record(cur.i, "h", true, false, false);
    return [rv.el, prog.m.h[cur.i].s, newCount()];
  });
  assert.deepEqual(el, [0, 1, 0], "no gap before a first answer");
  assert.deepEqual(errors, []);
});

test("lessons finished before: five of their words a day, the oldest first, only on a day with room", async () => {
  const local = { lsFin: JSON.stringify({ B1L01: 1, B1L02: 1 }) };
  const { page, errors } = await open({ n: 3, local, h: { 1: OLD } });
  assert.deepEqual(Object.keys(await recs(page)), ["0", "1", "2", "3", "4", "5"], "five more, lesson 1's");
  await page.evaluate(() => home());
  assert.equal(Object.keys(await recs(page)).length, 6, "once a day");
  await page.evaluate(() => { LS.set("metJ", "2020-01-01|5"); return home(); });
  assert.deepEqual(Object.keys(await recs(page)), ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10"]);
  const full = await open({ n: 3, local: { ...local, "n@d1": "2" }, h: { 1: { ...OLD, d: 1 }, 2: { ...OLD, d: 1 } } });
  assert.equal(Object.keys(await recs(full.page)).length, 2, "a full day takes none");
  const off = await open({ n: 3, local: { ...local, ln: "0" } });
  assert.deepEqual(await recs(off.page), {}, "nor does Learn new words off");
  assert.deepEqual([...errors, ...full.errors, ...off.errors], []);
});

test("a met word and a real answer from another device: the answer wins in both orders, and a met word reaches the other one", async () => {
  const api = await startApi(app.url);
  try {
    const met = { b: 0, d: Date.now() + 864e5, s: 0, r: 0, w: 0, t: 0 };
    const at = 1_796_300_000_000;
    const real = { b: 1, d: at + 864e5, s: 1, r: 1, w: 0, t: at };
    const device = async (h, rs) => {
      const o = await openApp(app, { cloud: { api: api.url, googleClientId: api.clientId } });
      await seed(o.page, { cards, prog: { m: { h }, ...(rs ? { rs } : {}) }, logs: [] });
      await o.page.evaluate((c) => onGoogle({ credential: c }), await api.googleToken("met"));
      return o;
    };
    const A = await device({ 0: met, 1: real, 2: met });
    const B = await device({ 0: real, 1: met });
    const C = await device({}, Date.now() - 1000);
    const has = (o) => o.page.evaluate(async () => {
      await cloudSync();
      const R = (await dbGet("prog", "d1")).m.h;
      return [0, 1, 2].map((i) => R[i]?.s ?? -1);
    });
    assert.deepEqual(await has(A), [1, 1, 0]);
    assert.deepEqual(await has(B), [1, 1, 0]);
    assert.deepEqual(await has(C), [-1, -1, 0], "a book reset here before the word was met: it is met all the same");
    assert.deepEqual(await A.page.evaluate(() => cloudSync()), { pushed: 0, pulled: 0 });
    assert.deepEqual([...A.errors, ...B.errors, ...C.errors], []);
  } finally {
    await api.close();
  }
});

/* ---------- 5. the day's plan ---------- */
/** a lesson with everything a lesson can have: several word lists, a long set, one just short enough, an optional one */
const long = () => {
  const l = lesson(1, cards);
  const w = Array.from({ length: 17 }, (_, i) => "字" + i);
  const id = "b1.l01.";
  const set = (n, k, x) => ({ en: "Set " + n, items: Array.from({ length: k }, (_, i) => pick(`${id}x${n}.${i}`)), ...x });
  return { ...l, words: { ...l.words, ...Object.fromEntries(w.map((x) => [x, ["zì", x, "N"]])) }, parts: [
    { id: id + "t1", type: "text", zh: "對話", en: "Dialogue", lines: Array.from({ length: 30 }, () => l.parts[0].lines[0]) },
    { id: id + "v1", type: "vocab", zh: "生詞", en: "Words", words: w },
    { id: id + "g", type: "sets", zh: "文法", en: "Grammar", sets: [set(1, 23, { text: ["A rule."] }), set(2, 12), set(3, 4, { opt: 1 }), set(4, 1, { text: ["Another."] })] },
    { id: id + "w", type: "sets", zh: "練習", en: "Practice", sets: [set(5, 3)] },
  ] };
};
test("the day's plan: every question once, nothing cut in half, no day over its limit, over every lesson", async () => {
  const { page, errors } = await open();
  /* a lesson day by day, each day's pieces done and right */
  const days = (l, half, min, due = 0) => page.evaluate(([l, half, min, due]) => {
    const plan = DAY_PLANS.find((p) => p.min === min);
    const parts = lsFit(l, half || undefined).parts;
    const ok = {};
    const met = new Set();
    const out = [];
    const was = LS.get("lsOk", "{}");
    for (let d = 0; d < 80; d++) {
      LS.set("lsOk", JSON.stringify(ok));
      const left = dayPieces(l, parts, lsPartDone, (p, g) => g.every((w) => met.has(p.id + w)));
      if (!left.length) {
        break;
      }
      const m = dayLesson(plan, due, false);
      const ps = dayPick(left, { min: m, words: plan.words, pause: false });
      const stops = dayStops(l, "B1L01", half || undefined, parts, ps);
      out.push({ m, first: left[0].min, min: daySum(ps), rest: daySum(left) - daySum(ps), stops: stops.map((s) => ({ id: s.id, k: s.k, n: s.n, z: s.z, ws: s.ws, qs: s.qs })), last: ps.at(-1).k === "q" ? 0 : 1, big: Math.max(...ps.map((x) => x.min)) });
      for (const s of stops) {
        s.ws?.forEach((w) => met.add(s.id + w));
        s.qs?.forEach((q) => ok[q] = 1);
        if (!s.z && s.k !== "q") {
          ok[s.id] = 1;
        }
      }
    }
    LS.set("lsOk", was);
    return { days: out, parts: lsOrder(parts).map((i) => ({ id: parts[i].id, words: parts[i].words, lines: parts[i].lines?.length, qs: (parts[i].sets || []).filter((s) => !s.opt).flatMap((s) => s.items.map((x) => x.id)) })) };
  }, [l, half, min, due]);
  const check = (r, min, name) => {
    const all = r.days.flatMap((d) => d.stops);
    assert.ok(r.days.length < 80, name + ": it ends");
    assert.deepEqual(all.flatMap((s) => s.qs || []).sort(), r.parts.flatMap((p) => p.qs).sort(), name + ": each question once");
    assert.deepEqual(all.flatMap((s) => (s.ws || []).map((w) => s.id + w)).sort(), r.parts.flatMap((p) => (p.words || []).map((w) => p.id + w)).sort(), name + ": each word once");
    assert.deepEqual(all.filter((s) => s.k === "t").map((s) => s.id), r.parts.filter((p) => p.lines).map((p) => p.id), name + ": each dialogue whole, once");
    // the order of the lesson, so a dialogue only after all its words
    const order = r.parts.map((p) => p.id);
    all.forEach((s, i) => assert.ok(!i || order.indexOf(all[i - 1].id) <= order.indexOf(s.id), name + ": in order"));
    r.days.forEach((d, i) => {
      const words = d.stops.reduce((a, s) => a + (s.k === "w" ? s.n : 0), 0);
      assert.ok(words <= { 10: 8, 20: 15, 40: 30 }[min], `${name}: day ${i + 1} has ${words} new words`);
      assert.ok(d.min <= Math.max(d.first, d.m * 1.35) + 3.01, `${name}: day ${i + 1} takes ${d.min} of ${d.m}`);
      assert.ok(!d.rest || d.rest > 3 || words, `${name}: ${d.rest} minutes left over on day ${i + 1}`);
    });
  };
  check(await days(long(), 0, 20), 20, "made up");
  for (const l of REAL) {
    const halves = await page.evaluate(([b, n]) => rideHalves(`B${b}L${pad2(n)}`).map((h) => h || 0), [l.book, l.n]);
    for (const h of halves) {
      for (const [min, due] of [[10, 16], [20, 0], [20, 32], [40, 64]]) {
        check(await days(l, h, min, due), min, `Book ${l.book} lesson ${l.n}, ${min} minutes`);
      }
    }
  }
  assert.deepEqual(errors, []);
});

test("after a dialogue, three of its lines aloud: skippable, never graded, the microphone may be refused", async () => {
  const { page, context, errors } = await open();
  const talk = Array.from({ length: 7 }, (_, i) => ({ who: "甲乙"[i % 2], zh: i === 3 ? "你 。" : "你 來 不 來 。", en: "Line " + (i + 1) }));
  await lessons(page, [((l) => ({ ...l, parts: l.parts.map((p) => p.id.endsWith("t1") ? { ...p, lines: talk } : p) }))(lesson(1, cards))]);
  await page.evaluate((ok) => {
    localStorage.setItem("lsOk", JSON.stringify(ok));
    localStorage.removeItem("day");
    return home();
  }, parts(1, "v1"));
  assert.equal(await page.textContent("#tdl li:not(.dn) small"), "7 lines, then say three");
  await page.click("#allbtn");
  await onLesson(page);
  await page.evaluate(() => {
    Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia: () => Promise.reject(new DOMException("no", "NotAllowedError")) } });
    window.MediaRecorder = class {};
    lsTo(1);
  });
  assert.deepEqual(await page.evaluate(() => lsw.steps.map((x) => x.key)), ["text", "s1", "s4", "s6"], "from its start, middle and end; the one-word line isn't one");
  assert.match(await page.innerText("#lsm"), /Listen, say it, then compare\.[\s\S]*Line 2/);
  await page.click("#lsm .ls-mic .btn2:not(.hid)");
  await page.waitForFunction(() => /microphone is off/.test($("lsm").textContent));
  assert.equal(await page.innerText("#lsnx"), "Next line");
  // left here: the ride goes on at the same line
  await page.click("#lsnx");
  await page.click("#lsb");
  await page.waitForFunction(() => cur_() === "home" && !ride?.on && ride?.stops.length);
  assert.equal(await page.textContent("#tdl li:not(.dn) small"), "Read, now say three lines");
  await page.click("#allbtn");
  await onLesson(page);
  assert.match(await page.innerText("#lsm"), /Line 5/);
  await page.click("#lsq");
  await page.waitForFunction(() => /Dialogue 1 is done|Today’s lesson is done|Done for today/.test($("lsm").textContent));
  assert.deepEqual(await page.evaluate(() => [lsDone("b1.l01.t1"), LS.get("lsDay", "")]), [true, ""], "done, and no answer counted");
  if (REAL.length) {
    const bad = await page.evaluate((ls_) => ls_.flatMap((l) => l.parts.filter((x) => x.lines).map((x) => {
      const at = lsAloud(x.lines);
      return at.length === Math.min(3, x.lines.length) && at.every((n, i) => !i || n > at[i - 1]) ? 0 : x.id;
    })).filter(Boolean), REAL.map((l) => ({ parts: l.parts.filter((x) => x.lines) })));
    assert.deepEqual(bad, []);
  }
  assert.deepEqual(errors, []);
  await context.close();
});

test("reviews piled up: no new words until they fit in a day again, a dialogue already known instead; the numbers picked before stay until minutes are", async () => {
  // of lesson 1, and of lessons further on
  const due = (n) => Object.fromEntries(Array.from({ length: n }, (_, i) => [i < 7 ? i : i + 14, { ...OLD, d: 1000 + i }]));
  const sees = (page) => page.$$eval("#tdl button", (bs) => bs.map((b) => b.querySelector("b").textContent.trim() + ": " + b.querySelector("small").textContent));
  const past = [{ id: "2020-01-01", n: 5, ok: 5 }];
  // two word lists and their dialogues of lesson 1 done; lesson 2 is next
  const local = { lsFin: JSON.stringify({ B1L01: 1 }), lsOk: JSON.stringify(parts(1, "t1", "v1", "t2", "v2")), "n@d1": "10" };
  const a = await open({ local, logs: past, h: due(21) });
  assert.deepEqual(await sees(a.page), ["對話二 Dialogue 2 again: No new words today", "複習 Reviews: 10 of 21, 3 min"]);
  const b = await open({ local, logs: past, h: due(20) });
  assert.equal((await sees(b.page))[0], "生詞一 Words 1: 4 words");
  assert.equal(await b.page.evaluate(() => dayPlanOf("d1").min), 20);
  const c = await open({ local: { ...local, mins: "10" }, logs: past, h: due(21) });
  assert.equal((await sees(c.page)).at(-1), "複習 Reviews: 16 of 21, 4 min");
  // the plan stays all day, with what is done
  await c.page.evaluate(() => depart());
  await onLesson(c.page);
  await wordsDone(c.page);
  await c.page.evaluate(() => { closeLesson(); return homeNow; });
  assert.match((await sees(c.page))[0], /^生詞一 Words 1: 4 words$/);
  assert.equal(await c.page.textContent("#tdl .dn .rl-m"), "Done");
  assert.deepEqual([...a.errors, ...b.errors, ...c.errors], []);
});

test("one missed day in seven is forgiven, two in a row end the streak, and no streak gets shorter by it", async () => {
  const { page, context, errors } = await open();
  const r = await page.evaluate(() => {
    const t = dayNo(today());
    // days: 1 for a day with an answer, today last
    const m = (days) => Object.fromEntries([...days].map((x, i) => [new Date((t - days.length + 1 + i) * 864e5).toISOString().slice(0, 10), { n: +x }]));
    const of = (days) => [streak(m(days)), bestStreak(m(days))];
    // as it was counted before
    const old = (l) => {
      let n = 0;
      let d = l.at(-1) === "1" ? l.length - 1 : l.length - 2;
      while (l[d] === "1") {
        n++;
        d--;
      }
      return n;
    };
    let shorter = 0;
    for (let i = 0; i < 4096; i++) {
      const l = i.toString(2).padStart(12, "0");
      const [now, best] = of(l);
      shorter += +(now < old(l) || best < Math.max(...l.split("0").map((x) => x.length)));
    }
    return [of("1111"), of("1110"), of("1101"), of("11010"), of("11001"), of("1011101"), of("1011111101"), of("0000"), shorter];
  });
  assert.deepEqual(r, [[4, 4], [3, 3], [3, 3], [3, 3], [1, 2], [4, 4], [8, 8], [0, 0], 0]);
  // the lesson's seven days in a row, with one day off
  assert.deepEqual(await page.evaluate(() => {
    const ago = (n) => new Date((dayNo(today()) - n) * 864e5).toISOString().slice(0, 10);
    const run = (x) => {
      LS.set("lsMl", JSON.stringify({ ok: 9, ...x }));
      inkCount(true);
      return lsMap("lsMl").n;
    };
    return [run({ d: ago(1), n: 3 }), run({ d: ago(2), n: 3 }), run({ d: ago(3), n: 3 }), run({ d: ago(2), n: 3, f: dayNo(today()) - 4 })];
  }), [4, 4, 1, 1]);
  assert.deepEqual(errors, []);
  await context.close();
});

test("a review station comes up in the ride at its place on the line; not passed, lessons go on and it comes again after three days", async () => {
  const fin = (...n) => JSON.stringify(Object.fromEntries(n.map((x) => ["B1L0" + x, 1])));
  const { page, context, errors } = await open({ n: 5, local: { lsFin: fin(1, 2, 3) }, logs: [{ id: "2020-01-01", n: 5, ok: 5 }] });
  const row = () => page.evaluate(() => [...document.querySelectorAll("#tdl li:first-child button")].map((b) => b.querySelector("b").textContent.trim() + ": " + b.querySelector("small").textContent)[0]);
  assert.equal(await row(), "關渡 Review station: Lessons 1–3, 80% for the stamp");
  assert.match(await page.innerText("#tkln"), /關渡\s+Review station, Lessons 1–3/);
  assert.equal(await page.innerText("#allbtn"), "Depart · Review station");
  await page.click("#allbtn");
  await page.waitForFunction(() => cur_() === "ls" && st?.qs.length);
  // left half way: the same question later
  await page.click("#lsnx");
  await page.click("#lsb");
  await page.waitForFunction(() => cur_() === "home" && !ride?.on && ride?.stops.length);
  assert.match(await row(), /: 1 of \d+ questions answered$/);
  const end = (miss) => page.evaluate(async (all) => {
    await depart();
    st.miss = all ? st.qs.map((_, i) => i) : [];
    st.at = st.qs.length - 1;
    st.said = true;
    stNext();
  }, miss);
  await end(true);
  assert.match(await page.innerText("#lsm"), /Not yet[\s\S]*this station comes again in a few days/);
  assert.equal(await page.innerText("#lsnx"), "Go on");
  await page.click("#lsnx");
  await page.waitForFunction(() => /Done for today/.test($("lsm").textContent));
  assert.match(await page.innerText("#lsm"), /a review station\s+關渡 comes again in a few days/);
  // the days after
  const later = (days) => page.evaluate((n) => {
    const f = JSON.parse(localStorage.getItem("stF"));
    f.R25.d = new Date((dayNo(today()) - n) * 864e5).toISOString().slice(0, 10);
    localStorage.setItem("stF", JSON.stringify(f));
    localStorage.removeItem("day");
    localStorage.removeItem("rideD");
    return home();
  }, days);
  await later(3);
  assert.match(await row(), /^生詞一 Words 1/, "the next lesson meanwhile");
  assert.match(await page.innerText("#tkln"), /Lesson 4/);
  await later(4);
  assert.match(await row(), /^關渡 Review station/);
  await end(false);
  assert.match(await page.innerText("#lsm"), /Stamped/);
  assert.ok(await page.evaluate(() => stampsGot()["S:R25"] && !lsMap("stF").R25));
  await later(0).catch(() => undefined);
  assert.deepEqual(errors, []);
  await context.close();
});

test("the last lesson done: the book's test; not passed, three days of a lesson missed and then again; passed, the next book", async () => {
  const { page, context, errors } = await open({ n: 6, logs: [{ id: "2020-01-01", n: 5, ok: 5 }] });
  const set = (x) => page.evaluate((o) => {
    // every lesson of the book, and its reviews but the last
    const at = lineStops(0);
    localStorage.setItem("lsFin", JSON.stringify(Object.fromEntries(at.filter((p) => p.lesson).map((p) => ["B1L" + pad2(p.lesson) + (p.plan.half || ""), 1]))));
    localStorage.setItem("stamps", JSON.stringify(Object.fromEntries(at.filter((p) => p.plan.k === "rev").map((p) => ["S:" + p.code, "2026-01-01"]))));
    localStorage.setItem("lsOk", JSON.stringify({ "b1.l05.t1": 1, "b1.l05.v1": 1, "b1.l05.t2": 1 }));
    localStorage.setItem("stF", JSON.stringify(o.fail === undefined ? {} : { R01: { d: new Date((dayNo(today()) - o.fail) * 864e5).toISOString().slice(0, 10), gs: ["B1L05"] } }));
    localStorage.removeItem("day");
    localStorage.removeItem("rideD");
    return home();
  }, x);
  const first = () => page.evaluate(() => $("tdl").querySelector("button b").textContent.trim());
  await set({});
  assert.match(await first(), /Book test$/);
  await set({ fail: 2 });
  assert.equal(await first(), "對話二 Dialogue 2 again");
  assert.match(await page.innerText("#tkln"), /Book test, The whole book/);
  await set({ fail: 4 });
  assert.match(await first(), /Book test$/);
  // the lessons missed most come first
  assert.deepEqual(await page.evaluate(() => stMissed(0, { k: "book", a: 1, b: 15 }, [{ n: 3 }, { n: 7 }, { n: 7 }, {}], [0, 1, 2, 3])), ["B1L07", "B1L03", "B1L15"]);
  await page.evaluate(async () => {
    await dbPut("decks", { ...(await dbGet("decks", "d1")), id: "d2", name: "ACICC_Book2", cards: (await dbGet("decks", "d1")).cards.map((c) => ({ ...c, g: c.g.replace("B1", "B2") })) });
    await depart();
    st.miss = [];
    st.at = st.qs.length - 1;
    st.said = true;
    stNext();
  });
  assert.match(await page.innerText("#lsm"), /Book 1 is done[\s\S]*Book test: (\d+) of \1 right first try[\s\S]*15\s*lessons[\s\S]*Its words stay in the same reviews/);
  await page.evaluate(() => {
    const was = window.bpVols;
    window.bpVols = () => ({ ...was(), b2m: was().b1m });
    const l = window.lsPage;
    window.lsPage = async (v, k) => new Blob([(await (await l(v, k)).text()).replaceAll("b1.l", v.slice(0, 2) + ".l")]);
  });
  await page.click("#lsnx");
  await page.waitForFunction(() => ls.end);
  await page.click("#lsnx");
  await page.waitForFunction(() => cur_() === "home" && ride && !ride.on && ride.did === "d2");
  assert.deepEqual(errors, []);
  await context.close();
});

test("back after days away: how many wait, how many come today, and about how long until they fit in a day", async () => {
  const h = Object.fromEntries(Array.from({ length: 30 }, (_, i) => [i, { ...OLD, d: 1000 + i }]));
  const { page, context, errors } = await open({ h, local: { mins: "10", lsFin: JSON.stringify({ B1L01: 1 }), lsOk: JSON.stringify(parts(1, "t1", "v1", "t2", "v2")) }, logs: [{ id: "2020-01-01", n: 5, ok: 5 }] });
  assert.equal(await page.evaluate(() => $("tdw").classList.contains("hid")), true, "two days' worth is no pile");
  await page.evaluate(async () => {
    window.dueBooks = async () => [{ id: "d1", due: 60 }];
    localStorage.removeItem("day");
    await home();
  });
  assert.match(await page.innerText("#tdw"), /^Good to see you\s+60 words are waiting\. 16 today, and you’re clear in about \d days\.$/);
  // against a table worked out by hand: 32 a day, none due meanwhile
  assert.deepEqual(await page.evaluate(() => [dayClear(64, [], 32), dayClear(120, [], 32), dayClear(255, [], 32)]), [1, 4, 9]);
  assert.deepEqual(errors, []);
  await context.close();
});

/* ---------- Change ride ---------- */
test("Change ride says what 10, 20 and 40 minutes would open today, and its Depart is the day's ride; looking changes nothing", async () => {
  const { page, errors } = await open({ local: { mins: "20", ask4: "1" }, logs: [{ id: "2026-01-01", n: 5, ok: 5 }] });
  const kept = await page.evaluate(() => LS.get("day", ""));
  await page.evaluate(() => openDeck("d1").then(() => openRide()));
  await page.waitForFunction(() => /Words 1/.test($("rdmin").textContent));
  const rows = await page.$$eval("#rdmin .mn-t b", (b) => b.map((x) => x.textContent));
  assert.equal(rows.length, 3);
  assert.ok(rows[0].startsWith("Words 1") && rows[2].startsWith(rows[0].split(", ").slice(0, 2).join(", ")), rows.join(" / "));
  assert.ok(rows[2].length >= rows[0].length, "more minutes never open less of the lesson");
  assert.equal(await page.textContent("#rdgo"), "Depart · Words 1");
  assert.equal(await page.evaluate(() => LS.get("day", "")), kept, "only a look");
  await page.click("#rdmin .mn:nth-child(1)");
  await page.waitForFunction(() => LS.get("mins", "") === "10");
  await page.click("#rdgo");
  await onLesson(page);
  assert.equal(await page.evaluate(() => [ride.on, dayGet().b, rideHere()?.id].join()), "true,10,b1.l01.v1");
  assert.deepEqual(errors, []);
});

/* ---------- found in the recheck ---------- */
test("the reviews were done on another device meanwhile: their stop goes on with the ride, never an empty screen", async () => {
  const due = { b: 2, d: 1, s: 2, r: 2, w: 0, t: 1 };
  const { page, errors } = await open({ h: { 0: due } });
  const at = await page.evaluate(async () => {
    ride.on = true;
    ride.at = ride.stops.findIndex((s) => s.k === "rev");
    const p = await dbGet("prog", "d1");
    p.m.h[0].d = Date.now() + 9 * 864e5;
    await dbPut("prog", p);
    await runPile();
    return [cur_(), ride?.stops.find((s) => s.k === "rev")?.done];
  });
  assert.equal(at[0], "ls", "the lesson, still to come");
  // and with no ride: Home
  assert.equal(await page.evaluate(async () => { ride = null; await runPile(); return cur_(); }), "home");
  assert.deepEqual(errors, []);
});

test("done for today with reviews still due: Home says how many wait, and opens them", async () => {
  const due = { b: 2, d: 1, s: 2, r: 2, w: 0, t: 1 };
  const { page, errors } = await open({ h: { 0: due, 1: due } });
  await page.evaluate(async () => {
    await home();
    drawRide(await dbGet("decks", "d1"), 1, true, 0, 2);
  });
  assert.equal(await page.innerText("#tdrv"), "2 more reviews are waiting. Review more now");
  await page.click("#tdrv button");
  await page.waitForFunction(() => cur_() === "quiz" && cur);
  assert.deepEqual(errors, []);
});

test("a word due tomorrow says tomorrow, at any hour", async () => {
  for (const hour of [1, 13, 23]) {
    const { page, context } = await openApp(app, { clock: new Date(`2026-12-30T${String(hour).padStart(2, "0")}:30:00+08:00`) });
    assert.deepEqual(await page.evaluate(() => [dueIn(addDays(sod(), 1)), dueIn(addDays(sod(), 2)), dueIn(Date.now())]), ["tomorrow", "in 2 days", "later today"], hour + ":30");
    await context.close();
  }
});

test("an end is shown from its top, also after a long one was scrolled down", async () => {
  const { page, errors } = await open({ viewport: { width: 360, height: 560 } });
  const end = () => page.evaluate(async () => {
    deck = await dbGet("decks", "d1");
    await finishSession({ right: 1, total: 9, missed: [1, 2, 3, 4, 5, 6, 7, 8].map((i) => ({ i, c: deck.cards[i] })) });
    return $("lsm").scrollTop;
  });
  await end();
  assert.ok(await page.evaluate(() => { $("lsm").scrollTop = 1e6; return $("lsm").scrollTop; }) > 0);
  await page.evaluate(() => home());
  assert.equal(await end(), 0);
  assert.deepEqual(errors, []);
});

test("words met in a lesson are in a backup; restored, one never takes the place of an answered word", async () => {
  const met = { b: 0, d: Date.now() + 864e5, s: 0, r: 0, w: 0, t: 0 };
  const at = Date.now() - 3 * 864e5;
  const real = (s) => ({ b: 1, d: at + 9 * 864e5, s, r: 1, w: 0, t: at });
  const A = await open({ h: { 0: met, 1: real(1) } });
  const file = await A.page.evaluate(() => buildExport());
  const back = async (h) => {
    const x = await open({ h });
    const got = await x.page.evaluate(async (o) => { await importProgress(o); const R = (await dbGet("prog", "d1")).m.h; return [0, 1].map((i) => R[i]?.s ?? -1); }, file);
    assert.deepEqual(x.errors, []);
    await x.context.close();
    return got;
  };
  assert.deepEqual(await back({}), [0, 1]);
  assert.deepEqual(await back({ 0: real(4) }), [4, 1]);
  assert.deepEqual(A.errors, []);
});
