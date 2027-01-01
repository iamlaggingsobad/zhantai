/* The train window (src/train.ts): the LED board and the view over word practice. Lessons and tests, which share it,
   are in lesson.test.mjs and stop.test.mjs. */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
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

test("the board's words leave on the left and are at once back on the right, on any width; not with less motion", async () => {
  const { page, context } = await ride(1);
  for (const [width, long] of [[320, false], [390, false], [390, true], [1280, false]]) {
    await page.setViewportSize({ width, height: 844 });
    const run = await page.evaluate((long) => {
      const two = document.querySelector("#carldw .two");
      const all = [$("carled"), two];
      all.forEach((p) => { p.lastElementChild.textContent = long ? "National Taipei University of Education and Technology Building" : "Tamsui"; });
      const board = $("carldw").getBoundingClientRect();
      const a = all.map((p) => p.getAnimations()[0]);
      a.forEach((x) => x.pause());
      const at = (s) => {
        a.forEach((x) => { x.currentTime = 6000 + s * (x.effect.getTiming().duration / 20000) * 1000; });
        return all.map((p) => Math.round(p.getBoundingClientRect().left - board.left));
      };
      return { same: $("carled").textContent === two.textContent, hidden: two.getAttribute("aria-hidden"), w: Math.round(board.width), p: Math.round($("carled").getBoundingClientRect().width), n: a.map((x) => x.effect.getTiming().iterations), rest: [at(0), at(3.1), at(15)], going: [at(.5), at(1.5), at(2.9)] };
    }, long);
    const say = JSON.stringify([width, long, run]);
    assert.ok(run.same && run.hidden === "true", say);
    assert.equal(run.p > run.w, long, say);
    // at rest the words alone; on the way the second ones follow one board behind, or close behind a longer name
    assert.ok(run.rest.every(([x, y]) => x === 0 && y >= run.w - 1), say);
    assert.ok(run.going.every(([x, y]) => x < 0 && Math.abs(y - x - run.p) <= 1), say);
    assert.deepEqual(run.n, [null, null].map(() => Infinity));
  }
  await context.close();
  const calm = await ride(2, { reducedMotion: "reduce" });
  assert.equal(await calm.page.evaluate(() => $("carled").getAnimations().length), 0);
  assert.equal(await calm.page.isVisible("#carldw .two"), false);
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

test("every station has its art in one file, in colours the app knows, and no file is too heavy for a ride", async () => {
  const { page, context } = await openApp(app);
  const ids = await page.evaluate(() => Object.keys(METRO_STATIONS));
  const files = new Set(await readdir(join(ROOT, "train")));
  const raw = (f) => readFile(join(ROOT, "train", f), "utf8");
  assert.deepEqual([...files].sort(), ["life.json", "s-rooftops.json", ...ids.map((id) => `s-${id}.json`)].sort());
  const { things } = JSON.parse(await raw("life.json"));
  for (const id of ids) {
    const { life, ...s } = JSON.parse(await raw(`s-${id}.json`));
    assert.ok(s.mid || s.near || s.far, id + " has a view");
    // its daily life: at least one thing, all of it drawn
    assert.ok(life.length || id === "ntip", id + " has its life (ntip: its two trains)");
    for (const l of life) {
      assert.match(l, /^(street|bike|birds|hills|air|water:\d+:\d+|deck:\d+:\w+)$/, id);
      assert.ok(!l.startsWith("deck") || things[l.split(":")[2]], id + ": " + l);
    }
  }
  const art = Object.fromEntries(await Promise.all([...files].map(async (f) => [f, await raw(f)])));
  for (const [f, t] of Object.entries(art)) {
    // a colour, which way it faces and how far away it is; or the lamps
    const odd = [...t.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).filter((k) => !/^([0-9a-f]{6}[lnstwe]\d|on3?)$/.test(k));
    assert.deepEqual(odd, [], f);
    // about 50 KB at most on its way to a phone (filbert, 2027-01-02)
    const kb = gzipSync(t).length / 1024;
    assert.ok(kb < 62, `${f}: ${kb.toFixed(1)} KB`);
  }
  // painted, every drawing is a picture the browser can read
  const bad = await page.evaluate(async (some) => {
    const out = [];
    const got = [];
    const real = URL.createObjectURL;
    URL.createObjectURL = (b) => { got.push(b); return "blob:x"; };
    for (const [f, s] of some) {
      const ink = carInk("test", carLight(17, "rain"));
      [s.far, s.back, s.mid, s.near, s.own?.svg, ...s.moves.map((m) => m.svg)].filter(Boolean).forEach(ink);
      for (const t of await Promise.all(got.splice(0).map((b) => b.text()))) {
        if (t.includes("{") || new DOMParser().parseFromString(t, "image/svg+xml").querySelector("parsererror")) out.push(f);
      }
    }
    URL.createObjectURL = real;
    return out;
  }, Object.entries(art).filter(([f]) => f !== "life.json").map(([f, t]) => [f, JSON.parse(t)]));
  assert.deepEqual(bad, []);
  await context.close();
});

test("a ride loads the last station's scene and the next one's, and no other", async () => {
  const o = await openApp(app);
  const asked = [];
  o.page.on("request", (r) => { const m = /train\/(s-\w+)\.json/.exec(r.url()); if (m) asked.push(m[1]); });
  await seed(o.page, { cards: cards.slice(0, 3), local: { si: "0", aa: "0", ob: "1", ap: "0" } });
  await startSession(o.page, "p");
  await o.page.waitForSelector("#carout .car-s", { state: "attached" });
  const want = await o.page.evaluate(() => [car.ride.to, car.ride.from].filter(Boolean).map((id) => "s-" + id));
  assert.deepEqual([...new Set(asked)].filter((f) => !want.includes(f)), []);
  await o.context.close();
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
  assert.deepEqual(await sky(12, "rain"), ["car-rn", "drift", "far"], "rain");
  assert.deepEqual(await sky(12, "fog"), ["car-ms", "two"], "mist");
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

test("the other train is one of the line you ride, also where two lines meet", async () => {
  const { page, context, errors } = await ride();
  await page.waitForSelector("#carout .car-s", { state: "attached" });
  const seen = await page.evaluate(async () => {
    const { things } = await carGet("life");
    const out = {};
    for (const [line, to] of [["R", "daan"], ["BR", "daan"], ["BL", "banqiao"], ["Y", "banqiao"], ["G", "ximen"], ["O", "guting"], [undefined, ""]]) {
      car.ride = { ...car.ride, to, line };
      const kinds = new Set();
      for (let i = 0; i < 24; i++) {
        car.rnd = () => i / 24;
        $("carlt").dataset.key = "";
        const ink = carInk;
        carInk = (bag) => (svg) => (kinds.add(Object.keys(things).find((k) => things[k].svg === svg)), ink(bag)(svg));
        await carBy();
        carInk = ink;
      }
      const e = $("carlt");
      const a = e.getAnimations()[0];
      a.finish();
      out[line || "none"] = [[...kinds].sort().join(), e.offsetWidth < 500, e.getBoundingClientRect().right <= $("carwin").getBoundingClientRect().left + 1];
    }
    return out;
  });
  const same = await page.evaluate(async () => {
    const pic = () => $("carlt").style.backgroundImage;
    carNow = () => ({ h: 12, w: "clear" });
    await carBy();
    const first = pic();
    await carBy();
    const again = pic();
    carNow = () => ({ h: 21, w: "clear" });
    await carBy();
    return [first === again, first === pic()];
  });
  assert.deepEqual(same, [true, false], "painted once for each light");
  const silver = ["metro", false, true];
  assert.deepEqual(seen, { R: silver, BR: ["val,wenhu", true, true], BL: silver, Y: ["circle", true, true], G: silver, O: silver, none: silver });
  assert.deepEqual(errors, []);
  await context.close();
});

test("birds beat their wings, a rider pedals, and what drives left faces left; none of it with less motion", async () => {
  const look = (page) => page.evaluate(async () => {
    const { things } = await carGet("life");
    const box = $("carout");
    const parts = (n, flock) => {
      const e = carGoes(things[n], carInk("scene"), 20, 30, n, false, flock);
      e.classList.add("go");
      box.append(e);
      return [...e.querySelectorAll(".car-i")].map((p) => p.className + " " + p.getAnimations().length);
    };
    const bus = (await carGet("s-cityhall")).moves.find((m) => m.how === "glide");
    carMove(bus, carInk("scene"), box);
    return { heron: parts("heron"), pigeons: parts("pigeon", [[0, 0], [9, 0]]), bike: parts("bike"), magpies: parts("magpie", [[0, 0], [31, 5]]), umbrellas: parts("umbrella"), bus: bus.dx < 0 && getComputedStyle(box.querySelector(":scope > .car-m .flip")).transform };
  });
  const { page, context, errors } = await ride();
  await page.waitForSelector("#carout .car-s", { state: "attached" });
  assert.deepEqual(await look(page), { heron: ["car-i wing 1"], pigeons: ["car-i wing 1", "car-i wing 1"], bike: ["car-i a 1", "car-i b 1"], magpies: ["car-i wing 1", "car-i wing 1"], umbrellas: ["car-i a 1", "car-i b 1"], bus: "matrix(-1, 0, 0, 1, 0, 0)" });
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
  assert.equal((await run(12, "rain", 5)).seen.some((k) => /birds|heron|home|magpie|fly|bike/.test(k)), false, "no birds in the rain");
  assert.equal((await run(22, "clear", 5)).seen.some((k) => /birds|heron/.test(k)), false, "nor at night");
  assert.deepEqual(errors, []);
  await context.close();
});

test("the rare ones come where and when they belong: each at its own stations, in its own hours and weather", async () => {
  const { page, context, errors } = await ride();
  await page.waitForSelector("#carout .car-s", { state: "attached" });
  const kinds = (id, h, w, bins = true) => page.evaluate(async ([id, h, w, bins]) => {
    carNow = () => ({ h, w });
    window.carBins0 ??= carBins;
    carBins = () => bins;
    car.ride = { ...car.ride, to: id, from: "", left: 3 };
    car.at = car.to = car.ride.gone;
    await carPaint();
    return carCan().kinds.filter((k) => /^(truck|umbrella|magpie|plane|home|bow)$/.test(k)).sort();
  }, [id, h, w, bins]);
  assert.deepEqual(await kinds("jiantan", 12, "clear", false), ["magpie"], "臺灣藍鵲 by the hills, by day");
  assert.deepEqual(await kinds("jiantan", 20, "clear"), ["truck"], "the garbage truck in the evening");
  assert.deepEqual(await kinds("jiantan", 12, "rain", false), ["bow", "umbrella"], "umbrellas, and a rainbow");
  assert.deepEqual(await kinds("jiantan", 20, "rain", false), ["umbrella"], "no rainbow after dark");
  assert.deepEqual(await kinds("zhongshanjh", 12, "clear", false), ["plane"], "a plane lands at 松山");
  assert.deepEqual(await kinds("zhongshanjh", 2, "clear", false), [], "not at two in the morning");
  assert.deepEqual(await kinds("dazhi", 17.25, "clear", false), ["home", "plane"], "the egrets fly home at sunset");
  // the truck's own hours: the evening, not on Wednesdays and Sundays in Taipei
  const bins = await page.evaluate(() => [20, 10].map((h) => { const real = Date.now; const out = []; for (let d = 3; d < 10; d++) { Date.now = () => Date.UTC(2027, 0, d, 4); out.push(carBins0(h)); } Date.now = real; return out; }));
  assert.deepEqual(bins, [[false, true, true, false, true, true, true], Array(7).fill(false)]);
  assert.deepEqual(errors, []);
  await context.close();
});

test("Settings, Train window: the hour and the weather picked there, Auto at first, kept on the device", async () => {
  const { page, context, errors } = await openApp(app);
  await seed(page, { cards: cards.slice(0, 2), local: { si: "0", aa: "0", ob: "1", ap: "0" } });
  await page.evaluate(() => openSettings("win"));
  const on = () => page.evaluate(() => ["wnt", "wnw"].map((n) => document.querySelector(`input[name=${n}]:checked`).value));
  assert.deepEqual(await on(), ["", ""], "Auto");
  assert.equal(await page.evaluate(() => { car.wx = "rain"; car.wxAt = Date.now(); return carNow().w; }), "rain", "Taipei's own");
  await page.click("#wntseg label:has([value=set])");
  await page.click("#wnwseg label:has([value=mist])");
  assert.deepEqual(await page.evaluate(() => [carNow(), LS.get("winT", ""), LS.get("winW", "")]), [{ h: 17.2, w: "fog" }, "set", "mist"]);
  assert.match(await page.evaluate(() => $("sum-win").textContent), /^Sunset, mist$/);
  // a picked sunset paints the same drawings in other colours
  const [day, set] = await page.evaluate(() => ["day", "set"].map((t) => { LS.set("winT", t); return carLight(carNow().h, "clear").sky[1]; }));
  assert.notEqual(day, set);
  await page.click("#wntseg label:has([value=''])");
  await page.click("#wnwseg label:has([value=''])");
  assert.deepEqual(await page.evaluate(() => [LS.get("winT", null), LS.get("winW", null)]), [null, null], "Auto again");
  // the window off: no scene to pick
  await page.click("label.sw:has(#wnon)");
  assert.equal(await page.isVisible("#wnsc"), false);
  assert.equal(await page.evaluate(() => LS.get("window", "1")), "0");
  assert.deepEqual(errors, []);
  await context.close();
});
