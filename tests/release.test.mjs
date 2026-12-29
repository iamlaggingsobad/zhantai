/* Release check: the things that are easy to forget when making a version. Runs without a browser, on the built site
   (dist/, npm run build: npm test builds first). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir, stat } from "node:fs/promises";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DIST = join(ROOT, "dist");

const read = (p) => readFile(join(ROOT, p), "utf8");
const exists = (p, root = ROOT) => stat(join(root, p)).then((s) => s.isFile(), () => false);
const html = await read("index.html");
const sw = await readFile(join(DIST, "sw.js"), "utf8").catch(() => {
  throw new Error("dist/ has no built site: run npm run build (npm test does it first)");
});

/* a list such as `const CORE = ["a", "b"];` from sw.js */
function swList(name) {
  const m = new RegExp(`const ${name} = (\\[[^\\]]*\\]);`).exec(sw);
  assert.ok(m, `sw.js has no ${name} list`);
  return JSON.parse(m[1]);
}
function swConst(name) {
  const m = new RegExp(`const ${name} = "([^"]+)";`).exec(sw);
  assert.ok(m, `sw.js has no ${name}`);
  return m[1];
}
/* versions are vMAJOR.MINOR.PATCH, chosen by what a release holds: see "CHANGELOG.md follows the version rules" */
const SEMVER = /^v(\d+)\.(\d+)\.(\d+)$/;
const appVersion = () => /<meta name="app-version" content="(v[^"]+)">/.exec(html)?.[1];
const CATEGORIES = ["Added", "Changed", "Removed", "Fixed", "Security"];
const onDisk = async (dir, ext) => (await readdir(join(ROOT, dir))).filter((f) => f.endsWith(ext)).map((f) => `${dir}/${f}`);

test("the built service worker's VERSION matches the app-version in index.html (a stale dist/ fails here)", () => {
  const v = appVersion();
  assert.ok(v, "index.html has no <meta name=\"app-version\" content=\"v1.2.3\">");
  assert.match(v, SEMVER, `app-version must look like v1.2.3 (got ${v})`);
  assert.equal(swConst("VERSION"), `learntw-${v}`);
});

test("the Content Security Policy allows the inline script, and nothing else is inline", async () => {
  const { createHash } = await import("node:crypto");
  const csp = /<meta http-equiv="Content-Security-Policy" content="([^"]+)">/.exec(html);
  assert.ok(csp, "index.html has a CSP");
  assert.ok(html.indexOf(csp[0]) < html.indexOf("<script"), "the CSP comes before every script");
  const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  for (const js of inline) {
    const h = createHash("sha256").update(js).digest("base64");
    assert.ok(csp[1].includes(`'sha256-${h}'`), `the CSP has no hash for inline script: ${js.slice(0, 60)}… (want sha256-${h})`);
  }
  assert.doesNotMatch(html, /<[a-z][^>]*\son[a-z]+=/i, "no inline event handlers (onclick=…): the CSP blocks them");
  assert.doesNotMatch(csp[1], /'unsafe-eval'|script-src[^;]*'unsafe-inline'/, "scripts stay locked down");
});

