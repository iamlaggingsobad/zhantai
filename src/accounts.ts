/* Zhàntái · Accounts on this device (Settings › Sync and backup): switch between them, add one, remove one.

   Each account has a place of its own on the device, a number (ACCT in core.ts): its settings and marks in localStorage,
   its answers in a database (db.ts). Place 0 is the storage the app always had, so nothing moves when the app is updated.
   A switch writes the other number and reloads the page: all or nothing, and no screen ever holds two people's progress.
   A tab left open stays with its account. What a place holds only leaves it by syncing with its own account.

   Shared: the books and their audio (each account keeps a list of those it has, bookOn), the scans, lessons and recordings
   (shown only to an account that may read them; kept while any account here may), and the device's own settings.

   LS accts lists them, by place, for the rows in Settings. Someone whose session ended stays listed, and their progress
   stays, until they sign in again or are removed. Signing in as somebody else never adds one person's progress to
   another's: only progress of no account at all joins the first one signed in to. */

interface AcInfo {
  /** AccountUser.id; "" while it's nobody's account */
  id: string;
  name: string;
  mail: string;
  /** when it last synced, and how much hadn't when it was left */
  last: number;
  wait: number;
}
const AC_MAX = 5;
const acInfo = (): Record<string, AcInfo> => {
  try {
    const o = JSON.parse(LS.get("accts", "{}")) as Record<string, AcInfo> | null;
    return o && typeof o === "object" && !Array.isArray(o) ? o : {};
  }
  catch (e) {
    return {};
  }
};
const acSave = (o: Record<string, AcInfo>) => LS.set("accts", JSON.stringify(o));
/** the places in use, the open one always */
const acPlaces = () => [...new Set([...Object.keys(acInfo()).map(Number), ACCT])].sort((a, b) => a - b);
const acOthers = () => Object.keys(acInfo()).map(Number).filter(n => n !== ACCT);
/** something another place keeps */
const acRaw = (n: number, k: string): string | null => {
  try {
    return localStorage.getItem(lsKey(k, n));
  }
  catch (e) {
    return null;
  }
};
/** is this book on another account's list too? */
const acHave = (id: string) => acOthers().some(n => {
  const l = lsList(acRaw(n, "bookOn"));
  return !l || l.includes(id);
});

/** writes down who has this place, for the list. wait: how much of it isn't in the account yet */
function acNote(wait?: number) {
  /* removed, and only waiting to be emptied: a sync that ends now must not list it again */
  if (acRm().includes(ACCT)) {
    return;
  }
  const all = acInfo();
  const u = clUser();
  const was = all[ACCT] as AcInfo | undefined;
  const id = (clSignedIn() && u && u.id) || LS.get("own", "");
  if (!clSignedIn() && !id && !acOthers().length) {
    /* nobody's, and nobody else here */
    if (was) {
      acSave({});
    }
    return;
  }
  const same = was && was.id === id ? was : undefined;
  const name = clSignedIn() && u ? u.name || u.nickname || "Sync code account" : same?.name || LS.get("idName", "") || "This device";
  all[ACCT] = { id, name, mail: clSignedIn() && u ? u.email || "" : same?.mail || "", last: +LS.get("clLast", "0") || same?.last || 0, wait: wait ?? same?.wait ?? 0 };
  acSave(all);
}

/** what this account has here that its account doesn't: answers, or else other changes. Signed out, what was sent is
    forgotten (cloud.ts), so a change since the last sync (a lesson, a stamp, a note) counts as one */
