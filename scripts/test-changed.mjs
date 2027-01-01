/* Runs only the tests that the changes since origin/main can break, with a quiet reporter. CI still runs them all.
   For while you work: a push doesn't wait for them (scripts/hooks/pre-push). An app test file that fails runs once more on
   its own, as in CI. Test browsers left over from a run that was cut off are closed first (test-close.mjs). A test file that passed is skipped while the code is still exactly as
   it was then (test-results/passed.json): a change to any file but another test runs it again.

   npm run test:changed              build, then run them
   npm run test:changed -- --list    only say which
   npm run test:changed -- <ref>     compare with another commit
   npm run test:changed -- --again   run them all, passed before or not */
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { next } from "./test-ci.mjs";
import { sweep } from "./test-close.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

/* each src/ file and the tests that exercise it; tests/test-changed.test.mjs fails when a file is missing here */
export const SRC = {
  "accent": ["accent", "settings-pages", "sync"],
  "accounts": ["accounts", "accounts-safe"],
  "anki-import": ["data-safety", "word-info"],
  "answer-help": ["help", "practice"],
  "ask": ["ask", "one-ride", "study"],
  "answer": ["practice", "study", "review-log"],
  "book-pages": ["book-pages", "lesson", "book-audio", "marks"],
  "marks": ["marks", "accounts", "reset", "settings-and-backup", "storage"],
  "mark-tools": ["marks", "mark-notes", "book-pages", "book-audio"],
  "mark-notes": ["marks", "mark-notes", "mark-text"],
  "mark-text": ["mark-text", "mark-notes", "mark-pen"],
  "mark-pen": ["mark-pen", "mark-select"],
  "mark-select": ["mark-select"],
  "book-audio": ["book-audio"],
  "lesson": ["lesson", "stop", "book-audio"],
  "lesson-ink": ["lesson", "stop", "finish"],
  "lesson-steps": ["lesson", "stop", "ride", "one-ride"],
  "tone-rules": ["lesson", "stop"],
  "char-parts": ["lesson", "one-ride"],
  "extra-cards": ["lesson", "one-ride"],
  "mrt-trip": ["lesson"],
  "people": ["lesson", "ask"],
  "practise": ["practise", "lesson", "shell"],
  "stop": ["stop"],
  "reset": ["reset"],
  "day": ["one-ride", "ride"],
  "word-check": ["setup"],
  "start-lesson": ["setup", "ride", "sync", "reset"],
  "met": ["one-ride", "ride", "sync"],
  "ride": ["ride", "study", "one-ride"],
  "all-stats": ["stats", "screens"],
  "change-ride": ["line", "one-ride", "sync"],
  "cloud": ["sync", "marks", "sync-code", "reset", "accounts", "accounts-safe", "failures"],
  "config": ["sync", "failures"],
  "core": ["shell", "accounts", "accounts-safe", "study", "settings-and-backup", "lang", "failures", "whats-new"],
  "db": ["storage", "marks", "accounts", "accounts-safe", "data-safety", "review-log", "failures"],
  "deck-install": ["deck-list", "data-safety", "failures"],
  "dialog": ["shell", "data-safety"],
  "draw": ["draw"],
  "errors": ["errors"],
  "feedback": ["feedback"],
  "fsrs": ["study", "review-log"],
  "grading": ["grading", "practice"],
  "guide": ["guide"],
  "card-art": ["idcard"],
  "card-pics": ["idcard", "sync"],
  "page-turn": ["trip"],
  "book-covers": ["trip", "sync"],
  "board": ["trip", "deck-list"],
  "line-order": ["line-order", "trip", "deck-list", "sync", "reset"],
  "map-move": ["trip", "station", "speed"],
  "idcard": ["idcard", "study"],
  "home": ["screens", "shell", "line", "deck-list", "lang", "storage"],
  "ios-tip": ["ios-tip"],
  "led": ["train", "lesson", "screens", "speed"],
  "line-page": ["line", "trip", "station", "lesson", "book-pages", "book-audio"],
  "line-ticket": ["line", "trip", "station", "sync", "storage"],
  "ticket-art": ["line", "trip", "station"],
  "stamp-art": ["trip", "finish", "sync"],
  "own-stamps": ["trip", "finish", "lesson", "pwa"],
  "main": ["shell", "pwa", "whats-new"],
  "measure-words": ["measure-words"],
  "metro": ["metro", "line", "trip", "station"],
  "metro-map": ["trip", "station", "speed"],
  "navigation": ["shell", "study"],
  "preview": ["preview-mark"],
  "quiz": ["practice", "help", "study"],
  "sandbox": ["sandbox", "accounts-safe"],
  "save-file": ["settings-and-backup", "data-safety", "review-log"],
  "session-end": ["finish"],
  "session": ["study", "practice", "line"],
  "settings-sheet": ["settings-pages"],
  "settings": ["settings-and-backup", "settings-pages"],
  "sfx": ["finish"],
  "setup": ["setup", "shell"],
  "shell": ["shell", "devices", "setup"],
  "stamps": ["trip", "finish", "lang"],
  "stats": ["study", "line"],
  "sw": ["pwa", "release"],
  "zhuyin": ["zhuyin", "lesson", "line", "settings-pages"],
  "tone-colours": ["tones", "settings-pages", "sync"],
  "stroke-drill": ["stroke-drill", "reset", "sync", "settings-and-backup"],
  "tone-drill": ["finish", "settings-and-backup", "setup"],
  "train": ["train", "practice", "lesson"],
  "train-light": ["train", "settings-pages"],
  "tones": ["settings-and-backup", "practice"],
  "trip": ["trip", "station", "speed", "lang"],
  "whats-new": ["whats-new", "lang"],
  "word-info": ["word-info"],
};

