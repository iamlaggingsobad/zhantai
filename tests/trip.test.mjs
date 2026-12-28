/* The Trip tab's metro map, its line panel and station card, and the list of lines, and the Stamps tab (UI revamp phase 7): every stamp the old stamp book showed
   is in the new grid, the 滿分 seal on a station, and the empty book. */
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

/* every word of Lesson 1 learned (its stamp is earned): cards 0-6 are Lesson 1 */
const lessonOneDone = () => ({ m: { h: Object.fromEntries([...Array(7).keys()].map((i) => [i, { b: 2, d: 9e12, s: 2, r: 2, w: 0, t: 1 }])) } });

async function app0(local = {}, prog = null, opts = {}) {
  const o = await openApp(app, { device: "android", ...opts });
  await seed(o.page, { cards, prog, local: { si: "0", ob: "1", stampsInit: "1", ...local } });
  return o;
}

test("Trip: the metro map with your stations, and the list of lines", async () => {
  const stamps = JSON.stringify({ "L:ACICC_Book1:B1L01": "2026-12-01" });
  const { page, context, errors } = await app0({ stamps, lastDeck: "d1" }, lessonOneDone());
  await page.evaluate(() => trip());
  // the map draws once it has its size, a frame or two later on a slow phone
  await page.waitForSelector("#tmap[data-mode]");
  assert.equal(await page.locator("#trip header #hdi #gset").count(), 1, "the streak, the cloud and the theme sit in Trip's header");
  assert.equal(await page.isVisible("#tmap svg"), true, "the map shows");
  assert.equal(await page.getAttribute("#tmap", "data-mode"), "tag", "it opens close in, with station tags");
  assert.equal(await page.locator("#tmap .mm-st").count(), await page.evaluate(() => Object.keys(METRO_STATIONS).length), "every station");
  assert.equal(await page.locator("#tmap .mm-pl.here").count(), 1, "the station you're at sits on its plate");
  // every name stays at full strength, also under the map's buttons (2026-12-17: never hide station names)
  assert.equal(await page.locator("#tmap .mm-under").count(), 0, "no name faded under the buttons");
  assert.match(await page.getAttribute("#tmap svg", "aria-label"), /Your lines: Tamsui-Xinyi Line \(ACICC Book 1\)\. You are at station 2 of 11, Hongshulin, on the Tamsui-Xinyi Line\./);
  /* Trip A: the map runs from the header down to Your lines, shut in a bar over the tabs with your lines' squares */
  const box = (s) => page.locator(s).boundingBox();
  const [mp, dk, tb] = [await box("#tmap"), await box("#trl"), await box("#tabs")];
  assert.ok(Math.abs(mp.y + mp.height - dk.y) <= 2, `the map ends at the bar (${mp.y + mp.height} vs ${dk.y})`);
  assert.ok(Math.abs(dk.y + dk.height - tb.y) <= 2, `the bar sits on the tabs (${dk.y + dk.height} vs ${tb.y})`);
  assert.ok(mp.height > 500, "the map takes most of the screen");
  const vw = await page.evaluate(() => document.documentElement.clientWidth);
  assert.ok(mp.x <= 1 && mp.x + mp.width >= vw - 1, `the map runs edge to edge (${mp.x} to ${mp.x + mp.width} of ${vw})`);
  assert.equal(await page.getAttribute("#trltg", "aria-expanded"), "false");
  assert.deepEqual(await page.locator("#trlsq .ln-bd").allInnerTexts(), ["紅"]);
  assert.ok(await page.evaluate(() => $("trlb").getBoundingClientRect().height < 2 && $("trlb").inert), "the list waits in the bar");
  await page.tap("#trltg");
  await page.waitForTimeout(400);
  assert.equal(await page.getAttribute("#trltg", "aria-expanded"), "true", "a tap opens it");
  const row = page.locator("#decks .deck").first();
  /* the list is unreadable until it has slid open, which a busy machine can take longer than the pause above to do */
  await page.waitForFunction(() => /淡水信義線/.test(document.querySelector("#decks .deck")?.innerText ?? ""));
  assert.match(await row.innerText(), /淡水信義線/);
  assert.match(await row.innerText(), /淡水信義線\s*Book 1/);
  assert.match(await row.innerText(), /1\/11/);
  /* pulling the bar down shuts it, and the pull doesn't count as a tap that opens it again */
  const h = await box("#trltg");
  await page.mouse.move(h.x + 20, h.y + h.height / 2);
  await page.mouse.down();
  await page.mouse.move(h.x + 20, h.y + h.height / 2 + 90, { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(400);
  assert.equal(await page.getAttribute("#trltg", "aria-expanded"), "false", "pulled down: shut");
  /* the traced map (N7b): every station keeps its name at every zoom; zooming out fades the English, then the tags'
     letters and numbers. + and − glide there (about a quarter of a second) */
  const named = () => page.evaluate(() => [...document.querySelectorAll("#tmap .mm-st")].filter(g => !g.querySelector(".mm-z")).map(g => g.dataset.st));
  const fade = () => page.evaluate(() => [+getComputedStyle($("tmap")).getPropertyValue("--en"), +getComputedStyle($("tmap")).getPropertyValue("--tn")]);
  assert.deepEqual(await named(), [], "close in, every station is named");
  assert.deepEqual(await fade(), [1, 1], "close in, English and tag numbers show");
  const w0 = await page.evaluate(() => tm.view.w);
  await page.tap("#tmap .mm-ctl [data-z='-1']");
  assert.ok(await page.evaluate((w) => tm.view.w < w * 1.5, w0), "− glides out, not a jump");
  await page.waitForTimeout(400);
  assert.ok(await page.evaluate((w) => Math.abs(tm.view.w - w * 1.6) < 1, w0), "one step out: 1.6 times as much map");
  /* the whole city: zooming out stops there, still in Taipei, every name there and nothing on top of another */
  for (let i = 0; i < 5; i++) {
    await page.tap("#tmap .mm-ctl [data-z='-1']");
    await page.waitForTimeout(320);
  }
  assert.equal(await page.evaluate(() => Math.abs(tm.view.w - maxW()) < 1 && !tm.tw), true, "out as far as the city goes, no jump to Taiwan");
  assert.deepEqual(await named(), [], "the whole city: every station is still named");
  assert.deepEqual(await fade(), [0, 0], "the whole city: Chinese names only, blank tags");
  assert.equal(await page.evaluate(() => {
    const r = [...document.querySelectorAll("#tmap .mm-z")].map(t => t.getBoundingClientRect()).map(b => [b.left, b.top + b.height * .15, b.right, b.bottom - b.height * .15]);
    return r.some((a, i) => r.some((b, j) => j > i && a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]));
  }), false, "no names on top of each other");
  /* a double tap zooms in on that spot, twice as close, and the spot stays under the finger */
  const mp2 = await box("#tmap");
  const [tx, ty] = [mp2.x + mp2.width * .4, mp2.y + mp2.height * .45];
  const at = () => page.evaluate(([x, y]) => {
    const b = $("tmap").getBoundingClientRect();
    return [tm.view.x + (x - b.left) * tm.view.w / b.width, tm.view.y + (y - b.top) * tm.view.h / b.height];
  }, [tx, ty]);
  const [ax, ay] = await at();
  const w1 = await page.evaluate(() => tm.view.w);
  await page.touchscreen.tap(tx, ty);
  await page.waitForTimeout(60);
  await page.touchscreen.tap(tx, ty);
  await page.waitForTimeout(400);
  assert.ok(await page.evaluate((w) => Math.abs(tm.view.w - w / 2) < 1, w1), "a double tap: twice as close");
  const [bx, by] = await at();
  assert.ok(Math.hypot(bx - ax, by - ay) < 2, `the spot stays put (${ax},${ay} → ${bx},${by})`);
  await page.tap("#tmap .mm-ctl [data-z='0']");
  await page.waitForTimeout(400);
  assert.equal(await page.evaluate(() => Math.abs(mmScale() - 1) < .01), true, "Where you are goes back close in");
  await page.tap("#trlgr");
  await page.waitForTimeout(400);
  await row.locator(".dk-op").tap();
  await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => document.querySelector("#tabs [aria-current]")?.dataset.tab), "trip", "a line's page sits under Trip");
  assert.equal(await page.isVisible("#dk"), true);
  assert.deepEqual(errors, []);
  await context.close();
});

