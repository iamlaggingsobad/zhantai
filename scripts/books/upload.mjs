// Upload the book pages (scripts/books/pages.py) and the interactive lessons (plan/lessons, lessons.mjs) into the API's book database (server/src/books.ts, zhantai-books),
// and the recordings (plan/lessons/audio/make.py, volume b1a) into zhantai-audio.
// Only volumes that are new or changed go up; a volume is listed in the app once all its pages are in.
//   node scripts/books/upload.mjs [--local] [b1t b1w b1m ...]
// --local: the local test database (wrangler dev) instead of the real one. No volumes named: all of them.
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { lessonVols } from "./lessons.mjs";

const args = process.argv.slice(2);
const where = args.includes("--local") ? "--local" : "--remote";
const dir = resolve("plan/books");
const server = resolve("server");
// one SQL statement may be at most 100 KB; one file of them, about this much
const PART = 90000;
const FILE = 20e6;

const wrangler = cmd => execSync(`npx wrangler d1 ${cmd}`, { cwd: server, encoding: "utf8", maxBuffer: 64 << 20, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, CI: "1" } });
const tmp = mkdtempSync(join(tmpdir(), "books-"));
let nf = 0;
/* always from a file: on Windows npx needs a shell, which would split a --command at its spaces */
function d1(db, sql) {
  const p = join(tmp, `q${nf++}.sql`);
  writeFileSync(p, sql);
  const out = wrangler(`execute ${db} ${where} --json --yes --file ${JSON.stringify(p)}`);
  rmSync(p);
  return JSON.parse(out.slice(out.indexOf("[")));
}
const q = s => "'" + s.replace(/'/g, "''") + "'";

try {
  const les = lessonVols();
  const { vols } = JSON.parse(readFileSync(join(dir, "books.json"), "utf8"));
  Object.entries(les).forEach(([k, v]) => (vols[k] = v.info));
  if (existsSync(join(dir, "audio.json"))) {
    Object.assign(vols, JSON.parse(readFileSync(join(dir, "audio.json"), "utf8")).vols);
  }
  const ready = new Set();
  const only = args.filter(a => !a.startsWith("--"));
  for (const vol of only.length ? only : Object.keys(vols)) {
    const info = vols[vol];
    if (!info) {
      throw new Error(`no volume ${vol}`);
    }
    const sound = vol.endsWith("a");
    const db = sound ? "zhantai-audio" : "zhantai-books";
    if (!ready.has(db)) {
      wrangler(`migrations apply ${db} ${where}`);
      ready.add(db);
    }
    const files = les[vol] ? Object.keys(les[vol].pages) : readdirSync(join(dir, "pages", vol)).filter(f => (sound ? /^\d{3}\.m4a$/ : /^\d{3}\.webp$/).test(f)).sort();
    if (files.length !== info.pages) {
      throw new Error(`${vol}: ${files.length} of ${info.pages} pages made; run ${sound ? "plan/lessons/audio/make.py" : "scripts/books/pages.py"}`);
    }
    const bufs = files.map(f => les[vol] ? les[vol].pages[f] : readFileSync(join(dir, "pages", vol, f)));
    const hash = createHash("sha256");
    bufs.forEach(b => hash.update(b));
    const rev = hash.digest("hex").slice(0, 12);
    // --file answers with counts only on the real database, so this one is a --command
    const had = wrangler(`execute ${db} ${where} --json --command "SELECT rev, info FROM volumes WHERE vol = '${vol}'"`);
    const row = JSON.parse(had.slice(had.indexOf("[")))[0].results[0];
    if (row && row.rev === rev && row.info === JSON.stringify(info)) {
      console.log(`${vol}: up to date`);
      continue;
    }
    if (!row || row.rev !== rev) {
      let sql = [`DELETE FROM volumes WHERE vol = ${q(vol)};`, `DELETE FROM page_parts WHERE key LIKE '${vol}/%';`];
      let size = 0;
      for (const [i, b] of bufs.entries()) {
        const key = q(`${vol}/${files[i].slice(0, 3)}`);
        const b64 = b.toString("base64");
        for (let p = 0; p * PART < b64.length; p++) {
          sql.push(`INSERT INTO page_parts (key, part, body) VALUES (${key}, ${p}, '${b64.slice(p * PART, (p + 1) * PART)}');`);
        }
        size += b64.length;
        if (size > FILE) {
          d1(db, sql.join("\n"));
          sql = [];
          size = 0;
        }
      }
      if (sql.length) {
        d1(db, sql.join("\n"));
      }
    }
    d1(db, `INSERT INTO volumes (vol, rev, info) VALUES (${q(vol)}, ${q(rev)}, ${q(JSON.stringify(info))}) ON CONFLICT (vol) DO UPDATE SET rev = excluded.rev, info = excluded.info;`);
    console.log(`${vol}: ${files.length} pages uploaded, ${(bufs.reduce((a, b) => a + b.length, 0) / 1e6).toFixed(1)} MB (${where.slice(2)})`);
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
