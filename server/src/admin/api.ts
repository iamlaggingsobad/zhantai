/* The admin panel's JSON API: what it shows, and what it can do. Every action writes a row to admin_log first, in the
   same batch as the change, so nothing happens without a record. Card contents and notes are never shown, only counts;
   sync codes can't be shown (only their hash is stored), only replaced. */

import { b64urlEncode, hasGoogle } from "../auth";
import { INVITE_DAYS, inviteHash } from "../books";
import { codeHash, fmtCode, newCode } from "../code";
import { HELP_DONE_DAYS, HELP_PIC_DAYS, helpDaily } from "../help";
import { DAY_MS, Env, HttpError, json, readJson } from "../http";
import { resetDaily } from "../reset";

/** Accounts the admin deleted are wiped for good this many days later (the daily cron); until then it can be undone. */
export const DELETE_GRACE_DAYS = 7;
/** Junk: sync code accounts with no Google, made over JUNK_DAYS ago, that stored nothing or haven't synced in JUNK_IDLE_DAYS. */
export const JUNK_DAYS = 30;
export const JUNK_IDLE_DAYS = 180;
/** D1 free plan, for the usage bar: one database may hold 500 MB (5 GB is all of the account's together) */
export const D1_FREE_BYTES = 500_000_000;

const TABLES = ["cards", "notes", "days", "stamps", "reviews", "sessions"];
const dayStr = (t: number) => new Date(t).toISOString().slice(0, 10);
const ID_RE = /^[0-9a-f-]{36}$/;

/** "f***@gmail.com": enough to tell accounts apart without showing the address. */
export const maskEmail = (e: string | null): string | null => {
  if (!e) return null;
  const at = e.indexOf("@");
  return at < 1 ? "***" : e[0] + "***" + e.slice(at);
};

const log = (env: Env, admin: string, action: string, userId: string | null, detail: string | null = null) =>
  env.DB.prepare("INSERT INTO admin_log (at, admin, action, user_id, detail) VALUES (?, ?, ?, ?, ?)").bind(Date.now(), admin, action, userId, detail);

interface Row {
  id: string;
  google_sub: string;
  email: string | null;
  name: string | null;
  nickname: string | null;
  code_hash: string | null;
  code_at: number | null;
  created_at: number;
  used: number;
  seen_at: number | null;
  app_version: string | null;
  app_build: string | null;
  app_channel: string | null;
  blocked_at: number | null;
  deleted_at: number | null;
  books_at: number | null;
  last_used: number | null;
  sessions: number;
  cards: number;
}

const USER_SQL = `SELECT u.id, u.google_sub, u.email, u.name, u.nickname, u.code_hash, u.code_at, u.created_at, u.used, u.seen_at,
    u.app_version, u.app_build, u.app_channel, u.blocked_at, u.deleted_at, u.books_at,
    (SELECT MAX(last_used) FROM sessions WHERE user_id = u.id) AS last_used,
    (SELECT COUNT(*) FROM sessions WHERE user_id = u.id) AS sessions,
    (SELECT COUNT(*) FROM cards WHERE user_id = u.id) AS cards
  FROM users u`;

const userOut = (r: Row) => ({
  id: r.id,
  nickname: r.nickname,
  name: r.name,
  email: maskEmail(r.email),
  google: hasGoogle(r),
  code: !!r.code_hash,
  codeAt: r.code_at,
  created: r.created_at,
  seen: Math.max(r.seen_at ?? 0, r.last_used ?? 0) || null,
  synced: r.seen_at,
  app: r.app_build ?? r.app_version,
  channel: r.app_channel,
  used: r.used,
  cards: r.cards,
  sessions: r.sessions,
  blocked: r.blocked_at,
  deleted: r.deleted_at,
  books: r.books_at,
});

async function getUser(env: Env, id: string): Promise<Row> {
  if (!ID_RE.test(id)) throw new HttpError(400, "invalid account id");
  const r = await env.DB.prepare(`${USER_SQL} WHERE u.id = ?`).bind(id).first<Row>();
  if (!r) throw new HttpError(404, "no such account");
  return r;
}

