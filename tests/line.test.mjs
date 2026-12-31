/* The line page (UI revamp phase 6): a book as a metro line with its strip of stations, the ticket of the one shown
   and one main button, the list of all stations, the tickets, the Change ride sheet, the ⋯ menu with line colour
   and book options, and importing a deck as a new line. */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { serveApp, openApp, closeBrowser, fixture, seed, still } from "./helpers/app.mjs";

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

const at = (page) => page.evaluate(() => lpS[lpAt()].zh);
const txt = async (page, s) => (await page.textContent(s)).trim().replace(/\s+/g, " ");
const wide = async (opts = {}) => {
  const o = await openApp(app, { device: "desktop", ...opts });
  await seed(o.page, { cards, local: { si: "0", ob: "1" } });
  await o.page.evaluate(() => openDeck("d1"));
  await o.page.waitForTimeout(500);
  return o;
};

test("the line page: header, strip, the next station's ticket and one main button on one phone screen", async () => {
  const { page, context, errors } = await line();
  assert.match(await page.innerText("#dz"), /淡水信義線/);
  assert.equal(await txt(page, "#dsb"), "0/11 stamps");
  assert.equal(await page.locator("#lpwv .lp-nd").count(), 11);
  assert.equal(await page.locator("#lpwv .lp-nd.cur").count(), 1);
  assert.match(await txt(page, "#lptk"), /R28.*淡水.*Tamsui.*7.*單字/);
  assert.equal(await txt(page, "#start"), "Learn 7 words");
  assert.match(await txt(page, "#lpsub"), /^7 at this station, about \d+ min$/);
  assert.match(await txt(page, "#lppts"), /^Words ?7 new words ?Next.*Stamp/);
  const [strip, tk, dep, parts] = await Promise.all(["#lpln", "#lptk", "#start", "#lppts"].map(s => page.locator(s).boundingBox()));
  assert.ok(strip.y < tk.y && tk.y < dep.y && dep.y < parts.y, "the line, the ticket, the button, then the station's parts");
  assert.ok(dep.y + dep.height <= page.viewportSize().height - 80, "the button fits above the tab bar");
  assert.equal(await page.locator("#lp .btn:visible").count(), 1, "one main button");
  assert.deepEqual(errors, []);
  await context.close();
});

test("the board's three numbers add up to the whole line, before and after some words", async () => {
  const c = (b, s) => ({ b, d: Date.now() + 9e8, s, r: s, w: 0, t: 1 });
  for (const m of [{}, { 0: c(8, 9), 1: c(8, 9), 2: c(1, 1) }]) {
    const { page, context, errors } = await openApp(app, { device: "android" });
    await seed(page, { cards, prog: { m: { h: m } }, local: { si: "0", ob: "1", mode: "h" } });
    await page.evaluate(() => openDeck("d1"));
    await page.waitForTimeout(400);
    const row = await page.evaluate(() => [...document.querySelectorAll("#lpled li")].map(l => +[...l.children].find(x => /^\d+$/.test(x.textContent.trim())).textContent));
    assert.equal(row.length, 3);
    assert.equal(row.reduce((a, b) => a + b, 0), 40, "learned + started + new = all 40 words");
    assert.equal(+(await txt(page, "#lpsum")), 40);
    assert.equal(row[2], 40 - Object.keys(m).length);
    assert.equal(await page.locator("#dk #hm, #dk .dep, #dk #stt").count(), 0, "the timetable stays on Home");
    assert.deepEqual(errors, []);
    await context.close();
  }
});