async function acWaiting() {
  return (await revsQueued()).length || (clSignedIn() ? (await clChanges()).length : +(+LS.get("lastEdit", "0") > (acInfo()[ACCT]?.last || 0)));
}
/** the same for another place: what was noted when it was left, or more if a tab is still open on it */
async function acWaitingIn(n: number) {
  const noted = acInfo()[n]?.wait || 0;
  const db = n ? await dbAcct(n) : await dbp;
  try {
    const q = await new Promise<number>((res, rej) => {
      const r = db.transaction("revs", "readonly").objectStore("revs").index("q").count();
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    return Math.max(noted, q);
  }
  finally {
    if (n) {
      db.close();
    }
  }
}

/* ---------- going from one to another ---------- */

/* what the page paints before the app starts (index.html's head script) is kept once: the open account's. A switch puts the
   other one's in its place. rideln: the line's colours; accV: the accent colour */
const AC_FIRST = ["rideln", "accV"];

function acOver(a: string, b: string, line: string, p: number) {
  const el = $("swo");
  const st = (name: string) => '<span class="swo-s"><span class="sav" aria-hidden="true">' + escH(([...name.trim()][0] || "?").toUpperCase()) + "</span>" + escH(name) + "</span>";
  el.innerHTML = '<div class="swo-b"><div class="swo-l">' + st(a) + '<span class="swo-r"><i style="--p:' + p + '"></i></span>' + st(b) + "</div><p>" + escH(line) + "</p></div>";
  el.classList.remove("hid");
}
const acOverEnd = () => $("swo").classList.add("hid");

/** opens place `to`: writes it down and reloads. say: what the start then does (acStart) */
async function acGo(to: number, say: string) {
  /* a sync on its way ends first, or its answer would be lost; not for longer than it is worth waiting */
  for (let i = 0; clBusy && i < 100; i++) {
    await new Promise(r => setTimeout(r, 50));
  }
  for (const k of AC_FIRST) {
    const mine = LS.get(k, null);
    if (mine != null) {
      LS.set("#" + ACCT + ":" + k, mine);
    }
    const next = acRaw(0, "#" + to + ":" + k);
    if (next != null) {
      LS.set(k, next);
    } else {
      LS.del(k);
    }
  }
  try {
    sessionStorage.setItem("acSay", say);
  }
  catch (e) {
    /* it opens without a word */
  }
  LS.set("acctAt", String(to));
  location.reload();
}

let acBusy = false;
/** one switch, sign-in or removal at a time */
async function acOnce(f: () => Promise<unknown>) {
  if (acBusy) {
    return;
  }
  acBusy = true;
  try {
    await f();
  }
  finally {
    acBusy = false;
  }
}

/** the same person: the same account, or the same Google address with a new one (the old one was deleted). Else what is
    here for the deleted account could never be opened again */
const acSame = (i: { id: string; mail: string } | undefined, u: AccountUser) => !!i && !!u.id && !!i.id && (i.id === u.id || (!!i.mail && i.mail === u.email));
/* what was sent and fetched is only true of the account it was sent to */
const AC_SENT = ["clSent", "clSince", "clInit", "clLast", "clDecks", "clRevSince", "clRevFull", "rsAt"];

const acAnswers = (n: number, name: string) => n === 1 ? "1 of " + name + "’s answers isn’t" : n + " of " + name + "’s answers aren’t";

/** a tap on someone in the list */
async function acChange(to: number) {
  const all = acInfo();
  const him = all[to];
  if (!him || to === ACCT) {
    return;
  }
  if (him.id && !acRaw(to, "clTok")) {
    /* their session ended: their progress stays shut until they sign in again */
    if (!navigator.onLine) {
      toast("Go online to sign in again", 3000);
      return;
    }
    acAgain = him.name;
    setPage("add");
    return;
  }
  acNote();
  const me = acInfo()[ACCT]?.name || "This device";
  if (clSignedIn() && navigator.onLine) {
    acOver(me, him.name, "Sending " + me + "’s last answers", .4);
    await cloudSync(true);
  }
  const left = await acWaiting();
  acNote(left);
  if (left && clSignedIn()) {
    acOverEnd();
    const ok = await uiConfirm(navigator.onLine ? me + " couldn’t sync" : "You’re offline", acAnswers(left, me) + " in the account yet. They stay safe on this device and sync the next time you open " + me + " here, online.", { ok: "Switch anyway", cancel: "Stay", zi: "換" });
    if (!ok) {
      return;
    }
  }
  acOver(me, him.name, "Opening " + him.name + "’s progress", 1);
  await acGo(to, "open");
}

/* ---------- signing in ---------- */

/** Settings is at Add an account, or at the sync code page opened from it */
let acAdding = false;
/** whose session ended, when that is why Add an account is open */
let acAgain = "";

/** ends a session that isn't the open one, on the server */
const acLogout = (tok: string | null) => {
  if (tok) {
    void fetch(CL.api + "/auth/logout", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + tok }, body: "{}", keepalive: true }).catch(() => undefined);
  }
};
const acFull = () => acPlaces().length >= AC_MAX;

