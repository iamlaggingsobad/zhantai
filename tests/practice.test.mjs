/* The practice screen (UI revamp phase 4): the ride's header, the card, right and wrong states with tone help, and
   the keys on a computer (Enter checks, Tab gives a hint, Esc ends the ride). */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { serveApp, openApp, closeBrowser, fixture, seed, startSession, BROWSER } from "./helpers/app.mjs";

let app, cards;
before(async () => {
  app = await serveApp();
  cards = await fixture("cards.json");
});
after(async () => {
  await closeBrowser();
  await app.close();
});

async function ride(deck, opts = {}) {
  const o = await openApp(app, opts);
  await seed(o.page, { cards: deck, local: { si: "0", aa: "0", ob: "1" } });
  await startSession(o.page, "p");
  return o;
}

test("the header names the line's station and counts the cards; the card asks for the pinyin of the word", async () => {
  const { page, context, errors } = await ride(cards.slice(0, 3));
  assert.match(await page.innerText("#carled"), /下一站\s*淡水\s*Tamsui/, "Book 1 lesson 1 is 淡水");
  assert.equal(await page.innerText("#left"), "1 / 3");
  assert.deepEqual([await page.locator("#qsg i").count(), await page.locator("#qsg i.on").count()], [3, 1]);
  const h = await page.evaluate(() => cur.c.h);
  assert.equal(await page.innerText("label.qask"), "Pinyin for " + h);
  assert.match(await page.innerText("#qtip"), /tone as a number/);
  assert.notEqual(await page.evaluate(() => getComputedStyle(document.querySelector("#qp")).fontFamily), "", "font set");
  assert.match(await page.evaluate(() => getComputedStyle(document.querySelector("#qp")).fontFamily), /Noto Sans TC/, "the word is in bold sans, not serif");
  assert.deepEqual(errors, []);
  await context.close();
});

test("right: a quiet line with when the word comes back", async () => {
  const { page, context, errors } = await ride(cards.slice(0, 1));
  await page.fill("#ansbox input", await page.evaluate(() => cur.c.p));
  await page.keyboard.press("Enter");
  await page.waitForSelector("#fb.ok");
  assert.match(await page.innerText("#fb"), /^Right/);
  /* the lessons' green stamp, never the line's colour (on the red line red would read as wrong) */
  await page.waitForFunction(() => INK_OK.some((k) => k[0] === document.querySelector("#fb.ok > .ik.ok")?.dataset.k));
  const [okc, green] = await page.evaluate(() => {
    const i = document.createElement("i");
    i.style.color = "var(--logo)";
    $("quiz").append(i);
    const g = getComputedStyle(i).color;
    i.remove();
    return [getComputedStyle($("fb")).borderTopColor, g];
  });
  assert.equal(okc, green, "right is the app's green, not the line colour");
  await page.waitForFunction(() => /Next review (in \d+ days|tomorrow)/.test(document.querySelector("#fb").innerText));
  assert.match(await page.innerText("#go"), /Next word/);
  assert.ok(await page.isHidden("#qhelp"), "the typing tip goes once answered");
  assert.deepEqual(errors, []);
  await context.close();
});

test("wrong tone: names the character, shows the answer and how the tone sounds", async () => {
  /* 陳月美 chén yuè měi: tone 3 on 美 typed as tone 2 */
  const { page, context, errors } = await ride(cards.slice(0, 1));
  await page.fill("#ansbox input", "chen2 yue4 mei2");
  await page.keyboard.press("Enter");
  await page.waitForSelector("#fb.bad");
  const t = await page.innerText("#fb");
  assert.ok(await page.evaluate(() => INK_NO.some((k) => k[0] === document.querySelector("#fb > .ik.bad")?.dataset.k)), "a red 訂正 stamp or another of its kind");
  assert.match(t, /Almost: check the tone on 美/);
  assert.match(t, /Answer\s+chén yuè měi/);
  assert.match(t, /Tone 3 dips low, then rises\. You typed tone 2\./);
  assert.equal(await page.locator("#fb .tonehelp svg.tn3").count(), 1);
  assert.equal(await page.locator("#fb .diff").count(), 0, "tone help replaces the syllable chips");
  assert.deepEqual(errors, []);
  await context.close();
});

