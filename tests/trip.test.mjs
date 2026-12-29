/* The Trip tab's metro map, its line panel and station card, and the list of lines, and the Stamps tab (UI revamp phase 7): every stamp the old stamp book showed
   is in the new grid, the 滿分 seal on a station, and the empty book. */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { serveApp, openApp, closeBrowser, fixture, seed, openLines, mapStill, panelLinePage } from "./helpers/app.mjs";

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
  assert.match(await page.getAttribute("#tmap svg", "aria-label"), /Your lines: Tamsui-Xinyi Line \(Book 1\)\. You are at station 2 of 11, Hongshulin, on the Tamsui-Xinyi Line\./);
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
  await mapStill(page);
  assert.equal(await page.evaluate(() => Math.abs(mmScale() - 1) < .01), true, "Where you are goes back close in");
  await page.tap("#trlgr");
  await page.waitForTimeout(400);
  // the book you ride is the row open: a tap on it opens its card, whose Line page opens the page
  await row.locator(".nm").tap();
  await panelLinePage(page, "tap");
  await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => document.querySelector("#tabs [aria-current]")?.dataset.tab), "trip", "a line's page sits under Trip");
  assert.equal(await page.isVisible("#dk"), true);
  assert.deepEqual(errors, []);
  await context.close();
});

test("Escape on a computer, or back on a phone, closes ⋯, then the line's panel, and only then leaves the map", async () => {
  for (const device of ["desktop", "android"]) {
    const { page, context, errors } = await openApp(app, { device });
    await seed(page, { cards, local: { si: "0", ob: "1" } });
    await page.evaluate(() => trip());
    await page.waitForTimeout(400);
    const back = async () => {
      if (device === "desktop") await page.keyboard.press("Escape");
      else await page.goBack();
      await page.waitForTimeout(300);
    };
    await page.evaluate(() => {
      openLine(0);
      openStation(tm.lines.get(0).les[0].sid, 0);
    });
    assert.ok(await page.evaluate(() => !!tm.selSt), "a station is picked in its line's panel");
    await page.evaluate(() => redraw());
    await page.waitForTimeout(100);
    assert.ok(await page.evaluate(() => !!tm.selSt), device + ": Trip drawn again (after a sync) leaves it open");
    // on a computer Line page is a button: ⋯ is there only with something more to do at that station
    if (await page.isVisible("#tpan .tps-mo")) {
      await page.click("#tpan .tps-mo");
      assert.equal(await page.isVisible("#tpan .tps-mn"), true);
      await back();
      assert.equal(await page.isVisible("#tpan .tps-mn"), false, device + ": ⋯ closes first");
      assert.ok(await page.isVisible("#tpan"));
    } else {
      assert.equal(device, "desktop", "a phone always has ⋯ at a lesson");
    }
    await back();
    assert.ok(await page.isHidden("#tpan"), device + ": the line's panel closes");
    assert.equal(await page.evaluate(() => tm.selSt), "");
    assert.equal(await page.evaluate(() => cur_()), "trip");
    await back();
    assert.equal(await page.evaluate(() => cur_()), device === "desktop" ? "trip" : "home");
    assert.deepEqual(errors, []);
    await context.close();
  }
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
    await page.evaluate(() => openSettings("snd"));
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
    await page.evaluate(() => openSettings("snd"));
    await page.waitForTimeout(300);
    assert.equal(await page.locator("#mtseg input[value='auto']").isChecked(), true);
    await page.locator("#mtseg label:has(input[value='less'])").click();
    await page.locator("#mtseg label:has(input[value='auto'])").click();
    assert.equal(await page.evaluate(() => lessMotion() && localStorage.getItem("motion")), null, "back to Auto: nothing kept, the device's setting still holds");
    assert.deepEqual(errors, []);
    await context.close();
  }
});

test("Trip map: a station opens in its line's panel, with its ticket and what comes next there", async () => {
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
  assert.equal(await pan.isVisible(), true, "its line's panel");
  const tk = pan.locator(".tps-tk");
  assert.match(await tk.innerText(), /R27[\s\S]*紅樹林\s+Hongshulin[\s\S]*我的家人/, "its ticket");
  assert.equal(await pan.locator(".tp-r.on button").getAttribute("data-st"), "hongshulin", "its row is the one marked");
  assert.equal(await pan.locator(".tp-go").innerText(), "Learn 7 words");
  assert.equal(await page.locator("#tmap .mm-pl:not(.here)").count(), 0, "the station you're at keeps its one plate");
  await pan.locator(".tps-rl .tp-x").tap();
  assert.equal(await pan.isVisible(), false, "closed");
  /* the line's panel: progress, Depart, its stations. The panel brings no other screen's styles with it: a quiz style
     (.pick) once leaked in on a phone, blowing every button on the Trip page up and stacking the list's small text on
     its station tags. Computed styles, since the text was all still right. */
  const listFonts = () => page.evaluate(() => [...document.querySelectorAll("#trw .trl button")].map((b) => getComputedStyle(b).fontSize).join());
  const fonts0 = await listFonts();
  const leaked = () => page.evaluate(() => [...document.querySelectorAll("#tpan small")].filter((x) => getComputedStyle(x).position === "absolute").length);
  await page.evaluate(() => openLine(0));
  await mapStill(page);
  assert.equal(await listFonts(), fonts0, "the Trip page's buttons keep their size with a line open");
  assert.equal(await leaked(), 0, "the line's rows keep their small text in place");
  assert.equal(await pan.getAttribute("aria-label"), "Tamsui-Xinyi Line");
  assert.equal(await pan.locator(".lb-n").getAttribute("aria-label"), "1 of 11 stamped");
  assert.match(await tk.innerText(), /紅樹林\s+Hongshulin/, "a line opens on its next stop");
  assert.equal(await pan.locator(".tp-r").count(), 11, "one row per stop");
  assert.match(await pan.locator(".tp-r").nth(0).innerText(), /淡水[\s\S]*紅01 · 歡迎你來臺灣！[\s\S]*7 words/);
  assert.equal(await pan.locator(".tp-r").nth(0).locator(".tp-ok").getAttribute("aria-label"), "Stamped");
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
  assert.equal(await pan.evaluate((e) => e.querySelector(".tp-go").getBoundingClientRect().bottom <= e.getBoundingClientRect().bottom), true, "the button shows");
  await gr.tap();
  await page.waitForTimeout(350);
  assert.equal(await gr.getAttribute("aria-expanded"), "true");
  assert.equal(await arrow(), "1", "a down arrow while open");
  assert.ok(await ht() > shortH + 100, "the grip opens the card up");
  assert.equal(await tk.isVisible(), false, "the list has the ticket's room");
  assert.match(await pan.locator(".tps-nm").innerText(), /紅樹林/);
  /* open, only the stations scroll: the name and the buttons stay put; the rows touch, so the line runs on
     unbroken from tag to tag */
  const goTop = () => pan.evaluate((e) => e.querySelector(".tp-go").getBoundingClientRect().top);
  const go0 = await goTop();
  await pan.evaluate((e) => { e.querySelector(".tp-ls").scrollTop = 200; });
  assert.ok(Math.abs(await goTop() - go0) < 1, "the button stays put while the stations scroll");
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
  /* a row picks its station: only the top and the marks change, and looking saves nothing */
  await pan.locator(".tp-r button").nth(2).tap();
  assert.match(await pan.locator(".tps-nm").innerText(), /竹圍\s+Zhuwei/);
  assert.equal(await pan.locator(".tp-r.on button").getAttribute("data-st"), "zhuwei");
  assert.equal(await pan.locator(".tp-r.nx button").getAttribute("data-st"), "hongshulin", "Next stays on the next stop");
  assert.equal(await page.evaluate(() => localStorage.getItem("lastDeck") + tm.cur), "d10", "the line you ride stays");
  assert.equal(await listFonts(), fonts0, "and with a station picked");
  await mapStill(page);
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
  await gr.tap();
  await page.waitForTimeout(350);
  assert.equal(await tk.isVisible(), true, "short again: the ticket is back");
  await pan.locator(".tps-f .tps-bk").tap();
  assert.equal(await pan.locator(".tp-r.on button").getAttribute("data-st"), "hongshulin", "one tap back to the next stop");
  assert.equal(await pan.locator(".tps-bk").count(), 0);
  await page.evaluate(() => openStation("zhuwei"));
  await page.waitForTimeout(400);
  await pan.locator(".tp-go").tap();
  await page.waitForSelector("#quiz:not(.hid)");
  assert.equal(await page.evaluate(() => cur.c.g), "B1L03", "a ride of that station's words");
  assert.deepEqual(errors, []);
  await context.close();
});

