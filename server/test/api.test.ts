/* End-to-end tests of the Worker: real routing, real SQL (SQLite), real RSA signatures. Run with `npm test`. */
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import worker from "../src/index.ts";
import { b64urlEncode, setCertFetcher } from "../src/auth.ts";
import { D1Shim } from "./d1-shim.ts";
import { USAGE_CAP } from "../src/sync.ts";
import { REVIEW_ROOM } from "../src/reviews.ts";
import { CODE_ABC, CODE_NEW_PER_DAY, CODE_NEW_PER_IP, checkChar, codeState, fmtCode, newCode, normCode } from "../src/code.ts";
import { ERROR_BATCH, ERROR_NEW_PER_DAY, ERROR_ROWS, scrub } from "../src/errors.ts";
import { FEEDBACK_NEW_PER_DAY, IMAGE_ROWS } from "../src/feedback.ts";
import { skyOf } from "../src/weather.ts";

const here = dirname(fileURLToPath(import.meta.url));
const CLIENT_ID = "test-client.apps.googleusercontent.com";
const ORIGIN = "https://learntw.iamlaggingsobad.workers.dev";
let env: any;
let keys: CryptoKeyPair;

before(async () => {
  keys = (await crypto.subtle.generateKey(
    { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
    true,
    ["sign", "verify"],
  )) as CryptoKeyPair;
  const pub = await crypto.subtle.exportKey("jwk", keys.publicKey);
  setCertFetcher(async () => ({ keys: [{ ...pub, kid: "k1" }], maxAge: 3600 }));
  env = { DB: new D1Shim(join(here, "..", "migrations")), GOOGLE_CLIENT_ID: CLIENT_ID, ALLOWED_ORIGINS: ORIGIN + ",http://localhost:8000" };
});

const enc = (o: unknown) => b64urlEncode(new TextEncoder().encode(JSON.stringify(o)));
async function googleToken(claims: Record<string, unknown>, key = keys.privateKey, kid = "k1") {
  const now = Math.floor(Date.now() / 1000);
  const body = enc({ iss: "https://accounts.google.com", aud: CLIENT_ID, iat: now, exp: now + 3600, ...claims });
  const head = enc({ alg: "RS256", kid, typ: "JWT" });
  const sig = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(`${head}.${body}`)));
  return `${head}.${body}.${b64urlEncode(sig)}`;
}

async function call(method: string, path: string, body?: unknown, token?: string, origin = ORIGIN) {
  const headers: Record<string, string> = { Origin: origin };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await worker.fetch(new Request("https://api.test" + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }), env);
  return { status: res.status, body: (await res.json().catch(() => null)) as any, headers: res.headers };
}
async function signIn(sub: string, device = "device-aaaa") {
  const r = await call("POST", "/auth/google", { credential: await googleToken({ sub, email: sub + "@example.com", name: sub }), device });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return r.body.token as string;
}
const card = (card: string, t: number, s: number, extra: object = {}) => ({ deck: "ACICC_Book1", mode: "h", card, rec: { b: 1, d: 0, s, r: 1, w: 0, t, ...extra } });
const pullAll = async (tok: string, device = "device-aaaa", since = 0) => {
  const out: any = { cards: [] };
  let after: string | null = null;
  do {
    const q = `/sync/pull?device=${device}&since=${since}` + (after ? `&after=${encodeURIComponent(after)}` : "");
    const r = await call("GET", q, undefined, tok);
    assert.equal(r.status, 200, JSON.stringify(r.body));
    out.cards.push(...r.body.cards);
    if (!after) Object.assign(out, { notes: r.body.notes, days: r.body.days, stamps: r.body.stamps, now: r.body.now });
    after = r.body.next;
  } while (after);
  return out;
};

test("health and CORS", async () => {
  const ok = await call("GET", "/health");
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("Access-Control-Allow-Origin"), ORIGIN);
  const other = await call("GET", "/health", undefined, undefined, "https://evil.example");
  assert.equal(other.headers.get("Access-Control-Allow-Origin"), null);
  const pre = await worker.fetch(new Request("https://api.test/sync/push", { method: "OPTIONS", headers: { Origin: ORIGIN } }), env);
  assert.equal(pre.status, 204);
  assert.match(pre.headers.get("Access-Control-Allow-Headers") ?? "", /Authorization/);
});