test("wrong letters: Not quite, the answer, and what was typed per syllable", async () => {
  const { page, context, errors } = await ride(cards.slice(0, 1));
  await page.fill("#ansbox input", "xx");
  await page.keyboard.press("Enter");
  await page.waitForSelector("#fb.bad");
  assert.match(await page.innerText("#fb"), /^Not quite/);
  assert.equal(await page.locator("#fb .diff").count(), 1);
  assert.equal(await page.locator("#fb .tonehelp").count(), 0);
  assert.deepEqual(errors, []);
  await context.close();
});

test("on a computer: answer box, Hint and Check in one row; Tab reaches Hint and Check (never a hint by itself), Esc asks to end the ride", async () => {
  const { page, context, errors } = await ride(cards.slice(0, 3), { device: "desktop" });
  const box = async (s) => page.locator(s).boundingBox();
  const [i, hint, go] = [await box("#ansbox input"), await box("#hint"), await box("#go")];
  assert.ok(Math.abs(i.y + i.height / 2 - (go.y + go.height / 2)) < 4 && Math.abs(hint.y - go.y) < 4, "one row");
  assert.ok(hint.x > i.x + i.width && go.x > hint.x, "box, then Hint, then Check");
  assert.ok(await page.isVisible(".qkeys"), "the keys are listed");
  await page.focus("#ansbox input");
  const tabTo = async (id) => {
    for (let k = 0; k < 4; k++) {
      await page.keyboard.press("Tab");
      if (await page.evaluate((x) => document.activeElement && document.activeElement.id === x, id)) return true;
    }
    return false;
  };
  /* WebKit (Safari) leaves buttons out of Tab unless the Mac's keyboard setting puts them in: there, focus Hint directly */
  if (BROWSER === "webkit") {
    await page.keyboard.press("Tab");
    assert.ok(await page.isHidden("#hb"), "Tab gives no hint by itself");
    await page.focus("#hint");
  } else {
    assert.ok(await tabTo("hint"), "Tab reaches Hint");
    assert.ok(await page.isHidden("#hb"), "no hint until Hint is pressed");
    assert.ok(await tabTo("go"), "then Check");
    await page.keyboard.press("Shift+Tab");
  }
  await page.keyboard.press("Enter");
  assert.match(await page.textContent("#hb"), /Hint/);
  assert.ok(await page.isHidden("#fb"), "Tab never shows the answer");
  await page.keyboard.press("Escape");
  await page.waitForSelector("#dlg:not(.hid)");
  assert.match(await page.innerText("#dlg"), /End this session\?/);
  await page.keyboard.press("Escape");
  await page.waitForSelector("#dlg.hid", { state: "attached" });
  assert.ok(await page.isVisible("#quiz"), "Esc on the question keeps riding");
  assert.deepEqual(errors, []);
  await context.close();
});

test("Esc, × or back before anything is typed or answered ends the ride at once; after that it asks", async () => {
  const { page, context, errors } = await openApp(app, { device: "desktop" });
  await seed(page, { cards, local: { si: "0", ob: "1", mode: "p" } });
  const ride = async () => {
    await page.evaluate(async () => {
      await openDeck("d1");
      start();
    });
    await page.waitForSelector("#ansbox input");
    await page.focus("#ansbox input");
  };
  await ride();
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);
  assert.ok(await page.isHidden("#quiz"), "ended");
  assert.ok(await page.isHidden("#dlg"), "without a question");
  await ride();
  await page.fill("#ansbox input", "ni");
  await page.keyboard.press("Escape");
  await page.waitForSelector("#dlg:not(.hid)");
  assert.match(await page.innerText("#dlg"), /End this session\?/);
  await page.click("#dlgc");
  await page.waitForSelector("#dlg.hid", { state: "attached" });
  await page.click("#quit");
  await page.waitForSelector("#dlg:not(.hid)");
  await page.click("#dlgc");
  await page.waitForSelector("#dlg.hid", { state: "attached" });
  assert.ok(await page.isVisible("#quiz"), "× asks too, and Keep going stays");
  assert.equal(await page.inputValue("#ansbox input"), "ni", "with what was typed");
  await page.click("#quit");
  await page.click("#dlgo");
  await page.waitForSelector("#quiz", { state: "hidden" });
  await ride();
  await page.click("#quit");
  await page.waitForSelector("#quiz", { state: "hidden" });
  assert.ok(await page.isHidden("#dlg"), "× on a ride not begun doesn't ask");
  assert.deepEqual(errors, []);
  await context.close();
});
