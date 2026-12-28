/* The admin panel Worker (src/admin/) and what it changes in the API: Access checks, views, actions, audit log, cron. */
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import api from "../src/index.ts";
import admin from "../src/admin/index.ts";
import { setAccessCertFetcher } from "../src/admin/access.ts";
import { DELETE_GRACE_DAYS, daily, maskEmail } from "../src/admin/api.ts";
import { b64urlDecode, b64urlEncode, setCertFetcher } from "../src/auth.ts";
import { PIECE } from "../src/books";
import { D1Shim } from "./d1-shim.ts";

const here = dirname(fileURLToPath(import.meta.url));
const CLIENT_ID = "test-client.apps.googleusercontent.com";
const ORIGIN = "https://learntw.iamlaggingsobad.workers.dev";
const ADMIN = "https://learntw-admin.test";
const TEAM = "kleoteam";
const AUD = "aud-tag-123";
let env: any;
let keys: CryptoKeyPair;
let other: CryptoKeyPair;

const gen = async () =>
  (await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"])) as CryptoKeyPair;

before(async () => {
  keys = await gen();
  other = await gen();
  const pub = await crypto.subtle.exportKey("jwk", keys.publicKey);
  setCertFetcher(async () => ({ keys: [{ ...pub, kid: "g1" }], maxAge: 3600 }));
  setAccessCertFetcher(async (team) => (team === TEAM ? [{ ...pub, kid: "a1" }] : []));
  env = {
    DB: new D1Shim(join(here, "..", "migrations")),
    GOOGLE_CLIENT_ID: CLIENT_ID,
    ALLOWED_ORIGINS: ORIGIN,
    ACCESS_TEAM: TEAM,
    ACCESS_AUD: AUD,
    ADMIN_EMAILS: "Kleo@example.com",
    ADMIN_ACTIONS: "on",
  };
});

const enc = (o: unknown) => b64urlEncode(new TextEncoder().encode(JSON.stringify(o)));
async function jwt(claims: Record<string, unknown>, kid: string, key = keys.privateKey) {
  const head = enc({ alg: "RS256", kid, typ: "JWT" });
  const body = enc(claims);
  const sig = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(`${head}.${body}`)));
  return `${head}.${body}.${b64urlEncode(sig)}`;
}
const now = () => Math.floor(Date.now() / 1000);
const accessJwt = (over: Record<string, unknown> = {}, key?: CryptoKey) =>
  jwt({ iss: `https://${TEAM}.cloudflareaccess.com`, aud: [AUD], email: "kleo@example.com", exp: now() + 600, iat: now(), ...over }, "a1", key);

async function adm(method: string, path: string, body?: unknown, opts: { token?: string | null; origin?: string; header?: boolean } = {}) {
  const headers: Record<string, string> = {};
  const token = opts.token === undefined ? await accessJwt() : opts.token;
  if (token) headers["Cf-Access-Jwt-Assertion"] = token;
  if (method === "POST") {
    headers["Content-Type"] = "application/json";
    headers.Origin = opts.origin ?? ADMIN;
    if (opts.header !== false) headers["X-LearnTW-Admin"] = "1";
  }
  const res = await admin.fetch(new Request(ADMIN + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }), env);
  const text = await res.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {}
  return { status: res.status, body: json, text, headers: res.headers };
}

let ipN = 0;
async function call(method: string, path: string, body?: unknown, token?: string) {
  const headers: Record<string, string> = { Origin: ORIGIN, "CF-Connecting-IP": `10.9.0.${++ipN}` };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await api.fetch(new Request("https://api.test" + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }), env);
  return { status: res.status, body: (await res.json().catch(() => null)) as any };
}
async function google(sub: string) {
  const t = now();
  const credential = await jwt({ iss: "https://accounts.google.com", aud: CLIENT_ID, iat: t, exp: t + 3600, sub, email: sub + "@example.com", name: sub }, "g1");
  const r = await call("POST", "/auth/google", { credential, device: "device-aaaa" });
  return r;
}
async function codeAccount(nickname: string) {
  const r = await call("POST", "/auth/code/new", { device: "device-bbbb", nickname });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return r.body as { token: string; code: string };
}
const idOf = async (nickOrEmailPart: string) => (await adm("GET", "/api/users?q=" + encodeURIComponent(nickOrEmailPart))).body.users[0].id as string;
const push = (tok: string, extra: object = {}) =>
  call("POST", "/sync/push", { device: "device-aaaa", clock: Date.now(), app: "v1.11.0", cards: [{ deck: "ACICC_Book1", mode: "h", card: "你|nǐ|you", rec: { b: 1, d: 0, s: 1, r: 1, w: 0, t: Date.now() - 1000 } }], ...extra }, tok);

test("Access: no token, wrong key, team, audience, expiry or email are refused; setup missing fails closed", async () => {
  assert.equal((await adm("GET", "/api/overview", undefined, { token: null })).status, 401);
  assert.equal((await adm("GET", "/api/overview", undefined, { token: await accessJwt({}, other.privateKey) })).status, 401);
  assert.equal((await adm("GET", "/api/overview", undefined, { token: await accessJwt({ iss: "https://evil.cloudflareaccess.com" }) })).status, 401);
  assert.equal((await adm("GET", "/api/overview", undefined, { token: await accessJwt({ aud: ["other"] }) })).status, 401);
  assert.equal((await adm("GET", "/api/overview", undefined, { token: await accessJwt({ exp: now() - 10 }) })).status, 401);
  assert.equal((await adm("GET", "/api/overview", undefined, { token: await accessJwt({ email: "friend@example.com" }) })).status, 403);
  const ok = await adm("GET", "/api/me");
  assert.equal(ok.status, 200);
  assert.equal(ok.body.admin, "kleo@example.com");
  for (const k of ["ACCESS_TEAM", "ACCESS_AUD", "ADMIN_EMAILS"]) {
    const saved = env[k];
    env[k] = "";
    assert.equal((await adm("GET", "/api/me")).status, 403, k);
    env[k] = saved;
  }
});

