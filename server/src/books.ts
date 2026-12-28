/* Book pages: scans of the textbooks and workbooks, only for the accounts the admin allowed (users.books_at). They live
   in a database of their own (binding BOOKS, migrations-books/), filled by scripts/books/upload.mjs. The books' recordings
   are read the same way, from others (bindings AUDIO_1 to AUDIO_5, the same tables), as a database may hold 500 MB: a volume's tracks
   may be spread over them. AUDIO has the smaller, worse-sounding copies from before 2026-12-28: only for a volume the others don't have.
   An account gets in from the admin panel, or with an invite link made there: one account per link, for INVITE_DAYS.
   The owner's sandbox on Next reads them without an account, with its unlock token (admin/sandbox.ts).
     POST /books/join         { code } of an invite link: this account may read them from now on (and any open request closes)
     GET  /books/request      where this account's request for full access stands
     POST /books/request      { name, note? }: ask the admin for full access; one open request per account
     GET /books               the volumes and their lessons; { vols: {} } for an account that isn't allowed
     GET /books/pages?keys=   up to PAGE_BATCH pages (b1t/051,b1t/052) as WebP in base64, lessons (b1m/001) as JSON, or recordings (b1a/001) as MP3; 403 when not allowed
     GET /books/pages?keys=b1a/001&at=0   one long page in pieces: "next" is the at of the following piece, when there is one */
import type { AccessRequestBody, AccessRequestResult, BookJoinBody, BookPages, BookVolume, BooksResult, OkResult } from "../../shared/api";
import { b64urlDecode, sha256hex } from "./auth";
import { HttpError, json, readJson, str, type Env } from "./http";

/* t textbook, w workbook, m the interactive lessons (JSON, a lesson per "page"), a the recordings (a track per "page") */
const PAGE_KEY = /^b[1-6][twma]\/\d{3}$/;

/** pages one request may ask for: under 1 MB of answer */
export const PAGE_BATCH = 6;

/** a piece of a long page: this many parts of 90,000 characters (scripts/books/upload.mjs), 2.2 MB of a recording */
export const PIECE = 32;

/** the databases with the original recordings */
const originals = (env: Env) => [env.AUDIO_1, env.AUDIO_2, env.AUDIO_3, env.AUDIO_4, env.AUDIO_5].filter((d) => !!d);

/** an invite link works this long, once */
export const INVITE_DAYS = 14;
export const inviteHash = (code: string) => sha256hex("zhantai-books:" + code);

/** who asks for the owner's sandbox instead of an account */
export const SANDBOX = Symbol("sandbox");
type Reader = string | typeof SANDBOX;

/** "Authorization: Sandbox <claims>.<signature>": signed by the admin panel, for the Next site, not expired. */
export async function sandboxReader(req: Request, env: Env, now = Date.now()): Promise<boolean> {
  const m = /^Sandbox ([\w-]{1,500})\.([\w-]{1,200})$/.exec(req.headers.get("Authorization") ?? "");
  if (!m || !env.SANDBOX_PUB) return false;
  try {
    const key = await crypto.subtle.importKey("jwk", JSON.parse(env.SANDBOX_PUB) as JsonWebKey, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
    if (!(await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key, b64urlDecode(m[2]), new TextEncoder().encode(m[1])))) return false;
    const c = JSON.parse(new TextDecoder().decode(b64urlDecode(m[1]))) as { h?: unknown; exp?: unknown };
    return c.h === "next.zhantai-app.pages.dev" && typeof c.exp === "number" && c.exp > now;
  } catch {
    return false;
  }
}

