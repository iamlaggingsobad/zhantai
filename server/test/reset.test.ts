/* Reset all progress (src/reset.ts): what a reset hides, what stays, and that no device can bring the old progress back,
   whatever it missed: offline at the time, halfway through a sync, or on an app from before resets. */
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import worker from "../src/index.ts";
import { RESET_DAYS, resetDaily } from "../src/reset.ts";
import { D1Shim } from "./d1-shim.ts";

const NEXT = "https://next.zhantai-app.pages.dev";
const LIVE = "https://zhantai-app.pages.dev";
const DAY = 86_400_000;
let env: any;
before(() => {
  env = { DB: new D1Shim(join(dirname(fileURLToPath(import.meta.url)), "..", "migrations")), GOOGLE_CLIENT_ID: "x", ALLOWED_ORIGINS: LIVE + "," + NEXT };
});

let ip = 0;
async function call(method: string, path: string, body?: unknown, token?: string, origin = LIVE) {
  // an address of its own each time: new accounts are limited per address
  const headers: Record<string, string> = { Origin: origin, "CF-Connecting-IP": "9.9." + (++ip >> 8) + "." + (ip & 255) };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;
  const r = await worker.fetch(new Request("https://api.test" + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }), env);
  return { status: r.status, body: (await r.json()) as any };
}
const account = async (nickname = "") => (await call("POST", "/auth/code/new", { device: "device-aaaa", nickname: nickname || undefined })).body.token as string;
const card = (c: string, t: number, s = 1) => ({ deck: "B1", mode: "h", card: c, rec: { b: 1, d: 0, s, r: 1, w: 0, t } });
const rev = (id: string, c: string, t: number, v = 0) => ({ id, deck: "B1", mode: "h", card: c, t, g: 3, v, el: 0, iv: 1 });
/* reset: what the device knows; undefined: an app from before resets */
const push = (tok: string, device: string, reset: number | undefined, x: object) => call("POST", "/sync/push", { device, clock: Date.now(), reset, ...x }, tok);
const pull = async (tok: string, device: string, reset: number, since = 0) => {
  const r = await call("GET", `/sync/pull?device=${device}&since=${since}&reset=${reset}`, undefined, tok);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return r.body;
};
const reviews = async (tok: string, device: string, reset: number) =>
  (await call("GET", `/sync/reviews?device=${device}&since=0&reset=${reset}`, undefined, tok)).body.reviews.map((r: any) => r.id).sort();
const reset = async (tok: string, from: number, back?: boolean) => (await call("POST", "/me/reset", { from, back }, tok)).body.reset as number;
const words = (p: any) => p.cards.map((c: any) => c.card).sort();
const days = (p: any) => Object.fromEntries(p.days.map((d: any) => [d.day, d.n]));
const T = Date.now() - 10 * DAY;
const today = new Date().toISOString().slice(0, 10);
const before10 = new Date(T).toISOString().slice(0, 10);

test("reset: progress goes, notes and choices stay; undone, all of it is back together with what came since", async () => {
  const tok = await account();
  await push(tok, "device-aaaa", 0, {
    cards: [card("a", T, 5), card("b", T, 5)],
    days: [{ day: before10, n: 9, ok: 9 }, { day: today, n: 4, ok: 4 }],
    stamps: [{ k: "S:R28", day: before10 }, { k: "S:R27", day: before10 }],
    notes: [{ deck: "B1", card: "a", text: "my note", t: T }, { deck: "zhantai:lessons", card: "device-aaaa|b1.l01", text: "t1", t: T },
      ...[["at:B1L01", "3"], ["from:B1", "4"], ["rideD", today], ["idStamp", "R28"], ["lnOrd", "[]"], ["lnPins", "[]"], ["lnAuto", "0"], ["idName", "Kei"], ["idCard", "tpe"]].map(([k, text]) => ({ deck: "zhantai:picks", card: k, text, t: T }))],
    reviews: [rev("review-0001", "a", T)],
  });
  const at = await reset(tok, 0);
  assert.ok(at > 0);
  assert.equal(await reset(tok, 0), at, "the same request again (its answer was lost) changes nothing");

  const p = await pull(tok, "device-new1", at);
  assert.equal(p.reset, at);
  assert.deepEqual([p.cards, p.days, p.stamps], [[], [], []]);
  assert.deepEqual(p.notes.map((n: any) => n.card).sort(), ["a", "idCard", "idName"]);
  assert.deepEqual(await reviews(tok, "device-new1", at), []);

  await push(tok, "device-aaa2", at, { cards: [card("a", Date.now(), 1)], days: [{ day: today, n: 2, ok: 2 }], stamps: [{ k: "S:R28", day: today }], notes: [{ deck: "zhantai:picks", card: "at:B1L01", text: "1", t: Date.now() }], reviews: [rev("review-0002", "a", Date.now())] });
  const q = await pull(tok, "device-new1", at);
  assert.deepEqual(q.cards.map((c: any) => [c.card, c.rec.s]), [["a", 1]], "a word starts again from nothing");
  assert.deepEqual([days(q), q.stamps], [{ [today]: 2 }, [{ k: "S:R28", day: today }]]);
  assert.equal(q.notes.find((n: any) => n.card === "at:B1L01").text, "1");
  assert.deepEqual(await reviews(tok, "device-new1", at), ["review-0002"]);

  assert.equal(await reset(tok, at, true), 0);
  assert.equal(await reset(tok, at, true), 0, "and again");
  const b = await pull(tok, "device-new1", 0);
  assert.deepEqual(b.cards.map((c: any) => [c.card, c.rec.s]).sort(), [["a", 1], ["b", 5]], "the newest answer of each word");
  assert.deepEqual(days(b), { [before10]: 9, [today]: 6 });
  assert.deepEqual(b.stamps.map((s: any) => s.day), [before10, before10], "the first day a stamp was earned");
  assert.deepEqual(await reviews(tok, "device-new1", 0), ["review-0001", "review-0002"]);
});