/* ---------------- views (read only) ---------------- */

/* rows sent before errors had a channel (NULL) count as live: that's where they were reported until then */
const LIVE_ERR = "COALESCE(channel, 'live') = 'live'";
const CHANNELS = ["live", "next", "wip", "dev"];

export async function overview(env: Env): Promise<Response> {
  const now = Date.now();
  const week = dayStr(now - 6 * DAY_MS);
  const counts = await env.DB.prepare(
    `SELECT COUNT(*) AS users,
       SUM(google_sub NOT LIKE 'code:%') AS google,
       SUM(code_hash IS NOT NULL) AS code,
       SUM(blocked_at IS NOT NULL) AS blocked,
       SUM(deleted_at IS NOT NULL) AS deleted,
       SUM(used) AS used
     FROM users`,
  ).first<Record<string, number | null>>();
  const active = await env.DB.prepare("SELECT COUNT(DISTINCT user_id) AS n FROM days WHERE day >= ?").bind(week).first<{ n: number }>();
  // the live app's errors; the Next site's and phone previews' are counted apart, so testing doesn't look like an outage
  const errors = await env.DB.prepare(
    `SELECT SUM(${LIVE_ERR}) AS n, COALESCE(SUM(CASE WHEN ${LIVE_ERR} THEN count END), 0) AS times, SUM(NOT ${LIVE_ERR}) AS preview
     FROM errors WHERE last_seen >= ?`,
  ).bind(now - 7 * DAY_MS).first<{ n: number | null; times: number; preview: number | null }>();
  const fails = await env.DB.prepare("SELECT COALESCE(SUM(n), 0) AS n FROM api_fails WHERE day >= ?").bind(week).first<{ n: number }>();
  const paused = await env.DB.prepare("SELECT v FROM flags WHERE k = 'sync_paused'").all<{ v: string }>();
  const size = (paused.meta as { size_after?: number } | undefined)?.size_after ?? null;
  return json({
    users: counts?.users ?? 0,
    google: counts?.google ?? 0,
    code: counts?.code ?? 0,
    blocked: counts?.blocked ?? 0,
    deleted: counts?.deleted ?? 0,
    activeWeek: active?.n ?? 0,
    errorsWeek: errors?.n ?? 0,
    errorTimesWeek: errors?.times ?? 0,
    previewErrorsWeek: errors?.preview ?? 0,
    failsWeek: fails?.n ?? 0,
    syncPaused: paused.results?.[0]?.v === "1",
    dbBytes: size,
    dbFreeBytes: D1_FREE_BYTES,
    storedChars: counts?.used ?? 0,
  });
}

export async function users(url: URL, env: Env): Promise<Response> {
  const q = (url.searchParams.get("q") ?? "").trim().slice(0, 60);
  const like = `%${q.replace(/[%_\\]/g, (c) => "\\" + c)}%`;
  const rows = q
    ? await env.DB.prepare(`${USER_SQL} WHERE u.nickname LIKE ?1 ESCAPE '\\' OR u.name LIKE ?1 ESCAPE '\\' OR u.email LIKE ?1 ESCAPE '\\' OR u.id = ?2 ORDER BY u.created_at DESC LIMIT 200`).bind(like, q).all<Row>()
    : await env.DB.prepare(`${USER_SQL} ORDER BY u.created_at DESC LIMIT 200`).all<Row>();
  return json({ users: (rows.results ?? []).map(userOut) });
}