export async function joinBooks(req: Request, env: Env, userId: string): Promise<Response> {
  const code = str((await readJson<BookJoinBody>(req, 1_000)).code, "code", 60);
  /* already in: the link stays good for someone else */
  if (await allowed(env, userId)) return json({ ok: true } satisfies OkResult);
  const hash = await inviteHash(code);
  const now = Date.now();
  /* one statement claims the link, so two people opening it at once can't both get in */
  const [claim] = await env.DB.batch([
    env.DB.prepare("UPDATE book_invites SET used_by = ?, used_at = ? WHERE hash = ? AND used_by IS NULL AND expires_at > ?").bind(userId, now, hash, now),
    env.DB.prepare("UPDATE users SET books_at = ?1 WHERE id = ?2 AND EXISTS (SELECT 1 FROM book_invites WHERE hash = ?3 AND used_by = ?2 AND used_at = ?1)").bind(now, userId, hash),
  ]);
  if (!claim.meta?.changes) throw new HttpError(410, "this invite link was already used or has expired, ask for a new one");
  await closeRequest(env, userId, now);
  return json({ ok: true } satisfies OkResult);
}

/* ---------- requests for full access (2026-12-28): asked in the app, answered in the admin panel ---------- */

/** a request that was declined can be sent again this many days after the answer */
export const ASK_AGAIN_DAYS = 14;
export const REQ_NAME_MAX = 60;
export const REQ_NOTE_MAX = 500;
const DAY = 86_400_000;

/** one line of plain text: no control characters, runs of spaces as one, trimmed. The admin panel escapes it too. */
export function plainText(v: unknown, what: string, max: number, multiline = false): string {
  if (v === undefined || v === null) return "";
  if (typeof v !== "string") throw new HttpError(400, `invalid ${what}`);
  /* control characters are exactly what this removes */
  /* eslint-disable no-control-regex */
  const t = multiline
    ? v.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0009\u000b-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim()
    : v.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, "").replace(/\s+/g, " ").trim();
  /* eslint-enable no-control-regex */
  if ([...t].length > max) throw new HttpError(400, `${what} is too long (${max} characters at most)`);
  return t;
}

/** an open request is answered by an invite link, or by the admin allowing the account another way */
async function closeRequest(env: Env, userId: string, now: number) {
  await env.DB.prepare("UPDATE access_requests SET status = 'approved', decided_at = ? WHERE user_id = ? AND status = 'open'").bind(now, userId).run();
}

async function requestRow(env: Env, userId: string) {
  return env.DB.prepare("SELECT status, created_at, decided_at FROM access_requests WHERE user_id = ?")
    .bind(userId)
    .first<{ status: "open" | "approved" | "declined"; created_at: number; decided_at: number | null }>();
}

export async function requestStatus(env: Env, userId: string): Promise<Response> {
  if (await allowed(env, userId)) return json({ status: "approved" } satisfies AccessRequestResult);
  const r = await requestRow(env, userId);
  /* approved but taken back since (books-off in the admin panel): locked, as if never asked */
  if (!r || r.status === "approved") return json({ status: "none" } satisfies AccessRequestResult);
  return json({ status: r.status, at: r.status === "open" ? r.created_at : (r.decided_at ?? r.created_at) } satisfies AccessRequestResult);
}

export async function requestAccess(req: Request, env: Env, userId: string, now = Date.now()): Promise<Response> {
  const body = await readJson<AccessRequestBody>(req, 4_000);
  const name = plainText(body.name, "name", REQ_NAME_MAX);
  if (!name) throw new HttpError(400, "a name is needed");
  const note = plainText(body.note, "note", REQ_NOTE_MAX, true);
  if (await allowed(env, userId)) {
    await closeRequest(env, userId, now);
    return json({ status: "approved" } satisfies AccessRequestResult);
  }
  const r = await requestRow(env, userId);
  /* already waiting: nothing changes, so asking again doesn't move it up the list */
  if (r?.status === "open") return json({ status: "open", at: r.created_at } satisfies AccessRequestResult);
  if (r?.status === "declined" && (r.decided_at ?? 0) + ASK_AGAIN_DAYS * DAY > now) {
    throw new HttpError(409, `your last request was declined; you can ask again after ${new Date((r.decided_at ?? 0) + ASK_AGAIN_DAYS * DAY).toISOString().slice(0, 10)}`);
  }
  await env.DB.prepare(
    `INSERT INTO access_requests (user_id, name, note, status, created_at) VALUES (?1, ?2, ?3, 'open', ?4)
       ON CONFLICT (user_id) DO UPDATE SET name = ?2, note = ?3, status = 'open', created_at = ?4, decided_at = NULL, asks = asks + 1`,
  )
    .bind(userId, name, note || null, now)
    .run();
  return json({ status: "open", at: now } satisfies AccessRequestResult);
}