/** Someone signed in. True: they have a place of their own, and the page is reloading there. False: it's this place's
    account, or its first */
async function acSignedIn(r: SignInResult, code?: string): Promise<boolean> {
  const u = r.user || {} as AccountUser;
  const all = acInfo();
  if (sbxOn()) {
    return false;
  }
  if (clSignedIn() && !clUser()?.id) {
    /* signed in since before accounts had an id */
    await rsOwn();
  }
  const own = LS.get("own", "") || (all[ACCT] as AcInfo | undefined)?.id || (clSignedIn() && clUser()?.id) || "";
  const again = acSame({ id: own, mail: (clSignedIn() && clUser()?.email) || all[ACCT]?.mail || "" }, u);
  if (u.id ? again : !clSignedIn()) {
    if (u.id && u.id !== own) {
      clForget();
      return false;
    }
    if (clSignedIn()) {
      /* already open: the new session isn't needed */
      acLogout(r.token);
      toast((u.name || u.nickname || "That account") + " is already open");
      setPage("sync");
      return true;
    }
    return false;
  }
  const there = acOthers().find(n => all[n].id === u.id) ?? acOthers().find(n => acSame(all[n], u));
  if (there == null && !clSignedIn() && !own) {
    return false;
  }
  if (there == null && acFull()) {
    acLogout(r.token);
    throw new Error(AC_MAX + " accounts is the most this device keeps. Remove one first");
  }
  acNote(await acWaiting());
  let to = there ?? 0;
  if (there == null) {
    /* not on the list, but somebody's (the list couldn't be saved): never emptied for someone else */
    while (acPlaces().includes(to) || (!acRm().includes(to) && (acRaw(to, "own") || acRaw(to, "clTok") || acRaw(to, "lastEdit")))) {
      to++;
    }
    await acWipe(to);
    if (!booksOn()) {
      /* from now on each account has its list: this one keeps every book that is here */
      LS.set("bookOn", JSON.stringify((await dbAll("decks")).map(d => d.id)));
    }
  } else {
    acLogout(acRaw(to, "clTok"));
    if (all[there].id !== u.id) {
      AC_SENT.forEach(k => localStorage.removeItem(lsKey(k, to)));
    }
  }
  const name = u.name || u.nickname || "Sync code account";
  const list = { ...acInfo(), [to]: { id: u.id || "", name, mail: u.email || "", last: 0, wait: 0 } };
  const put: Record<string, string> = { clTok: r.token, clUser: JSON.stringify(u), own: u.id || "", ...(code ? { clCode: code } : {}), ...(there == null ? { bookOn: "[]", acNew: "1", stamps: "{}", ...(u.reset ? { rsAt: String(u.reset) } : {}) } : {}) };
  try {
    for (const k in put) {
      localStorage.setItem(lsKey(k, to), put[k]);
    }
    localStorage.setItem("accts", JSON.stringify(list));
    lsHeld.delete("accts");
  }
  catch (e) {
    if (there == null) {
      await acWipe(to);
    }
    acLogout(r.token);
    throw new Error("there’s no room on this device for another account", { cause: e });
  }
  acOver(acInfo()[ACCT].name, name, there == null ? "Getting " + name + "’s progress" : name + " is already on this device", 1);
  await acGo(to, code && acNewCode ? "code" : "open");
  return true;
}
/** the code was just made: it's shown once the new account is open */
let acNewCode = false;

