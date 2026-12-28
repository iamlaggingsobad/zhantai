/* Settings, tone colours and zhuyin, and backup files. */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { serveApp, openApp, closeBrowser, fixture, seed, startSession } from "./helpers/app.mjs";

let app, cards;
before(async () => {
  app = await serveApp();
  cards = await fixture("cards.json");
});
after(async () => {
  await closeBrowser();
  await app.close();
});

test("closing Settings without changes doesn't redraw the home screen", async () => {
  const { page, errors } = await openApp(app);
  await seed(page, { cards });
  await page.evaluate(() => {
    window.__homeCalls = 0;
    const real = home;
    window.home = async (...a) => {
      window.__homeCalls++;
      return real(...a);
    };
  });
  await page.evaluate(() => openSettings());
  await page.waitForTimeout(300);
  await page.evaluate(() => closeSettings());
  await page.waitForTimeout(400);
  assert.equal(await page.evaluate(() => __homeCalls), 0);

  await page.evaluate(() => openSettings());
  await page.waitForTimeout(300);
  await page.click("#sgp"); // daily goal +
  await page.evaluate(() => closeSettings());
  await page.waitForTimeout(400);
  assert.equal(await page.evaluate(() => __homeCalls), 1, "a change redraws once");
  /* "calm" (no entrance animations) goes once the redraw ends; a slow machine can take longer than the wait above */
  await page.waitForFunction(() => !document.documentElement.classList.contains("calm"), null, { timeout: 5000 });
  assert.deepEqual(errors, []);
});

test("tone colours and zhuyin: pinyin gets per-tone classes; zhuyin mode spells it in bopomofo", async () => {
  const { page, errors } = await openApp(app);
  await seed(page, { cards, local: { si: "0", tc: "p", py: "z" } });
  await startSession(page, "e");
  const rt = await page.evaluate(() => [...document.querySelectorAll("#qp rt")].map((r) => [r.className, r.textContent]));
  assert.ok(rt.length > 0, "pinyin over the hanzi");
  assert.ok(rt.every(([c]) => /\btn[1-5]\b/.test(c)), "every syllable has a tone class");
  assert.ok(rt.every(([, t]) => /[ㄅ-ㄯ]/.test(t)), "zhuyin shown");
  assert.equal(await page.evaluate(() => document.documentElement.dataset.tc), "p");
  assert.deepEqual(errors, []);
});

test("recall target: 90% by default, steps by 1 within 80–95%, with its hint; dimmed for the Simple scheduler", async () => {
  const { page, errors } = await openApp(app);
  await seed(page, { cards });
  await page.evaluate(() => { openSettings("plan"); $("sadv").open = true; });
  await page.waitForTimeout(300);
  assert.equal(await page.innerText("#rtv"), "90%");
  assert.match(await page.innerText("#rtn"), /about 90% of words.*fewer reviews but more forgetting/);
  assert.ok(await page.isVisible("#rtn"), "the hint is shown, not hidden like the others");
  await page.click("#rtp");
  assert.equal(await page.innerText("#rtv"), "91%");
  assert.equal(await page.evaluate(() => [localStorage.getItem("ret"), fsrsRet()].join()), "91,0.91");
  assert.ok(+(await page.evaluate(() => localStorage.getItem("retT"))) > 0, "remembers when it was set");
  for (let i = 0; i < 10; i++) {
    await page.click("#rtp", { force: true });
  }
  assert.equal(await page.innerText("#rtv"), "95%");
  assert.equal(await page.isDisabled("#rtp"), true);
  for (let i = 0; i < 20; i++) {
    await page.click("#rtm", { force: true });
  }
  assert.equal(await page.innerText("#rtv"), "80%");
  assert.equal(await page.isDisabled("#rtm"), true);
  assert.match(await page.innerText("#rtn"), /about 80% of words/);

  assert.equal(await page.evaluate(() => $("rtrow").classList.contains("off")), false);
  await page.click('#scseg input[value="simple"]', { force: true });
  assert.equal(await page.evaluate(() => $("rtrow").classList.contains("off")), true, "only FSRS uses it");
  /* dimmed means it can't be changed */
  assert.deepEqual([await page.isDisabled("#rtm"), await page.isDisabled("#rtp")], [true, true]);
  await page.click("#rtp", { force: true });
  assert.equal(await page.innerText("#rtv"), "80%", "unchanged while dimmed");
  await page.click('#scseg input[value="fsrs"]', { force: true });
  assert.deepEqual([await page.isDisabled("#rtm"), await page.isDisabled("#rtp")], [true, false], "back to FSRS: only the limit holds");
  assert.deepEqual(errors, []);
});