test("Trip map, a station's ticket: a press chooses another, every one fits the panel, and the panel covers no station", async () => {
  // the tickets to earn too, all but one: that one is only looked at
  const stamps = JSON.stringify({ "L:ACICC_Book1:B1L01": "2026-12-01", ...Object.fromEntries(["pf", "tr", "ho", "mt", "zs", "al"].map((k) => ["ticket:" + k, "2026-12-02"])) });
  for (const [device, viewport] of [["android"], ["android", { width: 360, height: 640 }], ["desktop"]]) {
    const { page, context, errors } = await app0({ stamps, lastDeck: "d1" }, lessonOneDone(), viewport ? { device, viewport, reducedMotion: "reduce" } : { device, reducedMotion: "reduce" });
    await page.evaluate(() => trip());
    await page.waitForTimeout(400);
    await page.evaluate(() => openStation("zhuwei"));
    const pan = page.locator("#tpan");
    await page.waitForTimeout(400);
    await pan.locator(".lp-chg").click();
    await page.click('#tkls [data-k="qg"]');
    assert.match(await page.innerText("#tklk"), /To earn it/, device + ": a locked one opens large");
    assert.equal(await page.evaluate(() => { const d = document.createElement("div"); d.innerHTML = ticketDraw("qg", tm.face); return document.querySelector("#tklk .lt-cv").innerHTML === d.innerHTML; }), true, "with this station on it");
    await page.click("#tkx");
    await page.waitForSelector("#tkp", { state: "hidden" });
    assert.equal(await pan.locator(".tps-tk .lt-hs").count(), 1, device + ": the ticket stays");
    for (const k of await page.evaluate(() => Object.keys(TICKETS).filter(ticketHas))) {
      const tag = `${device}${viewport ? " " + viewport.width : ""}, ${k}: `;
      await page.waitForTimeout(400);
      if (device === "desktop") {
        await pan.locator(".lp-chg").focus();
        await page.keyboard.press("Enter");
      } else {
        await pan.locator(".lp-chg").tap();
      }
      assert.match(await page.innerText("#tkls"), /竹圍/, tag + "the chooser shows this station's ticket");
      await page.click(`#tkls [data-k="${k}"]`);
      await page.waitForSelector("#tkp", { state: "hidden" });
      assert.equal(await pan.locator(`.tps-tk :is(.lt-${k},.lt-x-${k})`).count(), 1, tag + "the ticket picked");
      if (device === "desktop") {
        assert.equal(await page.evaluate(() => document.activeElement.className), "lp-chg", tag + "the keyboard is back on it");
      }
      const v = await page.evaluate(() => {
        const r = (e) => e.getBoundingClientRect(), q = (s) => document.querySelector("#tpan " + s);
        const top = r(q(".tp-top")), tk = r(q(".tps-tk .lt")), sq = r(q(".lb-sq"));
        const bts = [...document.querySelectorAll("#tpan .tps-f button")].filter((b) => b.offsetParent).map(r);
        const over = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
        return {
          in: [tk, ...bts].every((b) => b.left >= sq.right - 1 && b.right <= top.right + 1 && b.top >= top.top - 1 && b.bottom <= top.bottom + 1),
          apart: bts.every((b, i) => !over(b, tk) && bts.every((c, j) => i === j || !over(b, c))),
          high: bts.every((b) => b.height >= 43),
          // a phone's short panel is as tall as its ticket and buttons: nothing cut off, nothing to scroll
          whole: r(document.querySelector("#tpan")).bottom >= top.bottom - 1,
          shape: Math.abs(tk.width / tk.height - (ticketUp(ticketNow()) ? 212 / 372 : 420 / 280)) < .02,
        };
      });
      assert.deepEqual(v, { in: true, apart: true, high: true, whole: true, shape: true }, tag + JSON.stringify(v));
    }
    // at every station of the line, on every ticket: no words past the ticket's edge, and the column beside an upright one
    // no taller than it
    const off = await page.evaluate(async () => {
      const bad = [], was = tm.at;
      await document.fonts.ready;
      for (const k of Object.keys(TICKETS).filter(ticketHas)) {
        pickTicket(k);
        for (const x of tm.lines.get(0).les) {
          // only the top is drawn again: the whole panel and its map, 800 times over, took the test past 5 minutes on CI
          tm.at = x.sid;
          stationTop();
          const tk = document.querySelector("#tpan .tps-tk .lt").getBoundingClientRect();
          const out = [...document.querySelectorAll("#tpan .tps-tk .lt :is(b,small,span,text)")].map((e) => e.getBoundingClientRect())
            .some((r) => r.width && (r.left < tk.left - 1 || r.right > tk.right + 1 || r.top < tk.top - 1 || r.bottom > tk.bottom + 1));
          const col = document.querySelector("#tpan .tps-r")?.getBoundingClientRect();
          if (out || col && col.bottom > tk.bottom + 2) {
            bad.push(k + " " + x.sid);
          }
        }
      }
      pickTicket("hs");
      stationPanel(0, was, "row");
      return bad;
    });
    assert.deepEqual(off, [], device + ": every station fits every ticket");
    // (a computer shows ⋯ only where the station has something more than its Line page)
    if (await pan.locator(".tps-mo").isVisible()) {
      await pan.locator(".tps-mo").click();
      const m = await page.evaluate(() => {
        const b = [...document.querySelectorAll("#tpan .tps-mn button")].filter((x) => x.offsetParent).at(-1).getBoundingClientRect();
        return document.elementFromPoint(b.left + 20, b.top + b.height / 2).closest(".tps-mn") !== null;
      });
      assert.equal(m, true, device + ": ⋯ opens over the ticket");
    }
    await page.keyboard.press("Escape");
    if (device === "android") {
      for (const sid of await page.evaluate(() => Object.keys(tm.net.st))) {
        await page.evaluate((s) => { closePanel(); mapHome(); openStation(s); }, sid);
        await page.waitForFunction(() => !mvTo);
        const gap = await page.evaluate((s) => {
          const b = $("tmap").getBoundingClientRect();
          return $("tpan").getBoundingClientRect().top - (b.top + (mmXY(s)[1] - tm.view.y) * b.height / tm.view.h);
        }, sid);
        assert.ok(gap > 30, `${sid}: over the panel (${gap})`);
      }
    }
    assert.deepEqual(errors, []);
    await context.close();
  }
});

test("Trip on a computer: opening a station keeps the map and header in place", async () => {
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
  // a station with a lesson, then a side trip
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
    await page.locator("#tpan .tp-bk > button").click();
  }
  assert.deepEqual(errors, []);
  await context.close();
});