test("sandbox link for Next: only through Access, refused without SANDBOX_KEY, signed so the app can check it", async () => {
  assert.equal((await adm("GET", "/api/sandbox-link", undefined, { token: null })).status, 401, "no Access sign-in");
  assert.equal((await adm("GET", "/api/sandbox-link", undefined, { token: await accessJwt({ email: "friend@example.com" }) })).status, 403, "not the admin");
  assert.equal((await adm("GET", "/api/sandbox-link")).status, 403, "no key set: refused");
  env.SANDBOX_KEY = "not json";
  assert.equal((await adm("GET", "/api/sandbox-link")).status, 403, "a broken key: refused");
  const pair = (await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"])) as CryptoKeyPair;
  env.SANDBOX_KEY = JSON.stringify(await crypto.subtle.exportKey("jwk", pair.privateKey));
  try {
    const r = await adm("GET", "/api/sandbox-link");
    assert.equal(r.status, 200);
    const m = /^https:\/\/next\.zhantai-app\.pages\.dev\/#sbx=([\w-]+)\.([\w-]+)$/.exec(r.body.link);
    assert.ok(m, r.body.link);
    const ok = await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, pair.publicKey, b64urlDecode(m[2]), new TextEncoder().encode(m[1]));
    assert.ok(ok, "the signature checks out with the public key");
    const claims = JSON.parse(new TextDecoder().decode(b64urlDecode(m[1])));
    assert.equal(claims.h, "next.zhantai-app.pages.dev");
    assert.ok(claims.exp > Date.now() + 80 * 864e5, "lasts about 90 days");
  } finally {
    delete env.SANDBOX_KEY;
  }
});

test("page is served with a strict CSP; the page itself needs Access too", async () => {
  const r = await adm("GET", "/");
  assert.equal(r.status, 200);
  assert.match(r.text, /<script src="\/admin.js">/);
  assert.match(r.headers.get("Content-Security-Policy") ?? "", /script-src 'self'/);
  assert.equal(r.headers.get("Cache-Control"), "no-store");
  assert.equal((await adm("GET", "/admin.js")).status, 200);
  assert.equal((await adm("GET", "/", undefined, { token: null })).status, 401);
});

test("installable admin app: manifest and icons, behind Access too", async () => {
  const r = await adm("GET", "/");
  assert.match(r.text, /<link rel="manifest" href="\/manifest.webmanifest" crossorigin="use-credentials">/);
  assert.match(r.headers.get("Content-Security-Policy") ?? "", /manifest-src 'self'/);
  const m = await adm("GET", "/manifest.webmanifest");
  assert.equal(m.status, 200);
  assert.match(m.headers.get("Content-Type") ?? "", /application\/manifest\+json/);
  const man = JSON.parse(m.text);
  assert.equal(man.name, "Zhàntái Admin");
  assert.equal(man.display, "standalone");
  for (const ic of [...man.icons.map((i: { src: string }) => i.src), "/icons/apple-touch-icon.png", "/icons/favicon-64.png"]) {
    const res = await adm("GET", ic);
    assert.equal(res.status, 200, ic);
    assert.equal(res.headers.get("Content-Type"), "image/png", ic);
  }
  assert.equal((await adm("GET", "/manifest.webmanifest", undefined, { token: null })).status, 401);
  assert.equal((await adm("GET", "/icons/icon-192.png", undefined, { token: null })).status, 401);
  assert.equal((await adm("GET", "/icons/nope.png")).status, 404);
});

test("users list masks emails; showing one is logged", async () => {
  await google("alice");
  const r = await adm("GET", "/api/users?q=alice");
  assert.equal(r.body.users.length, 1);
  const u = r.body.users[0];
  assert.equal(u.email, "a***@example.com");
  assert.equal(u.google, true);
  assert.ok(!("code_hash" in u));
  assert.equal(maskEmail("x@y.z"), "x***@y.z");
  const e = await adm("GET", `/api/users/${u.id}/email`);
  assert.equal(e.body.email, "alice@example.com");
  const log = (await adm("GET", "/api/log")).body.log;
  assert.equal(log[0].action, "show-email");
  assert.equal(log[0].admin, "kleo@example.com");
  // search can't be used to inject LIKE wildcards
  assert.equal((await adm("GET", "/api/users?q=%25")).body.users.length, 0);
});

test("push records last sync and app version", async () => {
  const s = await google("bob");
  assert.equal((await push(s.body.token)).status, 200);
  const u = (await adm("GET", "/api/users?q=bob")).body.users[0];
  assert.equal(u.app, "v1.11.0");
  assert.ok(u.synced > 0);
  assert.equal(u.cards, 1);
  const usage = (await adm("GET", "/api/usage")).body;
  assert.ok(usage.books.some((b: any) => b.deck === "ACICC_Book1"));
  assert.ok(usage.versions.some((v: any) => v.app === "v1.11.0"));
});