/** Add an account, as its page opens */
function paintAdd() {
  const me = acInfo()[ACCT]?.name || clUser()?.name || clUser()?.nickname || "This account";
  const off = !navigator.onLine;
  $("adt").textContent = acAgain ? "Sign in as " + acAgain + " again" : "Sign in with the other account";
  $("adp").textContent = acAgain ? acAgain + " was signed out on this device. Sign in again to open it. The progress here is kept." : "It opens its own progress. " + me + "’s stays apart, and stays on this device.";
  $("adx").classList.toggle("hid", !off);
  $("adnew").disabled = $("adhave").disabled = off;
  $("gbtn3").classList.toggle("hid", off || !CL.gid);
  $("ado").textContent = CL.gid ? "No Google account?" : "Use a sync code.";
  if (!off) {
    void gButton("gbtn3");
  }
}
/** the sync code page says where the progress of that code goes */
function paintCodePage() {
  const me = acInfo()[ACCT]?.name || "This account";
  $("scwb").textContent = acAdding ? "It opens its own progress." : "Your progress here is kept.";
  $("scwt").textContent = acAdding ? " " + me + "’s stays apart, and stays on this device." : !clSignedIn() && LS.get("own", "") ? " Another account’s code opens its own progress, apart from " + me + "’s." : " It joins the progress of the account this code belongs to.";
  $("scgo").textContent = acAdding ? "Add this account" : "Bring my progress here";
}
for (const ev of ["online", "offline"]) {
  addEventListener(ev, () => {
    if (setPg === "add") {
      paintAdd();
    }
  });
}

/* ---------- the list in Settings ---------- */

const acAgo = (t: number) => {
  const m = Math.round((Date.now() - t) / 6e4);
  return m < 2 ? "just now" : m < 60 ? m + " min ago" : m < 1440 ? plural(Math.round(m / 60), "hour") + " ago" : plural(Math.round(m / 1440), "day") + " ago";
};
/** the accounts above the open one's own rows. Only one, signed out: nothing to choose from, so no list */
function paintAccts() {
  const show = !sbxOn() && (clSignedIn() || acOthers().length > 0);
  $("acwrap").classList.toggle("hid", !show);
  $("acct").classList.toggle("many", show);
  $("acout").textContent = show ? "Remove from this device" : "Sign out";
  if (!show) {
    return;
  }
  const all = acInfo();
  const u = clUser();
  const inn = clSignedIn();
  if (inn) {
    $("acmy").textContent = ((u && (u.name || u.nickname)) || "This") + (u && (u.name || u.nickname) ? "’s" : "") + " account";
  }
  const row = (n: number) => {
    const me = n === ACCT;
    const i = all[n] as AcInfo | undefined;
    const out = me ? !inn && !!i?.id : !!i?.id && !acRaw(n, "clTok");
    const name = (me && inn && u && (u.name || u.nickname)) || i?.name || (inn ? "Sync code account" : "This device");
    const late = !me && !out && i && i.wait > 0;
    const line = out ? "Signed out. Sign in again" : me ? (inn ? (u && u.email) || "Sync code account" : "Only on this device") : late ? plural(i.wait, "answer") + " waiting to sync" : !i?.id ? "Only on this device" : i.last ? "Synced " + acAgo(i.last) : "Not synced yet";
    const r = document.createElement("div");
    r.className = "ac-r" + (me ? " me" : "");
    r.innerHTML = '<button class="snr" type="button"' + (me ? ' aria-current="true"' : "") + '><span class="sav" data-c="' + n % 3 + '" aria-hidden="true"></span><span class="snr-t"><b></b><small></small></span></button>'
      + (me ? '<span class="ac-ok">' + ic("check") + "Open</span>" : '<button class="ib" type="button">' + ic("trash") + "</button>");
    r.querySelector(".sav")!.textContent = ([...name.trim()][0] || "?").toUpperCase();
    r.querySelector("b")!.textContent = name;
    const s = r.querySelector("small")!;
    s.textContent = line;
    s.className = out ? "bad" : late ? "wait" : "";
    r.querySelector<HTMLElement>(".snr")!.onclick = () => void acOnce(() => acChange(n));
    const rm = r.querySelector<HTMLElement>(".ib");
    if (rm) {
      rm.setAttribute("aria-label", "Remove " + name + " from this device");
      rm.onclick = () => void acOnce(() => acDrop(n));
    }
    return r;
  };
  const rows = acPlaces().filter(n => n !== ACCT || inn || all[n]).map(row);
  if (inn && !acFull()) {
    const b = document.createElement("button");
    b.className = "snr ac-add";
    b.type = "button";
    b.innerHTML = '<span class="zi" aria-hidden="true">' + ic("plus") + '</span><span class="snr-t"><b>Add an account</b><small>Its progress is kept apart</small></span>';
    b.onclick = () => {
      acAgain = "";
      setPage("add");
    };
    rows.push(b as unknown as HTMLDivElement);
  }
  $("acls").replaceChildren(...rows);
  if (acPlaces().length > 1) {
    $("sas").textContent += " · " + acPlaces().length + " accounts";
  }
}

