/* Speed check: on a phone-sized Chromium with its CPU slowed to a low-end phone's (4×), dragging and zooming the metro
   map keeps its frames short, and Settings opens soon after the tap, from Home and from Trip (the map behind it). A
   lesson's sign slides in short frames at 6×.
   Fails when a change makes one of them slower than its limit, so new features can't quietly add lag. Each run prints
   its numbers (look for "speed:" in the log). Chromium only: the CPU slow-down is Chromium's (DevTools protocol).
   SKIP_SPEED=1 leaves it out (the pre-push hook: the limits are CI's, and a PC's own speed would refuse the push). */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { serveApp, openApp, closeBrowser, fixture, seed, BROWSER } from "./helpers/app.mjs";

/* limits, in ms at 4× slower CPU, with room over CI's numbers (2026-12-15 runs: drag 17 and 33, zoom 50, worst frames 50
   and 133; Settings 30); tighten as the code gets faster */
const LIMIT = {
  pan: 60, // 95th percentile of the frame gaps while a finger drags the map
  zoom: 120, // the same while the wheel and the + / − buttons zoom it
  slide: 50, // 95th percentile of the frame gaps while a lesson's sign slides, at 6× slower
  settings: 150, // the median time from the tap on the Settings tab to the sheet's first frame
};
const RATE = 4;

let app, cards;
before(async () => {
  app = await serveApp();
  cards = await fixture("cards.json");
});
after(async () => {
  await closeBrowser();
  await app.close();
});

const skip = (BROWSER !== "chromium" && "the CPU slow-down is Chromium's") || (!!process.env.SKIP_SPEED && "SKIP_SPEED is set");

async function phone() {
  const o = await openApp(app, { device: "android" });
  await seed(o.page, { cards, local: { si: "0", ob: "1", stampsInit: "1", lastDeck: "d1" } });
  const cdp = await o.context.newCDPSession(o.page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: RATE });
  return { ...o, cdp };
}

/* records the gaps between frames until stopped; returns them, the first left out */
const startFrames = (page) => page.evaluate(() => {
  const w = window;
  w.__fr = [];
  w.__on = true;
  let last = performance.now();
  const tick = (t) => {
    w.__fr.push(t - last);
    last = t;
    if (w.__on) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
});
const stopFrames = (page) => page.evaluate(() => {
  window.__on = false;
  return window.__fr.slice(1);
});
const pct = (xs, p) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(s.length * p))] || 0;
};
const round = (x) => Math.round(x);

async function openTrip(page) {
  await page.evaluate(() => trip());
  await page.waitForSelector("#tmap[data-mode]");
  await page.waitForTimeout(600);
  const b = await page.locator("#tmap > svg").boundingBox();
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}

test("speed: dragging and zooming the metro map keep its frames short", { skip }, async () => {
  const { page, context, errors } = await phone();
  const c = await openTrip(page);
  /* drag: there and back, twice, in small steps like a finger */
  await startFrames(page);
  await page.mouse.move(c.x - 100, c.y - 60);
  await page.mouse.down();
  for (let i = 0; i < 2; i++) {
    await page.mouse.move(c.x + 100, c.y + 60, { steps: 30 });
    await page.mouse.move(c.x - 100, c.y - 60, { steps: 30 });
  }
  await page.mouse.up();
  await page.waitForTimeout(300);
  const pan = await stopFrames(page);
  /* zoom: the wheel in and out across the modes (tags, round markers, names only), then the buttons */
  await startFrames(page);
  await page.mouse.move(c.x, c.y);
  for (let i = 0; i < 10; i++) {
    await page.mouse.wheel(0, 120);
  }
  for (let i = 0; i < 10; i++) {
    await page.mouse.wheel(0, -120);
  }
  for (const z of ["-1", "-1", "1", "1"]) {
    await page.tap(`#tmap .mm-ctl [data-z='${z}']`);
  }
  await page.waitForTimeout(300);
  const zoom = await stopFrames(page);
  const r = { pan95: pct(pan, .95), panMax: Math.max(...pan), zoom95: pct(zoom, .95), zoomMax: Math.max(...zoom), frames: pan.length + zoom.length };
  console.log(`speed: map at ${RATE}× slower CPU: drag p95 ${round(r.pan95)} ms (worst ${round(r.panMax)}), zoom p95 ${round(r.zoom95)} ms (worst ${round(r.zoomMax)}), ${r.frames} frames`);
  assert.ok(pan.length > 10 && zoom.length > 10, "frames were recorded");
  assert.ok(r.pan95 <= LIMIT.pan, `dragging the map: 95% of frames within ${LIMIT.pan} ms (was ${round(r.pan95)})`);
  assert.ok(r.zoom95 <= LIMIT.zoom, `zooming the map: 95% of frames within ${LIMIT.zoom} ms (was ${round(r.zoom95)})`);
  assert.deepEqual(errors, []);
  await context.close();
});

/* the map moving by itself runs off the main thread (src/map-move.ts), so what can hold it up is the drawing before it starts
   and between two pictures: most frames in between have to be free. 6× slower: filbert's own bar for it */
