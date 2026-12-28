/* The line page (UI revamp phase 6): a book as a metro line with its station map and ticket, the Change ride sheet
   with every ride option, the ⋯ menu with line colour and book options, and importing a deck as a new line. */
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

async function line(opts = {}) {
  const o = await openApp(app, { device: "android", ...opts });
  await seed(o.page, { cards, local: { si: "0", ob: "1" } });
  await o.page.evaluate(() => openDeck("d1"));
  await o.page.waitForTimeout(400);
  return o;
}

test("the line page: header, stations, ticket with Depart above the side trips on one phone screen", async () => {
  const { page, context, errors } = await line();
  assert.match(await page.innerText("#dz"), /淡水信義線/);
  assert.match(await page.innerText("#dsb"), /0 of 11 stamps · 40 words/);
  assert.equal(await page.locator("#lst .lm").count(), 11);
  assert.equal(await page.getAttribute("#lst .lm.cur", "aria-current"), "step");
  assert.match(await page.innerText("#dkt"), /淡水/);
  assert.match(await page.innerText("#dken"), /Tamsui/);
  assert.match(await page.innerText("#dklk"), /lesson 紅01/i);
  assert.match(await page.innerText("#dks"), /10 new/);
  assert.match(await page.innerText("#dkm"), /\d+\s*min/);
  assert.match(await page.innerText("#start"), /Depart · 淡水/);
  const dep = await page.locator("#start").boundingBox();
  assert.ok(dep.y + dep.height <= page.viewportSize().height - 80, "Depart fits above the tab bar");
  const trips = await page.locator(".ltr").boundingBox();
  assert.ok(trips.y > dep.y, "side trips come after the ticket");
  const route = await page.locator(".lrt").boundingBox();
  assert.ok(route.y > dep.y && route.y < trips.y, "a phone's route comes between the ticket and the side trips (A)");
  assert.deepEqual(errors, []);
  await context.close();
});

test("this line's numbers: the board, the words by stage; no week or calendar on the line page", async () => {
  const { page, context, errors } = await line();
  assert.equal(await page.locator("#lbd .ws").count(), 4);
  assert.match(await page.innerText("#lbd"), /待複習[\s\S]*正確[\s\S]*已學[\s\S]*熟練/);
  assert.match(await page.innerText("#lsg"), /New\s*\d+/);
  assert.equal(await page.locator("#dk #hm, #dk .dep, #dk #stt").count(), 0, "the timetable stays on Home");
  assert.ok(await page.isHidden("#ltw"), "no trickiest words before any are missed");
  assert.deepEqual(errors, []);
  await context.close();
});

test("a phone shows five stations round the next one; All stations opens the rest", async () => {
  const { page, context, errors } = await openApp(app, { device: "android" });
  await seed(page, { cards, local: { si: "0", ob: "1" } });
  await page.evaluate(() => openDeck("d1"));
  await page.waitForTimeout(400);
  const n = await page.locator("#lst .lm").count();
  if (n > 5) {
    assert.equal(await page.locator("#lst .lm:visible").count(), 5);
    await page.click("#lstall");
    assert.equal(await page.locator("#lst .lm:visible").count(), n);
  } else {
    assert.ok(await page.isHidden("#lstall"), "no All stations for a short line");
  }
  assert.deepEqual(errors, []);
  await context.close();
});

