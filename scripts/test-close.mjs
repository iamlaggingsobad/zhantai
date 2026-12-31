/* Test browsers close by themselves, so nothing left behind keeps the computer busy (56 of them once did, for days):
   - watch(): a test program that launched a browser ends itself, browser included, when it has run too long or when what
     started it is gone (tests/helpers/app.mjs calls it);
   - sweep(): browsers whose test program was stopped too abruptly for that are closed by the next npm run test:changed. */
import { execFileSync } from "node:child_process";

/* longer than any test file may take (10 minutes, test-ci.mjs and test-changed.mjs) */
const LIMIT = +(process.env.TEST_CLOSE_MS || 15 * 60_000);

const alive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code === "EPERM";
  }
};

export function watch() {
  const began = Date.now();
  const boss = process.ppid;
  setInterval(() => {
    const why = Date.now() - began > LIMIT ? "ran over " + Math.round(LIMIT / 60_000) + " minutes" : alive(boss) ? "" : "what started it is gone";
    if (why) {
      console.error("test program closed: " + why);
      // Playwright closes its browsers as the program exits
      process.exit(1);
    }
  }, Math.min(5000, LIMIT)).unref();
}

/** of these processes ({ pid, ppid, at: when it started, exe }), Playwright's own browsers that nothing runs any more.
    A parent younger than its child is another program that got the old number */
export function orphans(list) {
  const by = new Map(list.map((p) => [p.pid, p]));
  return list.filter((p) => /[\\/]ms-playwright[\\/]/i.test(p.exe || "") && !(by.get(p.ppid)?.at <= p.at)).map((p) => p.pid);
}

/** closes them; Windows only (CI's machines are thrown away). Never a reason for the tests not to run */
export function sweep() {
  if (process.platform !== "win32") {
    return 0;
  }
  try {
    const ps = "Get-CimInstance Win32_Process | ForEach-Object { [pscustomobject]@{ pid = $_.ProcessId; ppid = $_.ParentProcessId; at = $_.CreationDate.ToFileTimeUtc() / 1e4; exe = $_.ExecutablePath } } | ConvertTo-Json -Compress";
    const out = execFileSync("powershell", ["-NoProfile", "-Command", ps], { encoding: "utf8", timeout: 20_000, maxBuffer: 1e8 });
    const old = orphans(JSON.parse(out));
    for (const pid of old) {
      try {
        execFileSync("taskkill", ["/PID", String(pid), "/T", "/F"], { stdio: "ignore" });
      } catch {}
    }
    return old.length;
  } catch {
    return 0;
  }
}
