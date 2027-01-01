/* LearnTW · Accounts and cloud sync, talking to the Worker in server/.

   Offline-first: this device's IndexedDB stays the source of truth while you study. Sync runs when the app opens,
   when you come back to it, when a session ends, and from Settings. It pushes only what changed since the last sync,
   then pulls what changed elsewhere. Every merge rule (newest answer wins, devices' daily counts add up, earliest
   stamp wins) is the same here and on the server, so syncing twice, or in any order, gives the same result. */
/* ms: how long a request may take. A server that never answers would otherwise keep sync busy (clBusy) until the
   browser gives up, minutes later, and every sync in between would be skipped. A minute, not less: a first sync
   sends up to 1500 review log rows in one request, which takes a while from a phone with a weak signal. */
const CL = { api: String(CLOUD.api || "").replace(/\/+$/, ""), gid: String(CLOUD.googleClientId || ""), ms: 60000 };
/* accounts need the server; Google sign-in also needs its client id (without it, sync codes only) */
const clOn = () => !!CL.api;
/* the app's version, sent with each push so the admin panel can show who runs an old build */
const APP_V = (document.querySelector<HTMLMetaElement>('meta[name="app-version"]') || {} as { content?: string }).content || "";
const clTok = () => LS.get("clTok", "");
const clSignedIn = () => clOn() && !!clTok();
const clUser = (): AccountUser | null => {
  try {
    return JSON.parse(LS.get("clUser", "null"));
  }
  catch (e) {
    return null;
  }
};
const devId = () => {
  let d = LS.get("devId", "");
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(d)) {
    d = "d" + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
    LS.set("devId", d);
  }
  return d;
};
/* the name the deck was installed under (its file name, the same on every device). Renaming a deck only changes
   d.name, so a renamed book keeps syncing with the same book on other devices. */
const deckKey = (d: Deck) => d.src || d.name;

/* T: what the route answers (shared/api.ts, the same types the server is checked against) */
async function api<T>(method: string, path: string, body?: unknown): Promise<T> {
  /* the sandbox's test data must never reach a real account (sandbox.ts): while it is on, only a test account made
     there talks to the server. (typeof: a stale cached copy without sandbox.js must still sync.) */
  if (typeof sbxApiOk === "function" && !sbxApiOk()) {
    throw new Error("sync is paused in the sandbox");
  }
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), CL.ms);
  let r: Response;
  let j: any = null;
  try {
    r = await fetch(CL.api + path, { method, headers: { ...(body ? { "Content-Type": "application/json" } : {}), ...(clTok() ? { Authorization: "Bearer " + clTok() } : {}) }, body: body ? JSON.stringify(body) : undefined, signal: stop.signal });
    try {
      j = await r.json();
    }
    catch (e) {
    }
  }
  catch (e) {
    /* the browser's own words differ ("Failed to fetch" in Chrome, "Load failed" on an iPhone): say it plainly */
    throw new Error(stop.signal.aborted ? "the server didn’t answer" : "can’t reach the server", { cause: e });
  }
  finally {
    clearTimeout(timer);
  }
  /* a refused Google token while linking Google is not the end of this device's session */
  if (r.status === 401 && clTok() && !/^\/(auth\/|me\/google)/.test(path)) {
    clForget();
    paintAcct("You were signed out. Sign in again to keep syncing.");
  }
  if (!r.ok) {
    throw Object.assign(new Error((j && j.error) || ("the server answered " + r.status)), { status: r.status });
  }
  return j;
}

/* ---- what has already been sent: a short fingerprint per item, so each sync only sends real changes ---- */
const fp = (s: string) => {
  let h = 5381;
  for (let i = 0; i < s.length; i++) {
    h = (h * 33 ^ s.charCodeAt(i)) >>> 0;
  }
  return h.toString(36);
};
/* fingerprint of what an item is → fingerprint of what was last sent for it */
const sentGet = (): Record<string, string> => {
  try {
    return JSON.parse(LS.get("clSent", "{}")) || {};
  }
  catch (e) {
    return {};
  }
};
const sentSave = (o: Record<string, string>) => LS.set("clSent", JSON.stringify(o));
/* any value (from storage, a file or the server) as a number, 0 if it isn't one */
const num = (v: any) => Number.isFinite(+v) ? +v : 0;
const int0 = (v: unknown) => Math.max(0, Math.round(num(v)));

/* a card record as it is sent and stored: plain numbers only */

function cleanRec(r: Partial<Rec>): CardRec {
  const o: CardRec = { b: int0(r.b), d: num(r.d), s: int0(r.s), r: int0(r.r), w: int0(r.w), t: int0(r.t) };
  if (r.tw) {
    o.tw = int0(r.tw);
  }
  if (Number.isFinite(r.S) && Number.isFinite(r.D) && Number.isFinite(r.L)) {
    o.S = +r.S!;
    o.D = +r.D!;
    o.L = +r.L!;
  }
  return o;
}

/* this device's own answers for a day (a day's total can include other devices' answers pulled earlier) */
const ownN = (l: LogDay) => l.mn != null ? l.mn : Math.max(0, l.n - (l.xn || 0));
const ownOk = (l: LogDay) => l.mok != null ? l.mok : Math.max(0, l.ok - (l.xok || 0));

/* ---- lesson progress and picks: kept on the server as notes of two decks no book can be called ----
   Older apps skip notes of a deck they don't have, and the server already merges, exports and deletes notes, so this
   needs nothing new from either.
   - LSN_DECK: what is done in the lessons. Each device writes only its own rows ("<device>|b1.l01": "t1 v1 g1.1"), and
     every device adds up all of them, so no tick is lost whatever the order. And a row for each character written by hand
     ("write|謝": "1" from memory, "0" with help; stroke-drill.ts): the latest wins. Older apps pass over those.
   - PICK_DECK: the card on Home, the stamp book's cover and signature, the line page's ticket, the accent and tone colours, the order
     and pins of Your lines (line-order.ts), where you were in each lesson, the lesson a book is started at, the day's ride done. The latest choice wins. The photo
     on the card is not one of them: it never leaves the device. */
const LSN_DECK = "zhantai:lessons";
const PICK_DECK = "zhantai:picks";
/** the start of a written character's key among the lesson rows */
const WRITE = "write|";
const isWrite = (n: { deck: string; card: string }) => n.deck === LSN_DECK && n.card.startsWith(WRITE);
const PICKS = ["idCard", "idPic", "idName", "idStamp", "bookCv", "bookSig", "lineTk", "rideD", "accent", "tones", ...LN_PICKS];