test("a computer: the whole route across the top in the phone's look, then the ticket beside this line, side trips under both (P2)", async () => {
  const { page, context, errors } = await openApp(app, { device: "desktop" });
  await seed(page, { cards, local: { si: "0", ob: "1" } });
  await page.evaluate(() => openDeck("d1"));
  await page.waitForTimeout(900); // the ticket rises in over .42s
  const [rt, tk, sx, tr] = await Promise.all([".lrt", "#dktx", "#lsxw", ".ltr"].map(s => page.locator(s).boundingBox()));
  assert.ok(rt.y + rt.height <= tk.y, "the route is above the ticket");
  assert.ok(Math.abs(tk.y - sx.y) < 4 && tk.x + tk.width < sx.x, "the ticket and this line side by side");
  assert.ok(tk.width > sx.width, "the ticket is the wider of the two");
  assert.ok(tr.y >= Math.max(tk.y + tk.height, sx.y + sx.height) - 1, "side trips under both");
  const trs = await page.locator(".ltr .td-trg .trp:visible").all();
  const ty = await Promise.all(trs.map(t => t.boundingBox().then(b => b.y)));
  assert.ok(trs.length >= 5 && Math.max(...ty) - Math.min(...ty) < 2, "the side trips in one row");
  const lm = await page.locator("#lst .lm").all();
  const ys = await Promise.all(lm.map(l => l.boundingBox().then(b => b.y)));
  assert.ok(Math.max(...ys) - Math.min(...ys) < 2, "every station in one row");
  assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector("#lst .lm .st-zh")).writingMode), "horizontal-tb");
  assert.equal(await page.locator("#lst .lm .tag").first().isVisible(), true, "each station's tag sits on the rail, as on a phone");
  assert.equal(await page.locator("#lsw").isVisible(), false, "no switch with no trickiest words");
  assert.deepEqual(errors, []);
  await context.close();
});

test("a computer's route fits 15 stations with the longest names, two lines at most, nothing cut off or overlapping", async () => {
  const { page, context, errors } = await openApp(app, { device: "desktop" });
  await seed(page, { cards, local: { si: "0", ob: "1" } });
  await page.evaluate(() => openDeck("d1"));
  await page.waitForTimeout(500);
  // the longest station names on any line, 15 of them, on copies of the first station
  await page.evaluate(() => {
    const N = ["台北101/世貿", "大安森林公園", "廣慈/奉天宮", "南港軟體園區", "新北產業園區", "機場第一航廈", "機場第二航廈", "桃園體育園區", "文心森林公園",
      "高雄國際機場", "楠梓科技園區", "苓雅運動園區", "新莊副都心", "高鐵桃園站", "中正紀念堂"];
    const el = document.getElementById("lst");
    const first = el.querySelector(".lm");
    el.textContent = "";
    N.forEach((n, i) => {
      const b = first.cloneNode(true);
      b.classList.remove("cur", "end", "far");
      b.classList.toggle("fut", i > 7);
      b.querySelector(".st-zh").textContent = n;
      el.append(b);
    });
  });
  for (const width of [1440, 1366, 1279, 1240, 1100]) {
    await page.setViewportSize({ width, height: 860 });
    await page.waitForTimeout(150);
    const r = await page.evaluate(() => {
      const el = document.getElementById("lst");
      const bad = [];
      let prev = null;
      el.querySelectorAll(".lm").forEach(b => {
        const z = b.querySelector(".st-zh");
        const zr = z.getBoundingClientRect();
        const br = b.getBoundingClientRect();
        const lh = parseFloat(getComputedStyle(z).lineHeight);
        if (z.scrollWidth > z.clientWidth + 1 || z.scrollHeight > z.clientHeight + 1) bad.push(z.textContent + " cut off");
        if (zr.height > lh * 2 + 1) bad.push(z.textContent + " over two lines");
        if (zr.left < br.left - .5 || zr.right > br.right + .5) bad.push(z.textContent + " outside its station");
        if (prev && zr.left < prev.right - .5) bad.push(z.textContent + " overlaps the one before");
        prev = zr;
      });
      return { bad, fits: el.scrollWidth <= el.clientWidth + 1 };
    });
    assert.deepEqual(r.bad, [], "at " + width + " wide");
    if (width >= 1279) {
      assert.ok(r.fits, "all 15 at once at " + width + " wide");
    }
  }
  assert.deepEqual(errors, []);
  await context.close();
});

