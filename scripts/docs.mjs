/* Keeps the docs from falling behind the code.
     node scripts/docs.mjs            warn which docs the changes since origin/main probably need (pre-push)
     node scripts/docs.mjs write      redo the generated lists in plan/GUIDE.md (the owner's readable guide)
   It only warns: a push is never refused. plan/ is private, so a clone without it (CI) skips its part. */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

/* code areas and the docs that describe them */
const AREAS = [
  [/^\.github\//, ["README.md", "plan/OPERATIONS.md"]],
  [/^(scripts\/|package\.json$)/, ["plan/DEV.md"]],
  [/^server\/(src|migrations|migrations-help)\/|^server\/wrangler/, ["server/README.md"]],
  [/^shared\/|^src\/(cloud|db|sw|errors|feedback|save-file)\.ts$/, ["plan/ARCHITECTURE.md"]],
];
/* a new or removed file also changes the file-by-file map */
const MAPPED = /^(src|scripts|tests)\//;

/* one line each, in plain words; tests/docs.test.mjs fails when something has none */
export const COMMANDS = {
  "build": "make the site in dist/",
  "serve": "open the app on this PC; saving a file rebuilds it",
  "preview:phone": "put the unpushed app on a link to open on a phone (add -- <name>)",
  "lint": "find code mistakes",
  "typecheck": "check the types",
  "test": "all app tests, Chrome engine",
  "test:webkit": "all app tests, iPhone engine",
  "test:changed": "only the tests your changes can break",
  "test:ci": "the tests as GitHub runs them",
  "test:screens": "screenshot tests only",
  "test:grading": "answer-checking tests only",
  "test:server": "server tests",
  "test:all": "types, server tests and app tests",
  "test:preview": "quick check of the Next site",
  "test:sync-live": "sync-code check against the live site",
  "ci:why": "why GitHub's checks are red",
  "changelog": "show the What's new lines users will see",
  "release-notes": "draft the next release's notes",
  "fonts": "download the fonts again",
  "icons": "redraw the app icons",
  "deck-index": "rebuild the list of books",
  "deck-meta": "rebuild word details from the books",
};
export const WORKFLOWS = {
  "test.yml": "every push: tests, then the Next (preview) site",
  "release.yml": "a new version: waits for your Approve, then goes live",
  "ci-autofix.yml": "red checks: re-runs, then tries a fix or opens an issue",
  "codeql.yml": "security scan: each release and Wednesdays",
  "lighthouse.yml": "speed and accessibility score of the Next site: Thursdays and after a release",
  "d1-backup.yml": "Mondays: encrypted copy of the sync database",
  "d1-restore-test.yml": "monthly: proves that copy can be restored",
  "error-digest.yml": "daily: emails you about new errors, waiting access requests and help messages",
};
export const SECRETS = {
  CLOUDFLARE_API_TOKEN: "lets GitHub deploy to Cloudflare",
  CLOUDFLARE_SITE_TOKEN: "smaller key, site uploads only (optional)",
  CLOUDFLARE_D1_TOKEN: "smaller key, database only (optional)",
  CLOUDFLARE_ACCOUNT_ID: "which Cloudflare account (optional)",
  CLAUDE_CODE_OAUTH_TOKEN: "lets the auto-fix use Claude (optional)",
  BACKUP_DEPLOY_KEY: "lets the backup write to the private repo",
  BACKUP_AGE_RECIPIENT: "public key the backup is locked with",
  BACKUP_AGE_IDENTITY: "the restore test's own key to open a backup",
};

/** what the workflows and package.json really have */
export function found(root = ROOT) {
  const dir = join(root, ".github", "workflows");
  const workflows = readdirSync(dir).filter((f) => f.endsWith(".yml")).sort();
  const yml = workflows.map((f) => readFileSync(join(dir, f), "utf8")).join("\n");
  const secrets = [...new Set([...yml.matchAll(/(?:secrets|vars)\.([A-Z][A-Z0-9_]+)/g)].map((m) => m[1]))]
    .filter((s) => s !== "GITHUB_TOKEN").sort();
  const commands = Object.keys(JSON.parse(readFileSync(join(root, "package.json"), "utf8")).scripts);
  return { commands, workflows, secrets };
}

/** docs the changed files call for that weren't changed. files: [{ path, status }] as git names them */
export function missing(files) {
  const changed = new Set(files.map((f) => f.path));
  const need = new Map();
  for (const { path, status } of files) {
    const docs = AREAS.filter(([re]) => re.test(path)).flatMap(([, d]) => d);
    if (/^[AD]/.test(status) && MAPPED.test(path)) {
      docs.push("README.md");
    }
    for (const doc of docs) {
      if (!changed.has(doc)) {
        need.set(doc, [...(need.get(doc) ?? []), path]);
      }
    }
  }
  return need;
}

function git(cwd, ...args) {
  return execFileSync("git", args, { cwd, encoding: "utf8" }).split("\n").filter(Boolean);
}

/** every file changed since a commit, the private plan/ repo's too (by that commit's time) */
export function changedSince(base) {
  const files = git(ROOT, "diff", "--name-status", "--no-renames", base).map((l) => {
    const [status, path] = l.split("\t");
    return { status, path };
  });
  const plan = join(ROOT, "plan");
  const hasPlan = existsSync(join(plan, ".git"));
  if (hasPlan) {
    const when = git(ROOT, "log", "-1", "--format=%cI", base)[0];
    const names = [
      ...git(plan, "log", "--since=" + when, "--name-only", "--format="),
      ...git(plan, "status", "--porcelain").map((l) => l.slice(3)),
    ];
    files.push(...names.map((n) => ({ status: "M", path: "plan/" + n })));
  }
  return { files, hasPlan };
}

export function report(base) {
  const { files, hasPlan } = changedSince(base);
  return [...missing(files)]
    .filter(([doc]) => hasPlan || !doc.startsWith("plan/"))
    .map(([doc, why]) => `  ${doc}  (${why.slice(0, 3).join(", ")}${why.length > 3 ? ", …" : ""})`);
}

/** the text between <!-- gen:name --> and <!-- /gen --> replaced */
export function fill(text, name, rows) {
  const re = new RegExp(`(<!-- gen:${name} -->)[\\s\\S]*?(<!-- /gen -->)`);
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  return text.replace(re, (all, a, b) => [a, ...rows, b].join(eol));
}

function write() {
  const guide = join(ROOT, "plan", "GUIDE.md");
  if (!existsSync(guide)) {
    return;
  }
  const have = found();
  const row = (map) => (name) => `- \`${name}\`: ${map[name] ?? "(no description: add it in scripts/docs.mjs)"}`;
  let text = readFileSync(guide, "utf8");
  text = fill(text, "commands", have.commands.map((c) => row(COMMANDS)(c).replace("`" + c, "`npm run " + c)));
  text = fill(text, "workflows", have.workflows.map(row(WORKFLOWS)));
  text = fill(text, "secrets", have.secrets.map(row(SECRETS)));
  writeFileSync(guide, text);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  write();
  if (process.argv[2] !== "write") {
    const lines = report(process.argv[2] ?? "origin/main");
    if (lines.length) {
      console.log("docs that may be out of date (only a warning):\n" + lines.join("\n"));
    }
  }
}