/** pick → when it was chosen; one from before picks had times has none, and counts as 1 */
const pickTimes = (): Record<string, number> => {
  try {
    return JSON.parse(LS.get("pickT", "{}")) as Record<string, number> || {};
  }
  catch (e) {
    return {};
  }
};
/** a place in a lesson is the pick "at:B1L01", kept in lsAt; the lesson a book is started at "from:B1", in lsFrom (start-lesson.ts) */
const pickGet = (k: string) => k.startsWith("at:") ? String(lsMap("lsAt")[k.slice(3)] ?? "") : k.startsWith("from:") ? String(lsMap("lsFrom")[k.slice(5)] ?? "") : LS.get(k, "");
/** keeps a choice made now (or at t, one from another device or a backup) */
function pickSet(k: string, v: string, t = 0) {
  if (k.startsWith("at:")) {
    LS.set("lsAt", JSON.stringify({ ...lsMap("lsAt"), [k.slice(3)]: +v }));
  } else if (k.startsWith("from:")) {
    LS.set("lsFrom", JSON.stringify({ ...lsMap("lsFrom"), [k.slice(5)]: +v }));
    if (t) {
      // started elsewhere: the stations this device had for the book give way
      allDecks.filter(d => "from:" + startKey(d) === k).forEach(d => LS.set("lr_" + d.id, ""));
    }
  } else {
    LS.set(k, v);
  }
  if (k === "tones") {
    tonesPaint(v);
    if (t) {
      tonesPage();
      $("sum-tone").textContent = tonesName();
    }
  }
  if (k === "accent") {
    accentPaint(v);
    if (tonesNow() === "acc") {
      tonesPaint();
    }
    // from another device or a file: Settings may be open on it
    if (t) {
      accentPage();
      $("sum-acc").textContent = accentName();
    }
  }
  LS.set("pickT", JSON.stringify({ ...pickTimes(), [k]: t || Date.now() }));
  if (!t) {
    LS.set("lastEdit", String(Date.now()));
  }
}
/** a pick from outside that this version knows */
function pickOk(k: string, v: unknown): v is string {
  if (typeof v !== "string") {
    return false;
  }
  switch (k) {
    case "idCard": return Object.hasOwn(CARDS, v);
    case "bookCv": return Object.hasOwn(COVERS, v);
    case "bookSig": return sigOk(v);
    case "lineTk": return ticketOk(v);
    case "accent": return accentOk(v);
    case "tones": return tonesOk(v);
    case "lnOrd": case "lnPins": return linesOk(v);
    case "lnAuto": return v === "0" || v === "1";
    case "idPic": return v === "seal" || Object.hasOwn(CARD_PICS, v);
    case "idName": return v.length <= 24;
    case "idStamp": return /^(-|\w{0,8})$/.test(v);
    case "rideD": return /^\d{4}-\d{2}-\d{2}$/.test(v);
    default: return /^at:B\d{1,2}L\d{2,3}$/.test(k) && /^\d{1,3}$/.test(v) || /^from:B\d{1,2}$/.test(k) && /^[1-9]\d?$/.test(v);
  }
}
/** every pick made here, with its time */
function picksGot() {
  const t = pickTimes();
  const out: Record<string, [string, number]> = {};
  for (const k of [...PICKS, ...Object.keys(lsMap("lsAt")).map(g => "at:" + g), ...Object.keys(lsMap("lsFrom")).map(b => "from:" + b)]) {
    const v = pickGet(k);
    if ((v || t[k]) && pickOk(k, v)) {
      out[k] = [v, int0(t[k]) || 1];
    }
  }
  return out;
}

/** adds done marks to lsOk (exercises and parts) or lsFin (whole lessons); says whether any was new */
function lsAdd(k: "lsOk" | "lsFin", ids: string[]) {
  const nw = ids.filter(x => (k === "lsOk" ? /^b\d{1,2}\.\w{1,8}\.[\w.]{1,40}$/ : /^B\d{1,2}L\d{2,3}$/).test(x) && !lsMap(k)[x]);
  if (nw.length) {
    LS.set(k, JSON.stringify({ ...lsMap(k), ...Object.fromEntries(nw.map(x => [x, 1])) }));
  }
  return nw.length > 0;
}
/** what is done, a row a lesson ("b1.l01": "t1 v1 g1.1") and one for the whole lessons ("fin") */
function lsRows() {
  const rows: Record<string, string[]> = {};
  for (const id of Object.keys(lsMap("lsOk")).sort()) {
    const m = /^(b\d+\.\w+)\.(.+)$/.exec(id);
    if (m) {
      (rows[m[1]] || (rows[m[1]] = [])).push(m[2]);
    }
  }
  const fin = Object.keys(lsMap("lsFin")).sort();
  if (fin.length) {
    rows.fin = fin;
  }
  return rows;
}

/** a pulled note that is really lesson progress or a pick; says whether it changed anything here */
function clTakeOwn(n: SyncNote, sent: Record<string, string>) {
  const k = fp("notes\u0001" + n.deck + "|" + n.card);
  if (isWrite(n)) {
    sent[k] = clPrint({ deck: n.deck, card: n.card, text: n.text, t: num(n.t) });
    return /^[01]$/.test(n.text) && skTake(n.card.slice(WRITE.length), n.text === "1", num(n.t));
  }
  if (n.deck === LSN_DECK) {
    const [dev, row] = n.card.split("|");
    if (dev === devId()) {
      sent[k] = clPrint(n);
    }
    const ids = n.text.split(" ");
    return row === "fin" ? lsAdd("lsFin", ids) : lsAdd("lsOk", ids.map(x => row + "." + x));
  }
  sent[k] = clPrint({ deck: n.deck, card: n.card, text: n.text, t: num(n.t) });
  /* chosen at the same time (both from before picks had times): the server's, so every device ends up with one */
  const was = pickGet(n.card);
  if (!pickOk(n.card, n.text) || num(n.t) < (pickTimes()[n.card] || (was ? 1 : 0))) {
    return false;
  }
  pickSet(n.card, n.text, num(n.t));
  return was !== n.text;
}
/** the fingerprint of what an item holds. Lesson rows only grow: their time isn't part of it */
const clPrint = (item: ClChange["item"]) => fp(JSON.stringify("deck" in item && item.deck === LSN_DECK && !isWrite(item) ? { card: item.card, text: (item as SyncNote).text } : { ...item, history: undefined }));

/** something to push: k the fingerprint of what it is, v of what it holds now */
type ClChange = { k: string; v: string } & ({ kind: "cards"; item: SyncCard } | { kind: "notes"; item: SyncNote } | { kind: "days"; item: SyncDay } | { kind: "stamps"; item: SyncStamp });
/** the changes that carry a time the server may move (clFixTimes) */
type ClTimed = Extract<ClChange, { kind: "cards" | "notes" }>;

