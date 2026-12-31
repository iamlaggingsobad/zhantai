/* The train window (src/train.ts): the LED board and the view over word practice. Lessons and tests, which share it,
   are in lesson.test.mjs and stop.test.mjs. */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { serveApp, openApp, closeBrowser, fixture, seed, startSession, ROOT } from "./helpers/app.mjs";

let app, cards;
before(async () => {
  app = await serveApp();
  cards = await fixture("cards.json");
});
after(async () => {
  await closeBrowser();
  await app.close();
});

async function ride(n = 3, opts = {}, local = {}) {
  const o = await openApp(app, opts);
  await seed(o.page, { cards: cards.slice(0, n), local: { si: "0", aa: "0", ob: "1", ap: "0", ...local } });
  // what happens outside comes by chance, the first half a second in: here only when a test asks for it
  await o.page.evaluate(() => { carSoon = () => {}; });
  await startSession(o.page, "p");
  return o;
}
const board = (page) => page.$$eval("#carled > *", (e) => e.map((x) => x.textContent).join(" ").trim());
const at = (page) => page.evaluate(() => car.at);
const answer = async (page, t) => {
  await page.fill("#ansbox input", t ?? await page.evaluate(() => cur.c.p));
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => checked);
};

test("the train rides on after a right answer, waits after a wrong one, and arrives with the last word", async () => {
  const { page, context, errors } = await ride();
  assert.equal(await board(page), "下一站 淡水 Tamsui");
  await page.waitForSelector("#carout .car-s", { state: "attached" });
  assert.equal(await at(page), 0);
  await answer(page, "wrong");
  await page.waitForTimeout(300);
  assert.equal(await at(page), 0, "waits");
  await page.click("#go");
  await answer(page);
  await page.waitForFunction(() => car.at === car.to && car.to === 1);
  assert.equal(await board(page), "下一站 淡水 Tamsui");
  while (!(await board(page)).startsWith("到了")) {
    await page.click("#go");
    await page.waitForFunction(() => !checked);
    await answer(page);
  }
  assert.equal(await board(page), "到了 淡水 Tamsui");
  await page.waitForFunction(() => !car.raf);
  assert.equal(await page.isVisible("#carpf"), true, "the platform");
  assert.equal(await page.innerText("#carpz"), "淡水");
  assert.ok(await page.evaluate(() => $("carpf").classList.contains("in") && document.querySelectorAll("#carpd .car-dl").length >= 2), "the gates open");
  assert.deepEqual(errors, []);
  await context.close();
});

test("the board's words leave on the left and come back in from the right, now and then; not with less motion", async () => {
  const { page, context } = await ride(1);
  const run = await page.evaluate(() => {
    const a = $("carled").getAnimations()[0];
    a.pause();
    const x = (s) => {
      a.currentTime = 6000 + s * 1000;
      return Math.round($("carled").getBoundingClientRect().left - $("carled").parentElement.getBoundingClientRect().left);
    };
    return { w: $("carled").parentElement.clientWidth, n: a.effect.getTiming().iterations, x: [x(0), x(1.5), x(2.99), x(3.02), x(6.1), x(15)] };
  });
  const [rest, going, gone, back, home, still] = run.x;
  assert.deepEqual([rest, home, still], [0, 0, 0]);
  assert.ok(going < 0 && gone < -run.w * .95 && back > run.w * .95, JSON.stringify(run));
  assert.equal(run.n, Infinity);
  await context.close();
  const calm = await ride(2, { reducedMotion: "reduce" });
  assert.equal(await calm.page.evaluate(() => $("carled").getAnimations().length), 0);
  await answer(calm.page);
  assert.deepEqual(await calm.page.evaluate(() => [car.at, car.raf]), [1, 0], "there at once");
  await calm.context.close();
});

test("⋯ switches the window off, and it stays off; Escape shuts the menu, not the ride", async () => {
  const { page, context, errors } = await ride();
  const high = () => page.evaluate(() => document.querySelector(".car-w").offsetHeight);
  assert.equal(await high(), 112);
  await page.click("#qmo");
  await page.click("#carmn .sw");
  await page.keyboard.press("Escape");
  assert.equal(await page.locator("#carmn").count(), 0);
  assert.equal(await page.isVisible("#quiz"), true);
  await page.waitForFunction(() => !document.querySelector(".car-w").offsetHeight);
  assert.equal(await page.evaluate(() => LS.get("window", "1")), "0");
  assert.equal(await page.isVisible("#carled"), true, "the board stays");
  await page.evaluate(() => carKb(true));
  assert.equal(await high(), 0);
  assert.deepEqual(errors, []);
  await context.close();
});

test("the window folds away while the phone's keyboard is open", async () => {
  const { page, context } = await ride();
  await page.evaluate(() => carKb(true));
  await page.waitForFunction(() => !document.querySelector(".car-w").offsetHeight);
  await context.close();
});