test("a finished station: one unbroken line through its parts; on a computer the hint sits beside the heading", async () => {
  const m = {};
  for (let i = 0; i < 40; i++) {
    m[i] = { b: 8, d: Date.now() + 9e8, s: 9, r: 9, w: 0, t: 1 };
  }
  for (const device of ["android", "desktop"]) {
    const { page, context, errors } = await openApp(app, { device });
    await seed(page, { cards, prog: { m: { h: m } }, local: { si: "0", ob: "1", mode: "h" } });
    await page.evaluate(() => openDeck("d1"));
    await page.keyboard.press("Tab");
    await page.focus("#lpwv");
    await page.keyboard.press("Home");
    await page.waitForTimeout(400);
    const li = await page.evaluate(() => [...document.querySelectorAll("#lppts li")].map(l => ({ done: l.classList.contains("done"), gap: l.getBoundingClientRect().height - l.firstElementChild.getBoundingClientRect().height })));
    assert.ok(li.some(l => l.done), device + ": the station is finished");
    assert.ok(li.every(l => Math.abs(l.gap) < 1), device + ": no gap between the parts, " + JSON.stringify(li));
    if (device === "desktop") {
      const [h, a] = await page.evaluate(() => ["#lplnh", "#lphint"].map(q => document.querySelector(q).getBoundingClientRect()).map(r => ({ y: r.top + r.height / 2, l: r.left, r: r.right })));
      assert.ok(Math.abs(h.y - a.y) < 6 && a.l >= h.r, "one row: " + JSON.stringify([h, a]));
    }
    assert.deepEqual(errors, []);
    await context.close();
  }
});

test("the strip by keyboard and arrows: the ticket, the button and the parts follow; Back to brings the next station back", async () => {
  const { page, context, errors } = await line();
  await page.focus("#lpwv");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  assert.equal(await at(page), "竹圍");
  assert.match(await txt(page, "#lptk"), /竹圍/);
  assert.equal(await page.getAttribute("#lpwv", "aria-valuenow"), "3");
  assert.equal(await page.getAttribute("#lpwv", "aria-valuetext"), "竹圍 Zhuwei, Lesson 3");
  assert.match(await txt(page, "#lphint"), /^Back to 淡水$/);
  await page.click("#lpfw");
  assert.equal(await at(page), "關渡");
  assert.equal(await txt(page, "#start"), "Start the station test");
  assert.match(await txt(page, "#lppts"), /^Station test.*Stamp/);
  await page.keyboard.press("Home");
  await page.focus("#lpwv");
  await page.keyboard.press("End");
  assert.equal(await at(page), "芝山");
  assert.ok(await page.locator("#lpfw").isDisabled());
  await page.click("#lphint button");
  assert.equal(await at(page), "淡水");
  assert.ok(await page.locator("#lpbk").isDisabled());
  assert.deepEqual(errors, []);
  await context.close();
});

test("the strip under the mouse: press and slide changes the ticket and leaves no wave behind", async () => {
  const { page, context, errors } = await wide();
  const b = await page.locator("#lpwv").boundingBox();
  const x = (i) => b.x + (i + .5) * b.width / 11;
  await page.mouse.move(x(0), b.y + 40);
  await page.mouse.down();
  for (let i = 0; i <= 4; i += .25) {
    await page.mouse.move(x(i), b.y + 40);
  }
  assert.equal(await at(page), "忠義");
  await page.waitForTimeout(500);
  assert.ok(await page.locator("#lpbub").evaluate(e => e.classList.contains("see")), "the station's name over it while held");
  await page.mouse.up();
  await page.mouse.move(b.x, b.y + b.height + 300);
  await page.waitForTimeout(900);
  assert.equal(await at(page), "忠義", "it stays where it was let go");
  assert.equal(await page.evaluate(() => lpW.raf), 0, "the wave has come to rest");
  /* the red frame: its sides and top hug the circle, its foot stays */
  const f = await page.evaluate(() => {
    const c = document.querySelector("#lpwv .lp-nd.on").getBoundingClientRect(), t = document.querySelector("#lpptr i").getBoundingClientRect();
    return { up: c.top - t.top, side: Math.abs((c.left + c.right) / 2 - (t.left + t.right) / 2) };
  });
  assert.ok(f.up >= -1 && f.up <= 8, "the frame's top is the circle's, " + f.up);
  assert.ok(f.side < 1.5, "centred on it, " + f.side);
  assert.deepEqual(errors, []);
  await context.close();
});