test("Trip map: a station opened before the map has its view doesn't freeze the page, and no view is ever not numbers", async () => {
  const { page, context, errors } = await app0({ lastDeck: "d1" });
  await page.evaluate(() => trip());
  await page.waitForSelector("#tmap[data-mode]");
  await page.waitForTimeout(400);
  // the map as it is for a frame or two after Trip first opens
  const views = await page.evaluate(() => {
    tm.view = { x: 0, y: 0, w: 0, h: 0 };
    openStation("xinbeitou", 0);
    const early = { ...tm.view };
    const bad = { x: NaN, y: Infinity, w: NaN, h: 0 };
    clampView(bad);
    return [early, bad];
  });
  for (const v of views) assert.ok(Object.values(v).every(Number.isFinite), JSON.stringify(v));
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
      await mapStill(page);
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
  assert.equal(await page.innerText("#bkpc"), "Page 2 of 29", "one count for the whole book: the contents is page 1");
  assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector("#bkpc b")).color), await page.evaluate(() => { const p = document.createElement("i"); p.style.color = "var(--l1-tx)"; document.body.append(p); const c = getComputedStyle(p).color; p.remove(); return c; }), "its number in the line's colour for text");
  /* how to earn the seal sits at the top of the page, under the line's name */
  const sn = await page.evaluate(() => { const h = document.querySelector("#bkb .bkhd").getBoundingClientRect(), n = document.querySelector("#bkb .bk-sn").getBoundingClientRect(), g = document.querySelector("#bkb .bkg").getBoundingClientRect(); return n.top >= h.bottom - 1 && n.bottom <= g.top + 1; });
  assert.equal(sn, true, "the 滿分 note between the line's name and its stamps");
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
  assert.equal(await page.innerText("#bkpc"), "Page 3 of 29");
  assert.match(await cells.nth(1).innerText(), /R22A\s+新北投\s+Side trip · Tones/);
  await page.evaluate(() => artRepaint());
  await page.waitForTimeout(200);
  assert.equal(await page.innerText("#bkpc"), "Page 3 of 29", "new art leaves the page open where it is");
  await page.evaluate(() => artClear());
  await page.focus("#bknx");
  await page.keyboard.press("ArrowRight");
  await still();
  assert.equal(await page.innerText("#bkpc"), "Page 4 of 29");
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
  assert.equal(await page.innerText("#bkpc"), "Page 4 of 29", "let go early: it falls back");
  await finger("pointerdown", 0);
  await finger("pointermove", 20);
  await finger("pointermove", 150);
  await finger("pointerup", 150);
  await still();
  assert.equal(await page.innerText("#bkpc"), "Page 3 of 29", "a swipe to the right goes back");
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
  assert.equal(await page.innerText("#bkpc"), "Page 3 of 29", "let go early");
  await corner("pointerdown", 0, 0);
  await corner("pointermove", -20, -10);
  await corner("pointermove", -300, -40);
  await page.waitForTimeout(120);
  await corner("pointerup", -300, -40);
  await still();
  assert.equal(await page.innerText("#bkpc"), "Page 4 of 29", "let go past the middle");
  await page.tap("#bkpv");
  await still();
  /* turned back halfway: no waiting, and it ends where it was last sent */
  await page.evaluate(() => { bkTurn(1); bkTurn(-1); bkTurn(1); bkTurn(1); });
  assert.equal(await page.locator("#bkb .pt-lf").count(), 0, "paper folds; only the cover is a stiff leaf");
  assert.equal(await page.locator("#bkb .pt-fo").count(), 1, "one page at a time");
  await still();
  assert.equal(await page.innerText("#bkpc"), "Page 5 of 29");
  assert.equal(await cells.count(), 6);
  /* past a line's last page comes the next line */
  await page.tap("#bknx");
  await still();
  await page.tap("#bknx");
  await still();
  assert.equal(await tab("line:1").getAttribute("aria-current"), "page");
  assert.equal(await page.innerText("#bkpc"), "Page 7 of 29", "the count goes on, it doesn't start again");
  /* less motion: the page just changes */
  await page.evaluate(() => { document.documentElement.classList.add("rm"); bkTurn(-1); });
  assert.equal(await page.locator("#bkb .pt-lf").count(), 0);
  await corner("pointerdown", 0, 0);
  await page.waitForTimeout(250);
  await corner("pointerup", 0, 0);
  assert.equal(await page.locator("#bkb .pt-fo").count(), 0, "no fold either");
  assert.equal(await page.innerText("#bkpc"), "Page 6 of 29");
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
    // every page of a line, from its first to the next line's (the count runs through the whole book)
    await tab(g).click();
    const on = async () => (await tab(g).getAttribute("aria-current")) === "page";
    while (await on()) {
      await page.click("#bkpv");
    }
    await page.click("#bknx");
    while (await on()) {
      await f();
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
  assert.equal(await page.innerText("#bkpc"), "Pages 3–4 of 26");
  assert.equal(await page.evaluate(() => [...document.querySelectorAll("#bkb .bkp")].map((p) => !!p.querySelector(".bk-sn")).join()), "false,true", "the 滿分 note on the right-hand page, level with the name");
  const wide = await size();
  await page.evaluate(() => { document.documentElement.classList.remove("rm"); bkSel = "contents"; bkPage = 0; bkPaint(); bkTurn(-1); });
  await still();
  assert.equal(await page.isVisible("#bkb .bk-cv"), true, "back past the contents shuts the book");
  /* Change cover, on the shut book: one not earned is only looked at, a free one goes on the book, front and back */
  await page.click("#bkcv");
  assert.equal(await page.locator("#cvpn [data-k]").count(), 7);
  await page.click('#cvpn [data-k="forest"]');
  assert.match(await page.innerText("#cvds"), /To earn it: Fill 3 whole lines/);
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

/* where each choice's picture and name sit, and the preview (Change cover and Edit card, 2026-12-28) */
const pickerBoxes = (pn) => (p) => p.evaluate((pn) => {
  // where in the scrolling list (a tap scrolls the one tapped into view: that is no move)
  const p0 = $(pn).getBoundingClientRect();
  const r = (e) => { const b = e.getBoundingClientRect(); return [b.left, b.top - p0.top + (e.closest("#" + pn) ? $(pn).scrollTop : 0), b.width, b.height].map(Math.round).join(); };
  const dlg = $(pn).closest(".dlg-p");
  return { all: [...$(pn).querySelectorAll("[data-k]")].map((b) => r(b.firstElementChild) + "|" + r(b.querySelector("b"))).join(" "), pv: r(dlg.querySelector(".cd-pv, .cv-pv")), w: Math.round(dlg.getBoundingClientRect().width) };
}, pn);
/* each row's pictures start level, and their names too */
const rowsLevel = (p, pn) => p.evaluate((pn) => {
  const rows = {};
  for (const b of $(pn).querySelectorAll("[data-k]")) {
    const t = Math.round(b.getBoundingClientRect().top);
    (rows[t] ||= []).push([Math.round(b.firstElementChild.getBoundingClientRect().top), Math.round(b.querySelector("b").getBoundingClientRect().top)]);
  }
  return Object.values(rows).every((r) => r.every(([a, n]) => a === r[0][0] && n === r[0][1]));
}, pn);

test("Contents: the row pointed at or focused has a line in its bookmark's colour, Milestones too", async () => {
  const { page, context, errors } = await app0({ stamps: JSON.stringify({ "L:ACICC_Book1:B1L01": "2026-12-01" }), lastDeck: "d1" }, lessonOneDone(), { device: "desktop" });
  await page.evaluate(async () => { await openBook(); bkSel = "contents"; bkPage = 0; bkPaint(); });
  const rows = page.locator("#bkb .bk-tc"), n = await rows.count();
  assert.equal(n, 7);
  const look = (i) => page.evaluate(async (i) => {
    const r = document.querySelectorAll("#bkb .bk-tc")[i], c = getComputedStyle(r);
    await Promise.all(r.getAnimations().map((a) => a.finished));
    const tab = getComputedStyle(document.querySelector(`#bkl [data-g="${r.dataset.g}"]`)).backgroundColor;
    return { line: c.borderBottomColor === tab, glow: c.boxShadow.startsWith(tab) };
  }, i);
  for (let i = 0; i < n; i++) {
    await page.mouse.move(2, 2);
    assert.deepEqual(await look(i), { line: false, glow: false }, "row " + i + " at rest");
    await rows.nth(i).hover();
    assert.deepEqual(await look(i), { line: true, glow: true }, "row " + i + " pointed at");
  }
  await page.mouse.move(2, 2);
  await rows.nth(n - 2).focus();
  await page.keyboard.press("Tab");
  assert.deepEqual(await look(n - 1), { line: true, glow: true }, "Milestones by keyboard");
  assert.deepEqual(errors, []);
  await context.close();
});

test("Turning the stamp book's pages never makes the window scroll: no scrollbar, nothing shifts", async () => {
  for (const viewport of [{ width: 1920, height: 834 }, { width: 1024, height: 700 }, { width: 900, height: 700 }, { width: 390, height: 844 }]) {
    const { page, context, errors } = await app0({ stamps: JSON.stringify({ "L:ACICC_Book1:B1L01": "2026-12-01" }), lastDeck: "d1" }, lessonOneDone(), { device: null, viewport });
    await page.evaluate(() => openBook());
    await page.waitForTimeout(300);
    const most = await page.evaluate(async () => {
      const E = document.documentElement, tab = (i) => document.querySelectorAll("#bkl button")[i].click();
      const top = () => $("bkpg").getBoundingClientRect().top;
      const h = E.scrollHeight, y = top(), m = { wide: 0, high: 0, moved: 0, turns: 0 };
      // open it, a bookmark on, one far on, one back, a page on and back, the last one, shut it on its back, open that
      for (const go of [() => $("bknx").click(), () => tab(1), () => tab(3), () => tab(1), () => $("bknx").click(), () => $("bkpv").click(), () => { bkSel = "back"; bkPage = 0; bkPaint(1); }, () => $("bkpv").click()]) {
        go();
        for (const t0 = performance.now(); performance.now() - t0 < 700;) {
          await new Promise(requestAnimationFrame);
          m.wide = Math.max(m.wide, E.scrollWidth - E.clientWidth);
          m.high = Math.max(m.high, E.scrollHeight - h);
          m.moved = Math.max(m.moved, Math.round(Math.abs(top() - y)));
        }
        m.turns++;
      }
      return m;
    });
    assert.deepEqual(most, { wide: 0, high: 0, moved: 0, turns: 8 }, viewport.width + " wide");
    assert.deepEqual(errors, []);
    await context.close();
  }
});

test("Change cover and Edit card share one roomy layout on a computer; picking another moves nothing", async () => {
  const got = { "L:ACICC_Book1:B1L01": "2026-12-01", "cover:red": "2026-12-20" };
  const { page, context, errors } = await app0({ stamps: JSON.stringify(got), lastDeck: "d1" }, lessonOneDone(), { device: "desktop" });
  await page.evaluate(() => openBook());
  await page.waitForTimeout(300);
  await page.click("#bkcv");
  await page.waitForTimeout(400);
  const cv = pickerBoxes("cvpn");
  const a = await cv(page);
  assert.ok(a.w >= 900, "wide on a computer: " + a.w);
  assert.equal(await page.evaluate(() => getComputedStyle($("cvpn").querySelector(".cv-cs")).gridTemplateColumns.split(" ").length), 4, "four covers a row");
  assert.equal(await rowsLevel(page, "cvpn"), true, "covers and names level in each row, whatever the caption's length");
  for (const k of ["forest", "red", "old", "tie"]) {
    await page.click(`#cvpn [data-k="${k}"]`);
    assert.deepEqual(await cv(page), a, "nothing moves after picking " + k);
  }
  await page.keyboard.press("Escape");
  await page.evaluate(() => home());
  await page.waitForTimeout(300);
  await page.evaluate(() => openCardEd());
  await page.waitForTimeout(400);
  const cd = pickerBoxes("cdpn");
  const b = await cd(page);
  assert.equal(b.w, a.w, "the same layout as Change cover");
  assert.equal(await rowsLevel(page, "cdpn"), true);
  for (const k of ["hsr", "knowmo", "tape", "easy"]) {
    await page.click(`#cdpn [data-k="${k}"]`);
    assert.deepEqual(await cd(page), b, "nothing moves after picking " + k);
  }
  await page.keyboard.press("Escape");
  /* a phone: stacked, the words at the top of the choices; each dialog picked in, shut and opened again */
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(200);
  for (const [pn, ds, go, boxes, ks] of [["cdpn", "cdds", "openCardEd", cd, ["hsr", "easy", "tape"]], ["cvpn", "cvds", "openCovers", cv, ["forest", "old", "tie"]]]) {
    for (let n = 0; n < 2; n++) {
      await page.evaluate((f) => window.eval(f)(), go);
      await page.waitForTimeout(300);
      const at = await boxes(page);
      for (const k of ks) {
        await page.click(`#${pn} [data-k="${k}"]`);
        assert.deepEqual(await boxes(page), at, "nothing moves on a phone after picking " + k);
        assert.equal(await page.evaluate((d) => document.getElementById(d)?.parentElement.id, ds), pn);
      }
      assert.equal(await rowsLevel(page, pn), true);
      await page.keyboard.press("Escape");
    }
  }
  assert.deepEqual(errors, []);
  await context.close();
});

test("Change cover: a double-click or Enter on a cover puts it on the book and closes; a locked one only shows", async () => {
  const { page, context, errors } = await app0({ stamps: JSON.stringify({ "L:ACICC_Book1:B1L01": "2026-12-01", "cover:red": "2026-12-20" }), lastDeck: "d1" }, lessonOneDone(), { device: "desktop" });
  await page.evaluate(() => openBook());
  await page.waitForTimeout(300);
  await page.click("#bkcv");
  await page.dblclick('#cvpn [data-k="old"]');
  assert.deepEqual(await page.evaluate(() => [$("cvdlg").classList.contains("hid"), coverNow()]), [false, "tie"], "locked: only looked at");
  await page.dblclick('#cvpn [data-k="red"]');
  assert.deepEqual(await page.evaluate(() => [$("cvdlg").classList.contains("hid"), coverNow()]), [true, "red"]);
  await page.click("#bkcv");
  await page.focus('#cvpn [data-k="tie"]');
  await page.keyboard.press("Enter");
  assert.deepEqual(await page.evaluate(() => [$("cvdlg").classList.contains("hid"), coverNow()]), [true, "tie"]);
  assert.deepEqual(errors, []);
  await context.close();
});

test("The book's first page: the card's name and a signature drawn with a finger or mouse, Undo and Clear", async () => {
  const { page, context, errors } = await app0({ stamps: JSON.stringify({ "L:ACICC_Book1:B1L01": "2026-12-01" }), lastDeck: "d1", idName: "林凱 Kei" }, lessonOneDone());
  await page.evaluate(() => openBook());
  await page.waitForTimeout(300);
  await page.tap("#bkb .bk-cv");
  await page.waitForFunction(() => document.querySelector("#bkb .bk-ow") && !document.querySelector("#bkb .pt-lf, #bkb .pt-fo"));
  assert.match(await page.innerText("#bkb .bk-ow"), /姓名\s*Name\s*林凱 Kei[\s\S]*簽名\s*Signature\s*Sign here/);
  const pv = page.locator("#bkb .bk-ow");
  await pv.locator(".bk-sg").click();
  assert.equal(await page.isVisible("#sgdlg"), true);
  assert.equal(await page.isDisabled("#sgcl"), true, "nothing to clear yet");
  const box = await page.locator("#sgpad").boundingBox();
  const draw = async (pts) => {
    await page.mouse.move(box.x + box.width * pts[0][0], box.y + box.height * pts[0][1]);
    await page.mouse.down();
    for (const [x, y] of pts.slice(1)) await page.mouse.move(box.x + box.width * x, box.y + box.height * y, { steps: 5 });
    await page.mouse.up();
  };
  await draw([[.1, .6], [.2, .3], [.3, .7], [.4, .4]]);
  await draw([[.5, .5], [.7, .5]]);
  assert.equal(await page.evaluate(() => sgStrokes.length), 2);
  await page.click("#sgun");
  assert.equal(await page.evaluate(() => sgStrokes.length), 1, "Undo takes the last stroke back");
  await page.click("#sgok");
  assert.equal(await page.isVisible("#sgdlg"), false);
  const sig = await page.evaluate(() => LS.get("bookSig", ""));
  assert.match(sig, /^M\d+,\d+(l-?\d+,-?\d+)+$/);
  assert.equal(await page.evaluate(() => sigOk(LS.get("bookSig", ""))), true);
  assert.deepEqual(await page.evaluate(() => picksGot().bookSig?.[0]), sig, "kept like the cover, so it syncs and goes in backups");
  assert.equal(await page.locator("#bkb .bk-ow .bk-sg svg path").count(), 1, "the signature on the page");
  /* opened again: the strokes are back; Clear and Save leaves it unsigned */
  await page.locator("#bkb .bk-ow .bk-sg").click();
  assert.equal(await page.evaluate(() => sgStrokes.length), 1);
  await page.click("#sgcl");
  await page.click("#sgok");
  assert.equal(await page.evaluate(() => LS.get("bookSig", "x")), "");
  assert.match(await page.innerText("#bkb .bk-ow"), /Sign here/);
  /* a dot is kept as one that shows */
  await page.locator("#bkb .bk-ow .bk-sg").click();
  await draw([[.5, .5]]);
  await page.click("#sgok");
  const dot = await page.evaluate(() => LS.get("bookSig", ""));
  assert.match(dot, /^M\d+,\d+l0,0$/);
  /* one too long to keep leaves the last one alone */
  await page.locator("#bkb .bk-ow .bk-sg").click();
  await page.evaluate(() => { sgStrokes = Array.from({ length: 500 }, (_, i) => [[i, 100]]); });
  await page.click("#sgok");
  assert.equal(await page.isVisible("#sgdlg"), true);
  assert.equal(await page.evaluate(() => LS.get("bookSig", "")), dot);
  await page.click("#sgcl");
  await page.click("#sgok");
  /* Cancel keeps what was there */
  await page.locator("#bkb .bk-ow .bk-sg").click();
  await draw([[.1, .5], [.6, .5]]);
  await page.click("#sgno");
  assert.equal(await page.evaluate(() => LS.get("bookSig", "x")), "");
  assert.deepEqual(errors, []);
  await context.close();
});

test("The book's first page: the signature's row lines up with the name's, is one button, and moves nothing when signed", async () => {
  /* short, tall, wide, low on the pad, a dot, and a letter with a tail */
  const sigs = ["M300,90l20,-20l15,25", "M280,5l10,185l20,-180", "M4,100l590,8", "M200,170l60,20", "M300,100l0,0", "M60,120l40,-60l30,70l-20,55l-30,-10l90,-60l200,10"];
  for (const device of ["android", "desktop"]) {
    /* reduce motion: the screen doesn't slide in while it is measured */
    const { page, context, errors } = await app0({ stamps: JSON.stringify({ "L:ACICC_Book1:B1L01": "2026-12-01" }), lastDeck: "d1", bkCv: "tie", idName: "林凱 Kei" }, lessonOneDone(), { device, reducedMotion: "reduce" });
    const open = async (sig) => {
      await page.evaluate((v) => { LS.set("bookSig", v); return openBook("contents"); }, sig);
      await page.waitForFunction(() => document.querySelector("#bkb .bk-ow") && !document.querySelector("#bkb .pt-lf, #bkb .pt-fo"));
    };
    const look = () => page.evaluate(() => {
      const q = (s) => document.querySelector("#bkb .bk-ow " + s);
      const r = (el) => { const b = el.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom].map((v) => Math.round(v * 100) / 100); };
      /* where an element's text stands: the foot of an empty box put into its line */
      const base = (el) => {
        const i = document.createElement("i");
        i.style.cssText = "display:inline-block;width:0;height:0";
        el.prepend(i);
        const y = i.getBoundingClientRect().bottom;
        i.remove();
        return y;
      };
      const [nr, sr] = document.querySelectorAll("#bkb .bk-ow .bk-or");
      const words = q(".bk-sp>span"), path = q(".bk-sv>svg>path"), nl = nr.querySelector(".bk-ol"), sl = sr.querySelector(".bk-ol");
      /* the drawn ink on the screen: the path's box and half the pen round it (a box leaves the stroke out) */
      const m = path?.getScreenCTM(), b = path?.getBBox(), pen = path && parseFloat(getComputedStyle(path).strokeWidth) / 2;
      const ink = path && { x: m.e + m.a * (b.x - pen), right: m.e + m.a * (b.x + b.width + pen), foot: m.f + m.d * (b.y + b.height + pen) };
      return {
        still: [nr, sr, nl, sl, nr.querySelector("b"), q(".bk-sv"), ...document.querySelectorAll("#bkb .bk-tc, #bkb .bkcell")].map(r),
        name: { x: r(nr.querySelector("b>span"))[0], up: r(nr)[3] - base(nr.querySelector("b>span")) },
        words: words && { x: r(words)[0], up: r(sr)[3] - base(words) },
        ink: ink && { x: ink.x, right: ink.right, up: r(sr)[3] - ink.foot },
        lines: [r(nr), r(sr)],
        label: [nl, sl].map((el, i) => [r([nr, sr][i])[3] - base(el.firstElementChild), r(el)[0] - r([nr, sr][i])[0]]),
        col: r(q(".bk-sv")),
      };
    });
    const near = (a, b, why, by = .6) => assert.ok(Math.abs(a - b) <= by, `${device}: ${why} (${a} and ${b})`);
    await open("");
    const empty = await look();
    const off = device === "desktop" ? 0 : empty.lines[1][0] - empty.lines[0][0];
    near(empty.words.x - off, empty.name.x, "Sign here starts where the name does");
    near(empty.words.up, empty.name.up, "and stands as high over its line");
    near(empty.label[0][0], empty.label[1][0], "the labels as high over their lines");
    near(empty.label[0][1], empty.label[1][1], "the labels start level");
    if (device !== "desktop") {
      near(empty.lines[0][3], empty.lines[1][3], "one line across on a phone");
    }
    for (const sig of sigs) {
      await open(sig);
      const got = await look();
      assert.deepEqual(got.still, empty.still, device + ": nothing moves, signed " + sig);
      near(got.ink.x - off, got.name.x, "the ink starts where the name does, " + sig);
      near(got.ink.up, 1, "and rests on the line, " + sig);
      assert.ok(got.ink.right <= got.col[2] + .6, device + ": the ink stays in its row, " + sig);
    }
    /* the whole row signs: its label, its far end */
    for (const at of [[4, 6], [empty.lines[1][2] - empty.lines[1][0] - 4, empty.lines[1][3] - empty.lines[1][1] - 6]]) {
      await page.locator("#bkb .bk-ow .bk-sg").click({ position: { x: at[0], y: at[1] } });
      assert.equal(await page.isVisible("#sgdlg"), true, device + ": pressed at " + at);
      await page.click("#sgno");
    }
    assert.deepEqual(errors, []);
    await context.close();
  }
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
  assert.match(await pan.locator(".tp-r").nth(0).innerText(), /台北車站[\s\S]*機01 · ⇄ 北捷[\s\S]*7 words/);
  /* 全台: the island, the free lines, Taipei's inset; the inset goes back to Taipei */
  await page.tap("#tmap .mm-sw [data-sw='tw']");
  await page.waitForTimeout(200);
  assert.equal(await page.getAttribute("#tmap", "data-mode"), "tw");
  assert.equal(await page.locator("#tmap .tw-l").count(), 5);
  assert.equal(await page.locator("#tmap .mm-add, #tmap .mm-key").count(), 0, "nothing over the island: Add deck and the key are in Your lines");
  /* the foot of Your lines: Add deck, locked (coming later), and the key while Taiwan is on show */
  await openLines(page);
  assert.match(await page.innerText("#new"), /Add deck[\s\S]*coming later/);
  assert.equal(await page.getAttribute("#new", "aria-disabled"), "true");
  assert.match(await page.innerText("#trlb .lb-key"), /Coming later[\s\S]*High speed rail/);
  await page.click("#trltg");
  await page.waitForTimeout(400);
  await page.locator("#tmap .tw-in rect").tap({ force: true });
  // after the quarter second a tap waits for a second one
  await page.waitForTimeout(450);
  assert.match(await page.getAttribute("#tmap svg", "aria-label"), /^Taipei Metro map\./);
  assert.notEqual(await page.getAttribute("#tmap", "data-mode"), "tw");
  assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector(".lb-key")).display), "none", "no key on a city's map");
  await openLines(page);
  await page.tap("#new", { force: true });
  assert.equal(await page.isVisible("#imp"), false, "locked: Add deck opens nothing");
  /* unlocked (OWN_DECKS), it opens Add a deck, which names the next free line */
  await page.evaluate(() => {
    OWN_DECKS = true;
  });
  await page.tap("#new", { force: true });
  assert.equal(await page.isVisible("#imp"), true, "Add deck opens Add a deck");
  assert.match(await page.innerText("#imfr"), /Next free line: 台中捷運綠線\s*A deck you import rides the Taichung Green Line next/);
  assert.deepEqual(errors, []);
  await context.close();
});

