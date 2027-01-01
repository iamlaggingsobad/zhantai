/* The app shell (UI revamp phase 2): the tabs (a bottom bar on a phone, a sidebar on a computer), the first run for
   someone new, banners, the loading screen and the error screen. */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { serveApp, openApp, closeBrowser, fixture, seed, openLinePage } from "./helpers/app.mjs";

let app, cards;
before(async () => {
  app = await serveApp();
  cards = await fixture("cards.json");
});
after(async () => {
  await closeBrowser();
  await app.close();
});

const scr = async (page) => {
  await page.waitForTimeout(250);
  return page.evaluate(() => document.documentElement.dataset.scr);
};
const current = (page) => page.evaluate(() => document.querySelector("#tabs [aria-current]")?.dataset.tab || "");
const back = async (page) => {
  await page.goBack();
  await page.waitForTimeout(300);
};

test("someone new gets the first run: welcome, how much you know, a line, how long a day; back steps back", async () => {
  const { page, context, errors } = await openApp(app);
  await page.waitForTimeout(300);
  assert.equal(await scr(page), "ob");
  assert.equal(await page.isVisible("#tabs"), false, "no tabs on the first run");
  assert.equal(await page.isVisible("#splash"), false, "the loading screen is gone");
  assert.equal(await page.isVisible("#obcode"), false, "no sync code without accounts");
  await page.click("#obgo");
  assert.equal(await page.innerText("#obq2 .ob-top small"), "1 of 2");
  await page.click("#obknow .ob-o:nth-child(2)");
  assert.equal(await page.innerText("#obq2 .ob-top small"), "1 of 4", "someone who knows a little also picks a line and a station");
  await page.click("#obq2n");
  assert.equal(await page.locator("#oblines .ob-o").count(), 6, "six lines");
  assert.equal(await page.locator("#oblines input:checked").inputValue(), "0", "Book 1 picked");
  assert.match(await page.innerText("#oblines .ob-o:nth-child(1)"), /淡水信義線 Book 1\s+New to Chinese\? Start here\s+淡水 → 廣慈\/奉天宮 · 29 stations/);
  await page.click("#oblines .ob-o:nth-child(2)");
  assert.equal(await page.innerText("#ob2n"), "Board 松山新店線");
  await page.click("#ob2n");
  /* where you get on: the first station, or a later one; the ones before are skipped */
  assert.equal(await page.locator("#obonw input:checked").inputValue(), "0", "the first station");
  assert.equal(await page.isVisible("#obons"), false);
  await page.click("#obonw .ob-o:nth-child(2)");
  assert.equal(await page.isVisible("#obons"), true);
  await page.click("#obons .ob-o:nth-child(3)");
  assert.match(await page.innerText("#obons .ob-o:nth-child(1)"), /Skipped/);
  assert.match(await page.innerText("#obons .ob-o:nth-child(3)"), /Start here/);
  assert.match(await page.innerText("#obonn"), /^Get on at \S+$/);
  await page.click("#obonw .ob-o:nth-child(1)");
  await page.click("#obonn");
  assert.equal(await page.locator("#obplan input:checked").inputValue(), "1", "20 minutes picked");
  assert.match(await page.textContent("#obtk .tka"), /單程票 Single.*下一站 Next.*Lesson 綠01.*up to 15.*20min/s, "the line page's ticket");
  assert.equal(await page.locator("#obtk [id], #obtk button").count(), 0, "a picture of it: no second Depart, no ids twice");
  await page.click("#obplan .ob-o:nth-child(3)");
  assert.match(await page.textContent("#obtk"), /up to 30.*40min/s);
  await back(page);
  assert.equal(await page.isVisible("#obon"), true, "back: the step before");
  await back(page);
  assert.equal(await page.isVisible("#ob2"), true);
  await page.click("#obown");
  assert.equal(await scr(page), "trip", "skip: the list of books");
  await page.reload();
  await page.waitForTimeout(400);
  assert.equal(await scr(page), "home", "once is enough");
  assert.deepEqual(errors, []);
  await context.close();
});