test("Trip map, motion: a quick drag glides on; Settings › Reduce motion On (or the device's own on Auto) stops glides and makes each zoom a jump", async () => {
  const fling = async (page) => {
    const b = await page.locator("#tmap").boundingBox();
    const [x, y] = [b.x + b.width / 2, b.y + b.height / 2];
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x - 120, y, { steps: 6 });
    const v0 = await page.evaluate(() => tm.view.x);
    await page.mouse.up();
    await page.waitForTimeout(500);
    return await page.evaluate((v) => tm.view.x - v, v0);
  };
  const plus = async (page) => {
    const w = await page.evaluate(() => tm.view.w);
    await page.tap("#tmap .mm-ctl [data-z='1']");
    return await page.evaluate((w0) => w0 / tm.view.w, w);
  };
  {
    const { page, context, errors } = await app0({ lastDeck: "d1" });
    await page.evaluate(() => trip());
    await page.waitForSelector("#tmap[data-mode]");
    await page.evaluate(() => zoomBy(.5));
    assert.equal(await page.evaluate(() => document.documentElement.classList.contains("rm")), false);
    assert.ok(await fling(page) > 5, "let go while moving: the map glides on");
    assert.ok(await plus(page) < 1.5, "+ glides in");
    /* Settings › Reduce motion › On */
    await page.evaluate(() => openSettings());
    await page.waitForTimeout(300);
    await page.locator("#mtseg label:has(input[value='less'])").click();
    assert.equal(await page.evaluate(() => document.documentElement.classList.contains("rm") && localStorage.getItem("motion")), "less");
    await page.evaluate(() => closeSettings());
    await page.waitForTimeout(400);
    assert.ok(Math.abs(await fling(page)) < 1, "On: no glide after a drag");
    assert.ok(Math.abs(await plus(page) - 1.6) < .01, "On: + jumps straight there");
    assert.deepEqual(errors, []);
    await context.close();
  }
  {
    /* the device asks for less: Auto follows it */
    const { page, context, errors } = await app0({ lastDeck: "d1" }, null, { reducedMotion: "reduce" });
    assert.equal(await page.evaluate(() => lessMotion()), true, "Auto: the device's Reduce Motion");
    await page.evaluate(() => openSettings());
    await page.waitForTimeout(300);
    assert.equal(await page.locator("#mtseg input[value='auto']").isChecked(), true);
    await page.locator("#mtseg label:has(input[value='less'])").click();
    await page.locator("#mtseg label:has(input[value='auto'])").click();
    assert.equal(await page.evaluate(() => lessMotion() && localStorage.getItem("motion")), null, "back to Auto: nothing kept, the device's setting still holds");
    assert.deepEqual(errors, []);
    await context.close();
  }
});

