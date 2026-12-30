/* Marks and notes on the book pages: marker, handwriting, notes and text boxes (migrations/0014_marks.sql). A layer of its
   own: the pages themselves are never touched, and nothing of the book is in here. Losing access to the books changes
   nothing here either, so the marks are there again when the books are.

   Two devices may change the same mark before they hear of each other. Each sends what it had last seen from here (bt, bp),
   which tells what it changed itself, and:
   - its place, size and colour: the later change wins;
   - its text: the later one stays, and the other becomes a note just under it, so no text is ever lost;
   - handwriting: strokes erased on either are erased;
   - a mark deleted here that was changed elsewhere, unseen, stays.
   The note for the other text has an id made of the mark's and of what it says: sent twice, it is still one note.
   Sending the same marks again changes nothing, as in sync.ts, and a reset hides them the same way (reset.ts). */

import type { BookMark, MarkData, MarkKind, MarkLimits, MarkLook, MarksPushBody, MarksPushResult, MarksResult, SyncMark } from "../../shared/api";
import { checkApp } from "./app-version";
import { Env, HttpError, device, int, json, list, obj, readJson, str } from "./http";
import { knownReset, rowTimes } from "./reset";
import { clockSkew, fixTime } from "./sync";

/** For one account. About 3,000 handwritten characters and 5,000 marks and notes come to 2 or 3 million */
export const MARK_LIMITS: MarkLimits = { marks: 20_000, size: 10_000_000, note: 2000, box: 500 };
const ROOM = 80; // a row's other columns
const MAX_ITEMS = 300; // per push; the app sends more in several
const MAX_BODY = 1_500_000;
const MAX_INK = 8000; // characters of one piece of handwriting: the app starts a new one before that
const PAGE = 400; // marks per pull page
const ID_RE = /^[A-Za-z0-9_-]{8,40}(~[a-z0-9]{1,8})?$/;
const PAGE_RE = /^b\d{1,2}[tw]\/\d{1,4}$/;

interface Row {
  id: string;
  page: string;
  k: MarkKind;
  data: string;
  t: number;
  p: number;
  gone: number;
  v: number;
  updated_at: number;
}

const part = (v: unknown, what: string, min: number, max: number): number => {
  if (typeof v !== "number" || !Number.isFinite(v) || v < min || v > max) throw new HttpError(400, `invalid ${what}`);
  return v;
};
/* the numbers a look may have, and between what: a little over the page's edge is fine */
const LOOK: [Exclude<keyof MarkLook, "b">, number, number][] = [["c", 0, 9], ["x", -0.5, 1.5], ["y", -0.5, 1.5], ["w", 0, 1.5], ["s", 0.2, 60], ["n", 0, 9], ["f", 0.01, 100]];

/** what a mark holds, checked, and nothing else that was sent along */
function dataOf(m: { [K in keyof MarkData]?: unknown }, k: MarkKind): MarkData {
  const l = obj<MarkLook>(m.look, "look");
  const look: MarkLook = {};
  for (const [key, min, max] of LOOK) if (l[key] !== undefined) look[key] = part(l[key], "look", min, max);
  if (k === "h") {
    const b = list(l.b, "marker");
    if (!b.length || b.length > 60) throw new HttpError(400, "invalid marker");
    look.b = b.map((q) => {
      if (!Array.isArray(q) || q.length !== 4) throw new HttpError(400, "invalid marker");
      return q.map((n) => part(n, "marker", 0, 1)) as [number, number, number, number];
    });
    return { look };
  }
  if (k === "i") {
    const ink = list(m.ink, "strokes").map((s) => {
      if (!Array.isArray(s) || !s.length || s.length % 2) throw new HttpError(400, "invalid stroke");
      return s.map((n) => int(n, "stroke", -9999, 9999));
    });
    if (!ink.length || JSON.stringify(ink).length > MAX_INK) throw new HttpError(400, "invalid strokes");
    const off = [...new Set(list(m.off, "erased strokes").map((n) => int(n, "erased stroke", 0, ink.length - 1)))].sort((a, b) => a - b);
    return off.length ? { look, ink, off } : { look, ink };
  }
  const d: MarkData = { look, text: str(m.text, "text", k === "n" ? MARK_LIMITS.note : MARK_LIMITS.box, 0) };
  if (m.dup === 1) d.dup = 1;
  return d;
}