async function clChanges() {
  const sent = sentGet();
  const out: ClChange[] = [];
  const ds = await dbAll("decks");
  const first = LS.get("clInit", "") !== "1";
  const td = today();
  const add = <K extends ClChange["kind"],>(kind: K, key: string, item: Extract<ClChange, { kind: K }>["item"]) => {
    const k = fp(kind + "\u0001" + key);
    const v = clPrint(item);
    if (sent[k] !== v) {
      out.push({ kind, item, k, v } as ClChange);
    }
  };
  for (const d of ds) {
    const p = await progNow(d.id);
    if (!p) {
      continue;
    }
    const dk = deckKey(d);
    const modes: Record<string, RecMap> = { ...(p.m || {}) };
    if (p.c && Object.keys(p.c).length) {
      modes.c = p.c;
    }
    for (const m in modes) {
      for (const i in modes[m]) {
        const r = modes[m][i];
        /* for…in gives the card indexes as strings; d.cards[i] reads them as numbers */
        const k = d.cards[i as unknown as number];
        // one without answers but with a day is a word met in a lesson (met.ts)
        if (!r || !k || !(r.s || r.t || r.d)) {
          continue;
        }
        add("cards", dk + "|" + m + "|" + kk(k), { deck: dk, mode: m, card: kk(k), rec: cleanRec(r) });
      }
    }
    for (const i in (p.u || {})) {
      const u = p.u![i];
      const k = d.cards[i as unknown as number];
      if (!u || !k) {
        continue;
      }
      add("notes", dk + "|" + kk(k), { deck: dk, card: kk(k), text: String(u.t || "").slice(0, 4000), t: int0(u.at) || 1 });
    }
  }
  for (const l of await dbAll("log")) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(l.id)) {
      continue;
    }
    const n = int0(ownN(l));
    const ok = Math.min(n, int0(ownOk(l)));
    if (!n && !ok) {
      continue;
    }
    const it: SyncDay = { day: l.id, n, ok };
    /* past days from a first sync, or restored from a backup file (l.h), may be copies of another device's answers */
    if ((first || l.h) && l.id < td) {
      it.history = true;
    }
    add("days", l.id, it);
  }
  const g = stampsGot();
  for (const k in g) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(g[k])) {
      add("stamps", k, { k, day: g[k] });
    }
  }
  const rows = lsRows();
  for (const k in rows) {
    const c = devId() + "|" + k;
    add("notes", LSN_DECK + "|" + c, { deck: LSN_DECK, card: c, text: rows[k].join(" ").slice(0, 4000), t: Date.now() });
  }
  const wrote = skGot();
  for (const ch in wrote) {
    add("notes", LSN_DECK + "|" + WRITE + ch, { deck: LSN_DECK, card: WRITE + ch, text: wrote[ch] > 0 ? "1" : "0", t: Math.abs(wrote[ch]) });
  }
  const picks = picksGot();
  for (const k in picks) {
    add("notes", PICK_DECK + "|" + k, { deck: PICK_DECK, card: k, text: picks[k][0], t: picks[k][1] });
  }
  return out;
}

/* A wrong device clock: the server moves every pushed time by the gap between its clock and this one, and never
   stores a time in the future (server/src/sync.ts). The same rule runs here, so this device's copy matches the
   server's and isn't pushed again. */
const fixTime = (t: number, skew: number, now: number) => t <= 0 ? t : Math.max(1, Math.min(t + skew, now));

/* A deck's progress to change: the open book's copy in memory (so answers being made right now are kept), or the
   stored copy, read just before it is changed and written back straight after. Never a copy read earlier: an answer
   saved in between would be overwritten. */
const progNow = async (id: string) => (prog && prog.id === id) ? prog : await dbGet("prog", id);
const cardIx = (d: Deck) => d._ix || (d._ix = new Map(d.cards.map((k, i): [string, number] => [kk(k), i])));

async function decksByKey() {
  const byKey: Record<string, Deck> = {};
  for (const d of await dbAll("decks")) {
    byKey[deckKey(d)] = d;
  }
  return byKey;
}

async function clFixTimes(part: ClChange[], r: PushResult) {
  const fixed = new Map<string, string>();
  const skew = num(r && r.skew);
  const now = num(r && r.now);
  if (!now) {
    return fixed;
  }
  const need = part.filter(c => (c.kind === "cards" && (skew || c.item.rec.t > now)) || (c.kind === "notes" && (skew || c.item.t > now))) as ClTimed[];
  if (!need.length) {
    return fixed;
  }
  const byKey = await decksByKey();
  const byDeck: Record<string, { d: Deck; items: ClTimed[] }> = {};
  for (const c of need) {
    if (c.kind === "notes" && isWrite(c.item)) {
      /* only if it wasn't written again while the push was on its way */
      const ch = c.item.card.slice(WRITE.length);
      const o = skGot();
      if (Math.abs(o[ch]) === c.item.t) {
        const t = fixTime(c.item.t, skew, now);
        o[ch] = Math.sign(o[ch]) * t;
        LS.set("skOk", JSON.stringify(o));
        fixed.set(c.k, clPrint({ ...c.item, t }));
      }
      continue;
    }
    if (c.kind === "notes" && c.item.deck === PICK_DECK) {
      /* only if it wasn't chosen again while the push was on its way */
      const { card: k, text, t } = c.item;
      if (pickGet(k) === text && (pickTimes()[k] || 1) === t) {
        pickSet(k, text, fixTime(t, skew, now));
        fixed.set(c.k, clPrint({ ...c.item, t: fixTime(t, skew, now) }));
      }
      continue;
    }
    const d = byKey[c.item.deck];
    if (d) {
      (byDeck[d.id] || (byDeck[d.id] = { d, items: [] })).items.push(c);
    }
  }
  for (const id in byDeck) {
    const { d, items } = byDeck[id];
    const p = await progNow(id);
    if (!p) {
      continue;
    }
    let ch = false;
    for (const c of items) {
      const i = cardIx(d).get(c.item.card);
      if (i == null) {
        continue;
      }
      if (c.kind === "cards") {
        const box = c.item.mode === "c" ? p.c : (p.m || {})[c.item.mode];
        const l = box && box[i];
        /* only if the card wasn't answered again while the push was on its way */
        if (!l || int0(l.t) !== c.item.rec.t) {
          continue;
        }
        const t0 = c.item.rec.t;
        l.t = fixTime(t0, skew, now);
        /* FSRS's last-review time L is the same moment as t, and its memory is only used while L === t: move it too */
        if (Number.isFinite(l.L) && l.L! > 0) {
          l.L = l.L === t0 ? l.t : fixTime(l.L!, skew, now);
        }
        if (skew && num(l.d) > 0) {
          l.d = num(l.d) + skew;
        }
        fixed.set(c.k, fp(JSON.stringify({ ...c.item, rec: cleanRec(l) })));
      } else {
        const u = p.u && p.u[i];
        if (!u || (int0(u.at) || 1) !== c.item.t) {
          continue;
        }
        u.at = fixTime(c.item.t, skew, now);
        fixed.set(c.k, fp(JSON.stringify({ ...c.item, t: int0(u.at) || 1 })));
      }
      ch = true;
    }
    if (ch) {
      await dbKeep("prog", p);
    }
  }
  return fixed;
}

/* the server says which copied ("history") days it turned away because another device already reported them */
let clSkipKnown = false;

async function clDropSkipped(days: string[]) {
  for (const day of days) {
    /* the answers here were a copy of another device's: keep only what other devices reported */
    await logEdit(day, l => {
      if (!l) {
        return null;
      }
      Object.assign(l, { mn: 0, mok: 0, n: l.xn || 0, ok: l.xok || 0 });
      delete l.h;
      return l;
    });
  }
}

