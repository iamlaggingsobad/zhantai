/* Chinese text carries a Chinese lang (zh-TW): the page is lang="en", and without it a browser may pick Japanese or
   Simplified glyph shapes for the hanzi, and a screen reader reads them with an English voice. Checks every visible
   piece of text with a hanzi in it, on each tab, a ride and its finish. */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { serveApp, openApp, closeBrowser, seed, startSession } from "./helpers/app.mjs";

let app;
before(async () => {
  app = await serveApp();
});
after(async () => {
  await closeBrowser();
  await app.close();
});

const cards = [
  { h: "老師", p: "lǎo shī", e: "teacher", x: "他是老師。", xp: "tā shì lǎo shī 。", xe: "He is a teacher.", g: "B1L01" },
  { h: "好", p: "hǎo", e: "good", g: "B1L01" },
];

/* each text node with a hanzi, on screen, whose nearest lang isn't Chinese */
const untagged = () => {
  const out = [];
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    const t = n.nodeValue.trim();
    const el = n.parentElement;
    if (!/[㐀-鿿]/.test(t) || !el || el.closest("script,style,[hidden],[aria-hidden=true]")) continue;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height || getComputedStyle(el).visibility === "hidden") continue;
    if (!/^zh/i.test(el.closest("[lang]")?.getAttribute("lang") || "")) {
      out.push((el.id ? "#" + el.id : el.tagName.toLowerCase() + "." + [...el.classList].join(".")) + " " + t.slice(0, 20));
    }
  }
  return out;
};

test("Chinese text on every screen has a Chinese lang", async () => {
  const { page, context, errors } = await openApp(app);
  await seed(page, { cards, local: { si: "0", aa: "0", gd: "0" } });
  const bad = new Set();
  const look = async (where) => {
    await page.waitForTimeout(400);
    for (const b of await page.evaluate(untagged)) bad.add(where + ": " + b);
  };
  await look("Today");
  for (const tab of ["trip", "prac", "book", "set"]) {
    await page.click(`#tb${tab}`);
    await look(tab);
  }
  await page.keyboard.press("Escape");
  await startSession(page, "p");
  await look("ride");
  await page.fill("#ansbox input", "wrong");
  await page.keyboard.press("Enter");
  await look("ride, missed");
  assert.deepEqual([...bad], []);
  assert.deepEqual(errors, []);
  await context.close();
});
