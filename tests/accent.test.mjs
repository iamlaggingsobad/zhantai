/* The accent colour (src/accent.ts, Settings › Accent colour): Auto takes the line you ride, a colour of your own goes on what
   you press and leaves the line's own pieces alone, right answers are green on every line, every colour can be read in light
   and dark, and a start paints the accent before the scripts run. */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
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

const PAGE = '#sp-main [data-go="acc"]';
/* what is kept, and whether the page has a colour of its own */
const state = (page) => page.evaluate(() => {
  const r = document.documentElement;
  return {
    kept: localStorage.getItem("accent"), own: r.hasAttribute("data-own"), button: r.style.getPropertyValue("--ul-bt"), line: r.style.getPropertyValue("--ln"),
    says: $("sum-acc").textContent, on: [...document.querySelectorAll("#cxg [aria-checked=true]")].map((b) => b.dataset.v), auto: $("cxauto").checked, sliders: !$("cxm").classList.contains("hid"),
  };
});
const press = (page, v) => page.evaluate((v) => document.querySelector('#cxg [data-v="' + v + '"]').click(), v);
/* a value typed or dragged, with the events a person's hand sends */
const put = (page, id, v) => page.evaluate(async ([id, v]) => {
  $(id).value = v;
  $(id).dispatchEvent(new Event("input", { bubbles: true }));
  await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
  $(id).dispatchEvent(new Event("change", { bubbles: true }));
}, [id, v]);

test("Auto until a colour is picked; it is there at once, the line's own colour stays, and Auto takes it back", async () => {
  const { page, context, errors } = await openApp(app, { device: "android" });
  await seed(page, { cards, local: { ob: "1" } });
  await page.evaluate(() => openSettings());
  assert.equal(await page.textContent("#sum-acc"), "Auto, follows your line");
  await page.evaluate((s) => document.querySelector(s).click(), PAGE);
  assert.equal(await page.textContent("#sett"), "Accent colour");
  assert.deepEqual(await state(page), { kept: null, own: false, button: "", line: "var(--l1)", says: "Auto, follows your line", on: [], auto: true, sliders: false });
  assert.equal(await page.textContent("#cxnow"), "淡水信義線");

  await press(page, "#0f766e");
  let s = await state(page);
  assert.deepEqual([s.kept, s.own, s.button, s.line, s.on, s.auto, s.sliders], ["#0f766e", true, "#0f766e", "var(--l1)", ["#0f766e"], false, false]);
  await page.evaluate(() => setPage("main"));
  assert.equal(await page.textContent("#sum-acc"), "Teal");

  await page.evaluate(() => {
    setPage("acc");
    $("cxauto").click();
  });
  s = await state(page);
  assert.deepEqual([s.kept, s.own, s.button, s.on, s.auto], ["auto", false, "", [], true]);
  assert.equal(await page.evaluate(() => localStorage.getItem("accV")), null);
  assert.deepEqual(errors, []);
  await context.close();
});