/** what a push says of one mark, and which of it is news */
interface Said {
  id: string;
  page: string;
  k: MarkKind;
  /** none: deleted */
  data: MarkData | null;
  t: number;
  p: number;
  bt: number;
  bp: number;
  rs: boolean;
}
function said(raw: unknown, fix: (t: number) => number): Said {
  const m = obj<SyncMark>(raw, "mark");
  const id = str(m.id, "mark id", 50, 8);
  const page = str(m.page, "page", 12);
  const k = m.k as MarkKind;
  if (!ID_RE.test(id)) throw new HttpError(400, "invalid mark id");
  if (!PAGE_RE.test(page)) throw new HttpError(400, "invalid page");
  if (k !== "h" && k !== "i" && k !== "n" && k !== "x") throw new HttpError(400, "invalid mark kind");
  const t = int(m.t, "text time"), p = int(m.p, "mark time"), bt = int(m.bt, "text time"), bp = int(m.bp, "mark time");
  let data = m.gone === 1 ? null : dataOf(m, k);
  if (data?.off && data.off.length === data.ink!.length) data = null;
  // a time that didn't change is the server's own already. A new one is never the same as the one before it
  return { id, page, k, data, t: t === bt ? t : fix(t) === bt ? bt + 1 : fix(t), p: p === bp ? p : fix(p) === bp ? bp + 1 : fix(p), bt, bp, rs: m.rs === 1 };
}

/** short and always the same for the same text */
const hash = (s: string): string => {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return h.toString(36);
};

type Merged = Pick<BookMark, "id" | "page" | "k" | "t" | "p"> & { data: MarkData | null };

/** One mark as it is here and as a device sent it → what it is now, with the note for a text that lost. */
export function merge(was: Merged | undefined, m: Said): Merged[] {
  const mine: Merged = { id: m.id, page: m.page, k: m.k, t: m.t, p: m.p, data: m.data };
  if (!was) return m.data ? [mine] : [];
  if (was.k !== m.k) return [was];
  if (m.rs) return [was.data || !m.data ? was : mine];
  const textNew = m.t !== m.bt, lookNew = m.p !== m.bp;
  if (!m.data) return [was.data && was.t === m.bt && was.p === m.bp ? { ...mine, t: Math.max(m.t, was.t), p: Math.max(m.p, was.p) } : was];
  // deleted elsewhere: it comes back if this device changed it
  if (!was.data) return [textNew || lookNew ? mine : was];
  const out: Merged = { ...was, data: { ...was.data } };
  const d = out.data!;
  const more: Merged[] = [];
  if (lookNew && (was.p === m.bp || m.p >= was.p)) {
    d.look = m.data.look;
    out.p = m.p;
  }
  if (textNew && m.data.text !== d.text) {
    const theirs = { text: d.text!, t: was.t }, ours = { text: m.data.text!, t: m.t };
    const [stays, goes] = was.t === m.bt ? [ours, null] : ours.t >= theirs.t ? [ours, theirs] : [theirs, ours];
    d.text = stays.text;
    out.t = stays.t;
    if (goes?.text.trim()) {
      const at = d.look;
      more.push({
        id: was.id.split("~")[0] + "~" + hash(goes.text), page: was.page, k: "n", t: goes.t, p: goes.t,
        data: { look: { x: at.x ?? 0.5, y: Math.min(0.97, (at.y ?? 0) + 0.045) }, text: goes.text, dup: 1 },
      });
    }
  }
  if (m.data.ink && d.ink) {
    /* strokes are only ever added. Both added some (an undone eraser writes its strokes again): theirs come after ours,
       if there is room, and what they erased of them follows along */
    const [a, b] = [d.ink, m.data.ink];
    let same = 0;
    while (same < a.length && same < b.length && JSON.stringify(a[same]) === JSON.stringify(b[same])) same++;
    const more = b.slice(same);
    const fits = same === a.length || JSON.stringify([...a, ...more]).length <= MAX_INK;
    if (fits) d.ink = [...a, ...more];
    const theirs = (m.data.off ?? []).filter((i) => i < same || fits).map((i) => (i < same ? i : i - same + a.length));
    const off = [...new Set([...(d.off ?? []), ...theirs])].sort((x, y) => x - y);
    if (off.length) d.off = off;
    if (off.length === d.ink.length) out.data = null;
  }
  return [out, ...more];
}

