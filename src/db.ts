/* LearnTW · IndexedDB storage, and remembering renames and deletes */

/* ---------- storage (IndexedDB) ---------- */
/* Raise DB_VERSION to add a store. Upgrades only create the stores that are missing: creating one that already exists
   throws, which would abort the upgrade and leave the app unable to open its storage at all. */
const DB_VERSION = 3;
/* v2 added "revs", the review log (see revAdd below); v3 "marks", what is written on the book pages (marks.ts) */
const STORES = ["decks", "media", "prog", "log", "revs", "marks"];
/* indexes, made the same way (only when missing). "q" holds only the answers (or marks) still to sync (an index skips
   records without the field), "t" lists answers in time order. */
const INDEXES = { revs: ["q", "t"], marks: ["q"] };
const dbp = new Promise<IDBDatabase>((res, rej) => {
  try {
    const r = indexedDB.open("typein-practice", DB_VERSION);
    r.onupgradeneeded = () => {
      const d = r.result;
      for (const s of STORES) {
        if (!d.objectStoreNames.contains(s)) {
          d.createObjectStore(s, { keyPath: "id" });
        }
      }
      for (const s in INDEXES) {
        const o = r.transaction!.objectStore(s);
        for (const ix of INDEXES[s as keyof typeof INDEXES]) {
          if (!o.indexNames.contains(ix)) {
            o.createIndex(ix, ix);
          }
        }
      }
    };
    r.onsuccess = () => {
      const d = r.result;
      /* a newer version opened in another tab wants to upgrade: let it, instead of blocking it until this tab closes */
      d.onversionchange = () => {
        d.close();
        warn("Zhàntái was updated in another tab. Reload this page to keep saving.");
      };
      res(d);
    };
    r.onerror = () => rej(r.error);
  }
  catch (e) {
    rej(e);
  }
});
/* the answers of an account in another place than the first (core.ts, accounts.ts): a database each, with the same
   stores. The books and their audio are there once, for all of them */
const OWN_STORES = ["prog", "log", "revs", "marks"] as const;
const dbAcct = (n: number) => new Promise<IDBDatabase>((res, rej) => {
  try {
    const r = indexedDB.open("zhantai-acct-" + n, 2);
    r.onupgradeneeded = () => {
      for (const s of OWN_STORES) {
        if (r.result.objectStoreNames.contains(s)) {
          continue;
        }
        const o = r.result.createObjectStore(s, { keyPath: "id" });
        if (s === "revs" || s === "marks") {
          INDEXES[s].forEach(ix => o.createIndex(ix, ix));
        }
      }
    };
    r.onsuccess = () => {
      const d = r.result;
      /* removed in another tab, or a newer version wants to upgrade it */
      d.onversionchange = () => d.close();
      res(d);
    };
    r.onerror = () => rej(r.error);
  }
  catch (e) {
    rej(e);
  }
});
const dbOwn = ACCT ? dbAcct(ACCT) : dbp;
/* runs f on store s in one transaction; the result is f's request's result, once the transaction has finished */
const tx = async <T,>(s: StoreName, m: IDBTransactionMode, f: (o: IDBObjectStore) => IDBRequest<T> | void): Promise<T> => {
  const d = await ((OWN_STORES as readonly string[]).includes(s) ? dbOwn : dbp);
  return new Promise<T>((res, rej) => {
    const t = d.transaction(s, m);
    const q = f(t.objectStore(s));
    t.oncomplete = () => res((q && q.result) as T);
    t.onerror = e => rej((e.target as IDBRequest).error || t.error || new Error("the browser refused the save"));
    t.onabort = () => rej(t.error || new Error("the browser cancelled the save"));
  });
};
const warn = (m: string) => {
  const w = $("warn");
  delete w.dataset.full;
  w.textContent = "⚠ " + m;
  w.classList.remove("hid");
};
$("warn").onclick = () => {
  if ($("warn").dataset.full) {
    fullShut = Date.now();
  }
  $("warn").classList.add("hid");
};
/* e: whatever a failed save threw (an Error, or a DOMException from IndexedDB) */
const saveFail = (e: any) => warn("Couldn’t save your progress (" + ((e && e.message) || e) + "). Use Export progress to keep a copy, and check the browser’s storage is not full or blocked.");

/* ---------- a full phone ----------
   Progress the device refuses to save is held in memory instead: here (answers) and in lsHeld (core.ts: done marks,
   stamps, choices). Everything reads it from there, so studying goes on and a sync still sends it. A note says it, and
   it is saved by itself once there is room. Only closing the app before that loses it. */