test("a device that was offline: its old answers stay reset, its notes arrive, and undoing brings all of it back", async () => {
  const tok = await account();
  await push(tok, "device-aaaa", 0, { cards: [card("a", T)], stamps: [{ k: "S:R28", day: today }] });
  const at = await reset(tok, 0);
  await push(tok, "device-aaa2", at, { cards: [card("a", Date.now(), 1)], stamps: [{ k: "S:R28", day: today }] });
  // answered after the reset, on a device that didn't know: the newest of all, and still the old progress
  const late = await push(tok, "device-bbbb", 0, {
    cards: [card("a", Date.now() + 1000, 30), card("c", T)], days: [{ day: before10, n: 5, ok: 5 }], stamps: [{ k: "S:R28", day: before10 }, { k: "S:R27", day: before10 }],
    notes: [{ deck: "B1", card: "c", text: "written offline", t: T }], reviews: [rev("review-0003", "c", T)],
  });
  assert.equal(late.body.reset, at, "it hears of the reset in the answer");
  const p = await pull(tok, "device-new1", at);
  assert.deepEqual(p.cards.map((c: any) => [c.card, c.rec.s]), [["a", 1]]);
  assert.deepEqual([p.days, p.stamps], [[], [{ k: "S:R28", day: today }]]);
  assert.deepEqual((await pull(tok, "device-new1", at, at)).notes.map((n: any) => n.text), ["written offline"], "also on a device that is up to date");
  assert.deepEqual(await reviews(tok, "device-new1", at), []);

  await reset(tok, at, true);
  const b = await pull(tok, "device-new1", 0);
  assert.deepEqual(words(b), ["a", "c"]);
  assert.deepEqual([days(b), b.stamps.map((s: any) => s.day)], [{ [before10]: 5 }, [before10, before10]]);
  assert.deepEqual(await reviews(tok, "device-new1", 0), ["review-0003"]);
});

test("a sync halfway when the reset comes: rows written after it stay reset", async () => {
  const tok = await account();
  const db = env.DB;
  const real = db.batch.bind(db);
  let at = 0;
  db.batch = async (x: any) => {
    if (!at && /INTO cards/.test(x[0].sql)) at = await reset(tok, 0);
    return real(x);
  };
  await push(tok, "device-bbbb", 0, { cards: [card("late", T)] });
  db.batch = real;
  assert.ok(at > 0);
  assert.deepEqual(words(await pull(tok, "device-new1", at)), []);
});

test("an app from before resets: told to update once the account was reset, and syncs again when that is undone", async () => {
  const tok = await account();
  assert.equal((await push(tok, "device-old1", undefined, { cards: [card("a", T)] })).status, 200, "no reset: nothing changes for it");
  const at = await reset(tok, 0);
  const r = await push(tok, "device-old1", undefined, { cards: [card("a", Date.now(), 9)] });
  assert.equal(r.status, 426);
  assert.match(r.body.error, /update/);
  assert.equal((await call("GET", "/sync/pull?device=device-old1&since=0", undefined, tok)).status, 426);
  assert.equal((await call("GET", "/sync/reviews?device=device-old1&since=0", undefined, tok)).status, 426);
  assert.deepEqual(words(await pull(tok, "device-new1", at)), []);
  await reset(tok, at, true);
  assert.equal((await push(tok, "device-old1", undefined, { cards: [card("a", Date.now(), 9)] })).status, 200);
});

test("two resets: undoing the second leaves the first, also for a device that missed both", async () => {
  const tok = await account();
  await push(tok, "device-aaaa", 0, { cards: [card("one", T)], stamps: [{ k: "S:R28", day: before10 }] });
  const r1 = await reset(tok, 0);
  await push(tok, "device-aaa2", r1, { cards: [card("two", T)], stamps: [{ k: "S:R28", day: today }] });
  const r2 = await reset(tok, r1);
  assert.ok(r2 > r1);
  await push(tok, "device-bbbb", 0, { cards: [card("missed both", T)] });
  assert.deepEqual(words(await pull(tok, "device-new1", r2)), []);
  assert.equal(await reset(tok, r2, true), r1);
  const p = await pull(tok, "device-new1", r1);
  assert.deepEqual(words(p), ["two"]);
  assert.equal(p.stamps[0].day, today);
});

