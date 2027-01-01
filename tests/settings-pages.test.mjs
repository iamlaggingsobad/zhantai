/* Settings as pages (groups of 2026-12-28): the first page with the account card and its groups of rows, every setting still
   there in at most two taps, back steps one page, a computer shows the list beside its page, and the use-a-sync-code page
   checks as you type. */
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

/* every setting, by the page it lives on: none may go missing when the pages change */
const PAGES = {
  main: ["thseg", "sfx", "idrow", "cvrow", "tkrow"],
  plan: ["ln", "nwm", "nwp", "rf", "nmseg", "scseg", "rtm", "rtp", "obagain"],
  card: ["rkseg", "pk", "sx", "sb", "aa", "dr", "si", "fci", "wr"],
  py: ["pyseg", "rb"],
  acc: ["cxauto", "cxg"],
  tone: ["tcseg", "txg"],
  win: ["wnon", "wntseg", "wnwseg"],
  snd: ["sfxv", "sfxt", "ap", "mtseg"],
  guide: ["gdl", "gdtour", "gdtips"],
  help: ["setv", "setupd", "wnl"],
  sync: ["exp", "imb", "mrg"],
};
/* the settings kept on the device, and the switch each is read into: renaming a label must never lose a saved choice */
const SAVED = { ln: "0", rf: "0", si: "0", fci: "1", aa: "0", pk: "1", wr: "1", dr: "1", sb: "0", sx: "0", rb: "0", ap: "0", sfx: "0", sfxt: "0" };

test("the first page, then every group's page one tap away, each setting visible there; back and Esc step back", async () => {
  const { page, context, errors } = await openApp(app, { device: "android" });
  await seed(page, { cards, local: { ob: "1", nwcap: "10" } });
  assert.match(await page.innerText(".tdh-t"), /^Home\s*首頁$/, "Home 首頁 heads Home on a phone, like the other tabs");
  await page.tap("#tbset");
  await page.waitForTimeout(400);
  assert.equal(await page.textContent("#sett"), "Settings");
  assert.equal(await page.isVisible("#sp-main .logo-s"), false, "no logo on top of Settings on a phone: it lives in Help and about");
  assert.equal(await page.isVisible("#setbk"), false, "no back button on the first page");
  assert.deepEqual(await page.$$eval("#sp-main > .sp-gh:not(.hid)", (h) => h.map((x) => x.textContent)), ["Learning", "Look and sound", "Your things", "Help"], "no accounts here and not a test build: no Lessons, no Testing");
  assert.equal(await page.isVisible("#sacc"), true, "the account card is on top");
  assert.equal(await page.textContent("#sum-plan"), "10 new words a day · Smart");
  assert.match(await page.textContent("#sum-py"), /Pinyin · above the hanzi/);
  for (const id of PAGES.main) {
    assert.equal(await page.isVisible("#" + id), true, id + " on the first page");
  }
  for (const [pg, ids] of Object.entries(PAGES)) {
    if (pg === "main") {
      continue;
    }
    await page.click(`#sp-main [data-go="${pg}"]`);
    await page.waitForTimeout(80);
    assert.equal(await page.isVisible("#sp-" + pg), true, pg + " opens");
    assert.equal(await page.isVisible("#setbk"), true, pg + " has a back button");
    for (const id of ids) {
      assert.equal(await page.isVisible("#" + id), true, id + " on " + pg);
    }
    await page.click("#setbk");
    assert.equal(await page.isVisible("#sp-main"), true, "back to the first page");
  }
  await page.click('#sp-main [data-go="plan"]');
  /* a change on a page shows in its summary */
  await page.click('#scseg input[value="simple"]');
  await page.keyboard.press("Escape");
  assert.equal(await page.isVisible("#sp-main"), true, "Esc steps back one page");
  assert.match(await page.textContent("#sum-plan"), / · Simple$/);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);
  assert.equal(await page.isVisible("#set"), false, "and from the first page closes Settings");
  assert.deepEqual(errors, []);
  await context.close();
});

