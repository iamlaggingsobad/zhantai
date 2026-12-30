/* Sign-in with Google, and our own sessions.

   1. The app shows Google's sign-in button. Google gives the app an ID token: a JWT signed by Google.
   2. The app posts it to /auth/google. We check Google's signature and the claims (issuer, audience, expiry),
      so nobody can make up a token, or reuse one that was issued to a different site.
   3. We create or find the user, then hand back our own random session token (valid 90 days, renewed on use).
      Only its SHA-256 hash is stored, so the database alone can't be used to sign in. */

import type { AccountUser, MeResult, OkResult, SignInBody, SignInResult } from "../../shared/api";
import { DAY_MS, Env, HttpError, device, json, readJson, str } from "./http";

const GOOGLE_CERTS = "https://www.googleapis.com/oauth2/v3/certs";
const ISSUERS = ["accounts.google.com", "https://accounts.google.com"];
const SESSION_DAYS = 90;

type GoogleKey = JsonWebKey & { kid: string };
export type CertFetcher = () => Promise<{ keys: GoogleKey[]; maxAge: number }>;

export interface GoogleClaims {
  iss: string;
  aud: string;
  sub: string;
  exp: number;
  iat?: number;
  email?: string;
  email_verified?: boolean;
  name?: string;
}

/* Google's public keys rotate every few days; cache them for as long as Google's Cache-Control says. */
const fetchGoogleCerts: CertFetcher = async () => {
  const r = await fetch(GOOGLE_CERTS);
  if (!r.ok) throw new HttpError(502, "couldn't reach Google to check the sign-in");
  const m = /max-age=(\d+)/.exec(r.headers.get("Cache-Control") ?? "");
  const body = (await r.json()) as { keys: GoogleKey[] };
  return { keys: body.keys, maxAge: m ? Number(m[1]) : 3600 };
};
let certFetcher: CertFetcher = fetchGoogleCerts;
let certCache: { keys: GoogleKey[]; until: number } | null = null;

/** Tests swap in their own key set. */
export function setCertFetcher(f: CertFetcher): void {
  certFetcher = f;
  certCache = null;
}

async function googleKey(kid: string): Promise<GoogleKey | undefined> {
  if (!certCache || Date.now() > certCache.until || !certCache.keys.some((k) => k.kid === kid)) {
    const c = await certFetcher();
    certCache = { keys: c.keys, until: Date.now() + c.maxAge * 1000 };
  }
  return certCache.keys.find((k) => k.kid === kid);
}

/* base64url <-> bytes */
export function b64urlDecode(s: string): Uint8Array<ArrayBuffer> {
  const b = atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
}
export function b64urlEncode(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
const parseJson = (bytes: Uint8Array): Record<string, unknown> => {
  try {
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new HttpError(401, "malformed sign-in token");
  }
};

/** Checks a Google ID token and returns its claims, or throws 401. */
export async function verifyGoogleToken(token: string, clientId: string, now = Date.now()): Promise<GoogleClaims> {
  const parts = token.split(".");
  if (parts.length !== 3) throw new HttpError(401, "malformed sign-in token");
  const header = parseJson(b64urlDecode(parts[0]));
  if (header.alg !== "RS256" || typeof header.kid !== "string") throw new HttpError(401, "unexpected token type");

  const jwk = await googleKey(header.kid);
  if (!jwk) throw new HttpError(401, "token signed with an unknown key");
  const key = await crypto.subtle.importKey(
    "jwk",
    { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: "RS256", ext: true },
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["verify"],
  );
  const signed = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
  const valid = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64urlDecode(parts[2]), signed);
  if (!valid) throw new HttpError(401, "token signature doesn't match");

  const c = parseJson(b64urlDecode(parts[1])) as unknown as GoogleClaims;
  const nowS = Math.floor(now / 1000);
  if (!ISSUERS.includes(c.iss)) throw new HttpError(401, "token not issued by Google");
  if (c.aud !== clientId) throw new HttpError(401, "token was issued for a different site");
  if (typeof c.exp !== "number" || c.exp < nowS - 60) throw new HttpError(401, "sign-in expired, try again");
  if (typeof c.iat === "number" && c.iat > nowS + 300) throw new HttpError(401, "token issued in the future");
  if (typeof c.sub !== "string" || !c.sub) throw new HttpError(401, "token has no account id");
  return c;
}

export async function sha256hex(s: string): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
  return [...d].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function newToken(): string {
  const b = new Uint8Array(32);
  crypto.getRandomValues(b);
  return b64urlEncode(b);
}

export interface UserRow {
  id: string;
  google_sub: string;
  email: string | null;
  name: string | null;
  nickname: string | null;
  code_hash: string | null;
  blocked_at: number | null;
  deleted_at: number | null;
  reset_at: number;
}
export const USER_COLS = "id, google_sub, email, name, nickname, code_hash, blocked_at, deleted_at, reset_at";

/** Refuses an account the admin blocked or deleted (src/admin/). */
export function allowed(u: Pick<UserRow, "blocked_at" | "deleted_at">): void {
  if (u.deleted_at) throw new HttpError(401, "account not found");
  if (u.blocked_at) throw new HttpError(403, "this account is blocked");
}