test("push records the build; the admin tells Next and previews from live errors", async () => {
  const s = await google("carol");
  assert.equal((await push(s.body.token, { build: "v1.12.0-next.7+abc1234" })).status, 200);
  const u = (await adm("GET", "/api/users?q=carol")).body.users[0];
  assert.equal(u.app, "v1.12.0-next.7+abc1234");
  assert.equal(u.channel, "live", "the page's address decides the channel (this one is the live site)");
  await env.DB.prepare("DELETE FROM errors").run();
  const ins = env.DB.prepare("INSERT INTO errors (sig, version, kind, message, source, stack, browser, count, first_seen, last_seen, channel, build) VALUES (?, 'v1.11.0', 'error', ?, '', '', '', 1, ?, ?, ?, ?)");
  const t = Date.now();
  await ins.bind("a", "live bug", t, t, "live", "v1.11.0+abc1234").run();
  await ins.bind("b", "old bug", t, t, null, null).run();
  await ins.bind("c", "next bug", t, t, "next", "v1.12.0-next.7+abc1234").run();
  await ins.bind("d", "wip bug", t, t, "wip", "v1.12.0-wip.a").run();
  const live = (await adm("GET", "/api/errors?channel=live")).body;
  assert.deepEqual(live.errors.map((x: any) => x.message).sort(), ["live bug", "old bug"], "rows from before the channel count as live");
  assert.deepEqual(live.counts, { live: 2, next: 1, wip: 1 });
  assert.deepEqual((await adm("GET", "/api/errors?channel=next")).body.errors.map((x: any) => x.build), ["v1.12.0-next.7+abc1234"]);
  assert.equal((await adm("GET", "/api/errors")).body.errors.length, 4);
  assert.equal((await adm("GET", "/api/errors?channel=nope")).body.errors.length, 4, "an unknown filter shows all");
  const o = (await adm("GET", "/api/overview")).body;
  assert.equal(o.errorsWeek, 2);
  assert.equal(o.previewErrorsWeek, 2);
});

test("feedback tab: lists messages, shows the screenshot, marks handled and deletes (logged)", async () => {
  await env.DB.prepare("DELETE FROM feedback").run();
  const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";
  const ins = env.DB.prepare("INSERT INTO feedback (qid, created, kind, message, version, channel, browser, details, image) VALUES (?, ?, ?, ?, 'v1.11.0', 'live', 'Safari 18 iOS', '', ?)");
  await ins.bind("q1", Date.now(), "bug", "stamp missing", "data:image/png;base64," + png).run();
  await ins.bind("q2", Date.now(), "idea", "dark map", null).run();
  const list = (await adm("GET", "/api/feedback?open=1")).body;
  assert.equal(list.open, 2);
  assert.deepEqual(list.feedback.map((x: any) => x.message), ["dark map", "stamp missing"]);
  assert.ok(!("image" in list.feedback[0]), "the list leaves screenshots out");
  const id = list.feedback[1].id;
  const img = await adm("GET", "/api/feedback/" + id + "/image");
  assert.equal(img.status, 200);
  assert.equal(img.headers.get("Content-Type"), "image/png");
  assert.equal((await adm("GET", "/api/feedback/" + list.feedback[0].id + "/image")).status, 404);
  assert.equal((await adm("POST", "/api/feedback/" + id + "/done", {})).status, 200);
  assert.equal((await adm("GET", "/api/feedback?open=1")).body.feedback.length, 1);
  assert.equal((await adm("GET", "/api/feedback")).body.total, 2);
  assert.equal((await adm("POST", "/api/feedback/" + id + "/delete", {})).status, 200);
  assert.equal((await adm("GET", "/api/feedback")).body.total, 1);
  assert.equal((await adm("POST", "/api/feedback/" + id + "/done", {})).status, 404);
  const log = (await adm("GET", "/api/log")).body.log.map((x: any) => x.action);
  assert.ok(log.includes("feedback done") && log.includes("feedback delete"));
});

test("POST needs the header and same Origin, and ADMIN_ACTIONS on", async () => {
  const id = await idOf("alice");
  assert.equal((await adm("POST", `/api/users/${id}/signout`, {}, { header: false })).status, 403);
  assert.equal((await adm("POST", `/api/users/${id}/signout`, {}, { origin: "https://evil.example" })).status, 403);
  env.ADMIN_ACTIONS = "off";
  assert.equal((await adm("POST", `/api/users/${id}/signout`, {})).status, 403);
  env.ADMIN_ACTIONS = "on";
  assert.equal((await adm("POST", `/api/users/not-an-id/signout`, {})).status, 400);
  assert.equal((await adm("POST", `/api/users/${id}/nonsense`, {})).status, 404);
});

test("reset code: new code signs in, old one doesn't, code devices signed out", async () => {
  const c = await codeAccount("Mei");
  const id = await idOf("Mei");
  const r = await adm("POST", `/api/users/${id}/reset-code`, {});
  assert.equal(r.status, 200);
  assert.match(r.body.code, /^[0-9A-Z]{4}(-[0-9A-Z]{4}){4}$/);
  assert.equal((await call("GET", "/me", undefined, c.token)).status, 401);
  assert.equal((await call("POST", "/auth/code", { code: c.code, device: "device-cccc" })).status, 401);
  assert.equal((await call("POST", "/auth/code", { code: r.body.code, device: "device-cccc" })).status, 200);
  const log = (await adm("GET", "/api/log")).body.log[0];
  assert.equal(log.action, "reset-code");
  assert.ok(!JSON.stringify(log).includes(r.body.code.replace(/-/g, "")), "the code is never logged");
});

