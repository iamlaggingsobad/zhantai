/* Marks and notes on the book pages (src/marks.ts): two devices, deletions, resets, limits, and whose they are. */
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import worker from "../src/index.ts";
import { MARK_LIMITS, countMarks } from "../src/marks.ts";
import { RESET_DAYS, resetDaily } from "../src/reset.ts";
import { daily } from "../src/admin/api.ts";
import { D1Shim } from "./d1-shim.ts";

const DAY = 86_400_000;
const T = Date.now() - 10 * DAY;
let env: any;
before(() => {
  env = { DB: new D1Shim(join(dirname(fileURLToPath(import.meta.url)), "..", "migrations")), GOOGLE_CLIENT_ID: "x", ALLOWED_ORIGINS: "https://zhantai-app.pages.dev" };
});
let ip = 0;
async function call(method: string, path: string, body?: unknown, token?: string) {
  const headers: Record<string, string> = { Origin: "https://zhantai-app.pages.dev", "CF-Connecting-IP": "9.8." + (++ip >> 8) + "." + (ip & 255) };
  if (token) headers.Authorization = `Bearer ${token}`;
  const r = await worker.fetch(new Request("https://api.test" + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }), env);
  return { status: r.status, body: (await r.json()) as any };
}
const account = async () => (await call("POST", "/auth/code/new", { device: "device-aaaa" })).body.token as string;
const push = (tok: string, marks: object[], o: object = {}) => call("POST", "/sync/marks", { device: "device-aaaa", clock: Date.now(), reset: 0, marks, ...o }, tok);
const pull = async (tok: string, reset = 0, since = 0) => (await call("GET", `/sync/marks?device=device-bbbb&since=${since}&reset=${reset}`, undefined, tok)).body;
const sent = async (tok: string, m: object, o?: object) => {
  const r = await push(tok, [m], o);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return r.body.marks;
};
const note = (id: string, text: string, t = T, o = {}) => ({ id, page: "b1t/012", k: "n", look: { x: 0.5, y: 0.2 }, text, t, p: T, bt: 0, bp: 0, ...o });
const marker = (id: string, o = {}) => ({ id, page: "b1t/012", k: "h", look: { c: 1, b: [[0.1, 0.2, 0.3, 0.02]] }, t: 0, p: T, bt: 0, bp: 0, ...o });
const ink = (id: string, o = {}) => ({ id, page: "b1w/003", k: "i", look: { c: 0, n: 1, x: 0.1, y: 0.1, f: 1 }, ink: [[0, 0, 10, 4], [5, 5, 9, 9], [1, 1]], t: 0, p: T, bt: 0, bp: 0, ...o });
/** as a device sends it next: what it changes, and what it had last seen */
const then = (m: any, o: object) => ({ ...m, bt: m.t, bp: m.p, ...o });
const user = (tok: string) => env.DB.prepare("SELECT u.* FROM users u JOIN sessions s ON s.user_id = u.id ORDER BY s.rowid DESC LIMIT 1").bind().first();

test("every kind comes back as it was sent, sent twice it is there once, and only this account sees it", async () => {
  const tok = await account();
  const all = [marker("mark-0001"), note("note-0001", "好不好"), { ...note("text-0001", "捷運"), k: "x", look: { x: 0.1, y: 0.2, w: 0.3, s: 3.8, c: 2 } }, ink("inkk-0001", { off: [1] })];
  assert.equal((await push(tok, all)).status, 200);
  const one = await pull(tok);
  assert.deepEqual(one.marks.map((m: any) => m.id).sort(), all.map((m) => m.id).sort());
  for (const m of all) {
    const x: any = { ...m };
    delete x.bt;
    delete x.bp;
    assert.deepEqual(one.marks.find((y: any) => y.id === m.id), x);
  }
  const u = await user(tok);
  assert.equal(u.marks_n, 4);
  assert.equal(u.used, 1, "an account with marks isn't an empty one");
  await push(tok, all);
  assert.deepEqual((await pull(tok, 0, one.now + 1)).marks, [], "nothing was written again");
  assert.deepEqual((await pull(await account())).marks, []);
  assert.equal((await call("GET", "/sync/marks?device=device-bbbb&since=0")).status, 401);
});

