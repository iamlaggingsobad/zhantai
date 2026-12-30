/* The zhuyin branch (src/zhuyin.ts): what it teaches is right and in reach, a stop from its first symbol to its last
   word, typing by tap and by keyboard, the way in, and the end's offer. */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { serveApp, openApp, closeBrowser, fixture, seed } from "./helpers/app.mjs";

let app, cards;
before(async () => {
  app = await serveApp();
  cards = await fixture("cards.json");
});
after(async () => {
  await closeBrowser();
  await app.close();
});
const start = async (device = "android") => {
  const o = await openApp(app, { device });
  await seed(o.page, { cards, local: { si: "0", ob: "1", lsMl: JSON.stringify({ ok: 5, d: new Date().toLocaleDateString("sv"), n: 1 }) } });
  return o;
};

test("the course: all 37 symbols and 4 marks once, words made only of what was met, one key for each symbol", async () => {
  const { page, context, errors } = await start();
  const r = await page.evaluate(() => {
    const bad = [];
    const typed = (w) => zyWord(w).z.map((x) => x.z).join("");
    ZY_STOPS.forEach((s, i) => {
      for (const w of [...s.read, ...s.type]) {
        const x = zyWord(w);
        if (x.z.length !== [...x.h].length || [...typed(w)].some((c) => !(zyMet(i)).includes(c)) || !x.en) {
          bad.push(w);
        }
      }
      for (const t of s.traps) {
        if (!ZY_TRAPS[t] || zyWord(ZY_TRAPS[t].h + " " + ZY_TRAPS[t].py).z[0].z === ZY_TRAPS[t].no) {
          bad.push(t);
        }
      }
    });
    for (const [s, [, h, p]] of Object.entries(ZY_SYMS)) {
      if (!pySyls(p).map((x) => x.z).join("").includes(s) && s !== "ˋ") {
        bad.push(s + h);
      }
    }
    return {
      bad, met: [...zyMet(9)].sort().join(""), all: [...ZY_ALL + ZY_MARKS].sort().join(""), keys: ZY_KEYS.flat().map((k) => k[1]).sort().join(""),
      codes: zyCode.size, says: ["好 hǎo", "嗎 ma", "去 qù", "是 shì", "月 yuè", "小 xiǎo"].map(typed),
    };
  });
  assert.deepEqual(r.bad, []);
  assert.equal(r.met, r.all, "each taught once");
  assert.equal(r.keys, r.all, "each on the keyboard once");
  assert.equal(r.codes, 41);
  assert.deepEqual(r.says, ["ㄏㄠˇ", "˙ㄇㄚ", "ㄑㄩˋ", "ㄕˋ", "ㄩㄝˋ", "ㄒㄧㄠˇ"]);
  assert.deepEqual(errors, []);
  await context.close();
});

test("the recordings: one for each of the 37 symbols, its own, kept for offline, and none for a tone mark", async () => {
  const { page, context, errors } = await start();
  const r = await page.evaluate(async () => {
    const sw = await (await fetch("sw.js")).text();
    const plays = [];
    aud.play = async () => void plays.push(new URL(aud.src).pathname.slice(1));
    [...ZY_ALL].forEach(zyPlay);
    const got = await Promise.all(plays.map((f) => fetch(f).then(async (x) => x.ok && (await x.arrayBuffer()).byteLength > 4000)));
    return { plays, bad: plays.filter((f, i) => !got[i] || !sw.includes(`"${f}"`)), marks: [...ZY_MARKS].filter(zyHears) };
  });
  assert.deepEqual(r.plays, Array.from({ length: 37 }, (_, i) => `vendor/zhuyin/${i + 1}.mp3`));
  assert.deepEqual(r.bad, []);
  assert.deepEqual(r.marks, []);
  await page.evaluate(async () => {
    await openZhuyin();
    lsGo(0);
    lsTo(lsw.steps.findIndex((s) => s.k === "zhear"));
  });
  assert.equal(await page.evaluate(() => document.querySelector("#lsm .ls-ask").textContent), "Which one do you hear?");
  assert.deepEqual(errors, []);
  await context.close();
});