test("My own: the sliders and the code reach any colour; a code that isn't one changes nothing", async () => {
  const { page, context, errors } = await openApp(app, { device: "android" });
  await seed(page, { cards, local: { ob: "1" } });
  await page.evaluate(() => openSettings("acc"));
  await press(page, "own");
  let s = await state(page);
  assert.deepEqual([s.kept, s.on, s.sliders], ["#3b4a9c", ["own"], true], "from Auto it starts at the first colour");
  await put(page, "cxh", "50");
  const gold = (await state(page)).kept;
  assert.match(gold, /^#[0-9a-f]{6}$/);
  assert.equal(await page.inputValue("#cxx"), gold, "the code follows the sliders");
  await put(page, "cxl", "0");
  assert.equal((await state(page)).kept, "#000000");
  await put(page, "cxl", "40");
  assert.equal(await page.inputValue("#cxh"), "50", "through black and back, the hue is still there");
  for (const [typed, want] of [["14205C", "#14205c"], ["#ffffff", "#ffffff"], ["#12", "#ffffff"], ["red", "#ffffff"], ["ink", "#ffffff"]]) {
    await put(page, "cxx", typed);
    assert.equal((await state(page)).kept, want, typed);
  }
  await page.evaluate(() => $("cxx").dispatchEvent(new Event("blur")));
  assert.equal(await page.inputValue("#cxx"), "#ffffff", "what isn't a colour goes back when the box is left");
  /* a colour being dragged is painted, not kept, until it is let go */
  await page.evaluate(async () => {
    $("cxs").value = "80";
    $("cxl").value = "50";
    $("cxl").dispatchEvent(new Event("input", { bubbles: true }));
    await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
  });
  s = await state(page);
  assert.equal(s.kept, "#ffffff");
  assert.notEqual(s.button, "#ffffff");
  assert.deepEqual(errors, []);
  await context.close();
});

test("the open page follows the look and another device's choice; before any book Auto names no line", async () => {
  const { page, context, errors } = await openApp(app, { viewport: { width: 1280, height: 800 } });
  const auto = () => page.evaluate(() => $("cxon").parentElement.innerText);
  await page.evaluate(() => openSettings("acc"));
  assert.equal(await auto(), "Follows the line you ride");
  await seed(page, { cards, local: { ob: "1" } });
  // the line is named once Home has been drawn with the book
  await page.waitForFunction(() => typeof appReady !== "undefined" && appReady);
  await page.evaluate(() => openSettings("acc"));
  assert.equal(await auto(), "Follows the line you ride, now the 淡水信義線");
  const ink = () => page.evaluate(() => document.querySelector('#cxg [data-v="ink"]').style.getPropertyValue("--c"));
  assert.equal(await ink(), "#24231f");
  await page.evaluate(() => document.querySelector('#thseg input[value="dark"]').click());
  assert.equal(await ink(), "#ece9e1");
  await page.evaluate(() => pickSet("accent", "#0f766e", Date.now()));
  assert.deepEqual((await state(page)).on, ["#0f766e"]);
  assert.equal(await page.textContent("#sum-acc"), "Teal");
  assert.deepEqual(errors, []);
  await context.close();
});

test("a start paints the accent before any of the app's scripts run; a spoiled one is left alone", async () => {
  const { page, context } = await openApp(app, { device: "android" });
  await seed(page, { cards, local: { ob: "1" } });
  await page.evaluate(() => pickSet("accent", "#ffe000"));
  const early = () => page.evaluate(() => {
    const r = document.documentElement;
    return { app: typeof pickSet, own: r.hasAttribute("data-own"), light: r.style.getPropertyValue("--ul-bt"), dark: r.style.getPropertyValue("--ud-tx"), n: r.style.cssText.split("--u").length - 1 };
  });
  await context.route("**/js/**", (route) => route.abort());
  await page.reload();
  assert.deepEqual(await early(), { app: "undefined", own: true, light: "#ffe000", dark: "#ffe000", n: 14 });
  await page.evaluate(() => localStorage.setItem("accV", "1#ffe000;--ul-bt:url(//x.test);--x:1"));
  await page.reload();
  assert.deepEqual(await early(), { app: "undefined", own: false, light: "", dark: "", n: 0 });
  await context.close();
});

test("shades kept by another version, or lost, are made again at the start", async () => {
  const { page, context, errors } = await openApp(app, { device: "android" });
  await seed(page, { cards, local: { ob: "1" } });
  const good = await page.evaluate(() => {
    pickSet("accent", "ink");
    return localStorage.getItem("accV");
  });
  for (const was of ["0ink;--ul-bt:#111111", null]) {
    await page.evaluate((v) => v ? localStorage.setItem("accV", v) : localStorage.removeItem("accV"), was);
    await page.reload();
    await page.waitForFunction(() => typeof accentNow === "function" && typeof appReady !== "undefined" && appReady);
    assert.equal(await page.evaluate(() => localStorage.getItem("accV")), good);
    assert.equal((await state(page)).own, true);
  }
  assert.deepEqual(errors, []);
  await context.close();
});

test("every colour can be read: words 4.5 to 1, switches and lines 3 to 1, in light and dark", async () => {
  const { page, context } = await openApp(app);
  /* the numbers are only true while the page's colours here are the style sheet's */
  for (const look of ["l", "d"]) {
    const css = await page.evaluate((d) => {
      document.documentElement.dataset.theme = d ? "dark" : "light";
      const g = getComputedStyle(document.documentElement);
      return ["--paper", "--card", "--on-bt-dk", d ? "--on-dk" : "--on-bt-lt", "--bandk"].map((k) => g.getPropertyValue(k).trim());
    }, look === "d");
    const js = await page.evaluate((look) => [LOOKS[look].paper, LOOKS[look].card, ...LOOKS[look].on, LOOKS[look].band * 100 + "%"], look);
    assert.deepEqual(css.map((c) => c === "#fff" ? "#ffffff" : c), js, look);
  }
  const bad = await page.evaluate(() => {
    const out = [];
    const hex = (...a) => "#" + a.map((v) => v.toString(16).padStart(2, "0")).join("");
    const all = [...ACCENTS.slice(1).map((a) => a[0]), "#ffe000", "#14205c"];
    for (let r = 0; r < 256; r += 51) {
      for (let g = 0; g < 256; g += 51) {
        for (let b = 0; b < 256; b += 51) {
          all.push(hex(r, g, b));
        }
      }
    }
    for (const h of all) {
      for (const look of ["l", "d"]) {
        const s = shadesOf(h, look);
        const on = (c) => Math.min(contrast(c, LOOKS[look].paper), contrast(c, LOOKS[look].card));
        const n = [contrast(s.bt, s.onbt) / 4.5, contrast(s.ac, s.on) / 4.5, on(s.ac) / 3, on(s.tx) / 4.5, contrast(s.tx, s.soft) / 4.5, on(s.edge === "transparent" ? s.bt : s.edge) / 1.5];
        if (Math.min(...n) < 1) {
          out.push([h, look, ...n]);
        }
      }
    }
    return out;
  });
  assert.deepEqual(bad, []);
  await context.close();
});

test("on screen: buttons, tabs and switches take the colour, the book's square keeps its line's; on Auto both are the line's", async () => {
  const { page, context, errors } = await openApp(app, { viewport: { width: 1280, height: 800 } });
  await seed(page, { cards, local: { ob: "1" } });
  await page.evaluate(() => trip());
  const seen = () => page.evaluate(() => {
    const bg = (s) => getComputedStyle(document.querySelector(s)).backgroundColor;
    return [bg("#trw .open .lb-go"), bg("#trw .open .lb-sq"), getComputedStyle(document.querySelector("#tbtrip")).color];
  });
  await page.waitForSelector("#trw .open .lb-go");
  assert.deepEqual((await seen()).slice(0, 2), ["rgb(227, 0, 44)", "rgb(227, 0, 44)"]);
  await page.evaluate(() => pickSet("accent", "#0f766e"));
  await page.waitForFunction(() => getComputedStyle(document.querySelector("#trw .open .lb-go")).backgroundColor === "rgb(15, 118, 110)");
  assert.equal((await seen())[1], "rgb(227, 0, 44)", "the square is a piece of the Red line");
  assert.deepEqual(errors, []);
  await context.close();
});

test("a right answer is green on the Red line too, on Auto and with a red accent", async () => {
  const { page, context, errors } = await openApp(app, { device: "android" });
  await seed(page, { cards, local: { ob: "1", si: "0", aa: "0" } });
  for (const accent of ["auto", "#e3002c"]) {
    await page.evaluate((v) => pickSet("accent", v), accent);
    await startSession(page);
    await page.fill("#ansbox input[type=text]", await page.evaluate(() => cur.c.h));
    await page.evaluate(() => $("go").click());
    await page.waitForSelector("#fb.ok");
    const c = await page.evaluate(() => {
      const g = getComputedStyle(document.documentElement).getPropertyValue("--logo").trim();
      const p = document.createElement("i");
      p.style.color = g;
      document.body.append(p);
      const green = getComputedStyle(p).color;
      p.remove();
      return [green, getComputedStyle(document.querySelector("#fb > div")).color, getComputedStyle(document.querySelector("#ansbox .r-ok")).borderTopColor];
    });
    assert.deepEqual(c, [c[0], c[0], c[0]], accent);
    await page.evaluate(() => home());
  }
  assert.deepEqual(errors, []);
  await context.close();
});