test("unlink Google needs a code; afterwards Google signs into a new empty account", async () => {
  const id = await idOf("alice");
  assert.equal((await adm("POST", `/api/users/${id}/unlink-google`, {})).status, 409);
  const code = (await adm("POST", `/api/users/${id}/reset-code`, {})).body.code;
  assert.equal((await adm("POST", `/api/users/${id}/unlink-google`, {})).status, 200);
  const u = (await adm("GET", "/api/users?q=" + id)).body.users[0];
  assert.equal(u.google, false);
  assert.equal(u.email, null);
  assert.equal((await call("POST", "/auth/code", { code, device: "device-dddd" })).status, 200);
});

test("block: signed out, can't sign in or sync; unblock restores", async () => {
  const s = await google("carol");
  const id = await idOf("carol");
  assert.equal((await adm("POST", `/api/users/${id}/block`, { reason: "spam" })).status, 200);
  assert.equal((await call("GET", "/me", undefined, s.body.token)).status, 401);
  assert.equal((await google("carol")).status, 403);
  assert.equal((await adm("GET", "/api/log")).body.log[0].detail, "spam");
  assert.equal((await adm("POST", `/api/users/${id}/unblock`, {})).status, 200);
  assert.equal((await google("carol")).status, 200);
});

test("book invite link: lets one signed-in account in, once, until it expires; logged; only from the panel", async () => {
  env.APP_URL = "https://app.test";
  const a = await google("friend-a"), b = await google("friend-b");
  const join = (code: unknown, token?: string) => call("POST", "/books/join", { code }, token);
  const allowed = async (sub: string) => (env.DB.db.prepare("SELECT books_at FROM users WHERE id = ?").get(await idOf(sub)) as any).books_at;
  assert.equal((await adm("POST", "/api/books-invite", {}, { token: null })).status, 401);
  const make = async () => {
    const r = await adm("POST", "/api/books-invite", {});
    assert.equal(r.status, 200);
    return /\/#books=([\w-]{24})$/.exec(r.body.link)![1];
  };
  const code = await make();
  assert.equal((await adm("GET", "/api/log")).body.log[0].action, "books-invite");
  assert.ok(!JSON.stringify(env.DB.db.prepare("SELECT * FROM book_invites").all()).includes(code), "only its hash is stored");
  assert.equal((await join(code)).status, 401, "signed out");
  assert.equal((await join("x".repeat(24), a.body.token)).status, 410, "a made-up code");
  assert.equal((await join(code, a.body.token)).status, 200);
  assert.ok(await allowed("friend-a"));
  assert.equal((await join(code, b.body.token)).status, 410, "used already");
  assert.equal(await allowed("friend-b"), null);
  const next = await make();
  assert.equal((await join(next, a.body.token)).status, 200, "already in: fine, and the link stays good");
  env.DB.db.prepare("UPDATE users SET books_at = NULL WHERE id = ?").run(await idOf("friend-a"));
  assert.equal((await join(code, a.body.token)).status, 410, "removed by the admin: the old link doesn't let them back in");
  env.DB.db.prepare("UPDATE book_invites SET expires_at = 1 WHERE used_by IS NULL").run();
  assert.equal((await join(next, b.body.token)).status, 410, "expired");
  const left = await idOf("friend-a");
  assert.equal((await call("DELETE", "/me", undefined, a.body.token)).status, 200);
  assert.ok(!JSON.stringify(env.DB.db.prepare("SELECT * FROM book_invites").all()).includes(left), "a deleted account leaves no trace on its link");
  assert.equal((await join(code, b.body.token)).status, 410, "and the link stays used");
  delete env.APP_URL;
});

test("book pages in the owner's sandbox: a token the panel signed for Next reads them, nothing else does", async () => {
  const pair = (await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"])) as CryptoKeyPair;
  const sign = async (claims: object) => {
    const body = b64urlEncode(new TextEncoder().encode(JSON.stringify(claims)));
    return body + "." + b64urlEncode(new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, pair.privateKey, new TextEncoder().encode(body))));
  };
  const h = "next.zhantai-app.pages.dev", exp = Date.now() + 1e6;
  const ask = async (t: string) => (await api.fetch(new Request("http://api/books", { headers: { Authorization: "Sandbox " + t } }), env as any)).status;
  const good = await sign({ h, exp });
  assert.equal(await ask(good), 401, "no public key set: refused");
  env.SANDBOX_PUB = JSON.stringify(await crypto.subtle.exportKey("jwk", pair.publicKey));
  try {
    assert.equal(await ask(good), 200);
    assert.equal(await ask(await sign({ h, exp: 1 })), 401, "expired");
    assert.equal(await ask(await sign({ h: "zhantai-app.pages.dev", exp })), 401, "another site");
    assert.equal(await ask(good.split(".")[0] + "." + "A".repeat(86)), 401, "a made-up signature");
    assert.equal((await api.fetch(new Request("http://api/me", { headers: { Authorization: "Sandbox " + good } }), env as any)).status, 401, "opens only the books");
  } finally {
    delete env.SANDBOX_PUB;
  }
});