test("Trip map: a line's panel, a station's card, and Depart from here", async () => {
  const stamps = JSON.stringify({ "L:ACICC_Book1:B1L01": "2026-12-01" });
  const { page, context, errors } = await app0({ stamps, lastDeck: "d1" }, lessonOneDone());
  await page.evaluate(() => trip());
  await page.waitForTimeout(400);
  /* tap the station you're at */
  // the tap lands on the station's tag, drawn over its tap area
  await page.locator('#tmap [data-st="hongshulin"] .mm-tap').tap({ force: true });
  // a tap waits a quarter of a second for a second tap (a double tap zooms) before it picks
  await page.waitForTimeout(400);
  const pan = page.locator("#tpan");
  assert.equal(await pan.isVisible(), true, "the station's card");
  assert.match(await pan.innerText(), /紅樹林\s+Hongshulin\s+紅02 · Book 1, lesson 2/);
  assert.match(await pan.innerText(), /第2站/);
  assert.match(await pan.innerText(), /Words\s+7/);
  assert.equal(await page.locator("#tmap .mm-pl:not(.here)").count(), 0, "the station you're at keeps its one plate");
  await pan.locator(".tp-x").tap();
  assert.equal(await pan.isVisible(), false, "closed");
  /* the line's panel: progress, Depart, its stations. The panel brings no other screen's styles with it: a quiz style
     (.pick) once leaked in on a phone, blowing every button on the Trip page up and stacking the list's small text on
     its station tags. Computed styles, since the text was all still right. */
  const listFonts = () => page.evaluate(() => [...document.querySelectorAll("#trw .trl button")].map((b) => getComputedStyle(b).fontSize).join());
  const fonts0 = await listFonts();
  const leaked = () => page.evaluate(() => [...document.querySelectorAll("#tpan small")].filter((x) => getComputedStyle(x).position === "absolute").length);
  await page.evaluate(() => openLine(0));
  await page.waitForTimeout(100);
  assert.equal(await listFonts(), fonts0, "the Trip page's buttons keep their size with a line open");
  assert.equal(await leaked(), 0, "the line's rows keep their small text in place");
  assert.match(await pan.innerText(), /淡水信義線\s+Tamsui-Xinyi Line · ACICC Book 1/);
  assert.match(await pan.innerText(), /1 of 11 stamped/);
  assert.match(await pan.locator(".tp-go").innerText(), /Depart ·\s+紅樹林\s+R27/);
  assert.equal(await pan.locator(".tp-r").count(), 11, "one row per stop");
  assert.match(await pan.locator(".tp-r").nth(0).innerText(), /淡水[\s\S]*紅01 · 歡迎你來臺灣！ · 7 words[\s\S]*Stamped/);
  assert.match(await pan.locator(".tp-r").nth(1).innerText(), /Next/);
  assert.equal(await page.locator("#tmap .mm-glow").count() > 0, true, "the line is lit on the map");
  assert.equal(await page.isVisible("#tmap [data-z='1']") || await page.isVisible("#tmap [data-z='-1']"), false, "no + or − over a line in focus");
  assert.equal(await page.isVisible("#tmap [data-z='0']"), true, "Where you are stays");
  /* the line fits clear of the 全台 / 台北 switch and the button left on the map */
  assert.equal(await page.evaluate(() => {
    const sw = document.querySelector("#tmap .mm-sw").getBoundingClientRect();
    const zm = document.querySelector("#tmap .mm-zm").getBoundingClientRect();
    return [...document.querySelectorAll("#tmap .mm-glow")].every((g) => {
      const b = g.getBoundingClientRect();
      const hit = (r) => b.left < r.right && r.left < b.right && b.top < r.bottom && r.top < b.bottom;
      return !hit(sw) && !hit(zm);
    });
  }), true, "nothing of the line under the switch or the buttons");
  /* on a phone the card opens short, down to Depart, so the line shows on the map above it; its grip (an up arrow)
     opens it over the map with its stations (a down arrow), and shuts it again */
  const gr = pan.locator(".tp-gr");
  const arrow = () => gr.evaluate((e) => getComputedStyle(e).getPropertyValue("--b").trim());
  const ht = () => pan.evaluate((e) => e.getBoundingClientRect().height);
  assert.equal(await arrow(), "-1", "an up arrow while short");
  const shortH = await ht();
  assert.equal(await pan.evaluate((e) => e.querySelector(".tp-r").getBoundingClientRect().top >= e.getBoundingClientRect().bottom - 1), true, "the stations wait below the fold");
  assert.equal(await pan.evaluate((e) => e.querySelector(".tp-go").getBoundingClientRect().bottom <= e.getBoundingClientRect().bottom), true, "Depart shows");
  await gr.tap();
  await page.waitForTimeout(350);
  assert.equal(await gr.getAttribute("aria-expanded"), "true");
  assert.equal(await arrow(), "1", "a down arrow while open");
  assert.ok(await ht() > shortH + 100, "the grip opens the card up");
  /* open, only the stations scroll: the line's name, stamped and Depart stay put; the rows touch, so the line runs on
     unbroken from tag to tag */
  const goTop = () => pan.evaluate((e) => e.querySelector(".tp-go").getBoundingClientRect().top);
  const go0 = await goTop();
  await pan.evaluate((e) => { e.querySelector(".tp-ls").scrollTop = 200; });
  assert.ok(Math.abs(await goTop() - go0) < 1, "Depart stays put while the stations scroll");
  assert.equal(await pan.evaluate((e) => { const r = [...e.querySelectorAll(".tp-r")].map((x) => x.getBoundingClientRect()); return r.every((b, i) => !i || Math.abs(b.top - r[i - 1].bottom) < 1); }), true, "no gap between rows");
  await pan.evaluate((e) => { e.querySelector(".tp-ls").scrollTop = 0; });
  /* a row being pressed shows it, but it and its piece of the line stay where they are */
  const row1 = pan.locator(".tp-r button").nth(1);
  const at = () => row1.evaluate((b) => JSON.stringify([b, ...b.querySelectorAll(".tp-rail,.tag")].map((x) => { const r = x.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; })));
  const [still, bg] = [await at(), await row1.evaluate((b) => getComputedStyle(b).backgroundColor)];
  await row1.hover();
  await page.mouse.down();
  await page.waitForTimeout(250);
  assert.equal(await row1.evaluate((b) => b.matches(":active")), true);
  assert.equal(await at(), still, "nothing moves under a press");
  assert.notEqual(await row1.evaluate((b) => getComputedStyle(b).backgroundColor), bg, "the press shows");
  await page.mouse.move(2, 2);
  await page.mouse.up();
  await gr.tap();
  await page.waitForTimeout(350);
  assert.ok(Math.abs(await ht() - shortH) < 2, "and shuts it again");
  await gr.tap();
  await page.waitForTimeout(350);
  /* a row opens its station; its close goes back to the line */
  await pan.locator(".tp-r button").nth(2).tap();
  assert.match(await pan.innerText(), /竹圍\s+Zhuwei\s+紅03 · Book 1, lesson 3/);
  assert.equal(await listFonts(), fonts0, "and with a station open");
  assert.equal(await page.locator("#tmap .mm-pl").count(), 2, "two plates: the station picked and where you are");
  assert.equal(await page.locator('#tmap .mm-st[data-st="zhuwei"] .mm-pl:not(.here)').count(), 1, "the picked one in its own look");
  assert.equal(await page.locator("#tmap .mm-pl.here").count(), 1, "and one, in the line's colour, where you are");
  /* the picked station's tag is lifted onto its plate, which hugs it: no ring or oval round it */
  // the line opened whole, zoomed out past the tags: come in close on the station to see its tag
  await page.evaluate(() => viewAt(...mmXY("zhuwei"), 1));
  const fit = await page.evaluate(() => {
    const pl = document.querySelector("#tmap .mm-pl .mm-pl-b").getBoundingClientRect();
    const tg = document.querySelector('#tmap .mm-st[data-st="zhuwei"] g[transform] rect').getBoundingClientRect();
    return [pl.width / tg.width, pl.height / tg.height];
  });
  assert.ok(fit.every((n) => n > 1.05 && n < 1.6), "the plate is a little bigger than the tag all round: " + fit);
  await pan.locator(".tp-x").tap();
  assert.match(await pan.innerText(), /1 of 11 stamped/, "back to the line");
  await pan.locator(".tp-gr").tap();
  await page.waitForTimeout(350);
  await pan.locator(".tp-r button").nth(2).tap();
  await pan.locator(".tp-go").tap();
  await page.waitForTimeout(600);
  assert.equal(await page.isVisible("#quiz"), true, "the ride starts");
  assert.equal(await page.evaluate(() => $("lf").value + "|" + $("lt").value), "B1L03|B1L03", "from that station");
  assert.deepEqual(errors, []);
  await context.close();
});