test("first run Depart: the book installs, the pace is kept and the first ride starts; a failure can be retried", async () => {
  const { page, context, errors } = await openApp(app, {
    fake: async (route, u) => {
      if (/\/decks\/ACICC_Book1\.apkg/.test(u)) {
        await route.fulfill({ status: 404, body: "" });
        return true;
      }
      return false;
    },
  });
  await page.waitForTimeout(300);
  await page.click("#obgo");
  await page.click("#obknow .ob-o:nth-child(2)");
  await page.click("#obq2n");
  await page.click("#ob2n");
  await page.click("#obonn");
  await page.click("#obplan .ob-o:nth-child(1)");
  await page.click("#obdep");
  await page.waitForFunction(() => /Couldn’t get the book/.test($("obst").textContent), null, { timeout: 15000 });
  assert.equal(await page.textContent("#obdep"), "Try again");
  assert.equal(await page.isVisible("#obskip"), true, "a way out");
  /* the download itself is tested elsewhere (deck-list, preview smoke): here a book arrives at once */
  await page.evaluate((cards) => {
    ghInstall = async (names, opt) => {
      opt.on("Downloading…", 0);
      await dbPut("decks", { id: "d1", name: "ACICC_Book1", cards });
    };
  }, cards);
  await page.click("#obdep");
  await page.waitForFunction(() => document.documentElement.dataset.scr === "quiz", null, { timeout: 10000 });
  assert.equal(await page.evaluate(() => [localStorage.getItem("ob"), localStorage.getItem("mins"), localStorage.getItem("nwcap"), localStorage.getItem("nn")].join()), "1,10,5,5");
  assert.equal(await page.isVisible("#tabs"), false, "no tabs during a ride");
  assert.deepEqual(errors, []);
  await context.close();
});

test("tabs: Home, Trip, Practise, Stamps and Settings; a book is under Trip; back goes to Home", async () => {
  const { page, context, errors } = await openApp(app, { device: "android" });
  await seed(page, { cards, local: { si: "0" } });
  assert.equal(await scr(page), "home");
  assert.equal(await current(page), "home");
  const bar = await page.locator("#tabs").boundingBox();
  const vh = page.viewportSize().height;
  assert.ok(bar.y + bar.height <= vh + 1 && bar.y > vh - 100, "a bar at the bottom of the screen");
  await page.tap("#tbtrip");
  assert.equal(await scr(page), "trip");
  assert.equal(await current(page), "trip");
  await openLinePage(page, "tap");
  assert.equal(await scr(page), "dk");
  assert.equal(await current(page), "trip", "a book's page belongs to Trip");
  await back(page);
  assert.equal(await scr(page), "trip", "back from a book: Trip");
  await back(page);
  assert.equal(await scr(page), "home", "back from Trip, whose card went when its page opened: Home");
  await page.tap("#tbprac");
  assert.equal(await scr(page), "prac");
  assert.equal(await current(page), "prac");
  await back(page);
  assert.equal(await scr(page), "home", "back from Practise: Home");
  await page.tap("#tbbook");
  assert.equal(await scr(page), "book");
  assert.equal(await page.isVisible("#bb"), false, "a tab has no back arrow");
  await page.tap("#tbset");
  await page.waitForTimeout(300);
  assert.equal(await page.isVisible("#set"), true, "Settings opens");
  await page.click("#setx");
  await page.waitForTimeout(300);
  /* the ride's book is one tap from Home (its lesson), its side trips two */
  await page.tap("#tbhome");
  await page.tap("#tkln");
  assert.equal(await scr(page), "dk");
  assert.deepEqual(errors, []);
  await context.close();
});

test("computer: the tabs are a sidebar beside the screen", async () => {
  const { page, context, errors } = await openApp(app, { device: "desktop" });
  await seed(page, { cards });
  const nav = await page.locator("#tabs").boundingBox();
  const main = await page.locator("#home").boundingBox();
  assert.ok(nav.x === 0 && nav.height >= 700 && nav.width < 300, "a full-height column on the left: " + JSON.stringify(nav));
  assert.ok(main.x >= nav.width, "the screen sits beside it");
  assert.equal(await page.isVisible(".tb-brand"), true, "the logo on top");
  assert.deepEqual(errors, []);
  await context.close();
});

test("banners: offline, sync failed and update ready say what to do; hidden during a ride", async () => {
  const { page, context, errors } = await openApp(app);
  await seed(page, { cards, local: { si: "0" } });
  await context.setOffline(true);
  await page.waitForSelector('#bnr [data-b="off"]');
  assert.match(await page.textContent("#bnr"), /You’re offline/);
  await context.setOffline(false);
  await page.waitForSelector('#bnr [data-b="off"]', { state: "detached" });
  await page.evaluate(() => banner("t", "bad", "Couldn’t sync", "Safe here.", { label: "Try again", fn: () => (window.tried = (window.tried || 0) + 1) }));
  await page.evaluate(() => banner("t", "bad", "Couldn’t sync", "Safe here, still.", { label: "Try again", fn: () => (window.tried = (window.tried || 0) + 1) }));
  assert.equal(await page.locator("#bnr .bn").count(), 1, "the same banner is updated, not repeated");
  await page.click("#bnr .bn-a");
  const n = await page.evaluate(() => window.tried);
  assert.equal(n, 1);
  await page.evaluate(() => openDeck("d1").then(() => start()));
  await page.waitForTimeout(400);
  assert.equal(await page.isVisible("#bnr"), false, "not during a ride");
  assert.deepEqual(errors, []);
  await context.close();
});