/** ?channel=live|next|wip|dev filters; anything else is all of them. counts: rows per channel, for the filter. */
export async function errors(url: URL, env: Env): Promise<Response> {
  const c = url.searchParams.get("channel") ?? "";
  const cols = "version, build, COALESCE(channel, 'live') AS channel, kind, message, source, stack, browser, count, first_seen, last_seen";
  const r = CHANNELS.includes(c)
    ? await env.DB.prepare(`SELECT ${cols} FROM errors WHERE COALESCE(channel, 'live') = ? ORDER BY last_seen DESC LIMIT 50`).bind(c).all()
    : await env.DB.prepare(`SELECT ${cols} FROM errors ORDER BY last_seen DESC LIMIT 50`).all();
  const counts = await env.DB.prepare("SELECT COALESCE(channel, 'live') AS channel, COUNT(*) AS n FROM errors GROUP BY 1").all<{ channel: string; n: number }>();
  return json({ errors: r.results ?? [], counts: Object.fromEntries((counts.results ?? []).map((x) => [x.channel, x.n])) });
}

export async function fails(env: Env): Promise<Response> {
  const r = await env.DB.prepare("SELECT day, route, status, n FROM api_fails WHERE day >= ? ORDER BY day DESC, n DESC").bind(dayStr(Date.now() - 13 * DAY_MS)).all();
  return json({ fails: r.results ?? [] });
}

export async function usage(env: Env): Promise<Response> {
  const now = Date.now();
  const since = dayStr(now - 29 * DAY_MS);
  const perDay = await env.DB.prepare("SELECT day, SUM(n) AS answers, COUNT(DISTINCT user_id) AS users FROM days WHERE day >= ? GROUP BY day ORDER BY day").bind(since).all();
  const books = await env.DB.prepare("SELECT deck, COUNT(DISTINCT user_id) AS users, COUNT(*) AS cards FROM cards GROUP BY deck ORDER BY users DESC, cards DESC LIMIT 20").all();
  const signups = await env.DB.prepare(
    `SELECT date(created_at / 1000, 'unixepoch') AS day, SUM(google_sub LIKE 'code:%') AS code, SUM(google_sub NOT LIKE 'code:%') AS google
     FROM users WHERE created_at >= ? GROUP BY day ORDER BY day`,
  ).bind(now - 29 * DAY_MS).all();
  const versions = await env.DB.prepare("SELECT COALESCE(app_version, '?') AS app, COALESCE(app_channel, 'live') AS channel, COUNT(*) AS users FROM users WHERE deleted_at IS NULL GROUP BY app, channel ORDER BY users DESC").all();
  return json({ perDay: perDay.results ?? [], books: books.results ?? [], signups: signups.results ?? [], versions: versions.results ?? [] });
}

export async function junk(env: Env): Promise<Response> {
  const now = Date.now();
  const r = await env.DB.prepare(
    `${USER_SQL} WHERE u.google_sub LIKE 'code:%' AND u.deleted_at IS NULL AND u.books_at IS NULL AND u.created_at < ?
       AND (u.used = 0 OR MAX(COALESCE(u.seen_at, 0), COALESCE((SELECT MAX(last_used) FROM sessions WHERE user_id = u.id), 0), u.created_at) < ?) ORDER BY u.created_at LIMIT 200`,
  ).bind(now - JUNK_DAYS * DAY_MS, now - JUNK_IDLE_DAYS * DAY_MS).all<Row>();
  return json({ users: (r.results ?? []).map(userOut) });
}

export async function auditLog(env: Env): Promise<Response> {
  const r = await env.DB.prepare("SELECT at, admin, action, user_id, detail FROM admin_log ORDER BY at DESC LIMIT 200").all();
  return json({ log: r.results ?? [] });
}

/* ---------------- looking closer (logged) ---------------- */

export async function showEmail(env: Env, admin: string, id: string): Promise<Response> {
  const u = await getUser(env, id);
  await log(env, admin, "show-email", id).run();
  return json({ email: u.email });
}

/** What only the owner would know, to check that someone asking to get back into an account (lost sync code, no
    device still signed in) is its owner before making them a new code: their books, how much progress, when they
    practised, their devices. Card contents and notes stay hidden. Logged, like the email. */