test("less motion: the strip and its frame are at the new station at once", async () => {
  const { page, context, errors } = await wide({ reducedMotion: "reduce" });
  /* the very next frame has it there, and nothing goes on moving */
  assert.deepEqual(await page.evaluate(() => new Promise((ok) => {
    $("lpfw").click();
    requestAnimationFrame(() => ok([lpW.f, lpW.p, lpW.raf]));
  })), [1, 1, 0]);
  assert.deepEqual(errors, []);
  await context.close();
});

test("the main button rides the station shown: its words only, and a review station's test", async () => {
  const { page, context, errors } = await line();
  await page.click("#lpfw");
  assert.equal(await at(page), "紅樹林");
  await page.click("#start");
  await page.waitForTimeout(500);
  assert.equal(await page.evaluate(() => cur_()), "quiz");
  assert.equal(await page.evaluate(() => cur.c.g), "B1L02");
  assert.equal(await page.evaluate(() => lr), null, "Change ride's own stations are left alone");
  await page.evaluate(() => openDeck("d1"));
  await page.waitForTimeout(300);
  await page.evaluate(() => lpPick(3));
  await page.click("#start");
  await page.waitForTimeout(500);
  assert.notEqual(await page.evaluate(() => cur_()), "dk", "the station test opens");
  assert.deepEqual(errors, []);
  await context.close();
});

test("All stations: every one in its lessons' group; a tap shows its ticket; Escape and back close it", async () => {
  for (const device of ["android", "desktop"]) {
    const { page, context, errors } = await openApp(app, { device });
    await seed(page, { cards, local: { si: "0", ob: "1" } });
    await page.evaluate(() => openDeck("d1"));
    await page.waitForTimeout(400);
    assert.equal(await txt(page, "#lpall"), "All 11");
    await page.click("#lpall");
    await page.waitForSelector("#lpls:not(.hid)");
    await page.waitForTimeout(350);
    assert.equal(await page.locator("#lpls .lpls-r[data-go]").count(), 11);
    assert.match(await txt(page, "#lpls"), /Lessons 1–3 ?0 of 4 stamped/);
    await page.locator("#lpls .lpls-r[data-go]").nth(5).click();
    await page.waitForTimeout(500);
    assert.ok(await page.isHidden("#lpls"));
    assert.equal(await at(page), "復興崗");
    await page.click("#lpall");
    await page.waitForTimeout(400);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(500);
    assert.ok(await page.isHidden("#lpls"), "Escape");
    await page.click("#lpall");
    await page.waitForTimeout(400);
    await page.evaluate(() => appBack());
    await page.waitForTimeout(500);
    assert.ok(await page.isHidden("#lpls"), "back");
    assert.equal(await page.evaluate(() => cur_()), "dk", "and the line page is still there");
    assert.deepEqual(errors, []);
    await context.close();
  }
});

test("Your ticket: ten in Settings and the ⋯ menu, seven of them locked; the pick shows on the line page and is kept", async () => {
  const { page, context, errors } = await line();
  assert.equal(await page.locator("#lptk .lt-hs").count(), 1, "the white High Speed Rail ticket first");
  await page.click("#dmo");
  await page.click("#dtkt");
  await still(page, "#tkp");
  const opt = page.locator("#tkpn [data-k]");
  assert.equal(await opt.count(), 10);
  assert.equal(await page.locator("#tkpn .no .cd-lk").count(), 7, "seven to earn");
  assert.deepEqual(await opt.evaluateAll((bs) => bs.map((b) => b.dataset.k)), ["hs", "tc", "fm", "pf", "tr", "ho", "mt", "zs", "al", "qg"], "the free ones, then from easy to hard");
  assert.equal(await page.locator("#tkpn [aria-pressed=true]").count(), 1);
  /* the box each is drawn in stays put and as big, wide ticket or upright */
  const boxes = () => page.evaluate(() => JSON.stringify([...document.querySelectorAll("#tkpv, #tkpn .cd-mn")].map((e) => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round); })));
  const was = await boxes();
  await opt.nth(1).click();
  assert.equal(await boxes(), was, "nothing moved");
  assert.ok(await page.isVisible("#tkp"), "one press picks and stays open");
  assert.equal(await page.locator("#tkpv .lt-tc").count(), 1, "and shows it large");
  await page.click("#tkok");
  assert.equal(await page.locator("#lptk .lt-tc").count(), 1);
  assert.equal(await page.evaluate(() => localStorage.getItem("lineTk")), "tc");
  await page.evaluate(() => openSettings());
  await page.waitForTimeout(500);
  assert.match(await txt(page, "#sum-tk"), /台鐵|Railway/);
  assert.deepEqual(errors, []);
  await context.close();
});

