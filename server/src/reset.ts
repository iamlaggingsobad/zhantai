/* Reset all progress (migrations/0013_reset.sql).

   Every merge in sync only ever adds, so a device can't make another one forget: whatever one deletes, the next brings
   back. A reset is a line in time instead, users.reset_at on the server's clock: progress stored up to it is hidden, and
   what comes after it counts.

   Each device sends the reset it knows (`reset`) with every push and pull:
   - the same as the account's: an ordinary sync;
   - an earlier one: the device still holds the old progress, answers made offline included. They are stored with the old
     progress, hidden, and the device starts over (src/reset.ts in the app);
   - none: an app from before resets. It would put its old progress back as new, so on an account that was reset it is
     told to update.
   The marks on the book pages go too. Notes on cards, and the name, picture and choices on the ID card, stamp book and tickets, aren't progress: they stay.

   POST /me/reset { from, back?, day? }  →  { reset }
   from is the reset the device knows. The change is only made while it is still the account's, so a request sent twice
   (its answer was lost) resets once. back undoes the last one, for RESET_DAYS; then the daily job (resetDaily) deletes
   what it hid. */

import type { ResetBody, ResetResult } from "../../shared/api";
import { countMarks } from "./marks";
import { DAY_MS, Env, HttpError, int, json, originChannel, readJson, str } from "./http";

/** how long a reset can be undone */
export const RESET_DAYS = 30;
/* A push that was already on its way when the reset came stamps its rows with a time a moment later than it. This much
   later than now, reset_at still covers them; the app's own rows are stored after it (rowTimes). */
const SLACK_MS = 2000;

/* SQL, on a notes row: it is progress (lesson ticks, places in lessons, the lesson a book is started at, the day's ride, the stamp on the ID card), not a
   note or a choice. The two decks: LSN_DECK and PICK_DECK in the app's src/cloud.ts */
export const NOTE_IS_PROGRESS = "(deck = 'zhantai:lessons' OR (deck = 'zhantai:picks' AND (card LIKE 'at:%' OR card LIKE 'from:%' OR card IN ('rideD', 'idStamp', 'lnOrd', 'lnPins', 'lnAuto'))))";
export const noteIsProgress = (deck: unknown, card: unknown): boolean =>
  deck === "zhantai:lessons" || (deck === "zhantai:picks" && (String(card).startsWith("at:") || String(card).startsWith("from:") || ["rideD", "idStamp", "lnOrd", "lnPins", "lnAuto"].includes(String(card))));

/* the tables a reset hides rows of: name, key within the account, and which rows (all but in notes) */
const OLD = [["cards", "deck, mode, card", ""], ["reviews", "id", ""], ["days", "day, device", ""], ["stamps", "k", ""], ["marks", "id", ""], ["notes", "deck, card", " AND " + NOTE_IS_PROGRESS]];

export interface Resets {
  reset_at: number;
  reset_prev: number;
}

/** The reset a device knows, from its push or pull. Refuses an app that doesn't know them, on an account that was reset. */
export function knownReset(raw: unknown, at: number): number {
  if (raw === undefined || raw === null) {
    if (at) throw new HttpError(426, "this version of the app is too old to sync: update it (Settings › Check for updates)");
    return 0;
  }
  return int(Number(raw), "reset");
}

/** When a push's rows count as stored. upTo: the reset they belong before, when the device doesn't know it yet; 0: they are new */
export function rowTimes(u: Resets, mine: number, now: number): { now: number; upTo: number } {
  if (mine >= u.reset_at) return { now: Math.max(now, u.reset_at + 1), upTo: 0 };
  // it missed the last two: what it has is from before the first
  const upTo = mine < u.reset_prev ? u.reset_prev : u.reset_at;
  return { now: Math.min(now, upTo), upTo };
}

