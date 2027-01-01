/* LearnTW · Export / import save files, merging duplicate decks */

/** a book in a backup file: its cards, and progress keyed by card ("hanzi|pinyin|english") instead of by index */
interface BackupDeck {
  name: string;
  src?: string;
  /** a deck you imported yourself (so a restore keeps it off the Taipei Metro) */
  own?: boolean;
  n?: number;
  cards?: { h: string; p: string; e: string; x?: string; g?: string }[];
  c?: Record<string, Partial<Rec>>;
  m?: Record<string, Record<string, Partial<Rec>>>;
  u?: Record<string, CardNote>;
}

/** a backup file (v3; files from v1 and v2 have fewer fields). It comes from outside, so every field is checked
    before it is used. */
interface BackupFile {
  v: number;
  t?: number;
  stamps?: Record<string, string>;
  mode?: string;
  modeT?: number;
  ret?: number;
  retT?: number;
  decks: BackupDeck[];
  log?: LogDay[];
  names?: unknown;
  revs?: unknown;
  /** lesson parts and exercises done (ok), whole lessons (fin), and characters written by hand (skGot) */
  lessons?: { ok?: unknown; fin?: unknown; wrote?: Record<string, unknown> };
  /** the card on Home and the place in each lesson, with when each was chosen (picksGot); never the photo */
  picks?: Record<string, unknown>;
  /** marks and notes on the book pages (marks.ts) */
  marks?: unknown;
}

async function buildExport() {
  const ds = await dbAll("decks");
  const out: BackupFile = { v: 3, t: Date.now(), stamps: stampsGot(), mode: LS.get("mode", "h"), modeT: +LS.get("modeT", "0"), ret: retPct(LS.get("ret", String(RET_DEF))), retT: +LS.get("retT", "0") || 0, decks: [], log: await dbAll("log"), names: nameMap(), revs: (await dbAll("revs")).map(revFile), lessons: { ok: Object.keys(lsMap("lsOk")), fin: Object.keys(lsMap("lsFin")), wrote: skGot() }, picks: picksGot(), marks: await mkExport() };
  for (const d of ds) {
    const p = (await dbGet("prog", d.id)) || { c: {} } as Partial<Prog>;
    const c: Record<string, Rec> = {};
    const m: Record<string, Record<string, Rec>> = {};
    /* for…in gives the card indexes as strings; d.cards[i] reads them as numbers */
    for (const i in (p.c || {})) {
      const k = d.cards[i as unknown as number];
      if (k) {
        c[kk(k)] = p.c![i];
      }
    }
    for (const md in (p.m || {})) {
      m[md] = {};
      for (const i in p.m![md]) {
        const k = d.cards[i as unknown as number];
        if (k) {
          m[md][kk(k)] = p.m![md][i];
        }
      }
    }
    const u: Record<string, CardNote> = {};
    for (const i in (p.u || {})) {
      const k = d.cards[i as unknown as number];
      if (k) {
        u[kk(k)] = p.u![i];
      }
    }
    out.decks.push({ name: d.name, src: d.src || "", ...(d.pre === false ? { own: true } : {}), n: d.cards.length, cards: d.cards.map(k => ({ ...(k.o || { h: k.h, p: k.p, e: k.e }), x: k.x || "", g: k.g || "" })), c, m, u });
  }
  return out;
}

/* the review log in a backup: the answers themselves, not this device's sync state (q, sy) */

function revFile(r: Rev) {
  const o = { ...r };
  delete o.q;
  delete o.sy;
  delete o.rs;
  return o;
}

/* restoring the review log: answers are matched by id, so restoring twice, or a file from another device, never adds an
   answer twice. A restored answer is synced like a new one (the server ignores answers it already has), but its time
   is kept as it is (rs): it may already be on the server's clock, so moving it again would put it in the wrong place. */