test("one note, two texts: the later stays, the other is a note under it, once, however often it is sent", async () => {
  const tok = await account();
  const [m] = await sent(tok, note("note-0002", "first"));
  await sent(tok, then(m, { text: "from the phone", t: T + 2000 }));
  const late = then(m, { text: "from the computer", t: T + 1000 });
  const got = await sent(tok, late);
  assert.deepEqual(got.map((x: any) => [x.text, x.dup]), [["from the phone", undefined], ["from the computer", 1]]);
  assert.ok(got[1].look.y > got[0].look.y);
  assert.equal(got[1].k, "n");
  await sent(tok, late);
  assert.equal((await pull(tok)).marks.length, 2);
  // the other way round, on a text box: the note under it is still a note
  const [x] = await sent(tok, { ...note("text-0002", "a"), k: "x", look: { x: 0.1, y: 0.2, w: 0.3, s: 3 } });
  await sent(tok, then(x, { text: "b", t: T + 1000 }));
  assert.deepEqual((await sent(tok, then(x, { text: "c", t: T + 2000 }))).map((y: any) => [y.k, y.text]), [["x", "c"], ["n", "b"]]);
  // the same words on both: nothing to keep apart
  const [s] = await sent(tok, note("note-0003", "first"));
  await sent(tok, then(s, { text: "same", t: T + 1000 }));
  assert.equal((await sent(tok, then(s, { text: "same", t: T + 2000 }))).length, 1);
});

test("text on one device, place on the other: both count; two places: the later", async () => {
  const tok = await account();
  const [m] = await sent(tok, note("note-0004", "first"));
  await sent(tok, then(m, { text: "more", t: T + 1000 }));
  const [n] = await sent(tok, then(m, { look: { x: 0.9, y: 0.9 }, p: T + 1000 }));
  assert.deepEqual([n.text, n.look], ["more", { x: 0.9, y: 0.9 }]);
  await sent(tok, then(n, { look: { x: 0.3, y: 0.3 }, p: T + 5000 }));
  assert.equal((await sent(tok, then(n, { look: { x: 0.4, y: 0.4 }, p: T + 3000 })))[0].look.x, 0.3);
});

test("deleted: other devices hear of it; one that changed the mark meanwhile, unseen, keeps it", async () => {
  const tok = await account();
  const [a, b] = (await push(tok, [marker("mark-0002"), note("note-0005", "first")])).body.marks;
  const [g] = await sent(tok, then(a, { gone: 1, p: T + 1000 }));
  assert.equal(g.gone, 1);
  assert.equal((await pull(tok)).marks.find((m: any) => m.id === a.id).gone, 1);
  assert.equal((await sent(tok, then(a, {})))[0].gone, 1, "sent again by a device that changed nothing: still deleted");
  assert.equal((await sent(tok, then(a, { look: { ...a.look, c: 3 }, p: T + 500 })))[0].look.c, 3, "changed elsewhere: it is back");
  await sent(tok, then(b, { text: "changed", t: T + 1000 }));
  assert.equal((await sent(tok, then(b, { gone: 1, p: T + 2000 })))[0].text, "changed", "deleted by a device that hadn't seen the change: it stays");
  const [back] = await sent(tok, then(g, { gone: undefined, look: a.look, p: Date.now() }));
  assert.equal(back.gone, undefined, "undo");
});

