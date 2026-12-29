/* CI's test run on one machine: the given files, AT_ONCE at a time (the machine has 4 cores), with the usual TAP output, each file's time in
   test-results/times.json (scripts/test-times.mjs, for the next run's split) and the files that failed in
   test-results/failed.json (scripts/test-failed.mjs).

   node scripts/test-ci.mjs <test files...>

   Files in ALONE measure speed, so they run by themselves, after the rest.

   A file that failed runs once more, on its own. If it passes then, the machine passes, and the run shows a warning
   that names the file as flaky, so it gets fixed rather than hidden. If it fails again, or more than MAX_RETRIES files
   failed (that is a real break, not a flake), the machine fails. Nothing is skipped. */
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const MAX_RETRIES = 3;
export const AT_ONCE = 2;
export const ALONE = ["tests/speed.test.mjs"];

/** the runs that make up a machine's share: the files that can share it, then those that can't; none empty */
export function batches(files) {
  return [
    { files: files.filter((f) => !ALONE.includes(f)), atOnce: AT_ONCE },
    { files: files.filter((f) => ALONE.includes(f)), atOnce: 1 },
  ].filter((b) => b.files.length > 0);
}

/* ms a test file may take (under the machine's own 12 minutes, so a freeze is named by its file) */
const FILE_LIMIT = 600_000;

/** node --test on the files; its exit code, and the files that failed */
function runTests(files, times, atOnce = 1) {
  mkdirSync("test-results", { recursive: true });
  /* the last batch's list must not be read as this one's */
  rmSync("test-results/failed.json", { force: true });
  const args = ["--import", "tsx", "--test", "--test-concurrency=" + atOnce, "--test-timeout=" + FILE_LIMIT,
    "--test-reporter=tap", "--test-reporter-destination=stdout",
    "--test-reporter=./scripts/test-times.mjs", "--test-reporter-destination=" + times,
    "--test-reporter=./scripts/test-failed.mjs", "--test-reporter-destination=test-results/failed.json", ...files];
  const r = spawnSync(process.execPath, args, { stdio: "inherit" });
  let bad = [];
  try {
    bad = JSON.parse(readFileSync("test-results/failed.json", "utf8"));
  } catch {
    // no list: the run itself broke, and its exit code says so
  }
  return { code: r.status ?? 1, bad };
}

/** every batch; the times of all of them in test-results/times.json, and every file that failed */
function runAll(files) {
  let code = 0;
  /* a batch that failed without naming a file broke as a whole: no retry can stand in for it */
  let broke = false;
  const bad = [];
  const secs = {};
  batches(files).forEach((b, i) => {
    const times = "test-results/times-" + i + ".part";
    const r = runTests(b.files, times, b.atOnce);
    code = code || r.code;
    broke = broke || (r.code !== 0 && r.bad.length === 0);
    bad.push(...r.bad);
    try {
      Object.assign(secs, JSON.parse(readFileSync(times, "utf8")));
    } catch {
      // the run broke before writing them: its exit code says so
    }
  });
  writeFileSync("test-results/times.json", JSON.stringify(secs, null, 2) + "\n");
  return { code, bad: broke ? [] : bad };
}

/** what to do after the first run: pass, fail, or retry these files */
export function next(code, bad) {
  if (code === 0) {
    return "pass";
  }
  if (!bad.length || bad.length > MAX_RETRIES) {
    return "fail";
  }
  return "retry";
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const files = process.argv.slice(2);
  const first = runAll(files);
  const step = next(first.code, first.bad);
  if (step !== "retry") {
    process.exit(step === "pass" ? 0 : 1);
  }
  console.log("\n# once more: " + first.bad.join(" "));
  // the retry's times stay out of the split: a retried file ran twice
  const again = runTests(first.bad, "test-results/times-retry.json");
  if (again.code !== 0) {
    process.exit(1);
  }
  for (const f of first.bad) {
    console.log("::warning file=" + f + ",title=Flaky test::" + f + " failed, then passed on its own. Fix it so it passes the first time.");
  }
}