async function revsRestore(list: unknown) {
  if (!Array.isArray(list)) {
    return 0;
  }
  let n = 0;
  await tx("revs", "readwrite", o => {
    for (const x of list) {
      if (!revOk(x)) {
        continue;
      }
      const g = o.get(x.id);
      g.onsuccess = () => {
        const l = g.result;
        if (!l || revInt(x.v) > revInt(l.v)) {
          const v = revOut(x);
          v.q = 1;
          v.rs = 1;
          o.put(v);
          n++;
        }
      };
    }
  });
  return n;
}

/* ---------- backup files: a copy of your progress you keep yourself (works without an account) ---------- */
const BK_PRE = "Zhantai backup ";

/* what a backup holds, in words people use: books, words studied, when it was made */

function bkSummary(o: BackupFile) {
  const books = (o.decks || []).filter(d => d && typeof d === "object");
  const seen = (d: BackupDeck) => {
    const k = new Set<string>();
    for (const m of Object.values(d.m || {})) {
      for (const c in (m || {})) {
        k.add(c);
      }
    }
    for (const c in (d.c || {})) {
      k.add(c);
    }
    return k.size;
  };
  const words = books.reduce((n, d) => n + seen(d), 0);
  const when = o.t ? new Date(o.t) : null;
  return { books: books.length, words, names: books.map(d => prettyDeck(d.name)), when, whenText: when ? when.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) + ", " + when.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" }) : "an unknown date" };
}
const plural = (n: number, w: string) => n + " " + w + (n === 1 ? "" : "s");

function bkAgo(t: number) {
  if (!t) {
    return "";
  }
  const d = Math.floor((Date.now() - t) / 864e5);
  return d < 1 ? "today" : d === 1 ? "yesterday" : d + " days ago";
}

/* the line under the buttons: when the last backup was made, and a nudge when progress only lives on this device */

