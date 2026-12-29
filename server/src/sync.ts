/* Sync: the app pushes what changed on this device, then pulls what changed elsewhere.

   Conflicts are settled per row, inside SQL, so the order requests arrive in never matters:
   - a card: the record with the later answer time (t) wins; on a tie, the one seen more often (s)
   - a note: the later edit wins
   - a day's answer count: each device owns its own row; totals are the sum across devices
   - a stamp: the earliest date wins
   - a review (one answer in the review log): never conflicts, each has its own id (src/reviews.ts)
   These rules can only add. Starting over is a line in time: rows stored up to users.reset_at don't count (src/reset.ts).
   Pushing the same data twice changes nothing, so a retry after a dropped connection is always safe.

   Answer times come from the device's clock. A device whose clock is wrong would win every conflict (or lose every
   one), so each push also sends the device's clock: when it is more than CLOCK_SLACK off the server's, every time in
   the push is moved by that gap. That keeps the real order of answers made offline, as long as the clock was just as
   wrong when they were made. As a last guard, no time is ever stored in the future. The app applies the same fix to
   its own copy (fixTime in src/cloud.ts), so device and server agree. */

import type { CardRec, PulledDay, PullResult, PushBody, PushResult, SyncCard, SyncDay, SyncNote, SyncStamp } from "../../shared/api";
import { checkApp } from "./app-version";
import { buildOf } from "./errors";
import { Env, HttpError, device, int, json, list, obj, originChannel, readJson, str } from "./http";
import { NOTE_IS_PROGRESS, knownReset, noteIsProgress, rowTimes } from "./reset";
import { MODE_RE, REVIEW_ROOM, reviewStatements } from "./reviews";

const MAX_ITEMS = 2000; // per push; the app sends bigger changes in several requests
const PAGE = 2000; // cards per pull page
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const SEEN_EVERY = 3_600_000; // users.seen_at is written at most once an hour
const CLOCK_SLACK = 2 * 60_000; // ordinary drift and network delay stay below this; only a really wrong clock is corrected
/* The quiz modes the app keeps progress for (MODE_RE, in reviews.ts): "c" (the old shared record), and h/p/e
   combinations, "s:" for sentences. */
/* Storage per account, in characters (users.used, kept by triggers in migrations/0002_usage.sql). All six books in every
   mode come to about 5 million, so this leaves room to grow while one account can't fill the database. */
export const USAGE_CAP = 25_000_000;

/** How far the device clock is behind the server's (negative: ahead), or 0 when it is close enough. */
export function clockSkew(deviceClock: number, now: number): number {
  const skew = now - deviceClock;
  return Math.abs(skew) > CLOCK_SLACK ? skew : 0;
}

/** A device time moved onto the server's clock, and never later than now. 0 means "no time" and stays 0. */
export function fixTime(t: number, skew: number, now: number): number {
  if (t <= 0) return t;
  return Math.max(1, Math.min(t + skew, now));
}

/** POST /sync/push  { device, clock, reset, cards, notes, days, stamps, reviews }
      →  { reset, stored, skew, now, skipped, reviews, reviewsFull }
    clock is the device's Date.now() when it sent the push; older apps leave it out. `reviews` in the answer is how
    many reviews were stored (an app that sees no number knows the server doesn't keep the review log yet). */
