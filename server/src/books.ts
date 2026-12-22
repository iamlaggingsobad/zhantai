/* Book pages: scans of the textbooks and workbooks, only for the accounts the admin allowed (users.books_at). They live
   in a database of their own (binding BOOKS, migrations-books/), filled by scripts/books/upload.mjs. The books' recordings
   are read the same way, from a second one (binding AUDIO, the same tables), as a database may hold 500 MB.
   An account gets in from the admin panel, or with an invite link made there: one account per link, for INVITE_DAYS.
   The owner's sandbox on Next reads them without an account, with its unlock token (admin/sandbox.ts).
     POST /books/join         { code } of an invite link: this account may read them from now on
     GET /books               the volumes and their lessons; { vols: {} } for an account that isn't allowed
     GET /books/pages?keys=   up to PAGE_BATCH pages (b1t/051,b1t/052) as WebP in base64, lessons (b1m/001) as JSON, or recordings (b1a/001) as M4A; 403 when not allowed */
import type { BookJoinBody, BookPages, BookVolume, BooksResult, OkResult } from "../../shared/api";
import { b64urlDecode, sha256hex } from "./auth";
import { HttpError, json, readJson, str, type Env } from "./http";

/* t textbook, w workbook, m the interactive lessons (JSON, a lesson per "page"), a the recordings (a track per "page") */
const PAGE_KEY = /^b[1-6][twma]\/\d{3}$/;

/** pages one request may ask for: under 1 MB of answer */
export const PAGE_BATCH = 6;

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
  return json({ ok: true } satisfies OkResult);
}

async function allowed(env: Env, userId: Reader): Promise<boolean> {
  if (userId === SANDBOX) return true;
  const u = await env.DB.prepare("SELECT books_at FROM users WHERE id = ?").bind(userId).first<{ books_at: number | null }>();
  return !!u?.books_at;
}

export async function bookList(env: Env, userId: Reader): Promise<Response> {
  const vols: Record<string, BookVolume> = {};
  if (env.BOOKS && (await allowed(env, userId))) {
    const dbs = env.AUDIO ? [env.BOOKS, env.AUDIO] : [env.BOOKS];
    const lists = await Promise.all(dbs.map((db) => db.prepare("SELECT vol, rev, info FROM volumes ORDER BY vol").all<{ vol: string; rev: string; info: string }>()));
    for (const v of lists.flatMap((r) => r.results ?? [])) vols[v.vol] = { ...(JSON.parse(v.info) as Omit<BookVolume, "rev">), rev: v.rev };
  }
  return json({ vols } satisfies BooksResult);
}

export async function bookPages(url: URL, env: Env, userId: Reader): Promise<Response> {
  if (!env.BOOKS || !(await allowed(env, userId))) throw new HttpError(403, "this account can't open the book pages");
  const keys = (url.searchParams.get("keys") ?? "").split(",");
  if (keys.length > PAGE_BATCH || !keys.every((k) => PAGE_KEY.test(k))) throw new HttpError(400, `keys: 1 to ${PAGE_BATCH} valid pages`);
  const pages: Record<string, string> = {};
  const read = async (db: D1Database | undefined, ks: string[]) => {
    if (!db || !ks.length) return;
    const r = await db
      .prepare(`SELECT key, body FROM page_parts WHERE key IN (${ks.map(() => "?").join(",")}) ORDER BY key, part`)
      .bind(...ks)
      .all<{ key: string; body: string }>();
    for (const p of r.results ?? []) pages[p.key] = (pages[p.key] ?? "") + p.body;
  };
  const sound = (k: string) => k[2] === "a";
  await Promise.all([read(env.BOOKS, keys.filter((k) => !sound(k))), read(env.AUDIO, keys.filter(sound))]);
  return json({ pages } satisfies BookPages);
}