test("Trip on a computer: opening a station's card keeps the map and header in place", async () => {
  const stamps = JSON.stringify({ "L:ACICC_Book1:B1L01": "2026-12-01" });
  const { page, context, errors } = await app0({ stamps, lastDeck: "d1" }, lessonOneDone(), { device: "desktop" });
  await page.evaluate(() => trip());
  await page.waitForSelector("#tmap[data-mode]");
  await page.waitForTimeout(400);
  const where = () => page.evaluate(() => {
    const y = (id) => document.querySelector(id).getBoundingClientRect();
    // the grid's one row (the box itself can be stretched taller by the page around it)
    const grid = () => parseFloat(getComputedStyle($("trw")).gridTemplateRows);
    return { map: y("#tmap").top + scrollY, hd: y("#trip header").bottom + scrollY, trw: grid(), mapH: y("#tmap").height, pan: y("#tpan").bottom - y("#tmap").bottom, doc: document.documentElement.scrollHeight };
  });
  const a = await where();
  // a station with a lesson (the tallest card), then a side trip
  for (const sid of ["hongshulin", "xinbeitou"]) {
    await page.evaluate((s) => openStation(s), sid);
    await page.waitForTimeout(100);
    assert.equal(await page.isVisible("#tpan"), true, sid + ": the card shows");
    const b = await where();
    assert.equal(b.map, a.map, sid + ": the map stays where it was");
    assert.ok(b.map >= b.hd, sid + ": the map stays under the header");
    assert.ok(b.trw <= b.mapH + 1, `${sid}: the card adds no height under the map (${b.trw} vs ${b.mapH})`);
    assert.ok(b.pan <= 1, `${sid}: the card ends by the map's bottom (${b.pan})`);
    assert.ok(b.doc <= a.doc, sid + ": the page grows no taller");
    await page.locator("#tpan .tp-x").click();
  }
  assert.deepEqual(errors, []);
  await context.close();
});

test("Trip map: picking a line fits all of it, end to end, names and end badges too, in the middle of the map you can see (phone and computer)", async () => {
  for (const [device, viewport] of [["android"], ["desktop"], ["desktop", { width: 1366, height: 850 }]]) {
    const { page, context, errors } = await app0({ lastDeck: "d1" }, null, viewport ? { device, viewport } : { device });
    await page.evaluate(() => trip());
    await page.waitForSelector("#tmap[data-mode]");
    await page.waitForTimeout(400);
    for (const li of [0, 1, 3]) {
      await page.evaluate((l) => openLine(l), li);
      await page.waitForTimeout(150);
      // the line as drawn (its stations, their names, its end badges), and the room the switch, buttons and sheet leave
      const r = await page.evaluate((l) => {
        const box = $("tmap").getBoundingClientRect();
        const u = lineBox(l);
        const pan = $("tpan").getBoundingClientRect();
        const t = pan.top - box.top;
        const bot = trlDock() && t > 120 && t < box.height ? t : box.height;
        const sw = document.querySelector("#tmap .mm-sw").getBoundingClientRect();
        const zm = document.querySelector("#tmap .mm-zm").getBoundingClientRect();
        return {
          l: u.left - box.left, t: u.top - box.top, r: u.right - box.left, b: u.bottom - box.top,
          W: box.width, bot, swB: sw.bottom - box.top, zL: zm.left - box.left, zT: zm.top - box.top, whole: tm.view.w >= maxW() - 1,
        };
      }, li);
      const tag = `${device}${viewport ? " " + viewport.width : ""}, line ${li}: ${JSON.stringify(r)}`;
      if (r.whole) {
        // the map's widest view already: it can't fit any smaller
        continue;
      }
      // nothing of it past an edge, under the switch, under the card or under the zoom buttons
      assert.ok(r.l >= 2 && r.r <= r.W - 2 && r.t >= r.swB + 2 && r.b <= r.bot - 2, "all of it in view, clear of the switch, " + tag);
      assert.ok(r.r <= r.zL - 2 || r.b <= r.zT - 2, "clear of the zoom buttons, " + tag);
      // in the middle of the room left of the buttons, or of the room above them
      const mid = (right, foot) => Math.abs(r.l - (right - r.r)) < 24 && Math.abs((r.t - r.swB) - (foot - r.b)) < 24;
      // (the buttons can sit under the card, then the room above them ends at the card)
      assert.ok(mid(r.zL, r.bot) || mid(r.W, Math.min(r.zT, r.bot)), "near the middle, " + tag);
    }
    assert.deepEqual(errors, []);
    await context.close();
  }
});