export async function recovery(env: Env, admin: string, id: string): Promise<Response> {
  const u = await getUser(env, id);
  const [books, days, stamps, devices] = await Promise.all([
    env.DB.prepare("SELECT deck, COUNT(*) AS cards, MAX(updated_at) AS last FROM cards WHERE user_id = ? GROUP BY deck ORDER BY deck").bind(id).all(),
    env.DB.prepare("SELECT MIN(day) AS first, MAX(day) AS last, COUNT(DISTINCT day) AS days, COALESCE(SUM(n), 0) AS answers FROM days WHERE user_id = ?").bind(id).first(),
    env.DB.prepare("SELECT COUNT(*) AS n FROM stamps WHERE user_id = ?").bind(id).first<{ n: number }>(),
    env.DB.prepare("SELECT device, via, created_at, last_used FROM sessions WHERE user_id = ? ORDER BY last_used DESC LIMIT 20").bind(id).all(),
  ]);
  await log(env, admin, "recovery-view", id).run();
  return json({
    user: userOut(u),
    codeAt: u.code_at,
    books: books.results ?? [],
    practice: days ?? null,
    stamps: stamps?.n ?? 0,
    devices: devices.results ?? [],
  });
}

/** Everything stored for one account, as JSON (for a "send me my data" request). Not a backup file the app can open:
    the app's backups hold the books' cards too, which the server never has. */
