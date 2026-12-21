// Upload the private art (the real station stamps) into the API's database, table `art` (server/src/art.ts). Only what
// is new or changed goes up. The art itself never enters the public repo: it stays in the git-ignored plan/ folder.
//   node scripts/art-upload.mjs [folder] [--local]
// folder: PNGs named by station code (default plan/stamps/code: R28.png …), stored as stamps/R28.
// --local: the local test database (wrangler dev) instead of the live one.
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const args = process.argv.slice(2);
const where = args.includes("--local") ? "--local" : "--remote";
const dir = resolve(args.find(a => !a.startsWith("--")) || "plan/stamps/code");
const server = resolve("server");
// one SQL statement may be at most 100 KB: a file goes up in parts of this many base64 characters
const PART = 60000;

const tmp = mkdtempSync(join(tmpdir(), "art-"));
let nf = 0;
/* always from a file: on Windows npx needs a shell, which would split a --command at its spaces */
function d1(sql) {
  const p = join(tmp, `q${nf++}.sql`);
  writeFileSync(p, sql);
  const out = execSync(`npx wrangler d1 execute learntw ${where} --json --yes --file ${JSON.stringify(p)}`, { cwd: server, encoding: "utf8", maxBuffer: 64 << 20 });
  return JSON.parse(out.slice(out.indexOf("[")));
}
const q = s => "'" + s.replace(/'/g, "''") + "'";

const have = new Map(d1("SELECT key, etag FROM art")[0].results.map(r => [r.key, r.etag]));
const files = readdirSync(dir).filter(f => /^[A-Za-z0-9_-]{1,40}\.png$/.test(f)).sort();
const sql = [];
let n = 0;
for (const f of files) {
  const key = "stamps/" + f.replace(/\.png$/, "");
  const buf = readFileSync(join(dir, f));
  const etag = createHash("sha256").update(buf).digest("hex");
  if (have.get(key) === etag) continue;
  const b64 = buf.toString("base64");
  // the etag is written last, so a half-finished upload is sent again next time
  sql.push(`INSERT INTO art (key, type, body, etag, updated) VALUES (${q(key)}, 'image/png', ${q(b64.slice(0, PART))}, '', ${Date.now()}) ON CONFLICT (key) DO UPDATE SET body = excluded.body, etag = '', updated = excluded.updated;`);
  for (let i = PART; i < b64.length; i += PART) sql.push(`UPDATE art SET body = body || ${q(b64.slice(i, i + PART))} WHERE key = ${q(key)};`);
  sql.push(`UPDATE art SET etag = ${q(etag)} WHERE key = ${q(key)};`);
  n++;
}
try {
  // a few files per batch keeps each request small
  for (let i = 0; i < sql.length;) {
    let j = i, size = 0;
    while (j < sql.length && size < 900000) size += sql[j++].length;
    d1(sql.slice(i, j).join("\n"));
    i = j;
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
console.log(n ? `art: ${n} of ${files.length} files uploaded (${where.slice(2)})` : `art: all ${files.length} files already up to date`);