type Kept = "prog" | "log" | "revs" | "marks";
const dbHeld: { [S in Kept]: Map<IDBValidKey, Stores[S]> } = { prog: new Map(), log: new Map(), revs: new Map(), marks: new Map() };
const heldIn = <S extends StoreName>(s: S) => (dbHeld as unknown as Partial<Record<StoreName, Map<IDBValidKey, Stores[S]>>>)[s];
const heldN = () => lsHeld.size + Object.values(dbHeld).reduce((n, h) => n + h.size, 0);
const anyHeld = () => fullBusy || heldN() > 0;

const dbGet = async <S extends StoreName>(s: S, k: IDBValidKey): Promise<Stores[S] | undefined> => {
  const v = await tx(s, "readonly", o => o.get(k) as IDBRequest<Stores[S] | undefined>);
  if (s === "decks") {
    return v && bookAs(v as Deck) as Stores[S];
  }
  const h = heldIn(s)?.get(k);
  return h ? structuredClone(h) : v;
};
const dbAll = async <S extends StoreName>(s: S): Promise<Stores[S][]> => {
  const a = await tx(s, "readonly", o => o.getAll() as IDBRequest<Stores[S][]>);
  if (s === "decks") {
    const on = booksOn();
    return (a as Deck[]).filter(d => !on || on.includes(d.id)).map(bookAs) as Stores[S][];
  }
  const h = heldIn(s);
  return h?.size ? [...a.filter(x => !h.has(x.id)), ...[...h.values()].map(x => structuredClone(x))] : a;
};
const dbPut = async <S extends StoreName>(s: S, v: Stores[S]) => {
  if (s === "decks") {
    v = await bookPut(v as Deck) as Stores[S];
  }
  /* v was read from here (dbGet) and changed, so it has what is held. That goes now, not once v is saved: a retry
     (saveAgain) in between would put it over v */
  const h = heldIn(s);
  const was = h?.get(v.id);
  h?.delete(v.id);
  try {
    return await tx(s, "readwrite", o => o.put(v));
  }
  catch (e) {
    if (was && !h!.has(v.id)) {
      h!.set(v.id, was);
    }
    throw e;
  }
};
const dbDel = (s: StoreName, k: IDBValidKey) => {
  heldIn(s)?.delete(k);
  return tx(s, "readwrite", o => o.delete(k));
};
/** dbPut for studying: what the device refuses is held and saved later. False: held */
async function dbKeep<S extends Kept>(s: S, v: Stores[S]): Promise<boolean> {
  try {
    await dbPut(s, v);
    return true;
  }
  catch (e) {
    heldIn(s)!.set(v.id, structuredClone(v));
    fullSay(isFull(e));
    return false;
  }
}

/* ---------- whose books ----------
   A book is on the device once, whoever installed it. With more than one account, each keeps the list of those it has
   (bookOn, by deck id); without a list, as with one account, it has every book here. */
const lsList = (v: string | null): string[] | null => {
  try {
    const l = JSON.parse(v || "null") as unknown;
    return Array.isArray(l) ? l.map(String) : null;
  }
  catch (e) {
    return null;
  }
};
const booksOn = () => lsList(LS.get("bookOn", null));
function bookList(id: string, on: boolean) {
  const l = booksOn();
  if (l && l.includes(id) !== on) {
    LS.set("bookOn", JSON.stringify(on ? [...l, id] : l.filter(x => x !== id)));
  }
}
/* a rename is the account's own: the first place's is in the book itself, as it always was; the others keep theirs here */
const bookNames = (): Record<string, string> => {
  try {
    return JSON.parse(LS.get("bookNm", "{}")) as Record<string, string> || {};
  }
  catch (e) {
    return {};
  }
};
const bookAs = (d: Deck): Deck => ACCT ? { ...d, name: bookNames()[d.id] || d.src || d.name, src: d.src || d.name } : d;
/** a book to save, as this account knows it: put on its list, its name kept apart from the first place's */
async function bookPut(d: Deck): Promise<Deck> {
  bookList(d.id, true);
  if (!ACCT) {
    return d;
  }
  const was = await tx("decks", "readonly", o => o.get(d.id) as IDBRequest<Deck | undefined>);
  if (!was) {
    return d;
  }
  const nm = bookNames();
  if (d.name === (was.src || was.name)) {
    delete nm[d.id];
  } else {
    nm[d.id] = d.name;
  }
  LS.set("bookNm", JSON.stringify(nm));
  return { ...d, name: was.name, src: was.src || was.name };
}

