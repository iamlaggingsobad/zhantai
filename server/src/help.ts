/* Help messages (Settings › Help with my account), for someone who can't get into their account: the same form as Send
   feedback (src/feedback.ts), stored in a database of their own (binding HELP, migrations-help/) and read in the admin
   panel's Feedback tab. Sending one never touches an account: getting back in stays the owner's own decision there.
     GET  /help      { pics }: whether pictures can be added right now
     POST /help      the message, its account name and how to answer; → { pics } again
     POST /help/pic  one picture of a message sent in the last hour, by the message's own random id

   No sign-in, so it is careful, like POST /feedback:
   - only from the app's own site or a phone preview of it, HELP_LIMIT requests a minute per IP address, and
     HELP_PER_IP messages a day from one address (ipNet), HELP_PER_DAY from everyone (429, "today" in the reason);
   - pictures: HELP_PICS a message, each a JPEG of at most IMAGE_CHARS, one per request (the free plan gives a request
     10 ms of CPU), HELP_PICS_ALL in all. When that is full, messages still come in without pictures: an older one is
     never pushed out, so nobody can flood away someone's proof;
   - a message that holds a sync code is refused: nobody should send one;
   - nothing here can be read back through this API. No user, device or plain IP address is stored. */

import type { HelpNeed, HelpPicBody, HelpReport, HelpRoom, OkResult } from "../../shared/api";
import { sha256hex } from "./auth";
import { codeState } from "./code";
import { buildOf, scrub } from "./errors";
import { IMAGE_CHARS } from "./feedback";
import { DAY_MS, Env, HttpError, clientIp, int, ipNet, json, originChannel, readJson, str, wipOrigin } from "./http";

export const HELP_PICS = 3;
export const HELP_PICS_ALL = 200;
export const HELP_PER_IP = 3;
export const HELP_PER_DAY = 20;
/** days until it is gone at the latest, deleted by the daily cron: a picture after its message is done, a picture at the latest, the whole message */
export const HELP_DONE_DAYS = 7;
export const HELP_PIC_DAYS = 30;
export const HELP_DAYS = 90;
const PIC_WINDOW = 3_600_000;
const TEXT = 4000;
const FIELD = 120;
const DETAILS = 6000;
const NEEDS: HelpNeed[] = ["code", "google", "gone", "else", ""];
/* a JPEG starts with FF D8 FF, "/9j/" in base64 */
const JPEG_RE = /^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/;

/** true when the text holds something written like a sync code, or 20 characters that are one */
export function holdsCode(s: string): boolean {
  if (/(?:^|[^0-9a-z])(?:[0-9a-z]{4}[-\u2010-\u2015]){4}[0-9a-z]{4}(?![0-9a-z])/i.test(s)) return true;
  return (s.match(/[0-9a-z]{20}/gi) ?? []).some((x) => codeState(x) === "ok") || (s.match(/(?:[0-9a-z]{4} ){4}[0-9a-z]{4}/gi) ?? []).some((x) => codeState(x) === "ok");
}

function helpDb(req: Request, env: Env): D1Database {
  const origin = req.headers.get("Origin");
  const allowed = env.ALLOWED_ORIGINS.split(",").map((s) => s.trim());
  if (!allowed.includes(origin ?? "") && !wipOrigin(origin, env)) throw new HttpError(403, "not from the app");
  if (!env.HELP) throw new HttpError(503, "help messages can’t be taken right now");
  return env.HELP;
}

const room = async (db: D1Database): Promise<boolean> => ((await db.prepare("SELECT count(*) AS n FROM help_pics").first<{ n: number }>())?.n ?? 0) < HELP_PICS_ALL;

export async function helpRoom(req: Request, env: Env): Promise<Response> {
  return json({ pics: await room(helpDb(req, env)) } satisfies HelpRoom);
}

const qidOf = (v: unknown): string => {
  const q = str(v, "id", 40, 8);
  if (!/^[A-Za-z0-9_-]+$/.test(q)) throw new HttpError(400, "invalid id");
  return q;
};
const line = (v: unknown, what: string, max: number): string => {
  const s = str(v, what, max).trim();
  if (!s) throw new HttpError(400, `invalid ${what}`);
  return s;
};

