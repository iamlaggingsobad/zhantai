/* Builds the site into dist/: what CI publishes to Cloudflare, and what the tests serve.

   - src/*.ts → dist/js/*.js: the TypeScript's types are blanked out with spaces (ts-blank-space), nothing else
     changes. Every line and column stays where it was, so an error report's "js/answer.js:120:9" is line 120,
     column 9 of src/answer.ts. index.html loads the scripts in its own order, as before.
   - dist/js/changelog.js (the app's What's new) is made from CHANGELOG.md (scripts/changelog.mjs).
   - dist/sw.js gets its lists filled in from what was built, so the service worker never caches a file that isn't
     published (v1.4.0) and never misses one: VERSION from app-version in index.html, CORE from the styles and
     scripts index.html loads (and data/), STATIC from icons/ and vendor/.
   - Everything else the page needs is copied as it is. decks/ (200 MB) only with --decks: CI's publish step uses it;
     the tests serve decks/ straight from the repo. Cloudflare refuses files over 25 MiB and every book is bigger, so
     each book is cut into parts of DECK_PART bytes (Book1.apkg.1, .2, …), and decks/index.json says how many
     (deck-install.ts joins them again).
   - _headers: response headers Cloudflare adds to every file. 404.html: Pages answers a missing file with it (and a
     404), instead of the app's page.

   npm run build             builds dist/
   npm run build -- --decks  the same, with decks/ (what CI publishes)
   BUILD_CHANNEL=next        labels the version as unreleased and lists the commits since the release in What's new
                             (CI's preview job; needs the tags and history) */
import { readFile, writeFile, readdir, mkdir, rm, cp, stat } from "node:fs/promises";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { execSync } from "node:child_process";
import { createHash } from "node:crypto";
import blank from "ts-blank-space";
import { build as changelog } from "./changelog.mjs";
import { unreleased } from "./release-notes.mjs";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
export const DIST = join(ROOT, "dist");
/* copied as they are */
const STATIC_FILES = ["index.html", "manifest.json", "manifest-next.json", "LICENSE", "THIRD_PARTY_NOTICES.md", "PRIVACY.md", "_headers", "404.html"];
/* the commit being built, shown in Settings and on the preview's strip: CI's GITHUB_SHA, else git, else "dev" */
export function buildId() {
  if (process.env.BUILD_ID) {
    return process.env.BUILD_ID;
  }
  if (process.env.GITHUB_SHA) {
    return process.env.GITHUB_SHA.slice(0, 7);
  }
  try {
    return execSync("git rev-parse --short=7 HEAD", { cwd: ROOT, stdio: ["ignore", "pipe", "ignore"] }).toString().trim() || "dev";
  } catch {
    return "dev";
  }
}
/* The version a Next or phone preview build shows, so it can be told from the release it comes after: v1.12.0-next.7
   (the next minor release, 7th commit since v1.11.0), v1.12.0-wip.<name> on a phone link. "" shows app-version as it
   is: any other build, and a release, which goes live exactly as the preview built it. since: commits since the
   app-version tag, null when there is no such tag yet (a release being made). */
export function versionLabel(version, channel, since) {
  if (!channel || (channel === "next" && !since)) {
    return "";
  }
  const [major, minor] = version.slice(1).split(".").map(Number);
  const base = since === null ? version : `v${major}.${minor + 1}.0`;
  return `${base}-${channel === "next" ? "next." + since : channel}`;
}

function commitsSince(tag) {
  try {
    return Number(execSync(`git rev-list --count refs/tags/${tag}..HEAD`, { cwd: ROOT, stdio: ["ignore", "pipe", "ignore"] }).toString().trim());
  } catch {
    return null;
  }
}

/* Next only: what changed since the release, for testers (What's new › Since the last release). From the commit
   subjects, so nothing is written by hand; a release build (no commits since its tag) and every other build get none. */
function sinceRelease(tag, since) {
  if (!since) {
    return null;
  }
  try {
    const subjects = execSync(`git log --format=%s --no-merges refs/tags/${tag}..HEAD`, { cwd: ROOT, stdio: ["ignore", "pipe", "ignore"] }).toString().split("\n").filter(Boolean);
    const s = unreleased(subjects);
    return s.length ? { since: tag, s } : null;
  } catch {
    return null;
  }
}

/* the largest part of a book: under Cloudflare's 25 MiB limit for one file, with room to spare */
export const DECK_PART = 20 * 1024 * 1024;
const STATIC_DIRS = ["css", "icons", "vendor", "fonts", "data", "train"];