test("a backup file restored after a reset counts again, and once: undoing the reset doesn't double its days", async () => {
  const tok = await account();
  const file = { cards: [card("w", T, 7)], stamps: [{ k: "S:R28", day: before10 }], reviews: [rev("review-0004", "w", T)] };
  await push(tok, "device-aaaa", 0, { ...file, days: [{ day: before10, n: 9, ok: 9 }] });
  const at = await reset(tok, 0);
  const r = await push(tok, "device-aaa2", at, { ...file, days: [{ day: before10, n: 9, ok: 9, history: true }] });
  assert.deepEqual(r.body.skipped, []);
  const p = await pull(tok, "device-new1", at);
  assert.deepEqual([words(p), days(p), p.stamps[0].day], [["w"], { [before10]: 9 }, before10]);
  assert.deepEqual(await reviews(tok, "device-new1", at), ["review-0004"]);
  // a day before the reset, as the device that undoes it sees days: yesterday counts
  const yesterday = new Date(Date.now() - DAY).toISOString().slice(0, 10);
  await push(tok, "device-bbbb", 0, { days: [{ day: yesterday, n: 3, ok: 3 }] });
  await push(tok, "device-aaa2", at, { days: [{ day: yesterday, n: 3, ok: 3, history: true }] });
  assert.equal((await call("POST", "/me/reset", { from: at, back: true, day: today }, tok)).body.reset, 0);
  assert.deepEqual(days(await pull(tok, "device-new1", 0)), { [before10]: 9, [yesterday]: 3 });
});

test("after 30 days the old progress is deleted: no undo, notes stay, and the account isn't taken for an empty one", async () => {
  const tok = await account();
  await push(tok, "device-aaaa", 0, { cards: [card("a", T), card("b", T)], days: [{ day: before10, n: 1, ok: 1 }], notes: [{ deck: "B1", card: "a", text: "note", t: T }, { deck: "zhantai:lessons", card: "device-aaaa|fin", text: "B1L01", t: T }], reviews: [rev("review-0005", "a", T)] });
  const at = await reset(tok, 0);
  const id = env.DB.db.prepare("SELECT id FROM users WHERE reset_at = ?").get(at).id;
  // the other tests' accounts are left out
  env.DB.db.prepare("UPDATE users SET reset_at = 0 WHERE id <> ?").run(id);
  const left = () => ["cards", "days", "reviews", "notes"].map((t) => env.DB.db.prepare(`SELECT COUNT(*) AS n FROM ${t} WHERE user_id = ?`).get(id).n);
  assert.equal(await resetDaily(env, at + RESET_DAYS * DAY), 0, "not while it can be undone");
  // three rows a day, so it takes two days
  assert.equal(await resetDaily(env, at + (RESET_DAYS + 2) * DAY, 3), 3);
  assert.equal(await resetDaily(env, at + (RESET_DAYS + 3) * DAY, 3), 2);
  assert.deepEqual(left(), [0, 0, 0, 1]);
  env.DB.db.prepare("DELETE FROM notes WHERE user_id = ?").run(id);
  env.DB.db.prepare("UPDATE users SET reset_at = ?, created_at = 1 WHERE id = ?").run(at - 40 * DAY, id);
  env.DB.db.prepare("INSERT INTO cards VALUES (?, 'B1', 'h', 'z', '{}', 1, 1, 1)").run(id);
  await resetDaily(env);
  assert.equal(env.DB.db.prepare("SELECT used FROM users WHERE id = ?").get(id).used, 1);
  await account();
  assert.equal((await call("GET", "/me", undefined, tok)).status, 200, "the clean-up of empty accounts (code.ts) leaves it");
  assert.equal((await call("POST", "/me/reset", { from: at - 40 * DAY, back: true }, tok)).status, 410);
});

test("on Next, until the live API knows resets, only a Sandbox test account can be reset", async () => {
  env.RESET_NEXT = "test";
  try {
    const mine = await account("Mei");
    const testing = await account("sandbox-test 2026-12-30");
    const r = await call("POST", "/me/reset", { from: 0 }, mine, NEXT);
    assert.equal(r.status, 403);
    assert.equal((await call("GET", "/me", undefined, mine)).body.user.reset, 0);
    assert.equal((await call("POST", "/me/reset", { from: 0 }, testing, NEXT)).status, 200);
    assert.equal((await call("POST", "/me/reset", { from: 0 }, mine, LIVE)).status, 200);
  } finally {
    delete env.RESET_NEXT;
  }
});

test("the reset needs a session and a whole number", async () => {
  assert.equal((await call("POST", "/me/reset", { from: 0 })).status, 401);
  const tok = await account();
  assert.equal((await call("POST", "/me/reset", { from: "0; DROP" }, tok)).status, 400);
  assert.equal((await call("POST", "/me/reset", {}, tok)).status, 400);
  assert.equal((await push(tok, "device-aaaa", -5, {})).status, 400);
});
