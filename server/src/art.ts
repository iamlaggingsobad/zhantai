/* Private art (table `art`, migrations/0009_art.sql): the real station stamps, shown only to the accounts in ART_USERS
   (a secret: user ids, comma-separated; unset = nobody). Everyone else keeps the app's own drawings.
     GET /art          the list: { items: [{ key, etag }] }, so the app downloads only what is new or changed
     GET /art/<key>    one file (stamps/R28), with its ETag; If-None-Match → 304 */
import type { ArtList } from "../../shared/api";
import { HttpError, json, type Env } from "./http";

/** a key is a folder and a name of letters, digits, - and _: nothing that could step outside `art` */
export const ART_KEY = /^[a-z]+\/[A-Za-z0-9_-]{1,40}$/;

function allowedUser(env: Env, userId: string): void {
  const ids = (env.ART_USERS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  if (!ids.includes(userId)) throw new HttpError(403, "not available for this account");
}

/** files one GET /art?keys= may ask for: about 1.5 MB of answer */
export const ART_BATCH = 40;

/** GET /art: the list. GET /art?keys=stamps/R28,stamps/R27: those files too (body in base64), so the app gets everything
    in a few requests instead of one per file (which the per-user rate limit would cut off) */
export async function artList(url: URL, env: Env, userId: string): Promise<Response> {
  allowedUser(env, userId);
  const want = (url.searchParams.get("keys") ?? "").split(",").filter(Boolean);
  if (!want.length) {
    const r = await env.DB.prepare("SELECT key, etag FROM art WHERE etag != '' ORDER BY key").all<{ key: string; etag: string }>();
    return json({ items: r.results ?? [] } satisfies ArtList);
  }
  if (want.length > ART_BATCH || !want.every((k) => ART_KEY.test(k))) throw new HttpError(400, `keys: at most ${ART_BATCH} valid keys`);
  const r = await env.DB.prepare(`SELECT key, etag, type, body FROM art WHERE etag != '' AND key IN (${want.map(() => "?").join(",")}) ORDER BY key`)
    .bind(...want)
    .all<{ key: string; etag: string; type: string; body: string }>();
  return json({ items: r.results ?? [] } satisfies ArtList);
}

/** GET /art/<key> */
export async function artFile(req: Request, env: Env, userId: string, key: string): Promise<Response> {
  allowedUser(env, userId);
  if (!ART_KEY.test(key)) throw new HttpError(404, "not found");
  const row = await env.DB.prepare("SELECT type, body, etag FROM art WHERE key = ? AND etag != ''").bind(key).first<{ type: string; body: string; etag: string }>();
  if (!row) throw new HttpError(404, "not found");
  const etag = `"${row.etag}"`;
  // private: the browser may keep it, a shared cache never; the app keeps its own offline copy anyway
  const headers = { ETag: etag, "Cache-Control": "private, max-age=86400" };
  if (req.headers.get("If-None-Match") === etag) return new Response(null, { status: 304, headers });
  const body = Uint8Array.from(atob(row.body), (c) => c.charCodeAt(0));
  return new Response(body, { headers: { ...headers, "Content-Type": row.type } });
}