export async function push(req: Request, env: Env, userId: string): Promise<Response> {
  const b = await readJson<PushBody>(req, 2_000_000);
  checkApp(b.app, env);
  const dev = device(b.device);
  const cards = list(b.cards, "cards"),
    notes = list(b.notes, "notes"),
    days = list(b.days, "days"),
    stamps = list(b.stamps, "stamps"),
    reviews = list(b.reviews, "reviews");
  if (cards.length + notes.length + days.length + stamps.length + reviews.length > MAX_ITEMS) throw new HttpError(413, "too many items in one push");

  // taken before the account is read: a reset that comes in between then covers these rows
  const now = Date.now();
  const used = await env.DB.prepare("SELECT used, reset_at, reset_prev, seen_at, app_version, app_build, (SELECT v FROM flags WHERE k = 'sync_paused') AS paused FROM users WHERE id = ?")
    .bind(userId)
    .first<{ used: number; reset_at: number; reset_prev: number; seen_at: number | null; app_version: string | null; app_build: string | null; paused: string | null }>();
  // the admin's switch for risky database work: pulls still work, nothing is written
  if (used?.paused === "1") throw new HttpError(503, "sync is paused for maintenance, try again later", { "Retry-After": "600" });
  if (used && used.used >= USAGE_CAP) throw new HttpError(413, "this account's online storage is full");

  const at = used?.reset_at ?? 0;
  const mine = knownReset(b.reset, at);
  /* row.now: when these rows count as stored. row.upTo: they are from before a reset this device doesn't know yet, and
     join the old progress up to it, without touching what came after. hidden: the line for a new row, which counts
     again over a reset one whatever its time */
  const row = rowTimes({ reset_at: at, reset_prev: used?.reset_prev ?? 0 }, mine, now);
  const old = row.upTo > 0;
  const hidden = old ? 0 : at;

  const skew = b.clock === undefined ? 0 : clockSkew(int(b.clock, "device clock"), now);
  const db = env.DB;
  const stmts: D1PreparedStatement[] = [];

  const cardSql = db.prepare(
    `INSERT INTO cards (user_id, deck, mode, card, rec, t, s, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
     ON CONFLICT (user_id, deck, mode, card) DO UPDATE
       SET rec = excluded.rec, t = excluded.t, s = excluded.s, updated_at = excluded.updated_at
       WHERE cards.updated_at <= ?9 OR ((?10 = 0 OR cards.updated_at <= ?10) AND (excluded.t > cards.t OR (excluded.t = cards.t AND excluded.s > cards.s)))`,
  );
  for (const raw of cards) {
    const c = obj<SyncCard>(raw, "card");
    const rec = obj<CardRec>(c.rec, "card record");
    if (JSON.stringify(rec).length > 2000) throw new HttpError(400, "card record too large");
    const t0 = int(rec.t, "card time");
    const t = fixTime(t0, skew, now);
    rec.t = t;
    // L is the FSRS "last review" time, the same moment as t; the app only trusts the FSRS state while L === t,
    // so L moves with t (a time on its own is moved like t)
    if (typeof rec.L === "number" && rec.L > 0) rec.L = rec.L === t0 ? t : fixTime(rec.L, skew, now);
    // the due date was worked out on the same wrong clock; it may be in the future, so it is only shifted
    if (skew && typeof rec.d === "number" && rec.d > 0) rec.d = rec.d + skew;
    const recJson = JSON.stringify(rec);
    const s = int(rec.s, "card count", 0, 1_000_000);
    const mode = str(c.mode, "mode", 8);
    if (!MODE_RE.test(mode)) throw new HttpError(400, "invalid mode");
    stmts.push(cardSql.bind(userId, str(c.deck, "deck", 300), mode, str(c.card, "card key", 600), recJson, t, s, row.now, hidden, row.upTo));
  }

  const noteSql = db.prepare(
    `INSERT INTO notes (user_id, deck, card, text, t, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)
     ON CONFLICT (user_id, deck, card) DO UPDATE SET text = excluded.text, t = excluded.t, updated_at = excluded.updated_at
       WHERE notes.updated_at <= ?7 OR ((?8 = 0 OR notes.updated_at <= ?8) AND excluded.t > notes.t)`,
  );
  for (const raw of notes) {
    const n = obj<SyncNote>(raw, "note");
    // a note isn't progress: a reset never touches it
    const prog = noteIsProgress(n.deck, n.card);
    stmts.push(
      noteSql.bind(userId, str(n.deck, "deck", 300), str(n.card, "card key", 600), str(n.text, "note", 4000, 0), fixTime(int(n.t, "note time"), skew, now),
        prog ? row.now : Math.max(now, at + 1), prog ? hidden : 0, prog ? row.upTo : 0),
    );
  }

  // A device's very first sync may carry history it once copied from another device (an old GitHub sync or a
  // save file). Those days are only kept if no other device has reported that day yet, so nothing is counted twice.
  // A day this device already reported is its own, so it is always updated (signing in again resends its history).
  // The days that were turned away come back in `skipped`, so the app can drop its copy of them.
  // Days from before a reset don't count as reported: a backup file can bring them back.
  const daySql = db.prepare(
    `INSERT INTO days (user_id, device, day, n, ok, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)
     ON CONFLICT (user_id, day, device) DO UPDATE SET n = excluded.n, ok = excluded.ok, updated_at = excluded.updated_at`,
  );
  const dayGuardSql = db.prepare(
    `INSERT INTO days (user_id, device, day, n, ok, updated_at)
       SELECT ?1, ?2, ?3, ?4, ?5, ?6
       WHERE NOT EXISTS (SELECT 1 FROM days WHERE user_id = ?1 AND day = ?3 AND device <> ?2 AND updated_at > ?7)
          OR EXISTS (SELECT 1 FROM days WHERE user_id = ?1 AND day = ?3 AND device = ?2)
     ON CONFLICT (user_id, day, device) DO UPDATE SET n = excluded.n, ok = excluded.ok, updated_at = excluded.updated_at`,
  );
  const historyAt = new Map<number, string>(); // statement index → history day it writes
  for (const raw of days) {
    const d = obj<SyncDay>(raw, "day");
    const day = str(d.day, "day", 10, 10);
    if (!DAY_RE.test(day)) throw new HttpError(400, "invalid day");
    const n = int(d.n, "answer count", 0, 100_000);
    const ok = int(d.ok, "right count", 0, n);
    if (d.history === true) {
      historyAt.set(stmts.length, day);
      stmts.push(dayGuardSql.bind(userId, dev, day, n, ok, row.now, hidden));
    } else {
      stmts.push(daySql.bind(userId, dev, day, n, ok, row.now));
    }
  }

  const stampSql = db.prepare(
    `INSERT INTO stamps (user_id, k, day, updated_at) VALUES (?1, ?2, ?3, ?4)
     ON CONFLICT (user_id, k) DO UPDATE SET was = CASE WHEN stamps.updated_at <= ?5 THEN stamps.day ELSE stamps.was END, day = excluded.day, updated_at = excluded.updated_at
       WHERE excluded.day < stamps.day OR stamps.updated_at <= ?5`,
  );
  /* from before a reset: earlier than a hidden stamp's day, it wins as ever; on one earned again since, it is only the
     day to put back */
  const oldStampSql = db.prepare(
    `INSERT INTO stamps (user_id, k, day, updated_at) VALUES (?1, ?2, ?3, ?4)
     ON CONFLICT (user_id, k) DO UPDATE SET was = CASE WHEN stamps.updated_at <= ?5 THEN stamps.was ELSE MIN(COALESCE(stamps.was, excluded.day), excluded.day) END,
       day = CASE WHEN stamps.updated_at <= ?5 THEN MIN(stamps.day, excluded.day) ELSE stamps.day END`,
  );
  for (const raw of stamps) {
    const s = obj<SyncStamp>(raw, "stamp");
    const day = str(s.day, "stamp day", 10, 10);
    if (!DAY_RE.test(day)) throw new HttpError(400, "invalid stamp day");
    stmts.push((old ? oldStampSql : stampSql).bind(userId, str(s.k, "stamp", 100), day, row.now, old ? row.upTo : hidden));
  }

  // the review log, last; checked whole before anything is written. Past REVIEW_ROOM it isn't stored (see reviews.ts).
  const reviewsFull = reviews.length > 0 && !!used && used.used >= USAGE_CAP - REVIEW_ROOM;
  const revStmts = reviewStatements(db, reviews, userId, dev, now, row.now, hidden, (t) => fixTime(t, skew, now));
  const revFrom = stmts.length;
  if (!reviewsFull) stmts.push(...revStmts);

  let stored = 0;
  let storedReviews = 0;
  const skipped: string[] = [];
  for (let i = 0; i < stmts.length; i += 200) {
    const res = await db.batch(stmts.slice(i, i + 200));
    res.forEach((r, j) => {
      const changes = r.meta?.changes ?? 0;
      stored += changes;
      if (i + j >= revFrom) storedReviews += changes;
      const day = historyAt.get(i + j);
      if (day && !changes) skipped.push(day);
    });
  }
  // for the admin panel: when the account last synced, and from which app version and build (at most one write an
  // hour, or when the build changes). The channel comes from the page's address, so older Next apps are told too.
  const app = typeof b.app === "string" && /^v\d+\.\d+\.\d+$/.test(b.app) ? b.app : null;
  const build = buildOf(b.build);
  if (stored && used && (!used.seen_at || now - used.seen_at > SEEN_EVERY || (app && app !== used.app_version) || (build && build !== used.app_build))) {
    await db.prepare("UPDATE users SET seen_at = ?, app_version = COALESCE(?, app_version), app_build = ?, app_channel = ? WHERE id = ?")
      .bind(now, app, build, originChannel(req.headers.get("Origin")), userId).run();
  }
  return json({ reset: at, stored, skew, now, skipped, reviews: storedReviews, reviewsFull } satisfies PushResult);
}