async function clPush() {
  /* taken before the progress is read: if another tab starts over meanwhile (reset.ts), what was read is still sent as from
     before that */
  const from = { device: devId(), reset: rsAt() };
  const ch = await clChanges();
  if (!ch.length) {
    return 0;
  }
  const sent = sentGet();
  for (let i = 0; i < ch.length; i += 1500) {
    const part = ch.slice(i, i + 1500);
    const body: PushBody & Required<Pick<PushBody, ClChange["kind"]>> = { ...from, clock: Date.now(), app: APP_V, build: APP_FULL, cards: [], notes: [], days: [], stamps: [] };
    part.forEach(c => (body[c.kind] as ClChange["item"][]).push(c.item));
    const r = await api<PushResult>("POST", "/sync/push", body);
    const fixed = await clFixTimes(part, r);
    if (r && Array.isArray(r.skipped)) {
      clSkipKnown = true;
      await clDropSkipped(r.skipped);
    }
    part.forEach(c => {
      sent[c.k] = fixed.get(c.k) || c.v;
    });
    sentSave(sent);
  }
  return ch.length;
}

/** how far a pull got. While a full phone holds progress in memory only (db.ts), this is too: a start after that was lost
    pulls everything again */
function clMark(k: "clSince" | "clRevSince" | "mkSince", v: string) {
  if (anyHeld()) {
    LS.del(k);
    lsHeld.set(k, v);
  } else {
    LS.set(k, v);
  }
}

/** what changed elsewhere, merged in: how much. {reset}: the account's reset isn't the one this device follows (reset.ts),
    nothing was merged */
async function clPull(): Promise<number | { reset: number }> {
  const ds = await dbAll("decks");
  /* books another account here installed: progress for one puts it on this account's list, unless it was deleted here */
  const here = await acBooksHere();
  const byName = (k: string): Deck | undefined => {
    const d = here.find(x => (x.src || x.name) === k);
    if (d && !byKey[k] && !resolveName(k).del) {
      bookList(d.id, true);
      ds.push(d);
      byKey[k] = bookAs(d);
    }
    return byKey[k];
  };
  /* a book installed since the last sync may already have progress on the server, and an update may know picks, or
     pictures for the card, that the version before it skipped: fetch everything once */
  const keys = () => [...ds.map(deckKey).sort(), PICKS.join(), "pics" + Object.keys(CARD_PICS).length].join("\n");
  if (LS.get("clDecks", "") !== keys()) {
    LS.set("clSince", "0");
  }
  const since = +LS.get("clSince", "0") || 0;
  const sent = sentGet();
  const byKey: Record<string, Deck> = {};
  /* what arrived, per deck; it is merged into the progress only at the end (see progNow) */
  const got: Record<string, { cards: { mode: string; i: number; v: CardRec }[]; notes: { i: number; text: string; at: number }[] }> = {};
  const into = (d: Deck) => got[d.id] || (got[d.id] = { cards: [], notes: [] });
  let after: string | null = null;
  let now = 0;
  let pulled = 0;
  for (const d of ds) {
    byKey[deckKey(d)] = d;
  }
  do {
    const r: PullResult = await api<PullResult>("GET", "/sync/pull?device=" + encodeURIComponent(devId()) + "&since=" + since + "&reset=" + rsAt() + "&app=" + encodeURIComponent(APP_V) + (after ? "&after=" + encodeURIComponent(after) : ""));
    if (r.reset != null && r.reset !== rsAt()) {
      return { reset: r.reset };
    }
    if (!after) {
      now = r.now;
      /* the account box warns when this device's clock is far off (the server fixes the times either way) */
      LS.set("clSkew", Math.abs(num(now) - Date.now()) > 2 * 60000 ? "1" : "0");
      for (const n of r.notes || []) {
        if (n.deck === LSN_DECK || n.deck === PICK_DECK) {
          pulled += clTakeOwn(n, sent) ? 1 : 0;
          continue;
        }
        const d = byName(n.deck);
        const i = d && cardIx(d).get(n.card);
        if (i != null) {
          into(d!).notes.push({ i, text: n.text, at: num(n.t) });
        }
        sent[fp("notes\u0001" + n.deck + "|" + n.card)] = fp(JSON.stringify({ deck: n.deck, card: n.card, text: n.text, t: num(n.t) }));
      }
      /* an older server doesn't say which copied days it turned away: then, on the first sync, a past day another
         device already reported is taken to be a copy of its history, and this device drops its count */
      const first = LS.get("clInit", "") !== "1" && !clSkipKnown;
      const td = today();
      for (const x of r.days || []) {
        /* in one transaction, so an answer saved at the same moment isn't lost */
        await logEdit(x.day, l => {
          l = l || { id: x.day, n: 0, ok: 0 };
          let mn = ownN(l);
          let mok = ownOk(l);
          if (first && x.day < td && int0(x.n) > 0) {
            mn = 0;
            mok = 0;
          }
          return Object.assign(l, { mn, mok, xn: int0(x.n), xok: int0(x.ok), n: mn + int0(x.n), ok: mok + int0(x.ok) });
        });
      }
      if ((r.stamps || []).length) {
        const g = stampsGot();
        let ch = false;
        for (const s of r.stamps!) {
          if (!g[s.k] || s.day < g[s.k]) {
            g[s.k] = s.day;
            ch = true;
          }
          if (g[s.k] === s.day) {
            sent[fp("stamps\u0001" + s.k)] = fp(JSON.stringify({ k: s.k, day: s.day }));
          }
        }
        if (ch) {
          LS.set("stamps", JSON.stringify(g));
        }
      }
    }
    for (const c of r.cards || []) {
      const d = byName(c.deck);
      const i = d && cardIx(d).get(c.card);
      const v = cleanRec(c.rec);
      if (i != null) {
        into(d!).cards.push({ mode: c.mode, i, v });
      }
      sent[fp("cards\u0001" + c.deck + "|" + c.mode + "|" + c.card)] = fp(JSON.stringify({ deck: c.deck, mode: c.mode, card: c.card, rec: v }));
    }
    after = r.next;
  } while (after);
  for (const id in got) {
    const p = (await progNow(id)) || { id, c: {}, m: {} };
    let ch = false;
    for (const n of got[id].notes) {
      const u = (p.u || (p.u = {}));
      if (!u[n.i] || n.at > num(u[n.i].at)) {
        if (n.text) {
          u[n.i] = { t: n.text, at: n.at };
        } else {
          delete u[n.i];
        }
        ch = true;
      }
    }
    for (const c of got[id].cards) {
      /* the deck was reset on this device after this answer: it stays reset. A word only met in a lesson has no time: its day says it */
      if (num(p.rs) && (isMet(c.v) ? c.v.d : c.v.t) <= num(p.rs)) {
        continue;
      }
      const box = c.mode === "c" ? (p.c || (p.c = {})) : ((p.m || (p.m = {}))[c.mode] || (p.m![c.mode] = {}));
      const l = box[c.i];
      if (!l || c.v.t > num(l.t) || (c.v.t === num(l.t) && c.v.s > num(l.s))) {
        box[c.i] = c.v;
        ch = true;
        pulled++;
      }
    }
    if (ch) {
      await dbKeep("prog", p);
    }
  }
  sentSave(sent);
  /* the next pull starts 5 minutes early: a push that started before this pull may still be writing rows stamped
     with its start time. Pulling a row twice is harmless (the merge above keeps the newer record). */
  clMark("clSince", String(Math.max(0, now - 5 * 60000)));
  LS.set("clDecks", keys());
  return pulled;
}