test("a computer's numbers card switches between this line and its trickiest words", async () => {
  const { page, context, errors } = await openApp(app, { device: "desktop" });
  await seed(page, { cards, prog: { m: { h: { 0: { b: 1, d: 0, s: 3, r: 1, w: 2, t: 1 } } } }, local: { si: "0", ob: "1", mode: "h" } });
  await page.evaluate(() => openDeck("d1"));
  await page.waitForTimeout(500);
  assert.equal(await page.locator("#lsx").isVisible(), true);
  assert.equal(await page.locator("#ltw").isVisible(), false);
  await page.click("#lswb");
  assert.equal(await page.locator("#lsx").isVisible(), false);
  assert.equal(await page.locator("#ltw").isVisible(), true);
  assert.equal(await page.getAttribute("#lswb", "aria-selected"), "true");
  await page.focus("#lswb"); // WebKit doesn't focus a button on a click
  await page.keyboard.press("ArrowLeft");
  assert.equal(await page.locator("#lsx").isVisible(), true);
  assert.deepEqual(errors, []);
  await context.close();
});

test("a station tap rides only that station; a second tap goes back to all", async () => {
  const { page, context, errors } = await line();
  await page.click("#lst .lm >> nth=2");
  await page.waitForTimeout(200);
  assert.deepEqual(await page.evaluate(() => lr), ["B1L03", "B1L03"]);
  assert.match(await page.innerText("#dkt"), /竹圍/, "Book 1 lesson 3 is 竹圍");
  assert.match(await page.innerText("#dkk"), /your ride/i);
  await page.click("#lst .lm.cur");
  await page.waitForTimeout(200);
  assert.equal(await page.evaluate(() => lr), null);
  assert.deepEqual(errors, []);
  await context.close();
});

test("Change ride holds every ride option; Escape and back close it; Depart starts the ride", async () => {
  const { page, context, errors } = await line();
  await page.click("#dcr");
  await page.waitForTimeout(400);
  for (const id of ["#m_h", "#m_p", "#m_e"]) {
    assert.ok(await page.locator("#seg label:has(" + id + ")").isVisible(), id);
  }
  for (const id of ["#lf", "#lt", "#lq1", "#lqa", "#nm", "#np", "#nnm", "#nnp", "#rdgo", "#rdrst"]) {
    assert.ok(await page.isVisible(id), id + " in the sheet");
  }
  await page.click("#rdlen button[data-n='40']");
  assert.equal(await page.evaluate(() => $("n").value), "40");
  assert.equal(await page.evaluate(() => localStorage.getItem("n@d1")), "40");
  await page.click("#seg label:has(#m_p)");
  assert.equal(await page.evaluate(() => modeKey()), "hp");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);
  assert.ok(await page.isHidden("#ride"));
  await page.click("#dcr");
  await page.waitForTimeout(400);
  await page.click("#rdrst");
  assert.equal(await page.evaluate(() => modeKey()), "h");
  assert.equal(await page.evaluate(() => $("n").value), "20");
  await page.click("#rdgo");
  await page.waitForTimeout(500);
  assert.equal(await page.evaluate(() => cur_()), "quiz");
  assert.ok(await page.isHidden("#ride"));
  assert.deepEqual(errors, []);
  await context.close();
});

test("⋯ menu: line colour, rename, reset, delete and settings; the colour sticks", async () => {
  const { page, context, errors } = await line();
  await page.click("#dmo");
  for (const id of ["#ren", "#reset", "#del"]) {
    assert.ok(await page.isVisible(id), id);
  }
  await page.click("#dcol .sw-c >> nth=3");
  assert.equal(await page.evaluate(() => localStorage.getItem("line@d1")), "3");
  assert.match(await page.innerText("#dz"), /中和新蘆線/);
  await page.keyboard.press("Escape");
  assert.ok(await page.isHidden("#dmenu"));
  assert.deepEqual(errors, []);
  await context.close();
});