interface CardRow {
  deck: string;
  mode: string;
  card: string;
  rec: string;
  updated_at: number;
}

/** GET /sync/pull?device=…&since=…&reset=…[&after=…]
    Everything changed after `since` and, but for notes, after the account's last reset. Cards come in pages: when `next` is set, call again with after=next. */
export async function pull(url: URL, env: Env, userId: string): Promise<Response> {
  checkApp(url.searchParams.get("app"), env);
  const now = Date.now(); // taken first, so a change that lands while we read is picked up next time
  const dev = device(url.searchParams.get("device"));
  const asked = int(Number(url.searchParams.get("since") ?? "0"), "since");
  const at = (await env.DB.prepare("SELECT reset_at FROM users WHERE id = ?").bind(userId).first<{ reset_at: number }>())?.reset_at ?? 0;
  knownReset(url.searchParams.get("reset"), at);
  const since = Math.max(asked, at);
  const afterRaw = url.searchParams.get("after");
  const db = env.DB;

  let rows: CardRow[];
  if (afterRaw) {
    let a: [number, string, string, string];
    try {
      a = JSON.parse(afterRaw);
    } catch {
      throw new HttpError(400, "invalid page cursor");
    }
    if (!Array.isArray(a) || a.length !== 4) throw new HttpError(400, "invalid page cursor");
    rows = (
      await db
        .prepare(
          `SELECT deck, mode, card, rec, updated_at FROM cards
           WHERE user_id = ?1 AND updated_at > ?2 AND (updated_at, deck, mode, card) > (?3, ?4, ?5, ?6)
           ORDER BY updated_at, deck, mode, card LIMIT ?7`,
        )
        .bind(userId, since, int(a[0], "cursor"), str(a[1], "cursor", 300), str(a[2], "cursor", 8), str(a[3], "cursor", 600), PAGE + 1)
        .all<CardRow>()
    ).results;
  } else {
    rows = (
      await db
        .prepare(
          `SELECT deck, mode, card, rec, updated_at FROM cards WHERE user_id = ?1 AND updated_at > ?2
           ORDER BY updated_at, deck, mode, card LIMIT ?3`,
        )
        .bind(userId, since, PAGE + 1)
        .all<CardRow>()
    ).results;
  }
  const more = rows.length > PAGE;
  if (more) rows = rows.slice(0, PAGE);
  const last = rows[rows.length - 1];
  const out: PullResult = {
    now,
    reset: at,
    cards: rows.map((r) => ({ deck: r.deck, mode: r.mode, card: r.card, rec: JSON.parse(r.rec) })),
    next: more && last ? JSON.stringify([last.updated_at, last.deck, last.mode, last.card]) : null,
  };

  // The small tables come with the first page only.
  if (!afterRaw) {
    const [notes, days, stamps] = await db.batch([
      db.prepare(`SELECT deck, card, text, t FROM notes WHERE user_id = ?1 AND updated_at > ?2 AND (updated_at > ?3 OR NOT ${NOTE_IS_PROGRESS})`).bind(userId, asked, at),
      // For each day that changed, the answers from every *other* device (this device knows its own).
      db
        .prepare(
          `SELECT day, SUM(n) AS n, SUM(ok) AS ok FROM days
           WHERE user_id = ?1 AND device <> ?2 AND updated_at > ?4 AND day IN (SELECT day FROM days WHERE user_id = ?1 AND updated_at > ?3)
           GROUP BY day`,
        )
        .bind(userId, dev, since, at),
      db.prepare("SELECT k, day FROM stamps WHERE user_id = ?1 AND updated_at > ?2").bind(userId, since),
    ]);
    out.notes = notes.results as SyncNote[];
    out.days = days.results as PulledDay[];
    out.stamps = stamps.results as SyncStamp[];
  }
  return json(out);
}