test("handwriting: strokes erased on two devices are all erased, and with the last one the piece is gone", async () => {
  const tok = await account();
  const [m] = await sent(tok, ink("inkk-0002", { ink: [[0, 0], [1, 1]] }));
  const [n] = await sent(tok, then(m, { ink: [[0, 0], [1, 1], [2, 2]], p: T + 100 }));
  assert.equal(n.ink.length, 3, "a stroke added while the first ones were on their way");
  await sent(tok, then(n, { off: [0] }));
  assert.deepEqual((await sent(tok, then(n, { off: [2] })))[0].off, [0, 2]);
  assert.equal((await sent(tok, then(n, { off: [1] })))[0].gone, 1);
  const [o] = await sent(tok, ink("inkk-0004", { ink: [[0, 0]] }));
  await sent(tok, then(o, { ink: [[0, 0], [1, 1]] }));
  const [both] = await sent(tok, then(o, { ink: [[0, 0], [2, 2], [3, 3]], off: [2] }));
  assert.deepEqual([both.ink, both.off], [[[0, 0], [1, 1], [2, 2], [3, 3]], [3]], "added to on both: all of it is there");
  assert.deepEqual((await sent(tok, then(o, { ink: [[0, 0], [1, 1]] })))[0].ink.length, 4, "sent again");
});

test("a wrong clock: the time is put right, and never lands on the one before", async () => {
  const tok = await account();
  const [m] = await sent(tok, note("note-0006", "first", Date.now()));
  const off = 3 * 3_600_000;
  const [n] = await sent(tok, then(m, { text: "second", t: Date.now() + off }), { clock: Date.now() + off });
  assert.ok(n.t <= Date.now() + 1 && n.t > m.t && n.text === "second");
});

test("a reset hides the marks, undoing it brings them back, and a device that missed it can't", async () => {
  const tok = await account();
  await push(tok, [marker("mark-0003"), note("note-0007", "old")]);
  const at = (await call("POST", "/me/reset", { from: 0 }, tok)).body.reset;
  assert.deepEqual((await pull(tok, at)).marks, []);
  await push(tok, [marker("mark-0004")]); // it still knows reset 0
  assert.deepEqual((await pull(tok, at)).marks, []);
  await push(tok, [marker("mark-0005"), note("note-0007", "from a backup file", T, { rs: 1 })], { reset: at });
  assert.deepEqual((await pull(tok, at)).marks.map((m: any) => m.text ?? m.id).sort(), ["mark-0005", "old"], "put back from a file, as it was last");
  await call("POST", "/me/reset", { from: at, back: true }, tok);
  assert.equal((await pull(tok, 0)).marks.length, 4);

  const again = (await call("POST", "/me/reset", { from: 0 }, tok)).body.reset;
  await push(tok, [marker("mark-0006")], { reset: again });
  await resetDaily(env, again + (RESET_DAYS + 2) * DAY);
  assert.equal((await env.DB.prepare("SELECT COUNT(*) n FROM marks WHERE id IN ('mark-0003', 'note-0007', 'mark-0004', 'mark-0005')").bind().first()).n, 0);
  assert.equal((await user(tok)).marks_n, 1);
});

test("a backup file fills in what is missing or was deleted, and never changes what is there", async () => {
  const tok = await account();
  const [m] = await sent(tok, note("note-0008", "newer"));
  assert.deepEqual((await sent(tok, note("note-0008", "older", T - 5, { rs: 1 }))).map((x: any) => x.text), ["newer"]);
  await sent(tok, then(m, { gone: 1, p: T + 1 }));
  assert.equal((await sent(tok, note("note-0008", "older", T - 5, { rs: 1 })))[0].text, "older");
});

test("the limits: what doesn't fit is named and not stored, smaller and deleted always fit", async () => {
  const tok = await account();
  const [m] = await sent(tok, note("note-0009", "a long one".repeat(9)));
  const u = await user(tok);
  await env.DB.prepare("UPDATE users SET marks_n = ? WHERE id = ?").bind(MARK_LIMITS.marks, u.id).run();
  const r = await push(tok, [marker("mark-0007"), then(m, { text: "short", t: T + 1 })]);
  assert.deepEqual([r.status, r.body.full, r.body.marks.map((x: any) => x.text)], [200, ["mark-0007"], ["short"]]);
  await countMarks(env.DB, u.id);
  await env.DB.prepare("UPDATE users SET marks_used = ? WHERE id = ?").bind(MARK_LIMITS.size, u.id).run();
  assert.deepEqual((await push(tok, [marker("mark-0007")])).body.full, ["mark-0007"]);
  assert.equal((await push(tok, [then({ ...m, t: T + 1 }, { gone: 1, p: T + 9 })])).body.marks[0].gone, 1);
});

