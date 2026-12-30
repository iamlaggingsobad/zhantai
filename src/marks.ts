/* ---------- Marks and notes on the book pages: how they are kept (2026-12-30) ----------
   What is written on a page (marker, handwriting, notes, text boxes) is a layer of its own: the scans never change, and a
   mark only says which page it is on and where, in parts of the page (BookMark in shared/api.ts). This file keeps them:
   on the device (IndexedDB "marks"), in the account (server/src/marks.ts), in backups. The tools are in mark-tools.ts.

   Each account has its own, as it has its progress. Losing access to the books only closes the pages: the marks stay.
   A change says what the account had when this device last saw the mark (bt, bp), so the server can tell which device
   changed what; the rules when two did are there. A deleted mark stays here as gone until the account has heard of it. */

/** a mark on this device. q: it still has to be synced; n: how often it was changed here */
interface MarkRow extends BookMark {
  bt: number;
  bp: number;
  q?: 1;
  n: number;
  rs?: 1;
}

/* the same as in server/src/marks.ts: said here before anything is made, so the server never has to turn anything away */
const MARK_MAX: MarkLimits = { marks: 20_000, size: 10_000_000, note: 2000, box: 500 };
/** marks a request, and about how many characters of them */
const MK_PUSH = 250;
const MK_PUSH_SIZE = 1_000_000;

/** every mark of this account, once the book was opened or something was changed */
let mkRows: Map<string, MarkRow> | null = null;
let mkRead: Promise<Map<string, MarkRow>> | null = null;
let mkLast = 0;
/** now, but never the same twice: it tells one change from the next */
const mkNow = () => mkLast = Math.max(Date.now(), mkLast + 1);

const mkData = (r: MarkData): MarkData => ({ look: r.look, ...(r.text !== undefined ? { text: r.text } : {}), ...(r.ink ? { ink: r.ink } : {}), ...(r.off?.length ? { off: r.off } : {}), ...(r.dup ? { dup: 1 as const } : {}) });
/** a mark without what only this device needs to know */
const mkOut = (r: BookMark): BookMark => ({ id: r.id, page: r.page, k: r.k, t: r.t, p: r.p, ...(r.gone ? { look: {}, gone: 1 as const } : mkData(r)) });
const mkSize = (r: BookMark) => r.gone ? 0 : JSON.stringify(mkData(r)).length + 80;

function mkLoad(again?: boolean): Promise<Map<string, MarkRow>> {
  mkUse.at = 0;
  if (!mkRead || again) {
    mkRead = mkOld().then(() => dbAll("marks")).then(l => mkRows = new Map(l.map(r => [r.id, r])));
    mkRead.catch(() => mkRead = null);
  }
  return mkRead;
}
/** the highlights from before marks: one yellow, only on the device they were made on */
async function mkOld() {
  const old = LS.get("bpHl", "");
  if (!old) {
    return;
  }
  try {
    const l = Object.entries(JSON.parse(old) as Record<string, [number, number, number, number][]>).flatMap(([page, bs]) => bs.map((b): MarkRow =>
      // the same id each time, should two tabs (or the sync and the reader) do this at once
      ({ id: "hl-" + fp(page) + "-" + fp(JSON.stringify(b)).padStart(6, "0"), page, k: "h", look: { c: 0, b: [b] }, t: 0, p: mkNow(), bt: 0, bp: 0, q: 1, n: 1 })));
    await putMany("marks", l.filter(mkOk));
  }
  catch (e) {
    if (!(e instanceof SyntaxError || e instanceof TypeError)) {
      // no room: they wait as they were
      return;
    }
  }
  LS.del("bpHl");
}

/* ---------- changing them ---------- */

const mkSame = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Keeps marks as they are now. Only what really changed gets a new time, so a change of place here and of the words
    elsewhere both count. */
async function mkPut(list: BookMark[]): Promise<void> {
  const rows = mkRows || await mkLoad();
  const saved = list.map(r => {
    const was = rows.get(r.id) || r as Partial<MarkRow> & BookMark;
    const known = rows.has(r.id);
    const moved = !known || !was.gone !== !r.gone || !mkSame(was.look, r.look);
    const row: MarkRow = {
      ...mkOut(r), look: r.look,
      t: r.text === undefined ? 0 : known && was.text === r.text ? was.t : mkNow(), p: moved ? mkNow() : was.p,
      bt: was.bt || 0, bp: was.bp || 0, q: 1, n: (was.n || 0) + 1,
    };
    rows.set(r.id, row);
    return dbKeep("marks", row);
  });
  LS.set("lastEdit", String(Date.now()));
  await Promise.all(saved);
  mkTell();
  mkSoon();
}

/** other tabs with the book open read them again */
const mkTell = () => LS.set("mkN", newId());
addEventListener("storage", e => {
  if (e.key === lsKey("mkN") && mkRows) {
    void mkLoad(true).then(() => mkFresh());
  }
});

