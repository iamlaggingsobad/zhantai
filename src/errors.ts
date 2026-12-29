/* LearnTW · Error reports: when the app hits an error nobody caught, it sends a short report to the account server
   (POST /errors, server/src/errors.ts), so bugs that only happen on someone's phone still get seen and fixed.
   Loaded right after config.js, so it also catches errors while the other scripts load.

   - Sent: the error message, the file and line, the stack, the app version and build (v1.12.0-next.7+abc1234) and
     the browser (e.g. "Chrome 131 Android").
     Never progress, decks, answers, the account or a device id. Emails, tokens, long numbers and URL queries are
     cut out first (errScrub; the server does it again).
   - The same error is counted, not sent twice; at most ERR_MAX errors per visit; the same error is sent again from
     this device at most once a day. Errors from browser extensions and other sites' scripts are ignored.
   - Off when src/config.ts has no api, and when a copy running on this computer would report to the live server.
   To read the reports: `npm run errors` in server/. */

const ERR_MAX = 5;
/* errors are gathered for this long, then sent together */
const ERR_WAIT = 4000;
/* the same error is sent again from this device at most once a day */
const ERR_AGAIN = 864e5;
const ERR_V = (document.querySelector<HTMLMetaElement>('meta[name="app-version"]') || {} as { content?: string }).content || "";
/* the build (preview.ts), so the admin panel tells Next and phone previews from live: v1.12.0-next.7+abc1234 */
const ERR_L = typeof APP_FULL === "string" ? APP_FULL : ERR_V;
/* "https://zhantai-app.pages.dev/": cut from file names, so they read js/answer.js */
const ERR_BASE = location.href.replace(/[?#].*$/, "").replace(/[^/]*$/, "");
/* errors waiting to be sent, by hash (h); n: how many times it happened */
const errQ = new Map<string, ErrorItem & { h: string }>();
let errCount = 0;
let errTimer = 0;

const errLocal = (h: string) => /^(localhost|127\.0\.0\.1|\[::1\])$/.test(h);
function errOn(): boolean {
  if (typeof CLOUD === "undefined" || !CLOUD.api || !/^v\d+\.\d+\.\d+$/.test(ERR_V) || !/^https?:$/.test(location.protocol)) {
    return false;
  }
  try {
    /* a copy running on this computer only reports to a server on this computer */
    return !errLocal(location.hostname) || errLocal(new URL(CLOUD.api).hostname);
  }
  catch (e) {
    return false;
  }
}

/* removes anything personal a message or stack could carry (the same rules as scrub() in server/src/errors.ts) */
function errScrub(s: unknown): string {
  return String(s || "")
    .split(ERR_BASE).join("")
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, "<email>")
    .replace(/(https?:\/\/[^\s?#)]*)[?#][^\s)]*/g, "$1")
    .replace(/(bearer\s+)\S+/gi, "$1<token>")
    .replace(/eyJ[\w-]*\.[\w-]*(\.[\w-]*)?/g, "<token>")
    .replace(/[A-Za-z0-9_+=-]{24,}/g, t => (/\d/.test(t) && /[A-Za-z]/.test(t) ? "<token>" : t))
    .replace(/\d{9,}/g, "<n>");
}

/* "Chrome 131 Android": enough to tell which browser an error happens in, nothing more */
function errBrowser(): string {
  const ua = navigator.userAgent;
  const m = /(Edg|Firefox|SamsungBrowser|Chrome)\/(\d+)/.exec(ua) || /Version\/(\d+).*(Safari)/.exec(ua);
  let b = "";
  if (m) {
    b = m[2] === "Safari" ? "Safari " + m[1] : (m[1] === "Edg" ? "Edge" : m[1]) + " " + m[2];
  }
  const os = /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iOS" : /Windows/.test(ua) ? "Windows" : /Mac OS/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "";
  return (b + " " + os).trim();
}

/* a short hash, so the list of errors already sent stays small */
function errHash(s: string): string {
  let h = 5381;
  for (let i = 0; i < s.length; i++) {
    h = (h * 33 + s.charCodeAt(i)) | 0;
  }
  return (h >>> 0).toString(36);
}

/* errors this device already sent in the last day: { hash: time } */
function errSeen(): Record<string, number> {
  try {
    const o = JSON.parse(localStorage.getItem("errSent") || "{}");
    return o && typeof o === "object" ? o : {};
  }
  catch (e) {
    return {};
  }
}

function errMark(list: { h: string }[]): void {
  const seen = errSeen();
  const now = Date.now();
  for (const k in seen) {
    if (!(now - seen[k] < ERR_AGAIN)) {
      delete seen[k];
    }
  }
  list.forEach(e => {
    seen[e.h] = now;
  });
  try {
    localStorage.setItem("errSent", JSON.stringify(seen));
  }
  catch (e) {
  }
}

/* the last few errors this visit, scrubbed, for Settings › Send feedback (src/feedback.ts) to offer with a message;
   kept even where reports are off, since the person sees them before sending */
const errRecent: string[] = [];

/* k: "error" or "rejection"; file/line/col: where it happened, when the browser says */
function errAdd(k: ErrorItem["k"], msg: string, file: string, line: number, col: number, stack: unknown): void {
  /* the files' hashes (js/answer.js?h=…, scripts/build.mjs): the report says the file */
  const bare = (x: unknown) => String(x || "").replace(/\?h=[0-9a-f]+/g, "");
  file = bare(file);
  stack = bare(stack);
  errRecent.push(new Date().toTimeString().slice(0, 8) + " " + errScrub(msg).slice(0, 160) + (file ? " (" + errScrub(file) + ":" + (line || 0) + ")" : ""));
  if (errRecent.length > 8) {
    errRecent.shift();
  }
  if (!errOn()) {
    return;
  }
  const st = String(stack || "");
  /* other sites' scripts (Google sign-in) and browser extensions: not ours to fix, and "Script error." has no details */
  if (/^Script error\.?$/.test(msg) || /-extension:\/\//.test(st) || (file && !String(file).startsWith(location.origin))) {
    return;
  }
  let s = file ? errScrub(file) + ":" + (line || 0) + ":" + (col || 0) : "";
  if (!s) {
    /* a rejection has no file: take the first of our own files from its stack */
    const f = /(js\/[\w.-]+\.js:\d+:\d+)/.exec(errScrub(st));
    s = f ? f[1] : "";
  }
  const m = errScrub(msg).slice(0, 300) || "(no message)";
  const h = errHash([ERR_L, k, m, s].join("|"));
  const q = errQ.get(h);
  if (q) {
    q.n = Math.min(q.n + 1, 1000);
    return;
  }
  if (errCount >= ERR_MAX || Date.now() - (errSeen()[h] || 0) < ERR_AGAIN) {
    return;
  }
  errCount++;
  errQ.set(h, { h, k, m, s, st: errScrub(st).split("\n").slice(0, 12).join("\n").slice(0, 1500), n: 1 });
  if (!errTimer) {
    errTimer = setTimeout(errFlush, ERR_WAIT);
  }
}

function errFlush(): void {
  clearTimeout(errTimer);
  errTimer = 0;
  if (!errQ.size) {
    return;
  }
  const list = [...errQ.values()];
  errQ.clear();
  const body: ErrorReport = { v: ERR_V, l: ERR_L, b: errBrowser(), e: list.map(({ k, m, s, st, n }) => ({ k, m, s, st, n })) };
  /* keepalive: the report still goes out when the app is being closed */
  fetch(CLOUD.api.replace(/\/$/, "") + "/errors", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), keepalive: true, credentials: "omit" })
    .then(r => {
      if (r.ok) {
        errMark(list);
      }
    })
    .catch(() => {
    });
}

addEventListener("error", e => {
  /* a file that failed to load has no message: the app reports those itself */
  if (e.message) {
    errAdd("error", e.message, e.filename, e.lineno, e.colno, e.error && e.error.stack);
  }
});
addEventListener("unhandledrejection", e => {
  const r = e.reason;
  errAdd("rejection", (r && r.message) || String(r), "", 0, 0, r && r.stack);
});
/* leaving the app: send what was gathered now rather than lose it */
addEventListener("pagehide", errFlush);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") {
    errFlush();
  }
});