test("sign-in checks Google's signature and claims", async () => {
  assert.ok(await signIn("alice"));
  const bad = async (claims: object, key?: CryptoKey, kid?: string) =>
    (await call("POST", "/auth/google", { credential: await googleToken(claims, key, kid), device: "device-aaaa" })).status;
  assert.equal(await bad({ sub: "x", aud: "someone-else" }), 401, "wrong audience");
  assert.equal(await bad({ sub: "x", iss: "https://evil.example" }), 401, "wrong issuer");
  assert.equal(await bad({ sub: "x", exp: Math.floor(Date.now() / 1000) - 3600 }), 401, "expired");
  const other = (await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"])) as CryptoKeyPair;
  assert.equal(await bad({ sub: "x" }, other.privateKey), 401, "signed by someone else");
  assert.equal(await bad({ sub: "x" }, undefined, "unknown-kid"), 401, "unknown key");
  assert.equal((await call("POST", "/auth/google", { credential: "eyJub3Q.YSBqd3QgYXQgYWxs.c2ln", device: "device-aaaa" })).status, 401);
});

test("data routes need a valid session", async () => {
  assert.equal((await call("GET", "/me")).status, 401);
  assert.equal((await call("GET", "/me", undefined, "x".repeat(43))).status, 401);
  const tok = await signIn("bob");
  const me = await call("GET", "/me", undefined, tok);
  assert.equal(me.body.user.email, "bob@example.com");
  assert.equal((await call("POST", "/auth/logout", {}, tok)).status, 200);
  assert.equal((await call("GET", "/me", undefined, tok)).status, 401, "token dead after logout");
});

test("newest answer wins, whatever order pushes arrive in", async () => {
  const tok = await signIn("carol");
  const push = (cards: object[]) => call("POST", "/sync/push", { device: "device-aaaa", cards }, tok);
  assert.equal((await push([card("好|hǎo|good", 1000, 3)])).body.stored, 1);
  assert.equal((await push([card("好|hǎo|good", 900, 9)])).body.stored, 0, "older answer ignored");
  assert.equal((await push([card("好|hǎo|good", 1000, 2)])).body.stored, 0, "same time, fewer reviews ignored");
  assert.equal((await push([card("好|hǎo|good", 1000, 4)])).body.stored, 1, "same time, more reviews wins");
  assert.equal((await push([card("好|hǎo|good", 2000, 5, { S: 3.2, D: 5.1, L: 2000 })])).body.stored, 1);
  assert.equal((await push([card("好|hǎo|good", 2000, 5, { S: 3.2, D: 5.1, L: 2000 })])).body.stored, 0, "repeat push is a no-op");
  const p = await pullAll(tok);
  assert.equal(p.cards.length, 1);
  assert.deepEqual(p.cards[0].rec, { b: 1, d: 0, s: 5, r: 1, w: 0, t: 2000, S: 3.2, D: 5.1, L: 2000 });
});

test("people never see or overwrite each other's data", async () => {
  const a = await signIn("dave"), b = await signIn("erin");
  await call("POST", "/sync/push", { device: "device-aaaa", cards: [card("你|nǐ|you", 5000, 1)], notes: [{ deck: "ACICC_Book1", card: "你|nǐ|you", text: "dave's note", t: 1 }] }, a);
  await call("POST", "/sync/push", { device: "device-bbbb", cards: [card("你|nǐ|you", 9000, 7)] }, b);
  const pa = await pullAll(a), pb = await pullAll(b, "device-bbbb");
  assert.equal(pa.cards[0].rec.t, 5000, "erin's newer answer didn't touch dave's row");
  assert.equal(pb.cards[0].rec.t, 9000);
  assert.equal(pb.notes.length, 0, "erin can't see dave's note");
  // A user id in the body is ignored: identity only comes from the session.
  await call("POST", "/sync/push", { device: "device-bbbb", user_id: "whatever", cards: [card("他|tā|he", 1, 1)] }, b);
  assert.equal((await pullAll(a)).cards.length, 1);
});

test("two devices studying the same day add up; history isn't counted twice", async () => {
  const tok = await signIn("frank");
  await call("POST", "/sync/push", { device: "phone-1234", days: [{ day: "2026-12-03", n: 100, ok: 90 }] }, tok);
  await call("POST", "/sync/push", { device: "laptop-123", days: [{ day: "2026-12-03", n: 40, ok: 30 }] }, tok);
  const fromPhone = await pullAll(tok, "phone-1234");
  assert.deepEqual(fromPhone.days, [{ day: "2026-12-03", n: 40, ok: 30 }], "the phone gets the laptop's answers");
  // The phone later does more: its own row is replaced, the laptop's is untouched.
  await call("POST", "/sync/push", { device: "phone-1234", days: [{ day: "2026-12-03", n: 120, ok: 100 }] }, tok);
  assert.deepEqual((await pullAll(tok, "laptop-123")).days, [{ day: "2026-12-03", n: 120, ok: 100 }]);
  // A new tablet's first sync carries a copy of old history: kept only for days nobody reported.
  await call("POST", "/sync/push", { device: "tablet-12", days: [{ day: "2026-12-03", n: 100, ok: 90, history: true }, { day: "2026-11-30", n: 12, ok: 10, history: true }] }, tok);
  const fromLaptop = await pullAll(tok, "laptop-123");
  const byDay = Object.fromEntries(fromLaptop.days.map((d: any) => [d.day, d.n]));
  assert.equal(byDay["2026-12-03"], 120, "copied history didn't double the 3rd");
  assert.equal(byDay["2026-11-30"], 12, "but a day only the tablet knew is kept");
});

test("history: the days turned away are reported; a device's own days are always kept (signing in again)", async () => {
  const tok = await signIn("hana");
  await call("POST", "/sync/push", { device: "phone-1234", days: [{ day: "2026-11-20", n: 10, ok: 9 }] }, tok);
  await call("POST", "/sync/push", { device: "laptop-123", days: [{ day: "2026-11-20", n: 5, ok: 5 }] }, tok);
  // the laptop signs out and in again: its first sync resends its own history as "history"
  const r = await call("POST", "/sync/push", { device: "laptop-123", days: [{ day: "2026-11-20", n: 6, ok: 6, history: true }] }, tok);
  assert.deepEqual(r.body.skipped, [], "the laptop's own day is not turned away");
  assert.deepEqual((await pullAll(tok, "phone-1234")).days, [{ day: "2026-11-20", n: 6, ok: 6 }], "and it is updated, not lost");
  // a new tablet's copy of that day is turned away, and the reply says so
  const t = await call("POST", "/sync/push", { device: "tablet-12", days: [{ day: "2026-11-20", n: 15, ok: 14, history: true }, { day: "2026-11-01", n: 3, ok: 3, history: true }] }, tok);
  assert.deepEqual(t.body.skipped, ["2026-11-20"]);
});

test("notes: latest edit wins; stamps: earliest date wins", async () => {
  const tok = await signIn("gina");
  const n = (text: string, t: number) => call("POST", "/sync/push", { device: "device-aaaa", notes: [{ deck: "B", card: "k", text, t }], stamps: [] }, tok);
  await n("first", 10);
  await n("old edit", 5);
  await n("latest", 20);
  assert.equal((await pullAll(tok)).notes[0].text, "latest");
  const s = (day: string) => call("POST", "/sync/push", { device: "device-aaaa", stamps: [{ k: "streak7", day }] }, tok);
  await s("2026-12-03");
  await s("2026-12-05");
  await s("2026-12-01");
  assert.deepEqual((await pullAll(tok)).stamps, [{ k: "streak7", day: "2026-12-01" }]);
});

test("a wrong device clock is corrected, and no time is stored in the future", async () => {
  const tok = await signIn("jade");
  const DAY = 86_400_000;
  const now = Date.now();
  const push = (body: object) => call("POST", "/sync/push", { device: "device-aaaa", ...body }, tok);
  // a phone a day ahead: its answer from 5 s ago is moved back onto the server's clock, due date too
  const r = await push({ clock: now + DAY, cards: [card("快|kuài|fast", now + DAY - 5000, 1, { d: now + 2 * DAY })] });
  assert.equal(r.status, 200);
  assert.ok(Math.abs(r.body.skew + DAY) < 1000, "skew is about one day back");
  // a clock that is only a little off is left alone
  const r2 = await push({ clock: now + 30_000, cards: [card("好|hǎo|good", 1000, 1)], notes: [{ deck: "B", card: "k", text: "n", t: now + DAY }] });
  assert.equal(r2.body.skew, 0);
  const p = await pullAll(tok);
  const fast = p.cards.find((c: any) => c.card === "快|kuài|fast").rec;
  assert.ok(Math.abs(fast.t - (now - 5000)) < 1000, "answer time is on the server's clock");
  assert.ok(Math.abs(fast.d - (now + DAY)) < 1000, "due date is shifted the same way");
  assert.equal(p.cards.find((c: any) => c.card === "好|hǎo|good").rec.t, 1000, "a normal time is untouched");
  assert.ok(p.notes[0].t <= Date.now(), "a time in the future is clamped to now");
  // the FSRS review time L moves with the answer time, so the app keeps the card's FSRS memory
  const r3 = await push({ clock: now + DAY, cards: [card("小|xiǎo|small", now + DAY - 7000, 1, { S: 3, D: 5, L: now + DAY - 7000 })] });
  assert.equal(r3.status, 200);
  const small = (await pullAll(tok)).cards.find((c: any) => c.card === "小|xiǎo|small").rec;
  assert.equal(small.L, small.t, "L still equals t after the shift");
  // an older app that sends no clock still works
  assert.equal((await push({ cards: [card("大|dà|big", 5, 1)] })).status, 200);
});

test("incremental pulls and paging", async () => {
  const tok = await signIn("hank");
  const all = Array.from({ length: 4500 }, (_, i) => card("w" + i, 100 + i, 1));
  for (let i = 0; i < all.length; i += 2000) {
    const r = await call("POST", "/sync/push", { device: "device-aaaa", cards: all.slice(i, i + 2000) }, tok);
    assert.equal(r.status, 200);
  }
  const first = await pullAll(tok);
  assert.equal(first.cards.length, 4500, "three pages, nothing lost or repeated");
  assert.equal(new Set(first.cards.map((c: any) => c.card)).size, 4500);
  await new Promise((r) => setTimeout(r, 5));
  await call("POST", "/sync/push", { device: "device-aaaa", cards: [card("w7", 99999, 2)] }, tok);
  const later = await pullAll(tok, "device-aaaa", first.now);
  assert.deepEqual(later.cards.map((c: any) => c.card), ["w7"], "only what changed since last time");
});

test("bad input is refused before it reaches the database", async () => {
  const tok = await signIn("ivan");
  const p = (body: object) => call("POST", "/sync/push", { device: "device-aaaa", ...body }, tok);
  assert.equal((await p({ days: [{ day: "yesterday", n: 1, ok: 1 }] })).status, 400);
  assert.equal((await p({ days: [{ day: "2026-12-03", n: 1, ok: 5 }] })).status, 400, "more right than answered");
  assert.equal((await p({ cards: [{ deck: "d", mode: "h", card: "k", rec: { s: 1 } }] })).status, 400, "no time");
  assert.equal((await p({ cards: Array.from({ length: 2001 }, (_, i) => card("x" + i, 1, 1)) })).status, 413);
  assert.equal((await call("POST", "/sync/push", { device: "bad device!", cards: [] }, tok)).status, 400);
  assert.equal((await call("GET", "/nope", undefined, tok)).status, 404);
  assert.equal((await p({ cards: [{ ...card("k", 1, 1), mode: "zz" }] })).status, 400, "unknown quiz mode");
  for (const mode of ["c", "h", "hpe", "s:p"]) assert.equal((await p({ cards: [{ ...card("k", 1, 1), mode }] })).status, 200, mode);
});

test("each account's storage is counted, and a full account can't push more", async () => {
  const tok = await signIn("hoarder");
  const used = () => (env.DB.db.prepare("SELECT used FROM users WHERE google_sub = 'hoarder'").get() as { used: number }).used;
  const push = (body: object) => call("POST", "/sync/push", { device: "device-aaaa", ...body }, tok);
  assert.equal(used(), 0);
  assert.equal((await push({ cards: [card("k1", 1, 1)], notes: [{ deck: "ACICC_Book1", card: "k1", text: "hello", t: 1 }] })).status, 200);
  const one = used();
  assert.ok(one > 30, "a card and a note are counted");
  assert.equal((await push({ cards: [card("k1", 2, 2, { long: "x".repeat(100) })] })).status, 200);
  assert.ok(used() >= one + 100, "a bigger record counts its growth");

  env.DB.db.prepare("UPDATE users SET used = ? WHERE google_sub = 'hoarder'").run(USAGE_CAP);
  const full = await push({ cards: [card("k2", 3, 1)] });
  assert.equal(full.status, 413);
  assert.match(full.body.error, /storage is full/);
  assert.equal((await pullAll(tok)).cards.length, 1, "pulling still works");
  assert.equal((await call("GET", "/me", undefined, await signIn("someone-else"))).status, 200);
});

test("deleting the account removes everything", async () => {
  const tok = await signIn("judy");
  await call("POST", "/sync/push", { device: "device-aaaa", cards: [card("k", 1, 1)], days: [{ day: "2026-12-01", n: 1, ok: 1 }], reviews: [review("judy-rev-1", 5)] }, tok);
  assert.equal((await call("DELETE", "/me", undefined, tok)).status, 200);
  assert.equal((await call("GET", "/me", undefined, tok)).status, 401);
  const tok2 = await signIn("judy");
  const p = await pullAll(tok2);
  assert.equal(p.cards.length + p.days.length, 0, "a fresh account starts empty");
  assert.equal((await pullReviews(tok2, "device-bbbb")).length, 0, "the review log is gone too");
});

/* ---- the review log ---- */
const review = (id: string, t: number, extra: object = {}) => ({ id, deck: "ACICC_Book1", mode: "h", card: "好|hǎo|good", t, g: 3, v: 0, el: 0, iv: 3, ms: 2400, S: 3.17, D: 5.3, ...extra });
const pullReviews = async (tok: string, device = "device-aaaa", since = 0) => {
  const out: any[] = [];
  let after: string | null = null;
  do {
    const r = await call("GET", `/sync/reviews?device=${device}&since=${since}` + (after ? `&after=${encodeURIComponent(after)}` : ""), undefined, tok);
    assert.equal(r.status, 200, JSON.stringify(r.body));
    out.push(...r.body.reviews);
    after = r.body.next;
  } while (after);
  return out;
};

test("reviews: stored once per id, from every device; an edit with a higher count replaces the row", async () => {
  const tok = await signIn("kim");
  const push = (device: string, reviews: object[]) => call("POST", "/sync/push", { device, reviews }, tok);
  const r = await push("phone-1234", [review("rev-phone-01", 1000), review("rev-phone-02", 2000, { g: 1, iv: 0, S0: 3.17, D0: 5.3 })]);
  assert.equal(r.status, 200);
  assert.equal(r.body.reviews, 2);
  assert.equal(r.body.reviewsFull, false);
  assert.equal((await push("phone-1234", [review("rev-phone-01", 1000)])).body.reviews, 0, "pushing the same answer again changes nothing");
  // two devices answering offline: their logs add up, nothing is overwritten
  await push("laptop-123", [review("rev-laptop-1", 1500)]);
  assert.deepEqual((await pullReviews(tok, "phone-1234", 1)).map((x: any) => x.id), ["rev-laptop-1"], "a device gets the others' answers, not its own");
  const all = await pullReviews(tok, "phone-1234", 0);
  assert.deepEqual(all.map((x: any) => x.id).sort(), ["rev-laptop-1", "rev-phone-01", "rev-phone-02"], "a full pull has everything");
  assert.deepEqual(all.find((x: any) => x.id === "rev-phone-02"), { id: "rev-phone-02", deck: "ACICC_Book1", mode: "h", card: "好|hǎo|good", t: 2000, g: 1, v: 0, el: 0, iv: 0, ms: 2400, S0: 3.17, D0: 5.3, S: 3.17, D: 5.3 });
  // undone on the phone: the edit (v 1) replaces the row, an older copy (v 0) can't bring it back; the time stays
  assert.equal((await push("phone-1234", [review("rev-phone-01", 9999, { v: 1, x: 1 })])).body.reviews, 1);
  assert.equal((await push("tablet-12", [review("rev-phone-01", 1000, { v: 0 })])).body.reviews, 0);
  const undone = (await pullReviews(tok, "laptop-123", 0)).find((x: any) => x.id === "rev-phone-01");
  assert.equal(undone.x, 1);
  assert.equal(undone.t, 1000, "the answer time never changes once stored");
  // another person's log is separate, even with the same ids
  const other = await signIn("lee");
  assert.equal((await call("POST", "/sync/push", { device: "phone-1234", reviews: [review("rev-phone-01", 5)] }, other)).body.reviews, 1);
  assert.equal((await pullReviews(other)).length, 1);
  assert.equal((await pullReviews(tok, "x-device-1")).length, 3);
});

test("a word only met in a lesson (no answers, no time) loses to every real answer, whichever comes first", async () => {
  const tok = await signIn("met-words");
  const met = { b: 0, d: 5000, s: 0, r: 0, w: 0, t: 0 };
  const push = (card: string, rec: object, clock?: number) => call("POST", "/sync/push", { device: "device-aaaa", clock, cards: [{ deck: "ACICC_Book1", mode: "h", card, rec }] }, tok);
  const real = { b: 1, d: 9000, s: 1, r: 1, w: 0, t: 1000 };
  // answers from before the app kept times have none either
  const old = { b: 4, d: 9000, s: 12, r: 11, w: 1, t: 0 };
  for (const [name, rec] of [["real", real], ["old", old]] as const) {
    for (const [i, order] of [[met, rec], [rec, met]].entries()) {
      for (const r of order) assert.equal((await push(name + i, r)).status, 200);
    }
  }
  assert.equal((await push("clock", met, Date.now() - 3 * 864e5)).status, 200, "a wrong clock gives it no time");
  const got = (await call("GET", "/sync/pull?device=device-bbbb&since=0", undefined, tok)).body.cards as { card: string; rec: typeof met }[];
  assert.deepEqual(Object.fromEntries(got.map((c) => [c.card, [c.rec.s, c.rec.t]])), { real0: [1, 1000], real1: [1, 1000], old0: [12, 0], old1: [12, 0], clock: [0, 0] });
});

test("reviews: a wrong device clock is corrected once; later edits keep the time", async () => {
  const tok = await signIn("mia");
  const DAY = 86_400_000;
  const now = Date.now();
  const r = await call("POST", "/sync/push", { device: "device-aaaa", clock: now + DAY, reviews: [review("rev-clock-1", now + DAY - 5000, { el: 3 * DAY })] }, tok);
  assert.ok(Math.abs(r.body.skew + DAY) < 1000);
  const got = (await pullReviews(tok, "device-bbbb"))[0];
  assert.ok(Math.abs(got.t - (now - 5000)) < 1000, "moved onto the server's clock");
  assert.equal(got.el, 3 * DAY, "a length of time isn't moved");
  await call("POST", "/sync/push", { device: "device-aaaa", clock: now + DAY, reviews: [review("rev-clock-1", got.t, { v: 1, g: 2 })] }, tok);
  const again = (await pullReviews(tok, "device-bbbb"))[0];
  assert.equal(again.g, 2);
  assert.equal(again.t, got.t, "not moved a second time");
  // a time in the future is never stored
  await call("POST", "/sync/push", { device: "device-aaaa", reviews: [review("rev-future", now + 10 * DAY)] }, tok);
  assert.ok((await pullReviews(tok, "device-bbbb")).find((x: any) => x.id === "rev-future").t <= Date.now());
});

test("B7: a review restored from a backup keeps its time, even from a device whose clock is wrong", async () => {
  const tok = await signIn("rosa");
  const DAY = 86_400_000;
  const now = Date.now();
  const t = now - 3 * DAY;
  await call("POST", "/sync/push", { device: "device-aaaa", clock: now + DAY, reviews: [review("rev-restored", t, { rs: 1 })] }, tok);
  const got = (await pullReviews(tok, "device-bbbb")).find((x: any) => x.id === "rev-restored");
  assert.equal(got.t, t, "not moved by the clock fix");
  assert.equal(got.rs, undefined, "the flag isn't stored or sent back");
  // still never in the future
  await call("POST", "/sync/push", { device: "device-aaaa", reviews: [review("rev-restored-2", now + 10 * DAY, { rs: 1 })] }, tok);
  assert.ok((await pullReviews(tok, "device-bbbb")).find((x: any) => x.id === "rev-restored-2").t <= Date.now());
});

test("reviews: pulled in pages", async () => {
  const tok = await signIn("ned");
  const all = Array.from({ length: 6000 }, (_, i) => review("rev-page-" + String(i).padStart(5, "0"), 100 + i));
  for (let i = 0; i < all.length; i += 2000) assert.equal((await call("POST", "/sync/push", { device: "device-aaaa", reviews: all.slice(i, i + 2000) }, tok)).status, 200);
  const got = await pullReviews(tok, "device-bbbb");
  assert.equal(got.length, 6000);
  assert.equal(new Set(got.map((x: any) => x.id)).size, 6000, "nothing lost or repeated");
  assert.equal((await call("GET", "/sync/reviews?device=device-bbbb&since=0&after=nope", undefined, tok)).status, 400);
});

test("reviews: bad input is refused whole, and only the known quiz modes are taken", async () => {
  const tok = await signIn("ola");
  const p = (reviews: object[]) => call("POST", "/sync/push", { device: "device-aaaa", reviews }, tok);
  const bad: [string, object][] = [
    ["short id", { id: "x" }],
    ["id with spaces", { id: "has spaces in it" }],
    ["unknown mode", { mode: "zz" }],
    ["grade 5", { g: 5 }],
    ["no time", { t: undefined }],
    ["negative interval", { iv: -1 }],
    ["answer time too long", { ms: 3_600_000 }],
    ["difficulty out of range", { D: 11 }],
    ["stability not a number", { S: "big" }],
    ["undone not 0/1", { x: 2 }],
    ["restored not 0/1", { rs: "yes" }],
  ];
  for (const [what, extra] of bad) assert.equal((await p([review("rev-ok-0001", 5), review("rev-bad-0001", 5, extra)])).status, 400, what);
  assert.equal((await pullReviews(tok)).length, 0, "nothing from a refused push was stored");
  for (const mode of ["c", "hpe", "s:p", "l"]) assert.equal((await p([review("rev-mode-" + mode.replace(":", ""), 5, { mode })])).status, 200, mode);
  // a word only heard is an answer, never a schedule of its own
  const heard = { deck: "ACICC_Book1", mode: "l", card: "好|hǎo|good", rec: { b: 1, d: 5, s: 1, r: 1, w: 0, t: 5 } };
  assert.equal((await call("POST", "/sync/push", { device: "device-aaaa", cards: [heard] }, tok)).status, 400);
  const big = Array.from({ length: 2001 }, (_, i) => review("rev-many-" + i, 5));
  assert.equal((await p(big)).status, 413, "the per-push limit counts reviews");
});

test("reviews: counted in the account's storage, and stopped before the limit so progress keeps its room", async () => {
  const tok = await signIn("pia");
  const used = () => (env.DB.db.prepare("SELECT used FROM users WHERE google_sub = 'pia'").get() as { used: number }).used;
  const push = (body: object) => call("POST", "/sync/push", { device: "device-aaaa", ...body }, tok);
  await push({ reviews: [review("rev-used-01", 5)] });
  assert.ok(used() > 60, "a review is counted");
  env.DB.db.prepare("UPDATE users SET used = ? WHERE google_sub = 'pia'").run(USAGE_CAP - REVIEW_ROOM);
  const r = await push({ reviews: [review("rev-used-02", 6)], cards: [card("k9", 7, 1)] });
  assert.equal(r.status, 200, "the push still works");
  assert.equal(r.body.reviewsFull, true);
  assert.equal(r.body.reviews, 0, "but the review isn't stored");
  assert.equal((await pullAll(tok)).cards.length, 1, "while progress still is");
  assert.equal((await pullReviews(tok, "device-bbbb")).length, 1);
});

/* a stand-in for Cloudflare's rate limiter: `n` requests per key, then refused */
const fakeLimiter = (n: number) => {
  const used = new Map<string, number>();
  return { limit: async ({ key }: { key: string }) => {
    used.set(key, (used.get(key) ?? 0) + 1);
    return { success: (used.get(key) ?? 0) <= n };
  } };
};

test("rate limits: sign-in per IP address, the rest per user, with Retry-After", async () => {
  const tok = await signIn("rl-user");
  const other = await signIn("rl-other");
  env.AUTH_LIMIT = fakeLimiter(2);
  env.API_LIMIT = fakeLimiter(3);
  try {
    const signInFrom = async (ip: string) => {
      const res = await worker.fetch(new Request("https://api.test/auth/google", {
        method: "POST",
        headers: { Origin: ORIGIN, "Content-Type": "application/json", "CF-Connecting-IP": ip },
        body: JSON.stringify({ credential: await googleToken({ sub: "rl-new", email: "rl@example.com" }), device: "device-aaaa" }),
      }), env);
      return res;
    };
    assert.equal((await signInFrom("1.1.1.1")).status, 200);
    assert.equal((await signInFrom("1.1.1.1")).status, 200);
    const refused = await signInFrom("1.1.1.1");
    assert.equal(refused.status, 429);
    assert.equal(refused.headers.get("Retry-After"), "60");
    assert.equal(refused.headers.get("Access-Control-Allow-Origin"), ORIGIN, "the app can read the error");
    assert.equal((await signInFrom("2.2.2.2")).status, 200, "another address isn't affected");

    for (let i = 0; i < 3; i++) assert.equal((await call("GET", "/me", undefined, tok)).status, 200);
    const busy = await call("GET", "/sync/pull?device=device-aaaa&since=0", undefined, tok);
    assert.equal(busy.status, 429);
    assert.match(busy.body.error, /too many requests/);
    assert.equal((await call("GET", "/me", undefined, other)).status, 200, "another user isn't affected");
    assert.equal((await call("GET", "/health")).status, 200, "health is never limited");
  } finally {
    delete env.AUTH_LIMIT;
    delete env.API_LIMIT;
  }
});

test("made-up tokens are rate limited per IP address before the database is asked", async () => {
  env.IP_LIMIT = fakeLimiter(3);
  const reads: string[] = [];
  const real = env.DB.prepare.bind(env.DB);
  env.DB.prepare = (sql: string) => {
    reads.push(sql);
    return real(sql);
  };
  try {
    const fake = (ip: string) => worker.fetch(new Request("https://api.test/me", { headers: { Origin: ORIGIN, Authorization: "Bearer " + "x".repeat(40), "CF-Connecting-IP": ip } }), env);
    for (let i = 0; i < 3; i++) assert.equal((await fake("3.3.3.3")).status, 401);
    const n = reads.length;
    const refused = await fake("3.3.3.3");
    assert.equal(refused.status, 429);
    assert.equal(reads.length, n, "no database read once the limit is hit");
    assert.equal((await fake("4.4.4.4")).status, 401, "another address isn't affected");
  } finally {
    delete env.IP_LIMIT;
    delete env.DB.prepare;
  }
});

/* ---- error reports (POST /errors) ---- */

const report = (body: unknown, origin = ORIGIN, ip = "5.5.5.5") =>
  worker.fetch(new Request("https://api.test/errors", { method: "POST", headers: { Origin: origin, "Content-Type": "application/json", "CF-Connecting-IP": ip }, body: JSON.stringify(body) }), env);
const errRows = () => env.DB.db.prepare("SELECT * FROM errors ORDER BY last_seen DESC").all() as any[];
const oops = (m: string, extra: object = {}) => ({ k: "error", m, s: "js/answer.js:10:5", st: "at record (js/answer.js:10:5)", ...extra });

test("error reports: the same error adds to one row; nothing about the user is stored", async () => {
  env.DB.db.exec("DELETE FROM errors");
  const r = await report({ v: "v1.7.0", b: "Chrome 131 Android", e: [oops("x is undefined", { n: 3 }), { k: "rejection", m: "fetch failed" }] });
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("Access-Control-Allow-Origin"), ORIGIN);
  assert.equal((await report({ v: "v1.7.0", b: "Firefox 133 Windows", e: [oops("x is undefined")] })).status, 200);
  const rows = errRows();
  assert.equal(rows.length, 2);
  const x = rows.find((r) => r.message === "x is undefined");
  assert.equal(x.count, 4);
  assert.equal(x.browser, "Firefox 133 Windows", "keeps the last browser seen");
  assert.equal(x.source, "js/answer.js:10:5");
  assert.equal(rows.find((r) => r.kind === "rejection").message, "fetch failed");
  assert.deepEqual(Object.keys(x).sort(), ["browser", "build", "channel", "count", "first_seen", "kind", "last_seen", "message", "sig", "source", "stack", "version"], "no user, device or IP column");
  assert.ok(!JSON.stringify(rows).includes("5.5.5.5"));
  // a new version is a new row: a fixed error that comes back shows up again
  await report({ v: "v1.7.1", e: [oops("x is undefined")] });
  assert.equal(errRows().length, 3);
});

