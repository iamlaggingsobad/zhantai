/* LearnTW · IndexedDB storage, and remembering renames and deletes */

/* ---------- storage (IndexedDB) ---------- */
/* Raise DB_VERSION to add a store. Upgrades only create the stores that are missing: creating one that already exists
   throws, which would abort the upgrade and leave the app unable to open its storage at all. */
const DB_VERSION = 2;
/* v2 added "revs", the review log (see revAdd below) */
const STORES = ["decks", "media", "prog", "log", "revs"];
/* indexes, made the same way (only when missing). revs: "q" holds only the answers still to sync (an index skips
   records without the field), "t" lists answers in time order. */
const INDEXES = { revs: ["q", "t"] };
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
/* runs f on store s in one transaction; the result is f's request's result, once the transaction has finished */
const tx = async <T,>(s: StoreName, m: IDBTransactionMode, f: (o: IDBObjectStore) => IDBRequest<T> | void): Promise<T> => {
  const d = await dbp;
  return new Promise<T>((res, rej) => {
    const t = d.transaction(s, m);
    const q = f(t.objectStore(s));
    t.oncomplete = () => res((q && q.result) as T);
    t.onerror = () => rej(t.error || new Error("the browser refused the save"));
    t.onabort = () => rej(t.error || new Error("the browser cancelled the save"));
  });
};
const warn = (m: string) => {
  const w = $("warn");
  w.textContent = "⚠ " + m;
  w.classList.remove("hid");
};
$("warn").onclick = () => $("warn").classList.add("hid");
/* e: whatever a failed save threw (an Error, or a DOMException from IndexedDB) */
const saveFail = (e: any) => warn("Couldn’t save your progress (" + ((e && e.message) || e) + "). Use Export progress to keep a copy, and check the browser’s storage is not full or blocked.");
const dbGet = <S extends StoreName>(s: S, k: IDBValidKey) => tx(s, "readonly", o => o.get(k) as IDBRequest<Stores[S] | undefined>);
const dbAll = <S extends StoreName>(s: S) => tx(s, "readonly", o => o.getAll() as IDBRequest<Stores[S][]>);
const dbPut = <S extends StoreName>(s: S, v: Stores[S]) => tx(s, "readwrite", o => o.put(v));
const dbDel = (s: StoreName, k: IDBValidKey) => tx(s, "readwrite", o => o.delete(k));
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
   both read the count before either wrote it would lose one answer. onlyIfThere: leave a missing day missing (undo) */
const logEdit = (id: string, f: (l: LogDay | undefined) => LogDay | null) => tx("log", "readwrite", o => {
  const g = o.get(id) as IDBRequest<LogDay | undefined>;
  g.onsuccess = () => {
    const l = f(g.result);
    if (l) {
      o.put(l);
    }
  };
});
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
const revPut = (r: Rev) => dbPut("revs", r);
const revGet = (id: string) => dbGet("revs", id);
const revInt = (v: unknown) => Math.max(0, Math.round(Number.isFinite(+(v as number)) ? +(v as number) : 0));
const REV_ID = /^[A-Za-z0-9_-]{8,40}$/;
const REV_MODE = /^(c|(s:)?[hpe]{1,3})$/;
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
const revsQueued = () => tx("revs", "readonly", o => o.index("q").getAll() as IDBRequest<Rev[]>);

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
  const ms = (await dbKeys("media")).filter(k => String(k).startsWith(d.id + "|"));
  for (const k of ms) {
    await dbDel("media", k);
  }
  await dbDel("decks", d.id);
  await dbDel("prog", d.id);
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