test("a ticket not earned yet can be looked at, not used, and says what earns it", async () => {
  const { page, context, errors } = await line();
  await page.evaluate(() => {
    ticketCheck({ days: 2, tests: 1, dawn: 4, full: 1, master: 38 });
    openTickets();
  });
  await page.waitForTimeout(350);
  await page.click('#tkpn [data-k="zs"]');
  assert.match(await txt(page, "#tkds"), /To earn it: 10 answers in one morning, 4 to 7 AM \(4 so far\), or 滿分 at 3 stations \(1 so far\)\./);
  assert.equal(await page.locator("#tkpv .lt-x-zs").count(), 1, "shown large");
  assert.equal(await page.evaluate(() => localStorage.getItem("lineTk")), null, "looking isn't picking");
  assert.equal(await page.evaluate(() => document.activeElement.dataset.k), "zs", "still where you were");
  await page.keyboard.press("Enter");
  assert.ok(await page.isVisible("#tkp"), "Enter on a locked one keeps it open");
  await page.evaluate(() => {
    localStorage.setItem("lineTk", "qg");
    LS.set("lineTk", "qg");
  });
  assert.equal(await page.evaluate(() => ticketNow()), "hs", "a pick without its ticket shows the first one");
  assert.deepEqual(errors, []);
  await context.close();
});

test("studying earns tickets from what's already saved, once: days, one early morning, 滿分 seals, tests, mastered words", async () => {
  const day = (n) => new Date(Date.now() - n * 864e5).toLocaleDateString("sv", { timeZone: "Asia/Taipei" });
  const { page, context, errors } = await openApp(app, { device: "android" });
  await seed(page, { cards, logs: [1, 3, 9, 20, 33].map((n) => ({ id: day(n), n: 4, ok: 3 })), local: { si: "0", ob: "1", stampsInit: "1" } });
  await page.waitForFunction(() => ticketHas("pf"));
  const got = () => page.evaluate(() => Object.keys(TICKETS).filter(k => TICKETS[k].need && ticketHas(k)).join());
  assert.equal(await got(), "pf", "five days, not in a row");
  const dawn = (h, n) => page.evaluate(async ([h, n]) => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    d.setHours(h, 0, 0, 0);
    for (let i = 0; i < n; i++) {
      await revPut({ id: h + "-" + i, deck: "x", mode: "h", card: "c" + i, t: +d + i * 1000, g: 3, v: 1, el: 0, iv: 1 });
    }
    tkDawn = null;
    await ticketDawn();
  }, [h, n]);
  await dawn(7, 12);
  await dawn(3, 12);
  await dawn(5, 9);
  assert.equal(await got(), "pf", "only 4 to 7 counts, and nine isn't ten");
  await dawn(6, 1);
  assert.equal(await got(), "pf,zs");
  await page.evaluate(() => {
    const g = stampsGot();
    delete g["ticket:zs"];
    LS.set("stamps", JSON.stringify(g));
    ticketCheck({ dawn: 0, full: 3 });
  });
  assert.equal(await got(), "pf,zs", "or three 滿分 seals");
  await page.evaluate(() => ticketCheck({ days: 100, tests: 1, master: 100 }));
  assert.equal(await got(), "pf,tr,zs,al,qg", "one station test: the card ticket");
  await page.evaluate(() => ticketCheck({ tests: 5, day: 49 }));
  assert.equal(await got(), "pf,tr,mt,zs,al,qg", "49 answers in a day aren't 50");
  await page.evaluate(() => ticketCheck({ day: 50 }));
  assert.equal(await got(), "pf,tr,ho,mt,zs,al,qg");
  await page.evaluate(() => ticketCheck({ days: 0, tests: 0, day: 0, master: 0, full: 0 }));
  assert.equal(await got(), "pf,tr,ho,mt,zs,al,qg", "and they stay");
  /* one of the three that were free on Next, picked then: kept, the others not */
  await page.evaluate(() => {
    LS.set("stamps", "{}");
    LS.set("lineTk", "ho");
    ticketCheck({});
  });
  assert.deepEqual(await page.evaluate(() => [ticketNow(), ticketHas("mt"), ticketHas("tr")]), ["ho", false, false]);
  assert.deepEqual(errors, []);
  await context.close();
});

