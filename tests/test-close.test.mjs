/* Test browsers close by themselves (scripts/test-close.mjs): a test program that runs too long, or whose starter is gone, ends and
   takes its browser with it; only browsers nothing runs any more are swept up. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { ROOT } from "./helpers/app.mjs";
import { orphans } from "../scripts/test-close.mjs";

/* a process that ended but whose new parent (init, after its starter was killed) never collects it stays a zombie, which
   process.kill(pid, 0) still counts as there; on Linux /proc tells it apart */
const zombie = (pid) => {
  try {
    return /^\d+ \(.*\) Z/.test(readFileSync("/proc/" + pid + "/stat", "utf8"));
  } catch {
    return false;
  }
};
const alive = (pid) => {
  try {
    process.kill(pid, 0);
    return !zombie(pid);
  } catch {
    return false;
  }
};
const gone = async (pid) => {
  for (let i = 0; i < 150 && alive(pid); i++) await new Promise((r) => setTimeout(r, 100));
  return !alive(pid);
};
/* a test program that opens a browser and then hangs; it prints its own number once the browser is up */
const HANGS = `import { launch } from "./tests/helpers/app.mjs"; const b = await launch(); await b.newPage(); console.log("up " + process.pid); setInterval(() => {}, 1000);`;
const node = (code, env = {}) => spawn(process.execPath, ["--input-type=module", "-e", code], { cwd: ROOT, env: { ...process.env, ...env }, stdio: ["ignore", "pipe", "inherit"] });
const says = (p) => new Promise((ok) => p.stdout.on("data", (d) => /up (\d+)/.test(d) && ok(+/up (\d+)/.exec(d)[1])));

test("a test program that hangs ends itself", async () => {
  const p = node(HANGS, { TEST_CLOSE_MS: "4000" });
  const pid = await says(p);
  assert.ok(await gone(pid));
  assert.equal(p.exitCode, 1);
});

test("a test program whose starter was stopped ends itself", async () => {
  const boss = node(`import { spawn } from "node:child_process"; spawn(process.execPath, ["--input-type=module", "-e", ${JSON.stringify(HANGS)}], { stdio: "inherit" }); setInterval(() => {}, 1000);`);
  const pid = await says(boss);
  assert.ok(alive(pid));
  boss.kill("SIGKILL");
  assert.ok(await gone(pid));
});

test("only Playwright's browsers that nothing runs any more are swept up", () => {
  const pw = "C:\\Users\\x\\AppData\\Local\\ms-playwright\\chromium-1\\chrome.exe";
  assert.deepEqual(orphans([
    { pid: 1, ppid: 0, at: 1, exe: "node.exe" },
    { pid: 2, ppid: 1, at: 5, exe: pw },
    { pid: 3, ppid: 2, at: 6, exe: pw },
    { pid: 4, ppid: 99, at: 7, exe: pw },
    { pid: 5, ppid: 6, at: 8, exe: pw },
    { pid: 6, ppid: 1, at: 9, exe: "notepad.exe" },
    { pid: 7, ppid: 99, at: 7, exe: "C:\\Program Files\\Google\\Chrome\\chrome.exe" },
    { pid: 8, ppid: 99, at: 7, exe: null },
  ]), [4, 5]);
});