/** n books on the device, each with its audio and none of its words learned; the last one ridden is `last` */
async function books(page, ns, last) {
  await page.evaluate(async ([cards, ns, last]) => {
    for (const n of ns) {
      await dbPut("decks", { id: "b" + n, name: "ACICC_Book" + n, src: "ACICC_Book" + n, pre: true, cards: cards.map(c => ({ ...c, a: "x.mp3", g: (c.g || "").replace(/^B1/, "B" + n) })) });
    }
    localStorage.setItem("lastDeck", last);
    const all = (d) => lineStamps(d, { c: {} }).map(o => [o.id, "2026-12-01"]);
    const got = Object.fromEntries((await dbAll("decks")).filter(d => d.id === "b2").flatMap(all));
    localStorage.setItem("stamps", JSON.stringify(got));
    await home();
    trip();
    await ghNewDecks();
  }, [cards, ns, last]);
  await page.waitForSelector("#tmap[data-mode]");
}

/** Trip with Books 1 to 3 (Book 2's line is done, Book 1 is ridden), the rest under More books, and the board open */
async function threeBooks(opts, local = {}) {
  const o = await openApp(app, opts);
  await o.page.evaluate((l) => {
    localStorage.setItem("ob", "1");
    localStorage.setItem("stampsInit", "1");
    Object.entries(l).forEach(([k, v]) => localStorage.setItem(k, v));
  }, local);
  await books(o.page, [1, 2, 3], "b1");
  await o.page.waitForFunction(() => homeNow.then(() => document.querySelectorAll("#decks .deck").length === 3));
  await openLines(o.page);
  await o.page.waitForSelector("#ghnew .gh-row");
  await o.page.waitForTimeout(450);
  return o;
}
const openRows = (page) => page.locator("#trlb .open").evaluateAll((rs) => rs.map((r) => r.dataset.id || r.dataset.n));
/** where the map is: whole (all of the city), or on the line that is lit */
const mapAt = async (page) => {
  await mapStill(page);
  return page.evaluate(() => {
    const at = (v) => Math.abs(tm.view.x - v.x) + Math.abs(tm.view.y - v.y) + Math.abs(tm.view.w - v.w) < 2;
    const lit = [...new Set([...document.querySelectorAll("#tmap .mm-ln.hi")].map((p) => p.dataset.l))].join();
    return { lit, at: at(wholeView()) ? "whole" : METRO_LINES.map((_, i) => i).filter((i) => at(fitLine(i))).join() };
  });
};