/* ---- the review log (db.js): every answer, append-only and matched by id, so two devices' logs simply add up ----
   Pushed and pulled on their own, after the cards: a server that doesn't know the log yet (not updated) is skipped
   quietly and the answers wait on this device. */

/* after a push: the answers the server now has stop waiting. The first time an answer reaches the server its time is
   moved onto the server's clock, as the server did (fixTime); a later edit keeps the time, and so does an answer
   restored from a backup (rs), which the server stores unmoved. */
const revsDone = (sent: { id: string; v: number }[], skew: number, now: number) => tx("revs", "readwrite", o => {
  for (const s of sent) {
    const done = (r: Rev | undefined) => {
      /* only if it wasn't changed (Undo) while the push was on its way */
      if (!r || int0(r.v) !== s.v) {
        return false;
      }
      if (r.sy == null && now && !r.rs) {
        r.t = fixTime(int0(r.t), skew, now);
      }
      delete r.q;
      delete r.rs;
      r.sy = int0(r.v);
      return true;
    };
    /* held by a full phone (db.ts): saved like this once there is room */
    if (dbHeld.revs.has(s.id)) {
      done(dbHeld.revs.get(s.id));
      continue;
    }
    const g = o.get(s.id) as IDBRequest<Rev | undefined>;
    g.onsuccess = () => {
      if (done(g.result)) {
        o.put(g.result);
      }
    };
  }
});

async function clPushRevs() {
  /* the account is close to its storage limit: the server keeps the rest for progress. Try again a day later. */
  if (Date.now() - num(LS.get("clRevFull", "0")) < DAY) {
    return 0;
  }
  /* before they are read, as in clPush */
  const from = { device: devId(), reset: rsAt() };
  /* after signing in, everything is sent once (the server ignores answers it already has) */
  const all = LS.get("clInit", "") !== "1";
  const rows = all ? await dbAll("revs") : await revsQueued();
  const bad = rows.filter((r): boolean => !revOk(r));
  if (bad.length) {
    /* can't be sent (damaged): keep it here, stop retrying */
    await revsDone(bad.map(r => ({ id: r.id, v: int0(r.v) })), 0, 0);
  }
  const good = rows.filter(revOk).map(revOut);
  let pushed = 0;
  for (let i = 0; i < good.length; i += 1500) {
    const part = good.slice(i, i + 1500);
    /* while these are on their way, Undo marks them undone instead of deleting them (revUndo in db.js) */
    part.forEach(x => revSending.add(x.id));
    try {
      const r = await api<PushResult>("POST", "/sync/push", { ...from, clock: Date.now(), app: APP_V, build: APP_FULL, reviews: part } satisfies PushBody);
      /* an older server ignores the log: keep the answers for when it is updated */
      if (!r || typeof r.reviews !== "number") {
        return pushed;
      }
      if (r.reviewsFull) {
        LS.set("clRevFull", String(Date.now()));
        return pushed;
      }
      await revsDone(part.map(x => ({ id: x.id, v: x.v })), num(r.skew), num(r.now));
    }
    finally {
      part.forEach(x => revSending.delete(x.id));
    }
    pushed += part.length;
  }
  return pushed;
}

/* other devices' answers: added, or replaced by a later edit (higher v) */

async function revsMerge(list: SyncReview[]) {
  let n = 0;
  await tx("revs", "readwrite", o => {
    for (const x of list) {
      if (!revOk(x)) {
        continue;
      }
      const g = o.get(x.id);
      g.onsuccess = () => {
        const l = g.result;
        if (!l || int0(x.v) > int0(l.v)) {
          const v = revOut(x);
          v.sy = v.v;
          o.put(v);
          n++;
        }
      };
    }
  });
  return n;
}

async function clPullRevs() {
  /* a version from before v1.13.0 left out the answers of words only heard ("l"), and won't ask for them again: once, the whole
     log is read anew */
  if (LS.get("revL", "") !== "1") {
    LS.set("clRevSince", "0");
    LS.set("revL", "1");
  }
  const since = num(LS.get("clRevSince", "0"));
  let after: string | null = null;
  let now = 0;
  let n = 0;
  do {
    let r: ReviewsResult;
    try {
      r = await api<ReviewsResult>("GET", "/sync/reviews?device=" + encodeURIComponent(devId()) + "&since=" + since + "&reset=" + rsAt() + "&app=" + encodeURIComponent(APP_V) + (after ? "&after=" + encodeURIComponent(after) : ""));
    }
    catch (e: any) {
      /* an older server: nothing to pull yet */
      if (/not found|404/.test(e.message)) {
        return 0;
      }
      throw e;
    }
    if (!after) {
      now = num(r.now);
    }
    try {
      n += await revsMerge(r.reviews || []);
    }
    catch (e) {
      if (isFull(e) || anyHeld()) {
        /* no room for them: the rest of the sync counts, and clRevSince stays, so they come once there is */
        return n;
      }
      throw e;
    }
    after = r.next;
  } while (after);
  /* 5 minutes early, like the cards: a push still being written is picked up next time */
  clMark("clRevSince", String(Math.max(0, now - 5 * 60000)));
  return n;
}

/* ---- running a sync ---- */
let clBusy = false;
const clDirty = () => +LS.get("lastEdit", "0") > +LS.get("clLast", "0");

type SyncDone = { pushed: number; pulled: number } | undefined;
let clRun: Promise<SyncDone> = Promise.resolve(undefined);
let clNext: Promise<SyncDone> | null = null;

/* Asked for while a sync is running: that one may have looked for changes before the latest were made, so one more runs
   right after it. Everyone who asks in the meantime gets that same one. */
async function cloudSync(quiet?: boolean): Promise<SyncDone> {
  if (clBusy) {
    if (!quiet) {
      paintAcct("Syncing…");
    }
    return clNext || (clNext = clSyncNext());
  }
  return clRun = clSyncOnce(quiet);
}

async function clSyncNext(): Promise<SyncDone> {
  /* a loop: another one can start in the moment between the running sync's end and this */
  while (clBusy) {
    await clRun.catch(() => undefined);
  }
  clNext = null;
  return clRun = clSyncOnce(true);
}