test("book pages: only for accounts the admin allowed, in batches, and never a half-uploaded volume", async () => {
  const s = await google("reader");
  const id = await idOf("reader");
  const get = (path: string, token = s.body.token) => call("GET", path, undefined, token);
  const books = new D1Shim(join(here, "..", "migrations-books"));
  const info = { pages: 2, sections: [{ n: 1, from: 1, to: 2 }] };
  for (const [key, part, body] of [["b1t/001", 1, "BBBB"], ["b1t/001", 0, "AAAA"], ["b1t/002", 0, "CCCC"], ["b2t/001", 0, "DDDD"]]) books.db.prepare("INSERT INTO page_parts VALUES (?, ?, ?)").run(key, part, body);
  books.db.prepare("INSERT INTO volumes VALUES ('b1t', 'r1', ?)").run(JSON.stringify(info));

  assert.deepEqual((await get("/books")).body, { vols: {} }, "a server without the book database");
  env.BOOKS = books;
  assert.equal((await call("GET", "/books")).status, 401, "signed out");
  assert.equal((await call("GET", "/books/pages?keys=b1t/001")).status, 401);
  assert.deepEqual((await get("/books")).body, { vols: {} }, "not allowed: nothing listed");
  assert.equal((await get("/books/pages?keys=b1t/001")).status, 403);

  assert.equal((await adm("POST", `/api/users/${id}/books-on`, {})).status, 200);
  assert.ok((await adm("GET", "/api/users?q=" + id)).body.users[0].books);
  assert.equal((await adm("GET", "/api/log")).body.log[0].action, "books-on");
  assert.deepEqual((await get("/books")).body, { vols: { b1t: { ...info, rev: "r1" } } }, "b2t has no volume row yet");
  assert.deepEqual((await get("/books/pages?keys=b1t/001,b1t/002")).body, { pages: { "b1t/001": "AAAABBBB", "b1t/002": "CCCC" } });
  for (const bad of ["", "?keys=", "?keys=../users", "?keys=b7t/001", "?keys=" + Array.from({ length: 7 }, (_, i) => "b1t/00" + i).join(",")]) assert.equal((await get("/books/pages" + bad)).status, 400, bad);

  const audio = new D1Shim(join(here, "..", "migrations-books"));
  audio.db.prepare("INSERT INTO page_parts VALUES ('b1a/001', 0, 'EEEE')").run();
  audio.db.prepare("INSERT INTO volumes VALUES ('b1a', 'r2', ?)").run(JSON.stringify(info));
  assert.deepEqual((await get("/books/pages?keys=b1a/001,b1t/002")).body, { pages: { "b1t/002": "CCCC" } }, "no audio database yet: the rest still comes");
  env.AUDIO = audio;
  assert.deepEqual(Object.keys((await get("/books")).body.vols), ["b1t", "b1a"], "the recordings are listed too");
  assert.deepEqual((await get("/books/pages?keys=b1a/001,b1t/002")).body, { pages: { "b1a/001": "EEEE", "b1t/002": "CCCC" } });

  // the originals, spread over two databases: they replace the old copies of their volume, all of it
  const one = new D1Shim(join(here, "..", "migrations-books"));
  const two = new D1Shim(join(here, "..", "migrations-books"));
  audio.db.prepare("INSERT INTO page_parts VALUES ('b1a/002', 0, 'OLD2')").run();
  audio.db.prepare("INSERT INTO page_parts VALUES ('b2a/001', 0, 'OLDB')").run();
  one.db.prepare("INSERT INTO page_parts VALUES ('b1a/001', 0, 'NEW1')").run();
  env.AUDIO_1 = one;
  env.AUDIO_2 = two;
  assert.deepEqual((await get("/books/pages?keys=b1a/001")).body, { pages: { "b1a/001": "EEEE" } }, "half uploaded: still the old copy");
  for (let i = 0; i < PIECE + 1; i++) two.db.prepare("INSERT INTO page_parts VALUES ('b1a/002', ?, ?)").run(i, i === PIECE ? "LAST" : "AAAA");
  one.db.prepare("INSERT INTO volumes VALUES ('b1a', 'r3', ?)").run(JSON.stringify({ ...info, mime: "audio/mpeg" }));
  assert.deepEqual((await get("/books")).body.vols.b1a, { ...info, mime: "audio/mpeg", rev: "r3" });
  assert.deepEqual((await get("/books/pages?keys=b1a/001,b2a/001")).body, { pages: { "b1a/001": "NEW1", "b2a/001": "OLDB" } });
  assert.deepEqual((await get("/books/pages?keys=b1a/001&at=0")).body, { pages: { "b1a/001": "NEW1" } });
  assert.deepEqual((await get("/books/pages?keys=b1a/002&at=0")).body, { pages: { "b1a/002": "AAAA".repeat(PIECE) }, next: PIECE });
  assert.deepEqual((await get("/books/pages?keys=b1a/002&at=" + PIECE)).body, { pages: { "b1a/002": "LAST" } });
  for (const bad of ["keys=b1a/001,b1a/002&at=0", "keys=b1a/001&at=x", "keys=b1a/001&at=-1"]) assert.equal((await get("/books/pages?" + bad)).status, 400, bad);
  delete env.AUDIO_1;
  delete env.AUDIO_2;

  assert.equal((await adm("POST", `/api/users/${id}/books-off`, {})).status, 200);
  assert.equal((await get("/books/pages?keys=b1t/001")).status, 403);
  assert.equal((await get("/books/pages?keys=b1a/001")).status, 403);
  assert.deepEqual((await get("/books")).body, { vols: {} });
  delete env.BOOKS;
  delete env.AUDIO;
});