/* other files; the first rule that matches wins. An empty list: nothing to run for it. */
const OTHER = [
  [/^(README|server\/README|CLAUDE)\.md$|^(docs|plan|\.claude)\//, []],
  [/^(css|fonts)\/|^index\.html$/, ["screens", "shell", "practice", "traditional", "lang", "accent", "tones"]],
  [/^(icons|sounds|vendor)\/|^manifest.*\.json$|^_headers$|^scripts\/build\.mjs$/, ["release", "pwa"]],
  [/^CHANGELOG\.md$|^scripts\/changelog\.mjs$/, ["release", "whats-new", "lang"]],
  [/^train\/|^scripts\/train-art\.mjs$/, ["train", "pwa"]],
  [/^data\//, ["word-info", "traditional"]],
  [/^decks\//, ["deck-list", "grading", "measure-words"]],
  [/^scripts\/preview-phone\.mjs$/, ["preview-phone"]],
  [/^scripts\/docs\.mjs$|^package\.json$/, ["docs"]],
  [/^scripts\/(test-|in-browsers)|^\.github\//, ["test-shards", "release", "docs", "test-close"]],
  [/^shared\/|^server\/(src|migrations|migrations-help)\//, ["sync", "sync-code", "reset", "accounts", "accounts-safe", "errors", "feedback"]],
  [/^server\//, []],
];

/** what to run for these changed files: app test names, whether the server's tests too, and what nothing covers */
export function pick(changed) {
  const tests = new Set();
  const unknown = [];
  let server = false;
  for (const f of changed) {
    if (/^(server|shared)\//.test(f) && f !== "server/README.md") {
      server = true;
    }
    const own = /^tests\/([\w-]+)\.test\.mjs$/.exec(f);
    const src = /^src\/([\w-]+)\.ts$/.exec(f);
    const found = own ? [own[1]] : src ? SRC[src[1]] : OTHER.find(([re]) => re.test(f))?.[1];
    if (!found) {
      unknown.push(f);
      continue;
    }
    for (const t of found) {
      tests.add(t);
    }
  }
  return { tests: [...tests].sort(), server, unknown };
}

const git = (...args) => execFileSync("git", args, { cwd: ROOT, encoding: "utf8" }).split("\n").filter(Boolean);

/** what a pass of one test file stands for: every file it could read (all but the other tests), and how it was run */
export function stamp(file, hashes, env) {
  const h = createHash("sha256").update(JSON.stringify([process.version, env.BROWSER, env.SKIP_SCREENSHOTS, env.SKIP_SPEED]));
  for (const [path, hash] of hashes) {
    if (path === file || !/^tests\/[\w-]+\.test\.mjs$/.test(path)) {
      h.update("\n" + path + " " + hash);
    }
  }
  return h.digest("hex");
}

/* every file as it is on disk now, not as committed: path and content hash */
function onDisk() {
  const paths = git("ls-files", "--cached", "--others", "--exclude-standard").sort()
    .filter((f) => existsSync(join(ROOT, f)) && statSync(join(ROOT, f)).isFile());
  const hashes = execFileSync("git", ["hash-object", "--stdin-paths"], { cwd: ROOT, input: paths.join("\n"), encoding: "utf8" }).split("\n");
  return paths.map((p, i) => [p, hashes[i]]);
}

/* the app's test files, one at a time, so each pass is kept even if the run is stopped; false only when one fails
   twice, or too many fail for it to be a flake */
function runApp(files, run, node, again) {
  const kept = join(ROOT, "test-results", "passed.json");
  mkdirSync(dirname(kept), { recursive: true });
  let passed = {};
  try {
    passed = JSON.parse(readFileSync(kept, "utf8"));
  } catch {
    // none yet
  }
  const one = (file) => {
    const before = stamp(file, onDisk(), process.env);
    const ok = run([...node, file], ROOT);
    // changed while it ran: the pass says nothing about either version
    if (ok && stamp(file, onDisk(), process.env) === before) {
      passed[file] = before;
    } else {
      delete passed[file];
    }
    writeFileSync(kept, JSON.stringify(passed, null, 2) + "\n");
    return ok;
  };
  const now = onDisk();
  const skip = again ? [] : files.filter((f) => passed[f] === stamp(f, now, process.env));
  if (skip.length) {
    console.log("passed on this code already: " + skip.map((f) => f.slice(6, -9)).join(" "));
  }
  const bad = files.filter((f) => !skip.includes(f) && !one(f));
  if (!bad.length) {
    return true;
  }
  if (next(1, bad) !== "retry") {
    return false;
  }
  console.log("\nonce more: " + bad.join(" "));
  const ok = bad.filter((f) => !one(f)).length === 0;
  if (ok) {
    console.log("\nflaky (failed, then passed on its own): " + bad.join(" "));
  }
  return ok;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const base = args.find((a) => !a.startsWith("--")) ?? "origin/main";
  const changed = [...git("diff", "--name-only", base), ...git("ls-files", "--others", "--exclude-standard")]
    .filter((f) => f !== "package-lock.json");
  const { tests, server, unknown } = pick(changed);
  const files = tests.map((t) => "tests/" + t + ".test.mjs").filter((f) => existsSync(join(ROOT, f)));
  console.log(changed.length + " files changed since " + base);
  console.log("app tests: " + (files.map((f) => f.slice(6, -9)).join(" ") || "none"));
  console.log("server tests: " + (server ? "yes" : "no"));
  if (unknown.length) {
    console.log("no tests picked for (CI covers): " + unknown.join(" "));
  }
  if (args.includes("--list")) {
    process.exit(0);
  }
  const old = sweep();
  if (old) {
    console.log("closed " + old + " test browsers left over from an earlier run");
  }
  const run = (argv, cwd) => spawnSync(process.execPath, argv, { cwd, stdio: "inherit" }).status === 0;
  const node = ["--import", "tsx", "--test", "--test-reporter=dot", "--test-timeout=600000"];
  let ok = true;
  if (server) {
    ok = run([...node, "test/*.test.ts"], join(ROOT, "server"));
  }
  if (files.length) {
    ok = run(["scripts/build.mjs"], ROOT) && runApp(files, run, node, args.includes("--again")) && ok;
  }
  process.exit(ok ? 0 : 1);
}