export async function exportUser(env: Env, admin: string, id: string): Promise<Response> {
  const u = await getUser(env, id);
  const [cards, notes, days, stamps, reviews] = await Promise.all(
    ["SELECT deck, mode, card, rec, updated_at FROM cards", "SELECT deck, card, text, t, updated_at FROM notes", "SELECT device, day, n, ok FROM days", "SELECT k, day FROM stamps",
      "SELECT id, device, deck, mode, card, t, g, ms, el, iv, x FROM reviews"].map((sql) => env.DB.prepare(`${sql} WHERE user_id = ?`).bind(id).all()),
  );
  let request: unknown = null;
  let marks: unknown[] = [];
  try {
    const m = await env.DB.prepare("SELECT id, page, k, data, t, p, updated_at FROM marks WHERE user_id = ? AND gone = 0").bind(id).all<{ data: string }>();
    marks = m.results.map((r) => ({ ...r, data: JSON.parse(r.data) }));
  } catch (e) {
    if (!noTable(e)) throw e;
  }
  try {
    request = await env.DB.prepare("SELECT name, note, status, created_at, decided_at FROM access_requests WHERE user_id = ?").bind(id).first();
  } catch (e) {
    if (!noTable(e)) throw e;
  }
  await log(env, admin, "export", id).run();
  const body = {
    exported: new Date().toISOString(),
    account: { id: u.id, nickname: u.nickname, name: u.name, email: u.email, created: new Date(u.created_at).toISOString(), google: hasGoogle(u), code: !!u.code_hash },
    cards: (cards.results as { rec: string }[]).map((c) => ({ ...c, rec: JSON.parse(c.rec) })),
    notes: notes.results,
    days: days.results,
    stamps: stamps.results,
    reviews: reviews.results,
    marks,
    accessRequest: request,
  };
  return new Response(JSON.stringify(body, null, 1), {
    headers: { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": `attachment; filename="zhantai-account-${id.slice(0, 8)}.json"`, "Cache-Control": "no-store" },
  });
}

/* ---------------- requests for full access (../books.ts) ---------------- */

/* The panel may run before the access_requests migration is applied (or beside an API that doesn't know it): then
   there are simply no requests, and nothing else in the panel breaks. */
const noTable = (e: unknown) => /no such table/i.test(String((e as Error)?.message ?? e));

/** waiting requests, oldest first; their name and note are the user's own words, so the page shows them as text only */
export async function requests(env: Env): Promise<Response> {
  try {
    const r = await env.DB.prepare(
      `SELECT r.user_id, r.name, r.note, r.created_at, r.asks, u.email, u.nickname, u.google_sub
         FROM access_requests r JOIN users u ON u.id = r.user_id
        WHERE r.status = 'open' AND u.deleted_at IS NULL AND u.books_at IS NULL ORDER BY r.created_at LIMIT 100`,
    ).all<{ user_id: string; name: string; note: string | null; created_at: number; asks: number; email: string | null; nickname: string | null; google_sub: string }>();
    const list = (r.results ?? []).map((x) => ({
      id: x.user_id,
      name: x.name,
      note: x.note,
      created: x.created_at,
      asks: x.asks,
      email: maskEmail(x.email),
      nickname: x.nickname,
      google: !x.google_sub.startsWith("code:"),
    }));
    return json({ requests: list, open: list.length });
  } catch (e) {
    if (noTable(e)) return json({ requests: [], open: 0 });
    throw e;
  }
}

/** POST /api/requests/:id/approve | decline. Approve uses the books allowlist (users.books_at), like books-on. */
export async function requestAction(env: Env, admin: string, id: string, what: string): Promise<Response> {
  if (what !== "approve" && what !== "decline") throw new HttpError(404, "no such action");
  const u = await getUser(env, id);
  if (u.deleted_at) throw new HttpError(409, "account is deleted");
  const open = await env.DB.prepare("SELECT 1 FROM access_requests WHERE user_id = ? AND status = 'open'").bind(id).first();
  if (!open) throw new HttpError(409, "no waiting request for this account");
  const now = Date.now();
  const db = env.DB;
  await db.batch([
    log(env, admin, "request-" + what, id),
    db.prepare("UPDATE access_requests SET status = ?, decided_at = ? WHERE user_id = ? AND status = 'open'").bind(what === "approve" ? "approved" : "declined", now, id),
    ...(what === "approve" ? [db.prepare("UPDATE users SET books_at = ? WHERE id = ? AND books_at IS NULL").bind(now, id)] : []),
  ]);
  return json({ ok: true });
}

/* ---------------- actions ---------------- */

/** POST /api/books-invite  →  { link, days }: lets the one account that opens it first read the book pages */
export async function bookInvite(env: Env & { APP_URL?: string }, admin: string): Promise<Response> {
  if (!env.APP_URL) throw new HttpError(403, "APP_URL is not set");
  const code = b64urlEncode(crypto.getRandomValues(new Uint8Array(18)));
  const now = Date.now();
  await env.DB.batch([
    log(env, admin, "books-invite", null),
    env.DB.prepare("DELETE FROM book_invites WHERE used_by IS NULL AND expires_at < ?").bind(now),
    env.DB.prepare("INSERT INTO book_invites (hash, made_at, expires_at) VALUES (?, ?, ?)").bind(await inviteHash(code), now, now + INVITE_DAYS * DAY_MS),
  ]);
  return json({ link: `${env.APP_URL.replace(/\/$/, "")}/#books=${code}`, days: INVITE_DAYS });
}

export async function action(req: Request, env: Env & { APP_URL?: string }, admin: string, id: string, what: string): Promise<Response> {
  const u = await getUser(env, id);
  const db = env.DB;
  const now = Date.now();
  const killAll = db.prepare("DELETE FROM sessions WHERE user_id = ?").bind(id);
  switch (what) {
    case "reset-code": {
      if (u.deleted_at) throw new HttpError(409, "account is deleted, undo that first");
      const code = newCode();
      await db.batch([
        log(env, admin, "reset-code", id, u.code_hash ? "replaced" : "added"),
        db.prepare("UPDATE users SET code_hash = ?, code_at = ? WHERE id = ?").bind(await codeHash(code), now, id),
        db.prepare("DELETE FROM sessions WHERE user_id = ? AND via = 'code'").bind(id),
      ]);
      return json({ code: fmtCode(code), link: env.APP_URL ? `${env.APP_URL.replace(/\/+$/, "")}/#code=${fmtCode(code)}` : null });
    }
    case "unlink-google": {
      if (!hasGoogle(u)) throw new HttpError(409, "no Google account linked");
      if (!u.code_hash) throw new HttpError(409, "make a sync code first, or the account can't be reached any more");
      await db.batch([
        log(env, admin, "unlink-google", id, u.email),
        db.prepare("UPDATE users SET google_sub = 'code:' || id, email = NULL, name = NULL WHERE id = ?").bind(id),
        db.prepare("DELETE FROM sessions WHERE user_id = ? AND (via IS NULL OR via = 'google')").bind(id),
      ]);
      return json({ ok: true });
    }
    case "delete":
      if (u.deleted_at) return json({ ok: true });
      await db.batch([log(env, admin, "delete", id, u.nickname ?? u.email), db.prepare("UPDATE users SET deleted_at = ? WHERE id = ?").bind(now, id), killAll]);
      return json({ ok: true, wipeAt: now + DELETE_GRACE_DAYS * DAY_MS });
    case "undelete":
      await db.batch([log(env, admin, "undelete", id), db.prepare("UPDATE users SET deleted_at = NULL WHERE id = ?").bind(id)]);
      return json({ ok: true });
    case "block": {
      const body = await readJson<{ reason: string }>(req, 2_000);
      const reason = typeof body.reason === "string" ? body.reason.slice(0, 200) : null;
      await db.batch([log(env, admin, "block", id, reason), db.prepare("UPDATE users SET blocked_at = ? WHERE id = ?").bind(now, id), killAll]);
      return json({ ok: true });
    }
    case "unblock":
      await db.batch([log(env, admin, "unblock", id), db.prepare("UPDATE users SET blocked_at = NULL WHERE id = ?").bind(id)]);
      return json({ ok: true });
    case "books-on":
    case "books-off":
      await db.batch([log(env, admin, what, id), db.prepare("UPDATE users SET books_at = ? WHERE id = ?").bind(what === "books-on" ? now : null, id)]);
      /* allowed by hand: a waiting request is answered too */
      if (what === "books-on") {
        try {
          await db.prepare("UPDATE access_requests SET status = 'approved', decided_at = ? WHERE user_id = ? AND status = 'open'").bind(now, id).run();
        } catch (e) {
          if (!noTable(e)) throw e;
        }
      }
      return json({ ok: true });
    case "signout":
      await db.batch([log(env, admin, "signout", id, `${u.sessions} sessions`), killAll]);
      return json({ ok: true });
    default:
      throw new HttpError(404, "no such action");
  }
}

/** POST /api/junk/remove { ids }: deletes (undoably, like "delete") the junk accounts picked in the panel. */
export async function removeJunk(req: Request, env: Env, admin: string): Promise<Response> {
  const body = await readJson<{ ids: string[] }>(req, 20_000);
  const picked = Array.isArray(body.ids) ? body.ids.filter((x): x is string => typeof x === "string" && ID_RE.test(x)).slice(0, 200) : [];
  if (!picked.length) throw new HttpError(400, "no accounts picked");
  // only accounts that still are junk now: no Google, not deleted already (one may have linked Google since the list)
  // (the ids as one JSON value: a statement takes at most 100 bound values)
  const q = await env.DB.prepare("SELECT id FROM users WHERE google_sub LIKE 'code:%' AND deleted_at IS NULL AND id IN (SELECT value FROM json_each(?))")
    .bind(JSON.stringify(picked))
    .all<{ id: string }>();
  const ids = (q.results ?? []).map((r) => r.id);
  if (!ids.length) return json({ ok: true, n: 0 });
  const now = Date.now();
  const stmts = ids.flatMap((id) => [
    log(env, admin, "delete", id, "junk cleanup"),
    env.DB.prepare("UPDATE users SET deleted_at = ? WHERE id = ? AND google_sub LIKE 'code:%' AND deleted_at IS NULL").bind(now, id),
    env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(id),
  ]);
  await env.DB.batch(stmts);
  return json({ ok: true, n: ids.length });
}

/** POST /api/flags { syncPaused } */
export async function setFlags(req: Request, env: Env, admin: string): Promise<Response> {
  const body = await readJson<{ syncPaused: boolean }>(req, 1_000);
  if (typeof body.syncPaused !== "boolean") throw new HttpError(400, "invalid syncPaused");
  await env.DB.batch([
    log(env, admin, body.syncPaused ? "pause-sync" : "resume-sync", null),
    body.syncPaused
      ? env.DB.prepare("INSERT INTO flags (k, v) VALUES ('sync_paused', '1') ON CONFLICT (k) DO UPDATE SET v = '1'")
      : env.DB.prepare("DELETE FROM flags WHERE k = 'sync_paused'"),
  ]);
  return json({ ok: true });
}

/* ---------------- daily cron ---------------- */

/** Wipes accounts deleted over DELETE_GRACE_DAYS ago, drops old failure counts, and help messages and pictures that are due. */
export async function daily(env: Env, now = Date.now()): Promise<number> {
  try {
    const due = await env.DB.prepare("SELECT id FROM users WHERE deleted_at IS NOT NULL AND deleted_at < ? LIMIT 50").bind(now - DELETE_GRACE_DAYS * DAY_MS).all<{ id: string }>();
    const ids = (due.results ?? []).map((r) => r.id);
    for (const id of ids) {
      await env.DB.batch([
        ...TABLES.map((t) => env.DB.prepare(`DELETE FROM ${t} WHERE user_id = ?`).bind(id)),
        env.DB.prepare("UPDATE book_invites SET used_by = 'deleted' WHERE used_by = ?").bind(id),
        env.DB.prepare("DELETE FROM users WHERE id = ? AND deleted_at IS NOT NULL").bind(id),
        log(env, "cron", "wipe", id),
      ]);
      /* apart, so a database without these two's migrations still wipes the rest */
      for (const t of ["access_requests", "marks"]) {
        try {
          await env.DB.prepare(`DELETE FROM ${t} WHERE user_id = ?`).bind(id).run();
        } catch (e) {
          if (!noTable(e)) throw e;
        }
      }
    }
    await env.DB.prepare("DELETE FROM api_fails WHERE day < ?").bind(dayStr(now - 30 * DAY_MS)).run();
    await resetDaily(env, now);
    return ids.length;
  } finally {
    /* whatever goes wrong above, pictures are still deleted on time */
    if (env.HELP) await helpDaily(env.HELP, now);
  }
}

/** GET /api/feedback?open=1: the newest 100 messages, open ones first, from Settings › Send feedback (server/src/feedback.ts), without
    their screenshots (one each, from /api/feedback/:id/image). open=1: only those not marked handled. */
export async function feedback(url: URL, env: Env): Promise<Response> {
  const open = url.searchParams.get("open") === "1";
  const r = await env.DB.prepare(
    `SELECT id, created, kind, message, version, build, channel, browser, details, image IS NOT NULL AS has_image, done
       FROM feedback ${open ? "WHERE done = 0" : ""} ORDER BY done, id DESC LIMIT 100`,
  ).all();
  const n = await env.DB.prepare("SELECT count(*) AS total, coalesce(sum(done = 0), 0) AS open FROM feedback").first<{ total: number; open: number }>();
  return json({ feedback: r.results ?? [], total: n?.total ?? 0, open: n?.open ?? 0 });
}

/** GET /api/feedback/:id/image: the screenshot as an image (checked to be JPEG, PNG or WebP when it was sent) */
export async function feedbackImage(env: Env, id: string): Promise<Response> {
  const row = await env.DB.prepare("SELECT image FROM feedback WHERE id = ?").bind(Number(id)).first<{ image: string | null }>();
  const m = row?.image ? /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(row.image) : null;
  if (!m) throw new HttpError(404, "no screenshot");
  const bytes = Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0));
  return new Response(bytes, { headers: { "Content-Type": m[1], "Content-Disposition": `inline; filename="feedback-${Number(id)}"` } });
}