const rowOut = (r: Merged): BookMark => ({ id: r.id, page: r.page, k: r.k, t: r.t, p: r.p, ...(r.data ?? { look: {}, gone: 1 as const }) });
const rowIn = (r: Row): Merged => ({ id: r.id, page: r.page, k: r.k, t: r.t, p: r.p, data: r.gone ? null : JSON.parse(r.data) });

/** Counts what an account's marks take, after a race or a clean-up. */
export async function countMarks(db: D1Database, userId: string): Promise<void> {
  await db.prepare(
    `UPDATE users SET (marks_n, marks_used) = (SELECT COUNT(*) - COALESCE(SUM(gone), 0), COALESCE(SUM(length(data)), 0) + COUNT(*) * ${ROOM} FROM marks WHERE user_id = ?1) WHERE id = ?1`,
  ).bind(userId).run();
}

/** POST /sync/marks  { device, clock, app, reset, marks }  →  { now, reset, marks, full } */
export async function pushMarks(req: Request, env: Env, userId: string): Promise<Response> {
  const b = await readJson<MarksPushBody>(req, MAX_BODY);
  checkApp(b.app, env);
  device(b.device);
  const raw = list(b.marks, "marks");
  if (raw.length > MAX_ITEMS) throw new HttpError(413, "too many marks in one push");
  // taken before the account is read, as in sync.ts
  const now = Date.now();
  const db = env.DB;
  const u = await db.prepare("SELECT reset_at, reset_prev, marks_n, marks_used, (SELECT v FROM flags WHERE k = 'sync_paused') AS paused FROM users WHERE id = ?")
    .bind(userId).first<{ reset_at: number; reset_prev: number; marks_n: number; marks_used: number; paused: string | null }>();
  if (!u) throw new HttpError(401, "account not found");
  if (u.paused === "1") throw new HttpError(503, "sync is paused for maintenance, try again later", { "Retry-After": "600" });
  const row = rowTimes(u, knownReset(b.reset, u.reset_at), now);
  const skew = clockSkew(int(b.clock, "device clock"), now);
  const all = new Map(raw.map((x) => said(x, (t) => fixTime(t, skew, now))).map((m) => [m.id, m]));

  const has = new Map<string, Merged>();
  const full: string[] = [];
  /* read, merged here, and written only where nobody else wrote since: otherwise once more from the start. What is
     already written comes out the same, so it isn't written twice */
  for (let round = 0; all.size; round++) {
    if (round > 4) throw new HttpError(503, "busy, try again", { "Retry-After": "5" });
    const read = async (ids: string[]) =>
      (await db.prepare("SELECT id, page, k, data, t, p, gone, v, updated_at FROM marks WHERE user_id = ?1 AND id IN (SELECT value FROM json_each(?2))").bind(userId, JSON.stringify(ids)).all<Row>()).results;
    const rows = new Map((await read([...all.keys()])).map((r) => [r.id, r]));
    const next: Merged[] = [];
    for (const m of all.values()) {
      const r = rows.get(m.id);
      // from before a reset: what came after it is left alone
      if (r && row.upTo && r.updated_at > row.upTo) next.push(rowIn(r));
      else next.push(...merge(r && rowIn(r), m).filter((n) => n.id === m.id || !all.has(n.id)));
    }
    // the notes for texts that lost may be here from the first time this was sent, or deleted since
    const extra = next.filter((n) => !all.has(n.id)).map((n) => n.id);
    if (extra.length) (await read(extra)).forEach((r) => rows.set(r.id, r));

    let n = u.marks_n, size = u.marks_used;
    const write: (Omit<Row, "updated_at">)[] = [];
    full.length = 0;
    has.clear();
    for (const x of next) {
      const r = rows.get(x.id);
      if (r && !all.has(x.id)) {
        has.set(x.id, rowIn(r));
        continue;
      }
      const data = x.data ? JSON.stringify(x.data) : "", gone = x.data ? 0 : 1;
      const same = r && r.data === data && r.gone === gone && r.t === x.t && r.p === x.p;
      // stored before a reset and sent as new: it counts again, unchanged
      if (same && (row.upTo || r.updated_at > u.reset_at)) {
        has.set(x.id, x);
        continue;
      }
      const dn = (1 - gone) - (r ? 1 - r.gone : 0), ds = data.length - (r ? r.data.length : -ROOM);
      if ((dn > 0 && n + dn > MARK_LIMITS.marks) || (ds > 0 && size + ds > MARK_LIMITS.size)) {
        full.push(x.id);
        continue;
      }
      n += dn;
      size += ds;
      has.set(x.id, x);
      write.push({ id: x.id, page: x.page, k: x.k, data, t: x.t, p: x.p, gone, v: r?.v ?? 0 });
    }
    if (!write.length) break;
    const res = await db.batch([
      db.prepare(
        `INSERT INTO marks (user_id, id, page, k, data, t, p, gone, v, updated_at)
           SELECT ?1, j.value ->> 'id', j.value ->> 'page', j.value ->> 'k', j.value ->> 'data', j.value ->> 't', j.value ->> 'p', j.value ->> 'gone', (j.value ->> 'v') + 1, ?3 FROM json_each(?2) j WHERE true
         ON CONFLICT (user_id, id) DO UPDATE SET data = excluded.data, t = excluded.t, p = excluded.p, gone = excluded.gone, v = excluded.v, updated_at = excluded.updated_at
           WHERE marks.v = excluded.v - 1`,
      ).bind(userId, JSON.stringify(write), row.now),
      // used is never 0 for an account that has something: an unused one is cleaned up (code.ts)
      db.prepare("UPDATE users SET marks_n = marks_n + ?2, marks_used = marks_used + ?3, used = MAX(used, 1) WHERE id = ?1").bind(userId, n - u.marks_n, size - u.marks_used),
    ]);
    if ((res[0].meta?.changes ?? 0) === write.length) break;
    await countMarks(db, userId);
    Object.assign(u, await db.prepare("SELECT marks_n, marks_used FROM users WHERE id = ?").bind(userId).first());
  }
  return json({ now, reset: u.reset_at, marks: [...has.values()].map(rowOut), full } satisfies MarksPushResult);
}

