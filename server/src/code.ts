/* Sync codes: sync between devices without Google.

   1. POST /auth/code/new makes an account and a code, e.g. K7QM-3XPA-9TRW-HC4N-B2VD: 19 random characters
      (95 bits, far too many to guess) and a check character, so a typo is caught before it is sent. The code is shown
      to the app once; only its SHA-256 hash is stored, so nobody (the admin included) can read it back.
   2. POST /auth/code signs another device in with the code, as Google sign-in would.
   3. POST /me/code makes a new code: the old one stops working and every device signed in with it is signed out.
      DELETE /me/code removes the code from an account that also has Google.
   4. POST /me/google links a Google account, so either one restores the progress.

   Making accounts is limited per IP address (AUTH_LIMIT per minute, CODE_NEW_PER_IP a day) and in total
   (CODE_NEW_PER_DAY), and code accounts that never stored anything are deleted after EMPTY_DAYS. */

import type { CodeBody, CodeResult, LinkGoogleBody, MeResult, NewCodeBody, NewCodeResult, OkResult, SignInResult } from "../../shared/api";
import { Session, USER_COLS, UserRow, allowed, hasGoogle, newSession, sha256hex, userOut, verifyGoogleToken } from "./auth";
import { DAY_MS, Env, HttpError, clientIp, device, json, readJson, str } from "./http";

/* Crockford's base 32: no I, L, O or U, so nothing looks like something else */
export const CODE_ABC = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
export const CODE_LEN = 20;
export const CODE_NEW_PER_IP = 20;
export const CODE_NEW_PER_DAY = 200;
export const EMPTY_DAYS = 30;

/** A code as typed: capitals, no spaces or dashes, and the letters people mix up read as the digits they look like. */
export const normCode = (s: string): string =>
  s.toUpperCase().replace(/[\s-]+/g, "").replace(/O/g, "0").replace(/[IL]/g, "1");

/** Luhn mod 32 over the code alphabet: catches every single wrong character and nearly every swapped pair. */
export function checkChar(body: string): string {
  let factor = 2,
    sum = 0;
  for (let i = body.length - 1; i >= 0; i--) {
    let a = factor * CODE_ABC.indexOf(body[i]);
    factor = factor === 2 ? 1 : 2;
    a = Math.floor(a / 32) + (a % 32);
    sum += a;
  }
  return CODE_ABC[(32 - (sum % 32)) % 32];
}

/** "ok", "short" (not all there yet), or "typo" (the check character doesn't match, or a character isn't allowed). */
export function codeState(raw: string): "ok" | "short" | "typo" {
  const c = normCode(raw);
  if ([...c].some((ch) => !CODE_ABC.includes(ch))) return "typo";
  if (c.length < CODE_LEN) return "short";
  if (c.length > CODE_LEN) return "typo";
  return checkChar(c.slice(0, -1)) === c.slice(-1) ? "ok" : "typo";
}

export const fmtCode = (c: string): string => c.match(/.{1,4}/g)!.join("-");

export function newCode(): string {
  const b = new Uint8Array(CODE_LEN - 1);
  crypto.getRandomValues(b);
  const body = [...b].map((x) => CODE_ABC[x & 31]).join("");
  return body + checkChar(body);
}

export const codeHash = (c: string) => sha256hex("learntw-code:" + normCode(c));

const nick = (v: unknown): string | null => {
  if (v == null || v === "") return null;
  // control characters are what this strips
  // eslint-disable-next-line no-control-regex
  const n = str(v, "nickname", 40).replace(/[\u0000-\u001f\u007f]/g, "").trim();
  return n || null;
};

const today = (now: number) => new Date(now).toISOString().slice(0, 10);