test("a stop: symbols, picks, words typed by tap; it is ticked, kept, and the next one is open", async () => {
  const { page, context, errors } = await start();
  await page.evaluate(() => openZhuyin());
  const r = await page.evaluate(async () => {
    const wait = (t) => new Promise((ok) => setTimeout(ok, t));
    const seen = [];
    $("lsnx").click();
    for (let i = 0; i < 60 && lsw.v === "part" && ls.at === 0; i++) {
      const s = lsw.steps[lsw.s];
      seen.push(s.k);
      if (s.k === "zpick" || s.k === "zhear") {
        [...document.querySelectorAll("#lsm .ls-op")].find((b) => b.textContent.startsWith(s.w)).click();
      } else if (s.k === "ztype") {
        const w = zyWord(s.w);
        for (const c of w.z.flatMap(zyType)) {
          document.querySelector('#lsm .zy-k[data-z="' + c + '"]').click();
        }
      }
      await wait(20);
      $("lsnx").click();
      await wait(20);
    }
    return { seen: [...new Set(seen)], n: seen.length, ok: Object.keys(lsMap("lsOk")), at: localStorage.getItem("lsAt") };
  });
  assert.ok(["zsym", "zpick", "ztype"].every((k) => r.seen.includes(k)), r.seen.join());
  assert.ok(r.ok.includes("b0.zy.g1"));
  assert.match(r.at, /B0L00/);
  assert.equal(await page.evaluate(() => zySays()), "1 of 10 stops done");
  // it stays out of the books: no lesson is begun, and the ride offers no part of it
  assert.equal(await page.evaluate(() => lsHas("B0L00")), false);
  assert.deepEqual(errors, []);
  await context.close();
});

test("typing on a computer: keys go by their place, a wrong one stays out, help comes back once more, the tone is last", async () => {
  const { page, context, errors } = await start("desktop");
  await page.evaluate(async () => {
    await openZhuyin();
    lsGo(3);
    lsTo(lsw.steps.findIndex((s) => s.k === "ztype" && s.w.startsWith("嗎")));
  });
  const n = await page.evaluate(() => lsw.steps.length);
  const key = (code) => page.evaluate((code) => document.body.dispatchEvent(new KeyboardEvent("keydown", { code, key: "x", bubbles: true, cancelable: true })), code);
  const boxes = () => page.evaluate(() => [...document.querySelectorAll("#lsm .zy-box i")].map((i) => i.textContent).join("|"));
  await key("KeyA");
  assert.equal(await boxes(), "ㄇ||");
  await key("KeyQ");
  await key("KeyQ");
  assert.equal(await boxes(), "ㄇ||", "a wrong key stays out");
  assert.equal(await page.evaluate(() => document.querySelector("#lsm .zy-k.nx").dataset.z), "ㄚ", "after two, the right one lights up");
  await key("Digit8");
  await key("Digit7");
  assert.equal(await boxes(), "ㄇ|ㄚ|˙");
  assert.equal(await page.evaluate(() => $("lsnx").disabled), false);
  assert.equal(await page.evaluate(() => lsw.steps.length), n + 1, "once more at the end");
  assert.deepEqual(errors, []);
  await context.close();
});

test("the way in: after Lesson 1 in All stations and in Settings; the end offers zhuyin or both", async () => {
  const { page, context, errors } = await start();
  await page.evaluate(() => openDeck("d1"));
  await page.evaluate(() => openStations());
  assert.equal(await page.evaluate(() => document.querySelectorAll("#lpls [data-zy]").length), 1);
  await page.evaluate(() => document.querySelector("#lpls [data-zy]").click());
  await page.waitForFunction(() => !$("ls").classList.contains("hid") && ls.g === "B0L00");
  await page.evaluate(() => {
    ls.l.parts.forEach((p) => lsMark(p.id));
    lsw.v = "end";
    lsDraw();
    document.querySelector('#lsm input[value="z"]').click();
  });
  assert.equal(await page.evaluate(() => pyMode()), "z");
  assert.equal(await page.evaluate(() => $("lsnx").textContent), "Keep zhuyin");
  await page.evaluate(() => {
    $("lsnx").click();
    openSettings("py");
  });
  assert.equal(await page.evaluate(() => $("sum-zy").textContent), "All 10 stops done");
  assert.deepEqual(errors, []);
  await context.close();
});