test("error reports: Next and phone previews are kept apart from live, by the page's address", async () => {
  env.DB.db.exec("DELETE FROM errors");
  const NEXT = ORIGIN.replace("https://", "https://next-");
  const WIP = ORIGIN.replace("https://", "https://wip-option-a-");
  const was = env.ALLOWED_ORIGINS;
  env.ALLOWED_ORIGINS = was + "," + NEXT;
  try {
    assert.equal((await report({ v: "v1.11.0", l: "v1.11.0+abc1234", e: [oops("same bug")] })).status, 200);
    assert.equal((await report({ v: "v1.11.0", l: "v1.12.0-next.7+def5678", e: [oops("same bug")] }, NEXT)).status, 200);
    // an older Next app sends no build: its address still tells
    assert.equal((await report({ v: "v1.11.0", e: [oops("same bug")] }, NEXT)).status, 200);
    const w = await report({ v: "v1.11.0", l: "v1.12.0-wip.option-a+abc1234", e: [oops("same bug")] }, WIP);
    assert.equal(w.status, 200, "phone previews may report errors");
    assert.equal(w.headers.get("Access-Control-Allow-Origin"), WIP);
    const rows = errRows();
    assert.deepEqual(rows.map((r) => r.channel + " " + r.build).sort(), ["live v1.11.0+abc1234", "next null", "next v1.12.0-next.7+def5678", "wip v1.12.0-wip.option-a+abc1234"]);
    assert.ok(rows.every((r) => r.version === "v1.11.0" && r.count === 1));
    // a bad build is left out, not refused; a look-alike address of another site is refused
    assert.equal((await report({ v: "v1.11.0", l: "<script>", e: [oops("x")] })).status, 200);
    assert.equal(errRows().find((r) => r.message === "x").build, null);
    assert.equal((await report({ v: "v1.11.0", e: [oops("a")] }, "https://wip-a-evil.example")).status, 403);
    assert.equal((await report({ v: "v1.11.0", e: [oops("a")] }, "https://wip-a-x" + ORIGIN.slice(8))).status, 403);
    // phone previews still can't sign in or sync
    const pre = await worker.fetch(new Request("https://api.test/me", { method: "OPTIONS", headers: { Origin: WIP } }), env);
    assert.equal(pre.headers.get("Access-Control-Allow-Origin"), null);
  } finally {
    env.ALLOWED_ORIGINS = was;
  }
});

