/* Migrations run on every push to main (CI › Admin panel), while the live API still runs the released code. So a new
   migration may only add: tables, plain indexes, nullable columns or columns with a DEFAULT, and fill them in (INSERT,
   UPDATE). Anything an older API could trip over (DROP, RENAME, other ALTERs, DELETE, triggers, unique indexes,
   NOT NULL without DEFAULT) must say so on its first line, "-- release-only": then CI applies it only with a release,
   when the API that expects it goes live, and holds the admin panel back until then. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "migrations");
const HELP_DIR = join(DIR, "..", "migrations-help");
/* applied before this rule (2026-12-16): already live, so they can't break anything any more */
const BEFORE = 6;

const RISKY: [RegExp, string][] = [
  [/\bDROP\b/i, "DROP"],
  [/\bRENAME\b/i, "RENAME"],
  [/\bDELETE\s+FROM\b/i, "DELETE"],
  [/\bCREATE\s+(TEMP\s+|TEMPORARY\s+)?TRIGGER\b/i, "a trigger"],
  [/\bCREATE\s+UNIQUE\s+INDEX\b/i, "a unique index"],
  [/\bALTER\s+TABLE\s+\S+\s+(?!ADD\s+(COLUMN\s+)?)/i, "an ALTER other than ADD COLUMN"],
];

/** what in this migration an older API could trip over; empty: safe to apply before the release */
export function risky(sql: string): string[] {
  if (/^\s*--\s*release-only\b/i.test(sql)) {
    return [];
  }
  const out: string[] = [];
  const code = sql.replace(/--[^\n]*/g, "");
  for (const st of code.split(";").map((s) => s.trim()).filter(Boolean)) {
    for (const [re, what] of RISKY) {
      if (re.test(st)) out.push(what + ": " + st.slice(0, 80));
    }
    if (/\bADD\s+(COLUMN\s+)?/i.test(st) && /\bNOT\s+NULL\b/i.test(st) && !/\bDEFAULT\b/i.test(st)) out.push("NOT NULL without DEFAULT: " + st.slice(0, 80));
  }
  return out;
}

test("new migrations only add things, or say release-only", () => {
  for (const f of readdirSync(DIR).filter((f) => f.endsWith(".sql"))) {
    if (parseInt(f, 10) <= BEFORE) continue;
    assert.deepEqual(risky(readFileSync(join(DIR, f), "utf8")), [], f + ": mark it -- release-only, or split it (add now, remove in a later release)");
  }
  for (const f of readdirSync(HELP_DIR)) assert.deepEqual(risky(readFileSync(join(HELP_DIR, f), "utf8")), [], "migrations-help/" + f);
});

test("the rule itself: what passes and what needs release-only", () => {
  assert.deepEqual(risky("CREATE TABLE t (a TEXT NOT NULL);\nCREATE INDEX t_a ON t(a);\nALTER TABLE users ADD COLUMN x TEXT;\nALTER TABLE users ADD COLUMN y INTEGER NOT NULL DEFAULT 0;\nUPDATE users SET y = 1;"), []);
  for (const bad of ["DROP TABLE t;", "ALTER TABLE users RENAME COLUMN a TO b;", "ALTER TABLE users DROP COLUMN a;", "DELETE FROM users;", "CREATE TRIGGER x AFTER INSERT ON t BEGIN SELECT 1; END;", "CREATE UNIQUE INDEX u ON t(a);", "ALTER TABLE users ADD COLUMN z TEXT NOT NULL;"]) {
    assert.notDeepEqual(risky(bad), [], bad);
  }
  assert.deepEqual(risky("-- release-only: drops the old column\nALTER TABLE users DROP COLUMN a;"), []);
  assert.deepEqual(risky("-- dropping things is described here only\nCREATE TABLE t (a TEXT);"), [], "comments don't count");
});