test("sign out everywhere ends every session", async () => {
  const s = await google("dave");
  const id = await idOf("dave");
  assert.equal((await adm("POST", `/api/users/${id}/signout`, {})).status, 200);
  assert.equal((await call("GET", "/me", undefined, s.body.token)).status, 401);
  assert.equal((await google("dave")).status, 200);
});

test("delete is undoable until the cron wipes it", async () => {
  const s = await google("erin");
  await push(s.body.token);
  const id = await idOf("erin");
  assert.equal((await adm("POST", `/api/users/${id}/delete`, {})).status, 200);
  assert.equal((await google("erin")).status, 401);
  assert.equal((await adm("POST", `/api/users/${id}/undelete`, {})).status, 200);
  assert.equal((await google("erin")).status, 200);
  await adm("POST", `/api/users/${id}/delete`, {});
  assert.equal(await daily(env), 0, "not yet");
  const later = Date.now() + (DELETE_GRACE_DAYS + 1) * 86_400_000;
  assert.equal(await daily(env, later), 1);
  assert.equal((await adm("GET", "/api/users?q=" + id)).body.users.length, 0);
  const left = await env.DB.prepare("SELECT COUNT(*) AS n FROM cards WHERE user_id = ?").bind(id).first();
  assert.equal(left.n, 0);
  const log = (await adm("GET", "/api/log")).body.log;
  assert.ok(log.some((x: any) => x.action === "wipe" && x.user_id === id), "audit log outlives the account");
});

test("export holds the account's data and is logged", async () => {
  const id = await idOf("bob");
  const r = await adm("GET", `/api/users/${id}/export`);
  assert.equal(r.status, 200);
  assert.match(r.headers.get("Content-Disposition") ?? "", /attachment/);
  assert.equal(r.body.cards.length, 1);
  assert.equal(r.body.account.email, "bob@example.com");
  assert.equal((await adm("GET", "/api/log")).body.log[0].action, "export");
});

test("pause sync: pushes get 503, pulls still work; failures are counted", async () => {
  const s = await google("bob");
  assert.equal((await adm("POST", "/api/flags", { syncPaused: true })).status, 200);
  assert.equal((await adm("GET", "/api/overview")).body.syncPaused, true);
  assert.equal((await push(s.body.token)).status, 503);
  assert.equal((await call("GET", "/sync/pull?device=device-aaaa&since=0", undefined, s.body.token)).status, 200);
  assert.equal((await adm("POST", "/api/flags", { syncPaused: false })).status, 200);
  assert.equal((await push(s.body.token)).status, 200);
  const f = (await adm("GET", "/api/fails")).body.fails;
  assert.ok(f.some((x: any) => x.route === "POST /sync/push" && x.status === 503 && x.n >= 1));
  // a made-up token is not counted (strangers could fill the table)
  await call("POST", "/sync/push", {}, "x".repeat(40));
  assert.ok(!(await adm("GET", "/api/fails")).body.fails.some((x: any) => x.status === 401));
});

test("junk: old empty code accounts listed and removed; Google accounts never", async () => {
  await codeAccount("junky");
  const id = await idOf("junky");
  await env.DB.prepare("UPDATE users SET created_at = ? WHERE id = ?").bind(Date.now() - 40 * 86_400_000, id).run();
  const j = (await adm("GET", "/api/junk")).body.users;
  assert.ok(j.some((u: any) => u.id === id));
  assert.ok(j.every((u: any) => !u.google));
  const bob = await idOf("bob");
  const r = await adm("POST", "/api/junk/remove", { ids: [id, bob] });
  assert.equal(r.status, 200);
  assert.ok((await adm("GET", "/api/users?q=" + id)).body.users[0].deleted);
  assert.ok(!(await adm("GET", "/api/users?q=" + bob)).body.users[0].deleted, "a Google account is never junk");
});

test("junk: a friend who only reads the book pages isn't junk; removing 150 at once stays within D1's 100 bound values", async () => {
  await codeAccount("reader");
  const id = await idOf("reader");
  await env.DB.prepare("UPDATE users SET created_at = ?, books_at = 1 WHERE id = ?").bind(Date.now() - 40 * 86_400_000, id).run();
  assert.ok(!(await adm("GET", "/api/junk")).body.users.some((u: any) => u.id === id));
  await codeAccount("junk-many");
  const many = await idOf("junk-many");
  const db = env.DB;
  let most = 0;
  env.DB = new Proxy(db, {
    get: (t, k) => k !== "prepare" ? (typeof t[k] === "function" ? t[k].bind(t) : t[k]) : (sql: string) => {
      const s = t.prepare(sql);
      const bind = s.bind.bind(s);
      s.bind = (...a: unknown[]) => {
        most = Math.max(most, a.length);
        return bind(...a);
      };
      return s;
    },
  });
  try {
    const r = await adm("POST", "/api/junk/remove", { ids: [...Array.from({ length: 149 }, () => crypto.randomUUID()), many] });
    assert.equal(r.status, 200);
    assert.equal(r.body.n, 1);
  } finally {
    env.DB = db;
  }
  assert.ok(most > 0 && most <= 100, most + " bound values");
});

test("overview counts", async () => {
  const o = (await adm("GET", "/api/overview")).body;
  assert.ok(o.users >= 5);
  assert.ok(o.google >= 3);
  assert.equal(o.dbFreeBytes, 500_000_000);
  assert.equal((await adm("GET", "/api/errors")).status, 200);
});