const files = async (dir) => (await readdir(join(ROOT, dir), { withFileTypes: true })).filter((e) => e.isFile()).map((e) => e.name).sort();
const exists = (p) => stat(p).then((s) => s.isFile(), () => false);

/* the books into out/decks: a book over `part` bytes is cut into numbered parts (name.1, name.2, …), and index.json
   gets "parts" for it. A book that fits stays one file with no "parts", as before. */
export async function copyDecks(from, to, part = DECK_PART) {
  await mkdir(to, { recursive: true });
  const index = JSON.parse(await readFile(join(from, "index.json"), "utf8"));
  for (const b of index) {
    const buf = await readFile(join(from, b.name));
    if (buf.length !== b.size) {
      throw new Error(`decks/${b.name} is ${buf.length} bytes, decks/index.json says ${b.size}: run npm run deck-index`);
    }
    if (buf.length <= part) {
      await writeFile(join(to, b.name), buf);
      continue;
    }
    b.parts = Math.ceil(buf.length / part);
    for (let i = 0; i < b.parts; i++) {
      await writeFile(join(to, b.name + "." + (i + 1)), buf.subarray(i * part, (i + 1) * part));
    }
  }
  await writeFile(join(to, "index.json"), JSON.stringify(index, null, 1) + "\n");
  return index;
}

/* TypeScript → JavaScript, keeping every position. Syntax that can't simply be blanked out (enum, namespace,
   constructor parameter properties) is refused; tsconfig's erasableSyntaxOnly says the same while you type. */
export function strip(ts, name) {
  const bad = [];
  const js = blank(ts, (node) => bad.push(node));
  if (bad.length) {
    throw new Error(`${name}: TypeScript that can't be blanked out (enum, namespace, parameter property…): ${bad.map((n) => ts.slice(n.pos, n.end).trim().slice(0, 60)).join(" | ")}`);
  }
  return js;
}