test("what isn't a mark is refused, and what else is in one is left out", async () => {
  const tok = await account();
  const bad = [marker("short"), marker("mark-0008", { page: "b1a/001" }), marker("mark-0008", { k: "z" }), marker("mark-0008", { look: { b: [] } }), marker("mark-0008", { look: { b: [[0, 0, 2, 0]] } }),
    note("note-0010", "x".repeat(MARK_LIMITS.note + 1)), { ...note("text-0003", "x".repeat(MARK_LIMITS.box + 1)), k: "x" }, ink("inkk-0003", { ink: [[1]] }), ink("inkk-0003", { ink: [[1.5, 2]] }), ink("inkk-0003", { ink: [Array(6000).fill(100)] }), ink("inkk-0003", { off: [3] })];
  for (const m of bad) assert.equal((await push(tok, [m])).status, 400, JSON.stringify(m).slice(0, 120));
  assert.equal((await push(tok, Array.from({ length: 301 }, (_, i) => marker("mark-9" + i)))).status, 413);
  assert.deepEqual((await sent(tok, marker("mark-0009", { look: { c: 1, b: [[0, 0, 1, 1]], z: 9 }, scan: "page" })))[0], { id: "mark-0009", page: "b1t/012", k: "h", t: 0, p: T, look: { c: 1, b: [[0, 0, 1, 1]] } });
});

test("two pushes of the same mark at once: neither overwrites the other unseen", async () => {
  const tok = await account();
  const [m] = await sent(tok, note("note-0011", "first"));
  const db = env.DB;
  const real = db.batch.bind(db);
  let once = false;
  db.batch = async (x: any) => {
    if (!once && /INTO marks/.test(x[0].sql)) {
      once = true;
      await sent(tok, then(m, { text: "in between", t: T + 1000 }));
    }
    return real(x);
  };
  await sent(tok, then(m, { text: "slow", t: T + 2000 }));
  db.batch = real;
  assert.deepEqual((await pull(tok)).marks.map((x: any) => x.text).sort(), ["in between", "slow"]);
  assert.equal((await user(tok)).marks_n, 2);
});

test("many: in pages, in order, none twice", async () => {
  const tok = await account();
  for (let i = 0; i < 3; i++) await push(tok, Array.from({ length: 300 }, (_, j) => marker("many-" + i + "-" + String(j).padStart(4, "0"))));
  const ids: string[] = [];
  let after: string | null = "";
  do {
    const r: any = (await call("GET", "/sync/marks?device=device-bbbb&since=0&reset=0" + (after && "&after=" + encodeURIComponent(after)), undefined, tok)).body;
    ids.push(...r.marks.map((m: any) => m.id));
    after = r.next;
  } while (after);
  assert.deepEqual([ids.length, new Set(ids).size], [900, 900]);
  assert.equal((await call("GET", "/sync/marks?device=device-bbbb&since=0&reset=0&after=x", undefined, tok)).status, 400);
});

test("deleting the account takes its marks along, by its owner or by the admin panel's daily job", async () => {
  const n = async () => (await env.DB.prepare("SELECT COUNT(*) n FROM marks WHERE id LIKE 'last-%'").bind().first()).n;
  const tok = await account();
  await push(tok, [marker("last-0001")]);
  await call("DELETE", "/me", undefined, tok);
  assert.equal(await n(), 0);
  const two = await account();
  await push(two, [marker("last-0002")]);
  await env.DB.prepare("UPDATE users SET deleted_at = ? WHERE id = ?").bind(T, (await user(two)).id).run();
  await daily(env);
  assert.equal(await n(), 0);
});