/** POST /auth/code/new  { device, nickname? }  →  { token, code, user } */
export async function newCodeAccount(req: Request, env: Env): Promise<Response> {
  const body = await readJson<NewCodeBody>(req, 2_000);
  const dev = device(body.device);
  const nickname = nick(body.nickname);
  const now = Date.now();
  const day = today(now);
  const ipHash = await sha256hex("learntw-ip:" + clientIp(req));

  const mine = await env.DB.prepare("SELECT n FROM code_signups WHERE day = ? AND ip_hash = ?").bind(day, ipHash).first<{ n: number }>();
  if (mine && mine.n >= CODE_NEW_PER_IP) throw new HttpError(429, "too many new accounts from this network today, try again tomorrow");
  const all = await env.DB.prepare("SELECT COALESCE(SUM(n), 0) AS n FROM code_signups WHERE day = ?").bind(day).first<{ n: number }>();
  if (all && all.n >= CODE_NEW_PER_DAY) throw new HttpError(429, "too many new accounts today, try again tomorrow");
  /* The checks above give the right message; this claims the place in one statement, so requests sent at the same
     moment can't all pass them and go over the limits. */
  const claim = await env.DB.prepare(
    `INSERT INTO code_signups (day, ip_hash, n) SELECT ?1, ?2, 1 WHERE (SELECT COALESCE(SUM(n), 0) FROM code_signups WHERE day = ?1) < ?4
     ON CONFLICT (day, ip_hash) DO UPDATE SET n = n + 1 WHERE n < ?3 AND (SELECT COALESCE(SUM(n), 0) FROM code_signups WHERE day = ?1) < ?4`,
  )
    .bind(day, ipHash, CODE_NEW_PER_IP, CODE_NEW_PER_DAY)
    .run();
  if (!claim.meta?.changes) throw new HttpError(429, "too many new accounts, try again tomorrow");

  const id = crypto.randomUUID();
  const code = newCode();
  const stale = now - EMPTY_DAYS * DAY_MS;
  await env.DB.batch([
    /* housekeeping, cheap enough to do here instead of on a schedule: yesterday's counts, and empty code accounts
       (not ones the admin blocked or deleted: those follow the admin panel's rules and audit log; nor a friend's who
       only reads the book pages: their invite link is used up) */
    env.DB.prepare("DELETE FROM code_signups WHERE day < ?").bind(day),
    env.DB.prepare(
      "DELETE FROM sessions WHERE user_id IN (SELECT id FROM users WHERE google_sub LIKE 'code:%' AND used = 0 AND created_at < ? AND blocked_at IS NULL AND deleted_at IS NULL AND books_at IS NULL)",
    ).bind(stale),
    env.DB.prepare("DELETE FROM users WHERE google_sub LIKE 'code:%' AND used = 0 AND created_at < ? AND blocked_at IS NULL AND deleted_at IS NULL AND books_at IS NULL").bind(stale),
    env.DB.prepare(
      "INSERT INTO users (id, google_sub, email, name, created_at, code_hash, code_at, nickname) VALUES (?, ?, NULL, NULL, ?, ?, ?, ?)",
    ).bind(id, "code:" + id, now, await codeHash(code), now, nickname),
  ]);
  const token = await newSession(env, id, dev, "code");
  const user = userOut({ id, google_sub: "code:" + id, email: null, name: null, nickname, code_hash: "x", blocked_at: null, deleted_at: null, reset_at: 0 });
  return json({ token, code: fmtCode(code), user } satisfies NewCodeResult);
}

/** POST /auth/code  { code, device }  →  { token, user } */
export async function signInWithCode(req: Request, env: Env): Promise<Response> {
  const body = await readJson<CodeBody>(req, 2_000);
  const raw = str(body.code, "code", 60);
  const dev = device(body.device);
  if (codeState(raw) !== "ok") throw new HttpError(400, "that code has a typo, check it again");
  const user = await env.DB.prepare(`SELECT ${USER_COLS} FROM users WHERE code_hash = ?`).bind(await codeHash(raw)).first<UserRow>();
  if (!user) throw new HttpError(401, "no account has this code, check it again");
  allowed(user);
  const token = await newSession(env, user.id, dev, "code");
  return json({ token, user: userOut(user) } satisfies SignInResult);
}

/** POST /me/code  →  { code, user }: a new code. The old one stops working, and every other device signed in with a
    code is signed out (devices signed in with Google stay). */