/** POST /me/reset */
export async function resetProgress(req: Request, env: Env, userId: string): Promise<Response> {
  const b = await readJson<ResetBody>(req, 1000);
  const from = int(b.from, "reset");
  const db = env.DB;
  const u = await db.prepare("SELECT reset_at, reset_prev, nickname FROM users WHERE id = ?").bind(userId).first<Resets & { nickname: string | null }>();
  if (!u) throw new HttpError(401, "account not found");
  if (b.back === true) {
    if (from && from === u.reset_at) {
      if (Date.now() - from > RESET_DAYS * DAY_MS) throw new HttpError(410, "too late, the old progress is deleted after " + RESET_DAYS + " days");
      const day = b.day === undefined ? new Date(from - DAY_MS).toISOString().slice(0, 10) : str(b.day, "day", 10, 10);
      await db.batch([
        db.prepare("UPDATE stamps SET day = MIN(day, was), was = NULL WHERE user_id = ?1 AND was IS NOT NULL AND updated_at > ?2").bind(userId, from),
        // days before the reset, written since: a backup file brought them back, and the account has its own again
        db.prepare(
          `DELETE FROM days WHERE user_id = ?1 AND updated_at > ?2 AND day < ?3
             AND EXISTS (SELECT 1 FROM days o WHERE o.user_id = ?1 AND o.day = days.day AND o.updated_at <= ?2)`,
        ).bind(userId, from, day),
        db.prepare("UPDATE users SET reset_at = reset_prev, reset_prev = 0 WHERE id = ?1 AND reset_at = ?2").bind(userId, from),
      ]);
    }
  } else {
    /* Next and the phone previews share the live database. Until the live API knows resets, one made there would let the
       live app put the old progress back: only the sandbox's test accounts may try it (RESET_NEXT in wrangler.toml) */
    if (env.RESET_NEXT === "test" && (originChannel(req.headers.get("Origin")) ?? "live") !== "live" && !(u.nickname ?? "").startsWith("sandbox-test")) {
      throw new HttpError(403, "here, only a Sandbox test account can be reset until the next release is live");
    }
    await db.prepare("UPDATE users SET reset_prev = reset_at, reset_at = MAX(?3, reset_at + 1) WHERE id = ?1 AND reset_at = ?2").bind(userId, from, Date.now() + SLACK_MS).run();
  }
  const now = await db.prepare("SELECT reset_at FROM users WHERE id = ?").bind(userId).first<{ reset_at: number }>();
  return json({ reset: now?.reset_at ?? 0 } satisfies ResetResult);
}

/** The admin panel's daily job: deletes what a reset hid, once it can't be undone. At most `room` rows a day (D1's free
    plan allows 100,000 written), the rest the day after. */
export async function resetDaily(env: Env, now = Date.now(), room = 10_000): Promise<number> {
  const db = env.DB;
  const due = await db.prepare(
    `SELECT id, reset_at FROM users u WHERE reset_at > 0 AND reset_at < ?1 AND (${OLD.map(([t, , only]) => `EXISTS (SELECT 1 FROM ${t} WHERE user_id = u.id AND updated_at <= u.reset_at${only})`).join(" OR ")}) LIMIT 20`,
  ).bind(now - (RESET_DAYS + 1) * DAY_MS).all<{ id: string; reset_at: number }>();
  let gone = 0;
  for (const u of due.results ?? []) {
    for (const [t, key, only] of OLD) {
      if (gone >= room) break;
      const r = await db.prepare(
        `DELETE FROM ${t} WHERE user_id = ?1 AND (${key}) IN (SELECT ${key} FROM ${t} WHERE user_id = ?1 AND updated_at <= ?2${only} LIMIT ?3)`,
      ).bind(u.id, u.reset_at, room - gone).run();
      gone += r.meta?.changes ?? 0;
    }
    /* what the account stores, counted again: no trigger counts deletes. Never 0: that is an account nobody used, which
       is cleaned up (code.ts) */
    await db.prepare(
      `UPDATE users SET used = MAX(1,
           COALESCE((SELECT SUM(length(deck) + length(mode) + length(card) + length(rec)) FROM cards WHERE user_id = users.id), 0)
         + COALESCE((SELECT SUM(length(deck) + length(card) + length(text)) FROM notes WHERE user_id = users.id), 0)
         + COALESCE((SELECT SUM(length(device) + 30) FROM days WHERE user_id = users.id), 0)
         + COALESCE((SELECT SUM(length(k) + 20) FROM stamps WHERE user_id = users.id), 0)
         + COALESCE((SELECT SUM(length(id) + length(device) + length(deck) + length(mode) + length(card) + 60) FROM reviews WHERE user_id = users.id), 0))
       WHERE id = ?`,
    ).bind(u.id).run();
    await countMarks(db, u.id);
  }
  return gone;
}
