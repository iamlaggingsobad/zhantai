/* The tone colours (src/tone-colours.ts, Settings › Tone colours): Ink pens until another set is picked, a set made from the
   accent, five colours of one's own; every ready one can be read, told apart, and isn't mistaken for right or
   wrong; and the pitch line. */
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

const press = (page, v) => page.evaluate((v) => document.querySelector('#txg [data-v="' + v + '"]').click(), v);
const state = (page) => page.evaluate(() => ({
  kept: localStorage.getItem("tones"), says: tonesName(), light: document.documentElement.style.getPropertyValue("--vl-1"), dark: document.documentElement.style.getPropertyValue("--vd-1"),
  on: [...document.querySelectorAll("#txg [aria-checked=true]")].map((b) => b.dataset.v), sliders: !$("txm").classList.contains("hid"),
}));
/* a value typed or dragged, with the events a person's hand sends */
const put = (page, id, v) => page.evaluate(async ([id, v]) => {
  $(id).value = v;
  $(id).dispatchEvent(new Event("input", { bubbles: true }));
  await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
  $(id).dispatchEvent(new Event("change", { bubbles: true }));
}, [id, v]);

test("Ink pens until another set is picked; it is there at once, and a set made from the accent follows the accent", async () => {
  const { page, context, errors } = await openApp(app, { device: "android" });
  await seed(page, { cards, local: { ob: "1" } });
  await page.evaluate(() => openSettings());
  assert.equal(await page.textContent("#sum-tone"), "Ink pens");
  await page.evaluate(() => document.querySelector('#sp-main [data-go="tone"]').click());
  assert.equal(await page.textContent("#sett"), "Tone colours");
  assert.deepEqual(await state(page), { kept: null, says: "Ink pens", light: "", dark: "", on: ["ink"], sliders: false });
  await press(page, "sea");
  assert.deepEqual(await state(page), { kept: "sea", says: "Deep sea", light: "#00667a", dark: "#54d6ee", on: ["sea"], sliders: false });
  await press(page, "acc");
  const red = await state(page);
  assert.equal(red.says, "From my accent");
  await page.evaluate(() => pickSet("accent", "#1f7ba4"));
  assert.notEqual((await state(page)).light, red.light);
  await press(page, "ink");
  assert.equal((await state(page)).light, "", "the style sheet's own again");
  // off: said on the first page
  await page.evaluate(() => {
    const off = document.querySelector('#tcseg input[value="off"]');
    off.checked = true;
    off.dispatchEvent(new Event("change", { bubbles: true }));
    setPage("main");
  });
  assert.equal(await page.textContent("#sum-tone"), "Off");
  assert.deepEqual(errors, []);
  await context.close();
});

test("My own: one tone at a time, from the set there was; what can't be told apart is said; and the way back", async () => {
  const { page, context, errors } = await openApp(app, { device: "android" });
  await seed(page, { cards, local: { ob: "1" } });
  await page.evaluate(() => openSettings("tone"));
  await press(page, "own");
  const five = "#3b41c9,#637500,#783400,#a51d8e,#736e64";
  assert.deepEqual([(await state(page)).kept, (await state(page)).sliders], [five, true]);
  await page.evaluate(() => $("txt").children[1].click());
  assert.equal(await page.inputValue("#txx"), "#637500");
  await put(page, "txx", "3B41C9");
  assert.equal((await state(page)).kept, five.replace("#637500", "#3b41c9"));
  assert.match(await page.textContent("#txa"), /Tone 1 and tone 2 look alike/);
  await put(page, "txx", "#3a7765");
  assert.match(await page.textContent("#txa"), /Tone 2 looks like a right answer/);
  await put(page, "txx", "#ffe000");
  assert.equal(await page.textContent("#txw"), "Pale: letters use a darker shade");
  await put(page, "txx", "#12");
  assert.equal((await state(page)).kept.split(",")[1], "#ffe000", "a code that isn't one changes nothing");
  await put(page, "txh", "200");
  assert.notEqual((await state(page)).kept.split(",")[1], "#ffe000");
  assert.equal((await state(page)).kept.split(",")[0], "#3b41c9", "the others stay");
  await page.evaluate(() => $("txb").click());
  assert.deepEqual([(await state(page)).kept, (await state(page)).on], ["ink", ["ink"]]);
  assert.deepEqual(errors, []);
  await context.close();
});

test("every ready set: 4.5 to 1 on the page and on a card, tones apart, none like right or wrong", async () => {
  const { page, context } = await openApp(app);
  const r = await page.evaluate(() => {
    const out = [];
    const lab = (h) => {
      const [l, c, a] = hexLch(h);
      return [l * 100, c * 100 * Math.cos(a * Math.PI / 180), c * 100 * Math.sin(a * Math.PI / 180)];
    };
    const far = (a, b) => Math.hypot(...lab(a).map((v, i) => v - lab(b)[i]));
    for (const [k] of TONE_SETS) {
      for (const look of ["l", "d"]) {
        const c = tonesIn(k, look);
        for (const h of c) {
          if (Math.min(contrast(h, LOOKS[look].paper), contrast(h, LOOKS[look].card)) < 4.5) {
            out.push([k, look, h, "can't be read"]);
          }
        }
        if (k !== "old") {
          const near = tonesWarn(c);
          if (near.length) {
            out.push([k, look, ...near]);
          }
        }
        for (let i = 0; i < 5; i++) {
          for (let j = i + 1; j < 5; j++) {
            if (far(c[i], c[j]) < 7) {
              out.push([k, look, c[i], c[j], "alike"]);
            }
          }
        }
      }
    }
    // from any accent, and any five of one's own: always letters that can be read
    for (let h = 0; h < 360; h += 15) {
      for (const look of ["l", "d"]) {
        for (const c of tonesFrom(hslHex(h, 80, 45)).map((x) => toneShade(x, look))) {
          if (Math.min(contrast(c, LOOKS[look].paper), contrast(c, LOOKS[look].card)) < 4.5) {
            out.push([h, look, c]);
          }
        }
      }
    }
    return out;
  });
  assert.deepEqual(r, []);
  /* what the style sheet has is Ink pens */
  for (const look of ["light", "dark"]) {
    const [css, js] = await page.evaluate((d) => {
      document.documentElement.dataset.theme = d;
      const g = getComputedStyle(document.documentElement);
      return [[1, 2, 3, 4, 5].map((i) => g.getPropertyValue("--t" + i).trim()), tonesIn("ink", d[0])];
    }, look);
    assert.deepEqual(css, js, look);
  }
  await context.close();
});

test("the pitch line: off until its switch is on, then under the syllables of a word", async () => {
  const { page, context, errors } = await openApp(app, { device: "android" });
  await seed(page, { cards, local: { ob: "1" } });
  await page.evaluate(() => openSettings("tone"));
  assert.equal(await page.isVisible("#txp .tpl"), false);
  await page.evaluate(() => $("txpl").click());
  assert.equal(await page.isVisible("#txp .tpl"), true);
  assert.deepEqual(await page.evaluate(() => [...pitchRow("nǐ hǎo ma").children].map((e) => e.getAttribute("class"))), ["tpl tn3", "tpl tn3", "tpl tn5"]);
  assert.equal(await page.evaluate(() => localStorage.getItem("tpl")), "1");
  assert.deepEqual(errors, []);
  await context.close();
});