/** POST /api/feedback/:id/done { done }: mark a message handled, or not; DELETE: POST /api/feedback/:id/delete */
export async function feedbackAction(req: Request, env: Env, admin: string, id: string, what: string): Promise<Response> {
  const n = Number(id);
  if (!Number.isInteger(n) || n < 1) throw new HttpError(400, "invalid id");
  const row = await env.DB.prepare("SELECT id FROM feedback WHERE id = ?").bind(n).first();
  if (!row) throw new HttpError(404, "no such feedback");
  if (what === "done" || what === "reopen") {
    await env.DB.batch([log(env, admin, "feedback " + what, null, "#" + n), env.DB.prepare("UPDATE feedback SET done = ? WHERE id = ?").bind(what === "done" ? 1 : 0, n)]);
  } else if (what === "delete") {
    await env.DB.batch([log(env, admin, "feedback delete", null, "#" + n), env.DB.prepare("DELETE FROM feedback WHERE id = ?").bind(n)]);
  } else {
    throw new HttpError(404, "not found");
  }
  return json({ ok: true });
}

/* ---------------- help with an account (../help.ts) ---------------- */

/** GET /api/help: the newest 100 messages, open ones first, without their pictures (each from /api/help/:id/pic/:n), and
    when those are deleted. Without the HELP database (not set up yet) there are none. */