async function clSyncOnce(quiet?: boolean): Promise<SyncDone> {
  if (!clSignedIn() || clBusy || acRm().includes(ACCT) || (typeof sbxApiOk === "function" && !sbxApiOk())) {
    return;
  }
  if (!navigator.onLine) {
    paintAcct();
    return;
  }
  clBusy = true;
  if (!quiet) {
    paintAcct("Syncing…");
  }
  try {
    await rsResume();
    /* a book update that waits for this account: until then its progress is in the old order of cards, the book in the new */
    await acMove();
    /* synced as of now, not of the end: a change made while this runs still counts as waiting (clDirty) */
    const at = Date.now();
    const pushed = await clPush();
    let pulled = await clPull();
    if (typeof pulled === "object") {
      /* it was reset on another device (this one starts over, and the page reloads), or that was put back */
      if (await rsMeet(pulled.reset, quiet)) {
        paintAcct();
        return;
      }
      pulled = await clPull();
      if (typeof pulled === "object") {
        throw new Error("it was reset again meanwhile, sync once more");
      }
      await rsDays();
    }
    await clPushRevs();
    await clPullRevs();
    await mkSync();
    await rsOwn();
    LS.set("clInit", "1");
    LS.set("clLast", String(at));
    acNote(0);
    void artSync();
    void bpSync();
    paintAcct();
    unbanner("sync");
    const busy = !$("quiz").classList.contains("hid") || !$("tn").classList.contains("hid") || !$("sk").classList.contains("hid");
    if (pulled && !busy) {
      if (!$("home").classList.contains("hid") || !$("trip").classList.contains("hid") || !$("prac").classList.contains("hid")) {
        void redraw();
      } else if (!$("dk").classList.contains("hid") && deck) {
        void deckSynced();
      }
    }
    return { pushed, pulled };
  }
  catch (e: any) {
    paintAcct("Couldn’t sync: " + e.message);
    banner("sync", "bad", "Couldn’t sync", anyHeld() ? "This device is full, so new progress isn’t saved on it yet." : "Your progress is safe on this device (" + e.message + ").", { label: "Try again", fn: () => cloudSync() });
  }
  finally {
    clBusy = false;
    updSync();
  }
}

/* ---- signing in and out ---- */

function clForget() {
  /* and what a full phone holds of the account (core.ts) */
  [...lsHeld.keys()].filter(k => /^(cl|req|books$)/.test(k)).forEach(k => lsHeld.delete(k));
  bpTried = "";
  unbanner("sync");
  ["clTok", "clUser", "clCode", "clSince", "clSent", "clInit", "clLast", "clDecks", "clSkew", "clRevSince", "clRevFull", "mkSince", "books", "reqSt", "reqAt", "reqGo"].forEach(k => {
    LS.del(k);
  });
}

/* signed in, by Google or a sync code: keep the session (and the code, so Settings can show it again), then sync */
async function clSignedInAs(r: SignInResult, code?: string) {
  /* somebody else than this place's account: they get one of their own, and the page reloads there (accounts.ts) */
  if (await acSignedIn(r, code)) {
    return;
  }
  await rsSignIn(r.user);
  LS.set("clTok", r.token);
  LS.set("clUser", JSON.stringify(r.user || {}));
  if (code) {
    LS.set("clCode", code);
  }
  paintAcct();
  toast(code ? "This device is linked" : "Signed in as " + ((r.user && (r.user.name || r.user.email)) || "you"));
  await cloudSync();
}

async function onGoogle(resp: { credential: string }) {
  /* already signed in (with a sync code): the button under "Link Google too" links this Google account. The one on Add an
     account signs someone else in */
  if (clSignedIn() && !acAdding) {
    try {
      paintAcct("Linking Google…");
      const r = await api<MeResult>("POST", "/me/google", { credential: resp.credential } satisfies LinkGoogleBody);
      LS.set("clUser", JSON.stringify(r.user || {}));
      paintAcct("Google linked: either one now opens your progress.");
    }
    catch (e: any) {
      paintAcct("Couldn’t link Google: " + e.message);
    }
    return;
  }
  try {
    paintAcct("Signing in…");
    const r = await api<SignInResult>("POST", "/auth/google", { credential: resp.credential, device: devId() } satisfies SignInBody);
    await clSignedInAs(r);
  }
  catch (e: any) {
    paintAcct("Couldn’t sign in: " + e.message);
    if (acAdding) {
      toast("Couldn’t sign in: " + e.message, 4000);
    }
  }
}

/* Google's own button (its rules don't allow a home-made one). It is drawn in Google's light "outline" style and blended
   into the page by CSS (overlays.css), so its white turns into the paper colour, or into the dark page in dark mode. */
let gInit = false;

async function gButton(id = "gbtn") {
  const host = $(id);
  if (!host || !CL.gid) {
    return;
  }
  const theme = document.documentElement.dataset.theme || "system";
  if (host.dataset.drawn === theme && host.querySelector("iframe")) {
    return;
  }
  host.dataset.drawn = theme;
  try {
    await loadJS("https://accounts.google.com/gsi/client");
    if (!gInit) {
      google.accounts.id.initialize({ client_id: CL.gid, callback: onGoogle, ux_mode: "popup", auto_select: false, cancel_on_tap_outside: true });
      gInit = true;
    }
    host.textContent = "";
    host.classList.remove("ready");
    /* show it once Google's real button has loaded (or after 2.5 s whatever happens) */
    const show = () => host.classList.add("ready");
    const t = setTimeout(show, 2500);
    new MutationObserver((m, o) => {
      const f = host.querySelector("iframe");
      if (f) {
        o.disconnect();
        f.addEventListener("load", () => {
          clearTimeout(t);
          setTimeout(show, 60);
        }, { once: true });
      }
    }).observe(host, { childList: true, subtree: true });
    google.accounts.id.renderButton(host, { type: "standard", theme: "outline", size: "large", shape: "rectangular", text: "signin_with", logo_alignment: "left", width: Math.min(320, Math.max(220, host.clientWidth || 300)) });
  }
  catch (e) {
    host.innerHTML = "<p class=\"pv\">Google sign-in couldn’t load. Check your connection, then open Settings again.</p>";
  }
}

/* ---- the Account box in Settings ---- */

/* the account card at the top of Settings: who you are and when you last synced, or the way to keep progress safe */
function paintAcctCard(name: string, line: string) {
  $("san").textContent = name;
  $("sas").textContent = line;
  const ch = [...name.trim()][0] || "";
  $("sav").textContent = ch && name !== "Keep your progress safe" ? ch.toUpperCase() : "同";
  $("acav").textContent = $("sav").textContent;
}

