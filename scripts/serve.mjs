/* npm run serve: builds the site, serves dist/, and builds again when a file the site is made from is saved, so a
   reload of the page is enough. A build that fails leaves the last good one being served.

   It builds into a folder of its own and copies the result over dist/: a build empties its folder first, and doing that
   to dist/ would break the page being looked at (and stay broken after a typo). A deleted file stays in dist/ until the
   next build of another command. */
import { watch } from "node:fs";
import { cp, mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { ROOT, DIST, build } from "./build.mjs";
import { lessonVols } from "./books/lessons.mjs";

/* folders and top-level files a build reads */
const DIRS = ["src", "css", "data", "icons", "vendor", "fonts", "shared"];
const FILES = ["index.html", "manifest.json", "manifest-next.json", "CHANGELOG.md", "_headers", "PRIVACY.md", "LICENSE", "THIRD_PARTY_NOTICES.md"];
/* editors save in several writes: wait for them to finish */
const SETTLE_MS = 200;

/** is this changed path (relative to the repo) one a build reads? */
export function watched(path) {
  const p = path.split(sep).join("/");
  return FILES.includes(p) || DIRS.includes(p.split("/")[0]);
}

/** the book pages and lessons for the sandbox on this PC (src/book-pages.ts, src/lesson.ts), from plan/books and
    plan/lessons (private; none without them), answered
    as the API would (server/src/books.ts). This server listens on 127.0.0.1 only. */
export async function localBooks(url, res, dir = join(ROOT, "plan", "books"), lessons = join(ROOT, "plan", "lessons"), books = join(ROOT, "..", "ACCIC Books")) {
  if (url.pathname !== "/books" && url.pathname !== "/books/pages") {
    return false;
  }
  const send = (o) => {
    res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
    res.end(JSON.stringify(o));
    return true;
  };
  const list = join(dir, "books.json");
  const les = lessonVols(lessons);
  if (url.pathname === "/books") {
    const more = Object.fromEntries(Object.entries(les).map(([k, v]) => [k, { ...v.info, rev: v.rev }]));
    try {
      const rev = "l" + Math.floor((await stat(list)).mtimeMs).toString(36);
      const { vols } = JSON.parse(await readFile(list, "utf8"));
      const audio = join(dir, "originals.json");
      const heard = await readFile(audio, "utf8").then(JSON.parse, () => ({ vols: {} }));
      const heardRev = await stat(audio).then((s) => "a" + Math.floor(s.mtimeMs).toString(36), () => "");
      Object.entries(heard.vols).forEach(([k, v]) => (more[k] = { ...v, rev: heardRev }));
      // where the lines of text are (lines.py)
      const lined = await readFile(join(dir, "lines.json"), "utf8").then(JSON.parse, () => ({ vols: {} }));
      const linedRev = await stat(join(dir, "lines.json")).then((s) => "p" + Math.floor(s.mtimeMs).toString(36), () => "");
      Object.entries(lined.vols).forEach(([k, v]) => (more[k] = { ...v, rev: linedRev }));
      return send({ vols: { ...Object.fromEntries(Object.entries(vols).map(([k, v]) => [k, { ...v, rev }])), ...more } });
    } catch {
      return send({ vols: more });
    }
  }
  const pages = {};
  // the recordings are read from the folder of the book files, next to this one
  const { files } = await readFile(join(dir, "originals.json"), "utf8").then(JSON.parse, () => ({ files: {} }));
  for (const k of (url.searchParams.get("keys") ?? "").split(",").filter((x) => /^b[1-6][twmal]\/\d{3}$/.test(x))) {
    const l = les[k.slice(0, 3)]?.pages[k.slice(4)];
    if (l) {
      pages[k] = l.toString("base64");
      continue;
    }
    const sound = files?.[k.slice(0, 3)]?.[+k.slice(4) - 1];
    if (k[2] === "a" && !sound) {
      continue;
    }
    const f = await readFile(sound ? join(books, sound) : join(dir, "pages", k + (k[2] === "l" ? ".json" : ".webp"))).catch(() => null);
    if (f) {
      pages[k] = f.toString("base64");
    }
  }
  return send({ pages });
}

async function rebuild(out) {
  const t = Date.now();
  await build({ out });
  await cp(out, DIST, { recursive: true });
  return Date.now() - t;
}

async function main() {
  const out = await mkdtemp(join(tmpdir(), "zhantai-serve-"));
  const clean = () => rm(out, { recursive: true, force: true }).finally(() => process.exit(0));
  process.on("SIGINT", clean);
  process.on("SIGTERM", clean);
  await build();
  const { serveApp } = await import("../tests/helpers/app.mjs");
  const server = await serveApp(localBooks);
  console.log("Zhàntái at " + server.url + "  (saved changes rebuild; reload the page)");

  let timer;
  let busy = false;
  let again = false;
  const run = async () => {
    /* a save during a build: build once more after it */
    if (busy) {
      again = true;
      return;
    }
    busy = true;
    try {
      console.log("rebuilt in " + await rebuild(out) + " ms");
    } catch (e) {
      console.error("build failed, still serving the last one: " + e.message);
    }
    busy = false;
    if (again) {
      again = false;
      await run();
    }
  };
  watch(ROOT, { recursive: true }, (_, file) => {
    if (file && watched(file)) {
      clearTimeout(timer);
      timer = setTimeout(run, SETTLE_MS);
    }
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  await main();
}
