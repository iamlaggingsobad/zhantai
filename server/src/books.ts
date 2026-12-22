/* Book pages: scans of the textbooks and workbooks, only for the accounts the admin allowed (users.books_at). They live
   in a database of their own (binding BOOKS, migrations-books/), filled by scripts/books/upload.mjs.
     GET /books               the volumes and their lessons; { vols: {} } for an account that isn't allowed
     GET /books/pages?keys=   up to PAGE_BATCH pages (b1t/051,b1t/052) as WebP in base64; 403 when not allowed */
import type { BookPages, BookVolume, BooksResult } from "../../shared/api";
import { HttpError, json, type Env } from "./http";

const PAGE_KEY = /^b[1-6][tw]\/\d{3}$/;

/** pages one request may ask for: under 1 MB of answer */
export const PAGE_BATCH = 6;

async function allowed(env: Env, userId: string): Promise<boolean> {
  const u = await env.DB.prepare("SELECT books_at FROM users WHERE id = ?").bind(userId).first<{ books_at: number | null }>();
  return !!u?.books_at;
}

export async function bookList(env: Env, userId: string): Promise<Response> {
  const vols: Record<string, BookVolume> = {};
  if (env.BOOKS && (await allowed(env, userId))) {
    const r = await env.BOOKS.prepare("SELECT vol, rev, info FROM volumes ORDER BY vol").all<{ vol: string; rev: string; info: string }>();
    for (const v of r.results ?? []) vols[v.vol] = { ...(JSON.parse(v.info) as Omit<BookVolume, "rev">), rev: v.rev };
  }
  return json({ vols } satisfies BooksResult);
}

export async function bookPages(url: URL, env: Env, userId: string): Promise<Response> {
  if (!env.BOOKS || !(await allowed(env, userId))) throw new HttpError(403, "this account can't open the book pages");
  const keys = (url.searchParams.get("keys") ?? "").split(",");
  if (keys.length > PAGE_BATCH || !keys.every((k) => PAGE_KEY.test(k))) throw new HttpError(400, `keys: 1 to ${PAGE_BATCH} valid pages`);
  const r = await env.BOOKS.prepare(`SELECT key, body FROM page_parts WHERE key IN (${keys.map(() => "?").join(",")}) ORDER BY key, part`)
    .bind(...keys)
    .all<{ key: string; body: string }>();
  const pages: Record<string, string> = {};
  for (const p of r.results ?? []) pages[p.key] = (pages[p.key] ?? "") + p.body;
  return json({ pages } satisfies BookPages);
}
