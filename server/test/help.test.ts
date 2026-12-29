/* Help messages (src/help.ts) and their part of the admin panel: signed out, what is refused, the limits, pictures only
   behind the admin's sign-in, and what the daily cron deletes. */
import { test, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { readFileSync } from "node:fs";
import worker from "../src/index.ts";
import admin from "../src/admin/index.ts";
import { setAccessCertFetcher } from "../src/admin/access.ts";
import { daily } from "../src/admin/api.ts";
import { b64urlEncode } from "../src/auth.ts";
import { newCode, fmtCode } from "../src/code.ts";
import { HELP_DAYS, HELP_DONE_DAYS, HELP_PER_DAY, HELP_PER_IP, HELP_PICS_ALL, HELP_PIC_DAYS, holdsCode } from "../src/help.ts";
import { ipNet } from "../src/http.ts";
import { D1Shim } from "./d1-shim.ts";

const here = dirname(fileURLToPath(import.meta.url));
const ORIGIN = "https://learntw.iamlaggingsobad.workers.dev";
const ADMIN = "https://learntw-admin.test";
const DAY = 86_400_000;
const JPG = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ==";
let env: any;
let token = "";

const mk = (over: object = {}) => ({ q: "h-" + Math.random().toString(36).slice(2, 14), n: "code", w: "Mei", r: "mei@example.com", m: "New phone, lost my code", v: "v1.13.0", b: "Chrome 143 Android", d: "", ...over });
async function call(method: string, path: string, body?: unknown, ip = "7.7.7.7", origin = ORIGIN) {
  const res = await worker.fetch(new Request("https://api.test" + path, { method, headers: { Origin: origin, "Content-Type": "application/json", "CF-Connecting-IP": ip }, body: body === undefined ? undefined : JSON.stringify(body) }), env);
  return { status: res.status, body: (await res.json().catch(() => null)) as any, headers: res.headers };
}
async function adm(method: string, path: string, body?: unknown, signed = true) {
  const headers: Record<string, string> = signed ? { "Cf-Access-Jwt-Assertion": token } : {};
  if (method === "POST") Object.assign(headers, { "Content-Type": "application/json", Origin: ADMIN, "X-LearnTW-Admin": "1" });
  const res = await admin.fetch(new Request(ADMIN + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }), env);
  const buf = new Uint8Array(await res.arrayBuffer());
  let json: any = null;
  try {
    json = JSON.parse(new TextDecoder().decode(buf));
  } catch {}
  return { status: res.status, body: json, buf, headers: res.headers };
}
const rows = (t: string) => env.HELP.db.prepare(`SELECT * FROM ${t}`).all() as any[];