let mkUse = { at: 0, n: 0, size: 0 };
/** is there room for one more, about this large? */
function mkRoom(size = 0) {
  // counted once a minute, and again before it says no: not for every stroke
  for (const again of [Date.now() - mkUse.at > 60e3, true]) {
    if (again) {
      const l = [...mkRows!.values()].filter(r => !r.gone);
      mkUse = { at: Date.now(), n: l.length, size: l.reduce((n, r) => n + mkSize(r), 0) };
    }
    if (mkUse.n < MARK_MAX.marks && mkUse.size + size < MARK_MAX.size) {
      mkUse.n++;
      mkUse.size += size;
      return true;
    }
  }
  toast("Your marks and notes are full. Delete some you no longer need first.", 4500);
  return false;
}

/* ---------- sync ---------- */

let mkWait = 0;
/** what was marked goes to the account when the hand rests, not with every stroke */
function mkSoon() {
  clearTimeout(mkWait);
  mkWait = window.setTimeout(() => void mkSyncNow(), 30e3);
}
async function mkSyncNow() {
  clearTimeout(mkWait);
  if (clSignedIn() && navigator.onLine && (await mkQueued()).length) {
    await cloudSync(true);
  }
}
async function mkQueued() {
  const a = await tx("marks", "readonly", o => o.index("q").getAll() as IDBRequest<MarkRow[]>);
  const h = dbHeld.marks;
  return [...a.filter(r => !h.has(r.id)), ...[...h.values()].filter(r => r.q)];
}

/** changes marks on this device after a sync: f gets each as it is by now, and says what it becomes (null: nothing is left) */
async function mkSettle(ids: string[], f: (id: string, r: MarkRow | undefined) => MarkRow | null | undefined) {
  const seen: string[] = [];
  const set = (id: string, r: MarkRow | null) => {
    seen.push(id);
    /* letters typed in the last moment aren't saved yet (mark-notes.ts): they stay, on top of what came in */
    const typing = mkW.timer && mkW.id === id ? mkRows?.get(id) : undefined;
    if (r || typing) {
      mkRows?.set(id, typing ? { ...(r || { ...typing, bt: 0, bp: 0 }), text: typing.text } : r!);
    } else {
      mkRows?.delete(id);
    }
  };
  await tx("marks", "readwrite", o => {
    for (const id of ids) {
      const g = o.get(id) as IDBRequest<MarkRow | undefined>;
      g.onsuccess = () => {
        const held = dbHeld.marks.get(id);
        const r = f(id, held || g.result);
        if (r === undefined) {
          return;
        }
        if (held) {
          dbHeld.marks.delete(id);
        }
        if (r) {
          o.put(r);
        } else {
          o.delete(id);
        }
        set(id, r);
      };
    }
  });
  if (seen.length) {
    mkFresh(seen);
  }
  return seen.length;
}

/** what is new here goes to the account. False: the server doesn't know marks yet, so they wait */
async function mkPush(): Promise<boolean> {
  const from = { device: devId(), reset: rsAt() };
  await mkOld();
  const rows = (LS.get("clInit", "") !== "1" ? await dbAll("marks") : await mkQueued()).filter(mkOk);
  // made and deleted before the account ever saw it
  const never = rows.filter(r => r.gone && !r.bp && !r.bt);
  if (never.length) {
    await mkSettle(never.map(r => r.id), (_, r) => r?.gone && !r.bp && !r.bt ? null : undefined);
  }
  const all = rows.filter(r => !never.includes(r));
  while (all.length) {
    const part: MarkRow[] = [];
    for (let size = 0; all.length && part.length < MK_PUSH && size < MK_PUSH_SIZE;) {
      size += mkSize(all[0]) + 200;
      part.push(all.shift()!);
    }
    let r: MarksPushResult;
    try {
      r = await api<MarksPushResult>("POST", "/sync/marks", {
        ...from, clock: Date.now(), app: APP_V, marks: part.map(x => ({ ...mkOut(x), bt: x.bt, bp: x.bp, ...(x.rs ? { rs: 1 as const } : {}) })),
      } satisfies MarksPushBody);
    }
    catch (e) {
      if ((e as { status?: number }).status === 404) {
        return false;
      }
      throw e;
    }
    /* the account was reset elsewhere: this device is about to start over (rsMeet), so what it has stays as it is */
    if (r.reset !== from.reset) {
      return true;
    }
    const sent = new Map(part.map(x => [x.id, x]));
    const got = new Map(r.marks.map(x => [x.id, x]));
    await mkSettle([...got.keys()], (id, now) => {
      const it = got.get(id)!, was = sent.get(id);
      if (!now || !now.q || was && now.n === was.n) {
        return it.gone ? null : { ...it, bt: it.t, bp: it.p, n: now?.n || 0 };
      }
      if (!was) {
        return undefined;
      }
      /* changed again while it was on its way: what the account took of it is known now, the rest goes next time */
      const same = !it.gone && !was.gone;
      return { ...now, bt: same && it.text === was.text || it.gone && was.gone ? it.t : now.bt, bp: same && mkSame(it.look, was.look) || it.gone && was.gone ? it.p : now.bp, rs: undefined };
    });
    if (r.full.length) {
      toast("Your marks and notes are full, so the newest are only on this device. Delete some you no longer need.", 6000);
    }
  }
  return true;
}