test("every ticket keeps its text inside, off the other text, with the longest station names on any line", async () => {
  for (const [device, width] of [["android", 360], ["desktop", 1440]]) {
    const { page, context, errors } = await openApp(app, { device });
    await page.setViewportSize({ width, height: 860 });
    await seed(page, { cards, local: { si: "0", ob: "1" } });
    await page.evaluate(() => openDeck("d1"));
    await page.waitForTimeout(400);
    await page.evaluate(() => document.fonts.ready);
    const bad = await page.evaluate(() => {
      const N = [["南港軟體園區", "Nangang Software Park"], ["台北101/世貿", "Taipei 101/World Trade Center"], ["中正紀念堂", "Chiang Kai-shek Memorial Hall"],
        ["體育大學", "National Taiwan Sport University"], ["大安森林公園", "Daan Park"], ["My summer trip words 2027", "Tamsui-Xinyi Line"]];
      const out = [];
      for (const k of Object.keys(TICKETS)) {
        for (const mark of ["", "十五"]) {
          N.forEach(([zh, en], i) => {
            const [a, b] = N[(i + 1) % N.length];
            $("lptk").innerHTML = ticketCanvas(k, { zh, en, code: "BR18", from: { zh: a, en: b }, line: "淡水信義線", no: "第十五課", noEn: "Lesson 15", title: "你在臺灣學多久的中文？",
              sub: "Lesson 15, part 2 of 2", facts: [["15", "課", "Lesson, 2 of 2"], ["148", "單字", "words"], ["12", "部分", "parts"]], fact: "單字 148 個", mark }, innerWidth > 1023);
            const t = $("lptk").querySelector(".lt"), r = t.getBoundingClientRect(), s = r.width / t.offsetWidth;
            const w = document.createTreeWalker(t, NodeFilter.SHOW_TEXT);
            const ink = [];
            while (w.nextNode()) {
              const n = w.currentNode;
              if (!n.textContent.trim() || n.parentElement.closest(".lt-mk,.lt-pf,[aria-hidden]")) continue;
              const g = document.createRange();
              g.selectNodeContents(n);
              const fs = parseFloat(getComputedStyle(n.parentElement).fontSize) * s;
              /* a name cut to two lines keeps its other lines' boxes, though nobody sees them */
              const box = getComputedStyle(n.parentElement).webkitLineClamp !== "none" ? n.parentElement.getBoundingClientRect() : null;
              for (const c of g.getClientRects()) {
                const y = (c.top + c.bottom) / 2;
                if (box && y > box.bottom) continue;
                ink.push({ n, l: c.left, r: c.right, t: y - fs * .4, b: y + fs * .4 });
              }
            }
            const say = (x) => `${k}${mark ? "*" : ""} ${zh}: ${x.n.textContent}`;
            ink.forEach((x, j) => {
              if (x.l < r.left || x.r > r.right + .5 || x.t < r.top || x.b > r.bottom) out.push(say(x) + " outside");
              ink.slice(0, j).forEach(y => {
                if (x.n !== y.n && Math.min(x.r, y.r) - Math.max(x.l, y.l) > 1 && Math.min(x.b, y.b) - Math.max(x.t, y.t) > 1) out.push(say(x) + " over " + y.n.textContent);
              });
            });
          });
        }
      }
      return out;
    });
    assert.deepEqual(bad, [], "at " + width + " wide");
    assert.deepEqual(errors, []);
    await context.close();
  }
});