async function allowed(env: Env, userId: Reader): Promise<boolean> {
  if (userId === SANDBOX) return true;
  const u = await env.DB.prepare("SELECT books_at FROM users WHERE id = ?").bind(userId).first<{ books_at: number | null }>();
  return !!u?.books_at;
}

export async function bookList(env: Env, userId: Reader): Promise<Response> {
  const vols: Record<string, BookVolume> = {};
  if (env.BOOKS && (await allowed(env, userId))) {
    // a volume in two of them: the last one counts, so the originals
    const dbs = [env.BOOKS, ...(env.AUDIO ? [env.AUDIO] : []), ...originals(env)];
    const lists = await Promise.all(dbs.map((db) => db.prepare("SELECT vol, rev, info FROM volumes ORDER BY vol").all<{ vol: string; rev: string; info: string }>()));
    for (const v of lists.flatMap((r) => r.results ?? [])) vols[v.vol] = { ...(JSON.parse(v.info) as Omit<BookVolume, "rev">), rev: v.rev };
  }
  return json({ vols } satisfies BooksResult);
}

export async function bookPages(url: URL, env: Env, userId: Reader): Promise<Response> {
  if (!env.BOOKS || !(await allowed(env, userId))) throw new HttpError(403, "this account can't open the book pages");
  const keys = (url.searchParams.get("keys") ?? "").split(",");
  if (keys.length > PAGE_BATCH || !keys.every((k) => PAGE_KEY.test(k))) throw new HttpError(400, `keys: 1 to ${PAGE_BATCH} valid pages`);
  const at = url.searchParams.get("at");
  if (at !== null && (keys.length > 1 || !/^\d{1,4}$/.test(at))) throw new HttpError(400, "at: a number, with one page");
  const from = Number(at ?? 0);
  const pages: Record<string, string> = {};
  let parts = 0;
  const read = async (db: D1Database | undefined, ks: string[]) => {
    if (!db || !ks.length) return;
    const r = await db
      .prepare(`SELECT key, body FROM page_parts WHERE key IN (${ks.map(() => "?").join(",")})${at === null ? "" : ` AND part >= ${from} AND part < ${from + PIECE}`} ORDER BY key, part`)
      .bind(...ks)
      .all<{ key: string; body: string }>();
    for (const p of r.results ?? []) pages[p.key] = (pages[p.key] ?? "") + p.body;
    parts += r.results?.length ?? 0;
  };
  const sounds = keys.filter((k) => k[2] === "a");
  /* a volume comes whole from the originals or whole from the old copies: their tracks aren't the same */
  const vols = [...new Set(sounds.map((k) => k.slice(0, 3)))];
  const lists = vols.length ? await Promise.all(originals(env).map((db) => db.prepare("SELECT vol FROM volumes").all<{ vol: string }>())) : [];
  const has = new Set(lists.flatMap((r) => r.results ?? []).map((v) => v.vol));
  await Promise.all([
    read(env.BOOKS, keys.filter((k) => k[2] !== "a")),
    read(env.AUDIO, sounds.filter((k) => !has.has(k.slice(0, 3)))),
    ...originals(env).map((db) => read(db, sounds.filter((k) => has.has(k.slice(0, 3))))),
  ]);
  if (at !== null && parts === PIECE) return json({ pages, next: from + PIECE } satisfies BookPages);
  return json({ pages } satisfies BookPages);
}