test("Stamps: a tab per line and its pages, the 滿分 seal, milestones; every earned stamp shows", async () => {
  const got = { "L:ACICC_Book1:B1L01": "2026-12-01", "M:ACICC_Book1:B1L01": "2026-12-01", first: "2026-11-30", "streak:3": "2026-12-02" };
  const { page, context, errors } = await app0({ stamps: JSON.stringify(got), lastDeck: "d1" }, lessonOneDone());
  const cells = page.locator("#bkb .bkcell");
  const tab = (g) => page.locator(`#bkl .bk-tab[data-g="${g}"]`);
  // the page has landed
  const still = () => page.waitForFunction(() => !document.querySelector("#bkb .pt-lf, #bkb .pt-fo"));
  const size = () => page.evaluate(() => { const r = document.getElementById("bkb").getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height), Math.round(r.top + scrollY)].join(); });
  await page.tap("#tbbook");
  await page.waitForTimeout(400);
  assert.equal(await page.innerText("#bkn"), "1 of 136 stamps · 1 with a 滿分 seal", "every station of the six lines counts");
  assert.equal(await page.locator("#book header #hdi #syc").count(), 1, "the header holds the streak, the cloud and the theme");
  assert.equal(await page.isVisible("#bkx"), false, "not the empty book");
  assert.equal(await page.innerText("#bkl"), "目\n紅\n綠\n藍\n橘\n黃\n棕\n章", "the contents, the six lines, the milestones");
  /* the first time the book is shut; its cover opens it at the latest stamps and the contents */
  assert.equal(await page.isVisible("#bkb .bk-cv"), true, "shut");
  assert.equal(await page.isDisabled("#bkpv"), true);
  const big = await size();
  await page.tap("#bkb .bk-cv");
  assert.equal(await page.locator("#bkb .pt-lf.hard").count(), 1, "the cover swings open");
  await still();
  assert.equal(await size(), big, "as big open as shut");
  assert.equal(await tab("contents").getAttribute("aria-current"), "page", "opens at the contents");
  const rows = page.locator("#bkb .bk-tc");
  assert.equal(await rows.count(), 7);
  assert.match(await rows.nth(0).innerText(), /淡水信義線\s*Book 1\s*1\/29/);
  assert.match(await rows.nth(1).innerText(), /松山新店線\s*Book 2\s*0\/20/, "a line whose book isn't added has its pages too");
  /* the latest three stamps, newest first */
  assert.equal(await cells.count(), 3);
  assert.match(await cells.nth(0).innerText(), /3-day streak/);
  assert.match(await cells.nth(1).innerText(), /淡水\s+Dec 1 · 滿分/);
  await page.tap("#tbhome");
  await page.tap("#tbbook");
  await page.waitForFunction(() => document.querySelector("#bkb .bk-tc") && !document.querySelector("#bkb .bk-cv"));
  await rows.nth(0).click();
  await still();
  assert.equal(await size(), big, "as big on a line's page");
  assert.equal(await tab("ACICC_Book1").getAttribute("aria-current"), "page");
  assert.ok(await tab("ACICC_Book1").evaluate((e) => e === document.activeElement), "the focus moves on to the line's tab");
  assert.match(await page.innerText("#bkb .bkhd"), /淡水信義線\s+Tamsui-Xinyi Line · Book\s1\s+1 of 29/);
  assert.equal(await cells.count(), 6, "six stamps a page on a phone");
  assert.equal(await page.innerText("#bkpc"), "Page 1 of 5", "29 stations and the whole book");
  assert.equal(await page.locator("#bkb .bkcell:not(.no)").count(), 1);
  assert.equal(await cells.first().locator(".bk-seal").count(), 1, "滿分 seal on station 1");
  assert.match(await cells.first().innerText(), /淡水\s+Dec 1 · 滿分/);
  assert.match(await cells.nth(1).innerText(), /R27\s+紅樹林\s+Next stop/);
  assert.match(await cells.nth(2).innerText(), /R26\s+竹圍\s+Lesson 3/);
  /* with the real stamps on this device (stamp-art.ts), an earned station shows its own stamp instead of the drawing */
  assert.equal(await cells.first().locator("svg.st-real").count(), 0);
  await page.evaluate(async () => {
    artUrls.set("stamps/R28", "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAAAAAA6fptVAAAACklEQVR4nGP4DwABAQEAWk1v8QAAAABJRU5ErkJggg==");
    await openBook("ACICC_Book1");
  });
  assert.equal(await cells.first().locator("svg.st-real image").count(), 1, "R28's real stamp");
  assert.equal(await cells.first().locator(".bk-seal").count(), 1, "still with its seal");
  /* turning pages: the button, the arrow keys, a swipe; the branch comes after the station it leaves */
  await page.tap("#bknx");
  await still();
  assert.equal(await page.innerText("#bkpc"), "Page 2 of 5");
  assert.match(await cells.nth(1).innerText(), /R22A\s+新北投\s+Side trip · Tones/);
  await page.evaluate(() => artRepaint());
  await page.waitForTimeout(200);
  assert.equal(await page.innerText("#bkpc"), "Page 2 of 5", "new art leaves the page open where it is");
  await page.evaluate(() => artClear());
  await page.focus("#bknx");
  await page.keyboard.press("ArrowRight");
  await still();
  assert.equal(await page.innerText("#bkpc"), "Page 3 of 5");
  /* a finger: the leaf follows it, falls back when let go early, turns past a quarter */
  const finger = (type, x) => page.evaluate(([t, dx]) => {
    const el = document.getElementById("bkb"), r = el.getBoundingClientRect();
    el.setPointerCapture = () => {};
    el.dispatchEvent(new PointerEvent(t, { pointerId: 7, isPrimary: true, pointerType: "touch", bubbles: true, clientX: r.left + r.width / 2 + dx, clientY: r.top + 200 }));
  }, [type, x]);
  await finger("pointerdown", 0);
  await finger("pointermove", 20);
  await finger("pointermove", 60);
  assert.equal(await page.locator("#bkb .pt-fo").count(), 1, "the page before hangs on the finger");
  await page.waitForTimeout(120);
  await finger("pointerup", 60);
  await still();
  assert.equal(await page.innerText("#bkpc"), "Page 3 of 5", "let go early: it falls back");
  await finger("pointerdown", 0);
  await finger("pointermove", 20);
  await finger("pointermove", 150);
  await finger("pointerup", 150);
  await still();
  assert.equal(await page.innerText("#bkpc"), "Page 2 of 5", "a swipe to the right goes back");
  /* a corner held: the paper folds, with the page behind on view; let go early it falls back, past the middle it turns */
  const corner = (type, x, y) => page.evaluate(([t, dx, dy]) => {
    const el = document.getElementById("bkb"), r = el.getBoundingClientRect();
    el.querySelector(".pt-co.r:not(.t)").dispatchEvent(new PointerEvent(t, { pointerId: 8, isPrimary: true, pointerType: "touch", bubbles: true, clientX: r.right - 12 + dx, clientY: r.bottom - 12 + dy }));
  }, [type, x, y]);
  await corner("pointerdown", 0, 0);
  await page.waitForSelector("#bkb .pt-fo");
  await corner("pointermove", -20, -10);
  await corner("pointermove", -90, -60);
  await page.waitForFunction(() => document.querySelector("#bkb .pt-fp .pt-in").style.clipPath.split(",").length === 5);
  assert.equal(await page.locator("#bkb .pt-pg.r .bkp").count() > 0, true, "the page behind is there");
  await page.waitForTimeout(120);
  await corner("pointerup", -90, -60);
  await still();
  assert.equal(await page.innerText("#bkpc"), "Page 2 of 5", "let go early");
  await corner("pointerdown", 0, 0);
  await corner("pointermove", -20, -10);
  await corner("pointermove", -300, -40);
  await page.waitForTimeout(120);
  await corner("pointerup", -300, -40);
  await still();
  assert.equal(await page.innerText("#bkpc"), "Page 3 of 5", "let go past the middle");
  await page.tap("#bkpv");
  await still();
  /* turned back halfway: no waiting, and it ends where it was last sent */
  await page.evaluate(() => { bkTurn(1); bkTurn(-1); bkTurn(1); bkTurn(1); });
  assert.equal(await page.locator("#bkb .pt-lf").count(), 0, "paper folds; only the cover is a stiff leaf");
  assert.equal(await page.locator("#bkb .pt-fo").count(), 1, "one page at a time");
  await still();
  assert.equal(await page.innerText("#bkpc"), "Page 4 of 5");
  assert.equal(await cells.count(), 6);
  /* past a line's last page comes the next line */
  await page.tap("#bknx");
  await still();
  await page.tap("#bknx");
  await still();
  assert.equal(await tab("line:1").getAttribute("aria-current"), "page");
  assert.equal(await page.innerText("#bkpc"), "Page 1 of 4");
  /* less motion: the page just changes */
  await page.evaluate(() => { document.documentElement.classList.add("rm"); bkTurn(-1); });
  assert.equal(await page.locator("#bkb .pt-lf").count(), 0);
  await corner("pointerdown", 0, 0);
  await page.waitForTimeout(250);
  await corner("pointerup", 0, 0);
  assert.equal(await page.locator("#bkb .pt-fo").count(), 0, "no fold either");
  assert.equal(await page.innerText("#bkpc"), "Page 5 of 5");
  assert.equal(await size(), big, "as big on a page that isn't full");
  /* a line whose book isn't added: blank frames */
  await tab("line:1").click();
  assert.match(await page.innerText("#bkb .bkhd"), /松山新店線[\s\S]*0 of 20/);
  assert.equal(await page.locator("#bkb .bkcell.no .bk-slot").count(), 6);
  /* every stamp the catalog says is earned shows earned on one of the pages */
  const want = await page.evaluate(async () => {
    const g = stampsGot();
    return (await stampCatalog()).filter((o) => o.ok || g[o.id]).length;
  });
  const pagesOf = async (g, f) => {
    await tab(g).click();
    const pg = async () => (await page.innerText("#bkpc")).match(/\d+/g).map(Number);
    while ((await pg())[0] > 1) {
      await page.click("#bkpv");
    }
    for (;;) {
      await f();
      const [at, of] = await pg();
      if (at === of) {
        break;
      }
      await page.click("#bknx");
    }
  };
  const count = (s) => page.locator("#bkb " + s).count();
  let seen = 0;
  await pagesOf("ACICC_Book1", async () => {
    seen += await count(".bkcell:not(.no)");
  });
  /* milestones not earned yet: a slot in the stamp's shape with an arc for how far along, the closest one marked Next */
  let text = "", no = 0, slots = 0, pencil = 0, next = 0, arcs = 0;
  await pagesOf("Milestones", async () => {
    seen += await count(".bkcell:not(.no)");
    no += await count(".bkcell.no");
    slots += await count(".bkcell.no .ms-sl");
    pencil += await count(".bkcell.no svg.st");
    next += await count(".bkcell.mnx");
    arcs += await count(".bkcell.no .ms-arc");
    text += await page.innerText("#bkb") + "\n";
  });
  assert.equal(seen, want);
  assert.match(text, /First session[\s\S]*3-day streak/);
  assert.equal(slots, no, "every one not earned is a slot");
  assert.equal(pencil, 0, "no pencil stamps");
  assert.equal(next, 1, "one next milestone");
  assert.match(text, /Next · \d+ of \d+/);
  const started = await page.evaluate(async () => (await stampCatalog()).filter((o) => o.grp === "Milestones" && !o.ok && !stampsGot()[o.id] && o.prog && o.prog.l > 0).length);
  assert.equal(arcs, started, "an arc on each one started");
  /* past the milestones the book shuts on its back cover, and opens from there */
  await page.click("#bknx");
  assert.equal(await page.isVisible("#bkb .bk-cv.bk"), true, "the back cover ends the book");
  assert.equal(await page.isDisabled("#bknx"), true);
  assert.equal(await size(), big, "as big shut on its back");
  await page.click("#bkpv");
  assert.equal(await tab("Milestones").getAttribute("aria-current"), "page");
  /* the open bookmark again: the contents, then the cover */
  await tab("Milestones").click();
  assert.equal(await tab("contents").getAttribute("aria-current"), "page");
  await tab("contents").click();
  assert.equal(await page.isVisible("#bkb .bk-cv:not(.bk)"), true, "shut again");
  await tab("Milestones").click();
  /* a computer: two pages of nine side by side */
  await tab("ACICC_Book1").click();
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.waitForTimeout(200);
  assert.equal(await count(".bkp"), 2);
  assert.equal(await cells.count(), 18);
  assert.equal(await page.innerText("#bkpc"), "Page 1 of 2");
  const wide = await size();
  await page.evaluate(() => { document.documentElement.classList.remove("rm"); bkSel = "contents"; bkPage = 0; bkPaint(); bkTurn(-1); });
  await still();
  assert.equal(await page.isVisible("#bkb .bk-cv"), true, "back past the contents shuts the book");
  /* Change cover, on the shut book: one not earned is only looked at, a free one goes on the book, front and back */
  await page.click("#bkcv");
  assert.equal(await page.locator("#cvpn [data-k]").count(), 7);
  await page.click('#cvpn [data-k="forest"]');
  assert.match(await page.innerText("#cvpn .cd-jk"), /To earn it: Fill 3 whole lines/);
  assert.equal(await page.evaluate(() => coverNow()), "tie", "locked: not taken");
  await page.click('#cvpn [data-k="blue"]');
  await page.keyboard.press("Escape");
  assert.equal(await page.isVisible("#cvdlg"), false);
  assert.equal(await page.evaluate(() => document.activeElement.id), "bkcv");
  const cloth = () => page.evaluate(() => getComputedStyle(document.querySelector("#bkb .bk-cv")).backgroundColor);
  assert.equal(await cloth(), "rgb(34, 52, 79)");
  assert.equal(await page.locator("#bkb .bk-cv .n").count(), 0, "no name on the card, none on the cover");
  await page.evaluate(() => { LS.set("idName", "<b>小明"); bkPaint(); });
  assert.equal(await page.locator("#bkb .bk-cv .n").textContent(), "<b>小明");
  /* covers are given once, for stations stamped and whole lines, and stay */
  assert.deepEqual(await page.evaluate(() => { coverCheck({ st: 20, line: 0 }); coverCheck({ st: 0, line: 0 }); return Object.keys(COVERS).filter(coverHas); }), ["tie", "blue", "red", "orange"]);
  assert.equal((await size()).split(",")[1], wide.split(",")[1]);
  await page.evaluate(() => { bkTurn(1); bkTurn(-1); });
  await still();
  assert.equal(await page.locator("#bkb .bkp").count(), 0, "shut again halfway: nothing left open");
  assert.deepEqual(errors, []);
  await context.close();
});

