/* What's new: js/changelog.js made from CHANGELOG.md (only lines for people using the app), the note on the home page
   once after an update, and the list in Settings. */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { serveApp, openApp, closeBrowser, fixture, seed, still } from "./helpers/app.mjs";
import { parseChangelog, plain } from "../scripts/changelog.mjs";

/* ---------- the generator (no browser) ---------- */

const SAMPLE = `# Changelog

## How versions are named

- Each release adds a section.

## v2.1.0 · 2026-12-06

### Added
- A **new** thing in \`Settings\`,
  on two lines.
- ci: run the tests on Windows too
- test: more tests
- Internal: renamed a variable

### Fixed
- chore(deps): bump wrangler
- See [the guide](https://example.com) for _more_.

## v2.0.1 · 2026-12-05

### Fixed
- refactor: tidy the grading code

## Before 1.0.0 · 2026-12-02

- Tests and CI (v70).
`;

test("the changelog keeps only lines for people using the app, as plain text", () => {
  const list = parseChangelog(SAMPLE);
  assert.deepEqual(list, [
    { v: "v2.1.0", d: "2026-12-06", s: [["Added", ["A new thing in Settings, on two lines."]], ["Fixed", ["See the guide for more."]]] },
    /* a release with only behind-the-scenes lines is still listed, with nothing to show */
    { v: "v2.0.1", d: "2026-12-05", s: [] },
  ]);
});

test("Windows line endings read the same", () => {
  assert.deepEqual(parseChangelog(SAMPLE.replace(/\n/g, "\r\n")), parseChangelog(SAMPLE));
});

test("plain text keeps snake_case and words that only look like Markdown", () => {
  assert.equal(plain("deck_meta and 2*3*4"), "deck_meta and 2*3*4");
});

/* ---------- in the app ---------- */

let app, cards;
before(async () => {
  app = await serveApp();
  cards = await fixture("cards.json");
});
after(async () => {
  await closeBrowser();
  await app.close();
});