test("error screen: Reload and Back to Home", async () => {
  const { page, context, errors } = await openApp(app);
  await seed(page, { cards });
  await page.evaluate(() => crash());
  assert.equal(await scr(page), "crash");
  assert.equal(await page.isVisible("#tabs"), false);
  assert.match(await page.textContent("#crash"), /The train stopped/);
  await page.click("#crh");
  await page.waitForTimeout(300);
  assert.equal(await scr(page), "home");
  assert.deepEqual(errors, []);
  await context.close();
});

test("Home: Depart is on screen above the tabs on a small phone; on a computer your card is left of the ride", async () => {
  const { page, context, errors } = await openApp(app, { viewport: { width: 360, height: 560 } });
  await seed(page, { cards, local: { si: "0", ob: "1" } });
  const box = (q) => page.locator(q).boundingBox();
  await page.waitForSelector("#allbtn:not(.hid)");
  const [b, t] = [await box("#allbtn"), await box("#tabs")];
  assert.ok(b.y >= 0 && b.y + b.height <= t.y, "Depart clear of the tabs: " + JSON.stringify([b, t]));
  await page.setViewportSize({ width: 1280, height: 800 });
  const [c, r] = [await box("#idc"), await box(".td-r")];
  assert.ok(c.width >= 340, "the card's width: " + c.width);
  assert.ok(r.x >= c.x + c.width + 24 && Math.abs(r.y - c.y) < 2, "side by side: " + JSON.stringify([c, r]));
  assert.deepEqual(errors, []);
  await context.close();
});

test("Home on a computer: Where you are shows your line alone and moves, zooms and opens a station in place", async () => {
  const { page, context, errors } = await openApp(app, { device: "desktop" });
  await seed(page, { cards, local: { si: "0", ob: "1" } });
  await page.waitForSelector("#tdmpb svg .mm-st");
  const lines = await page.evaluate(() => [...new Set([...document.querySelectorAll("#tdmpb [data-line]")].map((e) => e.dataset.line))]);
  assert.equal(lines.length, 1, "only the line you ride: " + lines);
  const vb = () => page.evaluate(() => $("tdmpb").querySelector("svg").getAttribute("viewBox").split(" ").map(Number));
  const v0 = await vb();
  await page.click('#tdmpb [data-z="1"]');
  // + glides in, about a quarter of a second
  await page.waitForTimeout(400);
  const v1 = await vb();
  assert.ok(v1[2] < v0[2], "+ zooms in: " + v0 + " → " + v1);
  const box = await page.locator("#tdmpb").boundingBox();
  await page.mouse.move(box.x + 60, box.y + 60);
  await page.mouse.down();
  await page.mouse.move(box.x + 100, box.y + 90, { steps: 5 });
  await page.mouse.up();
  const v2 = await vb();
  assert.ok(v2[0] !== v1[0] || v2[1] !== v1[1], "a drag moves it");
  assert.equal(await page.evaluate(() => document.documentElement.dataset.scr), "home", "and stays on Home");
  await page.click('#tdmpb [data-z="0"]');
  // the click lands on the station's lifted plate, drawn over its tap area, as a person's would
  await page.locator("#tdmpb .mm-st:has(.mm-pl.here) .mm-tap").click({ force: true });
  await page.waitForSelector("#tdmpb .wh-c:not(.hid)");
  assert.match(await page.innerText("#tdmpb .wh-c"), /Lesson 1 · next/);
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await page.isVisible("#tdmp"), false, "not on a phone");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.click("#tdmpb .wh-c .lnk");
  await page.waitForTimeout(500);
  assert.equal(await page.evaluate(() => document.documentElement.dataset.scr), "trip", "Open in Trip");
  assert.ok(await page.isVisible("#tpan"), "with the station open in its line's panel");
  assert.deepEqual(errors, []);
  await context.close();
});

test("on a computer, Home's welcome for someone with no book sits in the middle of the screen", async () => {
  const { page, context, errors } = await openApp(app, { viewport: { width: 1280, height: 800 } });
  await page.evaluate(() => localStorage.setItem("ob", "1"));
  await page.reload();
  await page.waitForSelector("#today .empty");
  const [td, em] = await page.evaluate(() => ["#td", "#today .empty"].map((s) => document.querySelector(s).getBoundingClientRect()).map((r) => r.left + r.width / 2));
  assert.ok(Math.abs(td - em) < 4, `welcome centred under Home (${em} vs ${td})`);
  assert.deepEqual(errors, []);
  await context.close();
});