test("About and updates shows the logo, 站臺 | Zhàntái, the tagline, the 臺 = 台 tip and the version badge", async () => {
  const { page, context, errors } = await openApp(app, { device: "android" });
  await seed(page, { cards, local: { ob: "1" } });
  await page.tap("#tbset");
  await page.waitForTimeout(400);
  await page.click('#sp-main [data-go="help"]');
  await page.waitForTimeout(80);
  assert.equal(await page.isVisible(".sab .logo-s"), true, "the logo");
  assert.match(await page.innerText(".sab-n"), /站臺\s*Zhàntái/);
  assert.match(await page.innerText(".sab-tg"), /你的中文月台\s*Your platform to Taiwan Mandarin/);
  assert.match(await page.innerText(".sab-tip"), /臺 = 台/);
  assert.equal(await page.isVisible(".sab .vb"), true, "the version badge");
  assert.ok(await page.locator("#wnl details").count() > 1, "with what changed under it");
  await page.evaluate(() => openSettings("new"));
  assert.equal(await page.textContent("#sett"), "About and updates", "the update note's All changes opens it");
  assert.deepEqual(errors, []);
  await context.close();
});

test("accounts on, signed out: the card leads to Sync and backup, and I have a code opens the code page", async () => {
  const { page, context, errors } = await openApp(app, { device: "android", cloud: { api: "http://127.0.0.1:9/" } });
  await seed(page, { cards, local: { ob: "1" } });
  await page.evaluate(() => openSettings());
  await page.waitForTimeout(300);
  assert.equal(await page.textContent("#san"), "Keep your progress safe");
  assert.deepEqual([await page.isVisible("#reqrow"), await page.textContent("#sum-req")], [true, "Ask to open lessons and book pages"]);
  await page.click('#sp-main [data-go="fb"]');
  assert.equal(await page.isVisible("#fbgo"), true, "Send feedback");
  await page.click("#setbk");
  await page.click("#sacc");
  assert.equal(await page.textContent("#sett"), "Sync and backup");
  await page.click("#achave");
  assert.equal(await page.textContent("#sett"), "Use a sync code");
  await page.waitForFunction(() => document.activeElement === $("sci"), null, { timeout: 2000 }).catch(() => {}); // the page focuses the box a moment after it opens
  await page.fill("#sci", "abcd");
  await page.waitForFunction(() => $("scs").textContent === "4 of 20 characters", null, { timeout: 5000 }).catch(() => {});
  assert.equal(await page.textContent("#scs"), "4 of 20 characters");
  await page.fill("#sci", "abcd-!!");
  await page.waitForFunction(() => /typo/.test($("scs").textContent), null, { timeout: 5000 }).catch(() => {});
  assert.match(await page.textContent("#scs"), /typo/);
  assert.equal(await page.getAttribute("#sci", "aria-invalid"), "true");
  await page.click("#setbk");
  assert.equal(await page.textContent("#sett"), "Sync and backup", "back from the code page goes to Sync and backup");
  assert.deepEqual(errors, []);
  await context.close();
});

test("every saved choice is read into its switch, wherever the switch now is", async () => {
  const { page, context, errors } = await openApp(app);
  await seed(page, { cards, local: { ob: "1", ...SAVED, theme: "dark", motion: "less", nwcap: "15", ret: "85", sched: "simple", names: "s", py: "b", tc: "h", sfxv: ".4", bpFlip: "0" } });
  await page.evaluate(() => openSettings());
  assert.deepEqual(await page.evaluate((ids) => Object.fromEntries(ids.map((i) => [i, $(i).checked ? "1" : "0"])), Object.keys(SAVED)), SAVED);
  assert.deepEqual(await page.evaluate(() => ["th", "mt", "sched", "names", "py", "tc"].map((n) => document.querySelector(`#set input[name=${n}]:checked`).value)), ["dark", "less", "simple", "s", "b", "h"]);
  assert.deepEqual(await page.evaluate(() => [$("nwv").textContent, $("rtv").textContent, $("sfxv").value, $("bpflip").checked]), ["15", "85%", "40", false]);
  assert.deepEqual(errors, []);
  await context.close();
});

test("Sounds off dims the Sound page's rows and offers Turn on there", async () => {
  const { page, context, errors } = await openApp(app);
  await seed(page, { cards, local: { ob: "1", sfx: "0" } });
  await page.evaluate(() => openSettings("snd"));
  assert.equal(await page.isVisible("#sfxoff"), true);
  assert.equal(await page.evaluate(() => $("volrow").classList.contains("off")), true);
  await page.click("#sfxon");
  assert.equal(await page.isVisible("#sfxoff"), false);
  assert.deepEqual(await page.evaluate(() => [localStorage.getItem("sfx"), $("sfx").checked, $("volrow").classList.contains("off")]), ["1", true, false]);
  assert.deepEqual(errors, []);
  await context.close();
});