test("error reports: emails, tokens, long numbers and URL queries are removed, and fields are capped", async () => {
  env.DB.db.exec("DELETE FROM errors");
  const jwt = "eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.c2lnbmF0dXJlMTIzNDU2Nzg5MA";
  await report({ v: "v1.7.0", e: [oops(`bad token ${jwt} for kleo.test+1@gmail.com id 123456789012345 at https://x.test/a.js?key=secret#frag`, { st: "Bearer abc.def ".repeat(400) })] });
  const [row] = errRows();
  assert.equal(row.message, "bad token <token> for <email> id <n> at https://x.test/a.js");
  assert.ok(row.stack.length <= 1500);
  assert.doesNotMatch(row.stack, /abc\.def/);
  assert.equal(scrub("js/measure-words.js:120:7 renderMeasureWordDrillAnswer"), "js/measure-words.js:120:7 renderMeasureWordDrillAnswer", "file names and function names stay");
  assert.equal((await report({ v: "v1.7.0", e: [oops("m".repeat(5000))] })).status, 200);
  assert.equal(errRows().find((r) => r.message.startsWith("mmm")).message.length, 300);
});

test("error reports: refused from other sites, when malformed or too many, and rate limited per IP", async () => {
  env.DB.db.exec("DELETE FROM errors");
  assert.equal((await report({ v: "v1.7.0", e: [oops("a")] }, "https://evil.example")).status, 403);
  assert.equal((await report({ v: "nope", e: [oops("a")] })).status, 400);
  assert.equal((await report({ v: "v1.7.0", e: [] })).status, 400);
  assert.equal((await report({ v: "v1.7.0", e: Array.from({ length: ERROR_BATCH + 1 }, (_, i) => oops("e" + i)) })).status, 400);
  assert.equal((await report({ v: "v1.7.0", e: [oops("a", { n: 1e9 })] })).status, 400);
  assert.equal((await report({ v: "v1.7.0", e: [oops("a", { m: 42 })] })).status, 400);
  assert.equal(errRows().length, 0);
  env.ERROR_LIMIT = fakeLimiter(2);
  try {
    assert.equal((await report({ v: "v1.7.0", e: [oops("a")] }, ORIGIN, "6.6.6.6")).status, 200);
    assert.equal((await report({ v: "v1.7.0", e: [oops("a")] }, ORIGIN, "6.6.6.6")).status, 200);
    assert.equal((await report({ v: "v1.7.0", e: [oops("a")] }, ORIGIN, "6.6.6.6")).status, 429);
    assert.equal((await report({ v: "v1.7.0", e: [oops("a")] }, ORIGIN, "7.7.7.7")).status, 200);
  } finally {
    delete env.ERROR_LIMIT;
  }
});