test("import: a file of your own named like a book still rides a free line (the Taipei Metro is the app's own books')", async () => {
  const { page, context, errors } = await openApp(app, { device: "android" });
  await page.evaluate(() => {
    localStorage.setItem("ob", "1");
    $("new").click();
  });
  const tsv = cards.slice(0, 12).map((c) => [c.h, c.p, c.e, c.g + "-I-01"].join("\t")).join("\n");
  await page.setInputFiles("#file", { name: "ACICC_Book1.tsv", mimeType: "text/tab-separated-values", buffer: Buffer.from(tsv) });
  await page.waitForTimeout(400);
  await page.fill("#dn", "ACICC Book 1");
  await page.waitForTimeout(100);
  assert.ok(await page.isVisible("#impick"), "the free line picker");
  assert.ok(await page.isHidden("#imcol"), "no Taipei colours");
  await page.click("#save");
  await page.waitForSelector("#imdone:not(.hid)");
  const d = await page.evaluate(async () => (await dbAll("decks"))[0]);
  assert.equal(d.pre, false, "marked as your own");
  assert.ok(+(await page.evaluate((id) => localStorage.getItem("line@" + id), d.id)) >= 6, "a line outside the Taipei Metro");
  assert.equal(await page.evaluate((d) => acicc(d), d), -1);
  assert.deepEqual(errors, []);
  await context.close();
});

test("import: fields, a free line picked (lessons shown as its stations), then the new line", async () => {
  const { page, context, errors } = await openApp(app, { device: "android" });
  await page.evaluate(() => {
    localStorage.setItem("ob", "1");
    $("new").click();
  });
  const tsv = cards.slice(0, 12).map((c) => [c.h, c.p, c.e, c.g + "-I-01"].join("\t")).join("\n");
  await page.setInputFiles("#file", { name: "Mine.tsv", mimeType: "text/tab-separated-values", buffer: Buffer.from(tsv) });
  await page.waitForTimeout(400);
  assert.ok(await page.isHidden("#impk"), "the file picker steps aside");
  assert.match(await page.innerText("#imc"), /12 words, \d stations?/);
  assert.equal(await page.innerText("#save"), "Import 12 words");
  await page.fill("#dn", "My line");
  /* not an ACICC book: it rides a free line, the next one suggested, with its lessons shown as the line's stations */
  assert.ok(await page.isVisible("#impick"), "the line picker");
  assert.ok(await page.isHidden("#imcol"), "no Taipei colours");
  const opts = page.locator("#impl .imo");
  assert.equal(await opts.count(), 3, "the first three lines");
  assert.match(await opts.nth(0).innerText(), /機場捷運\s+Suggested[\s\S]*Taoyuan Airport MRT · 22 stations/);
  assert.equal(await page.innerText("#immore"), "2 more lines");
  assert.match(await page.innerText("#imst"), /台北車站[\s\S]*Lesson 1/);
  await opts.nth(1).click();
  assert.match(await page.innerText("#imst"), /北屯總站[\s\S]*Lesson 1/, "the stations follow the line picked");
  await page.click("#save");
  await page.waitForSelector("#imdone:not(.hid)");
  const id = await page.evaluate(async () => (await dbAll("decks"))[0].id);
  assert.equal(await page.evaluate((id) => localStorage.getItem("line@" + id), id), "7");
  assert.match(await page.innerText("#imdl"), /^台中捷運綠線, My line: 北屯總站 103a next$/);
  await page.click("#imgo");
  await page.waitForTimeout(500);
  assert.equal(await page.evaluate(() => cur_()), "quiz");
  assert.deepEqual(errors, []);
  await context.close();
});