function paintBackup(msg?: string) {
  const last = +LS.get("bkLast", "0");
  const acct = typeof clSignedIn === "function" && clSignedIn();
  const el = $("bks");
  $("bkh").textContent = acct ? "Your account already keeps your progress. A backup is an extra copy you control." : "Without an account your progress lives only in this browser. Save a backup now and then, or use it to move your progress to another device.";
  const stale = !acct && (!last || Date.now() - last > 14 * 864e5);
  el.textContent = msg || (last ? "Last backup: " + bkAgo(last) + "." : "No backup saved yet.");
  el.classList.toggle("stale", !msg && stale);
}
$("exp").onclick = async () => {
  try {
    const out = await buildExport();
    const sm = bkSummary(out);
    const name = BK_PRE + today() + ".json";
    const blob = new Blob([JSON.stringify(out)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    LS.set("bkLast", String(Date.now()));
    paintBackup("Saved “" + name + "” to your downloads: " + plural(sm.books, "book") + ", " + plural(sm.words, "word") + " studied.");
    sfx("saved");
    toast("Backup saved");
  }
  catch (e: any) {
    paintBackup("Couldn’t save the backup: " + e.message);
  }
};
$("imb").onclick = () => $("imf").click();

/* decks holding the same cards (e.g. an old-named copy made by sync) become one: progress combined, newest answer per card wins */

async function mergeDupes() {
  const ds = await dbAll("decks");
  const au = (d: Deck) => d.cards.filter(c => c.a).length;
  let merged = 0;
  let removed = 0;
  const gone = new Set<string>();
  ds.sort((a, b) => au(b) - au(a) || idT(a.id) - idT(b.id));
  for (let i = 0; i < ds.length; i++) {
    const k = ds[i];
    if (gone.has(k.id)) {
      continue;
    }
    const kidx = new Map<string, number>();
    k.cards.forEach((c, j) => kidx.set(kk(c), j));
    for (let j = i + 1; j < ds.length; j++) {
      const o = ds[j];
      if (gone.has(o.id)) {
        continue;
      }
      const ks = new Set(o.cards.map(kk));
      let n = 0;
      for (const c of k.cards) {
        if (ks.has(kk(c))) {
          n++;
        }
      }
      if (n / Math.max(ks.size, k.cards.length) < .9) {
        continue;
      }
      const kp = (await dbGet("prog", k.id)) || { id: k.id, c: {}, m: {} };
      const op = (await dbGet("prog", o.id)) || { c: {}, m: {} } as Partial<Prog>;
      const mv = (src: RecMap, dst: RecMap) => {
        for (const q in src) {
          const t = o.cards[q as unknown as number];
          if (!t) {
            continue;
          }
          const jj = kidx.get(kk(t));
          if (jj == null) {
            continue;
          }
          const r = src[q];
          const l = dst[jj];
          if (!l || (r.t || 0) > (l.t || 0) || ((r.t || 0) === (l.t || 0) && (r.s || 0) > (l.s || 0))) {
            dst[jj] = r;
            merged++;
          }
        }
      };
      if (!kp.c) {
        kp.c = {};
      }
      mv(op.c || {}, kp.c);
      for (const md in (op.m || {})) {
        mv(op.m![md] || {}, MP(kp, md));
      }
      await dbPut("prog", kp);
      if (nk(o.name) !== nk(k.name)) {
        markDel(o.name);
      }
      await removeDeck(o);
      gone.add(o.id);
      removed++;
    }
  }
  return removed ? "Merged " + removed + " duplicate book(s); " + merged + " card records carried over." : "No duplicate books found.";
}
$("mrg").onclick = async () => {
  if (!await uiConfirm("Merge duplicate books?", "Books with the same cards are combined into one. Progress is merged and the extra copy is removed.", { ok: "Merge" })) {
    return;
  }
  try {
    const m = await mergeDupes();
    deck = null;
    prog = null;
    $("bm").textContent = m;
    void redraw();
  }
  catch (e: any) {
    $("bm").textContent = "Merge failed: " + e.message;
  }
};

async function importProgress(o: BackupFile) {
  if (![1, 2, 3].includes(o.v) || !Array.isArray(o.decks)) {
    throw new Error("not a progress file");
  }
  if (o.stamps && typeof o.stamps === "object") {
    const g = stampsGot();
    for (const k in o.stamps) {
      if (!g[k] || o.stamps[k] < g[k]) {
        g[k] = o.stamps[k];
      }
    }
    LS.set("stamps", JSON.stringify(g));
  }
  /* done marks add up; a pick from the file only replaces an older one (files made by v1.12.1 or older have neither) */
  const strs = (v: unknown) => Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  lsAdd("lsOk", strs(o.lessons?.ok));
  lsAdd("lsFin", strs(o.lessons?.fin));
  /* characters written by hand: the later time wins, and one in the future can't be compared */
  for (const [ch, t] of Object.entries(o.lessons?.wrote || {})) {
    if (typeof t === "number" && Math.abs(t) <= Date.now()) {
      skTake(ch, t > 0, Math.round(Math.abs(t)));
    }
  }
  for (const [k, x] of Object.entries(o.picks || {})) {
    const [v, at] = Array.isArray(x) ? x as unknown[] : [];
    const has = pickTimes()[k] || (pickGet(k) ? 1 : 0);
    const t = Math.max(1, Math.round(Number(at) || 0));
    /* a time in the future can't be compared (see the recall target below) */
    if (pickOk(k, v) && (t > Date.now() ? !has : t > has)) {
      pickSet(k, v, Math.min(t, Date.now()));
    }
  }
  mergeNames(o.names);
  await applyNames();
  if (/^[hpe]{1,3}$/.test(o.mode || "") && (+o.modeT! || 0) > +LS.get("modeT", "0")) {
    LS.set("mode", o.mode!);
    LS.set("modeT", String(o.modeT));
  }
  /* the recall target, if it was chosen later than this device's (files from before v1.1.0 have none). A time in the
     future (the saving device's clock ran ahead) can't be compared: then the file's choice is taken only if this device
     has none, and saved as chosen now, so it never outranks a later choice made here. */
  const fileT = Math.max(0, Math.round(+o.retT! || 0));
  const hereT = +LS.get("retT", "0") || 0;
  const newer = fileT > Date.now() ? hereT === 0 : fileT > hereT;
  if (Number.isInteger(o.ret) && o.ret! >= RET_MIN && o.ret! <= RET_MAX && newer) {
    LS.set("ret", String(o.ret));
    LS.set("retT", String(Math.min(fileT, Date.now())));
    paintSched();
  }
  const ds = await dbAll("decks");
  const num = (v: unknown) => Number.isFinite(v) ? v as number : 0;
  let merged = 0;
  let created = 0;
  const skipped: string[] = [];
  const take = (store: RecMap, src: Record<string, Partial<Rec>>, d: Deck) => {
    let n = 0;
    d.cards.forEach((k, i) => {
      const r = src[kk(k)] || src[(k.o || k).h + "|" + (k.o || k).p];
      if (!r || typeof r !== "object") {
        return;
      }
      const v: Rec = { b: Math.min(INT.length - 1, Math.max(0, num(r.b))), d: num(r.d), s: num(r.s), r: num(r.r), w: num(r.w), tw: num(r.tw), t: num(r.t) };
      const l = store[i];
      /* FSRS memory state travels with the card */ if (Number.isFinite(r.S) && Number.isFinite(r.D) && Number.isFinite(r.L)) {
        v.S = r.S;
        v.D = r.D;
        v.L = r.L;
      }
      if (!l || v.t! > num(l.t) || (v.t === num(l.t) && v.s > num(l.s))) {
        store[i] = v;
        n++;
      }
    });
    return n;
  };
  const used = new Set<string>();
  /* a deck that was renamed (or imported under another name) is still the same deck if it holds the same cards */
  const byCards = (x: BackupDeck) => {
    if (!Array.isArray(x.cards) || !x.cards.length) {
      return null;
    }
    const ks = new Set(x.cards.map(kk));
    let best: Deck | null = null;
    let bs = 0;
    for (const e of ds) {
      if (used.has(e.id)) {
        continue;
      }
      let n = 0;
      for (const k of e.cards) {
        if (ks.has(kk(k))) {
          n++;
        }
      }
      const s = n / Math.max(ks.size, e.cards.length);
      if (s > bs) {
        bs = s;
        best = e;
      }
    }
    return bs >= .9 ? best : null;
  };
  for (const x of o.decks) {
    if (!x || typeof x.name !== "string") {
      continue;
    }
    const rs = resolveName(x.name);
    x.name = rs.name;
    const same = (d: Deck) => d.name.toLowerCase() === x.name.toLowerCase() || (!!x.src && String(d.src || d.name).toLowerCase() === String(x.src).toLowerCase());
    let d: Deck | null | undefined = rs.del ? null : ds.find(d => same(d) && !used.has(d.id));
    if (!d) {
      d = byCards(x);
    }
    if (!d && rs.del) {
      continue;
    }
    if (!d && !Array.isArray(x.cards)) {
      d = ds.find(d => d.cards.length === x.n && !used.has(d.id));
    }
    let p: Prog;
    if (!d) {
      if (!Array.isArray(x.cards)) {
        skipped.push(x.name);
        continue;
      }
      d = { id: "d" + Date.now() + created, name: x.name, src: typeof x.src === "string" && x.src ? x.src : x.name, ...(x.own === true ? { pre: false } : {}), cards: x.cards.map(k => ({ h: String(k.h || ""), p: String(k.p || ""), e: String(k.e || ""), x: String(k.x || ""), g: lessonOf(k.g), a: "" })) };
      await dbPut("decks", d);
      ds.push(d);
      created++;
      p = { id: d.id, c: {}, m: {} };
    } else {
      p = (deck && prog && deck.id === d.id && prog.id === d.id) ? prog : (await dbGet("prog", d.id)) || { id: d.id, c: {}, m: {} };
    }
    used.add(d.id);
    if (!p.c) {
      p.c = {};
    }
    merged += take(p.c, x.c || {}, d);
    for (const md in (x.m || {})) {
      if (/^(s:)?[hpe]{1,3}$/.test(md) && x.m![md] && typeof x.m![md] === "object") {
        merged += take(MP(p, md), x.m![md], d);
      }
    }
    if (x.u && typeof x.u === "object") {
      if (!p.u) {
        p.u = {};
      }
      d.cards.forEach((k, i) => {
        const r = x.u![kk(k)];
        if (r && typeof r.t === "string" && (!p.u![i] || num(r.at) > num(p.u![i].at))) {
          p.u![i] = { t: r.t.slice(0, 2000), at: num(r.at) };
          merged++;
        }
      });
    }
    await dbPut("prog", p);
  }
  const have: Record<string, LogDay> = {};
  (await dbAll("log")).forEach(l => have[l.id] = l);
  /* A day from the file counts as this device's own answers, but it may be a copy of another device's answers that
     are already in your account. h marks past days as copies: sync sends them as history, and the server keeps
     them only if no other device reported that day (so a restore never counts a day twice). */
  const td = today();
  const days = (o.log || []).filter(l => l && typeof l.id === "string" && Number.isFinite(l.n) && (!have[l.id] || l.n > have[l.id].n)).map(l => {
    const n = Math.max(0, Math.round(l.n));
    const ok = Math.min(n, Math.max(0, Math.round(Number(l.ok) || 0)));
    const e: LogDay = { id: l.id, n, ok, mn: n, mok: ok, xn: 0, xok: 0 };
    if (l.id < td) {
      e.h = 1;
    }
    return e;
  });
  await putMany("log", days);
  await revsRestore(o.revs);
  const marks = await mkRestore(o.marks);
  return "Restored: " + plural(merged, "word") + " updated" + (marks ? ", " + plural(marks, "mark or note").replace("notes", "notes in the books").replace(/note$/, "note in the books") : "") + (merged || marks ? "" : " (this device already had everything in the file)") + "." + (created ? " Added " + plural(created, "book") + " without audio: install " + (created === 1 ? "it" : "them") + " to hear words and see stroke order." : "") + (skipped.length ? " Couldn’t match: " + skipped.join(", ") + " (install those books first, then restore again)." : "");
}

/* restoring: show what the file holds first, then merge it (the newer answer wins for every word, so nothing is lost) */
$("imf").onchange = async (e) => {
  const f = (e.target as HTMLInputElement).files![0];
  (e.target as HTMLInputElement).value = "";
  if (!f) {
    return;
  }
  let o: BackupFile;
  try {
    o = JSON.parse(await f.text());
    if (![1, 2, 3].includes(o.v) || !Array.isArray(o.decks)) {
      throw 0;
    }
  }
  catch (x) {
    paintBackup("“" + f.name + "” isn’t a Zhàntái backup file.");
    return;
  }
  const sm = bkSummary(o);
  const here = new Set((await dbAll("decks")).map(d => nk(d.name)));
  const missing = (o.decks || []).filter(d => d && !here.has(nk(resolveName(d.name).name))).map(d => prettyDeck(d.name));
  const ok = await uiConfirm("Restore this backup?", "Made " + sm.whenText + ": " + plural(sm.books, "book") + ", " + plural(sm.words, "word") + " studied.\n\nIt’s combined with what’s on this device: for each word the most recent answer is kept, so nothing you’ve done since is lost." + (missing.length ? "\n\nNot on this device yet: " + missing.join(", ") + ". Their progress is added now; install those books for audio and stroke order." : ""), { ok: "Restore", zi: "復" });
  if (!ok) {
    return;
  }
  try {
    const r = await importProgress(o);
    await ghRefreshDeck();
    LS.set("lastEdit", String(Date.now()));
    paintBackup(r);
    sfx("saved");
    toast("Backup restored");
    if (typeof cloudSync === "function") {
      void cloudSync(true);
    }
  }
  catch (err: any) {
    paintBackup("Couldn’t restore: " + err.message);
  }
};

/* after a restore, the open book (if any) reads its progress again */

async function ghRefreshDeck() {
  if (deck) {
    const p = await dbGet("prog", deck.id);
    if (p) {
      prog = p;
    }
  }
}