test("Tap and menu sounds clicks both ways; the volume's test sound waits for the drag or the arrow keys to end", async () => {
  const { page, context, errors } = await openApp(app, { device: "desktop" });
  await seed(page, { cards, local: { ob: "1" } });
  await page.evaluate(() => openSettings("snd"));
  await page.waitForTimeout(450);
  /* every sound made of notes starts oscillators: count the bursts of them */
  await page.evaluate(() => {
    window.heard = 0;
    let at = -1000;
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (...a) {
      if (performance.now() - at > 30) {
        window.heard++;
      }
      at = performance.now();
      return start.apply(this, a);
    };
  });
  const heard = async () => {
    await page.waitForTimeout(600);
    return page.evaluate(() => { const n = window.heard; window.heard = 0; return n; });
  };
  await page.click("#sfxt");
  assert.equal(await heard(), 1, "switched off: one last click");
  await page.click("#sfxt");
  assert.equal(await heard(), 1, "switched on");
  const box = await page.locator("#sfxv").boundingBox();
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x + box.width * 0.7, y);
  await page.mouse.down();
  for (const at of [0.6, 0.5, 0.4, 0.3]) {
    await page.mouse.move(box.x + box.width * at, y);
    await page.waitForTimeout(200);
  }
  assert.equal(await heard(), 0, "silent while dragging");
  await page.mouse.up();
  assert.equal(await heard(), 1, "once on letting go");
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press("ArrowRight");
    await page.waitForTimeout(100);
  }
  assert.equal(await heard(), 1, "once after the arrow keys pause");
  assert.deepEqual(errors, []);
  await context.close();
});

test("a phone comes back to the first page where it was left; opened again it starts at the top", async () => {
  const { page, context, errors } = await openApp(app, { viewport: { width: 390, height: 600 } });
  await seed(page, { cards, local: { ob: "1" } });
  const top = () => page.evaluate(() => document.querySelector("#set .sh-b").scrollTop);
  await page.evaluate(() => openSettings());
  await page.waitForTimeout(450);
  await page.evaluate(() => { document.querySelector("#set .sh-b").scrollTop = 120; });
  await page.evaluate(() => setPage("help"));
  assert.equal(await top(), 0, "a page starts at its top");
  await page.click("#setbk");
  await page.waitForTimeout(80);
  assert.equal(await top(), 120);
  await page.evaluate(() => closeSettings());
  await page.waitForTimeout(400);
  await page.evaluate(() => openSettings());
  assert.equal(await top(), 0);
  assert.deepEqual(errors, []);
  await context.close();
});

test("a computer shows the list with its page beside it: one click each, summaries follow, Esc closes", async () => {
  const { page, context, errors } = await openApp(app, { device: "desktop", cloud: { api: "http://127.0.0.1:9/" } });
  await seed(page, { cards, local: { ob: "1", nwcap: "10" } });
  await page.evaluate(() => openSettings());
  await page.waitForTimeout(400);
  const now = () => page.evaluate(() => [$("sett").textContent, document.querySelector("#sp-main [aria-current]")?.dataset.go, !$("sp-main").classList.contains("hid"), !$("setbk").classList.contains("hid")]);
  assert.deepEqual(await now(), ["Study plan", "plan", true, false], "it starts on Study plan");
  await page.click('#sp-main [data-go="card"]');
  assert.deepEqual(await now(), ["Cards and answers", "card", true, false]);
  await page.click('#sp-main [data-go="plan"]');
  await page.click("#nwp");
  assert.equal(await page.textContent("#sum-plan"), "15 new words a day · Smart", "the list says it at once");
  await page.click("#reqrow");
  assert.deepEqual(await now(), ["Sync and backup", "sync", true, false], "signed out: Full access asks to sign in first");
  await page.click("#achave");
  assert.deepEqual(await now(), ["Use a sync code", "sync", true, true], "a page inside a page has a way back");
  await page.keyboard.press("Escape");
  assert.deepEqual(await now(), ["Sync and backup", "sync", true, false]);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);
  assert.equal(await page.isVisible("#set"), false, "Esc from a page beside the list closes Settings");
  assert.deepEqual(errors, []);
  await context.close();
});