test("Your lines, rows open in place: a tap opens a closed row and a tap on the open one brings its card, whose back leaves no row open, Depart rides it; looking changes no ride", async () => {
  for (const device of ["android", "desktop"]) {
    const { page, context, errors } = await threeBooks({ device });
    const row = (id) => page.locator(`#decks .deck[data-id="${id}"]`);
    const last = () => page.evaluate(() => localStorage.getItem("lastDeck"));
    assert.deepEqual(await openRows(page), ["b1"], device + ": the line you ride is open at first");
    await row("b3").locator(".nm").click();
    assert.deepEqual(await openRows(page), ["b3"], device + ": one row open at a time");
    assert.equal(await page.isVisible("#trip"), true, device + ": still on Trip");
    assert.equal(await page.isVisible("#tpan"), false, device + ": in place, no card over the list");
    assert.match(await row("b3").innerText(), /板南線[\s\S]*Lesson 1[\s\S]*new today[\s\S]*Depart/);
    assert.equal(await row("b3").locator(".lb-r").getAttribute("aria-expanded"), "true");
    assert.equal(await row("b1").locator(".lb-r").getAttribute("aria-expanded"), "false");
    assert.equal(await last(), "b1", device + ": the book you ride stays");
    await page.waitForTimeout(350);
    assert.equal(await page.locator("#trlb .lb-x").count(), 1, device + ": what the other row showed is gone");
    /* a line that is done, and one not installed yet: never an empty view */
    await row("b2").locator(".nm").click();
    assert.match(await row("b2").locator(".lb-x").innerText(), /\S[\s\S]*Depart/);
    const gh = page.locator("#ghnew .gh-row").first();
    await gh.locator(".nm").click();
    assert.match(await gh.locator(".lb-x").innerText(), /Lesson 1[\s\S]*\d+ stations/);
    assert.equal(await page.locator("#trlb .open").count(), 1);
    /* the open row again: its card with every station. Back (or Esc) returns to Your lines with no row open and the whole map,
       also for the line you ride, and it stays so when Trip is drawn again */
    for (const [id, out] of [["b3", "back"], ["b1", "Escape"]]) {
      await row(id).locator(".nm").click();
      await page.waitForTimeout(350);
      await row(id).locator(".nm").click();
      await page.waitForSelector("#tpan:not(.hid) .tp-ls");
      assert.equal(await last(), "b1", device + ": looking changes no ride");
      await page.waitForTimeout(350);
      await (out === "back" ? page.click("#tpan :is(.tp-x, .tp-bk button):visible") : page.keyboard.press("Escape"));
      await page.waitForSelector("#tpan", { state: "hidden" });
      assert.deepEqual(await openRows(page), [], device + ": " + id + " shut by " + out);
      // the mouse may rest on a row the list brought under it, which lights as any row does
      await page.mouse.move(2, 2);
      assert.deepEqual(await mapAt(page), { lit: "", at: "whole" });
    }
    await page.click("#tbhome");
    await page.waitForSelector("#home:not(.hid)");
    await page.click("#tbtrip");
    await page.waitForFunction(() => homeNow.then(() => true));
    assert.deepEqual(await openRows(page), [], device + ": still shut");
    await openLines(page);
    /* a line not here yet has no card: the second tap shuts it */
    await gh.locator(".nm").click();
    await page.waitForTimeout(350);
    await gh.locator(".nm").click();
    assert.equal(await page.locator("#trlb .open").count(), 0);
    await row("b3").locator(".nm").click();
    /* the card's Line page: going back returns to the row, open and in view, the map on its line */
    for (const back of ["#db", "system"]) {
      await page.waitForTimeout(400);
      await row("b3").locator(".nm").click();
      await panelLinePage(page);
      await page.waitForSelector("#dk:not(.hid)");
      assert.equal(await page.evaluate(() => deck.id), "b3");
      assert.equal(await last(), "b1", device + ": nor does its line page");
      await (back === "#db" ? page.click("#db") : page.evaluate(() => history.back()));
      await page.waitForSelector("#trip:not(.hid)");
      await page.waitForFunction(() => homeNow.then(() => tm.foc === 2));
      assert.deepEqual(await openRows(page), ["b3"], device + ": back by " + back + ", the same row");
      assert.equal(await page.locator("#trltg").getAttribute("aria-expanded"), "true", device + ": Your lines still open");
      await page.mouse.move(2, 2);
      assert.deepEqual(await mapAt(page), { lit: "2", at: "2" }, device + ": the map on its line");
      const seen = await row("b3").evaluate((e) => {
        const r = e.getBoundingClientRect(), p = document.elementFromPoint(r.left + r.width / 2, r.bottom - 6);
        return r.top >= 0 && e.contains(p);
      });
      assert.ok(seen, device + ": the row in view, all of it");
    }
    /* Trip opened from the tabs is the whole map again */
    await page.click("#tbhome");
    await page.waitForSelector("#home:not(.hid)");
    await page.click("#tbtrip");
    await page.waitForFunction(() => homeNow.then(() => true));
    await openLines(page);
    /* the map is refitted a frame after its box has changed size */
    let whole = await mapAt(page);
    for (let i = 0; i < 20 && whole.at !== "whole"; i++) {
      await page.waitForTimeout(100);
      whole = await mapAt(page);
    }
    assert.deepEqual(whole, { lit: "", at: "whole" });
    /* Depart on a row that was only looked at rides that line */
    await row("b1").locator(".nm").click();
    await page.waitForTimeout(400);
    await row("b1").locator(".lb-go").click();
    await page.waitForFunction(() => document.querySelector("#trip").classList.contains("hid"));
    await page.waitForFunction(() => localStorage.getItem("lastDeck") === "b1");
    assert.deepEqual(errors, []);
    await context.close();
  }
});