test("Stamps: every shape is drawn as big as the others, and takes no style from the route's rows", async () => {
  const { page, errors } = await app0({ stamps: JSON.stringify({ "L:ACICC_Book1:B1L01": "2026-12-01" }), lastDeck: "d1" }, lessonOneDone());
  const r = await page.evaluate(async () => {
    const codes = METRO_BOOKS.flatMap((_, li) => lineStops(li).map((s) => s.code));
    const dot = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAAAAAA6fptVAAAACklEQVR4nGP4DwABAQEAWk1v8QAAAABJRU5ErkJggg==";
    artUrls.set("stamps/R28", dot);
    await openBook("ACICC_Book1");
    const box = document.querySelector("#bkb .bkcell svg.st-real");
    const css = getComputedStyle(box);
    // the outer ring or edge of the drawn stamps, in the 96-unit box
    const host = document.createElement("div");
    host.style.cssText = "position:fixed;left:0;top:0;width:96px;height:96px";
    document.body.append(host);
    const size = (svg, el) => {
      host.innerHTML = svg;
      host.firstChild.style.cssText = "width:96px;height:96px";
      const b = host.querySelector(el).getBoundingClientRect();
      return [b.width, b.height, b.left + b.width / 2, b.top + b.height / 2];
    };
    const drawn = {
      circle: size(stampSVG({ shape: "circle", ink: "red", big: "三日" }), "g g g circle"),
      square: size(stampSVG({ shape: "square", ink: "red", big: "初" }), "g g g rect"),
      landmark: size(lmStamp(stopAtCode(0, "R28"), "red", "第一站"), "g g circle:not([r='39'])"),
    };
    host.remove();
    return { unfitted: codes.filter((c) => !artFits.has(c)), out: [...artFits].filter(([, [x, y, w]]) => x < -5 || y < -5 || w < 55 || w > 102).map((x) => x[0]), n: codes.length, pad: css.padding, svg: box.getBoundingClientRect().width, cell: box.parentElement.getBoundingClientRect().width, drawn };
  });
  assert.equal(r.n, 136);
  assert.deepEqual(r.unfitted, [], "every station's stamp has its place in the box");
  assert.deepEqual(r.out, []);
  assert.equal(r.pad, "0px", "no padding of a route row");
  assert.equal(r.svg, r.cell);
  for (const [k, [w, h, x, y]] of Object.entries(r.drawn)) {
    const area = k === "square" ? w * h : Math.PI * w * h / 4;
    assert.ok(Math.abs(area / 5281 - 1) < .12, k + " covers the same area: " + area);
    assert.ok(Math.abs(x - 48) < 1 && Math.abs(y - 48) < 1, k + " is centred");
  }
  assert.deepEqual(errors, []);
});