test("no width cuts text short or scrolls sideways; a wide window's three columns end together", async () => {
  for (const [device, width, height] of [["android", 360, 740], ["android", 412, 839], ["desktop", 1024, 768], ["desktop", 1070, 800], ["desktop", 1366, 800], ["desktop", 1920, 1000]]) {
    const { page, context, errors } = await openApp(app, { device });
    await page.setViewportSize({ width, height });
    await seed(page, { cards, local: { si: "0", ob: "1" } });
    await page.evaluate(() => openDeck("d1"));
    await page.waitForTimeout(500);
    await page.evaluate(() => document.fonts.ready);
    if (await page.isVisible("#lpmo")) {
      await page.click("#lpmo");
    }
    for (const i of [0, 3, 7]) {
      await page.evaluate((i) => lpPick(i), i);
      await page.waitForTimeout(700);
      const r = await page.evaluate(() => ({
        cut: [...document.querySelectorAll("#lp b, #lp small, #start")].filter(e => e.offsetParent && !e.closest("#lptk, #lpwv") && getComputedStyle(e).display !== "inline")
          .filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent),
        side: document.documentElement.scrollWidth > innerWidth,
        foot: innerWidth < 1336 ? [] : [".lp-lft", ".lp-st", ".lp-ft"].map(s => document.querySelector("#lp " + s)?.getBoundingClientRect().bottom),
      }));
      assert.deepEqual(r.cut, [], `nothing cut at ${width}, station ${i + 1}`);
      assert.equal(r.side, false, "no sideways scroll at " + width);
      if (r.foot.length) {
        assert.ok(Math.abs(r.foot[0] - r.foot[1]) < 2, `the ticket and the parts end together at ${width}, station ${i + 1}: ${r.foot}`);
      }
    }
    assert.deepEqual(errors, []);
    await context.close();
  }
});

test("a line of your own with no lessons: no strip, the whole deck's ticket, and its button rides", async () => {
  const { page, context, errors } = await openApp(app, { device: "android" });
  await seed(page, { cards: cards.slice(0, 12).map(({ g, ...c }) => c), name: "My words", local: { si: "0", ob: "1" } });
  await page.evaluate(() => openDeck("d1"));
  await page.waitForTimeout(400);
  assert.ok(await page.isHidden("#lpln"));
  assert.match(await txt(page, "#lptk"), /My words/);
  assert.match(await txt(page, "#start"), /^Learn \d+ words$/);
  await page.click("#start");
  await page.waitForTimeout(500);
  assert.equal(await page.evaluate(() => cur_()), "quiz");
  assert.deepEqual(errors, []);
  await context.close();
});