/** what other devices marked. Something changed here since stays as it is: the server settles it with the next push */
async function mkPull(): Promise<number> {
  const since = num(LS.get("mkSince", "0"));
  let after: string | null = null;
  let now = 0;
  let n = 0;
  do {
    const r: MarksResult = await api<MarksResult>("GET", "/sync/marks?device=" + encodeURIComponent(devId()) + "&since=" + since + "&reset=" + rsAt() + "&app=" + encodeURIComponent(APP_V) + (after ? "&after=" + encodeURIComponent(after) : ""));
    if (r.reset !== rsAt()) {
      return n;
    }
    now ||= num(r.now);
    const got = new Map(r.marks.map(x => [x.id, x]));
    n += await mkSettle([...got.keys()], (id, had) => {
      const it = got.get(id)!;
      if (had ? had.q || !it.gone && had.t === it.t && had.p === it.p && had.ink?.length === it.ink?.length && had.off?.length === it.off?.length : it.gone) {
        return undefined;
      }
      return it.gone ? null : { ...it, bt: it.t, bp: it.p, n: (had?.n || 0) + 1 };
    });
    after = r.next;
  } while (after);
  /* 5 minutes early, as the cards (clPull) */
  clMark("mkSince", String(Math.max(0, now - 5 * 60000)));
  return n;
}
async function mkSync() {
  if (await mkPush()) {
    await mkPull();
  }
}

/* ---------- backups ---------- */

const mkNum = (v: unknown, a: number, b: number) => typeof v === "number" && v >= a && v <= b;
/** a mark from anywhere (a backup file, an older version): what the server would take */
function mkOk(r: unknown): r is MarkRow {
  const x = r as Partial<BookMark> | null;
  if (!x || typeof x !== "object" || typeof x.id !== "string" || !/^[A-Za-z0-9_-]{8,40}(~[a-z0-9]{1,8})?$/.test(x.id) || !/^b[1-6][tw]\/\d{1,4}$/.test(String(x.page)) || !mkNum(x.t, 0, 9e15) || !mkNum(x.p, 0, 9e15)) {
    return false;
  }
  if (x.gone) {
    return true;
  }
  const l = x.look;
  // the same limits as in server/src/marks.ts: it refuses a whole push for one mark outside them
  if (!l || typeof l !== "object" || !([["c", 0, 9], ["x", -.5, 1.5], ["y", -.5, 1.5], ["w", 0, 1.5], ["s", .2, 60], ["n", 0, 2], ["f", .01, 100]] as const).every(([k, a, b]) => l[k] === undefined || mkNum(l[k], a, b))) {
    return false;
  }
  switch (x.k) {
    case "h": return Array.isArray(l.b) && l.b.length > 0 && l.b.length <= 60 && l.b.every(b => Array.isArray(b) && b.length === 4 && b.every(n => mkNum(n, 0, 1)));
    case "i": return mkNum(l.x, -.5, 1.5) && mkNum(l.y, -.5, 1.5) && Array.isArray(x.ink) && x.ink.length > 0 && x.ink.every(s => Array.isArray(s) && s.length > 1 && s.length % 2 === 0 && s.every(n => Number.isInteger(n) && Math.abs(n) < 1e4)) && (x.off === undefined || Array.isArray(x.off) && x.off.every(n => Number.isInteger(n) && n >= 0 && n < x.ink!.length)) && JSON.stringify(x.ink).length <= 8000;
    case "n": case "x": return mkNum(l.x, -.5, 1.5) && mkNum(l.y, -.5, 1.5) && typeof x.text === "string" && x.text.length <= (x.k === "n" ? MARK_MAX.note : MARK_MAX.box);
    default: return false;
  }
}

/** for a backup file: every mark there is */
async function mkExport(): Promise<BookMark[]> {
  await mkOld();
  return (await dbAll("marks")).filter(r => !r.gone).map(mkOut);
}
/** from a backup file: what isn't here comes back, what is here stays as it is. How many came back */
async function mkRestore(l: unknown): Promise<number> {
  if (!Array.isArray(l)) {
    return 0;
  }
  const rows = await mkLoad(true);
  const add = l.filter(mkOk).filter(r => !r.gone && (!rows.has(r.id) || rows.get(r.id)!.gone)).slice(0, MARK_MAX.marks)
    .map((r): MarkRow => ({ ...mkOut(r), bt: 0, bp: 0, q: 1, n: (rows.get(r.id)?.n || 0) + 1, rs: 1 }));
  await putMany("marks", add);
  await mkLoad(true);
  mkTell();
  return add.length;
}