/* the styles and scripts index.html loads, in order */
export function pageFiles(html) {
  const scripts = [...html.matchAll(/<script src="([^"]+)"/g)].map((m) => m[1]);
  /* fonts/fonts.css has its own <link> inside <noscript>: it is one of the fonts, cached with them (FONT_SET) */
  const styles = [...html.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map((m) => m[1]).filter((f) => f.startsWith("css/"));
  const version = /<meta name="app-version" content="(v\d+\.\d+\.\d+)">/.exec(html)?.[1];
  if (!version) {
    throw new Error('index.html has no <meta name="app-version" content="v1.2.3">');
  }
  return { scripts, styles, version };
}

/* src/sw.ts with its lists filled in. Each `declare const X: …;` line becomes `const X = …;` on the same line. */
export function fillSw(ts, lists) {
  let out = ts;
  for (const [name, value] of Object.entries(lists)) {
    const re = new RegExp(`^declare const ${name}: [^;]+;`, "m");
    if (!re.test(out)) {
      throw new Error(`src/sw.ts has no "declare const ${name}: …;" line to fill in`);
    }
    const v = Array.isArray(value) ? "[" + value.map((x) => JSON.stringify(x)).join(", ") + "]" : JSON.stringify(value);
    out = out.replace(re, `const ${name} = ${v};`);
  }
  return out;
}

/* the lists a service worker caches: CORE, STATIC and FONT_SET */
export function swList(sw, name) {
  const m = new RegExp(`const ${name} = (\\[[^\\]]*\\]);`).exec(sw);
  if (!m) {
    throw new Error(`sw.js has no ${name} list`);
  }
  return JSON.parse(m[1]);
}

export async function build({ decks = false, out = DIST } = {}) {
  const html = await readFile(join(ROOT, "index.html"), "utf8");
  const { scripts, styles, version } = pageFiles(html);

  /* every script and style is loaded by the page, and everything the page loads exists */
  const sources = (await files("src")).filter((f) => f.endsWith(".ts") && !f.endsWith(".d.ts") && f !== "sw.ts");
  for (const f of sources) {
    if (!scripts.includes("js/" + f.replace(/\.ts$/, ".js"))) {
      throw new Error(`src/${f} isn't loaded by index.html: add <script src="js/${f.replace(/\.ts$/, ".js")}"></script>`);
    }
  }
  for (const f of await files("css")) {
    if (f.endsWith(".css") && !styles.includes("css/" + f)) {
      throw new Error(`css/${f} isn't loaded by index.html`);
    }
  }

  await rm(out, { recursive: true, force: true });
  await mkdir(join(out, "js"), { recursive: true });
  for (const f of STATIC_FILES) {
    await cp(join(ROOT, f), join(out, f));
  }
  for (const d of STATIC_DIRS) {
    await cp(join(ROOT, d), join(out, d), { recursive: true });
  }
  const channel = process.env.BUILD_CHANNEL || "";
  const since = channel ? commitsSince(version) : null;
  const label = versionLabel(version, channel, since);
  if (decks) {
    await copyDecks(join(ROOT, "decks"), join(out, "decks"));
  }

  for (const s of scripts) {
    const m = /^js\/([\w-]+)\.js$/.exec(s);
    if (!m) {
      throw new Error(`index.html loads ${s}: scripts live in js/ (made from src/)`);
    }
    if (m[1] === "changelog") {
      await writeFile(join(out, s), await changelog(channel === "next" ? sinceRelease(version, since) : null));
      continue;
    }
    const ts = join(ROOT, "src", m[1] + ".ts");
    if (!(await exists(ts))) {
      throw new Error(`index.html loads ${s}, but there is no src/${m[1]}.ts`);
    }
    await writeFile(join(out, s), strip(await readFile(ts, "utf8"), `src/${m[1]}.ts`));
  }

  /* each style and script is asked for with a hash of what it holds (js/core.js?h=1a2b3c4d5e), so a page gets the files
     it was built with: the service worker saves them under that address. Before, an old saved page could be paired with
     newer scripts after a deploy, and Settings wouldn't open */
  const hashed = new Map();
  for (const f of [...styles, ...scripts]) {
    hashed.set(f, f + "?h=" + createHash("sha256").update(await readFile(join(out, f))).digest("hex").slice(0, 10));
  }
  let page = html.replace('<meta name="app-build" content="dev">', `<meta name="app-build" content="${buildId()}">`)
    .replace('<meta name="app-label" content="">', `<meta name="app-label" content="${label}">`);
  for (const [f, u] of hashed) {
    page = page.replace(`<script src="${f}"`, `<script src="${u}"`).replace(`<link rel="stylesheet" href="${f}"`, `<link rel="stylesheet" href="${u}"`);
  }
  await writeFile(join(out, "index.html"), page);

  const data = (await files("data")).map((f) => "data/" + f);
  const core = ["./", "index.html", "manifest.json", ...[...styles, ...scripts].map((f) => hashed.get(f)), ...data];
  const libs = [...(await files("icons")).map((f) => "icons/" + f), ...(await files("icons/ink")).map((f) => "icons/ink/" + f), ...(await files("icons/stamps")).map((f) => "icons/stamps/" + f), ...(await files("vendor")).map((f) => "vendor/" + f), ...(await files("vendor/zhuyin")).map((f) => "vendor/zhuyin/" + f)];
  /* the libraries and icons' cache is named for what they hold: a changed icon makes a new one, an unchanged
     set is kept across updates (it used to be a number bumped by hand). The train window's art (train/) is kept there
     too, a station when it is first ridden */
  const lh = createHash("sha256");
  for (const f of [...libs, ...(await files("train")).map((f) => "train/" + f)]) {
    lh.update(f + "\0").update(await readFile(join(ROOT, f))).update("\0");
  }
  const sw = strip(fillSw(await readFile(join(ROOT, "src", "sw.ts"), "utf8"), { VERSION: "learntw-" + version, BUILD: buildId(), LIBS: "learntw-libs-" + lh.digest("hex").slice(0, 10), CORE: core, STATIC: libs }), "src/sw.ts");
  await writeFile(join(out, "sw.js"), sw);

  /* the last check: a file the service worker caches on install but the site doesn't have fails the install, and
     installed copies quietly stay on the old version */
  for (const f of [...swList(sw, "CORE"), ...swList(sw, "STATIC"), ...swList(sw, "FONT_SET")]) {
    if (f !== "./" && !(await exists(join(out, f.split("?")[0])))) {
      throw new Error(`sw.js caches ${f}, but the build has no such file`);
    }
  }
  return { version, core, libs };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const t = Date.now();
  const { version, core } = await build({ decks: process.argv.includes("--decks") });
  console.log(`built ${version} into dist/ (${core.length} app files) in ${Date.now() - t} ms`);
}