/** GET /sync/marks?device=…&since=…&reset=…[&after=…]: every mark changed after `since`, deleted ones too. In pages, like the cards */
export async function pullMarks(url: URL, env: Env, userId: string): Promise<Response> {
  checkApp(url.searchParams.get("app"), env);
  const now = Date.now();
  device(url.searchParams.get("device"));
  const asked = int(Number(url.searchParams.get("since") ?? "0"), "since");
  const at = (await env.DB.prepare("SELECT reset_at FROM users WHERE id = ?").bind(userId).first<{ reset_at: number }>())?.reset_at ?? 0;
  knownReset(url.searchParams.get("reset"), at);
  let a: [number, string] = [Math.max(asked, at), "~~"];
  const after = url.searchParams.get("after");
  if (after) {
    const m = /^(\d{1,16})\.([A-Za-z0-9_~-]{1,50})$/.exec(after);
    if (!m) throw new HttpError(400, "invalid page cursor");
    a = [Math.max(Number(m[1]), at), m[2]];
  }
  const rows = (
    await env.DB.prepare(
      `SELECT id, page, k, data, t, p, gone, v, updated_at FROM marks WHERE user_id = ?1 AND updated_at >= ?2 AND (updated_at, id) > (?2, ?3) ORDER BY updated_at, id LIMIT ?4`,
    ).bind(userId, a[0], a[1], PAGE + 1).all<Row>()
  ).results;
  const last = rows.length > PAGE ? rows[PAGE - 1] : null;
  return json({ now, reset: at, marks: rows.slice(0, PAGE).map((r) => rowOut(rowIn(r))), next: last ? last.updated_at + "." + last.id : null } satisfies MarksResult);
}