let fullT = 0;
let fullBusy = false;
/** when the note was tapped away: it stays away for five minutes */
let fullShut = 0;
const fullStay = (e: Event) => e.preventDefault();

/** something couldn't be saved: says so, and keeps trying. full: because there is no room */
function fullSay(full: boolean) {
  if (!anyHeld()) {
    return;
  }
  if (!fullT) {
    fullT = window.setInterval(() => void saveAgain(), 20e3);
    addEventListener("beforeunload", fullStay);
  }
  const w = $("warn");
  if (Date.now() - fullShut < 5 * 60e3 || w.dataset.full && !w.classList.contains("hid")) {
    return;
  }
  const b = document.createElement("b");
  b.append(zhSpan(full ? "儲存空間已滿" : "無法儲存"), full ? " Storage is full." : " Can’t save right now.");
  w.dataset.full = "1";
  w.replaceChildren(b, " New progress is kept only while the app is open. " + (full ? "Free some space on this device and it saves by itself." : "It keeps trying by itself."));
  w.classList.remove("hid");
}

/** tries again to save what is held */
async function saveAgain() {
  if (fullBusy || !anyHeld()) {
    return;
  }
  fullBusy = true;
  try {
    for (const s of ["prog", "revs", "marks"] as const) {
      for (const v of [...dbHeld[s].values()]) {
        // not one that was saved or deleted meanwhile
        if (heldIn(s)!.get(v.id) === v) {
          await dbPut(s, v);
        }
      }
    }
    for (const id of [...dbHeld.log.keys()]) {
      await logEdit(id as string, l => l || null);
    }
  }
  catch (e) {
    // still full
  }
  const again = (ks: string[]) => ks.forEach(k => {
    try {
      localStorage.setItem(lsKey(k), lsHeld.get(k)!);
      lsHeld.delete(k);
    }
    catch (e) {
      // still no room for this one
    }
  });
  const marks = ["clSince", "clRevSince", "mkSince"];
  again([...lsHeld.keys()].filter(k => !marks.includes(k)));
  // how far the last sync got (clMark): only once all the rest is saved
  if (heldN() === marks.filter(k => lsHeld.has(k)).length) {
    again(marks.filter(k => lsHeld.has(k)));
  }
  fullBusy = false;
  if (anyHeld()) {
    return;
  }
  clearInterval(fullT);
  fullT = fullShut = 0;
  removeEventListener("beforeunload", fullStay);
  const w = $("warn");
  if (w.dataset.full) {
    delete w.dataset.full;
    w.classList.add("hid");
  }
  toast("Saved. Your new progress is on this device now.", 3000);
}
document.addEventListener("visibilitychange", () => void saveAgain());
dbp.then(() => navigator.storage && navigator.storage.persist && navigator.storage.persist()).catch(() => {
});
const dbKeys = (s: StoreName) => tx(s, "readonly", o => o.getAllKeys());
/* a card's key, the same on every device: "hanzi|pinyin|english" as in the deck file, also after the app corrects the card
   (deckMetaApply), so its progress, notes and answers stay with it */
const kk = (k: Card) => { const o = k.o || k; return o.h + "|" + o.p + "|" + o.e; };

/* a day's answer count changes: the total, and this device's own share (synced devices add their shares together) */

function logAdd(l: LogDay, dn: number, dok: number): LogDay {
  if (l.mn == null) {
    l.mn = Math.max(0, l.n - (l.xn || 0));
    l.mok = Math.max(0, l.ok - (l.xok || 0));
  }
  l.n = Math.max(0, l.n + dn);
  l.ok = Math.max(0, l.ok + dok);
  l.mn = Math.max(0, l.mn! + dn);
  l.mok = Math.max(0, l.mok! + dok);
  return l;
}
/* change a day's counts inside one transaction: answers are saved without waiting for each other, and two saves that
   both read the count before either wrote it would lose one answer. A full phone's count is held (dbKeep).
   onlyIfThere: leave a missing day missing (undo) */