test("speed: the map following Your lines leaves its frames free", { skip }, async () => {
  const { page, context, errors } = await phone();
  const cdp = await context.newCDPSession(page);
  await openTrip(page);
  await page.tap("#trltg");
  await page.waitForSelector("#ghnew .gh-row");
  await page.waitForTimeout(500);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 6 });
  const rows = page.locator("#ghnew .gh-row:not(.upd) .nm");
  const all = [];
  const took = [];
  for (const i of [0, 2, 1, 3]) {
    await startFrames(page);
    const t = Date.now();
    await rows.nth(i).tap();
    await page.waitForFunction(() => !mvTo);
    took.push(Date.now() - t);
    all.push(...await stopFrames(page));
  }
  console.log(`speed: map following a line at 6× slower CPU: frames p50 ${round(pct(all, .5))} ms, p95 ${round(pct(all, .95))} ms (worst ${round(Math.max(...all))}), moves ${took.join(", ")} ms`);
  assert.ok(all.length > 10, "frames were recorded");
  assert.ok(pct(all, .5) <= 40, "half the frames within 40 ms");
  assert.deepEqual(errors, []);
  await context.close();
});

/* from the tap's touch to the first frame that shows the sheet */
async function settingsTime(page) {
  await page.evaluate(() => {
    const w = window;
    w.__t0 = 0;
    w.__t1 = new Promise((ok) => {
      const s = document.getElementById("set");
      new MutationObserver((_, o) => {
        if (!s.classList.contains("hid")) {
          o.disconnect();
          requestAnimationFrame(() => requestAnimationFrame((t) => ok(t)));
        }
      }).observe(s, { attributes: true, attributeFilter: ["class"] });
    });
    document.addEventListener("pointerdown", () => w.__t0 = performance.now(), { capture: true, once: true });
  });
  await page.tap("#tbset");
  const ms = await page.evaluate(async () => (await window.__t1) - window.__t0);
  await page.tap("#setx");
  await page.waitForSelector("#set.hid", { state: "attached" });
  await page.waitForTimeout(150);
  return ms;
}

test("speed: Settings opens on the first tap, soon, from Home and from Trip", { skip }, async () => {
  const { page, context, errors } = await phone();
  await page.waitForSelector("#home:not(.hid)");
  const today = [];
  for (let i = 0; i < 5; i++) {
    today.push(await settingsTime(page));
  }
  await openTrip(page);
  const tripT = [];
  for (let i = 0; i < 5; i++) {
    tripT.push(await settingsTime(page));
  }
  const mt = pct(today, .5);
  const mr = pct(tripT, .5);
  console.log(`speed: Settings at ${RATE}× slower CPU: from Home ${round(mt)} ms, from Trip ${round(mr)} ms (median of 5; all ${[...today, ...tripT].map(round).join(", ")})`);
  assert.ok(mt <= LIMIT.settings, `Settings from Home within ${LIMIT.settings} ms (was ${round(mt)})`);
  assert.ok(mr <= LIMIT.settings, `Settings from Trip within ${LIMIT.settings} ms (was ${round(mr)})`);
  assert.deepEqual(errors, []);
  await context.close();
});

/* made up, never the book's own */
const LESSON = {
  v: 1, book: 1, n: 1, zh: "測試", en: "Test lesson", words: { 你: ["nǐ", "you", "N"], 來: ["lái", "to come", "V"] },
  parts: [1, 2, 3, 4].map((n) => ({ id: "t" + n, type: "text", zh: "對話" + "一二三四"[n - 1], en: "Dialogue " + n, lines: Array.from({ length: 12 }, () => ({ who: "甲", zh: "你 來 。", en: "Come." })) })),
};

test("speed: a lesson's sign slides in short frames on a slow phone, Next after Next", { skip }, async () => {
  const { page, context, errors, cdp } = await phone();
  await page.evaluate((l) => {
    window.bpVols = () => ({ b1m: { rev: "a", pages: 1, sections: [{ n: 1, from: 1, to: 1 }] } });
    window.lsPage = async () => new Blob([JSON.stringify(l)]);
    return openLesson("B1L01", "d1");
  }, LESSON);
  await page.waitForSelector("#lsm h2");
  await page.waitForTimeout(600);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 6 });
  const all = [];
  for (const n of [2, 3, 4, 1]) {
    /* the new part is drawn first: the slide starts with the frame after it */
    await page.evaluate((i) => {
      $("lsn").children[i - 1].click();
      return $("carldw").getAnimations()[0].ready.then(() => new Promise((r) => {
        requestAnimationFrame(() => r(true));
      }));
    }, n);
    await startFrames(page);
    await page.waitForFunction(() => !document.querySelector("#car .led-old"));
    all.push(...await stopFrames(page));
    await page.waitForTimeout(900);
  }
  console.log(`speed: a lesson's sign at 6× slower CPU: p95 ${round(pct(all, .95))} ms (worst ${round(Math.max(...all))}), ${all.length} frames`);
  assert.ok(all.length > 20, "frames were recorded");
  assert.ok(pct(all, .95) <= LIMIT.slide, `sliding the sign: 95% of frames within ${LIMIT.slide} ms (was ${round(pct(all, .95))})`);
  assert.deepEqual(errors, []);
  await context.close();
});