function paintAcct(msg?: string) {
  const box = $("acct");
  if (!box) {
    return;
  }
  box.classList.toggle("hid", !clOn());
  if (!clOn()) {
    paintAcctCard("Keep your progress safe", "Save a backup file");
    return;
  }
  const u = clUser();
  const inn = clSignedIn();
  box.classList.toggle("in", inn);
  if (inn) {
    /* accounts from before sync codes were all Google ones */
    const google = !u || u.google !== false;
    $("acn").textContent = (u && (u.name || u.nickname)) || (google ? "Signed in" : "Sync code account");
    $("ace").textContent = (u && u.email) || (google ? "" : "Linked with a sync code");
    $("accode").lastChild!.textContent = (u && u.code) || LS.get("clCode", "") ? "Sync code" : "Add a sync code";
    const link = !google && !!CL.gid;
    $("aclink").classList.toggle("hid", !link);
    if (link) {
      void gButton("gbtn2");
    }
    const last = +LS.get("clLast", "0");
    const ago = (t: number) => {
      const m = Math.round((Date.now() - t) / 6e4);
      return m < 1 ? "just now" : m < 60 ? m + " min ago" : m < 1440 ? Math.round(m / 60) + " h ago" : Math.round(m / 1440) + " d ago";
    };
    $("acs").textContent = msg || (!navigator.onLine ? "Offline. Changes sync when you’re back online." : last ? "Synced " + ago(last) + (clDirty() ? ". New changes waiting." : ".") + (LS.get("clSkew", "0") === "1" ? " Your device clock looks wrong." : "") : "Not synced yet.");
    const when = !navigator.onLine ? "Offline" : last ? "Synced " + ago(last) : "Not synced yet";
    $("acs2").textContent = last ? "Last synced " + ago(last) : "Not synced yet";
    paintAcctCard($("acn").textContent || "Signed in", when);
  } else {
    paintAcctCard("Keep your progress safe", "Sign in or use a sync code");
    $("acs").textContent = msg || "";
    $("gbtn").classList.toggle("hid", !CL.gid);
    $("acnog").innerHTML = CL.gid ? "<b>No Google account?</b> Use a sync code: one code links all your devices." : "Use a sync code: one code links all your devices.";
    void gButton();
  }
  paintAccts();
}

/* ---- sync codes (server/src/code.ts): 20 characters of Crockford's base 32, the last one a check character ---- */
const CODE_ABC = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
/* the same rules as the server: capitals, no spaces or dashes, O read as 0 and I, L as 1 */
const normCode = (s: string) => s.toUpperCase().replace(/[\s-]+/g, "").replace(/O/g, "0").replace(/[IL]/g, "1");
function checkChar(body: string) {
  let factor = 2;
  let sum = 0;
  for (let i = body.length - 1; i >= 0; i--) {
    let a = factor * CODE_ABC.indexOf(body[i]);
    factor = factor === 2 ? 1 : 2;
    sum += Math.floor(a / 32) + (a % 32);
  }
  return CODE_ABC[(32 - (sum % 32)) % 32];
}
function codeState(raw: string): "ok" | "short" | "typo" {
  const c = normCode(raw);
  if ([...c].some(ch => !CODE_ABC.includes(ch))) {
    return "typo";
  }
  if (c.length < 20) {
    return "short";
  }
  return c.length === 20 && checkChar(c.slice(0, -1)) === c.slice(-1) ? "ok" : "typo";
}
const fmtCode = (raw: string) => normCode(raw).match(/.{1,4}/g)!.join("-");
/* a link that signs another device in: the code sits after #, which browsers never send to a server */
const codeLink = (code: string) => location.origin + location.pathname + "#code=" + code;

async function codeSignIn(raw: string) {
  const st = codeState(raw);
  if (st !== "ok") {
    const m = st === "short" ? "That code is too short: a sync code has 20 characters." : "That code has a typo. Check it again.";
    paintAcct(m);
    toast(m, 3500);
    return false;
  }
  try {
    paintAcct("Linking…");
    const r = await api<SignInResult>("POST", "/auth/code", { code: normCode(raw), device: devId() } satisfies CodeBody);
    await clSignedInAs(r, fmtCode(raw));
    return true;
  }
  catch (e: any) {
    const m = "Couldn’t link: " + e.message;
    paintAcct(m);
    toast(m, 3500);
    return false;
  }
}

/* "I have a code": its own page in Settings, which checks the code as you type, then shows what came over */
$("achave").onclick = $("adhave").onclick = () => {
  $("sci").value = "";
  paintCodeState();
  openSettings("code");
  setTimeout(() => $("sci").focus(), 80);
};
const SCS_HINT = "20 characters. Small letters, spaces and dashes are fine.";
function paintCodeState() {
  const v = $("sci").value;
  const st = v.trim() ? codeState(v) : "";
  const n = normCode(v).length;
  $("scs").textContent = !st ? SCS_HINT : st === "ok" ? "Looks right." : st === "short" ? n + " of 20 characters" : "That code has a typo. Check it again.";
  $("scs").className = "syc-s" + (st === "typo" ? " bad" : st === "ok" ? " ok" : "");
  $("sci").setAttribute("aria-invalid", st === "typo" ? "true" : "false");
}
$("sci").oninput = paintCodeState;
$("scf").onsubmit = async (e) => {
  e.preventDefault();
  const v = $("sci").value;
  if (!v.trim() || $("scgo").disabled) {
    return;
  }
  $("scgo").disabled = true;
  try {
    if (await codeSignIn(v)) {
      await codeDone();
    } else {
      paintCodeState();
      $("scs").textContent = $("acs").textContent || $("scs").textContent;
      $("scs").classList.add("bad");
    }
  }
  finally {
    $("scgo").disabled = false;
  }
};
/* restored: who you are and what came over */
async function codeDone() {
  const u = clUser();
  const nm = (u && (u.name || u.nickname)) || "";
  $("sydt").textContent = nm ? "Welcome back, " + nm : "This device is linked";
  let lines = 0;
  try {
    lines = (await dbAll("decks")).length;
  }
  catch (e) {
  }
  const st = Object.keys(stampsGot()).filter(k => /^[LS]:/.test(k)).length;
  $("sydp").textContent = "Your progress is on this device now: " + plural(lines, "line") + ", " + plural(st, "stamp") + ".";
  setPage("done");
}
$("sydgo").onclick = () => {
  closeSettings();
  void home();
};

$("acnew").onclick = $("adnew").onclick = async () => {
  const name = await uiPrompt("Make a sync code", "A name for this account, so you can tell it apart (optional).", "", { ok: "Make code", zi: "碼", placeholder: "e.g. Mei" });
  if (name == null) {
    return;
  }
  try {
    paintAcct("Making your code…");
    const r = await api<NewCodeResult>("POST", "/auth/code/new", { device: devId(), nickname: name.trim().slice(0, 40) || undefined } satisfies NewCodeBody);
    acNewCode = true;
    if (await acSignedIn(r, r.code)) {
      return;
    }
    await rsSignIn(r.user);
    LS.set("clTok", r.token);
    LS.set("clUser", JSON.stringify(r.user || {}));
    LS.set("clCode", r.code);
    paintAcct();
    codeDlg(true);
    void cloudSync();
  }
  catch (e: any) {
    paintAcct("Couldn’t make a code: " + e.message);
    if (acAdding) {
      toast("Couldn’t make a code: " + e.message, 4000);
    }
  }
  finally {
    acNewCode = false;
  }
};

/* the code dialog: the code (hidden until Show, except right after it is made), its QR code, copy, a new code */
async function codeQr(code: string) {
  const box = $("cdlgq");
  box.textContent = "";
  try {
    await loadJS("vendor/qrcode.min.js");
    const q = qrcode(0, "M");
    q.addData(codeLink(code));
    q.make();
    box.innerHTML = q.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
  }
  catch (e) {
    box.textContent = "";
  }
}