test("Your lines, the keyboard and the slide: Enter opens a row and then its card, Esc goes back to the line you ride; the page doesn't jump", async () => {
  const { page, context, errors } = await threeBooks({ device: "desktop" });
  const at = () => page.evaluate(() => [scrollY, document.querySelector("#tmap").getBoundingClientRect().top, document.querySelector("#trl").getBoundingClientRect().top].map(Math.round).join());
  const b3 = page.locator('#decks .deck[data-id="b3"]');
  const was = await at();
  /* the row slides from where it was: right after the press it hasn't moved */
  const y = await b3.evaluate((r) => {
    const y0 = r.getBoundingClientRect().top;
    r.querySelector(".lb-r").focus();
    r.querySelector(".lb-r").click();
    return Math.abs(r.getBoundingClientRect().top - y0);
  });
  assert.ok(y < 1, "the row starts from where it was: " + y);
  assert.deepEqual(await openRows(page), ["b3"]);
  await page.waitForTimeout(350);
  assert.equal(await at(), was, "the page, the map and the board stay where they were");
  await page.keyboard.press("Escape");
  assert.deepEqual(await openRows(page), ["b1"], "Esc: the line you ride");
  assert.equal(await page.evaluate(() => document.activeElement.closest(".deck")?.dataset.id), "b1", "and the keyboard is on it");
  assert.deepEqual(await mapAt(page), { lit: "", at: "whole" });
  await b3.locator(".lb-r").focus();
  await page.keyboard.press("Enter");
  assert.deepEqual(await openRows(page), ["b3"], "Enter opens");
  await page.waitForTimeout(350);
  await page.keyboard.press("Enter");
  await page.waitForSelector("#tpan:not(.hid)");
  await page.keyboard.press("Escape");
  await page.waitForSelector("#tpan", { state: "hidden" });
  assert.deepEqual(await openRows(page), [], "Esc on the card: no row open");
  assert.equal(await page.evaluate(() => document.activeElement.closest(".deck")?.dataset.id), "b3", "and the keyboard is back on its row");
  /* what a row that shuts showed stays where it was when its row moves down, rather than sinking with it */
  await page.locator('#decks .deck[data-id="b2"] .lb-r').click();
  await page.waitForTimeout(350);
  const moved = await page.evaluate(() => {
    const low = document.querySelector('#decks .deck[data-id="b2"]');
    const at = () => low.querySelector(".lb-x").getBoundingClientRect().top;
    const y = at();
    document.querySelector('#decks .deck[data-id="b1"] .lb-r').click();
    low.getAnimations({ subtree: true }).forEach((a) => {
      a.pause();
      a.currentTime = 125;
    });
    const half = at() - y;
    low.getAnimations({ subtree: true }).forEach((a) => a.play());
    return Math.abs(half);
  });
  assert.ok(moved < 2, "the shutting row's lesson stays put: " + moved);
  await page.waitForTimeout(350);
  await page.evaluate(() => openLine(2));
  /* the arrows walk its stations; Enter picks one and the keyboard stays on it; Esc closes the panel */
  await page.locator("#tpan .tp-r button").nth(3).focus();
  await page.keyboard.press("ArrowDown");
  const at4 = await page.evaluate(() => [...document.querySelectorAll("#tpan .tp-r button")].indexOf(document.activeElement));
  assert.equal(at4, 4);
  await page.keyboard.press("Enter");
  assert.equal(await page.evaluate(() => [...document.querySelectorAll("#tpan .tp-r button")].indexOf(document.activeElement)), 4, "still on the station");
  assert.equal(await page.evaluate(() => document.activeElement.getAttribute("aria-current")), "true");
  await page.keyboard.press("Escape");
  assert.equal(await page.isVisible("#tpan"), false);
  assert.deepEqual(errors, []);
  await context.close();
});