test("error reports: a full report of hanzi fits under the size limit", async () => {
  env.DB.db.exec("DELETE FROM errors");
  const big = Array.from({ length: ERROR_BATCH }, (_, i) => oops("讀".repeat(299) + i, { s: "js/" + "字".repeat(100) + ".js:1:1", st: "書".repeat(1500) }));
  assert.equal((await report({ v: "v1.7.0", b: "瀏".repeat(40), e: big })).status, 200);
  assert.equal(errRows().length, ERROR_BATCH);
});

test("error reports: at most ERROR_NEW_PER_DAY new errors a day; known ones still count up", async () => {
  env.DB.db.exec("DELETE FROM errors");
  await report({ v: "v1.7.0", e: [oops("real bug")] });
  for (let i = 0; i < ERROR_NEW_PER_DAY; i += ERROR_BATCH) {
    await report({ v: "v1.7.0", e: Array.from({ length: ERROR_BATCH }, (_, j) => oops("junk " + (i + j))) });
  }
  assert.equal(errRows().length, ERROR_NEW_PER_DAY, "the junk stops at the day's quota");
  await report({ v: "v1.7.0", e: [oops("real bug")] });
  assert.equal(errRows().find((r) => r.message === "real bug").count, 2, "a known error still counts");
  // tomorrow there is room again
  env.DB.db.exec(`UPDATE errors SET first_seen = first_seen - ${2 * 86_400_000}`);
  await report({ v: "v1.7.0", e: [oops("new tomorrow")] });
  assert.ok(errRows().some((r) => r.message === "new tomorrow"));
});