async function copyText(t: string, what: string) {
  try {
    await navigator.clipboard.writeText(t);
    toast(what + " copied");
  }
  catch (e) {
    toast("Couldn’t copy. Select the code and copy it yourself.", 3000);
  }
}

function codeDlg(fresh?: boolean) {
  const d = $("cdlg");
  const u = clUser() || ({} as AccountUser);
  const code = LS.get("clCode", "");
  const has = !!code;
  const shown = has && !!fresh;
  $("cdlgt").textContent = fresh ? "Save your sync code" : has || u.code ? "Your sync code" : "Add a sync code";
  $("cdlgb").textContent = fresh
    ? "Write it down or keep a screenshot somewhere safe. It is the only way back into this account without Google, and nobody can look it up for you. On another device: Settings › Keep your progress safe › I have a code, or scan the QR code."
    : has
      ? "Enter it on another device (Settings › Keep your progress safe › I have a code), or scan the QR code with its camera. Anyone with this code can see and change your progress."
      : u.code
        ? "This device signed in with Google, so it doesn’t know the code. Make a new one to see it: the old code stops working."
        : "A code links devices without Google, and opens your progress if you ever lose access to Google.";
  $("cdlgv").classList.toggle("hid", !shown);
  $("cdlgs").classList.toggle("hid", !has || shown);
  $("cdlgcp").classList.toggle("hid", !has);
  $("cdlgl").classList.toggle("hid", !has);
  $("cdlgn").textContent = has || u.code ? "Make a new code" : "Make a sync code";
  $("cdlgr").classList.toggle("hid", !(u.code && u.google !== false));
  $("cdlgo").textContent = fresh ? "I saved it" : "Done";
  $("cdlgc").textContent = code;
  if (shown) {
    void codeQr(code);
  }
  if (!d.classList.contains("hid")) {
    return;
  }
  const prev = document.activeElement as HTMLElement | null;
  d.className = "dlg";
  const close = () => {
    d.classList.add("out");
    document.removeEventListener("keydown", key, true);
    setTimeout(() => {
      d.className = "dlg hid";
      $("cdlgq").textContent = "";
      paintAcct();
      try {
        prev && prev.focus();
      }
      catch (e) {
      }
    }, 170);
  };
  const key = (e: KeyboardEvent) => {
    if (e.key === "Escape" && $("dlg").classList.contains("hid")) {
      e.preventDefault();
      e.stopPropagation();
      close();
    }
  };
  document.addEventListener("keydown", key, true);
  d.onclick = e => {
    if (e.target === d) {
      close();
    }
  };
  $("cdlgo").onclick = close;
  setTimeout(() => $("cdlgo").focus(), 40);
}
$("accode").onclick = () => codeDlg();
$("cdlgs").onclick = () => {
  $("cdlgv").classList.remove("hid");
  $("cdlgs").classList.add("hid");
  void codeQr(LS.get("clCode", ""));
};
$("cdlgcp").onclick = () => copyText(LS.get("clCode", ""), "Code");
$("cdlgl").onclick = () => copyText(codeLink(LS.get("clCode", "")), "Link");
$("cdlgn").onclick = async () => {
  const u = clUser();
  if ((LS.get("clCode", "") || (u && u.code)) && !await uiConfirm("Make a new code?", "The old code stops working, and devices linked with it are signed out until you enter the new one.", { ok: "New code", zi: "碼" })) {
    return;
  }
  try {
    const r = await api<CodeResult>("POST", "/me/code", {});
    LS.set("clCode", r.code);
    LS.set("clUser", JSON.stringify(r.user || {}));
    codeDlg(true);
  }
  catch (e: any) {
    toast("Couldn’t make a code: " + e.message, 3500);
  }
};
$("cdlgr").onclick = async () => {
  if (!await uiConfirm("Remove the sync code?", "Devices linked with it are signed out. You keep signing in with Google.", { ok: "Remove code", zi: "碼", danger: true })) {
    return;
  }
  try {
    await api<OkResult>("DELETE", "/me/code");
    LS.del("clCode");
    LS.set("clUser", JSON.stringify({ ...(clUser() || {}), code: false }));
    $("cdlgo").click();
  }
  catch (e: any) {
    toast("Couldn’t remove the code: " + e.message, 3500);
  }
};

/* opened from a sync code link (codeLink): take the code out of the address at once, then offer to link */
async function clFromLink() {
  const m = /[#&]code=([0-9A-Za-z%-]{4,60})/.exec(location.hash);
  if (!m) {
    return;
  }
  try {
    history.replaceState(history.state, "", location.pathname + location.search);
  }
  catch (e) {
  }
  if (!clOn()) {
    return;
  }
  const code = decodeURIComponent(m[1]);
  if (clSignedIn()) {
    if (normCode(LS.get("clCode", "")) === normCode(code)) {
      toast("This device is already linked.", 3500);
    } else if (await uiConfirm("Add this account?", "This device is signed in to another one. The account of this sync code opens its own progress, and the two are kept apart. Switch any time in Settings, Sync and backup.", { ok: "Add it", zi: "碼" })) {
      await codeSignIn(code);
    }
    return;
  }
  if (await uiConfirm("Link this device?", "Your progress here is kept and synced with the account of this sync code.", { ok: "Link", zi: "碼" })) {
    await codeSignIn(code);
  }
}
$("acsync").onclick = () => cloudSync();
$("acout").onclick = async () => {
  /* the sandbox signs its test account out, as before; otherwise the account leaves this device (accounts.ts) */
  if (!sbxOn()) {
    void acOnce(() => acDrop(ACCT));
    return;
  }
  if (!await uiConfirm("Sign out?", "Your progress stays on this device and in your account. This device stops syncing until you sign in again.", { ok: "Sign out", zi: "出" })) {
    return;
  }
  try {
    await cloudSync(true);
  }
  catch (e) {
  }
  try {
    await api<OkResult>("POST", "/auth/logout", {});
  }
  catch (e) {
  }
  clForget();
  void bpClear();
  paintAcct("Signed out.");
  updSync();
};
$("acdel").onclick = async () => {
  if (!await uiConfirm("Delete your account?", "This removes your account and all progress stored online, for good. Progress on this device stays.", { ok: "Delete account", zi: "刪", danger: true })) {
    return;
  }
  /* one under way ends first: what it notes as sent (clSent) would keep this progress out of the account signed in to next */
  while (clBusy) {
    await new Promise(r => setTimeout(r, 50));
  }
  try {
    await api<OkResult>("DELETE", "/me");
    clForget();
    /* the progress here is nobody's again: it joins the next account signed in to */
    LS.del("own");
    LS.del("rsAt");
    acNote();
    void bpClear();
    paintAcct("Account deleted.");
  }
  catch (e: any) {
    paintAcct("Couldn’t delete: " + e.message);
  }
};