test("trickiest words use the app's sans fonts, not the old serif", async () => {
  const { page, context, errors } = await openApp(app, { device: "android" });
  await seed(page, { cards, prog: { m: { h: { 0: { b: 1, d: 0, s: 3, r: 1, w: 2, t: 1 } } } }, local: { si: "0", ob: "1", mode: "h" } });
  await page.evaluate(() => openDeck("d1"));
  await page.waitForTimeout(400);
  const f = (s) => page.evaluate((s) => getComputedStyle(document.querySelector(s)).fontFamily, s);
  assert.match(await f("#dw .tw-h"), /^"?Noto Sans TC/);
  assert.match(await f("#dw .tw-e"), /^"?Source Sans 3/);
  assert.deepEqual(errors, []);
  await context.close();
});

/* a long list of missed words: five rows and Show all on a phone; on a computer the card stays the ticket's height on
   either side of the switch, so the side trips don't move, and the words scroll inside it */
async function misses(device) {
  const o = await openApp(app, { device });
  const h = {};
  for (let i = 0; i < 24; i++) {
    h[i] = { b: 1, d: 0, s: 3, r: 1, w: 30 - i, t: 1 };
  }
  await seed(o.page, { cards, prog: { m: { h } }, local: { si: "0", ob: "1", mode: "h" } });
  await o.page.evaluate(() => openDeck("d1"));
  await o.page.waitForTimeout(500);
  return o;
}
test("a phone's trickiest words stop at five with Show all", async () => {
  const { page, context, errors } = await misses("android");
  const shown = () => page.evaluate(() => {
    const l = document.querySelector("#dw .trk-l"), t = l.getBoundingClientRect();
    return [...l.children].filter((r) => { const b = r.getBoundingClientRect(); return b.height && b.top < t.bottom - 4; }).length;
  });
  assert.ok((await shown()) <= 6 && (await shown()) >= 5, "five rows before Show all");
  assert.match(await page.textContent("#dw .trk-m"), /Show all 24/);
  const h0 = await page.evaluate(() => document.querySelector("#dw .trk-l").clientHeight);
  await page.click("#dw .trk-m");
  await page.waitForTimeout(600);
  assert.ok(await page.evaluate((h0) => document.querySelector("#dw .trk-l").clientHeight > h0 + 20, h0), "Show all shows more");
  assert.deepEqual(errors, []);
  await context.close();
});
test("a computer's trickiest words keep the ticket's height and scroll; the side trips stay put", async () => {
  const { page, context, errors } = await misses("desktop");
  const box = (s) => page.evaluate((s) => { const b = document.querySelector(s).getBoundingClientRect(); return { top: b.top, bottom: b.bottom }; }, s);
  const trips = (await box(".ltr")).top, card = await box("#lsxw");
  await page.click("#lswb");
  await page.waitForTimeout(400);
  assert.ok(Math.abs((await box(".ltr")).top - trips) <= 2, "side trips don't move");
  assert.ok(Math.abs((await box("#lsxw")).bottom - card.bottom) <= 2, "same card height on both sides");
  const l = await page.evaluate(() => { const l = document.querySelector("#dw .trk-l"), b = l.getBoundingClientRect(), c = document.querySelector("#lsxw").getBoundingClientRect(); return { sh: l.scrollHeight, ch: l.clientHeight, in: b.bottom <= c.bottom + 0.5 }; });
  assert.ok(l.sh > l.ch, "the words scroll");
  assert.ok(l.in, "inside the card");
  assert.equal(await page.locator("#dw .trk-m").isVisible(), false, "no Show all on a computer");
  assert.deepEqual(errors, []);
  await context.close();
});

test("a computer: pointing at or tabbing to a station shows its card with the lesson name, kept inside the route", async () => {
  const { page, context, errors } = await openApp(app, { device: "desktop" });
  await seed(page, { cards, local: { si: "0", ob: "1" } });
  await page.evaluate(() => openDeck("d1"));
  await page.waitForTimeout(500);
  assert.equal(await page.locator("#lmtip").isVisible(), false);
  const st = page.locator("#lst .lm");
  const n = await st.count();
  const inside = () => page.evaluate(() => {
    const t = document.querySelector("#lmtip").getBoundingClientRect(), s = document.querySelector(".lrt").getBoundingClientRect();
    return t.left >= s.left - 0.5 && t.right <= s.right + 0.5;
  });
  for (const i of [0, n - 1]) {
    await st.nth(i).hover();
    assert.equal(await page.locator("#lmtip").isVisible(), true);
    assert.equal(await page.textContent("#lmtip .lmtip-t"), await st.nth(i).getAttribute("data-tt"));
    assert.ok((await page.textContent("#lmtip .lmtip-t")).length > 0, "a lesson name");
    assert.ok(await inside(), "stays inside the route at station " + (i + 1));
  }
  await page.mouse.move(5, 5);
  assert.equal(await page.locator("#lmtip").isVisible(), false);
  await page.keyboard.press("Tab"); // the keyboard in use, so a station's focus shows (WebKit doesn't tab to buttons)
  await st.nth(2).focus();
  assert.equal(await page.locator("#lmtip").isVisible(), true, "keyboard focus shows it");
  await page.keyboard.press("Escape");
  assert.equal(await page.locator("#lmtip").isVisible(), false);
  assert.deepEqual(errors, []);
  await context.close();
});

test("a computer: clicking a station pins its card through the redraw; pointing at others shows theirs; a click elsewhere closes it", async () => {
  const { page, context, errors } = await openApp(app, { device: "desktop" });
  await seed(page, { cards, local: { si: "0", ob: "1" } });
  await page.evaluate(() => openDeck("d1"));
  await page.waitForTimeout(500);
  const st = page.locator("#lst .lm");
  const tip = () => page.textContent("#lmtip .lmtip-t");
  const shown = () => page.locator("#lmtip").isVisible();
  const t2 = await st.nth(2).getAttribute("data-tt"), t4 = await st.nth(4).getAttribute("data-tt");
  await st.nth(2).click();
  await page.waitForTimeout(300);
  await page.mouse.move(5, 5);
  assert.equal(await shown(), true, "pinned after the click");
  assert.equal(await tip(), t2);
  await page.locator("#lst .lm").nth(4).hover();
  assert.equal(await tip(), t4, "pointing at another shows its card");
  await page.mouse.move(5, 5);
  assert.equal(await tip(), t2, "back to the pinned one");
  await page.click("#lrth");
  assert.equal(await shown(), false, "a click elsewhere closes it");
  await page.locator("#lst .lm").nth(2).click();
  await page.waitForTimeout(300);
  await page.mouse.move(5, 5);
  assert.equal(await shown(), false, "a second click unpins it");
  assert.deepEqual(errors, []);
  await context.close();
});

test("side trip descriptions are never cut short, on the smallest phone or the narrowest computer", async () => {
  for (const [device, width, height] of [["android", 360, 740], ["android", 412, 839], ["desktop", 1024, 768], ["desktop", 1366, 800]]) {
    const { page, context, errors } = await openApp(app, { device });
    await page.setViewportSize({ width, height });
    await seed(page, { cards, local: { si: "0", ob: "1" } });
    await page.evaluate(() => openDeck("d1"));
    await page.waitForTimeout(500);
    await page.evaluate(() => document.fonts.ready);
    const cut = await page.$$eval(".ltr .td-trg .trp small", els => els.filter(e => e.offsetParent)
      .map(e => [e.textContent, e.scrollWidth - e.clientWidth, e.scrollHeight - e.clientHeight])
      .filter(([, w, h]) => w > 1 || h > 1).map(([t]) => t));
    assert.ok(await page.locator(".ltr .td-trg .trp small:visible").count() >= 5, "the side trips are there at " + width);
    assert.deepEqual(cut, [], "nothing cut at " + width + " wide");
    assert.deepEqual(errors, []);
    await context.close();
  }
});

test("a question's Cancel with Enter cancels: the deck isn't reset", async () => {
  const { page, context, errors } = await line();
  const reset = async (key) => {
    await page.click("#dmo");
    await page.click("#reset");
    await page.waitForSelector("#dlg:not(.hid)");
    await page.waitForTimeout(80);
    if (key) await page.focus("#dlgc");
    await page.keyboard.press("Enter");
    await page.waitForSelector("#dlg.hid", { state: "attached" });
    await page.waitForTimeout(200);
    return page.evaluate(async () => (await dbGet("prog", "d1"))?.rs || 0);
  };
  assert.equal(await reset(true), 0, "Enter on Cancel");
  assert.ok(await reset(false) > 0, "Enter elsewhere is the main button, as before");
  assert.deepEqual(errors, []);
  await context.close();
});

test("import: Enter in the line's name imports it, once however often it is pressed", async () => {
  const { page, context, errors } = await openApp(app, { device: "desktop" });
  await page.evaluate(async (text) => {
    localStorage.setItem("ob", "1");
    $("new").click();
    await $("file").onchange({ target: { files: [new File([text], "Mine.tsv")] } });
  }, cards.slice(0, 12).map((c) => [c.h, c.p, c.e, c.g + "-I-01"].join("\t")).join("\n"));
  await page.fill("#dn", "My line");
  await page.focus("#dn");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await page.waitForSelector("#imdone:not(.hid)");
  assert.deepEqual(await page.evaluate(async () => (await dbAll("decks")).map((d) => d.name)), ["My line"]);
  assert.deepEqual(errors, []);
  await context.close();
});

test("rename: a name another deck has is asked again with what you typed", async () => {
  const { page, context, errors } = await line();
  await page.evaluate(() => dbPut("decks", { ...deck, id: "d2", name: "My words", src: "My words" }));
  await page.click("#dmo");
  await page.click("#ren");
  await page.waitForSelector("#dlg:not(.hid)");
  await page.fill("#dlgi", "my words");
  await page.click("#dlgo");
  await page.waitForTimeout(400);
  assert.ok(await page.isVisible("#dlg"), "still asking");
  assert.match(await page.innerText("#dlgb"), /already named “My words”/);
  assert.equal(await page.inputValue("#dlgi"), "my words");
  await page.fill("#dlgi", "Travel words");
  await page.click("#dlgo");
  await page.waitForTimeout(400);
  assert.ok(await page.isHidden("#dlg"));
  assert.equal(await page.evaluate(async () => (await dbGet("decks", "d1")).name), "Travel words");
  assert.deepEqual(errors, []);
  await context.close();
});

test("a computer: a deck file dropped on Add a deck is read; another kind of file is refused and the app stays", async () => {
  const { page, context, errors } = await openApp(app, { device: "desktop" });
  await page.evaluate(() => {
    localStorage.setItem("ob", "1");
    $("new").click();
  });
  /* a drop on the page beside the box; true when the browser is kept from opening the file itself */
  const drop = (name, text) => page.evaluate(([name, text]) => {
    const e = new Event("drop", { bubbles: true, cancelable: true });
    e.dataTransfer = { types: ["Files"], files: [new File([text], name)] };
    document.body.dispatchEvent(e);
    return e.defaultPrevented;
  }, [name, text]);
  assert.equal(await drop("photo.png", "x"), true);
  assert.match(await page.innerText("#msg"), /isn’t a deck file/);
  assert.ok(await page.isHidden("#map"));
  assert.equal(await drop("Mine.tsv", cards.slice(0, 12).map((c) => [c.h, c.p, c.e, c.g + "-I-01"].join("\t")).join("\n")), true);
  await page.waitForSelector("#map:not(.hid)");
  assert.equal(await page.inputValue("#dn"), "Mine");
  assert.deepEqual(errors, []);
  await context.close();
});

test("Delete deck: Enter on Cancel, Escape or a click beside the question keeps the deck", async () => {
  const { page, context, errors } = await openApp(app, { device: "desktop" });
  await seed(page, { cards });
  await page.evaluate(() => openDeck("d1"));
  for (const how of ["enter", "esc", "beside"]) {
    await page.evaluate(() => void $("del").click());
    await page.waitForSelector("#dlg:not(.hid)");
    await page.waitForTimeout(100);
    if (how === "enter") {
      await page.focus("#dlgc");
      await page.keyboard.press("Enter");
    } else if (how === "esc") {
      await page.keyboard.press("Escape");
    } else {
      await page.mouse.click(5, 5);
    }
    await page.waitForSelector("#dlg.hid", { state: "attached" });
    await page.waitForTimeout(100);
    assert.equal(await page.evaluate(() => dbAll("decks").then((d) => d.length)), 1, how);
  }
  assert.deepEqual(errors, []);
  await context.close();
});