test("Stamps, nothing collected: the empty book and the way to station 01 (dark mode too)", async () => {
  const { page, context, errors } = await app0({ lastDeck: "d1" }, null, { colorScheme: "dark" });
  await page.tap("#tbbook");
  await page.waitForTimeout(400);
  assert.equal(await page.isVisible("#bkx"), true);
  assert.equal(await page.isVisible("#bkl"), false);
  assert.equal(await page.isVisible("#bkr"), false, "no latest stamps yet");
  assert.match(await page.innerText("#bkx"), /Your book is empty/);
  assert.match(await page.innerText("#bkx"), /Station 01 is 淡水 Tamsui/);
  assert.equal(await page.innerText("#bkgo"), "Depart for 淡水");
  await page.tap("#bkgo");
  await page.waitForTimeout(600);
  assert.equal(await page.isVisible("#quiz"), true, "the ride starts");
  assert.deepEqual(errors, []);
  await context.close();
});

test("a perfect ride on a station records its 滿分 seal", async () => {
  const { page, context, errors } = await app0({ lastDeck: "d1" });
  await page.evaluate(async () => {
    await openDeck("d1");
    cur = { i: 0, c: deck.cards[0] };
    await finishSession({ right: 6, total: 6 });
  });
  const g = await page.evaluate(() => stampsGot());
  assert.ok(g["M:ACICC_Book1:" + (await page.evaluate(() => deck.cards[0].g))], "the seal is kept with the stamps");
  assert.deepEqual(errors, []);
  await context.close();
});