test("every station has its art, in colours the app knows", async () => {
  const { page, context } = await openApp(app);
  const { ids, pal } = await page.evaluate(() => ({ ids: Object.keys(METRO_STATIONS), pal: [...Object.keys(CAR_PAL.day), "on"] }));
  await context.close();
  const files = new Set(await readdir(join(ROOT, "train")));
  const art = async (f) => JSON.parse(await readFile(join(ROOT, "train", f), "utf8"));
  assert.equal(files.has("v-rooftops.json"), true);
  const { things } = await art("life.json");
  for (const id of ids) {
    assert.ok(files.has(`s-${id}.json`), id);
    assert.ok(files.has(`v-${(await art(`s-${id}.json`)).view}.json`), id + "'s view");
    // its daily life: at least one thing, all of it drawn
    const { life } = await art(`s-${id}.json`);
    assert.ok(life.length || id === "ntip", id + " has its life (ntip: its two trains)");
    for (const l of life) {
      assert.match(l, /^(street|bike|birds|water:\d+:\d+|deck:\d+:\w+)$/, id);
      assert.ok(!l.startsWith("deck") || things[l.split(":")[2]], id + ": " + l);
    }
  }
  for (const f of files) {
    const a = await art(f);
    const used = [...JSON.stringify(a).matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
    assert.deepEqual(used.filter((k) => !pal.includes(k) && !a.pal?.[k]), [], f);
  }
});

test("the header's button hides the window and brings it back; the progress keeps its own room under the words", async () => {
  const { page, context, errors } = await ride();
  const btn = "#qhd .car-hw";
  assert.match(await page.innerText(btn), /收起車窗\s*Hide window/);
  await page.click(btn);
  await page.waitForFunction(() => !document.querySelector(".car-w").offsetHeight);
  assert.match(await page.innerText(btn), /打開車窗\s*Show window/);
  /* a lesson's header holds the same board */
  const gap = (lesson) => page.evaluate((lesson) => {
    if (lesson) {
      $("quiz").classList.add("hid");
      $("ls").classList.remove("hid");
      carIn("lscar");
      carSegs($("lsn"), 1, 7);
    }
    const words = document.querySelector("#carled .z").getBoundingClientRect();
    const bar = (lesson ? $("lsn") : $("qsg")).firstElementChild.getBoundingClientRect();
    return bar.top - words.bottom;
  }, lesson);
  assert.ok(await gap(false) >= 0, "word practice");
  assert.ok(await gap(true) >= 0, "a lesson");
  await page.click("#ls .car-hw");
  await page.waitForFunction(() => document.querySelector(".car-w").offsetHeight === 112);
  assert.equal(await page.evaluate(() => LS.get("window", "1")), "1");
  assert.deepEqual(errors, []);
  await context.close();
});

test("between answers the place outside stays alive, and nothing runs when it is folded, switched off or motion is reduced", async () => {
  const { page, context, errors } = await ride();
  await page.waitForSelector("#carout .car-s", { state: "attached" });
  const sky = (h, w) => page.evaluate(([h, w]) => {
    // the clock and the weather as told
    carNow = () => ({ h, w });
    carSky();
    return [...document.querySelectorAll("#carsky *, #carwx *")].filter((e) => e.getAnimations().some((a) => a.playState === "running")).map((e) => e.classList.item(e.classList.length - 1)).sort();
  }, [h, w]);
  assert.deepEqual(await sky(12, "clear"), ["drift"], "day");
  assert.deepEqual(await sky(22, "clear"), ["twinkle"], "night");
  assert.deepEqual(await sky(12, "rain"), ["car-rn", "drift"], "rain");
  assert.ok(await page.$$eval("#carout .car-gl", (e) => e.length && e.every((x) => x.getAnimations()[0].playState === "running")), "light on the water");
  const moving = () => page.$$eval("#carout .car-m", (e) => e.filter((x) => x.getAnimations().some((a) => a.playState === "running")).length);
  assert.equal(await moving(), 0);
  await page.evaluate(() => { carPlay("still"); carPlay("off"); });
  assert.ok(await moving() > 0, "the view's own movement, without an answer");
  assert.equal(await page.evaluate(() => car.at), 0, "the train itself waits");
  await page.evaluate(() => carWindow(false));
  assert.equal(await page.evaluate(() => document.querySelector(".car-w").getAnimations({ subtree: true }).filter((a) => a.animationName && a.playState === "running").length), 0, "switched off");
  assert.deepEqual(errors, []);
  await context.close();
  const calm = await ride(2, { reducedMotion: "reduce" });
  await calm.page.waitForSelector("#carout .car-s", { state: "attached" });
  assert.equal(await calm.page.evaluate(() => {
    carPlay("still");
    if (carEvent()) throw new Error("an event with less motion");
    return document.querySelector(".car-w").getAnimations({ subtree: true }).length;
  }), 0, "reduced motion");
  await calm.context.close();
});

test("a ride bumps the scenery a little, twice, and at rest not at all; another train goes by", async () => {
  const { page, context, errors } = await ride();
  await page.waitForSelector("#carout .car-s", { state: "attached" });
  const feel = () => page.evaluate(() => +(/, ([\d.]+)px/.exec($("carout").style.transform)?.[1] ?? 0));
  assert.deepEqual(await feel(), 0);
  const seen = await page.evaluate(() => {
    const ys = [];
    car.vel = 1;
    for (let at = 0; at <= 1; at += .01) {
      car.at = at;
      carPlace();
      ys.push(+(/, ([\d.]+)px/.exec($("carout").style.transform)?.[1] ?? 0));
    }
    carStop();
    carPlace();
    return { top: Math.max(...ys), bumps: ys.filter((y, i) => y && !ys[i - 1]).length };
  });
  assert.ok(seen.top > 1 && seen.top < 2, "under 2 px: " + seen.top);
  assert.equal(seen.bumps, 2);
  await page.evaluate(() => carBy());
  assert.deepEqual(await page.$eval("#carlt", (e) => [e.style.backgroundImage.startsWith("url("), e.getAnimations().length]), [true, 1]);
  assert.deepEqual(await feel(), 0);
  assert.deepEqual(errors, []);
  await context.close();
});

test("birds beat their wings, a rider pedals, and what drives left faces left; none of it with less motion", async () => {
  const look = (page) => page.evaluate(async () => {
    const { pal, things } = await carGet("life");
    const box = $("carout");
    const parts = (n, flock) => {
      const e = carGoes(things[n], carInk(pal), 20, 30, 0, false, flock);
      e.classList.add("go");
      box.append(e);
      return [...e.querySelectorAll(".car-i")].map((p) => p.className + " " + p.getAnimations().length);
    };
    const bus = (await carGet("s-cityhall")).moves.find((m) => m.how === "glide");
    carMove(bus, carInk(pal), box);
    return { heron: parts("heron"), pigeons: parts("pigeon", [[0, 0], [9, 0]]), bike: parts("bike"), bus: bus.dx < 0 && getComputedStyle(box.querySelector(":scope > .car-m .flip")).transform };
  });
  const { page, context, errors } = await ride();
  await page.waitForSelector("#carout .car-s", { state: "attached" });
  assert.deepEqual(await look(page), { heron: ["car-i wing 1"], pigeons: ["car-i wing 1", "car-i wing 1"], bike: ["car-i a 1", "car-i b 1"], bus: "matrix(-1, 0, 0, 1, 0, 0)" });
  assert.deepEqual(errors, []);
  await context.close();
  const calm = await ride(2, { reducedMotion: "reduce" });
  await calm.page.waitForSelector("#carout .car-s", { state: "attached" });
  assert.deepEqual((await look(calm.page)).heron, ["car-i wing 0"]);
  await calm.context.close();
});

test("what happens outside comes by chance: never the same twice in a row, one big thing at a time, and it fits the hour, the weather and the ride", async () => {
  const { page, context, errors } = await ride();
  await page.waitForSelector("#carout .car-s", { state: "attached" });
  const run = (h, w, left, more) => page.evaluate(async ([h, w, left, more]) => {
    carNow = () => ({ h, w });
    car.painted = "";
    await carPaint();
    clearTimeout(car.evt);
    car.ride = { ...car.ride, left };
    carSeed(7);
    car.ev = "";
    car.noBy = 9;
    const seen = [];
    let big = 0;
    for (let i = 0; i < 400; i++) {
      seen.push(carEvent(more));
      big = Math.max(big, document.querySelectorAll(".car-w [data-ev=deck].go, #carlt.go").length);
      // some of them are over by the next one
      if (i % 3) document.querySelectorAll(".car-w .go").forEach((e) => e.classList.remove("go"));
    }
    return { seen, big };
  }, [h, w, left, more]);
  const day = await run(12, "clear", 5);
  const n = (l, k) => l.filter((x) => x === k).length;
  assert.ok(day.seen.every((k, i) => !k || k !== day.seen[i - 1]), "never twice in a row");
  assert.ok(new Set(day.seen).size >= 4, "several kinds: " + [...new Set(day.seen)]);
  assert.ok(day.big <= 1);
  assert.ok(day.seen.every((k, i) => k !== "by" || !day.seen.slice(Math.max(0, i - 6), i).includes("by")), "no train right after another");
  assert.ok(n(day.seen, "by") > 0 && n(day.seen, "by") < 60, "another train is rare: " + n(day.seen, "by"));
  assert.deepEqual((await run(12, "clear", 5)).seen, day.seen, "the same seed, the same ride");
  const part = await run(12, "clear", 5, { by: 8 });
  assert.ok(n(part.seen, "by") > n(day.seen, "by"), "after a part it is likelier");
  assert.equal(n((await run(12, "clear", 0)).seen, "by"), 0, "never in front of the platform");
  assert.equal((await run(12, "rain", 5)).seen.some((k) => /birds|heron|fly|bike/.test(k)), false, "no birds in the rain");
  assert.equal((await run(22, "clear", 5)).seen.some((k) => /birds|heron/.test(k)), false, "nor at night");
  assert.deepEqual(errors, []);
  await context.close();
});
