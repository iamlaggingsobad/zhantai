/* A station picked on Trip: its line's panel and its ticket. A file of its own: with trip.test.mjs it took CI past its time. */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { serveApp, openApp, closeBrowser, fixture, seed, mapStill } from "./helpers/app.mjs";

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
    await page.click('#tkpn [data-k="qg"]');
    assert.match(await page.innerText("#tkp"), /To earn it/, device + ": a locked one shows large");
    assert.equal(await page.evaluate(() => { const d = document.createElement("div"); d.innerHTML = ticketDraw("qg", tm.face); return document.querySelector("#tkpv .lt-cv").innerHTML === d.innerHTML; }), true, "with this station on it");
    await page.click("#tkok");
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
      assert.match(await page.innerText("#tkpn"), /竹圍/, tag + "the chooser shows this station's ticket");
      await page.click(`#tkpn [data-k="${k}"]`);
      await page.click("#tkok");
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

test("a press on the station's panel counts though the panel is drawn again under the finger", async () => {
  const { page, context, errors } = await app0({ lastDeck: "d1" }, lessonOneDone());
  await page.evaluate(() => trip());
  await page.waitForTimeout(400);
  await page.evaluate(() => openStation("zhuwei"));
  await page.waitForTimeout(500);
  const b = await page.locator("#tpan .lp-chg").boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  // every redraw nobody asked for: the lesson's text arriving, and Trip drawn again
  await page.evaluate(async () => {
    whenUp(stationTop);
    await trip();
    await new Promise((ok) => setTimeout(ok, 200));
  });
  await page.mouse.up();
  await page.waitForSelector("#tkpn", { state: "visible" });
  await page.click("#tkok");
  await page.waitForSelector("#tkp", { state: "hidden" });
  // and once the finger is up, a press right after a redraw counts too: the station was there all along
  await page.evaluate(() => panelAgain());
  await page.locator("#tpan .lp-chg").click();
  await page.waitForSelector("#tkpn", { state: "visible" });
  assert.deepEqual(errors, []);
  await context.close();
});
