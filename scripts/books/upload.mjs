// Upload the book pages (scripts/books/pages.py) and the interactive lessons (plan/lessons, lessons.mjs) into the API's book database (server/src/books.ts, zhantai-books),
// and the original recordings (plan/lessons/audio/originals.py, volumes b1a to b6a) into zhantai-audio-1 to -5: one database holds 500 MB,
// so a volume's tracks may be spread over them; the server looks in all.
// Only volumes that are new or changed go up; a volume is listed in the app once all its pages are in.
//   node scripts/books/upload.mjs [--local] [--books=<folder of the book files>] [b1t b1w b1m ...]
// --local: the local test database (wrangler dev) instead of the real one. No volumes named: all of them.
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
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
const AUDIO = [1, 2, 3, 4, 5].map(n => `zhantai-audio-${n}`);
// base64 in one audio database, under the 500 MB it may hold (its pages and index add about 4%)
const AUDIO_MAX = 460e6;
const booksDir = resolve(args.find(a => a.startsWith("--books="))?.slice(8) ?? "../ACCIC Books");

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
  // where the lines of text are on the pages (lines.py), for the marker
  if (existsSync(join(dir, "lines.json"))) {
    Object.assign(vols, JSON.parse(readFileSync(join(dir, "lines.json"), "utf8")).vols);
  }
  let tracks = {};
  const home = new Map();
  if (existsSync(join(dir, "originals.json"))) {
    const o = JSON.parse(readFileSync(join(dir, "originals.json"), "utf8"));
    Object.assign(vols, o.vols);
    tracks = o.files;
    // the same database for a track every time: they are filled one after another, in the order of the list
    let at = 0;
    let sum = 0;
    for (const [vol, fs] of Object.entries(tracks)) {
      fs.forEach((f, i) => {
        const n = Math.ceil(statSync(join(booksDir, f)).size / 3) * 4;
        if (sum + n > AUDIO_MAX) {
          at++;
          sum = 0;
        }
        if (at >= AUDIO.length) {
          throw new Error("the recordings don't fit in the audio databases");
        }
        sum += n;
        home.set(`${vol}/${String(i + 1).padStart(3, "0")}`, AUDIO[at]);
      });
    }
  }
  const ready = new Set();
  const only = args.filter(a => !a.startsWith("--"));
  for (const vol of only.length ? only : Object.keys(vols)) {
    const info = vols[vol];
    if (!info) {
      throw new Error(`no volume ${vol}`);
    }
    const files = tracks[vol] ? tracks[vol].map((_, i) => String(i + 1).padStart(3, "0")) : les[vol] ? Object.keys(les[vol].pages) : readdirSync(join(dir, "pages", vol)).filter(f => (vol[2] === "l" ? /^\d{3}\.json$/ : /^\d{3}\.webp$/).test(f)).sort();
    const keys = files.map(f => `${vol}/${f.slice(0, 3)}`);
    const dbs = tracks[vol] ? [...new Set(keys.map(k => home.get(k)))] : ["zhantai-books"];
    // the volume is listed in the first of them, once everything is in
    const main = dbs[0];
    for (const db of dbs) {
      if (!ready.has(db)) {
        wrangler(`migrations apply ${db} ${where}`);
        ready.add(db);
      }
    }
    if (files.length !== info.pages) {
      throw new Error(`${vol}: ${files.length} of ${info.pages} pages made; run scripts/books/pages.py`);
    }
    const bufs = files.map((f, i) => tracks[vol] ? readFileSync(join(booksDir, tracks[vol][i])) : les[vol] ? les[vol].pages[f] : readFileSync(join(dir, "pages", vol, f)));
    const hash = createHash("sha256");
    bufs.forEach(b => hash.update(b));
    const rev = hash.digest("hex").slice(0, 12);
    // --file answers with counts only on the real database, so this one is a --command
    const had = wrangler(`execute ${main} ${where} --json --command "SELECT rev, info FROM volumes WHERE vol = '${vol}'"`);
    const row = JSON.parse(had.slice(had.indexOf("[")))[0].results[0];
    if (row && row.rev === rev && row.info === JSON.stringify(info)) {
      console.log(`${vol}: up to date`);
      continue;
    }
    if (!row || row.rev !== rev) {
      for (const db of dbs) {
        let sql = [`DELETE FROM volumes WHERE vol = ${q(vol)};`, `DELETE FROM page_parts WHERE key LIKE '${vol}/%';`];
        let size = 0;
        for (const [i, b] of bufs.entries()) {
          if (tracks[vol] && home.get(keys[i]) !== db) {
            continue;
          }
          const b64 = b.toString("base64");
          for (let p = 0; p * PART < b64.length; p++) {
            sql.push(`INSERT INTO page_parts (key, part, body) VALUES (${q(keys[i])}, ${p}, '${b64.slice(p * PART, (p + 1) * PART)}');`);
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
    }
    d1(main, `INSERT INTO volumes (vol, rev, info) VALUES (${q(vol)}, ${q(rev)}, ${q(JSON.stringify(info))}) ON CONFLICT (vol) DO UPDATE SET rev = excluded.rev, info = excluded.info;`);
    console.log(`${vol}: ${files.length} pages uploaded, ${(bufs.reduce((a, b) => a + b.length, 0) / 1e6).toFixed(1)} MB (${where.slice(2)})`);
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