export async function sendHelp(req: Request, env: Env): Promise<Response> {
  const db = helpDb(req, env);
  const body = await readJson<HelpReport>(req, 60_000);
  const qid = qidOf(body.q);
  const need = NEEDS.find((k) => k === body.n);
  if (need === undefined) throw new HttpError(400, "invalid need");
  const who = line(body.w, "account name", FIELD);
  const reach = line(body.r, "way to reach you", FIELD);
  const message = line(body.m, "message", TEXT);
  if ([who, reach, message].some(holdsCode)) throw new HttpError(400, "that looks like a sync code, take it out first");
  const version = str(body.v, "version", 20);
  if (!/^v\d+\.\d+\.\d+$/.test(version)) throw new HttpError(400, "invalid version");
  const build = buildOf(body.l);
  const browser = typeof body.b === "string" ? scrub(body.b.slice(0, 60)) : "";
  const details = typeof body.d === "string" ? scrub(body.d.slice(0, DETAILS * 2)).slice(0, DETAILS) : "";

  /* a message already stored (a retry after a lost answer) answers ok without counting again */
  if (await db.prepare("SELECT 1 FROM help WHERE qid = ?").bind(qid).first()) return json({ pics: await room(db) } satisfies HelpRoom);

  const now = Date.now();
  const day = new Date(now).toISOString().slice(0, 10);
  const ipHash = await sha256hex("zhantai-help:" + day + ":" + ipNet(clientIp(req)));
  const mine = await db.prepare("SELECT n FROM help_senders WHERE day = ? AND ip_hash = ?").bind(day, ipHash).first<{ n: number }>();
  if ((mine?.n ?? 0) >= HELP_PER_IP) throw new HttpError(429, "Three messages have come from your internet connection today. Try again tomorrow.");
  /* one statement claims the place, so requests sent at the same moment can't all get past the counts */
  const claim = await db
    .prepare(
      `INSERT INTO help_senders (day, ip_hash, n) SELECT ?1, ?2, 1 WHERE (SELECT COALESCE(SUM(n), 0) FROM help_senders WHERE day = ?1) < ?4
       ON CONFLICT (day, ip_hash) DO UPDATE SET n = n + 1 WHERE n < ?3 AND (SELECT COALESCE(SUM(n), 0) FROM help_senders WHERE day = ?1) < ?4`,
    )
    .bind(day, ipHash, HELP_PER_IP, HELP_PER_DAY)
    .run();
  if (!claim.meta?.changes) throw new HttpError(429, "Too many messages have come in today. Try again tomorrow.");
  await db.batch([
    db
      .prepare(
        `INSERT INTO help (qid, created, need, who, reach, message, version, build, channel, browser, details)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (qid) DO NOTHING`,
      )
      .bind(qid, now, need, who, reach, message, version, build, originChannel(req.headers.get("Origin")) ?? "live", browser, details),
    db.prepare("DELETE FROM help_senders WHERE day < ?").bind(day),
  ]);
  return json({ pics: await room(db) } satisfies HelpRoom);
}

export async function sendHelpPic(req: Request, env: Env): Promise<Response> {
  const db = helpDb(req, env);
  const body = await readJson<HelpPicBody>(req, IMAGE_CHARS + 1_000);
  const qid = qidOf(body.q);
  const n = int(body.n, "number", 0, HELP_PICS - 1);
  const image = str(body.i, "picture", IMAGE_CHARS);
  if (!JPEG_RE.test(image)) throw new HttpError(400, "invalid picture");
  const h = await db.prepare("SELECT id FROM help WHERE qid = ? AND created > ? AND done_at IS NULL").bind(qid, Date.now() - PIC_WINDOW).first<{ id: number }>();
  if (!h) throw new HttpError(404, "no such message");
  if (await db.prepare("SELECT 1 FROM help_pics WHERE help_id = ? AND n = ?").bind(h.id, n).first()) return json({ ok: true } satisfies OkResult);
  const r = await db
    .prepare("INSERT INTO help_pics (help_id, n, image) SELECT ?1, ?2, ?3 WHERE (SELECT count(*) FROM help_pics) < ?4 ON CONFLICT (help_id, n) DO NOTHING")
    .bind(h.id, n, image, HELP_PICS_ALL)
    .run();
  if (!r.meta?.changes) throw new HttpError(409, "no room for pictures right now");
  return json({ ok: true } satisfies OkResult);
}

/** The daily cron (admin/index.ts): what is due is deleted; the dates the panel shows come from the same numbers.
    It looks a day ahead: what comes due before the next run goes now, so nothing stays longer than promised. */
export async function helpDaily(db: D1Database, now = Date.now()): Promise<void> {
  const next = now + DAY_MS;
  await db.batch([
    db.prepare("DELETE FROM help WHERE created < ?").bind(next - HELP_DAYS * DAY_MS),
    db
      .prepare("DELETE FROM help_pics WHERE help_id NOT IN (SELECT id FROM help WHERE created >= ?1 AND (done_at IS NULL OR done_at >= ?2))")
      .bind(next - HELP_PIC_DAYS * DAY_MS, next - HELP_DONE_DAYS * DAY_MS),
    db.prepare("DELETE FROM help_senders WHERE day < ?").bind(new Date(now).toISOString().slice(0, 10)),
  ]);
}
