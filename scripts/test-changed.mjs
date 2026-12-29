/* Runs only the tests that the changes since origin/main can break, with a quiet reporter. CI still runs them all.
   The pre-push hook runs it too (scripts/hooks/pre-push). An app test file that fails runs once more on its own, as
   in CI, so a flaky test doesn't hold up a push.

   npm run test:changed              build, then run them
   npm run test:changed -- --list    only say which
   npm run test:changed -- <ref>     compare with another commit */
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { next } from "./test-ci.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

/* each src/ file and the tests that exercise it; tests/test-changed.test.mjs fails when a file is missing here */
export const SRC = {
  "anki-import": ["data-safety", "word-info"],
  "answer-help": ["help", "practice"],
  "answer": ["practice", "study", "review-log"],
  "book-pages": ["book-pages", "lesson", "book-audio"],
  "book-audio": ["book-audio"],
  "lesson": ["lesson", "stop", "book-audio"],
  "stop": ["stop"],
  "ride": ["ride", "study"],
  "cloud": ["sync", "sync-code", "failures"],
  "config": ["sync", "failures"],
  "core": ["shell", "study", "settings-and-backup", "lang", "failures", "whats-new"],
  "db": ["storage", "data-safety", "review-log", "failures"],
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
  "map-move": ["trip", "speed"],
  "idcard": ["idcard", "study"],
  "home": ["screens", "shell", "line", "deck-list", "lang"],
  "ios-tip": ["ios-tip"],
  "landmarks": ["trip", "metro"],
  "led": ["train", "lesson", "screens", "speed"],
  "line-page": ["line", "trip", "lesson", "book-pages", "book-audio"],
  "line-ticket": ["line", "trip", "sync"],
  "ticket-art": ["line", "trip"],
  "stamp-art": ["trip", "finish", "sync"],
  "main": ["shell", "pwa", "whats-new"],
  "measure-words": ["measure-words"],
  "metro": ["metro", "line", "trip"],
  "metro-map": ["trip", "speed"],
  "navigation": ["shell", "study"],
  "preview": ["preview-mark"],
  "quiz": ["practice", "help", "study"],
  "sandbox": ["sandbox"],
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
  "tone-drill": ["finish", "settings-and-backup", "setup"],
  "train": ["train", "practice", "lesson"],
  "tones": ["settings-and-backup", "practice"],
  "trip": ["trip", "speed", "lang"],
  "whats-new": ["whats-new", "lang"],
  "word-info": ["word-info"],
};

/* other files; the first rule that matches wins. An empty list: nothing to run for it. */
const OTHER = [
  [/^(README|server\/README|CLAUDE)\.md$|^(docs|plan|\.claude)\//, []],
  [/^(css|fonts)\/|^index\.html$/, ["screens", "shell", "practice", "traditional", "lang"]],
  [/^(icons|sounds|vendor)\/|^manifest.*\.json$|^_headers$|^scripts\/build\.mjs$/, ["release", "pwa"]],
  [/^CHANGELOG\.md$|^scripts\/changelog\.mjs$/, ["release", "whats-new", "lang"]],
  [/^train\/|^scripts\/train-art\.mjs$/, ["train", "pwa"]],
  [/^data\//, ["word-info", "traditional"]],
  [/^decks\//, ["deck-list", "grading", "measure-words"]],
  [/^scripts\/preview-phone\.mjs$/, ["preview-phone"]],
  [/^scripts\/docs\.mjs$|^package\.json$/, ["docs"]],
  [/^scripts\/(test-|in-browsers)|^\.github\//, ["test-shards", "release", "docs"]],
  [/^shared\/|^server\/(src|migrations)\//, ["sync", "sync-code", "errors", "feedback"]],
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

/* the app's test files; false only when they fail twice, or too many fail for it to be a flake */
function runApp(files, run, node) {
  const list = join("test-results", "failed.json");
  mkdirSync(join(ROOT, "test-results"), { recursive: true });
  rmSync(join(ROOT, list), { force: true });
  const passed = run([...node, "--test-reporter-destination=stdout", "--test-reporter=./scripts/test-failed.mjs",
    "--test-reporter-destination=" + list, "--test-concurrency=1", ...files], ROOT);
  if (passed) {
    return true;
  }
  let bad = [];
  try {
    bad = JSON.parse(readFileSync(join(ROOT, list), "utf8"));
  } catch {
    // no list: the run itself broke
  }
  if (next(1, bad) !== "retry") {
    return false;
  }
  console.log("\nonce more: " + bad.join(" "));
  const again = run([...node, "--test-concurrency=1", ...bad], ROOT);
  if (again) {
    console.log("\nflaky (failed, then passed on its own): " + bad.join(" "));
  }
  return again;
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
  const run = (argv, cwd) => spawnSync(process.execPath, argv, { cwd, stdio: "inherit" }).status === 0;
  const node = ["--import", "tsx", "--test", "--test-reporter=dot"];
  let ok = true;
  if (server) {
    ok = run([...node, "test/*.test.ts"], join(ROOT, "server"));
  }
  if (files.length) {
    ok = run(["scripts/build.mjs"], ROOT) && runApp(files, run, node) && ok;
  }
  process.exit(ok ? 0 : 1);
}