/** An account made with a sync code has the placeholder google_sub "code:<id>" until Google is linked (0005_sync_codes.sql). */
export const hasGoogle = (u: Pick<UserRow, "google_sub">): boolean => !u.google_sub.startsWith("code:");

/** What the app is told about the account: never the code's hash, never Google's id. id: enough of ours for a device to
    see that it is the same account again; it opens nothing, only a session does. */
export const userOut = (u: UserRow): AccountUser => ({ id: u.id.slice(0, 8), reset: u.reset_at, email: u.email, name: u.name, nickname: u.nickname, code: !!u.code_hash, google: hasGoogle(u) });

/** A new session for the user: the token goes to the device, only its hash is stored. via: "google" or "code". */
export async function newSession(env: Env, userId: string, dev: string, via: "google" | "code"): Promise<string> {
  const now = Date.now();
  const token = newToken();
  await env.DB.batch([
    env.DB.prepare("DELETE FROM sessions WHERE user_id = ? AND expires_at < ?").bind(userId, now),
    env.DB.prepare(
      "INSERT INTO sessions (token_hash, user_id, device, created_at, expires_at, last_used, via) VALUES (?, ?, ?, ?, ?, ?, ?)",
    ).bind(await sha256hex(token), userId, dev, now, now + SESSION_DAYS * DAY_MS, now, via),
  ]);
  return token;
}

/** POST /auth/google  { credential, device }  →  { token, user } */
export async function signInWithGoogle(req: Request, env: Env): Promise<Response> {
  const body = await readJson<SignInBody>(req, 10_000);
  const credential = str(body.credential, "credential", 4096, 20);
  const dev = device(body.device);
  const c = await verifyGoogleToken(credential, env.GOOGLE_CLIENT_ID);
  const now = Date.now();

  await env.DB.prepare(
    `INSERT INTO users (id, google_sub, email, name, created_at) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (google_sub) DO UPDATE SET email = excluded.email, name = excluded.name`,
  )
    .bind(crypto.randomUUID(), c.sub, c.email ?? null, c.name ?? null, now)
    .run();
  const user = await env.DB.prepare(`SELECT ${USER_COLS} FROM users WHERE google_sub = ?`).bind(c.sub).first<UserRow>();
  if (!user) throw new Error("user row missing after insert");
  allowed(user);

  const token = await newSession(env, user.id, dev, "google");
  return json({ token, user: userOut(user) } satisfies SignInResult);
}

export interface Session {
  userId: string;
  tokenHash: string;
}

/** Every data route starts here: the user id comes from the session, never from the request body. */
export async function requireUser(req: Request, env: Env): Promise<Session> {
  const m = /^Bearer ([A-Za-z0-9_-]{20,100})$/.exec(req.headers.get("Authorization") ?? "");
  if (!m) throw new HttpError(401, "sign in first");
  const tokenHash = await sha256hex(m[1]);
  const now = Date.now();
  const s = await env.DB.prepare(
    "SELECT s.user_id, s.expires_at, s.last_used, u.blocked_at, u.deleted_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?",
  )
    .bind(tokenHash)
    .first<{ user_id: string; expires_at: number; last_used: number; blocked_at: number | null; deleted_at: number | null }>();
  if (!s || s.expires_at < now) throw new HttpError(401, "session expired, sign in again");
  allowed(s); // blocking signs out every device too; this is the second lock
  // Sliding expiry, written at most once a day so normal use doesn't cost a write per request.
  if (now - s.last_used > DAY_MS) {
    await env.DB.prepare("UPDATE sessions SET last_used = ?, expires_at = ? WHERE token_hash = ?")
      .bind(now, now + SESSION_DAYS * DAY_MS, tokenHash)
      .run();
  }
  return { userId: s.user_id, tokenHash };
}

/** GET /me */
export async function me(env: Env, s: Session): Promise<Response> {
  const u = await env.DB.prepare(`SELECT ${USER_COLS} FROM users WHERE id = ?`).bind(s.userId).first<UserRow>();
  if (!u) throw new HttpError(401, "account not found");
  return json({ user: userOut(u) } satisfies MeResult);
}

/** POST /auth/logout: ends this session only (other devices stay signed in). */
export async function signOut(env: Env, s: Session): Promise<Response> {
  await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(s.tokenHash).run();
  return json({ ok: true } satisfies OkResult);
}

/** DELETE /me: removes the account and everything stored for it. */
export async function deleteAccount(env: Env, s: Session): Promise<Response> {
  const u = s.userId;
  await env.DB.batch(
    ["cards", "notes", "days", "stamps", "reviews", "marks", "sessions", "access_requests"].map((t) => env.DB.prepare(`DELETE FROM ${t} WHERE user_id = ?`).bind(u)).concat(
      // the invite link stays used, without saying by whom
      env.DB.prepare("UPDATE book_invites SET used_by = 'deleted' WHERE used_by = ?").bind(u),
      env.DB.prepare("DELETE FROM users WHERE id = ?").bind(u),
    ),
  );
  return json({ ok: true } satisfies OkResult);
}