test("a computer: every row of a card shows in full on a low window, × at the right edge", async () => {
  for (const height of [860, 640]) {
    const { page, context, errors } = await openApp(app, { viewport: { width: 1024, height } });
    await seed(page, { cards, local: { ob: "1" } });
    await page.evaluate(() => openSettings());
    for (const pg of ["plan", "card", "snd", "py", "help", "guide"]) {
      await page.evaluate((p) => setPage(p), pg);
      const r = await page.evaluate(() => ({
        cut: [...document.querySelectorAll("#set .spg:not(.hid) .sg")].filter((e) => e.scrollHeight > e.clientHeight + 1).length,
        gap: $("setp").getBoundingClientRect().right - $("setx").getBoundingClientRect().right,
      }));
      assert.equal(r.cut, 0, pg + " at " + height + ": no card cuts its rows off");
      assert.ok(r.gap >= 0 && r.gap < 30, pg + ": × " + r.gap + "px from the edge");
    }
    assert.deepEqual(errors, []);
    await context.close();
  }
});

test("PC and dark: the code page sits in a centred column", async () => {
  const { page, context, errors } = await openApp(app, { device: "desktop", cloud: { api: "http://127.0.0.1:9/" } });
  await seed(page, { cards, local: { ob: "1", theme: "dark" } });
  await page.evaluate(() => openSettings("code"));
  await page.waitForTimeout(400);
  const w = await page.evaluate(() => $("scf").getBoundingClientRect().width);
  assert.ok(w <= 380.5, "column at most 380 px wide, got " + w);
  const bg = await page.evaluate(() => getComputedStyle($("sci")).backgroundColor);
  assert.notEqual(bg, "rgb(255, 255, 255)", "the input is dark in dark mode");
  assert.deepEqual(errors, []);
  await context.close();
});

test("phone: Settings closes by pulling its top bar down; a short pull springs back", async () => {
  const { page, context, errors } = await openApp(app);
  await seed(page, { cards, local: { si: "0", ob: "1" } });
  await page.evaluate(() => openSettings());
  await page.waitForTimeout(450);
  const h = await page.locator("#sett").boundingBox();
  const pull = async (dy) => {
    await page.mouse.move(h.x + 4, h.y + h.height / 2);
    await page.mouse.down();
    for (let i = 1; i <= 6; i++) {
      await page.mouse.move(h.x + 4, h.y + h.height / 2 + (dy * i) / 6);
      await page.waitForTimeout(30);
    }
    await page.mouse.up();
    await page.waitForTimeout(450);
  };
  await pull(30);
  assert.equal(await page.isVisible("#set"), true, "a short pull springs back");
  assert.equal(await page.evaluate(() => $("setp").style.transform), "", "back in place");
  await pull(160);
  assert.equal(await page.isVisible("#set"), false, "a long pull closes it");
  await page.evaluate(() => openSettings());
  await page.waitForTimeout(450);
  assert.equal(await page.evaluate(() => $("setp").style.transform), "", "it opens in place again");
  assert.deepEqual(errors, []);
  await context.close();
});

test("Your things: the ID card, stamp book cover and ticket rows each open their picker over Settings, and say the pick", async () => {
  const { page, context, errors } = await openApp(app, { device: "android" });
  await seed(page, { cards, local: { ob: "1" } });
  await page.tap("#tbset");
  await page.waitForTimeout(400);
  for (const [row, dlg, done, sum] of [["#idrow", "#cddlg", "#cdok", "#sum-id"], ["#cvrow", "#cvdlg", "#cvok", "#sum-cv"]]) {
    assert.ok((await page.textContent(sum)).length > 2, row + " says the pick");
    await page.tap(row);
    await page.waitForSelector(dlg, { state: "visible" });
    await page.tap(done);
    await page.waitForSelector(dlg, { state: "hidden" });
    assert.equal(await page.isVisible("#set"), true, "back on Settings");
  }
  await page.tap("#tkrow");
  await page.waitForSelector("#tkp", { state: "visible" });
  await page.tap("#tkok");
  await page.waitForSelector("#tkp", { state: "hidden" });
  assert.equal(await page.isVisible("#set"), true, "back on Settings");
  assert.deepEqual(errors, []);
  await context.close();
});