test("junk remove: an account that stopped being junk (linked Google) keeps its sessions and gets no log row", async () => {
  const a = await codeAccount("junk-linked");
  const id = await idOf("junk-linked");
  await env.DB.prepare("UPDATE users SET created_at = ?, google_sub = 'g-linked-later' WHERE id = ?").bind(Date.now() - 40 * 86_400_000, id).run();
  const r = await adm("POST", "/api/junk/remove", { ids: [id] });
  assert.equal(r.status, 200);
  assert.equal(r.body.n, 0);
  assert.equal((await call("GET", "/me", undefined, a.token)).status, 200, "still signed in");
  const log = (await adm("GET", "/api/log")).body.log;
  assert.ok(!log.some((x: any) => x.user_id === id && x.action === "delete"));
});

test("recover: the check view shows what only the owner knows, is logged; a new code comes with a sign-in link", async () => {
  const a = await codeAccount("lost-key");
  assert.equal((await push(a.token)).status, 200);
  const id = await idOf("lost-key");
  const v = await adm("GET", `/api/users/${id}/recovery`);
  assert.equal(v.status, 200);
  assert.equal(v.body.user.nickname, "lost-key");
  assert.deepEqual(v.body.books.map((b: any) => [b.deck, b.cards]), [["ACICC_Book1", 1]]);
  assert.equal(v.body.devices.length, 1);
  assert.equal(v.body.devices[0].via, "code");
  assert.ok(!JSON.stringify(v.body).includes("你"), "no card contents");
  assert.equal((await adm("GET", "/api/log")).body.log[0].action, "recovery-view");
  assert.equal((await adm("GET", "/api/users/not-an-id/recovery")).status, 400);

  env.APP_URL = "https://learntw.example/";
  const r = await adm("POST", `/api/users/${id}/reset-code`, {});
  delete env.APP_URL;
  assert.equal(r.status, 200);
  assert.equal(r.body.link, "https://learntw.example/#code=" + r.body.code);
  assert.equal((await call("GET", "/me", undefined, a.token)).status, 401, "the lost code's device is signed out");
  assert.equal((await call("POST", "/auth/code", { code: r.body.code, device: "device-cccc" })).status, 200);
});

test("Access keys: made-up key ids fetch the keys again at most once a minute", async () => {
  let n = 0;
  const pub = await crypto.subtle.exportKey("jwk", keys.publicKey);
  setAccessCertFetcher(async () => (n++, [{ ...pub, kid: "a1" }]));
  assert.equal((await adm("GET", "/api/me")).status, 200);
  const before = n;
  for (let i = 0; i < 5; i++) {
    const t = await jwt({ iss: `https://${TEAM}.cloudflareaccess.com`, aud: [AUD], email: "kleo@example.com", exp: now() + 600 }, "made-up-" + i);
    assert.equal((await adm("GET", "/api/me", undefined, { token: t })).status, 401);
  }
  assert.equal(n, before, "no fetch per made-up key id");
  setAccessCertFetcher(async (team) => (team === TEAM ? [{ ...pub, kid: "a1" }] : []));
});