test("error reports: only the newest rows are kept, and none older than 90 days", async () => {
  env.DB.db.exec("DELETE FROM errors");
  const old = Date.now() - 91 * 86_400_000;
  const ins = env.DB.db.prepare("INSERT INTO errors (sig, version, kind, message, source, stack, browser, count, first_seen, last_seen) VALUES (?, 'v1.0.0', 'error', 'm', '', '', '', 1, ?, ?)");
  ins.run("old", old, old);
  // first seen days ago (so today's quota of new rows is free), last seen just now; one clock reading, so every row
  // has its own time (a millisecond passing during the loop gave two rows the same one, and either could be dropped)
  const now = Date.now();
  for (let i = 0; i < ERROR_ROWS; i++) ins.run("s" + i, old, now - 1000 - i);
  await report({ v: "v1.7.0", e: [oops("newest")] });
  const rows = errRows();
  assert.equal(rows.length, ERROR_ROWS);
  assert.equal(rows[0].message, "newest");
  assert.ok(!rows.some((r) => r.sig === "old" || r.sig === "s" + (ERROR_ROWS - 1)), "the oldest go");
});

/* ---- sync codes (src/code.ts) ---- */

let ipN = 0;
/** each test gets its own IP address, so the per-address daily limit only counts its own accounts */
const freshIp = () => `10.0.${Math.floor(++ipN / 250)}.${ipN % 250}`;
async function callFrom(ip: string, method: string, path: string, body?: unknown, token?: string) {
  const headers: Record<string, string> = { Origin: ORIGIN, "CF-Connecting-IP": ip, "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await worker.fetch(new Request("https://api.test" + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }), env);
  return { status: res.status, body: (await res.json().catch(() => null)) as any };
}
async function newCodeAccount(nickname?: string, ip = freshIp(), device = "device-aaaa") {
  const r = await callFrom(ip, "POST", "/auth/code/new", { device, nickname });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return r.body as { token: string; code: string; user: any };
}
const codeIn = (code: string, device = "device-bbbb") => callFrom(freshIp(), "POST", "/auth/code", { code, device });

test("codes: 20 characters with a check character that catches typos", () => {
  for (let i = 0; i < 200; i++) {
    const c = newCode();
    assert.match(c, /^[0-9A-HJKMNP-TV-Z]{20}$/);
    assert.equal(codeState(c), "ok");
    assert.equal(codeState(fmtCode(c).toLowerCase()), "ok", "dashes and small letters are fine");
    // every single wrong character is caught
    const p = i % 20;
    const wrong = CODE_ABC[(CODE_ABC.indexOf(c[p]) + 1 + (i % 31)) % 32];
    assert.equal(codeState(c.slice(0, p) + wrong + c.slice(p + 1)), "typo");
  }
  assert.equal(normCode("abcd-efgh ijkl o"), "ABCDEFGH1JK1" + "0", "I and L read as 1, O as 0");
  assert.equal(codeState("ABCD"), "short");
  assert.equal(codeState("ABCD-U"), "typo", "U isn't in the alphabet");
});

test("codes: a new account gets a code once; the code signs another device in to the same progress", async () => {
  const a = await newCodeAccount("Mei");
  assert.match(a.code, /^([0-9A-Z]{4}-){4}[0-9A-Z]{4}$/);
  assert.match(a.user.id, /^[0-9a-f]{8}$/);
  assert.deepEqual(a.user, { id: a.user.id, reset: 0, email: null, name: null, nickname: "Mei", code: true, google: false });
  const stored = env.DB.db.prepare("SELECT * FROM users WHERE nickname = 'Mei'").get();
  assert.ok(!JSON.stringify(stored).includes(a.code.replace(/-/g, "")), "the code itself is never stored");

  await call("POST", "/sync/push", { device: "device-aaaa", cards: [card("好|hǎo|good", 1000, 3)] }, a.token);
  // typed sloppily: small letters, spaces instead of dashes, O for 0
  const typed = a.code.toLowerCase().replace(/-/g, " ").replace(/0/g, "o");
  const b = await codeIn(typed);
  assert.equal(b.status, 200, JSON.stringify(b.body));
  assert.equal(b.body.user.nickname, "Mei");
  assert.equal(b.body.user.id, a.user.id, "the device can tell it is the same account");
  assert.equal((await pullAll(b.body.token, "device-bbbb")).cards[0].rec.s, 3, "the second device sees the first one's progress");
});

test("codes: a typo, an unknown code and junk are refused", async () => {
  const a = await newCodeAccount();
  const c = a.code.replace(/-/g, "");
  const swapped = c.slice(0, 3) + CODE_ABC[(CODE_ABC.indexOf(c[3]) + 7) % 32] + c.slice(4);
  const typo = await codeIn(swapped);
  assert.equal(typo.status, 400);
  assert.match(typo.body.error, /typo/);
  const body = newCode().slice(0, 19);
  const unknown = await codeIn(body + checkChar(body));
  assert.equal(unknown.status, 401, "a valid-looking code nobody has");
  assert.equal((await codeIn("x".repeat(500))).status, 400);
  assert.equal((await callFrom(freshIp(), "POST", "/auth/code", { code: a.code, device: "bad device!" })).status, 400);
  assert.equal((await callFrom(freshIp(), "POST", "/auth/code/new", { device: "device-aaaa", nickname: "x".repeat(41) })).status, 400);
});

test("codes: a new code stops the old one and signs out the other code devices, but not Google ones", async () => {
  const a = await newCodeAccount();
  const b = (await codeIn(a.code)).body.token;
  const g = await linkedGoogle(a.token, "code-change-g");
  const r = await call("POST", "/me/code", {}, a.token);
  assert.equal(r.status, 200);
  assert.notEqual(r.body.code, a.code);
  assert.equal((await codeIn(a.code)).status, 401, "old code dead");
  assert.equal((await call("GET", "/me", undefined, b)).status, 401, "the other code device is signed out");
  assert.equal((await call("GET", "/me", undefined, a.token)).status, 200, "this device stays");
  assert.equal((await call("GET", "/me", undefined, g)).status, 200, "a Google device stays");
  assert.equal((await codeIn(r.body.code)).status, 200, "the new code works");
});

/** links Google account `sub` to the code account behind `tok`, then signs in with Google: that session's token */
async function linkedGoogle(tok: string, sub: string) {
  const l = await call("POST", "/me/google", { credential: await googleToken({ sub, email: sub + "@example.com", name: sub }) }, tok);
  assert.equal(l.status, 200, JSON.stringify(l.body));
  assert.equal(l.body.user.google, true);
  return signIn(sub, "device-gggg");
}

test("codes: linking an empty Google account brings its request for full access along, a decline included, and leaves none behind", async () => {
  const g = await signIn("asked-first");
  const gid = (env.DB.db.prepare("SELECT id FROM users WHERE google_sub = 'asked-first'").get() as any).id;
  assert.equal((await call("POST", "/books/request", { name: "Asked first" }, g)).status, 200);
  env.DB.db.prepare("UPDATE access_requests SET status = 'declined', decided_at = ? WHERE user_id = ?").run(Date.now(), gid);
  const a = await newCodeAccount();
  await linkedGoogle(a.token, "asked-first");
  assert.equal((await call("GET", "/books/request", undefined, a.token)).body.status, "declined");
  assert.equal((await call("POST", "/books/request", { name: "Again" }, a.token)).status, 409);
  assert.equal((env.DB.db.prepare("SELECT COUNT(*) AS n FROM access_requests WHERE user_id = ?").get(gid) as any).n, 0);
});

test("codes: a Google account can add a code; either one then opens the same progress", async () => {
  const g = await signIn("google-adds-code");
  await call("POST", "/sync/push", { device: "device-aaaa", cards: [card("他|tā|he", 2000, 2)] }, g);
  const r = await call("POST", "/me/code", {}, g);
  assert.equal(r.status, 200);
  assert.equal(r.body.user.code, true);
  assert.equal(r.body.user.google, true);
  const c = await codeIn(r.body.code);
  assert.equal((await pullAll(c.body.token, "device-bbbb")).cards.length, 1);
  // removing the code: allowed with Google, and the code devices are signed out
  assert.equal((await call("DELETE", "/me/code", undefined, g)).status, 200);
  assert.equal((await call("GET", "/me", undefined, c.body.token)).status, 401);
  assert.equal((await codeIn(r.body.code)).status, 401);
  assert.equal((await call("GET", "/me", undefined, g)).body.user.code, false);
});

test("codes: the code can't be removed from an account without Google", async () => {
  const a = await newCodeAccount();
  const r = await call("DELETE", "/me/code", undefined, a.token);
  assert.equal(r.status, 409);
  assert.equal((await codeIn(a.code)).status, 200, "the code still works");
});

test("codes: linking Google; a Google account with its own progress is refused, an empty one is taken over", async () => {
  const a = await newCodeAccount();
  await call("POST", "/sync/push", { device: "device-aaaa", cards: [card("你|nǐ|you", 3000, 4)] }, a.token);
  const busy = await signIn("link-busy");
  await call("POST", "/sync/push", { device: "device-cccc", cards: [card("我|wǒ|I", 1, 1)] }, busy);
  const refused = await call("POST", "/me/google", { credential: await googleToken({ sub: "link-busy" }) }, a.token);
  assert.equal(refused.status, 409);
  assert.equal((await pullAll(busy, "device-cccc")).cards.length, 1, "the busy Google account is untouched");

  const empty = await signIn("link-empty");
  const g = await linkedGoogle(a.token, "link-empty");
  assert.equal((await call("GET", "/me", undefined, empty)).status, 401, "the empty account is gone");
  const p = await pullAll(g, "device-gggg");
  assert.equal(p.cards[0].card, "你|nǐ|you", "Google now opens the code account's progress");
  assert.equal((await codeIn(a.code)).status, 200, "and the code still does too");
  const again = await call("POST", "/me/google", { credential: await googleToken({ sub: "someone-else" }) }, a.token);
  assert.equal(again.status, 409, "one Google account per account");
});

test("codes: the book pages survive linking an empty Google account that had them, and the clean-up of empty accounts", async () => {
  const books = (sub: string) => (env.DB.db.prepare("SELECT books_at FROM users WHERE google_sub = ?").get(sub) as any)?.books_at;
  const a = await newCodeAccount();
  await signIn("books-empty");
  env.DB.db.prepare("UPDATE users SET books_at = 7 WHERE google_sub = ?").run("books-empty");
  await linkedGoogle(a.token, "books-empty");
  assert.equal(books("books-empty"), 7);

  const b = await newCodeAccount();
  env.DB.db.prepare("UPDATE users SET books_at = 7, created_at = 1 WHERE id = (SELECT user_id FROM sessions ORDER BY created_at DESC, rowid DESC LIMIT 1)").run();
  await newCodeAccount();
  assert.equal((await codeIn(b.code)).status, 200, "a friend who only reads keeps the account");
});

test("codes: new accounts are limited per IP address and per day; empty old ones are cleaned up", async () => {
  const ip = freshIp();
  for (let i = 0; i < CODE_NEW_PER_IP; i++) await newCodeAccount(undefined, ip);
  const r = await callFrom(ip, "POST", "/auth/code/new", { device: "device-aaaa" });
  assert.equal(r.status, 429);
  await newCodeAccount(undefined, freshIp());

  const day = new Date().toISOString().slice(0, 10);
  const sum = () => (env.DB.db.prepare("SELECT SUM(n) AS n FROM code_signups WHERE day = ?").get(day) as any).n;
  env.DB.db.prepare("INSERT INTO code_signups (day, ip_hash, n) VALUES (?, 'filler', ?)").run(day, CODE_NEW_PER_DAY - sum());
  assert.equal((await callFrom(freshIp(), "POST", "/auth/code/new", { device: "device-aaaa" })).status, 429, "the daily total is reached");
  env.DB.db.prepare("DELETE FROM code_signups WHERE ip_hash = 'filler'").run();
  env.DB.db.prepare("UPDATE code_signups SET day = '2000-01-01'").run();

  const old = await newCodeAccount("old-empty");
  const oldFull = await newCodeAccount("old-full");
  await call("POST", "/sync/push", { device: "device-aaaa", cards: [card("k", 1, 1)] }, oldFull.token);
  env.DB.db.prepare("UPDATE users SET created_at = 1 WHERE nickname IN ('old-empty', 'old-full')").run();
  await newCodeAccount();
  assert.equal((await call("GET", "/me", undefined, old.token)).status, 401, "an old account that never stored anything is gone");
  assert.equal((await call("GET", "/me", undefined, oldFull.token)).status, 200, "one with progress stays");
  assert.equal((env.DB.db.prepare("SELECT COUNT(*) AS n FROM code_signups WHERE day < ?").get(day) as any).n, 0, "old daily counts are dropped");
});

test("codes: the empty-account cleanup leaves accounts the admin blocked or deleted to the admin panel", async () => {
  await newCodeAccount("old-blocked");
  await newCodeAccount("old-deleted");
  env.DB.db.prepare("UPDATE users SET created_at = 1, blocked_at = 5 WHERE nickname = 'old-blocked'").run();
  env.DB.db.prepare("UPDATE users SET created_at = 1, deleted_at = 5 WHERE nickname = 'old-deleted'").run();
  await newCodeAccount();
  const n = (env.DB.db.prepare("SELECT COUNT(*) AS n FROM users WHERE nickname IN ('old-blocked', 'old-deleted')").get() as any).n;
  assert.equal(n, 2);
});

test("codes: the limits hold even for requests that passed the checks at the same moment", async () => {
  const ip = freshIp();
  for (let i = 0; i < CODE_NEW_PER_IP; i++) await newCodeAccount(undefined, ip);
  // the checks see nothing (as when many requests read the counts before any was written); the claim still refuses
  const real = env.DB;
  const blind = Object.create(real);
  blind.prepare = (sql: string) =>
    /^SELECT .* FROM code_signups/.test(sql.trim()) ? { bind: () => ({ first: async () => null }) } : real.prepare(sql);
  env.DB = blind;
  try {
    assert.equal((await callFrom(ip, "POST", "/auth/code/new", { device: "device-aaaa" })).status, 429);
  } finally {
    env.DB = real;
  }
});

/* ---- feedback (POST /feedback) ---- */

const fbSend = (body: unknown, origin = ORIGIN, ip = "6.6.6.6") =>
  worker.fetch(new Request("https://api.test/feedback", { method: "POST", headers: { Origin: origin, "Content-Type": "application/json", "CF-Connecting-IP": ip }, body: JSON.stringify(body) }), env);
const fbRows = () => env.DB.db.prepare("SELECT * FROM feedback ORDER BY id").all() as any[];
const TINY_PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";
const fb = (extra: object = {}) => ({ q: "fb-" + Math.random().toString(36).slice(2, 12), k: "bug", m: "The stamp didn't show", v: "v1.11.0", l: "v1.11.0+abc1234", b: "Safari 18 iOS", d: "Screen 390x844", ...extra });

test("feedback: stored with what the person typed and chose to send; nothing else about them", async () => {
  env.DB.db.exec("DELETE FROM feedback");
  const r = await fbSend(fb({ m: "Reach me at kleo@example.com", i: TINY_PNG, d: "token Bearer abc.def kleo@example.com" }));
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("Access-Control-Allow-Origin"), ORIGIN);
  const [row] = fbRows();
  assert.equal(row.message, "Reach me at kleo@example.com", "typed text is kept as written");
  assert.ok(!row.details.includes("kleo@example.com"), "app details are scrubbed");
  assert.equal(row.channel, "live");
  assert.equal(row.build, "v1.11.0+abc1234");
  assert.equal(row.image, TINY_PNG);
  assert.deepEqual(Object.keys(row).sort(), ["browser", "build", "channel", "created", "details", "done", "id", "image", "kind", "message", "qid", "version"], "no user, device or IP column");
  assert.ok(!JSON.stringify(row).includes("6.6.6.6"));
});