/* waits for something the page does in the background */
async function until(page, fn, arg) {
  for (let i = 0; i < 50; i++) {
    if (await page.evaluate(fn, arg)) {
      return;
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error("timed out waiting for " + fn);
}
const facts = (page) => page.evaluate(() => ({
  appv: APPV,
  shown: !$("wn").classList.contains("hid"),
  title: $("wnt").textContent,
  text: $("wnb").textContent,
  heads: [...document.querySelectorAll("#wnb .wn-v")].map((e) => e.textContent),
  items: [...document.querySelectorAll("#wnb li")].map((e) => e.textContent),
  seen: localStorage.getItem("seenV"),
  changes: CHANGES,
}));
const lines = (c) => c.s.flatMap((x) => x[1]);

/* The note's tests need lines for this version. A release with only behind-the-scenes lines has none, so it shows no
   note (as it should): those tests then get pretend lines for it. The real list is checked in the first test. */
const PRETEND = ["A pretend change in this version.", "Another pretend change."];
async function withLines(route, u) {
  if (!u.split("?")[0].endsWith("/js/changelog.js")) {
    return false;
  }
  const res = await route.fetch();
  const body = (await res.text()).replace(/const CHANGES = (\[[\s\S]*\]);\s*$/, (m, list) => {
    const all = JSON.parse(list);
    if (!all[0].s.length) {
      all[0].s = [["Changed", PRETEND]];
    }
    return "const CHANGES = " + JSON.stringify(all) + ";\n";
  });
  await route.fulfill({ response: res, body });
  return true;
}
const openNote = () => openApp(app, { fake: withLines });

test("js/changelog.js loads, starts with this version and holds no behind-the-scenes lines", async () => {
  const { page, context, errors } = await openApp(app);
  const f = await facts(page);
  assert.equal(f.changes[0].v, f.appv);
  for (const c of f.changes) {
    for (const t of lines(c)) {
      assert.doesNotMatch(t, /^(ci|tests?|chore|refactor|docs|build|internal)\s*(\([^)]*\))?\s*:/i, `${c.v}: ${t}`);
      assert.doesNotMatch(t, /`|\*\*/, `${c.v} still has Markdown: ${t}`);
    }
  }
  assert.deepEqual(errors, []);
  await context.close();
});

test("a first install shows no note, and remembers the version", async () => {
  const { page, context, errors } = await openNote();
  await until(page, () => localStorage.getItem("seenV") === APPV);
  const f = await facts(page);
  assert.equal(f.shown, false);
  assert.deepEqual(errors, []);
  await context.close();
});

test("after an update the note shows that version's lines once", async () => {
  const { page, context, errors } = await openNote();
  const prev = await page.evaluate(() => CHANGES[1].v);
  await seed(page, { cards, local: { seenV: prev } });
  await until(page, () => !$("wn").classList.contains("hid"));
  const f = await facts(page);
  assert.equal(f.title, "Updated to " + f.appv);
  assert.deepEqual(f.items, lines(f.changes[0]).slice(0, 5));
  assert.deepEqual(f.heads, [], "one version: no version headings");
  assert.equal(f.seen, f.appv);
  await page.reload();
  await page.waitForFunction(() => typeof home === "function");
  await page.waitForTimeout(400);
  assert.equal((await facts(page)).shown, false, "the note doesn't come back");
  assert.deepEqual(errors, []);
  await context.close();
});

test("a page newer than its list of changes doesn't use up the note: it shows on the next start", async () => {
  const { page, context, errors } = await openNote();
  await seed(page, { cards, local: { seenV: await page.evaluate(() => APPV) } });
  // v99's page with this version's js/changelog.js, as a reload during an update could load them
  await page.evaluate(() => whatsNew("v99.0.0", true));
  let f = await facts(page);
  assert.equal(f.shown, false);
  assert.equal(f.seen, f.appv, "v99 isn't marked seen");
  await page.evaluate(() => {
    CHANGES.unshift({ v: "v99.0.0", d: "2099-01-01", s: [["Added", ["A pretend change."]]] });
    return whatsNew("v99.0.0", true);
  });
  f = await facts(page);
  assert.equal(f.title, "Updated to v99.0.0");
  assert.deepEqual(f.items, ["A pretend change."]);
  assert.deepEqual(errors, []);
  await context.close();
});

test("a device that skipped versions hears about each of them, five lines at most", async () => {
  const { page, context, errors } = await openNote();
  const old = await page.evaluate(() => CHANGES[4].v);
  await seed(page, { cards, local: { seenV: old } });
  await until(page, () => !$("wn").classList.contains("hid"));
  const f = await facts(page);
  const want = f.changes.slice(0, 4).filter((c) => lines(c).length);
  const all = want.flatMap(lines);
  assert.deepEqual(f.items, all.slice(0, 5));
  assert.equal(f.heads[0], f.appv);
  if (all.length > 5) {
    assert.match(f.text, new RegExp(`And ${all.length - 5} more`));
  }
  assert.deepEqual(errors, []);
  await context.close();
});

test("a device updating from before the note existed (a book, no seen version) hears about this version only", async () => {
  const { page, context, errors } = await openNote();
  await seed(page, { cards });
  await until(page, () => !$("wn").classList.contains("hid"));
  const f = await facts(page);
  assert.deepEqual(f.items, lines(f.changes[0]).slice(0, 5));
  assert.equal(f.seen, f.appv);
  assert.deepEqual(errors, []);
  await context.close();
});

test("going back to an older version shows nothing", async () => {
  const { page, context, errors } = await openNote();
  await seed(page, { cards, local: { seenV: "v99.0.0" } });
  await until(page, () => localStorage.getItem("seenV") === APPV);
  assert.equal((await facts(page)).shown, false);
  assert.deepEqual(errors, []);
  await context.close();
});

test("the close button hides the note; All changes opens Settings at What's new, newest first", async () => {
  const { page, context, errors } = await openNote();
  const prev = await page.evaluate(() => CHANGES[1].v);
  await seed(page, { cards, local: { seenV: prev } });
  await until(page, () => !$("wn").classList.contains("hid"));
  await page.click("#wnx");
  assert.equal((await facts(page)).shown, false);

  await page.evaluate(() => showWhatsNew(APPV, [CHANGES[0]]));
  await page.click("#wnall");
  await until(page, () => {
    const b = $("wnset").getBoundingClientRect();
    return b.height && b.top < innerHeight && b.bottom > 0;
  });
  await still(page, "#set");
  const s = await page.evaluate(() => ({
    note: !$("wn").classList.contains("hid"),
    sheet: !$("set").classList.contains("hid"),
    rows: [...document.querySelectorAll("#wnl details")].map((d) => ({ v: d.querySelector("summary b").textContent, open: d.open, date: d.querySelector("summary small").textContent })),
    first: [...document.querySelectorAll("#wnl details:first-child li")].map((e) => e.textContent),
    cats: [...document.querySelectorAll("#wnl details:first-child .wnc")].map((e) => e.textContent),
    seen: (() => {
      const b = $("wnset").getBoundingClientRect();
      return b.top < innerHeight && b.bottom > 0;
    })(),
    n: CHANGES.length,
  }));
  assert.equal(s.note, false);
  assert.equal(s.sheet, true);
  assert.equal(s.rows.length, s.n);
  assert.equal(s.rows[0].open, true);
  assert.ok(s.rows.slice(1).every((r) => !r.open), "older versions are folded");
  assert.match(s.rows[0].date, /^\d{1,2} [A-Z][a-z]{2} \d{4}$/);
  assert.ok(s.first.length > 0);
  assert.ok(s.cats.every((c) => ["New", "Changed", "Removed", "Fixed", "Security"].includes(c)), s.cats.join());
  assert.ok(s.seen, "What's new is scrolled into view");

  /* opening Settings again doesn't add the list twice */
  await page.evaluate(() => closeSettings());
  await page.waitForTimeout(400);
  await page.evaluate(() => openSettings());
  await page.waitForTimeout(200);
  assert.equal(await page.evaluate(() => document.querySelectorAll("#wnl details").length), s.n);
  assert.deepEqual(errors, []);
  await context.close();
});

/* v1.5.1: a device that ran an older version but has no book yet (its service worker was already running) */
test("a device with no books that ran an older version gets the note", async () => {
  const { page, context, errors } = await openNote();
  await until(page, () => localStorage.getItem("seenV") === APPV);
  await page.evaluate(async () => {
    localStorage.removeItem("seenV");
    await whatsNew(APPV, true);
  });
  const f = await facts(page);
  assert.equal(f.shown, true);
  assert.deepEqual(f.items, lines(f.changes[0]).slice(0, 5));
  assert.equal(f.seen, f.appv);
  assert.deepEqual(errors, []);
  await context.close();
});

/* v1.5.1: without a saved seenV the note would come back on every start */
test("when the browser won't save settings, the note stays hidden", async () => {
  const { page, context, errors } = await openNote();
  await seed(page, { cards });
  await until(page, () => !$("wn").classList.contains("hid"));
  const shown = await page.evaluate(async () => {
    hideWhatsNew();
    localStorage.removeItem("seenV");
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = () => {
      throw new Error("QuotaExceededError");
    };
    try {
      await whatsNew(APPV, true);
    }
    finally {
      Storage.prototype.setItem = set;
    }
    return !$("wn").classList.contains("hid");
  });
  assert.equal(shown, false);
  assert.deepEqual(errors, []);
  await context.close();
});

/* v1.8.0 changed only how the app is built: an update like that has nothing to tell */
test("an update with only behind-the-scenes changes shows no note, and remembers the version", async () => {
  const { page, context, errors } = await openApp(app);
  await seed(page, { cards });
  await until(page, () => localStorage.getItem("seenV") !== null);
  const f = await page.evaluate(async () => {
    hideWhatsNew();
    CHANGES[0].s = [];
    localStorage.setItem("seenV", CHANGES[1].v);
    await whatsNew(APPV, true);
    return { shown: !$("wn").classList.contains("hid"), seen: localStorage.getItem("seenV") };
  });
  assert.equal(f.shown, false);
  assert.equal(f.seen, await page.evaluate(() => APPV));
  assert.deepEqual(errors, []);
  await context.close();
});