/* ---------- removing one ---------- */

async function acDrop(n: number) {
  const me = n === ACCT;
  if (me) {
    acNote();
  }
  const i = acInfo()[n] as AcInfo | undefined;
  const name = i?.name || "This device";
  let left = me ? 0 : await acWaitingIn(n);
  if (me) {
    if (clSignedIn() && navigator.onLine) {
      toast("Syncing first…");
      await cloudSync(true);
    }
    left = await acWaiting();
    acNote(left);
  }
  /* the account can't bring these back */
  const only = [acRaw(n, "idPhoto") ? "The photo on the ID card" : "", /\[\[/.test(acRaw(n, "bpHl") || "") ? "highlights in the book pages" : ""].filter(Boolean).join(" and ");
  const too = only ? "\n\n" + only[0].toUpperCase() + only.slice(1) + (/ and |s in /.test(only) ? " are" : " is") + " only on this device, so " + (/ and |s in /.test(only) ? "they go" : "it goes") + " too." : "";
  /* decks of their own that nobody else here has: no account keeps the cards */
  const on = lsList(acRaw(n, "bookOn"));
  const own = acOthers().length || !me ? (await tx("decks", "readonly", o => o.getAll() as IDBRequest<Deck[]>)).filter(d => d.pre === false && on?.includes(d.id) && !acPlaces().some(x => x !== n && (lsList(acRaw(x, "bookOn")) || [d.id]).includes(d.id))) : [];
  const decks = own.length ? "\n\n" + (own.length === 1 ? "The deck “" + own[0].name + "” is" : own.length + " decks they imported are") + " only on this device, so " + (own.length === 1 ? "it goes" : "they go") + " too." : "";
  const nobody = !i?.id;
  const body = nobody ? "This progress is in no account, only on this device: removing it deletes it for good. Save a backup first if you want to keep it." + decks
    : left ? acAnswers(left, name) + " in the account yet. If you remove " + name + " now, they’re lost. " + (!acRaw(n, "clTok") ? "Sign in as " + name + " again first to keep them." : me ? "Go online first to keep them." : "Open " + name + " online first to keep them.") + too + decks
      : name + "’s progress on this device is deleted. It stays in the account, so signing in again brings it back." + too + decks;
  const ok = await uiConfirm("Remove " + name + " from this device?", body, { ok: left && !nobody ? "Remove, lose " + left : "Remove", cancel: left || nobody ? "Keep" : "Cancel", danger: true, zi: "移" });
  if (!ok) {
    return;
  }
  acLogout(acRaw(n, "clTok"));
  const all = acInfo();
  delete all[n];
  const rest = Object.keys(all).map(Number);
  const to = rest.find(x => !all[x].id || acRaw(x, "clTok")) ?? rest[0] ?? 0;
  if (me) {
    /* first where to go, so another tab open on this account starts there too */
    LS.set("acctAt", String(to));
  }
  /* the rest is done at the next start when it's the open one, and finished there if the app is closed halfway */
  LS.set("acctRm", JSON.stringify([...acRm(), n]));
  acSave(all);
  if (!me) {
    await acRmAll();
    paintAcct();
    toast(name + " is removed from this device", 3000);
    return;
  }
  await acGo(to, rest.length ? "gone:" + name : "");
}
const acRm = () => (lsList(LS.get("acctRm", null)) || []).map(Number);
/** empties the places on the list of removed ones. True: the open one was among them */
async function acRmAll() {
  let mine = false;
  for (const n of acRm()) {
    if (!acInfo()[n]) {
      await acWipe(n);
      mine ||= n === ACCT;
    }
    LS.set("acctRm", JSON.stringify(acRm().filter(x => x !== n)));
  }
  LS.del("acctRm");
  return mine;
}

/** empties place n: its keys, its answers, its copy from a reset, and the books and pages nobody else here has */
async function acWipe(n: number) {
  const all = await tx("decks", "readonly", o => o.getAll() as IDBRequest<Deck[]>);
  const l = lsList(acRaw(n, "bookOn"));
  const others = Object.keys(acInfo()).map(Number).filter(x => x !== n);
  for (const d of all) {
    /* the last account to go leaves the books: they are the device's again */
    if (others.length && l && l.includes(d.id) && !others.some(x => (lsList(acRaw(x, "bookOn")) || [d.id]).includes(d.id))) {
      await tx("media", "readwrite", o => o.delete(IDBKeyRange.bound(d.id + "|", d.id + "|\uffff")));
      await tx("decks", "readwrite", o => o.delete(d.id));
    } else if (!n && d.src && d.src !== d.name) {
      /* the first place's renames are in the books themselves */
      await tx("decks", "readwrite", o => o.put({ ...d, name: d.src }));
    }
  }
  if (n) {
    await new Promise<void>(res => {
      const r = indexedDB.deleteDatabase("zhantai-acct-" + n);
      /* blocked: another tab has it open, and it goes once that tab lets go */
      r.onsuccess = r.onerror = r.onblocked = () => res();
    });
  } else {
    const d = await dbp;
    await new Promise<void>((res, rej) => {
      const t = d.transaction(OWN_STORES, "readwrite");
      OWN_STORES.forEach(s => t.objectStore(s).clear());
      t.oncomplete = () => res();
      t.onabort = t.onerror = () => rej(t.error || new Error("the browser refused to clear it"));
    });
  }
  if (n === ACCT) {
    [lsHeld, dbHeld.prog, dbHeld.log, dbHeld.revs].forEach(h => h.clear());
  }
  const pre = "@" + n + ":";
  for (const k of Object.keys(localStorage)) {
    if (k.startsWith("#" + n + ":") || (n ? k.startsWith(pre) : !/^[@#]/.test(k) && !LS_DEVICE.test(k))) {
      localStorage.removeItem(k);
    }
  }
  await rsDb("readwrite", o => o.delete("me" + (n || ""))).catch(() => undefined);
  await acPages();
}

/** the scans, lessons and recordings on this device: only what an account here may still read stays (book-pages.ts) */
async function acPages(mine?: BooksResult["vols"]) {
  try {
    if (!("caches" in window) || !await caches.has(BP_CACHE)) {
      return;
    }
    const may = acPlaces().map(n => {
      try {
        return n === ACCT && mine ? mine : (acRaw(n, "clTok") && JSON.parse(acRaw(n, "books") || "{}") || {}) as BooksResult["vols"];
      }
      catch (e) {
        return {};
      }
    });
    if (!may.some(v => Object.keys(v).length)) {
      await caches.delete(BP_CACHE);
      return;
    }
    const c = await caches.open(BP_CACHE);
    for (const r of await c.keys()) {
      const m = /\/books\/(\w+)\/\d+\?r=(\w+)$/.exec(r.url);
      if (!m || !may.some(v => v[m[1]] && v[m[1]].rev === m[2])) {
        await c.delete(r);
      }
    }
  }
  catch (e) {
    /* no cache storage: nothing kept */
  }
}

/* ---------- the books of an account that is new here ---------- */

/** books another account downloaded, that this one could have without downloading them: not someone's own decks */
const acBooksHere = async () => {
  const on = booksOn();
  return on ? (await tx("decks", "readonly", o => o.getAll() as IDBRequest<Deck[]>)).filter(d => d.pre !== false && !on.includes(d.id)) : [];
};
/** a book already on the device goes on this account's list instead of being downloaded again. name: its file's */
async function acTake(name: string) {
  const base = nk(name.replace(/\.[^.]+$/, ""));
  const d = (await acBooksHere()).find(x => (nk(x.src || "") === base || nk(x.name) === base) && x.cards.some(c => c.a));
  if (d) {
    bookList(d.id, true);
    markLive(d.src || d.name);
  }
  return !!d;
}

/* ---------- a book two accounts have, updated ----------
   Progress is kept by a card's place in the book, and an update can move the cards (anki-import.ts moves the open
   account's). The other accounts' moves with it: a note in zhantai-copy says what is left to do, so closing the app in the
   middle can't leave a word with another's progress. */

interface AcMove {
  id: "move";
  t: number;
  deck: string;
  was: string[];
  now: string[];
  left: number[];
}
async function acMoveNote(deck: string, was: string[], now: string[]) {
  /* there is one note: what it still says is done first */
  await acMove();
  if (LS.get("acctMv", "")) {
    throw new Error("another account’s progress couldn’t be saved, so the book wasn’t updated. Free some space, then try again");
  }
  const left = acOthers();
  if (!left.length || was.join("\n") === now.join("\n")) {
    return;
  }
  await rsDb("readwrite", o => o.put({ id: "move", t: Date.now(), deck, was, now, left } satisfies AcMove));
  LS.set("acctMv", "1");
}
async function acMove() {
  if (!LS.get("acctMv", "")) {
    return;
  }
  const m = await rsDb("readonly", o => o.get("move") as IDBRequest<AcMove | undefined>);
  const d = m && await tx("decks", "readonly", o => o.get(m.deck) as IDBRequest<Deck | undefined>);
  const failed: number[] = [];
  let why: unknown;
  /* else closed before the new book was saved: the old order still holds */
  if (m && d && d.cards.map(kk).join("\n") === m.now.join("\n")) {
    const move = <T,>(R: Record<string, T> | undefined) => {
      /* as the import does it, also for two cards with the same key */
      const by = new Map<string, T>();
      m.was.forEach((k, i) => {
        if (R?.[i]) {
          by.set(k, R[i]);
        }
      });
      const o: Record<string, T> = {};
      m.now.forEach((k, i) => {
        const r = by.get(k);
        if (r) {
          o[i] = r;
        }
      });
      return o;
    };
    const one = async (n: number) => {
      const db = n ? await dbAcct(n) : await dbp;
      await new Promise<void>((res, rej) => {
        const t = db.transaction("prog", "readwrite");
        const o = t.objectStore("prog");
        const g = o.get(m.deck) as IDBRequest<Prog & { mv?: number } | undefined>;
        g.onsuccess = () => {
          const p = g.result;
          /* mv: already moved, when this is done over */
          if (p && p.mv !== m.t) {
            o.put({ ...p, c: move(p.c), m: Object.fromEntries(Object.entries(p.m || {}).map(([k, R]) => [k, move(R)])), ...(p.u ? { u: move(p.u) } : {}), mv: m.t });
          }
        };
        t.oncomplete = () => res();
        t.onabort = t.onerror = () => rej(t.error || new Error("the browser refused the save"));
      });
      if (n) {
        db.close();
      }
    };
    for (const n of m.left) {
      if (!acInfo()[n]) {
        continue;
      }
      try {
        await one(n);
      }
      catch (e) {
        failed.push(n);
        why = e;
      }
    }
    /* a tab open on one of them has the old order in memory */
    LS.set("acBook", String(m.t));
  }
  if (m && failed.length) {
    /* the rest waits for the next start. The open account's can't: its words would show another word's progress */
    await rsDb("readwrite", o => o.put({ ...m, left: failed }));
    if (failed.includes(ACCT)) {
      throw why;
    }
    return;
  }
  await rsDb("readwrite", o => o.delete("move"));
  LS.del("acctMv");
}
addEventListener("storage", e => {
  /* a tab left open on an account that is removed in another one: it must not write there any more, the place is free for
     somebody else */
  if (e.key === "acBook" || (e.key === "acctRm" && (lsList(e.newValue) || []).map(Number).includes(ACCT))) {
    location.reload();
  }
});

/* ---------- at the start ---------- */

/** before any screen is drawn (boot in shell.ts): finishes what was left halfway, and fetches a new account's progress.
    False: the page is reloading */
async function acStart(): Promise<boolean> {
  await acMove();
  /* the app went back to a version without accounts for a while, and somebody used it: that one only knows the first place,
     so it isn't free */
  if (ACCT && !acInfo()[0] && !acRm().includes(0) && (acRaw(0, "clTok") || acRaw(0, "lastEdit"))) {
    let u: Partial<AccountUser> = {};
    try {
      u = JSON.parse(acRaw(0, "clUser") || "{}") as Partial<AccountUser>;
    }
    catch (e) {
      /* listed without a name */
    }
    acSave({ ...acInfo(), 0: { id: acRaw(0, "own") || u.id || "", name: u.name || u.nickname || acRaw(0, "idName") || "This device", mail: u.email || "", last: +(acRaw(0, "clLast") || 0), wait: 0 } });
  }
  if (acRm().length && await acRmAll()) {
    /* the settings were read before they went */
    location.reload();
    return false;
  }
  if (LS.get("acNew", "")) {
    const name = acInfo()[ACCT]?.name || "the account";
    acOver("", name, "Getting " + name + "’s progress", 1);
    const got = navigator.onLine && await Promise.race([cloudSync(true), new Promise<undefined>(r => setTimeout(r, 30e3))]);
    if (!booksOn()?.length) {
      /* new to all of it, or its books aren't here: the ones that are, so there is something to ride */
      (await acBooksHere()).forEach(d => bookList(d.id, true));
    }
    if (got) {
      LS.del("acNew");
    }
    acOverEnd();
  }
  return true;
}
/** and once it is: whose progress this is */
function acSaid() {
  let say = "";
  try {
    say = sessionStorage.getItem("acSay") || "";
    sessionStorage.removeItem("acSay");
  }
  catch (e) {
    /* nothing to say */
  }
  const name = acInfo()[ACCT]?.name;
  if (!say || !name) {
    return;
  }
  if (say === "code") {
    openSettings("sync");
    codeDlg(true);
  } else {
    toast((say.startsWith("gone:") ? say.slice(5) + " is removed. " : "") + name + "’s progress is open", 3000);
  }
}
