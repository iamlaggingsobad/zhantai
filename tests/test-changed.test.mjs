/* npm run test:changed picks tests from a hand-written list (scripts/test-changed.mjs): it must not fall behind. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, existsSync } from "node:fs";
import { SRC, pick, stamp } from "../scripts/test-changed.mjs";

test("every src file has tests listed, and every listed test exists", () => {
  const src = readdirSync("src").filter((f) => f.endsWith(".ts") && !f.endsWith(".d.ts")).map((f) => f.slice(0, -3));
  assert.deepEqual(Object.keys(SRC).sort(), src.sort());
  for (const t of Object.values(SRC).flat()) {
    assert.ok(existsSync("tests/" + t + ".test.mjs"), t);
  }
});

test("changes pick their tests; notes pick none; an unknown file is named", () => {
  assert.deepEqual(pick(["src/draw.ts", "tests/line.test.mjs", "plan/TODO.md"]), { tests: ["draw", "line"], server: false, unknown: [] });
  assert.equal(pick(["server/src/sync.ts"]).server, true);
  assert.deepEqual(pick(["new-thing.txt"]).unknown, ["new-thing.txt"]);
});

test("a pass is kept only while nothing the test could read has changed", () => {
  const at = (o, env = {}) => stamp("tests/a.test.mjs", Object.entries(o), env);
  const was = { "src/x.ts": "1", "tests/a.test.mjs": "1", "tests/b.test.mjs": "1", "tests/helpers/app.mjs": "1" };
  assert.equal(at({ ...was, "tests/b.test.mjs": "2" }), at(was));
  for (const f of ["src/x.ts", "tests/a.test.mjs", "tests/helpers/app.mjs", "new.txt"]) {
    assert.notEqual(at({ ...was, [f]: "2" }), at(was), f);
  }
  assert.notEqual(at(was, { BROWSER: "webkit" }), at(was));
  assert.notEqual(at(was, { SKIP_SPEED: "1" }), at(was));
});
