/* Zhàntái · Reset all progress (Settings › Sync and backup), and putting it back.

   Every merge in sync only ever adds (cloud.ts), so progress deleted here would come back from the account or from the
   next device. A signed-in reset is a line in time on the server instead (server/src/reset.ts): the account hides what was
   stored up to then, and every device starts over the next time it syncs, also one that was offline. Each device keeps the
   reset it follows (LS rsAt, the server's time) and sends it with every sync:
   - the account has a later one: what this device still has is sent first, as old progress; then it starts over here;
   - the account has an earlier one: the reset was put back, so everything is fetched once more.
   For 30 days it can be put back: from the account, and from a copy each device makes before it clears anything (a small
   database of its own, zhantai-copy). Signed out, that copy is the only one, so without room for it nothing is reset.

   Goes: words, the day log, the review log, lesson ticks and places, stamps, and what stamps earn, marks and notes on the book pages. Stays: notes on words,
   the ID card's name, picture and signature, books, settings, the account.

   Clearing is one step that can be stopped anywhere: LS rsDo is set before it and removed after it, and a start that finds
   it finishes the job (rsResume). Afterwards the page always reloads, so no screen holds old progress; other open tabs do
   the same (rsN). */

const RS_DAYS = 30;
/** the reset of the account this device follows, 0: none */
const rsAt = () => +LS.get("rsAt", "0") || 0;
const rsDay = (t: number) => new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "long" });
const rsUntil = (t: number) => rsDay(addDays(t, RS_DAYS));
const rsFresh = (t: number) => t > 0 && Date.now() - t < RS_DAYS * DAY;

/* localStorage that is progress. Not here: stampsInit (stamps from before the stamp book were handed out once already) */
const RS_KEYS = ["lsOk", "lsFin", "lsAt", "lsFrom", "lsRe", "lsSp", "lsTry", "lsDay", "lsMl", "metJ", "day", "stAt", "stF", "stamps", "idStamp", "rideD", "toneConf", "mwMiss", "skOk", "xtSeen", "prD", "prW", "nwd", "nwx", ...LN_PICKS];
const rsKeys = () => [...RS_KEYS, ...lsOwnKeys().filter(k => k.startsWith("lr_"))];
/** a pick (cloud.ts) that is progress, not a choice, or goes with it: the order and pins of Your lines start over too. The
    server has the same list (noteIsProgress in server/src/reset.ts) */
const rsPick = (k: string) => k.startsWith("at:") || k.startsWith("from:") || k === "rideD" || k === "idStamp" || LN_PICKS.includes(k);

/* ---------- the copy ---------- */