test("Stamps with no stamp yet: no 0-of-N count over the empty book, and its button is a pill like Home's", async () => {
  const { page, context, errors } = await openApp(app, { viewport: { width: 1280, height: 800 } });
  await page.evaluate(() => localStorage.setItem("ob", "1"));
  await page.reload();
  await page.click("#tbbook");
  await page.waitForSelector("#bkgo");
  assert.equal(await page.isVisible("#bkn"), false, "no count");
  const [go, choose] = await page.evaluate(() => ["#bkgo", "#emptt"].map((s) => document.querySelector(s).getBoundingClientRect().width));
  assert.ok(go < 260, `the button hugs its label (${go}px, Home's is ${choose}px)`);
  assert.deepEqual(errors, []);
  await context.close();
});

test("back on a phone closes Edit card, Change cover, Sign and the sync code first; the screen behind stays", async () => {
  const { page, context, errors } = await openApp(app, { device: "android" });
  await seed(page, { cards, local: { si: "0" } });
  const shuts = async (id, open, on) => {
    await page.evaluate(open);
    await page.waitForSelector("#" + id + ":not(.hid)");
    await back(page);
    assert.ok(await page.isHidden("#" + id), id + " closed");
    assert.equal(await scr(page), on, id + ": still on " + on);
    assert.ok(await page.isHidden("#toast"), id + ": no “Press back again to exit”");
  };
  await shuts("cddlg", () => openCardEd(), "home");
  await page.evaluate(() => openBook());
  await page.waitForTimeout(300);
  await shuts("cvdlg", () => openCovers(), "book");
  await shuts("sgdlg", () => openSign(), "book");
  await shuts("cdlg", () => codeDlg(), "book");
  assert.deepEqual(errors, []);
  await context.close();
});

test("computer: Escape goes back from a line's page, Add a deck, a drill and the line's stamps; what is open over it closes first", async () => {
  const { page, context, errors } = await openApp(app, { device: "desktop" });
  await seed(page, { cards, local: { si: "0" } });
  const esc = async () => {
    await page.keyboard.press("Escape");
    await page.waitForTimeout(350);
    return scr(page);
  };
  await page.evaluate(() => openDeck("d1"));
  await page.waitForTimeout(300);
  await page.click("#dmo");
  assert.equal(await esc(), "dk", "the ⋯ menu first");
  assert.ok(await page.isHidden("#dmenu"));
  await page.click("#dcr");
  await page.waitForTimeout(100);
  assert.equal(await esc(), "dk", "then Change ride");
  assert.ok(await page.isHidden("#ride"));
  await page.click("#lstb");
  assert.equal(await scr(page), "book");
  assert.equal(await esc(), "dk", "the line's stamps: back to the line");
  assert.equal(await esc(), "trip");
  assert.equal(await esc(), "trip", "a tab stays");
  await page.evaluate(() => $("new").click());
  await page.waitForTimeout(100);
  await page.evaluate(() => document.activeElement.blur());
  assert.equal(await esc(), "trip", "Add a deck");
  await page.evaluate(async () => {
    await openDeck("d1");
    await finishSession({ right: 1, total: 1 });
  });
  assert.equal(await esc(), "dk", "a session's end");
  assert.deepEqual(errors, []);
  await context.close();
});

test("a screen is where you left it after a drill, the line's stamps or the lesson pages, and a redraw doesn't move it", async () => {
  const { page, context, errors } = await openApp(app, { device: "android" });
  await seed(page, { cards, local: { si: "0" } });
  await page.evaluate(() => openDeck("d1"));
  await page.waitForTimeout(300);
  // room to scroll on any screen size
  await page.evaluate(() => {
    $("dk").style.minHeight = $("home").style.minHeight = "3000px";
  });
  const at = () => page.evaluate(() => Math.round(scrollY));
  await page.evaluate(() => scrollTo(0, 400));
  await page.evaluate(() => openBook("d1"));
  await page.waitForTimeout(300);
  assert.equal(await at(), 0, "another screen starts at the top");
  await page.click("#bb");
  await page.waitForTimeout(400);
  assert.equal(await at(), 400, "back from the stamps");
  await page.evaluate(() => openDeck("d1"));
  await page.waitForTimeout(300);
  assert.equal(await at(), 400, "drawn again in place, as after a sync");
  await page.evaluate(async () => {
    show_("ls");
    ls.from = "dk";
    closeLesson();
  });
  await page.waitForTimeout(200);
  assert.equal(await at(), 400, "back from a lesson");
  await page.tap("#tbhome");
  await page.waitForTimeout(400);
  assert.equal(await at(), 0, "a tab opens at the top");
  await page.evaluate(() => scrollTo(0, 300));
  await page.evaluate(() => redraw());
  await page.waitForTimeout(400);
  assert.equal(await at(), 300, "Home drawn again in place");
  assert.deepEqual(errors, []);
  await context.close();
});