test("Trip map: a deck that isn't a book rides a free line on its own city map; 全台 shows the island", async () => {
  /* its six lessons were put on A1-A3 and A5-A7: A4 opened later, so it sits between them with no lesson */
  const route = JSON.stringify([["A1"], ["A2"], ["A3"], ["A5"], ["A6"], ["A7"]].map(([c]) => [6, "A_" + c]));
  const o = await openApp(app, { device: "android" });
  await seed(o.page, { cards, name: "My words", prog: lessonOneDone(), local: { si: "0", ob: "1", stampsInit: "1", lastDeck: "d1", "route@d1": route, stamps: JSON.stringify({ "L:My_words:B1L01": "2026-12-01" }) } });
  const { page, context, errors } = o;
  await page.evaluate(() => trip());
  await page.waitForTimeout(500);
  assert.match(await page.getAttribute("#tmap svg", "aria-label"), /^Taoyuan Airport MRT map\. Your lines: Taoyuan Airport MRT \(My words\)\./);
  assert.equal(await page.locator("#tmap .mm-st").count(), 22, "the airport line's stations");
  assert.deepEqual(await page.locator("#tmap .mm-sw button").allInnerTexts(), ["全台 Taiwan", "台北 Taipei", "機場 Airport"]);
  assert.equal(await page.getAttribute("#tmap .mm-sw [data-sw='airport']", "aria-pressed"), "true");
  assert.ok(await page.locator("#tmap .mm-xm").count() >= 2, "changes to the Taipei Metro and the high speed rail");
  /* the line's panel: its lessons, and the new station between them */
  await page.evaluate(() => openLine(6));
  const pan = page.locator("#tpan");
  assert.equal(await pan.locator(".tp-r").count(), 7);
  assert.match(await pan.locator(".tp-r").nth(3).innerText(), /新莊副都心[\s\S]*New · no lesson/);
  assert.match(await pan.locator(".tp-r").nth(0).innerText(), /台北車站[\s\S]*機01 · 7 words · ⇄ 北捷/);
  /* 全台: the island, the free lines, Taipei's inset; the inset goes back to Taipei */
  await page.tap("#tmap .mm-sw [data-sw='tw']");
  await page.waitForTimeout(200);
  assert.equal(await page.getAttribute("#tmap", "data-mode"), "tw");
  assert.equal(await page.locator("#tmap .tw-l").count(), 5);
  assert.equal(await page.locator("#tmap .mm-add, #tmap .mm-key").count(), 0, "nothing over the island: Add deck and the key are in the bar");
  /* the ⓘ by Add deck: the next free line and the map's key; Add a deck names it too */
  await page.tap("#trli");
  assert.ok(await page.isVisible("#trlinfo"));
  assert.match(await page.innerText("#trlinfo"), /Next free line: 台中捷運綠線[\s\S]*Taichung Green Line next[\s\S]*Free line for a new deck[\s\S]*High speed rail/);
  await page.tap("#tmap .mm-sw [data-sw='tw']");
  assert.equal(await page.isVisible("#trlinfo"), false, "a tap anywhere else shuts it");
  await page.locator("#tmap .tw-in rect").tap({ force: true });
  // after the quarter second a tap waits for a second one
  await page.waitForTimeout(450);
  assert.match(await page.getAttribute("#tmap svg", "aria-label"), /^Taipei Metro map\./);
  assert.notEqual(await page.getAttribute("#tmap", "data-mode"), "tw");
  await page.tap("#new");
  assert.equal(await page.isVisible("#imp"), true, "Add deck opens Add a deck");
  assert.match(await page.innerText("#imfr"), /Next free line: 台中捷運綠線\s*A deck you import rides the Taichung Green Line next/);
  assert.deepEqual(errors, []);
  await context.close();
});

test("a book in Your lines shows its line on the map with its card; the chevron and Line page open the line page", async () => {
  for (const device of ["android", "desktop"]) {
    const { page, context, errors } = await app0({ lastDeck: "d1" }, null, { device });
    await page.evaluate(() => trip());
    await page.waitForSelector("#tmap[data-mode]");
    if (device === "android") {
      await page.click("#trltg");
      await page.waitForFunction(() => !document.querySelector("#trlb").inert);
      await page.waitForTimeout(400);
    }
    const row = page.locator("#decks .deck").first();
    await row.locator(".nm").click();
    await page.waitForTimeout(450);
    assert.equal(await page.evaluate(() => $("dk").classList.contains("hid")), true, device + ": still on Trip");
    assert.ok(await page.evaluate(() => tm.selLine >= 0), device + ": its line is picked");
    assert.equal(await page.isVisible("#tpan .tp-go"), true, device + ": the card has Depart");
    assert.equal(await page.isVisible("#tpan .tp-ln"), true, device + ": and Line page");
    assert.equal(await row.evaluate(r => r.classList.contains("on")), true, device + ": the book is marked");
    if (device === "android") {
      assert.equal(await page.getAttribute("#trltg", "aria-expanded"), "false", "the sheet folds down so the line shows");
    }
    await page.click("#tpan .tp-x");
    assert.equal(await page.evaluate(() => tm.selLine), -1, device + ": ✕ clears it");
    assert.equal(await row.evaluate(r => r.classList.contains("on")), false, device + ": and the mark");
    if (device === "android") {
      await page.click("#trltg");
      await page.waitForFunction(() => !document.querySelector("#trlb").inert);
      await page.waitForTimeout(400);
    }
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector("#tmap .mm-hit")).vectorEffect), "non-scaling-stroke", "a line's tap area keeps its size at every zoom");
    await page.click("#decks .deck .dk-op");
    await page.waitForTimeout(300);
    assert.equal(await page.evaluate(() => $("dk").classList.contains("hid")), false, device + ": the chevron opens the line page");
    assert.deepEqual(errors, []);
    await context.close();
  }
});
