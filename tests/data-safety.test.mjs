/* Updating a book, saving answers quickly, and imported copies: progress and notes are never lost or mixed up. */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { serveApp, openApp, closeBrowser, fixture, seed } from "./helpers/app.mjs";

let app, cards;
before(async () => {
  app = await serveApp();
  cards = (await fixture("cards.json")).slice(0, 6);
});
after(async () => {
  await closeBrowser();
  await app.close();
});

const T0 = 1_796_300_000_000;
const R = (t) => ({ b: 1, d: t + 86400000, s: 1, r: 1, w: 0, t });
const tsv = (cs) => cs.map((c) => [c.h, c.p, c.e].join("\t")).join("\n");

/* imports a text file through the real import screen, answering "Update it" (or "Save a copy" when copy is set) */
async function importText(page, name, cs, copy = false) {
  await page.evaluate(async ([name, text, copy]) => {
    await $("file").onchange({ target: { files: [new File([text], name + ".txt")] } });
    autoYes = !copy;
    if (copy) {
      setTimeout(() => $("dlgc").click(), 200);
    }
    await $("save").onclick();
    autoYes = false;
  }, [name, tsv(cs), copy]);
  await page.waitForTimeout(300);
}

test("updating a book keeps its notes, and the open book's copy in memory is replaced", async () => {
  const { page, errors } = await openApp(app);
  await seed(page, { cards, prog: { m: { h: { 0: R(T0), 3: R(T0 + 3) } }, u: { 0: { t: "note on 0", at: T0 }, 3: { t: "note on 3", at: T0 } } } });
  await page.evaluate(() => openDeck("d1"));
  await page.waitForTimeout(200);
  await page.evaluate(() => home());
  /* the updated file has the same words in another order */
  await importText(page, "ACICC_Book1", cards.slice().reverse());
  const p = await page.evaluate(() => dbGet("prog", "d1"));
  assert.equal(p.u[5].t, "note on 0", "card 0 is now card 5, with its note");
  assert.equal(p.u[2].t, "note on 3");
  assert.ok(p.m.h[5] && p.m.h[2], "and its progress");
  const live = await page.evaluate(() => [prog.id, Object.keys(prog.m.h).sort().join(","), deck.cards[0].h]);
  assert.deepEqual(live, ["d1", "2,5", cards[5].h], "the copy in memory is the updated one");
  assert.deepEqual(errors, []);
});

test("a renamed book is still found when it is installed again, and keeps its new name", async () => {
  const { page, errors } = await openApp(app);
  await seed(page, { cards, prog: { m: { h: { 1: R(T0) } } } });
  await page.evaluate(() => dbGet("decks", "d1").then((d) => dbPut("decks", { ...d, name: "My book", src: "ACICC_Book1" })));
  await importText(page, "ACICC_Book1", cards);
  const ds = await page.evaluate(() => dbAll("decks"));
  assert.equal(ds.length, 1, "no second copy of the book");
  assert.equal(ds[0].name, "My book");
  assert.ok(await page.evaluate(() => dbGet("prog", "d1").then((p) => p.m.h[1])));
  assert.deepEqual(errors, []);
});

test("“Save a copy” gives the copy its own name", async () => {
  const { page, errors } = await openApp(app);
  await seed(page, { cards });
  await importText(page, "ACICC_Book1", cards, true);
  const names = (await page.evaluate(() => dbAll("decks"))).map((d) => d.name).sort();
  assert.deepEqual(names, ["ACICC_Book1", "ACICC_Book1 (2)"]);
  assert.deepEqual(errors, []);
});

test("answers saved at the same moment are all counted for the day", async () => {
  const { page, errors } = await openApp(app);
  await seed(page, { cards });
  await page.evaluate(() => openDeck("d1"));
  await page.waitForTimeout(200);
  const n = await page.evaluate(async () => {
    await Promise.all([0, 1, 2, 3, 4].map((i) => record(i, "h", true, false, false)));
    return (await dbGet("log", today())).n;
  });
  assert.equal(n, 5);
  assert.deepEqual(errors, []);
});

test("days restored from a backup are marked as possible copies, so sync sends them as history", async () => {
  const { page, errors } = await openApp(app);
  await seed(page, { cards });
  const l = await page.evaluate(async () => {
    await importProgress({ v: 3, decks: [], log: [{ id: "2026-11-20", n: 5, ok: 4, mn: 5, mok: 4, xn: 0 }] });
    return dbGet("log", "2026-11-20");
  });
  assert.deepEqual([l.n, l.ok, l.mn, l.h], [5, 4, 5, 1]);
  assert.deepEqual(errors, []);
});

test("“Update it” or “Save a copy” closed without choosing saves nothing", async () => {
  const { page, errors } = await openApp(app);
  await seed(page, { cards });
  // Add deck is locked for now (OWN_DECKS): unlocked here, as the form is what is tested
  await page.evaluate(() => {
    OWN_DECKS = true;
    $("new").click();
  });
  for (const how of ["Escape", "beside", "back"]) {
    await page.evaluate(async ([text]) => {
      await $("file").onchange({ target: { files: [new File([text], "ACICC_Book1.txt")] } });
      void $("save").onclick();
    }, [tsv(cards)]);
    await page.waitForSelector("#dlg:not(.hid)");
    await page.waitForTimeout(80);
    if (how === "Escape") await page.keyboard.press("Escape");
    else if (how === "beside") await page.evaluate(() => $("dlg").click());
    else await page.evaluate(() => appBack());
    await page.waitForSelector("#dlg.hid", { state: "attached" });
    await page.waitForTimeout(200);
    assert.deepEqual((await page.evaluate(() => dbAll("decks"))).map((d) => d.name), ["ACICC_Book1"], how);
    assert.ok(await page.isVisible("#map"), how + ": the form is still there");
  }
  assert.deepEqual(errors, []);
});