/* the release sections of CHANGELOG.md, newest first, each with its ### categories */
async function releases() {
  const log = await read("CHANGELOG.md");
  const heads = [...log.matchAll(/^## (v\d+\.\d+\.\d+) · .*$/gm)];
  const before = log.search(/^## Before /m);
  const last = before === -1 ? log.length : before;
  return heads.map((h, i) => {
    const body = log.slice(h.index + h[0].length, heads[i + 1] ? heads[i + 1].index : last);
    return { version: h[1], cats: [...body.matchAll(/^### (.+)$/gm)].map((m) => m[1].trim()) };
  });
}

test("CHANGELOG.md starts with this version", async () => {
  const [top] = await releases();
  assert.ok(top, "CHANGELOG.md has no '## v1.2.3 · YYYY-MM-DD' heading");
  assert.equal(top.version, appVersion(), "add a '## v1.2.3 · YYYY-MM-DD' section to CHANGELOG.md for this version");
});

/* PATCH (1.2.3 → 1.2.4): only Fixed and Security. MINOR (1.2.3 → 1.3.0): anything new or changed that old data
   and other devices still work with. MAJOR (1.2.3 → 2.0.0): saved data, backups or sync change in a way an older
   copy can't handle, or a feature is removed. Each release goes up exactly one step from the one before. */
test("CHANGELOG.md follows the version rules", async () => {
  const list = await releases();
  for (const { version, cats } of list) {
    assert.ok(cats.length > 0, `${version} has no '### Added/Changed/Removed/Fixed/Security' section`);
    for (const c of cats) {
      assert.ok(CATEGORIES.includes(c), `${version}: '### ${c}' isn't one of ${CATEGORIES.join(", ")}`);
    }
  }
  for (let i = 0; i + 1 < list.length; i++) {
    const [, ma, mi, pa] = SEMVER.exec(list[i].version).map(Number);
    const [, pma, pmi, ppa] = SEMVER.exec(list[i + 1].version).map(Number);
    const step = ma === pma + 1 && mi === 0 && pa === 0 ? "major"
      : ma === pma && mi === pmi + 1 && pa === 0 ? "minor"
      : ma === pma && mi === pmi && pa === ppa + 1 ? "patch" : null;
    assert.ok(step, `${list[i].version} must be the next patch, minor or major after ${list[i + 1].version}`);
    const cats = list[i].cats;
    if (step === "patch") {
      const extra = cats.filter((c) => c !== "Fixed" && c !== "Security");
      assert.deepEqual(extra, [], `${list[i].version} is a patch but has ${extra.join(", ")}: make it ${ma}.${mi + 1}.0`);
    }
    if (cats.includes("Removed")) {
      assert.equal(step, "major", `${list[i].version} removes something: make it ${ma + 1}.0.0`);
    }
  }
});

/* the app's What's new is made from CHANGELOG.md by the build */
test("the built js/changelog.js is made from this CHANGELOG.md", async () => {
  const { build, OUT } = await import("../scripts/changelog.mjs");
  const now = (await readFile(join(DIST, OUT), "utf8")).replace(/\r\n?/g, "\n");
  assert.equal(now, await build(), `dist/${OUT} is out of date: run npm run build`);
  const top = /"v": "(v[^"]+)"/.exec(now)?.[1];
  assert.equal(top, appVersion(), `${OUT} must start with this version`);
});

test("every src/ script and css/ file is loaded by index.html and cached by the service worker, in the same order", async () => {
  /* CORE names each file with a hash of what it holds (?h=) */
  const core = swList("CORE").map((f) => f.split("?")[0]);
  const scripts = [...html.matchAll(/<script src="([^"]+)"/g)].map((m) => m[1]);
  const styles = [...html.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map((m) => m[1]);
  const sources = (await onDisk("src", ".ts")).filter((f) => !f.endsWith(".d.ts") && f !== "src/sw.ts");
  assert.ok(sources.length > 20, "the app's scripts are in src/");
  for (const s of sources) {
    const f = s.replace(/^src\/(.*)\.ts$/, "js/$1.js");
    assert.ok(scripts.includes(f), `${f} (from ${s}) is missing from index.html`);
    assert.ok(core.includes(f), `${f} is missing from CORE in sw.js`);
    assert.ok(await exists(f, DIST), `${f} wasn't built`);
  }
  assert.deepEqual(await onDisk("js", ".js").catch(() => []), [], "the scripts live in src/ now: js/ is made by the build");
  for (const f of await onDisk("css", ".css")) {
    assert.ok(styles.includes(f), `${f} is missing from index.html`);
    assert.ok(core.includes(f), `${f} is missing from CORE in sw.js`);
  }
  /* scripts share one global scope, so CORE must not drift from the order index.html loads them in */
  assert.deepEqual(core.filter((f) => f.startsWith("js/")), scripts.filter((f) => f.startsWith("js/")));
  assert.deepEqual(core.filter((f) => f.startsWith("css/")), styles.filter((f) => f.startsWith("css/")));
});

/* A cached file the site doesn't have is a 404 there, which fails the service worker's install, so installed copies
   quietly stay on the old version (v1.4.0 missed data/). CI publishes dist/ as built, so a file in dist/ is published. */
test("every file the service worker caches on install is in the built site", async () => {
  for (const f of [...swList("CORE"), ...swList("STATIC"), ...swList("FONT_SET")]) {
    if (f === "./") {
      continue;
    }
    assert.ok(await exists(f.split("?")[0], DIST), `${f} is listed in sw.js but the build has no such file`);
  }
});

test("CI publishes the built site, books included", async () => {
  const ci = await read(".github/workflows/test.yml");
  assert.match(ci, /npm run build -- --decks/, "the site job builds with the books");
  assert.doesNotMatch(ci, /deploy-pages|upload-pages-artifact/, "the old GitHub Pages address is closed");
});

/* the site on Cloudflare Pages (v1.12.0; the old Worker address closed 2026-12-17) */
test("CI uploads dist/ to Cloudflare as a preview, then a release makes that same build live after the Approve", async () => {
  const ci = await read(".github/workflows/test.yml");
  const rel = await read(".github/workflows/release.yml");
  assert.match(ci, /pages deploy "\$dist" --project-name zhantai-app --branch "\$ALIAS"/, "a preview link before live");
  assert.match(ci, /name: preview-version/, "CI keeps the previewed commit for the release");
  assert.match(rel, /if \[ "\$v" != "\$SHA" \]/, "live gets the commit that was previewed");
  assert.doesNotMatch(ci + rel, /versions upload --config|--name learntw\b/, "no more uploads to the old site Worker");
  assert.match(rel, /\n  live:\n[^]*?environment:\n\s+name: cloudflare\n/, "going live waits for the owner's OK");
  /* after the OK: the API first (with its migrations), then the site, and the tag last */
  const live = rel.slice(rel.indexOf("\n  live:"), rel.indexOf("\n  live-sync:"));
  const at = (re) => live.search(re);
  assert.ok(at(/time-travel info/) < at(/migrations apply/) && at(/migrations apply/) < at(/name: Deploy the API/));
  assert.match(rel, /pages deploy "\$RUNNER_TEMP\/site" --project-name zhantai-app --branch main/, "Pages gets the files that were previewed");
  assert.ok(at(/name: Deploy the API/) < at(/pages deploy/) && at(/pages deploy/) < at(/git push origin "\$TAG"/));
  assert.doesNotMatch(ci, /git tag|wrangler deploy\n|name: Deploy the API/, "CI itself never tags or deploys the live API");
  assert.match(ci, /npm run test:preview/, "the smoke test runs on the preview link");
});

test("the account API accepts the site and its preview link, and not the closed GitHub Pages address", async () => {
  const toml = await read("server/wrangler.toml");
  const origins = /^ALLOWED_ORIGINS = "([^"]+)"/m.exec(toml)[1].split(",");
  assert.ok(origins.includes("https://zhantai-app.pages.dev"), "the site");
  assert.ok(origins.includes("https://next.zhantai-app.pages.dev"), "its preview link");
  assert.ok(!origins.some((o) => o.includes("learntw.iamlaggingsobad.workers.dev")), "not the closed Worker address");
  assert.ok(!origins.some((o) => o.includes("github.io")), "not the old address");
});

/* Cloudflare refuses files over 25 MiB; every book is bigger */
test("the build cuts a book over the part size into parts that join back to the same bytes", async () => {
  const { copyDecks, DECK_PART } = await import("../scripts/build.mjs");
  const { mkdtemp, writeFile, rm } = await import("node:fs/promises");
  const { tmpdir } = await import("node:os");
  assert.ok(DECK_PART < 25 * 1024 * 1024, "parts stay under Cloudflare's 25 MiB");
  const from = await mkdtemp(join(tmpdir(), "decks-"));
  const to = join(from, "out");
  try {
    const big = Buffer.from(Array.from({ length: 25 }, (_, i) => i));
    await writeFile(join(from, "Big.apkg"), big);
    await writeFile(join(from, "Small.apkg"), Buffer.from([1, 2, 3]));
    await writeFile(join(from, "index.json"), JSON.stringify([{ name: "Big.apkg", size: 25 }, { name: "Small.apkg", size: 3 }]));
    const index = await copyDecks(from, to, 10);
    assert.deepEqual(index, [{ name: "Big.apkg", size: 25, parts: 3 }, { name: "Small.apkg", size: 3 }]);
    assert.deepEqual(JSON.parse(await readFile(join(to, "index.json"), "utf8")), index);
    const parts = await Promise.all([1, 2, 3].map((i) => readFile(join(to, "Big.apkg." + i))));
    assert.deepEqual(parts.map((p) => p.length), [10, 10, 5]);
    assert.deepEqual(Buffer.concat(parts), big);
    assert.equal(await exists("Big.apkg", to), false, "the whole file isn't published");
    assert.deepEqual(await readFile(join(to, "Small.apkg")), Buffer.from([1, 2, 3]));
    await writeFile(join(from, "index.json"), JSON.stringify([{ name: "Big.apkg", size: 24 }]));
    await assert.rejects(copyDecks(from, to, 10), /npm run deck-index/, "a stale index stops the build");
  }
  finally {
    await rm(from, { recursive: true, force: true });
  }
});

test("fonts are self-hosted: every font file named in fonts.css exists, and nothing loads from Google Fonts", async () => {
  const css = await read("fonts/fonts.css");
  const urls = [...css.matchAll(/url\(([^)]+)\)/g)].map((m) => m[1]);
  assert.ok(urls.length > 0);
  for (const u of urls) {
    assert.ok(await exists(`fonts/${u}`), `fonts/${u} is missing (run npm run fonts)`);
  }
  for (const f of ["index.html", "src/sw.ts", ...(await onDisk("css", ".css"))]) {
    assert.doesNotMatch(await read(f), /fonts\.(googleapis|gstatic)\.com/, `${f} still loads Google Fonts`);
  }
});

/* ---------- the TypeScript build (scripts/build.mjs) ---------- */

test("src/dom-ids.d.ts lists the ids index.html has now (npm run typecheck remakes it)", async () => {
  const { build, OUT } = await import("../scripts/dom-ids.mjs");
  assert.equal((await read(OUT)).replace(/\r\n?/g, "\n"), await build(), `${OUT} is out of date: run npm run typecheck`);
});

/* an error report says "js/answer.js:120:9": that must be line 120, column 9 of src/answer.ts */
test("the built scripts keep every line and column of src/, and are plain JavaScript", async () => {
  const vm = await import("node:vm");
  for (const s of await onDisk("src", ".ts")) {
    if (s.endsWith(".d.ts")) {
      continue;
    }
    const out = s === "src/sw.ts" ? "sw.js" : s.replace(/^src\/(.*)\.ts$/, "js/$1.js");
    const ts = (await read(s)).split(/\r?\n/);
    const js = (await readFile(join(DIST, out), "utf8")).split(/\r?\n/);
    assert.equal(js.length, ts.length, `${out} has as many lines as ${s}`);
    if (out !== "sw.js") {
      /* sw.js only differs on its filled-in lists (VERSION, CORE, STATIC) */
      ts.forEach((line, i) => assert.equal(js[i].length, line.length, `${out}:${i + 1} is as long as in ${s}`));
    }
    assert.doesNotThrow(() => new vm.Script(js.join("\n"), { filename: out }), `${out} is valid JavaScript`);
  }
});

test("the build refuses TypeScript it can't just blank out, and a service worker list it can't fill in", async () => {
  const { strip, fillSw } = await import("../scripts/build.mjs");
  assert.equal(strip("const a: number = 1;\n", "x.ts"), "const a         = 1;\n");
  assert.throws(() => strip("enum Mode { A, B }\n", "x.ts"), /can't be blanked out/);
  assert.throws(() => fillSw("const CORE = [];\n", { CORE: ["a"] }), /declare const CORE/);
  assert.equal(fillSw("declare const CORE: string[];\n", { CORE: ["a", "b"] }), 'const CORE = ["a", "b"];\n');
});

/* v1.8.0 post-release check: the site job runs the build tools and publishes what they make, so a new release of one
   of them must never slip in on its own (there is no lockfile: exact versions instead), and nothing runs on install */
test("the build tools are pinned to exact versions, and the site job installs them without running scripts", async () => {
  const pkg = JSON.parse(await read("package.json"));
  for (const [name, v] of Object.entries(pkg.devDependencies)) {
    assert.match(v, /^\d+\.\d+\.\d+$/, `${name} is "${v}" in package.json: give an exact version`);
  }
  const ci = await read(".github/workflows/test.yml");
  const site = ci.slice(ci.indexOf("\n  preview:"), ci.indexOf("\n  smoke:"));
  assert.match(site, /npm install [^\n]*--ignore-scripts/, "the preview job installs with --ignore-scripts");
  assert.doesNotMatch(site.slice(0, site.indexOf("    steps:")), /CLOUDFLARE_API_TOKEN:/, "no Cloudflare token for the whole job (npm install and the build)");
});
