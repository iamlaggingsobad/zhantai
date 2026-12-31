/* The CI split of the test files between machines (scripts/test-shards.mjs): balanced by each file's time, no more
   machines than help, new files guessed, times averaged run to run; and every browser test runs in Playwright's image.
   No browser. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { image } from "../scripts/in-browsers.mjs";
import { next, batches, ALONE, AT_ONCE, MAX_RETRIES } from "../scripts/test-ci.mjs";
import { longestFirst, plan, matrix, merge, testFiles, MAX_MACHINES, DEFAULT_MACHINES, SEED } from "../scripts/test-shards.mjs";

const files = (n) => Array.from({ length: n }, (_, i) => `tests/f${String(i).padStart(2, "0")}.test.mjs`);

test("longest first: the slowest files are spread out and the machines come out even", () => {
  const secs = { "a": 60, "b": 40, "c": 30, "d": 30, "e": 20, "f": 10, "g": 10 };
  const shards = longestFirst(secs, 3);
  assert.deepEqual(shards.map((s) => s.secs).sort((x, y) => x - y), [60, 70, 70]);
  assert.deepEqual(shards.flatMap((s) => s.files).sort(), Object.keys(secs), "every file once");
});

test("it takes the fewest machines that reach the slowest file, and no more than the free limit", () => {
  const fs = files(10);
  const known = Object.fromEntries(fs.map((f, i) => [f, i === 0 ? 60 : 20]));
  const { shards } = plan(fs, known);
  assert.equal(shards.length, 4, "60 + 9 × 20 = 240 s: four machines of about 60 s");
  assert.ok(Math.max(...shards.map((s) => s.secs)) <= 70);
  const many = files(200);
  assert.equal(plan(many, Object.fromEntries(many.map((f) => [f, 30]))).shards.length, MAX_MACHINES);
});

test("a new file counts as a typical one; with no times at all the files are dealt out evenly", () => {
  const fs = files(9);
  const known = Object.fromEntries(fs.slice(0, 8).map((f, i) => [f, 10 + i]));
  const { shards, guessed } = plan(fs, known);
  assert.equal(guessed, false);
  const total = shards.reduce((a, s) => a + s.secs, 0);
  assert.equal(total, 10 + 11 + 12 + 13 + 14 + 15 + 16 + 17 + 13.5, "the new file counts as the median, 13.5 s");
  const none = plan(fs, {});
  assert.equal(none.guessed, true);
  assert.equal(none.shards.length, DEFAULT_MACHINES);
  assert.deepEqual(none.shards.map((s) => s.files.length).sort(), [2, 2, 2, 3]);
});

test("the matrix names each machine, and the saved times average with the last run and forget removed files", async () => {
  const fs = files(4);
  const m = matrix(fs, { chromium: Object.fromEntries(fs.map((f) => [f, 5])) });
  assert.match(m[0].name, /^Chromium 1\/\d$/);
  assert.ok(m.some((e) => e.browser === "webkit" && /^WebKit, iPhone 1\/\d$/.test(e.name)));
  const saved = { chromium: { [fs[0]]: 10, "tests/gone.test.mjs": 3 } };
  const out = merge(saved, { chromium: { [fs[0]]: 20, [fs[1]]: 7 } }, fs);
  assert.deepEqual(out.chromium, { [fs[0]]: 15, [fs[1]]: 7 });
  const seed = JSON.parse(await readFile(SEED, "utf8"));
  const all = await testFiles();
  assert.ok(Object.keys(seed.webkit).every((f) => all.includes(f)), "the seed times name only test files that exist");
});

test("CI runs the app tests on the planned machines, Next waits for the quick checks, and the database and a release for every test", async () => {
  const ci = await readFile(new URL("../.github/workflows/test.yml", import.meta.url), "utf8");
  assert.match(ci, /\n  app:\n[^]*?needs: \[plan\][^]*?include: \$\{\{ fromJSON\(needs\.plan\.outputs\.matrix\) \}\}/);
  assert.match(ci, /npm run test:ci -- \$\{\{ matrix\.files \}\}/);
  assert.match(ci, /\n  admin:\n[^\n]*\n\s+needs: \[server, app\]/);
  /* the Next site: after lint, types and the server's tests; an older commit never replaces a newer one */
  assert.match(ci, /\n  preview:\n[^\n]*\n\s+needs: \[server\]\n/);
  assert.match(ci.slice(ci.indexOf("\n  server:"), ci.indexOf("\n  plan:")), /npm run lint\n\s+npm run typecheck\n/);
  assert.match(ci, /"\$newest" -gt "\$GITHUB_RUN_NUMBER"/);
  /* a release starts only from a CI run that passed (release.yml) */
  const rel = await readFile(new URL("../.github/workflows/release.yml", import.meta.url), "utf8");
  assert.match(rel, /workflows: \[CI\][^]*?conclusion == 'success'/);
  /* every browser test runs in Playwright's image, never after an install from the Ubuntu mirrors */
  assert.doesNotMatch(ci + rel, /playwright install/);
  assert.equal(ci.match(/node scripts\/in-browsers\.mjs npm run test:(ci|preview)/g).length, 2);
  assert.equal(rel.match(/node scripts\/in-browsers\.mjs npm run test:sync-live/g).length, 1);
});

test("the browsers' image is the Playwright the tests use", async () => {
  const pkg = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
  assert.equal(image(), "mcr.microsoft.com/playwright:v" + pkg.devDependencies.playwright + "-resolute");
});

test("a draft pull request's plan has Chromium machines only", async () => {
  const fs = files(6);
  const t = Object.fromEntries(fs.map((f) => [f, 10]));
  const all = matrix(fs, { chromium: t, webkit: t });
  const draft = matrix(fs, { chromium: t, webkit: t }, ["chromium"]);
  assert.ok(all.some((e) => e.browser === "webkit"));
  assert.ok(draft.length > 0 && draft.every((e) => e.browser === "chromium"));
  const ci = await readFile(new URL("../.github/workflows/test.yml", import.meta.url), "utf8");
  assert.match(ci, /types: \[opened, synchronize, reopened, ready_for_review\]/, "marking a pull request ready runs both browsers");
  assert.match(ci, /test-shards\.mjs plan \S+ \$\{\{ github\.event\.pull_request\.draft && 'chromium' \|\| '' \}\}/);
});

test("a test file that fails runs once more; more than a few failing is a real break", () => {
  assert.equal(next(0, []), "pass");
  assert.equal(next(1, ["tests/a.test.mjs"]), "retry");
  assert.equal(next(1, files(MAX_RETRIES + 1)), "fail");
  assert.equal(next(1, []), "fail", "a run that broke without a failing file");
});

test("a machine runs its files two at once, and the speed check alone, after them", async () => {
  assert.deepEqual(batches(["tests/a.test.mjs", ALONE[0], "tests/b.test.mjs"]), [
    { files: ["tests/a.test.mjs", "tests/b.test.mjs"], atOnce: AT_ONCE },
    { files: [ALONE[0]], atOnce: 1 },
  ]);
  assert.deepEqual(batches(["tests/a.test.mjs"]), [{ files: ["tests/a.test.mjs"], atOnce: AT_ONCE }]);
  const all = await testFiles();
  assert.ok(ALONE.every((f) => all.includes(f)), "the files that run alone exist");
});