test("requests for full access: one open per account, a request alone opens nothing, only the admin approves or declines", async () => {
  const s = await google("asker"), d = await google("decl"), v = await google("invitee");
  const id = await idOf("asker"), did = await idOf("decl"), vid = await idOf("invitee");
  const ask = (body: unknown, tok = s.body.token) => call("POST", "/books/request", body, tok);
  const state = async (tok = s.body.token) => (await call("GET", "/books/request", undefined, tok)).body.status;
  const books = new D1Shim(join(here, "..", "migrations-books"));
  books.db.prepare("INSERT INTO volumes VALUES ('b1t', 'r1', ?)").run(JSON.stringify({ pages: 1, sections: [] }));
  books.db.prepare("INSERT INTO page_parts VALUES ('b1t/001', 0, 'AAAA')").run();
  const was = env.BOOKS;
  env.BOOKS = books;
  try {
    assert.equal((await call("POST", "/books/request", { name: "Asker" })).status, 401, "signed out");
    assert.equal(await state(), "none");
    for (const bad of [{}, { name: "" }, { name: "   " }, { name: 5 }, { name: "x".repeat(61) }, { name: "Asker", note: "n".repeat(501) }, { name: "Asker", note: 7 }]) assert.equal((await ask(bad)).status, 400, JSON.stringify(bad).slice(0, 40));
    const r = await ask({ name: "  Asker\u0000\u202e  Lin ", note: "Classmate of kleo.\r\n\r\n\r\n\r\nB1 please <b>" });
    assert.equal(r.status, 200);
    assert.equal(r.body.status, "open");
    const row = env.DB.db.prepare("SELECT * FROM access_requests WHERE user_id = ?").get(id) as any;
    assert.equal(row.name, "Asker Lin", "control and direction characters dropped, spaces folded");
    assert.equal(row.note, "Classmate of kleo.\n\nB1 please <b>", "kept as text: the panel shows it with textContent");
    /* a request alone opens nothing */
    assert.deepEqual((await call("GET", "/books", undefined, s.body.token)).body, { vols: {} });
    assert.equal((await call("GET", "/books/pages?keys=b1t/001", undefined, s.body.token)).status, 403);
    /* asking again: still one, not moved up */
    assert.equal((await ask({ name: "Asker again" })).body.at, row.created_at);
    assert.equal(env.DB.db.prepare("SELECT COUNT(*) AS n FROM access_requests WHERE user_id = ?").get(id).n, 1);
    assert.equal((env.DB.db.prepare("SELECT name FROM access_requests WHERE user_id = ?").get(id) as any).name, "Asker Lin");

    /* the panel: listed with the count; no Access, no header or another site: no approval */
    const list = await adm("GET", "/api/requests");
    assert.equal(list.status, 200);
    assert.ok(list.body.open >= 1);
    const mine = list.body.requests.find((x: any) => x.id === id);
    assert.equal(mine.name, "Asker Lin");
    assert.equal(mine.email, "a***@example.com", "email masked");
    assert.equal((await adm("GET", "/api/requests", undefined, { token: null })).status, 401);
    assert.equal((await adm("POST", `/api/requests/${id}/approve`, {}, { token: null })).status, 401);
    assert.equal((await adm("POST", `/api/requests/${id}/approve`, {}, { header: false })).status, 403);
    assert.equal((await adm("POST", `/api/requests/${id}/approve`, {}, { origin: "https://evil.test" })).status, 403);
    assert.equal((await call("POST", `/api/requests/${id}/approve`, {}, s.body.token)).status, 404, "not on the app's API");
    assert.equal(await state(), "open", "still waiting");
    env.ADMIN_ACTIONS = "off";
    assert.equal((await adm("POST", `/api/requests/${id}/approve`, {})).status, 403, "actions switched off");
    env.ADMIN_ACTIONS = "on";
    assert.equal((await adm("POST", `/api/requests/${id}/sudo`, {})).status, 404);

    /* approve: the books allowlist, logged, and the books open with the same session */
    assert.equal((await adm("POST", `/api/requests/${id}/approve`, {})).status, 200);
    assert.equal((await adm("GET", "/api/log")).body.log[0].action, "request-approve");
    assert.equal(await state(), "approved");
    assert.deepEqual(Object.keys((await call("GET", "/books", undefined, s.body.token)).body.vols), ["b1t"]);
    assert.equal((await adm("POST", `/api/requests/${id}/approve`, {})).status, 409, "nothing waiting any more");
    assert.ok(!(await adm("GET", "/api/requests")).body.requests.some((x: any) => x.id === id));

    /* decline: stays locked, can't ask again for a while, then can */
    assert.equal((await ask({ name: "Decl" }, d.body.token)).status, 200);
    assert.equal((await adm("POST", `/api/requests/${did}/decline`, {})).status, 200);
    assert.equal(await state(d.body.token), "declined");
    assert.deepEqual((await call("GET", "/books", undefined, d.body.token)).body, { vols: {} });
    assert.equal((await call("GET", "/books/pages?keys=b1t/001", undefined, d.body.token)).status, 403);
    assert.equal((await ask({ name: "Decl" }, d.body.token)).status, 409, "too soon to ask again");
    env.DB.db.prepare("UPDATE access_requests SET decided_at = 1 WHERE user_id = ?").run(did);
    const again = await ask({ name: "Decl 2" }, d.body.token);
    assert.equal(again.body.status, "open");
    assert.equal((env.DB.db.prepare("SELECT asks FROM access_requests WHERE user_id = ?").get(did) as any).asks, 2);

    /* an invite link gives access at once and closes the open request */
    env.APP_URL = "https://app.test";
    assert.equal((await ask({ name: "Invitee" }, v.body.token)).status, 200);
    const code = /#books=([\w-]+)$/.exec((await adm("POST", "/api/books-invite", {})).body.link)![1];
    assert.equal((await call("POST", "/books/join", { code }, v.body.token)).status, 200);
    assert.equal((env.DB.db.prepare("SELECT status FROM access_requests WHERE user_id = ?").get(vid) as any).status, "approved");
    assert.equal(await state(v.body.token), "approved");
    delete env.APP_URL;

    /* deleted with the account */
    assert.equal((await call("DELETE", "/me", undefined, d.body.token)).status, 200);
    assert.equal(env.DB.db.prepare("SELECT COUNT(*) AS n FROM access_requests WHERE user_id = ?").get(did).n, 0);
    assert.equal((await adm("POST", `/api/users/${vid}/delete`, {})).status, 200);
    await daily(env, Date.now() + (DELETE_GRACE_DAYS + 1) * 86_400_000);
    assert.equal(env.DB.db.prepare("SELECT COUNT(*) AS n FROM access_requests WHERE user_id = ?").get(vid).n, 0, "and with the daily wipe");
  } finally {
    env.BOOKS = was;
  }
});

test("the panel without the access_requests table (migration not applied yet): no requests, the rest works", async () => {
  env.DB.db.exec("ALTER TABLE access_requests RENAME TO access_requests_x");
  try {
    assert.deepEqual((await adm("GET", "/api/requests")).body, { requests: [], open: 0 });
    assert.equal((await adm("GET", "/api/overview")).status, 200);
    const s = await google("old-db");
    const id = await idOf("old-db");
    assert.equal((await adm("POST", `/api/users/${id}/books-on`, {})).status, 200);
    assert.equal((await adm("POST", `/api/users/${id}/delete`, {})).status, 200);
    await daily(env, Date.now() + (DELETE_GRACE_DAYS + 1) * 86_400_000);
    assert.equal((await adm("GET", "/api/users?q=" + id)).body.users.length, 0, "still wiped");
    void s;
  } finally {
    env.DB.db.exec("ALTER TABLE access_requests_x RENAME TO access_requests");
  }
});