async function logEdit(id: string, f: (l: LogDay | undefined) => LogDay | null) {
  let was: LogDay | undefined;
  let l: LogDay | null = null;
  let bad: unknown;
  try {
    await tx("log", "readwrite", o => {
      const g = o.get(id) as IDBRequest<LogDay | undefined>;
      g.onsuccess = () => {
        was = dbHeld.log.get(id);
        l = f(was ? structuredClone(was) : g.result);
        if (l) {
          try {
            o.put(l);
          }
          catch (e) {
            bad = e;
            o.transaction.abort();
          }
        }
      };
    });
    if (was) {
      dbHeld.log.delete(id);
    }
  }
  catch (e) {
    if (!l) {
      throw e;
    }
    dbHeld.log.set(id, l);
    fullSay(isFull(bad || e));
  }
}
const logBump = (id: string, dn: number, dok: number, onlyIfThere?: boolean) => logEdit(id, l => (l || !onlyIfThere) ? logAdd(l || { id, n: 0, ok: 0 }, dn, dok) : null);
const putMany = <S extends StoreName>(s: S, a: Stores[S][]) => tx(s, "readwrite", o => {
  a.forEach(v => o.put(v));
});

/* ---------- the review log: one record per answer, never rewritten by sync ----------
   {id, deck, card, mode, t, g, v, ms, el, S0, D0, S, D, iv, x, q, sy}
   id    made on this device, unique across devices; sync and backups match answers by it
   deck  the deck's sync key (deckKey), card its key (kk), mode the quiz mode (as in prog.m)
   t     when it was answered; g the grade: 1 wrong, 2 right with a hint, 3 right, 4 easy (flashcards)
   v     edit count: Undo, "Mark correct" and a poor handwriting step edit the last answer; the higher v wins
   ms    time from showing the card to answering (capped at 10 min), when known
   el    time since the card's previous answer, in ms (0: a new card)
   S0 D0 the FSRS memory before this answer, S D after (missing when the scheduler is Simple)
   iv    days until the card is due again (0: again today)
   x     1 when undone: kept, so the undo reaches other devices, but left out of stats and tuning
   q     1 while it still has to be synced; sy the v last synced.
   rs    1 when restored from a backup file: its time was set on whatever device answered, so sync never moves it.
   el and iv are lengths of time, not clock times, so only t needs the sync's clock fix. */
const REV_MS_MAX = 600000;
/* % 32 (not 36): 256 divides evenly, so every character is equally likely */
const newId = () => Date.now().toString(36) + "-" + [...crypto.getRandomValues(new Uint8Array(8))].map(b => (b % 32).toString(32)).join("");
const revPut = (r: Rev) => dbKeep("revs", r);
const revGet = (id: string) => dbGet("revs", id);
const revInt = (v: unknown) => Math.max(0, Math.round(Number.isFinite(+(v as number)) ? +(v as number) : 0));
const REV_ID = /^[A-Za-z0-9_-]{8,40}$/;
/* l: a word only heard (ask.ts) */
const REV_MODE = /^(c|l|(s:)?[hpe]{1,3})$/;
/* r: an answer from anywhere (this device, the server, a backup file): checked before it is used */
const revOk = (r: Partial<Rev> | null | undefined): r is Rev => !!r && typeof r.id === "string" && REV_ID.test(r.id) && typeof r.deck === "string" && r.deck.length >= 1 && r.deck.length <= 300 && typeof r.card === "string" && r.card.length >= 1 && r.card.length <= 600 && typeof r.mode === "string" && REV_MODE.test(r.mode) && revInt(r.t) > 0 && [1, 2, 3, 4].includes(+r.g!);
/* a review as it is synced, saved in a backup or read back from one: plain numbers only, within the server's limits
   (server/src/reviews.ts) */

function revOut(r: Rev): Rev {
  const o: Rev = { id: r.id, deck: r.deck, mode: r.mode, card: r.card, t: revInt(r.t), g: +r.g, v: Math.min(1000, revInt(r.v)), el: revInt(r.el), iv: Math.min(36500, revInt(r.iv)) };
  if (r.ms != null && Number.isFinite(+r.ms)) {
    o.ms = Math.min(REV_MS_MAX, revInt(r.ms));
  }
  for (const k of ["S0", "S"] as const) {
    if (Number.isFinite(r[k]) && r[k]! >= 0 && r[k]! <= 36500) {
      o[k] = +r[k]!;
    }
  }
  for (const k of ["D0", "D"] as const) {
    if (Number.isFinite(r[k]) && r[k]! >= 0 && r[k]! <= 10) {
      o[k] = +r[k]!;
    }
  }
  if (r.x) {
    o.x = 1;
  }
  if (r.rs) {
    o.rs = 1;
  }
  return o;
}

/* every answer still to sync */
const revsQueued = async () => {
  const a = await tx("revs", "readonly", o => o.index("q").getAll() as IDBRequest<Rev[]>);
  const h = dbHeld.revs;
  return [...a.filter(r => !h.has(r.id)), ...[...h.values()].filter(r => r.q)];
};

