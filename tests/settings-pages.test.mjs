/* Settings as pages (UI revamp phase 8): the first page with the account card, look, goal and sounds, a row per group,
   every old setting still there in at most two taps, back steps one page, and the use-a-sync-code page checks as you type. */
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

/* every setting that was in the old sheet, by the page it now lives on */
const PAGES = {
  main: ["thseg", "mtseg", "sgm", "sgp", "sfx"],
  plan: ["scseg", "ln", "nwm", "nwp", "rf", "si", "aa", "nmseg"],
  py: ["pyseg", "tcseg", "rb"],
  card: ["sb", "sx", "pk", "wr", "dr"],
  snd: ["sfxv", "sfxt", "ap"],
  sync: ["exp", "imb", "mrg"],
  new: ["wnl"],
  help: ["setv", "setupd"],
};

test("the first page, then every group's page one tap away, each setting visible there; back and Esc step back", async () => {
  const { page, context, errors } = await openApp(app, { device: "android" });
  await seed(page, { cards, local: { ob: "1", nwcap: "10" } });
  assert.match(await page.innerText(".tdh-t"), /^Home\s*首頁$/, "Home 首頁 heads Home on a phone, like the other tabs");
  await page.tap("#tbset");
  await page.waitForTimeout(400);
  assert.equal(await page.textContent("#sett"), "Settings");
  assert.equal(await page.isVisible("#sp-main .logo-s"), false, "no logo on top of Settings on a phone: it lives in Help and about");
  assert.equal(await page.isVisible("#setbk"), false, "no back button on the first page");
  assert.equal(await page.isVisible("#sacc"), true, "the account card is on top");
  assert.match(await page.textContent("#sum-plan"), /Smart schedule · 10 new words a day/);
  assert.match(await page.textContent("#sum-py"), /Pinyin · tone colours on/);
  for (const id of PAGES.main) {
    assert.equal(await page.isVisible("#" + id), true, id + " on the first page");
  }
  for (const [pg, ids] of Object.entries(PAGES)) {
    if (pg === "main") {
      continue;
    }
    await page.click(`#sp-main [data-go="${pg}"]`);
    await page.waitForTimeout(80);
    assert.equal(await page.isVisible("#setbk"), true, pg + " has a back button");
    for (const id of ids) {
      assert.equal(await page.isVisible("#" + id), true, id + " on " + pg);
    }
    await page.click("#setbk");
    assert.equal(await page.isVisible("#sp-main"), true, "back to the first page");
  }
  /* advanced options are folded away, one tap more */
  await page.click('#sp-main [data-go="plan"]');
  assert.equal(await page.isVisible("#rtp"), false, "recall target folded away");
  await page.click("#sadv>summary");
  assert.equal(await page.isVisible("#rtp"), true);
  assert.equal(await page.isVisible("#fci"), true);
  /* a change on a page shows in its summary */
  await page.click('#scseg input[value="simple"]');
  await page.keyboard.press("Escape");
  assert.equal(await page.isVisible("#sp-main"), true, "Esc steps back one page");
  assert.match(await page.textContent("#sum-plan"), /Simple steps/);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);
  assert.equal(await page.isVisible("#set"), false, "and from the first page closes Settings");
  assert.deepEqual(errors, []);
  await context.close();
});

test("Help and about shows the logo, 站臺 | Zhàntái, the tagline, the 臺 = 台 tip and the version badge", async () => {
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
  assert.deepEqual(errors, []);
  await context.close();
});

test("accounts on, signed out: the card leads to Sync and backup, and I have a code opens the code page", async () => {
  const { page, context, errors } = await openApp(app, { device: "android", cloud: { api: "http://127.0.0.1:9/" } });
  await seed(page, { cards, local: { ob: "1" } });
  await page.evaluate(() => openSettings());
  await page.waitForTimeout(300);
  assert.equal(await page.textContent("#san"), "Keep your progress safe");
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