test("Change ride on a deck of your own: its numbers and what you type; Escape closes it; Depart starts the ride", async () => {
  const { page, context, errors } = await openApp(app, { device: "android" });
  await seed(page, { cards, name: "My words", local: { si: "0", ob: "1" } });
  await page.evaluate(() => openDeck("d1"));
  await page.click("#dcr");
  await page.waitForTimeout(400);
  for (const id of ["#m_h", "#m_p", "#m_e"]) {
    assert.ok(await page.locator("#seg label:has(" + id + ")").isVisible(), id);
  }
  for (const id of ["#nm", "#np", "#nnm", "#nnp", "#rdgo", "#rdrst"]) {
    assert.ok(await page.isVisible(id), id + " in the sheet");
  }
  assert.equal(await page.isVisible("#rdday"), false, "no minutes: there is no lesson to plan");
  assert.equal(await page.isVisible("#rdautor"), false);
  assert.equal(await txt(page, "#rdgo"), "Depart · 30 words");
  await page.click("#np");
  assert.equal(await page.evaluate(() => localStorage.getItem("n@d1")), "25");
  assert.equal(await txt(page, "#rdgo"), "Depart · 35 words");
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

test("Change ride on a book: minutes a day, with what each takes; what is asked and the stations wait under More", async () => {
  const { page, context, errors } = await openApp(app, { device: "android" });
  await seed(page, { cards, local: { si: "0", ob: "1", ask4: "1", mins: "20" } });
  await page.evaluate(() => openDeck("d1"));
  await page.click("#dcr");
  await page.waitForFunction(() => /new words/.test($("rdmin").textContent));
  const rows = () => page.evaluate(() => [...document.querySelectorAll("#rdmin .mn")].map((b) => [...b.querySelectorAll("b,small")].map((x) => x.textContent).join("|") + (b.getAttribute("aria-checked") === "true" ? " on" : "")));
  assert.deepEqual(await rows(), ["10|5 new words|A lesson in 2 to 3 weeks", "20|10 new words|A lesson a week on", "40|20 new words|A lesson in 4 days"]);
  assert.match(await txt(page, "#rdnote"), /^It counts from this ride on\. No review dates move\.$/);
  assert.equal(await page.isVisible("#rdopt"), false);
  assert.equal(await page.isVisible("#rdnum"), false, "no numbers to set");
  await page.click("#rdmin .mn:nth-child(3)");
  await page.waitForFunction(() => LS.get("nn@d1", "") === "20");
  assert.deepEqual(await page.evaluate(() => [LS.get("mins", ""), LS.get("nwcap", ""), $("nn").value]), ["40", "20", "20"]);
  await page.waitForFunction(() => document.querySelector("#rdmin .mn:nth-child(3)").getAttribute("aria-checked") === "true");
  await page.click("#rdmore");
  for (const id of ["#rdautor", "#lf", "#lt", "#lq1", "#lqa"]) {
    assert.ok(await page.isVisible(id), id);
  }
  assert.equal(await page.isVisible("#seg"), false, "the app picks the question");
  await page.click("#rdauto");
  assert.ok(await page.isVisible("#seg"));
  assert.equal(await page.evaluate(() => askOn(deck)), false);
  await page.click("#rdauto");
  assert.equal(await page.evaluate(() => askOn(deck)), true);
  await page.click("#rdgo");
  await page.waitForFunction(() => cur_() === "quiz");
  assert.equal(await page.evaluate(() => sess.ask), true);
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
    OWN_DECKS = true;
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
    OWN_DECKS = true;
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

test("the trickiest words open from the ⋯ menu, once some were missed, in the app's fonts", async () => {
  const { page, context, errors } = await line();
  await page.click("#dmo");
  assert.ok(await page.isHidden("#dtrk"), "none missed yet");
  await seed(page, { cards, prog: { m: { h: { 0: { b: 1, d: 0, s: 3, r: 1, w: 2, t: 1 } } } }, local: { si: "0", ob: "1", mode: "h" } });
  await page.evaluate(() => openDeck("d1"));
  await page.waitForTimeout(400);
  await page.click("#dmo");
  await page.click("#dtrk");
  await page.waitForSelector("#trk:not(.hid)");
  await page.waitForTimeout(350);
  const f = (s) => page.evaluate((s) => getComputedStyle(document.querySelector(s)).fontFamily, s);
  assert.match(await f("#dw .trk-r > b"), /^"?Noto Sans TC/);
  assert.match(await f("#dw .trk-r small"), /^"?Source Sans 3/);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(500);
  assert.ok(await page.isHidden("#trk"));
  assert.deepEqual(errors, []);
  await context.close();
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
    OWN_DECKS = true;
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
    OWN_DECKS = true;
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