test("feedback: a retry of the same message is stored once", async () => {
  env.DB.db.exec("DELETE FROM feedback");
  const one = fb();
  assert.equal((await fbSend(one)).status, 200);
  assert.equal((await fbSend(one)).status, 200);
  assert.equal(fbRows().length, 1);
});

test("feedback: refuses other sites, bad fields and images that aren't images", async () => {
  env.DB.db.exec("DELETE FROM feedback");
  assert.equal((await fbSend(fb(), "https://evil.example")).status, 403);
  assert.equal((await fbSend(fb({ k: "rant" }))).status, 400);
  assert.equal((await fbSend(fb({ m: "   " }))).status, 400);
  assert.equal((await fbSend(fb({ m: "x".repeat(4001) }))).status, 400);
  assert.equal((await fbSend(fb({ v: "1.11" }))).status, 400);
  assert.equal((await fbSend(fb({ q: "bad id!" }))).status, 400);
  assert.equal((await fbSend(fb({ i: "data:text/html;base64,PHNjcmlwdD4=" }))).status, 400);
  assert.equal((await fbSend(fb({ i: "javascript:alert(1)" }))).status, 400);
  assert.equal(fbRows().length, 0);
  // a phone preview may send feedback (tagged wip)
  const was = env.ALLOWED_ORIGINS;
  const WIP = "https://wip-a-learntw.iamlaggingsobad.workers.dev";
  const w = await fbSend(fb(), WIP);
  assert.equal(w.status, 200);
  assert.equal(w.headers.get("Access-Control-Allow-Origin"), WIP);
  assert.equal(fbRows()[0].channel, "wip");
  // a phone preview on Pages is a subdomain of an allowed Pages site, and only of one
  env.ALLOWED_ORIGINS = was + ",https://zhantai-app.pages.dev";
  const PG = "https://wip-a.zhantai-app.pages.dev";
  const p = await fbSend(fb({ q: "pages-wip" }), PG);
  assert.equal(p.status, 200);
  assert.equal(p.headers.get("Access-Control-Allow-Origin"), PG);
  assert.equal((await fbSend(fb({ q: "other-pages" }), "https://wip-a.other.pages.dev")).status, 403);
  env.ALLOWED_ORIGINS = was;
});