/* the answers a sync is sending right now (cloud.js clPushRevs): the server may already have them */
const revSending = new Set<string>();

/* Undo: an answer that never left this device is simply removed; one that was synced, or is being sent right now, is
   marked undone (x) so the server and other devices learn about it too. */

async function revUndo(id: string | null | undefined | void): Promise<void> {
  const r = id && await revGet(id);
  if (!r) {
    return;
  }
  if (r.sy == null && !revSending.has(id)) {
    await dbDel("revs", id);
    return;
  }
  r.x = 1;
  r.v = (r.v || 0) + 1;
  r.q = 1;
  await revPut(r);
}

/* ---------- remembering renames and deletes, so sync can’t bring old names or deleted decks back ---------- */
const NK = "deckNames";
const nk = (s: string) => String(s).trim().toLowerCase();
const idT = (id: string) => +String(id).slice(1, 14) || 0;
/* what happened to a deck name: live, deleted, or renamed (to); t when */
interface NameEntry {
  s: "live" | "del" | "ren";
  t: number;
  to?: string;
}
const nameMap = (): Record<string, NameEntry> => {
  try {
    const o = JSON.parse(LS.get(NK, "{}"));
    return o && typeof o === "object" && !Array.isArray(o) ? o : {};
  }
  catch (e) {
    return {};
  }
};
const nameSave = (o: Record<string, NameEntry>) => LS.set(NK, JSON.stringify(o));
const markLive = (n: string) => {
  const o = nameMap();
  o[nk(n)] = { s: "live", t: Date.now() };
  nameSave(o);
};
const markDel = (n: string) => {
  const o = nameMap();
  o[nk(n)] = { s: "del", t: Date.now() };
  nameSave(o);
};
const markRen = (a: string, b: string) => {
  const o = nameMap();
  const t = Date.now();
  o[nk(a)] = { s: "ren", to: b, t };
  o[nk(b)] = { s: "live", t };
  nameSave(o);
};

function mergeNames(rem: unknown): void {
  if (!rem || typeof rem !== "object" || Array.isArray(rem)) {
    return;
  }
  const o = nameMap();
  let ch = false;
  for (const k in rem) {
    const e = (rem as Record<string, Partial<NameEntry> | null>)[k];
    if (!e || typeof e !== "object" || !["live", "del", "ren"].includes(e.s!)) {
      continue;
    }
    const t = Number(e.t) || 0;
    const key = nk(k);
    if (!o[key] || t > (Number(o[key].t) || 0)) {
      o[key] = e.s === "ren" ? { s: "ren", to: String(e.to || ""), t } : { s: e.s!, t };
      ch = true;
    }
  }
  if (ch) {
    nameSave(o);
  }
}

function resolveName(n: string): { name: string; del: boolean } {
  const o = nameMap();
  let del = false;
  for (let i = 0; i < 10; i++) {
    const e = o[nk(n)];
    if (e && e.s === "ren" && e.to && nk(e.to) !== nk(n)) {
      n = e.to;
      continue;
    }
    if (e && e.s === "del") {
      del = true;
    }
    break;
  }
  return { name: n, del };
}

async function removeDeck(d: Deck): Promise<void> {
  bookList(d.id, false);
  await dbDel("prog", d.id);
  /* someone else here has it too: only this account's list and progress lose it */
  if (acHave(d.id)) {
    return;
  }
  const ms = (await dbKeys("media")).filter(k => String(k).startsWith(d.id + "|"));
  for (const k of ms) {
    await dbDel("media", k);
  }
  await dbDel("decks", d.id);
}

/* apply deletes/renames learned from another device to the decks on this one (decks made after the change are left alone) */

async function applyNames(): Promise<void> {
  const o = nameMap();
  const ds = await dbAll("decks");
  for (const d of ds) {
    const e = o[nk(d.name)];
    if (!e || e.s === "live" || idT(d.id) >= (Number(e.t) || 0)) {
      continue;
    }
    if (e.s === "del") {
      await removeDeck(d);
    } else if (e.s === "ren") {
      const r = resolveName(d.name).name;
      if (nk(r) !== nk(d.name) && !ds.some(x => x.id !== d.id && nk(x.name) === nk(r))) {
        d.name = r;
        await dbPut("decks", d);
        if (deck && deck.id === d.id) {
          deck.name = r;
        }
      }
    }
  }
}