test("a line's panel: it opens at the next stop, says what is due where, and its button is the line's own colour; every open row keeps its lesson's title on one line", async () => {
  const due = await openApp(app, { device: "desktop" });
  const past = Date.now() - 1e6, later = Date.now() + 9e9;
  // Lesson 1 learned, two of its words due; Lesson 2's first word too, not due yet
  const m = { h: Object.fromEntries([...Array(8)].map((_, i) => [i, { b: 3, d: i < 2 ? past : later, s: 3, r: 3, w: 0, t: past }])) };
  await seed(due.page, { cards, prog: { c: {}, m }, local: { si: "0", ob: "1", stampsInit: "1", lastDeck: "d1", "mode@d1": "h", stamps: JSON.stringify({ "L:ACICC_Book1:B1L01": "2026-12-01" }) } });
  await due.page.evaluate(() => trip());
  await due.page.waitForSelector("#decks .deck.open");
  await due.page.evaluate(() => openLine(0));
  const rows = due.page.locator("#tpan .tp-r");
  assert.match(await rows.nth(0).innerText(), /2 due/);
  assert.doesNotMatch(await rows.nth(1).innerText(), /due/);
  assert.deepEqual(due.errors, []);
  await due.context.close();
  for (const [device, viewport] of [["desktop", { width: 1024, height: 768 }], ["android", { width: 360, height: 740 }]]) {
    const { page, context, errors } = await threeBooks({ device, viewport });
    const row = (id) => page.locator(`#decks .deck[data-id="${id}"] .nm`);
    for (const id of ["b3", "b1"]) {
      await row(id).click();
      const t = await page.locator("#trlb .open .lb-ti").evaluate((e) => [e.textContent.length > 0, e.scrollWidth <= e.clientWidth, e.getBoundingClientRect().height < 30]);
      assert.deepEqual(t, [true, true, true], `${device}, ${id}: a title, whole, on one line`);
    }
    /* far down the line: the next stop is in the list's view, not below it */
    await page.evaluate(() => {
      const ml = tm.lines.get(2);
      ml.at = ml.les.length - 1;
      ml.les.forEach((x, i) => x.ok = i < ml.at);
    });
    await page.evaluate(() => openLine(2));
    if (device === "android") {
      await page.tap("#tpan .tp-gr");
      await page.waitForTimeout(350);
    }
    const v = await page.evaluate(() => {
      const ls = document.querySelector("#tpan .tp-ls"), r = (e) => e.getBoundingClientRect();
      const nx = ls.querySelector(".nx");
      const names = [...ls.querySelectorAll(".tp-n")].map((e) => Math.round(r(e).left));
      return { up: r(nx).top - r(ls).top, below: r(ls).bottom - r(nx).bottom, names: new Set(names).size, bt: $("tpan").style.getPropertyValue("--bt"), wide: ls.scrollWidth - ls.clientWidth };
    });
    assert.ok(v.up >= -1 && v.below >= -1, device + ": the next stop is in view: " + JSON.stringify(v));
    assert.equal(v.names, 1, device + ": every name starts in the same place");
    assert.equal(v.bt, "var(--l3-bt)", device + ": the button in the line's colour");
    assert.ok(v.wide <= 0, device + ": no sideways scroll");
    /* another station picked: its row marked and in view */
    if (device === "desktop") {
      await page.evaluate(() => openStation(tm.lines.get(2).les[3].sid, 2));
      await page.waitForFunction(() => {
        const r = (e) => e.getBoundingClientRect(), ls = document.querySelector("#tpan .tp-ls"), on = ls.querySelector(".on");
        return on.firstElementChild.dataset.st === tm.lines.get(2).les[3].sid && r(on).top >= r(ls).top - 1 && r(on).bottom <= r(ls).bottom + 1;
      });
    }
    assert.deepEqual(errors, []);
    await context.close();
  }
});

test("the map follows Your lines: to a line opened, straight on to the next, out to the whole map when it is left; a move by hand is left alone", async () => {
  for (const device of ["android", "desktop"]) {
    const { page, context, errors } = await threeBooks({ device });
    const row = (id) => page.locator(`#decks .deck[data-id="${id}"] .nm`);
    await row("b3").click();
    assert.deepEqual(await mapAt(page), { lit: "2", at: "2" }, device + ": on Book 3's line");
    /* the next row: from line to line, never out to the whole map in between */
    await row("b1").click();
    const wide = await page.evaluate(() => new Promise((ok) => {
      let w = 0;
      const f = () => mvTo ? (w = Math.max(w, tm.view.w), requestAnimationFrame(f)) : ok(w / maxW());
      f();
    }));
    assert.ok(wide < .97, device + ": not the whole map on the way: " + wide);
    assert.deepEqual(await mapAt(page), { lit: "0", at: "0" });
    /* another part of the page */
    await page.click("#tript");
    assert.deepEqual(await mapAt(page), { lit: "", at: "whole" }, device + ": left: the whole map");
    assert.deepEqual(await openRows(page), ["b1"], device + ": its row stays open");
    /* another tab, in the middle of a move */
    await row("b3").click();
    await page.evaluate(() => home());
    await page.mouse.move(2, 2);
    await page.waitForTimeout(100);
    await page.evaluate(() => trip());
    await page.waitForFunction(() => homeNow.then(() => true));
    assert.deepEqual(await mapAt(page), { lit: "", at: "whole" }, device + ": back from Home: the whole map");
    /* a wheel or a drag on the way stops it at once, and nothing moves the map after that but another line */
    await openLines(page);
    await row("b2").click();
    await page.waitForTimeout(120);
    const v = await page.evaluate(() => {
      zoomBy(1.2);
      return JSON.stringify(tm.view);
    });
    await page.waitForTimeout(900);
    assert.equal(await page.evaluate(() => JSON.stringify(tm.view)), v, device + ": stopped by hand");
    await page.click("#tript");
    await page.waitForTimeout(300);
    assert.equal(await page.evaluate(() => JSON.stringify(tm.view)), v, device + ": and left alone");
    await row("b3").click();
    assert.deepEqual(await mapAt(page), { lit: "2", at: "2" }, device + ": until another line is picked");
    assert.deepEqual(errors, []);
    await context.close();
  }
});