before(async () => {
  const keys = (await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"])) as CryptoKeyPair;
  const pub = await crypto.subtle.exportKey("jwk", keys.publicKey);
  setAccessCertFetcher(async () => [{ ...pub, kid: "a1" }]);
  const enc = (o: unknown) => b64urlEncode(new TextEncoder().encode(JSON.stringify(o)));
  const s = Math.floor(Date.now() / 1000);
  const head = enc({ alg: "RS256", kid: "a1", typ: "JWT" }) + "." + enc({ iss: "https://team.cloudflareaccess.com", aud: ["aud"], email: "kleo@example.com", exp: s + 600, iat: s });
  token = head + "." + b64urlEncode(new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", keys.privateKey, new TextEncoder().encode(head))));
});
beforeEach(() => {
  env = {
    DB: new D1Shim(join(here, "..", "migrations")), HELP: new D1Shim(join(here, "..", "migrations-help")), GOOGLE_CLIENT_ID: "x", ALLOWED_ORIGINS: ORIGIN,
    ACCESS_TEAM: "team", ACCESS_AUD: "aud", ADMIN_EMAILS: "kleo@example.com", ADMIN_ACTIONS: "on",
  };
});

test("help: works signed out; the message and its pictures reach the admin, and nothing touches an account", async () => {
  const a = mk();
  assert.deepEqual((await call("GET", "/help")).body, { pics: true });
  const r = await call("POST", "/help", a);
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, { pics: true });
  assert.equal(r.headers.get("Access-Control-Allow-Origin"), ORIGIN);
  assert.equal((await call("POST", "/help/pic", { q: a.q, n: 0, i: JPG })).status, 200);
  assert.equal((await call("POST", "/help/pic", { q: a.q, n: 1, i: JPG })).status, 200);
  const l = (await adm("GET", "/api/help")).body;
  assert.equal(l.open, 1);
  const [x] = l.help;
  assert.deepEqual([x.need, x.who, x.reach, x.message, x.pics, x.channel], ["code", "Mei", "mei@example.com", "New phone, lost my code", [0, 1], "live"]);
  assert.ok(!JSON.stringify(l).includes("base64"), "the list leaves the pictures out");
  assert.equal(x.picsGo, x.created + HELP_PIC_DAYS * DAY);
  const p = await adm("GET", `/api/help/${x.id}/pic/1`);
  assert.equal(p.headers.get("Content-Type"), "image/jpeg");
  assert.equal(p.headers.get("Cache-Control"), "no-store");
  assert.deepEqual([...p.buf.slice(0, 3)], [255, 216, 255]);
  assert.equal((await adm("GET", `/api/help/${x.id}/pic/2`)).status, 404);
  assert.ok(!JSON.stringify([...rows("help"), ...rows("help_senders")]).includes("7.7.7.7"), "no plain IP address");
  for (const t of ["users", "sessions", "feedback"]) assert.equal(env.DB.db.prepare(`SELECT count(*) AS n FROM ${t}`).get().n, 0, t);
});

test("help: pictures and messages can't be read without the admin's sign-in", async () => {
  const a = mk();
  await call("POST", "/help", a);
  await call("POST", "/help/pic", { q: a.q, n: 0, i: JPG });
  assert.equal((await adm("GET", "/api/help", undefined, false)).status, 401);
  assert.equal((await adm("GET", "/api/help/1/pic/0", undefined, false)).status, 401);
  for (const p of ["/help/1", "/help/pic", "/help/" + a.q, "/help/1/pic/0"]) assert.equal((await call("GET", p)).status, 404, p);
});

test("help: refuses other sites, missing fields, anything but a JPEG, and a sync code", async () => {
  assert.equal((await call("POST", "/help", mk(), "7.7.7.7", "https://evil.example")).status, 403);
  assert.equal((await call("GET", "/help", undefined, "7.7.7.7", "https://evil.example")).status, 403);
  for (const bad of [{ w: " " }, { r: "" }, { m: "  " }, { m: "x".repeat(4001) }, { w: "x".repeat(121) }, { n: "money" }, { v: "1.13" }, { q: "a b c d e f" }]) assert.equal((await call("POST", "/help", mk(bad))).status, 400, JSON.stringify(bad).slice(0, 40));
  const code = newCode();
  for (const m of ["it was " + fmtCode(code), "code " + code.toLowerCase() + ".", code.match(/.{4}/g)!.join(" ")]) {
    const r = await call("POST", "/help", mk({ m }));
    assert.equal(r.status, 400, m);
    assert.match(r.body.error, /sync code/);
  }
  assert.ok(!holdsCode("I started in 2026 and used book 1 on my old phone"));
  assert.ok(!holdsCode("call 0812 3456 7890 or mei.learns.chinese.daily@example.com"));
  assert.equal(rows("help").length, 0);
  const a = mk();
  await call("POST", "/help", a);
  for (const i of ["data:image/png;base64,iVBORw0KGgo=", "data:image/jpeg;base64,PHNjcmlwdD4=", "data:image/svg+xml;base64,/9j/AAAA", "data:image/jpeg;base64,/9j/" + "A".repeat(700_000)]) assert.notEqual((await call("POST", "/help/pic", { q: a.q, n: 0, i })).status, 200, i.slice(0, 40));
  for (const n of [-1, 3, "0", 1.5]) assert.equal((await call("POST", "/help/pic", { q: a.q, n, i: JPG })).status, 400);
  assert.equal((await call("POST", "/help/pic", { q: "somebody-else", n: 0, i: JPG })).status, 404, "only with a message's own id");
  env.HELP.db.exec("UPDATE help SET created = created - 3700000");
  assert.equal((await call("POST", "/help/pic", { q: a.q, n: 0, i: JPG })).status, 404, "and only in its first hour");
  assert.equal(rows("help_pics").length, 0);
});

test("help: a retry is stored once and not counted; the day's limits, by address and in all", async () => {
  const a = mk();
  for (let i = 0; i < 5; i++) assert.equal((await call("POST", "/help", a)).status, 200);
  assert.equal(rows("help").length, 1);
  for (let i = 1; i < HELP_PER_IP; i++) assert.equal((await call("POST", "/help", mk())).status, 200);
  const r = await call("POST", "/help", mk());
  assert.equal(r.status, 429);
  assert.match(r.body.error, /your internet connection today/);
  for (let i = HELP_PER_IP; i < HELP_PER_DAY; i++) assert.equal((await call("POST", "/help", mk(), "8.0.0." + i)).status, 200);
  const all = await call("POST", "/help", mk(), "9.9.9.9");
  assert.equal(all.status, 429);
  assert.match(all.body.error, /^Too many messages have come in today/);
  assert.equal(rows("help").length, HELP_PER_DAY);
  env.HELP.db.exec("UPDATE help_senders SET day = '2000-01-01'");
  assert.equal((await call("POST", "/help", mk())).status, 200, "the next day");
  assert.equal(rows("help_senders").length, 1, "yesterday's addresses are gone");
});

test("help: one home's IPv6 addresses count as one", async () => {
  for (let i = 0; i < HELP_PER_IP; i++) assert.equal((await call("POST", "/help", mk(), "2001:db8:1:2:" + i + "::9")).status, 200);
  assert.equal((await call("POST", "/help", mk(), "2001:db8:1:2:aaaa:bbbb:cccc:dddd")).status, 429);
  assert.equal((await call("POST", "/help", mk(), "2001:db8:1:3::9")).status, 200, "the neighbour's");
  assert.deepEqual(["7.7.7.7", "::1", "2001:DB8::1", "2001:db8:0:0:1::", "::ffff:1.2.3.4"].map(ipNet), ["7.7.7.7", "0:0:0:0::/64", "2001:db8:0:0::/64", "2001:db8:0:0::/64", "::ffff:1.2.3.4"]);
});

test("help: when pictures are full, messages still come in and no older picture goes", async () => {
  const ins = env.HELP.db.prepare("INSERT INTO help_pics (help_id, n, image) VALUES (?, 0, 'old')");
  for (let i = 1; i <= HELP_PICS_ALL; i++) ins.run(i + 1000);
  assert.deepEqual((await call("GET", "/help")).body, { pics: false });
  const a = mk();
  assert.deepEqual((await call("POST", "/help", a)).body, { pics: false });
  assert.equal((await call("POST", "/help/pic", { q: a.q, n: 0, i: JPG })).status, 409);
  assert.equal(rows("help_pics").length, HELP_PICS_ALL);
});

test("help: done, reopened and deleted in the admin panel, each logged", async () => {
  const a = mk();
  await call("POST", "/help", a);
  await call("POST", "/help/pic", { q: a.q, n: 0, i: JPG });
  assert.equal((await adm("POST", "/api/help/1/done", {})).status, 200);
  let l = (await adm("GET", "/api/help")).body;
  assert.deepEqual([l.open, l.help[0].picsGo], [0, l.help[0].done_at + HELP_DONE_DAYS * DAY]);
  assert.equal((await adm("POST", "/api/help/1/reopen", {})).status, 200);
  l = (await adm("GET", "/api/help")).body;
  assert.deepEqual([l.open, l.help[0].done_at], [1, null]);
  assert.equal((await adm("POST", "/api/help/1/unlock", {})).status, 404);
  assert.equal((await adm("POST", "/api/help/1/delete", {})).status, 200);
  assert.deepEqual([rows("help").length, rows("help_pics").length], [0, 0]);
  assert.equal((await adm("POST", "/api/help/1/done", {})).status, 404);
  const log = (await adm("GET", "/api/log")).body.log;
  assert.deepEqual(log.map((x: any) => x.action).sort(), ["help delete", "help done", "help reopen"]);
  assert.ok(!JSON.stringify(log).includes("Mei"), "the log names the message by number only");
});

test("help: the daily cron deletes pictures and messages when they are due", async () => {
  const now = Date.now();
  const add = (id: number, age: number, done: number | null) => {
    env.HELP.db.prepare("INSERT INTO help (id, qid, created, need, who, reach, message, version, channel, browser, details, done_at) VALUES (?, ?, ?, '', 'w', 'r', 'm', 'v1.0.0', 'live', '', '', ?)").run(id, "q" + id, now - age * DAY, done == null ? null : now - done * DAY);
    env.HELP.db.prepare("INSERT INTO help_pics (help_id, n, image) VALUES (?, 0, 'x')").run(id);
  };
  add(1, 1, null); // new
  add(2, HELP_PIC_DAYS + 1, null); // open too long: the pictures go, the words stay
  add(3, 10, HELP_DONE_DAYS + 1); // done over a week ago
  add(4, 10, HELP_DONE_DAYS - 1); // done, not yet a week
  add(5, HELP_DAYS + 1, null); // all of it goes
  await daily(env, now);
  assert.deepEqual(rows("help").map((x) => x.id), [1, 2, 3, 4]);
  assert.deepEqual(rows("help_pics").map((x) => x.help_id), [1, 4]);
  /* due before tomorrow's run: gone today, so nobody's picture stays a 31st day */
  add(6, HELP_PIC_DAYS - 0.5, null);
  add(7, HELP_DAYS - 0.5, null);
  await daily(env, now);
  assert.deepEqual(rows("help").map((x) => x.id), [1, 2, 3, 4, 6]);
  assert.deepEqual(rows("help_pics").map((x) => x.help_id), [1, 4]);
});

test("help: pictures are deleted on time even when wiping accounts fails", async () => {
  await call("POST", "/help", mk());
  env.HELP.db.exec("INSERT INTO help_pics (help_id, n, image) VALUES (1, 0, 'x')");
  env.DB.db.exec("DROP TABLE api_fails");
  await assert.rejects(daily(env, Date.now() + HELP_PIC_DAYS * DAY));
  assert.equal(rows("help_pics").length, 0);
});

test("feedback: an open message is still listed after a hundred newer ones are done", async () => {
  const ins = env.DB.db.prepare("INSERT INTO feedback (qid, created, kind, message, version, channel, browser, details, done) VALUES (?, 1, 'bug', ?, 'v1.0.0', 'live', '', '', ?)");
  for (let i = 0; i <= 120; i++) ins.run("q" + i, "m" + i, i ? 1 : 0);
  const l = (await adm("GET", "/api/feedback")).body;
  assert.deepEqual([l.open, l.feedback[0].message, l.feedback.length], [1, "m0", 100]);
});

test("help: without its database the app gets a clear no, and the admin panel and cron carry on", async () => {
  delete env.HELP;
  assert.equal((await call("POST", "/help", mk())).status, 503);
  assert.deepEqual((await adm("GET", "/api/help")).body, { help: [], open: 0 });
  assert.equal((await adm("POST", "/api/help/1/done", {})).status, 404);
  await daily(env);
});

test("help: its database is never in the weekly backup", () => {
  const y = readFileSync(join(here, "..", "..", ".github", "workflows", "d1-backup.yml"), "utf8").replace(/#[^\n]*/g, "");
  assert.ok(/d1 export learntw/.test(y) && !/zhantai-help/.test(y));
});