export async function help(env: Env): Promise<Response> {
  if (!env.HELP) return json({ help: [], open: 0 });
  const r = await env.HELP.prepare(
    `SELECT id, created, need, who, reach, message, version, build, channel, browser, details, done_at,
       (SELECT group_concat(n) FROM help_pics WHERE help_id = help.id) AS pics
       FROM help ORDER BY done_at IS NOT NULL, id DESC LIMIT 100`,
  ).all<{ created: number; done_at: number | null; pics: string | null }>();
  const n = await env.HELP.prepare("SELECT count(*) AS n FROM help WHERE done_at IS NULL").first<{ n: number }>();
  const list = (r.results ?? []).map((x) => ({
    ...x,
    pics: (x.pics ?? "").split(",").filter(Boolean).map(Number).sort(),
    picsGo: Math.min(x.created + HELP_PIC_DAYS * DAY_MS, x.done_at ? x.done_at + HELP_DONE_DAYS * DAY_MS : Infinity),
  }));
  return json({ help: list, open: n?.n ?? 0, doneDays: HELP_DONE_DAYS });
}

/** GET /api/help/:id/pic/:n: one picture (checked to be a JPEG when it was sent) */
export async function helpPic(env: Env, id: string, n: string): Promise<Response> {
  const row = await env.HELP?.prepare("SELECT image FROM help_pics WHERE help_id = ? AND n = ?").bind(Number(id), Number(n)).first<{ image: string }>();
  const m = row ? /^data:image\/jpeg;base64,(.+)$/.exec(row.image) : null;
  if (!m) throw new HttpError(404, "no such picture");
  return new Response(Uint8Array.from(atob(m[1]), (c) => c.charCodeAt(0)), {
    headers: { "Content-Type": "image/jpeg", "Content-Disposition": `inline; filename="help-${Number(id)}-${Number(n) + 1}.jpg"` },
  });
}

/** POST /api/help/:id/done | reopen | delete. Never touches an account. The log is in the other database, so it is
    written first, not in one batch with the change. */
export async function helpAction(env: Env, admin: string, id: string, what: string): Promise<Response> {
  const n = Number(id);
  if (!["done", "reopen", "delete"].includes(what)) throw new HttpError(404, "not found");
  const row = await env.HELP?.prepare("SELECT id FROM help WHERE id = ?").bind(n).first();
  if (!env.HELP || !row) throw new HttpError(404, "no such message");
  await log(env, admin, "help " + what, null, "#" + n).run();
  if (what === "delete") {
    await env.HELP.batch([env.HELP.prepare("DELETE FROM help_pics WHERE help_id = ?").bind(n), env.HELP.prepare("DELETE FROM help WHERE id = ?").bind(n)]);
  } else {
    await env.HELP.prepare("UPDATE help SET done_at = ? WHERE id = ?").bind(what === "done" ? Date.now() : null, n).run();
  }
  return json({ ok: true });
}