test("feedback: at most FEEDBACK_NEW_PER_DAY a day; screenshots only on the newest IMAGE_ROWS", async () => {
  env.DB.db.exec("DELETE FROM feedback");
  const ins = env.DB.db.prepare("INSERT INTO feedback (qid, created, kind, message, version, channel, browser, details, image) VALUES (?, ?, 'idea', 'm', 'v1.0.0', 'live', '', '', ?)");
  for (let i = 0; i < FEEDBACK_NEW_PER_DAY; i++) {
    ins.run("old-" + i, Date.now(), TINY_PNG);
  }
  const r = await fbSend(fb());
  assert.equal(r.status, 429, "the app keeps it and tries again later");
  env.DB.db.exec(`UPDATE feedback SET created = created - ${2 * 86_400_000}`);
  for (let i = 0; i < IMAGE_ROWS; i++) {
    ins.run("older-" + i, 1, TINY_PNG);
  }
  assert.equal((await fbSend(fb({ i: TINY_PNG }))).status, 200);
  const rows = fbRows();
  assert.equal(rows.filter((x) => x.image).length, IMAGE_ROWS);
  assert.ok(rows[rows.length - 1].image, "the newest keeps its screenshot");
});

test("art: the stamps for everyone, no sign-in; files in batches, with ETag and 304", async () => {
  const png = new Uint8Array([137, 80, 78, 71, 1, 2, 3]);
  await env.DB.prepare("INSERT INTO art (key, type, body, etag, updated) VALUES (?, ?, ?, ?, ?)").bind("stamps/R28", "image/png", btoa(String.fromCharCode(...png)), "abc123", 1).run();
  await env.DB.prepare("INSERT INTO art (key, type, body, etag, updated) VALUES (?, ?, ?, ?, ?)").bind("stamps/R27", "image/png", "AAAA", "", 1).run();
  const list = await call("GET", "/art");
  assert.equal(list.status, 200, "signed out too");
  assert.deepEqual(list.body.items, [{ key: "stamps/R28", etag: "abc123" }], "not one still uploading");
  const both = await call("GET", "/art?keys=stamps/R28,stamps/R27");
  assert.equal(both.status, 200);
  assert.deepEqual(both.body.items, [{ key: "stamps/R28", etag: "abc123", type: "image/png", body: btoa(String.fromCharCode(...png)) }], "the files asked for, in one answer");
  assert.equal((await call("GET", "/art?keys=../users")).status, 400);
  assert.equal((await call("GET", "/art?keys=" + Array.from({ length: 41 }, (_, i) => "stamps/R" + i).join(","))).status, 400);
  const f = await worker.fetch(new Request("https://api.test/art/stamps/R28", { headers: { Origin: ORIGIN } }), env);
  assert.equal(f.status, 200);
  assert.equal(f.headers.get("Content-Type"), "image/png");
  assert.equal(f.headers.get("ETag"), '"abc123"');
  assert.deepEqual(new Uint8Array(await f.arrayBuffer()), png);
  const same = await worker.fetch(new Request("https://api.test/art/stamps/R28", { headers: { Origin: ORIGIN, "If-None-Match": '"abc123"' } }), env);
  assert.equal(same.status, 304);
  for (const bad of ["/art/stamps/R99", "/art/../users", "/art/stamps/%E0%A4%A", "/art/stamps", "/art/x/y/z"]) {
    assert.equal((await call("GET", bad)).status, 404, bad);
  }
});

test("weather: no answer is a 503; then Open-Meteo's code as a sky, asked once and kept", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() });
  let asked = 0;
  let up = false;
  const real = globalThis.fetch;
  globalThis.fetch = (async (u: RequestInfo | URL) => {
    asked++;
    assert.match(String(u), /^https:\/\/api\.open-meteo\.com\//);
    if (!up) throw new Error("down");
    return new Response(JSON.stringify({ current: { weather_code: 61, precipitation: 1.2 } }));
  }) as typeof fetch;
  try {
    assert.equal((await call("GET", "/weather")).status, 503);
    assert.equal((await call("GET", "/weather")).status, 503);
    assert.equal(asked, 1, "not asked again straight away");
    up = true;
    t.mock.timers.tick(6 * 60e3);
    for (let i = 0; i < 2; i++) {
      const r = await call("GET", "/weather");
      assert.equal(r.status, 200, "signed out too");
      assert.deepEqual(r.body, { sky: "rain" });
    }
    assert.equal(asked, 2, "kept");
    up = false;
    t.mock.timers.tick(40 * 60e3);
    assert.deepEqual((await call("GET", "/weather")).body, { sky: "rain" }, "the last one while Open-Meteo is down");
    t.mock.timers.tick(3 * 3600e3);
    assert.equal((await call("GET", "/weather")).status, 503, "not an old one");
  } finally {
    globalThis.fetch = real;
  }
  assert.deepEqual([[0, 0], [2, 0], [3, 0], [45, 0], [51, 0], [51, .1], [65, 3], [81, 1], [95, 0], [99, 5]].map(([c, r]) => skyOf(c, r)), ["clear", "clear", "cloudy", "fog", "cloudy", "rain", "rain", "rain", "storm", "storm"]);
});