test("New words a day can't be changed while Learn new words is off", async () => {
  const { page, errors } = await openApp(app);
  await seed(page, { cards });
  await page.evaluate(() => { openSettings("plan"); $("sadv").open = true; });
  await page.waitForTimeout(300);
  assert.deepEqual([await page.isDisabled("#nwm"), await page.isDisabled("#nwp")], [false, false]);
  await page.click("#ln", { force: true });
  assert.equal(await page.evaluate(() => $("nwrow").classList.contains("off")), true);
  assert.deepEqual([await page.isDisabled("#nwm"), await page.isDisabled("#nwp")], [true, true]);
  const before = await page.innerText("#nwv");
  await page.click("#nwp", { force: true });
  assert.equal(await page.innerText("#nwv"), before, "unchanged while dimmed");
  await page.click("#ln", { force: true });
  assert.deepEqual([await page.isDisabled("#nwm"), await page.isDisabled("#nwp")], [false, false]);
  assert.deepEqual(errors, []);
});

test("a backup carries the recall target; restoring keeps whichever was chosen last", async () => {
  const a = await openApp(app);
  await seed(a.page, { cards, local: { ret: "85", retT: "2000" } });
  await a.page.evaluate(() => openSettings("sync"));
  const [download] = await Promise.all([a.page.waitForEvent("download"), a.page.click("#exp")]);
  const path = await download.path();
  const saved = JSON.parse(await readFile(path, "utf8"));
  assert.equal(saved.ret, 85);
  assert.equal(saved.retT, 2000);

  const restore = async (local) => {
    const b = await openApp(app);
    await seed(b.page, { cards, local });
    await b.page.evaluate(() => openSettings());
    await b.page.setInputFiles("#imf", path);
    await b.page.waitForTimeout(400);
    await b.page.click("#dlgo");
    await b.page.waitForTimeout(600);
    assert.deepEqual(b.errors, []);
    return b.page;
  };
  // never set on this device: the file's 85% is taken and shown
  const b = await restore({});
  assert.equal(await b.evaluate(() => localStorage.getItem("ret")), "85");
  assert.equal(await b.innerText("#rtv"), "85%");
  // chosen here after the backup was made: this device's 93% stays
  const c = await restore({ ret: "93", retT: "3000" });
  assert.equal(await c.evaluate(() => localStorage.getItem("ret")), "93");

  // a crafted file can't set it outside 80–95%
  const d = await openApp(app);
  await seed(d.page, { cards });
  await d.page.evaluate(() => openSettings());
  const file = { v: 3, t: Date.now(), decks: [], log: [], ret: 50, retT: 9e12 };
  await d.page.setInputFiles("#imf", { name: "crafted.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(file)) });
  await d.page.waitForTimeout(400);
  if (await d.page.isVisible("#dlgo")) {
    await d.page.click("#dlgo");
    await d.page.waitForTimeout(600);
  }
  assert.equal(await d.page.evaluate(() => localStorage.getItem("ret")), null);
  assert.deepEqual([...a.errors, ...d.errors], []);
});

test("a backup whose recall target time is in the future never outranks a choice made here", async () => {
  const file = { v: 3, t: Date.now(), decks: [], log: [], ret: 85, retT: Date.now() + 365 * 86400000 };
  /* this device chose its own: the file's can't be compared, so it is left alone */
  const o = await openApp(app);
  await seed(o.page, { cards, local: { ret: "92", retT: "1000" } });
  await o.page.evaluate(() => openSettings());
  await o.page.setInputFiles("#imf", { name: "ahead.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(file)) });
  await o.page.waitForTimeout(400);
  if (await o.page.isVisible("#dlgo")) {
    await o.page.click("#dlgo");
    await o.page.waitForTimeout(600);
  }
  assert.equal(await o.page.evaluate(() => localStorage.getItem("ret")), "92");

  /* this device never chose: the file's is taken, as chosen now, and a later choice here still wins */
  const { page, errors } = await openApp(app);
  await seed(page, { cards });
  await page.evaluate(() => openSettings());
  const restore = async () => {
    await page.setInputFiles("#imf", { name: "ahead.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(file)) });
    await page.waitForTimeout(400);
    if (await page.isVisible("#dlgo")) {
      await page.click("#dlgo");
      await page.waitForTimeout(600);
    }
  };
  await restore();
  assert.equal(await page.evaluate(() => localStorage.getItem("ret")), "85", "nothing chosen here: taken");
  assert.ok(+(await page.evaluate(() => localStorage.getItem("retT"))) <= Date.now(), "its time is never in the future");
  await page.evaluate(() => { openSettings("plan"); $("sadv").open = true; });
  await page.waitForTimeout(300);
  await page.click("#rtp");
  assert.equal(await page.evaluate(() => localStorage.getItem("ret")), "86");
  await page.waitForTimeout(20);
  await restore();
  assert.equal(await page.evaluate(() => localStorage.getItem("ret")), "86", "the choice made after it stays");
  assert.deepEqual([...o.errors, ...errors], []);
});

test("a backup file saves, and restores on another device", async () => {
  const progress = { m: { h: Object.fromEntries([...Array(12).keys()].map((i) => [i, { b: 2, d: 9e12, s: 2, r: 2, w: 0, t: 1_796_300_000_000 + i }])) } };
  const a = await openApp(app);
  await seed(a.page, { cards, prog: progress });
  await a.page.evaluate(() => openSettings("sync"));
  const [download] = await Promise.all([a.page.waitForEvent("download"), a.page.click("#exp")]);
  /* WebKit on Linux turns the spaces of a download's name into underscores */
  assert.match(download.suggestedFilename(), /^Zhantai[ _]backup[ _]\d{4}-\d{2}-\d{2}\.json$/);
  const path = await download.path();
  const saved = JSON.parse(await readFile(path, "utf8"));
  assert.equal(saved.decks.length, 1);
  assert.match(await a.page.innerText("#bks"), /12 words studied/);

  const b = await openApp(app);
  await seed(b.page, { cards });
  await b.page.evaluate(() => openSettings());
  await b.page.setInputFiles("#imf", path);
  await b.page.waitForTimeout(400);
  assert.match(await b.page.innerText("#dlgb"), /1 book, 12 words studied/);
  await b.page.click("#dlgo");
  await b.page.waitForTimeout(600);
  assert.match(await b.page.innerText("#bks"), /Restored: 12 words updated/);
  assert.equal(await b.page.evaluate(() => dbGet("prog", "d1").then((p) => Object.keys(p.m.h).length)), 12);

  await b.page.setInputFiles("#imf", { name: "notes.json", mimeType: "application/json", buffer: Buffer.from('{"hello":1}') });
  await b.page.waitForTimeout(300);
  assert.match(await b.page.innerText("#bks"), /isn’t a Zhàntái backup/);
  assert.deepEqual([...a.errors, ...b.errors], []);
});

test("lesson tags can't carry HTML: from a crafted backup file, or already in a saved deck", async () => {
  const bad = '"><img src=x onerror="window.__xss=1">';
  const tagged = cards.slice(0, 6).map((k, i) => ({ ...k, g: i < 2 ? bad : i < 4 ? "B1L01" : "B1L02" }));

  // a deck saved before the fix: the tags are shown as text, never run
  const a = await openApp(app);
  await seed(a.page, { cards: tagged });
  await a.page.evaluate(() => openDeck("d1"));
  await a.page.waitForTimeout(400);
  assert.equal(await a.page.evaluate(() => window.__xss), undefined);
  assert.equal(await a.page.evaluate(() => document.querySelectorAll("#lf img, #lt img").length), 0);
  assert.ok(await a.page.evaluate((b) => [...$("lf").options].some((o) => o.value === b), bad), "shown as plain text");

  // restoring a crafted backup keeps only real lesson tags
  const b = await openApp(app);
  await seed(b.page, { cards });
  const file = { v: 3, t: Date.now(), decks: [{ name: "Crafted", src: "Crafted", n: tagged.length, cards: tagged }], log: [] };
  await b.page.evaluate(() => openSettings());
  await b.page.setInputFiles("#imf", { name: "crafted.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(file)) });
  await b.page.waitForTimeout(400);
  await b.page.click("#dlgo");
  await b.page.waitForTimeout(600);
  const tags = await b.page.evaluate(() => dbAll("decks").then((ds) => ds.find((d) => d.name === "Crafted").cards.map((k) => k.g)));
  assert.deepEqual(tags, ["", "", "B1L01", "B1L01", "B1L02", "B1L02"]);
  assert.deepEqual([...a.errors, ...b.errors], []);
});

test("B14: turning off the word's audio in Settings stays off after a reload", async () => {
  const { page, errors } = await openApp(app);
  await seed(page, { cards });
  await page.evaluate(() => openSettings("snd"));
  await page.waitForTimeout(300);
  assert.equal(await page.isChecked("#ap"), true, "on by default");
  await page.click("label:has(#ap)");
  assert.equal(await page.isChecked("#ap"), false);
  await page.evaluate(() => closeSettings());
  await page.reload();
  await page.waitForFunction(() => typeof home === "function");
  await page.waitForTimeout(300);
  assert.equal(await page.isChecked("#ap"), false, "still off before any book is opened");
  await page.evaluate(() => openSettings());
  await page.waitForTimeout(300);
  assert.equal(await page.isChecked("#ap"), false, "Settings shows it off");
  for (const id of ["rf", "sx"]) {
    await page.evaluate((i) => {
      $(i).checked = false;
      $(i).dispatchEvent(new Event("change", { bubbles: true }));
    }, id);
    assert.equal(await page.evaluate((i) => localStorage.getItem(i), id), "0", id + " saved on change");
  }
  assert.deepEqual(errors, []);
});

test("B16: on a narrow phone a long toast is centered and stays on screen", async () => {
  const { page, errors } = await openApp(app, { viewport: { width: 360, height: 740 } });
  await seed(page, { cards });
  await page.evaluate(() => toast("No more new words in Lesson 12. On to Lesson 13, with a few more words to make it long.", 5000));
  await page.waitForTimeout(500);
  const b = await page.locator("#toast").boundingBox();
  assert.ok(b.x >= 0 && b.x + b.width <= 360, `inside the screen: ${b.x}..${b.x + b.width}`);
  assert.ok(Math.abs(b.x + b.width / 2 - 180) <= 2, "centered");
  await page.evaluate(() => toast("Saved", 5000));
  await page.waitForTimeout(500);
  const s = await page.locator("#toast").boundingBox();
  assert.ok(Math.abs(s.x + s.width / 2 - 180) <= 2, "a short one is centered too");
  assert.ok(s.width < 200, "a short one stays small");
  assert.deepEqual(errors, []);
});

test("B17/B19: the phone's bars follow the theme from the first paint, and the manifest has dark colours", async () => {
  const meta = (page) => page.evaluate(() => [...document.querySelectorAll("meta[name=theme-color]")].map((m) => m.content).join());
  // notes the bar colour when the first app script arrives, i.e. what the inline start script set
  const init = () => {
    new MutationObserver((ms) => {
      for (const m of ms) {
        for (const n of m.addedNodes) {
          if (n.tagName === "SCRIPT" && n.src && window.__tc0 === undefined) {
            window.__tc0 = document.querySelector("meta[name=theme-color]").content;
          }
        }
      }
    }).observe(document, { childList: true, subtree: true });
  };
  const dark = await openApp(app, { colorScheme: "dark", init });
  assert.equal(await dark.page.evaluate(() => window.__tc0), "#131412", "dark at first paint with system dark");
  assert.equal(await meta(dark.page), "#131412");
  await dark.page.emulateMedia({ colorScheme: "light" });
  await dark.page.waitForTimeout(100);
  assert.equal(await meta(dark.page), "#f6f4ee", "follows a system switch while open");
  await dark.page.evaluate(() => localStorage.setItem("theme", "dark"));
  /* WebKit reports the list of books cut short by a reload as an error: let it finish first (as seed() does) */
  await dark.page.waitForLoadState("networkidle");
  await dark.page.reload();
  await dark.page.waitForFunction(() => typeof home === "function");
  assert.equal(await dark.page.evaluate(() => window.__tc0), "#131412", "the saved theme wins over the system");
  assert.deepEqual(dark.errors, []);
  const m = JSON.parse(await readFile(new URL("../manifest.json", import.meta.url), "utf8"));
  assert.equal(m.color_scheme_dark.background_color, "#131412");
  assert.equal(m.color_scheme_dark.theme_color, "#131412");
});

/* the streak in Home's header: a flame filled by today's share of the goal, the goal itself in a small card on a tap */
test("Home's streak flame opens the daily goal in a small card", async () => {
  const { page, errors } = await openApp(app, { viewport: { width: 360, height: 760 } });
  await seed(page, { cards });
  await page.waitForSelector("#gset:not(.hid)");
  assert.equal(await page.isVisible("#gpop"), false, "the goal stays out of the header");
  assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector(".tdf")).getPropertyValue("--p").trim()), "0%");
  // outline until the goal is reached, then the flame fills in gold (header icons C)
  const fill = () => page.evaluate(() => getComputedStyle(document.querySelector(".tdf .i+.i")).fill);
  assert.equal(await fill(), "none", "an outline while the goal is open");
  await page.evaluate(() => $("gset").classList.add("full"));
  assert.notEqual(await fill(), "none", "filled once the goal is reached");
  await page.evaluate(() => $("gset").classList.remove("full"));
  await page.click("#gset");
  assert.equal(await page.isVisible("#gpop"), true, "a tap shows the goal");
  assert.match(await page.textContent("#gpop"), /0 \/ 20 answers/);
  const r = await page.evaluate(() => document.querySelector("#gpop").getBoundingClientRect().toJSON());
  assert.ok(r.left >= 0 && r.right <= 360, "the card stays on screen: " + JSON.stringify(r));
  await page.mouse.click(4, 4);
  assert.equal(await page.isVisible("#gpop"), false, "a tap elsewhere closes it");
  await page.click("#gset");
  await page.click("#gchg");
  assert.equal(await page.isVisible("#gpop"), false);
  await page.keyboard.press("Escape");
  assert.deepEqual(errors, []);
});

/* sync at a glance: a cloud in Home's header, clear of the streak and goal, its words on hover, a tap opens Settings */
test("Home's header shows a sync cloud that opens Settings", async () => {
  const { page, errors } = await openApp(app, { viewport: { width: 360, height: 760 } });
  await seed(page, { cards });
  await page.waitForSelector("#syc:not(.hid)");
  assert.match(await page.getAttribute("#syc", "title"), /only saved in this browser/);
  assert.equal(await page.evaluate(() => $("syc").classList.contains("warn")), false, "a new learner isn't warned yet");
  const [s, c] = await page.evaluate(() => [".tdh-s", "#syc"].map((q) => document.querySelector(q).getBoundingClientRect()).map((r) => ({ left: r.left, right: r.right })));
  assert.ok(c.left >= s.right - 0.5 && c.right <= 360, "the cloud sits clear of the goal, on screen: " + JSON.stringify([s, c]));
  await page.click("#syc");
  await page.waitForTimeout(400);
  assert.equal(await page.isVisible("#set"), true, "Settings opens");
  assert.deepEqual(errors, []);
});

test("a backup carries lesson progress and the card's picks, never the photo; an old or crafted file changes neither", async () => {
  const a = await openApp(app);
  await seed(a.page, { cards, local: { lsOk: '{"b1.l01.t1":1}', lsFin: '{"B1L01":1}', lsAt: '{"B1L01":3}', idName: "Me", idPic: "giraffe", idStamp: "R28", idPhoto: "data:image/jpeg;base64,QUJD", pickT: '{"idName":2000,"idPic":2000,"idStamp":2000,"at:B1L01":2000}' } });
  const file = await a.page.evaluate(() => buildExport().then((x) => JSON.stringify(x)));
  assert.doesNotMatch(file, /QUJD|idPhoto/);

  const b = await openApp(app);
  await seed(b.page, { cards, local: { lsOk: '{"b1.l01.v1":1}', idName: "Newer", pickT: '{"idName":3000}' } });
  const restore = (f) => b.page.evaluate((x) => importProgress(JSON.parse(x)), f);
  const now = () => b.page.evaluate(() => [Object.keys(lsMap("lsOk")).sort(), { ...lsMap("lsFin") }, { ...lsMap("lsAt") }, LS.get("idName", ""), LS.get("idStamp", ""), LS.get("idCard", ""), LS.get("idPic", "")]);
  const want = [["b1.l01.t1", "b1.l01.v1"], { B1L01: 1 }, { B1L01: 3 }, "Newer", "R28", "", "giraffe"];
  await restore(file);
  assert.deepEqual(await now(), want, "done marks add up, the newer name stays");
  await restore('{"v":3,"decks":[]}');
  await restore('{"v":3,"decks":[],"lessons":{"ok":["__proto__","<img>",5],"fin":"x"},"picks":{"idCard":["constructor",9000],"idPic":["not-a-picture",9000],"idStamp":["<b>",9000],"idPhoto":["x",9000],"idName":[7]}}');
  assert.deepEqual(await now(), want);
  assert.equal(await b.page.evaluate(() => LS.get("idPhoto", "")), "");
  assert.deepEqual([...a.errors, ...b.errors], []);
});
