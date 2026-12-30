/* The review log: every answer, from every device, as append-only rows (migrations/0003_reviews.sql).

   Each answer has an id made on the device that answered, so two devices' logs never conflict: syncing is a union.
   Pushing a row again changes nothing. An answer edited on its device (Undo, "Mark correct") comes back with a higher
   edit count v and replaces the row; its answer time t never changes once stored. t gets the same clock fix as card
   times (fixTime in sync.ts), and only on the first store, so a resent row is never moved twice. The other times in a
   row (el, ms, iv) are lengths of time, which a wrong clock doesn't change. A review restored from a backup file comes
   with rs: 1 and is stored at its own time (capped at now): it may already be on the server's clock.

   Reviews count toward the account's storage (users.used). They stop being stored a little before the limit
   (REVIEW_ROOM), so the log can never use up the room that progress needs: the push still succeeds and says
   reviewsFull, and the app keeps its answers until there is room. */

import type { ReviewsResult, SyncReview } from "../../shared/api";
import { Env, HttpError, device, int, json, obj, str } from "./http";
import { checkApp } from "./app-version";
import { knownReset } from "./reset";

const ID_RE = /^[A-Za-z0-9_-]{8,40}$/;
export const MODE_RE = /^(c|(s:)?[hpe]{1,3})$/;
/* An answer can also be to a word only heard ("l"). It is counted on the word's own schedule, kept under one of the modes
   above, so a card is never stored under "l". One mark this server doesn't know refuses the whole push: an app may only
   send a new one once the server that takes it is live. */
export const REVIEW_MODE_RE = /^(l|c|(s:)?[hpe]{1,3})$/;
const PAGE = 5000; // reviews per pull page (about 150 bytes each)
export const MS_MAX = 600_000; // time to answer is capped at 10 minutes by the app
/* Characters kept free for progress: reviews are refused once an account is this close to USAGE_CAP. */
export const REVIEW_ROOM = 5_000_000;

const optNum = (v: unknown, what: string, max: number): number | null => {
  if (v === undefined || v === null) return null;
  if (typeof v !== "number" || !Number.isFinite(v) || v < 0 || v > max) throw new HttpError(400, `invalid ${what}`);
  return v;
};

/** The statements that store pushed reviews (checked first: one bad row refuses the whole push, before anything is written).
    at: the time the rows are stored under, which side of a reset they count on (rowTimes in reset.ts); hidden: rows stored
    up to then are reset, so an answer sent again (a restored backup) counts again. */
export function reviewStatements(db: D1Database, raw: unknown[], userId: string, dev: string, now: number, at: number, hidden: number, fix: (t: number) => number): D1PreparedStatement[] {
  const sql = db.prepare(
    `INSERT INTO reviews (user_id, id, device, deck, mode, card, t, g, v, ms, el, s0, d0, s1, d1, iv, x, updated_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18)
     ON CONFLICT (user_id, id) DO UPDATE
       SET g = excluded.g, v = excluded.v, ms = excluded.ms, el = excluded.el, s0 = excluded.s0, d0 = excluded.d0,
           s1 = excluded.s1, d1 = excluded.d1, iv = excluded.iv, x = excluded.x, updated_at = excluded.updated_at
       WHERE excluded.v > reviews.v OR reviews.updated_at <= ?19`,
  );
  return raw.map((x) => {
    const r = obj<SyncReview>(x, "review");
    const id = str(r.id, "review id", 40, 8);
    if (!ID_RE.test(id)) throw new HttpError(400, "invalid review id");
    const mode = str(r.mode, "mode", 8);
    if (!REVIEW_MODE_RE.test(mode)) throw new HttpError(400, "invalid mode");
    const ms = r.ms === undefined || r.ms === null ? null : int(r.ms, "answer time", 0, MS_MAX);
    const xv = r.x === undefined ? 0 : int(r.x, "undone", 0, 1);
    const t = int(r.t, "review time", 1);
    const restored = r.rs !== undefined && int(r.rs, "restored", 0, 1) === 1;
    return sql.bind(
      userId,
      id,
      dev,
      str(r.deck, "deck", 300),
      mode,
      str(r.card, "card key", 600),
      restored ? Math.min(t, now) : fix(t),
      int(r.g, "grade", 1, 4),
      int(r.v, "edit count", 0, 1000),
      ms,
      int(r.el, "time since last answer"),
      optNum(r.S0, "stability", 36500),
      optNum(r.D0, "difficulty", 10),
      optNum(r.S, "stability", 36500),
      optNum(r.D, "difficulty", 10),
      int(r.iv, "interval", 0, 36500),
      xv,
      at,
      hidden,
    );
  });
}

interface ReviewRow {
  id: string;
  deck: string;
  mode: string;
  card: string;
  t: number;
  g: number;
  v: number;
  ms: number | null;
  el: number;
  s0: number | null;
  d0: number | null;
  s1: number | null;
  d1: number | null;
  iv: number;
  x: number;
  updated_at: number;
}

/** GET /sync/reviews?device=…&since=…[&after=…]  →  { now, reviews, next }
    Reviews stored or edited after `since`, from the other devices (a device has its own), or every review when since
    is 0 (a fresh start, e.g. after signing in again on a device whose storage was cleared). Paged like the cards. */
export async function pullReviews(url: URL, env: Env, userId: string): Promise<Response> {
  checkApp(url.searchParams.get("app"), env);
  const now = Date.now();
  const dev = device(url.searchParams.get("device"));
  const asked = int(Number(url.searchParams.get("since") ?? "0"), "since");
  const at = (await env.DB.prepare("SELECT reset_at FROM users WHERE id = ?").bind(userId).first<{ reset_at: number }>())?.reset_at ?? 0;
  knownReset(url.searchParams.get("reset"), at);
  const since = Math.max(asked, at);
  const afterRaw = url.searchParams.get("after");
  let a: [number, string] = [0, ""];
  if (afterRaw) {
    try {
      a = JSON.parse(afterRaw);
    } catch {
      throw new HttpError(400, "invalid page cursor");
    }
    if (!Array.isArray(a) || a.length !== 2) throw new HttpError(400, "invalid page cursor");
    a = [int(a[0], "cursor"), str(a[1], "cursor", 40, 0)];
  }
  let rows = (
    await env.DB.prepare(
      `SELECT id, deck, mode, card, t, g, v, ms, el, s0, d0, s1, d1, iv, x, updated_at FROM reviews
       WHERE user_id = ?1 AND updated_at > ?2 AND (?3 = 0 OR device <> ?4) AND (updated_at, id) > (?5, ?6)
       ORDER BY updated_at, id LIMIT ?7`,
    )
      .bind(userId, since, asked, dev, a[0], a[1], PAGE + 1)
      .all<ReviewRow>()
  ).results;
  const more = rows.length > PAGE;
  if (more) rows = rows.slice(0, PAGE);
  const last = rows[rows.length - 1];
  const reviews = rows.map((r) => {
    const o: SyncReview = { id: r.id, deck: r.deck, mode: r.mode, card: r.card, t: r.t, g: r.g, v: r.v, el: r.el, iv: r.iv };
    if (r.ms !== null) o.ms = r.ms;
    if (r.s0 !== null) o.S0 = r.s0;
    if (r.d0 !== null) o.D0 = r.d0;
    if (r.s1 !== null) o.S = r.s1;
    if (r.d1 !== null) o.D = r.d1;
    if (r.x) o.x = 1;
    return o;
  });
  return json({ now, reviews, next: more && last ? JSON.stringify([last.updated_at, last.id]) : null } satisfies ReviewsResult);
}