export async function changeCode(env: Env, s: Session): Promise<Response> {
  const code = newCode();
  const now = Date.now();
  await env.DB.batch([
    env.DB.prepare("UPDATE users SET code_hash = ?, code_at = ? WHERE id = ?").bind(await codeHash(code), now, s.userId),
    env.DB.prepare("DELETE FROM sessions WHERE user_id = ? AND via = 'code' AND token_hash != ?").bind(s.userId, s.tokenHash),
  ]);
  const u = await env.DB.prepare(`SELECT ${USER_COLS} FROM users WHERE id = ?`).bind(s.userId).first<UserRow>();
  if (!u) throw new HttpError(401, "account not found");
  return json({ code: fmtCode(code), user: userOut(u) } satisfies CodeResult);
}

/** DELETE /me/code: only for an account that also has Google, so nobody locks themselves out. */
export async function removeCode(env: Env, s: Session): Promise<Response> {
  const u = await env.DB.prepare(`SELECT ${USER_COLS} FROM users WHERE id = ?`).bind(s.userId).first<UserRow>();
  if (!u) throw new HttpError(401, "account not found");
  if (!hasGoogle(u)) throw new HttpError(409, "link Google first: without the code there would be no way back into this account");
  await env.DB.batch([
    env.DB.prepare("UPDATE users SET code_hash = NULL, code_at = NULL WHERE id = ?").bind(s.userId),
    env.DB.prepare("DELETE FROM sessions WHERE user_id = ? AND via = 'code' AND token_hash != ?").bind(s.userId, s.tokenHash),
  ]);
  return json({ ok: true } satisfies OkResult);
}

/** POST /me/google  { credential }  →  { user }: links a Google account to this sync code account. A Google account
    that already has its own progress is refused (merging two accounts isn't supported); an empty one is replaced. */
export async function linkGoogle(req: Request, env: Env, s: Session): Promise<Response> {
  const body = await readJson<LinkGoogleBody>(req, 10_000);
  const c = await verifyGoogleToken(str(body.credential, "credential", 4096, 20), env.GOOGLE_CLIENT_ID);
  const me = await env.DB.prepare(`SELECT ${USER_COLS} FROM users WHERE id = ?`).bind(s.userId).first<UserRow>();
  if (!me) throw new HttpError(401, "account not found");
  if (me.google_sub === c.sub) return json({ user: userOut(me) } satisfies MeResult);
  if (hasGoogle(me)) throw new HttpError(409, "this account is already linked to a Google account");

  const other = await env.DB.prepare("SELECT id, used, blocked_at, deleted_at, books_at FROM users WHERE google_sub = ?")
    .bind(c.sub)
    .first<{ id: string; used: number; blocked_at: number | null; deleted_at: number | null; books_at: number | null }>();
  if (other && (other.blocked_at || other.deleted_at)) throw new HttpError(403, "that Google account can't be linked");
  if (other && other.used > 0) {
    throw new HttpError(409, "that Google account already has its own progress. Sign in with Google on this device instead, or use another Google account");
  }
  const steps = other
    ? [
        env.DB.prepare("UPDATE book_invites SET used_by = ? WHERE used_by = ?").bind(s.userId, other.id),
        // its request for full access comes along too (a decline still counts), unless this account has its own
        env.DB.prepare("UPDATE OR IGNORE access_requests SET user_id = ? WHERE user_id = ?").bind(s.userId, other.id),
        ...["access_requests", "sessions", "users"].map((t) => env.DB.prepare(`DELETE FROM ${t} WHERE ${t === "users" ? "id" : "user_id"} = ?`).bind(other.id)),
      ]
    : [];
  await env.DB.batch([
    ...steps,
    // the book pages the empty account could read come along
    env.DB.prepare("UPDATE users SET google_sub = ?, email = ?, name = ?, books_at = COALESCE(books_at, ?) WHERE id = ?").bind(c.sub, c.email ?? null, c.name ?? null, other?.books_at ?? null, s.userId),
  ]);
  return json({ user: userOut({ ...me, google_sub: c.sub, email: c.email ?? null, name: c.name ?? null }) } satisfies MeResult);
}