test("on a phone, a line opened in Your lines shows whole on the map above the sheet; the sheet pulled down leaves no map off the screen", async () => {
  const { page, context, errors } = await threeBooks({ device: "android" });
  const out = await page.evaluate(() => {
    const top = visH();
    return METRO_LINES.map((l, i) => {
      const v = fitLine(i);
      const s = $("tmap").clientWidth / v.w;
      const [, y0, , y1] = lineBounds(tm.net.layout, i);
      return [l.en, Math.round((y0 - v.y) * s), Math.round((y1 - v.y) * s), Math.round(top)];
    }).filter(([, y0, y1, h]) => y0 < 0 || y1 > h);
  });
  assert.deepEqual(out, [], "each line, top to foot, over the sheet");
  /* dragged up to the map's foot, then the sheet shut: the map comes back into the bigger box */
  await page.evaluate(() => {
    byHand();
    tm.view.y = 1e6;
    clampView();
    drawMap();
  });
  await page.tap("#trltg");
  await page.waitForTimeout(450);
  assert.ok(await page.evaluate(() => tm.view.y <= G.h - tm.view.h * 2 / 3 + 1), "not past the map's foot");
  assert.deepEqual(errors, []);
  await context.close();
});

test("the map's own moves: one curve of 500 to 800 ms, a new pick carries on from where it is, nothing drawn blurred or past its picture; Reduce motion jumps", async () => {
  for (const device of ["android", "desktop"]) {
    const { page, context, errors } = await threeBooks({ device });
    const r = await page.evaluate(() => {
      const bw = $("tmap").clientWidth;
      const ends = [wholeView(), ...METRO_LINES.map((_, i) => fitLine(i)), { ...tm.view }];
      const bad = [];
      for (const a of ends) {
        for (const b of ends) {
          if (a === b) continue;
          const m = newMove(a, b, 0, null);
          if (m.ms < 500 || m.ms > 800) bad.push("ms " + m.ms);
          if (JSON.stringify(m.at(m.ms)) !== JSON.stringify(b)) bad.push("ends elsewhere");
          const peak = Math.max(...[...Array(81)].map((_, i) => m.at(m.ms * i / 80).w));
          if (peak > 1.5 * Math.max(a.w, b.w)) bad.push("pulls out too far " + peak);
          for (let t = 0, n = 0; n < 12; n++) {
            const { pic, end } = movePic(m, t);
            for (let q = t; q <= Math.min(end, m.ms); q += 8) {
              const v = m.at(q);
              if (!holds(pic, v)) bad.push("past the picture at " + q);
              if (bw / v.w / pic.s > 1.001) bad.push("blurred at " + q);
            }
            t = nextPic(m, t, end);
            if (t === Infinity) break;
          }
        }
      }
      /* a pick on the way: the same place and the same speed as the move it takes over from */
      const m0 = newMove(ends[1], ends[3], 0, null);
      for (const t of [60, 250, 420]) {
        const m1 = newMove(ends[1], ends[5], t, m0);
        const d = (m, x) => ["x", "y", "w"].map((k) => (m.at(x + 1)[k] - m.at(x)[k]));
        if (["x", "y", "w"].some((k) => Math.abs(m1.at(0)[k] - m0.at(t)[k]) > .01)) bad.push("jumps at " + t);
        if (d(m0, t).some((x, i) => Math.abs(x - d(m1, 0)[i]) > .05)) bad.push("stops at " + t);
      }
      return [...new Set(bad)];
    });
    assert.deepEqual(r, [], device);
    assert.deepEqual(errors, []);
    await context.close();
  }
  const { page, context, errors } = await threeBooks({ device: "desktop", reducedMotion: "reduce" });
  await page.click('#decks .deck[data-id="b3"] .nm');
  assert.equal(await page.evaluate(() => !mvTo && tm.foc), 2, "Reduce motion: there at once");
  assert.equal(await page.evaluate(() => document.querySelector("#trlb").getAnimations({ subtree: true }).filter((a) => !(a instanceof CSSTransition) && !(a instanceof CSSAnimation)).length), 0, "and the rows don't slide");
  assert.deepEqual(errors, []);
  await context.close();
});

test("\"new today\" on a line is what's left today at the pace picked, not every new word of the book", async () => {
  const day = (n) => ({ nwd: JSON.stringify({ d: new Date().toLocaleDateString("sv"), n }) });
  // [what is set, what the row says]: the book has 40 words, 7 of them learned
  for (const [local, says] of [
    [{}, "10 new today"], // no daily limit: a ride's 10
    [{ nn: "15", "nn@d1": "20" }, "20 new today"],
    [day(4), "6 new today"],
    [{ nwcap: "8" }, "8 new today"],
    [{ nwcap: "8", ...day(3) }, "5 new today"],
    [{ nwcap: "8", ...day(8) }, ""],
    [{ nwcap: "500" }, "33 new today"],
    [{ ln: "0" }, ""],
  ]) {
    const { page, context, errors } = await app0({ lastDeck: "d1", ...local }, lessonOneDone(), { device: "desktop" });
    assert.equal(await page.evaluate(() => stats(allDecks[0], { id: "d1", c: {}, m: { h: {} } }, "h").n), 40);
    await page.evaluate(() => trip());
    await page.waitForSelector("#decks .deck.open .lb-x");
    const t = await page.locator("#decks .deck.open .lb-le small").textContent();
    assert.equal((/\d+ new today/.exec(t) || [""])[0], says, JSON.stringify(local));
    assert.deepEqual(errors, []);
    await context.close();
  }
});

test("Your lines is a departure board: the book you ride first with Depart, the finished one last; the mouse lights a line on the board and the map", async () => {
  const { page, context, errors } = await openApp(app, { device: "desktop" });
  await page.evaluate(() => {
    localStorage.setItem("ob", "1");
    localStorage.setItem("stampsInit", "1");
  });
  await books(page, [1, 2, 3], "b3");
  const rows = page.locator("#decks .deck");
  /* trip() draws the rows again, a moment later */
  await page.waitForFunction(() => homeNow.then(() => document.querySelectorAll("#decks .deck").length === 3));
  assert.deepEqual(await rows.evaluateAll(rs => rs.map(r => r.dataset.id)), ["b3", "b1", "b2"]);
  assert.deepEqual(await page.locator("#trlb .open").evaluateAll(rs => rs.map(r => r.dataset.id)), ["b3"], "the book you ride is the row open");
  assert.match(await rows.nth(0).innerText(), /藍\s*3\s*板南線\s*Book 3[\s\S]*Lesson 1[\s\S]*Depart/);
  assert.match(await rows.nth(2).innerText(), /All stamped/);
  assert.equal(await page.locator(".lb-go").count(), 1, "one Depart");
  /* the board never runs over the map or out of the window, down to the narrowest computer window */
  for (const width of [1280, 1024]) {
    await page.setViewportSize({ width, height: 800 });
    await page.waitForTimeout(100);
    const [m, b] = [await page.locator("#tmap").boundingBox(), await page.locator("#trl").boundingBox()];
    assert.ok(m.x + m.width <= b.x && b.width >= 370 && b.x + b.width <= width, width + ": " + JSON.stringify([m, b]));
  }
  await page.setViewportSize({ width: 1280, height: 800 });
  /* a row under the mouse lights its line, and only that */
  const lit = () => page.evaluate(() => [...new Set([...document.querySelectorAll("#tmap .mm-ln.hi")].map(p => p.dataset.l))].join());
  await rows.nth(0).locator(".nm").hover();
  assert.equal(await lit(), "2");
  assert.equal(await rows.nth(0).evaluate(r => r.classList.contains("lit")), true);
  /* a line outside the part of the map on show: its row only, the map doesn't go pale for nothing */
  const more = page.locator("#ghnew .gh-row").first();
  await more.locator(".nm").hover();
  assert.equal(await more.evaluate((r) => r.classList.contains("lit")), true);
  assert.equal(await page.locator("#tmap .mm-g.lit").count(), 0);
  for (let i = 0; i < 6 && await page.isEnabled('#tmap [data-z="-1"]'); i++) {
    await page.click('#tmap [data-z="-1"]');
    await page.waitForTimeout(350);
  }
  await more.locator(".nm").hover();
  assert.equal(await lit(), "3", "a book not here yet lights its line too");
  await page.mouse.move(2, 2);
  assert.equal(await page.locator("#tmap .mm-g.lit, #tmap .hi, #trl .lit").count(), 0, "nothing stays lit");
  /* Depart rides the next lesson */
  await page.click(".lb-go");
  await page.waitForFunction(() => document.querySelector("#trip").classList.contains("hid"));
  assert.equal(await page.evaluate(() => localStorage.getItem("lastDeck")), "b3");
  assert.deepEqual(errors, []);
  await context.close();
});