interface RsCopy {
  id: string;
  /** when it was made */
  t: number;
  /** the account it came from (own), "" for none; and this device's id then */
  own: string;
  dev: string;
  data: BackupFile;
  /** what a backup file leaves out */
  ls: Record<string, string>;
  /** the copy before it, when that was still the only one of its progress: reset twice, signed out */
  prev?: RsCopy;
}
/** the account has all of this copy */
const rsInAcct = (c: RsCopy) => clSignedIn() && !!c.own && c.own === (clUser()?.id || LS.get("own", ""));
/* the sandbox keeps its own, so testing never replaces a real one; and each account on this device has one */
const rsCopyId = () => typeof sbxOn === "function" && sbxOn() ? "sbx" : "me" + (ACCT || "");
function rsDb<T>(m: IDBTransactionMode, f: (o: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((res, rej) => {
    const r = indexedDB.open("zhantai-copy", 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore("copy", { keyPath: "id" });
    };
    r.onerror = () => rej(r.error);
    r.onsuccess = () => {
      const d = r.result;
      const t = d.transaction("copy", m);
      let q: IDBRequest<T>;
      t.oncomplete = () => {
        d.close();
        res(q.result);
      };
      t.onabort = t.onerror = () => {
        d.close();
        rej(t.error || new Error("the browser refused the save"));
      };
      try {
        q = f(t.objectStore("copy"));
      }
      catch (e) {
        rej(e);
        t.abort();
      }
    };
  });
}
async function rsCopyMake() {
  /* nothing here to copy: an earlier copy is worth more */
  if (!await rsHas()) {
    return;
  }
  const ls: Record<string, string> = {};
  for (const k of rsKeys()) {
    const v = LS.get(k, null);
    if (v != null && k !== "stamps") {
      ls[k] = v;
    }
  }
  const c: RsCopy = { id: rsCopyId(), t: Date.now(), own: LS.get("own", ""), dev: devId(), data: await buildExport(), ls };
  /* an earlier copy that no account has isn't thrown away for this one */
  const was = await rsCopyGet();
  if (was) {
    const keep = rsInAcct(was) ? was.prev : was;
    if (keep) {
      c.prev = keep;
    }
  }
  await rsDb("readwrite", o => o.put(c));
  /* read back: some browsers refuse without saying so */
  if ((await rsCopyGet())?.t !== c.t) {
    throw new Error("the copy wasn’t kept");
  }
}
/** the copy, or undefined: none, or older than 30 days (then it is deleted) */
async function rsCopyGet(): Promise<RsCopy | undefined> {
  try {
    const c = await rsDb("readonly", o => o.get(rsCopyId()) as IDBRequest<RsCopy | undefined>);
    if (c && !rsFresh(c.t)) {
      await rsCopyDrop();
      return undefined;
    }
    return c;
  }
  catch (e) {
    return undefined;
  }
}
const rsCopyDrop = () => rsDb("readwrite", o => o.delete(rsCopyId())).catch(() => undefined);
/** after the account put its own back: a copy it doesn't have stays, to be put back on its own */
async function rsCopyKeep() {
  const c = await rsCopyGet();
  const keep = c && (rsInAcct(c) ? c.prev : c);
  if (keep) {
    await rsDb("readwrite", o => o.put({ ...keep, id: rsCopyId() })).catch(() => undefined);
  } else {
    await rsCopyDrop();
  }
}

/** what is only in the copy: tone mix-ups, where the last ride stopped, and such. Newer ones made since stay */
function rsExtras(c: RsCopy) {
  for (const k in c.ls) {
    if (LS.get(k, null) == null && !["lsOk", "lsFin", "lsAt"].includes(k)) {
      LS.set(k, c.ls[k]);
    }
  }
}

/* ---------- clearing this device ---------- */

/** the page was loaded with this device's progress as it was at this reset */
const rsN0 = LS.get("rsN", "");
function rsStale() {
  if (LS.get("rsN", "") !== rsN0) {
    location.reload();
  }
}
/* another tab started over, or this one wakes up after one did: its screens still hold the old progress, and the next
   answer would save it again */
addEventListener("storage", e => {
  if (e.key === lsKey("rsN")) {
    rsStale();
  }
});
addEventListener("pageshow", rsStale);
document.addEventListener("visibilitychange", rsStale);

/** starts over on this device. at: the account's reset it follows from now on (signed out: as it was) */
async function rsClear(at: number) {
  LS.set("rsDo", String(at));
  LS.set("rsN", newId());
  await rsResume();
}
let rsRun: Promise<void> | null = null;
/** finishes a reset that was stopped halfway (or does the one just asked for). Before anything reads progress */
function rsResume(): Promise<void> {
  if (LS.get("rsDo", null) == null) {
    return rsRun || Promise.resolve();
  }
  const go = async () => {
    const at = LS.get("rsDo", null);
    /* another tab finished it while this one waited */
    if (at == null) {
      return;
    }
    await rsWipe();
    if (+at) {
      LS.set("rsAt", at);
    } else {
      LS.del("rsAt");
    }
    LS.del("rsDo");
  };
  /* one tab at a time */
  const one = async () => {
    try {
      await (navigator.locks ? navigator.locks.request("zhantai-reset" + (ACCT || ""), go) : go());
    }
    finally {
      rsRun = null;
    }
  };
  return rsRun = one();
}
async function rsWipe() {
  deck = null;
  prog = null;
  const d = await dbOwn;
  await new Promise<void>((res, rej) => {
    const t = d.transaction(OWN_STORES, "readwrite");
    t.objectStore("log").clear();
    t.objectStore("revs").clear();
    t.objectStore("marks").clear();
    const o = t.objectStore("prog");
    const g = o.getAll() as IDBRequest<Prog[]>;
    g.onsuccess = () => new Map([...g.result, ...dbHeld.prog.values()].map(p => [p.id, p])).forEach(({ id, u, rs }) => {
      /* notes stay; so does rs: a line reset on its own stays reset if all this is put back (clPull) */
      o.put({ id, c: {}, m: {}, ...(u ? { u } : {}), ...(rs ? { rs } : {}) });
    });
    t.oncomplete = () => res();
    t.onabort = t.onerror = () => rej(t.error || new Error("the browser refused to clear it"));
  });
  Object.values(dbHeld).forEach(h => h.clear());
  rsKeys().forEach(k => LS.del(k));
  LS.set("pickT", JSON.stringify(Object.fromEntries(Object.entries(pickTimes()).filter(([k]) => !rsPick(k)))));
  /* what this device sent and fetched. The new device id keeps its day counts apart from the ones it reported before: the
     server adds up the days of every device, and a pull brings only the other devices' */
  ["clSent", "clSince", "clRevSince", "clRevFull", "mkSince", "bpHl", "devId"].forEach(k => LS.del(k));
}

/* ---------- following the account (cloud.ts) ---------- */

/** in the middle of something a reload would break: a ride, a lesson, a book page, first steps, a sheet or a dialog */
const rsBusy = () => ["quiz", "tn", "sk", "mw", "ls", "bp", "ob"].some(x => !$(x)!.classList.contains("hid")) || !$("set").classList.contains("hid") || !$("dlg").classList.contains("hid");
let rsT = 0;

/** The account's reset isn't the one this device follows. True: this sync ends here (it starts over now, or once the ride
    is done); false: the reset was put back, fetch everything again */
async function rsMeet(at: number, quiet?: boolean): Promise<boolean> {
  if (at < rsAt()) {
    rsBack(at);
    return false;
  }
  /* what this device has is sent as old progress as long as it hasn't started over, so waiting loses nothing */
  await clPushRevs();
  await mkPush();
  if (quiet && !rsNow && rsBusy()) {
    clearTimeout(rsT);
    rsT = window.setTimeout(() => void cloudSync(true), 15e3);
    return true;
  }
  /* the account has all of it, so a phone without room for a copy still starts over */
  await rsCopyMake().catch(() => undefined);
  await rsClear(at);
  LS.set("rsSay", String(Date.now()));
  location.reload();
  return true;
}
/** the account's reset is an earlier one again: the old progress comes with the next pull */
function rsBack(at: number) {
  if (at) {
    LS.set("rsAt", String(at));
  } else {
    LS.del("rsAt");
  }
  LS.del("rsSay");
  unbanner("rst");
  ["clSince", "clRevSince", "mkSince"].forEach(k => LS.del(k));
}
/** after that pull: days a backup file brought back since the reset are in the account's own again, so not counted twice */
async function rsDays() {
  await clDropSkipped((await dbAll("log")).filter(l => l.h && l.xn).map(l => l.id));
}

/** Signing in: is the progress on this device from before a reset of that account? Decides before anything is sent */
async function rsSignIn(u: AccountUser | null | undefined) {
  const at = (u && u.reset) || 0;
  const own = LS.get("own", "");
  if (!u || !u.id || own === u.id) {
    /* the account it was in before: rsAt still says which reset it knew, and the sync settles it */
    return;
  }
  /* nobody's progress, or another account's, joins this one as it always did. From before accounts were remembered it
     can't be told, so ask */
  let known = at;
  if (at && !own && await rsHas()) {
    const add = await uiConfirm("This account was reset", "Its progress started over on " + rsDay(at) + ", but this device still has some. If it’s from before the reset, keep the account as it is: this device then starts over too.", { ok: "Keep the account", cancel: "Add this device’s", zi: "零" });
    known = add === false ? at : 0;
  }
  if (known) {
    LS.set("rsAt", String(known));
  } else {
    LS.del("rsAt");
  }
}
/** after a sync: this device's progress is that account's now */
async function rsOwn() {
  let u = clUser();
  if (u && !u.id) {
    /* signed in before accounts had an id */
    u = await api<MeResult>("GET", "/me").then(r => r.user, () => null);
    if (u && u.id) {
      LS.set("clUser", JSON.stringify(u));
    }
  }
  if (u && u.id) {
    LS.set("own", u.id);
  }
}

/* ---------- the numbers ---------- */

async function rsCount() {
  let words = 0;
  for (const p of await dbAll("prog")) {
    const s = new Set<string>();
    for (const R of [p.c || {}, ...Object.values(p.m || {})]) {
      for (const i in R) {
        if (R[i] && (R[i].s || R[i].t)) {
          s.add(i);
        }
      }
    }
    words += s.size;
  }
  const m = await logs();
  const g = Object.keys(stampsGot());
  return { words, marks: (await mkExport()).length, stamps: g.filter(k => /^[LS]:/.test(k)).length, streak: streak(m), answers: Object.values(m).reduce((n, l) => n + (l.n || 0), 0), extras: g.filter(k => /^(card|cover|ticket):/.test(k)).length };
}
async function rsHas() {
  const c = await rsCount();
  return c.words + c.stamps + c.answers + c.marks + Object.keys(lsMap("lsOk")).length > 0;
}

/* ---------- Settings ---------- */

/** the row that puts it back: from the account, else from this device's copy. 0: nothing to put back */
let rsCan = 0;
async function rsPaintRows() {
  const c = await rsCopyGet();
  rsCan = clSignedIn() && rsFresh(rsAt()) ? rsAt() : c && !rsInAcct(c) ? c.t : 0;
  $("rsback").classList.toggle("hid", !rsCan);
  $("rsbs").textContent = rsCan ? "Reset on " + rsDay(rsCan) + ". Possible until " + rsUntil(rsCan) : "";
}

type RsBox = "rsa" | "rsw" | "rsok";
const rsShow = (x: RsBox) => {
  for (const id of ["rsa", "rsw", "rsok"] as const) {
    $(id).classList.toggle("hid", id !== x);
  }
  $("set").querySelectorAll(".sh-b,.spg").forEach(e => e.scrollTop = 0);
};
function rsSayBox(icon: string, t: string, p: string) {
  $("rsxi").setAttribute("href", "#i-" + icon);
  $("rsxt").textContent = t;
  $("rsxp").textContent = p;
  $("rsx").classList.remove("hid");
}

/** the page, as it opens */
function paintReset() {
  if (rsNow) {
    return;
  }
  const inn = clSignedIn();
  rsShow("rsa");
  $("rsx").classList.add("hid");
  $("rsst").textContent = inn ? "your account and books access" : "everything else on this device";
  $("rscp").textContent = inn ? "Your account keeps the old progress. Put it back from any of your devices." : "A copy stays on this device. It goes if you clear the browser, so a file is safer.";
  $("rsn").textContent = inn ? "Your other devices start over too, the next time they sync." : "You’re not signed in, so only this device is reset. Signing in later brings that account’s progress back.";
  const off = inn && !navigator.onLine;
  $("rshold").disabled = off;
  rsHoldEnd();
  if (off) {
    rsSayBox("wifi-off", "You’re offline", "Go online to reset. Otherwise your other devices would bring the old progress back.");
  }
  void rsCount().then(c => {
    const n = (x: number) => x.toLocaleString("en");
    $("rsgo").replaceChildren(...([["Words and when they come back", n(c.words)], ["Lessons and their stamps", n(c.stamps)], ["Streak", plural(c.streak, "day")], ["Answers and stats", n(c.answers)], ["Tickets, ID cards and covers you earned", n(c.extras)], ...(c.marks ? [["Marks and notes on the book pages", n(c.marks)] as const] : [])] as const).map(([a, b]) => {
      const r = document.createElement("div");
      r.className = "rs-r";
      const s = document.createElement("span");
      s.textContent = a;
      const v = document.createElement("b");
      v.textContent = b;
      r.append(s, v);
      return r;
    }));
  });
}
for (const ev of ["online", "offline"]) {
  addEventListener(ev, () => {
    if (setPg === "reset" && !$("rsa").classList.contains("hid")) {
      paintReset();
    }
  });
}

/** what it is doing: the steps, with the n-th under way */
function rsStep(t: string, steps: string[], n: number) {
  if (!n) {
    $("rswt").textContent = t;
    rsShow("rsw");
  }
  $("rswl").innerHTML = steps.map((s, i) => '<li class="' + (i < n ? "did" : i === n ? "now" : "") + '">' + ic(i < n ? "checkc" : i === n ? "refresh" : "clock") + s + "</li>").join("");
}
function rsDone(back: boolean) {
  rsShow("rsok");
  $("rsokt").textContent = back ? "Everything is back" : "You’re back at the first station";
  $("rsokp").textContent = back
    ? "Words, stamps, streak and earned cards, as before the reset." + (clSignedIn() ? " Your other devices get it at their next sync." : "")
    : "Your notes, books and settings are still here. Changed your mind? You can put it all back until " + rsUntil(rsCan || Date.now()) + ".";
  $("rsundo").classList.toggle("hid", back);
  $("rsokt").focus({ preventScroll: true });
}
/** the page to open after the reload that ends a reset, or putting it back (boot in shell.ts) */
function rsReload(show: "done" | "back") {
  try {
    sessionStorage.setItem("rsShow", show);
  }
  catch (e) {
    /* Home, then */
  }
  location.reload();
}
async function rsStart() {
  if (rsN0) {
    /* an old copy is deleted when it's looked at */
    void rsCopyGet();
  }
  let show: string | null = null;
  try {
    show = sessionStorage.getItem("rsShow");
    sessionStorage.removeItem("rsShow");
  }
  catch (e) {
    /* none */
  }
  if (show) {
    await rsPaintRows();
    openSettings("reset");
    rsDone(show === "back");
    return;
  }
  /* another device reset it: say so on this one for a day */
  const say = +LS.get("rsSay", "0");
  if (say && Date.now() - say < DAY && clSignedIn() && rsAt()) {
    banner("rst", "info", "Your progress was reset", "You did this on another device, so this one starts over too.", { label: "Put it back", fn: () => void rsUndo() });
  } else {
    LS.del("rsSay");
  }
}

/** a reset or its undo is under way: one at a time */
let rsNow = false;
/** nothing else may sync meanwhile. Waits for one that is */
async function rsAlone<T>(f: () => Promise<T>): Promise<T> {
  while (clBusy) {
    await new Promise(r => setTimeout(r, 50));
  }
  clBusy = true;
  const run = (async () => {
    try {
      return await f();
    }
    finally {
      clBusy = false;
    }
  })();
  /* a sync asked for meanwhile waits for this one (clSyncNext) */
  clRun = run.then(() => undefined, () => undefined);
  return run;
}

async function rsDoIt() {
  if (rsNow) {
    return;
  }
  rsNow = true;
  const inn = clSignedIn();
  const steps = inn ? ["Sending your last answers", "Keeping the old progress for 30 days", "Starting over"] : ["Keeping a copy for 30 days", "Starting over"];
  let n = 0;
  const step = () => rsStep("Resetting", steps, n++);
  const stop = (icon: string, t: string, p: string) => {
    rsNow = false;
    paintReset();
    rsSayBox(icon, t, p);
    $("rsx").scrollIntoView({ block: "center" });
  };
  step();
  if (inn) {
    /* everything is in the account first, so all of it can be put back */
    if (!await cloudSync(true) || (await clChanges()).length) {
      /* it found a reset made on another device, and the page is reloading for it */
      if (LS.get("rsN", "") === rsN0) {
        stop("cloud-off", "Nothing was reset", "Your last answers couldn’t reach your account. Try again in a moment.");
      }
      return;
    }
    step();
  }
  try {
    await rsCopyMake();
  }
  catch (e) {
    if (!inn) {
      stop("info", "Nothing was reset", "There’s no room on this device for the copy. Free some space, then try again.");
      return;
    }
  }
  await rsAlone(async () => {
    let at = rsAt();
    if (inn) {
      try {
        at = (await api<ResetResult>("POST", "/me/reset", { from: at } satisfies ResetBody)).reset;
      }
      catch (x) {
        const e = x as Error & { status?: number };
        stop("cloud-off", "Nothing was reset here", e.status ? "Your account answered: " + e.message + "." : "Your account didn’t answer. Try again. If the reset did reach it, this device starts over at its next sync.");
        return;
      }
    }
    step();
    await rsClear(at);
    rsReload("done");
  });
}

async function rsUndo() {
  if (rsNow || !await uiConfirm("Put your progress back?", "Your words, stamps and streak return. Anything you’ve done since the reset is kept too.", { ok: "Put it back", zi: "回" })) {
    return;
  }
  await rsPaintRows();
  const c = await rsCopyGet();
  const acct = clSignedIn() && rsFresh(rsAt());
  openSettings("reset");
  const stop = (icon: string, t: string, p: string) => {
    rsNow = false;
    paintReset();
    rsSayBox(icon, t, p);
    $("rsx").scrollIntoView({ block: "center" });
  };
  if (acct && !navigator.onLine) {
    stop("wifi-off", "You’re offline", "Your account has the old progress. Go online to put it back.");
    return;
  }
  if (!acct && !c) {
    stop("info", "There’s nothing to put back", "The copy on this device is gone. If you saved a backup file, restore it in Sync and backup.");
    return;
  }
  rsNow = true;
  const steps = ["Getting the old progress", "Adding what you’ve done since"];
  rsStep("Putting it back", steps, 0);
  try {
    if (acct) {
      /* what was done since is in the account before the two are put together */
      await cloudSync(true);
      const at = (await rsAlone(() => api<ResetResult>("POST", "/me/reset", { from: rsAt(), back: true, day: new Date(rsAt()).toLocaleDateString("sv") } satisfies ResetBody))).reset;
      if (at < rsAt()) {
        rsBack(at);
      }
      rsStep("Putting it back", steps, 1);
      if (!await cloudSync(true)) {
        throw new Error("your account has it all again, but it couldn’t be fetched yet: it comes with the next sync");
      }
      await rsDays();
      if (c && c.own === LS.get("own", "")) {
        rsExtras(c);
      }
      await rsCopyKeep();
    } else {
      rsStep("Putting it back", steps, 1);
      for (let x = c; x; x = x.prev) {
        await rsFromCopy(x);
      }
      await rsCopyDrop();
    }
    rsReload("back");
  }
  catch (e) {
    stop("cloud-off", "Not all of it is back", "Something went wrong: " + (e as Error).message + ".");
  }
}

/** signed out: the copy is put together with what was done since. The day log adds up, as another device's would */
async function rsFromCopy(c: RsCopy) {
  const { log, ...data } = c.data;
  await importProgress({ ...data, log: [] });
  const out = !clSignedIn();
  const td = today();
  for (const l of log || []) {
    await logEdit(l.id, now => {
      const was: LogDay = now || { id: l.id, n: 0, ok: 0 };
      /* closed halfway the last time: this day has them already */
      if (was.rb?.includes(c.t)) {
        return was;
      }
      const mn = ownN(was) + ownN(l);
      const mok = ownOk(was) + ownOk(l);
      const xn = (was.xn || 0) + (l.xn || 0);
      const xok = (was.xok || 0) + (l.xok || 0);
      /* signed in since: another device may have reported that day already (importProgress) */
      return { ...l, id: l.id, mn, mok, xn, xok, n: mn + xn, ok: mok + xok, rb: [...(was.rb || []), c.t], ...(!out && l.id < td ? { h: 1 } : {}) };
    });
  }
  if (out) {
    /* the days are the ones this device reported under its old id */
    LS.set("devId", c.dev);
  }
  rsExtras(c);
  LS.set("lastEdit", String(Date.now()));
}

/* ---------- the button: held for a second and a half ---------- */

const RS_HOLD = 1500;
let rsHeld = 0;
function rsHoldEnd() {
  clearTimeout(rsHeld);
  rsHeld = 0;
  $("rshold").classList.remove("on");
  $("rshl").textContent = "Hold to reset";
}
{
  const b = $("rshold");
  const down = (e: PointerEvent | KeyboardEvent) => {
    if (b.disabled || rsHeld || (e instanceof KeyboardEvent ? e.repeat || !/^( |Enter)$/.test(e.key) : e.button > 0)) {
      return;
    }
    if (e instanceof KeyboardEvent) {
      e.preventDefault();
    }
    b.classList.add("on");
    $("rshl").textContent = "Keep holding";
    rsHeld = window.setTimeout(() => {
      rsHoldEnd();
      void rsDoIt();
    }, RS_HOLD);
  };
  b.addEventListener("pointerdown", down);
  b.addEventListener("keydown", down);
  for (const ev of ["pointerup", "pointerleave", "pointercancel", "keyup", "blur"]) {
    b.addEventListener(ev, rsHoldEnd);
  }
  /* a long press on a phone would open the browser's own menu */
  b.oncontextmenu = e => e.preventDefault();
  /* a screen reader presses without a finger down, so it can't hold: it is asked instead */
  b.onclick = async e => {
    if (e.detail === 0 && !rsNow && await uiConfirm("Reset all progress?", "You can put it back until " + rsUntil(Date.now()) + ".", { ok: "Reset", danger: true })) {
      void rsDoIt();
    }
  };
}
$("rsrow").onclick = () => setPage("reset");
$("rsback").onclick = $("rsundo").onclick = () => void rsUndo();
$("rshome").onclick = () => {
  closeSettings();
  void home();
};
$("rsfile").onclick = () => $("exp").click();
