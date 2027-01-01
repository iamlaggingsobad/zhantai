/* LearnTW · The sandbox: a testing panel for making a state by hand (presets, a station, a streak, reviews due, a fake
   date), saving it as a seed (a short code or a file) and loading that seed on another device, such as a phone on the
   Next site. Shown on this PC (localhost) and the phone preview links (wip-…); on Next only after the owner's unlock
   link from the admin panel; never on the live site.
   Loaded first, before every other script, so the fake date is in place before anything reads the clock.
   Sections: presets (an extensive list, each from a wiped device), edits, a fake date, tutorials again, books and the
   offline copy removed (to test downloads), sync with a throwaway test account, checks that progress is saved, seeds.
   Sync guard: on a signed-in device, starting the sandbox syncs once, then signs this device out, keeping the session
   aside, so no test data can reach the account; cloud.ts refuses every request while it is on, except for a test
   account made here. Leaving wipes the test data, deletes the test account, signs back in and pulls the real progress
   back from the account. */

/* (the panel sits under the app's dialogs, z-index 30, which ask before each change) */
/* the sandbox's own hosts; Playwright (navigator.webdriver) gets it only when a test asks, so other tests never see it.
   Open on this PC and the phone preview links (only kleo makes those). Next is public (beta testers): there the panel
   needs the owner's unlock (sbxUnlocked). The live site never has it. */
const SBX_OPEN = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) || /^wip-[a-z0-9-]+(-learntw\.|\.zhantai-app\.)/.test(location.hostname);
const SBX_NEXT = /^next(-learntw\.|\.zhantai-app\.)/.test(location.hostname);
const SBX = (SBX_OPEN || SBX_NEXT) && (!navigator.webdriver || sbxLs("sbxT") === "1");
/* the public half of the key that signs unlock links (SANDBOX_KEY of the admin panel, server/src/admin/sandbox.ts) */
const SBX_PUB: JsonWebKey = { kty: "EC", crv: "P-256", x: "pn04-h0Rc4PsSUZZYMogul9HcqsfxyxvxifE0hj-9WY", y: "3MeXb2ceHaqsXUmJxeI61Rd2KlIEg8dWnr6l6xzeIU0" };

function sbxLs(k: string): string | null {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
}
/* sbxAt: the account it was started on. A tab left open on another one isn't in the sandbox. This file loads before core.ts,
   so it reads which account that is (ACCT there) by itself */
const sbxHere = sbxLs("acctAt") || "0";
const sbxOn = () => SBX && sbxLs("sbxOn") === "1" && (sbxLs("sbxAt") || "0") === sbxHere;

/* the fake date: Date.now() and new Date() run ahead by sbxDt ms. Set before a reload, so every screen agrees. Only
   while the sandbox is on, when sync is paused: a fake time never reaches an account. */
const SBX_DT = sbxOn() ? (+(sbxLs("sbxDt") || 0) || 0) : 0;
if (SBX_DT) {
  const RealDate = Date;
  type DArgs = [number, number, number?, number?, number?, number?, number?];
  class SbxDate extends RealDate {
    constructor(...a: unknown[]) {
      if (a.length === 0) {
        super(RealDate.now() + SBX_DT);
      } else if (a.length === 1) {
        super(a[0] as string | number | Date);
      } else {
        super(...(a as DArgs));
      }
    }
    static override now() {
      return RealDate.now() + SBX_DT;
    }
  }
  (globalThis as unknown as { Date: DateConstructor }).Date = SbxDate as unknown as DateConstructor;
}

/* ---------- the event log, and what the sandbox fakes from the start (only while it is on) ---------- */

/* the last 60 events (sync, saves, network, errors), kept across reloads so a closed app's story survives */
const SBX_EV_MAX = 60;
function sbxEv(kind: string, text: string) {
  if (!sbxOn()) {
    return;
  }
  try {
    const a = JSON.parse(sbxLs("sbxEv") || "[]") as [number, string, string][];
    a.push([Date.now(), kind, text.slice(0, 200)]);
    localStorage.setItem("sbxEv", JSON.stringify(a.slice(-SBX_EV_MAX)));
  } catch {
    /* a full or broken store: the log just misses this one */
  }
}

/** the network as the app sees it: normal, offline (every request fails, navigator.onLine false), slow (3 s more per
    request) or down (the account server answers 503) */
type SbxNet = "normal" | "offline" | "slow" | "down";
let sbxNet: SbxNet = sbxOn() ? (sbxLs("sbxNet") || "normal") as SbxNet : "normal";
/* full storage: every IndexedDB save is refused as if the disk were full */
let sbxFull = sbxOn() && sbxLs("sbxFull") === "1";
const SBX_UA: Record<string, string> = {
  iphone: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
  android: "Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
};

if (sbxOn()) {
  const realFetch = window.fetch.bind(window);
  const short = (u: string) => u.replace(/^https?:\/\/[^/]+/, "").slice(0, 80);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (sbxNet === "offline") {
      sbxEv("net", "blocked, offline: " + short(url));
      throw new TypeError("Failed to fetch");
    }
    if (sbxNet === "slow") {
      await new Promise(r => setTimeout(r, 3000));
    }
    if (sbxNet === "down" && new URL(url, location.href).origin !== location.origin) {
      sbxEv("net", "server down (503): " + short(url));
      return new Response(JSON.stringify({ error: "the server is down (sandbox)" }), { status: 503, headers: { "Content-Type": "application/json" } });
    }
    return realFetch(input, init);
  };
  const on = Object.getOwnPropertyDescriptor(Navigator.prototype, "onLine");
  Object.defineProperty(navigator, "onLine", { configurable: true, get: () => sbxNet !== "offline" && (on && on.get ? on.get.call(navigator) as boolean : true) });
  const ua = SBX_UA[sbxLs("sbxDev") || ""];
  if (ua) {
    Object.defineProperty(navigator, "userAgent", { configurable: true, get: () => ua });
    Object.defineProperty(navigator, "maxTouchPoints", { configurable: true, get: () => 5 });
  }
  /* saves: refused while storage is "full", else counted into the log once a second */
  const counts: Record<string, number> = {};
  let flush = 0;
  const count = (s: string) => {
    counts[s] = (counts[s] || 0) + 1;
    if (!flush) {
      flush = window.setTimeout(() => {
        sbxEv("save", Object.keys(counts).map(k => k + " ×" + counts[k]).join(", "));
        for (const k in counts) {
          delete counts[k];
        }
        flush = 0;
      }, 1000);
    }
  };
  const P = IDBObjectStore.prototype;
  const realPut = P.put;
  P.put = function (this: IDBObjectStore, ...a: [unknown, IDBValidKey?]) {
    if (sbxFull) {
      sbxEv("save", "refused, storage full: " + this.name);
      throw new DOMException("The quota has been exceeded (sandbox).", "QuotaExceededError");
    }
    count(this.name);
    return realPut.apply(this, a);
  };
  addEventListener("error", e => sbxEv("error", e.message || "a file failed to load"));
  addEventListener("unhandledrejection", e => sbxEv("error", String((e.reason as Error | undefined)?.message || e.reason)));
  addEventListener("online", () => sbxEv("net", "online"));
  addEventListener("offline", () => sbxEv("net", "offline"));
  document.addEventListener("visibilitychange", () => sbxEv("app", document.visibilityState === "hidden" ? "hidden (closed or switched away)" : "back"));
  sbxEv("app", "started" + (SBX_DT ? ", date +" + Math.round(SBX_DT / 864e5) + " days" : "") + (sbxNet !== "normal" ? ", network " + sbxNet : "") + (ua ? ", as " + sbxLs("sbxDev") : "") + (sbxFull ? ", storage full" : ""));
}

/* the network changes at once: going back online fires "online", so the app syncs as it would for real */
function sbxSetNet(n: SbxNet) {
  const was = sbxNet;
  sbxNet = n;
  localStorage.setItem("sbxNet", n);
  sbxEv("net", "set to " + n);
  if (was === "offline" && n !== "offline") {
    dispatchEvent(new Event("online"));
  } else if (n === "offline" && was !== "offline") {
    dispatchEvent(new Event("offline"));
  }
}
function sbxSetFull(on: boolean) {
  sbxFull = on;
  localStorage.setItem("sbxFull", on ? "1" : "0");
  sbxEv("save", on ? "storage set full" : "storage back to normal");
}

/* sync in the log: wraps the global cloudSync, which every caller (cloud.ts too) looks up by name */
function sbxWatchSync() {
  const g = globalThis as unknown as { cloudSync: typeof cloudSync };
  const real = g.cloudSync;
  g.cloudSync = async (quiet?: boolean) => {
    const before = LS.get("clLast", null);
    const r = await real(quiet);
    sbxEv("sync", r ? "done: " + r.pushed + " sent, " + r.pulled + " received" : LS.get("clLast", null) !== before ? "done" : typeof clSignedIn === "function" && clSignedIn() ? "didn’t finish (offline, busy or failed: see the banner)" : "skipped: not signed in");
    return r;
  };
}

/* an app error on purpose: the error report (errors.ts) should reach the admin panel's Health tab */
function sbxThrow() {
  setTimeout(() => {
    throw new Error("Sandbox test error " + new Date().toISOString());
  });
}

/* an update as the app shows it (main.ts: controllerchange), with this version's What's new after the reload */
function sbxFakeUpdate() {
  const prev = wnAll()[1];
  if (prev) {
    LS.set("seenV", prev.v);
  }
  const v = $("ver");
  v.textContent = "Update ready";
  v.classList.add("upd");
  $("updc").classList.remove("hid");
  $("updr").classList.remove("hid");
  $("tbset").classList.add("dot");
}

/* n answers over the last 30 days on book d, in the review log (to sync) and the day log: a load test */
async function sbxBulk(d: Deck, n: number) {
  const now = Date.now();
  const revs: Rev[] = [];
  const days: Record<string, [number, number]> = {};
  for (let i = 0; i < n; i++) {
    const k = d.cards[i % d.cards.length];
    const t = addDays(now, -Math.floor(i * 30 / n)) - (i % 50) * 6e4;
    const g = i % 7 === 0 ? 1 : 3;
    revs.push({ id: newId(), deck: deckKey(d), card: kk(k), mode: rideMode(d), t, g, v: 0, el: 3 * DAY, iv: g === 1 ? 0 : 3, ms: 3000 + (i % 9) * 700, q: 1 });
    const id = new Date(t).toLocaleDateString("sv");
    days[id] = [(days[id] ? days[id][0] : 0) + 1, (days[id] ? days[id][1] : 0) + (g > 1 ? 1 : 0)];
  }
  await putMany("revs", revs);
  for (const id in days) {
    await logBump(id, days[id][0], days[id][1]);
  }
}

/* everything a bug report needs, as text */
async function sbxDiag() {
  let ev: [number, string, string][] = [];
  try {
    ev = JSON.parse(sbxLs("sbxEv") || "[]") as [number, string, string][];
  } catch {
    /* none */
  }
  return ["Zhàntái " + APP_LABEL + " (" + APP_BUILD + ") on " + location.hostname,
    navigator.userAgent,
    "Sandbox: " + sbxStatus() + " · network " + sbxNet + (sbxFull ? " · storage full" : ""),
    sbxCountText(await sbxCount()),
    await sbxSaveCheck().catch(e => "save check failed: " + String(e)),
    "Events:", ...ev.slice(-30).map(([t, k, x]) => new Date(t).toLocaleTimeString("en-GB") + " " + k + ": " + x)].join("\n");
}

/** a seed: progress by card index for each book (matched by its install name), the day log, and localStorage. Times
    are moved by whole days on load, so a seed made on Monday and loaded on Friday still has the same days due. */
interface Seed {
  k: "learntw-seed";
  v: 1;
  now: number;
  books: { src: string; n: number; c?: RecMap; m?: Record<string, RecMap>; u?: Record<string, CardNote> }[];
  log: LogDay[];
  ls: Record<string, string>;
}

/* localStorage that stays when the sandbox wipes or loads a state: the account and the reset it is at (reset.ts), the
   sandbox itself, the preview strip,
   this device's id, the theme and sounds, the books list cache, and your card's photo: it is only on this device (no
   account brings it back), so a preset must not wipe it and a seed must not carry it */
const SBX_KEEP = /^(cl|sbx|rs|acct|bookOn$|bookNm$|own$|pv|devId$|errSent$|theme$|sfx|gh|idPhoto$|books$)/;
const SBX_CODE = "LTW1.";

function sbxKeys() {
  // the open account's and the device's: another account on this device is left alone (core.ts)
  return lsOwnKeys().filter(k => !SBX_KEEP.test(k));
}

/* ---------- the stamps tester ---------- */

/* stamps taken away by hand: a station whose words are learned would earn its stamp again at once, so while the sandbox
   is on these count as not earned, wherever stamps are counted (stamps.ts). The words themselves are left alone. */
const sbxOffList = () => (sbxLs("sbxStOff") || "").split("\n").filter(Boolean);
function sbxTaken<T extends { id: string; ok: boolean }>(xs: T[]): T[] {
  if (sbxOn()) {
    const off = new Set(sbxOffList());
    xs.forEach(o => {
      o.ok = o.ok && !off.has(o.id);
    });
  }
  return xs;
}

/** gives (or takes) stamps on this device. The stamps from before the first change are kept, for sbxStampBack */
function sbxStampSet(ids: string[], on: boolean) {
  const got = stampsGot();
  if (sbxLs("sbxStWas") == null) {
    localStorage.setItem("sbxStWas", JSON.stringify(got));
  }
  const off = new Set(sbxOffList());
  ids.forEach(id => {
    if (on) {
      got[id] ||= today();
      off.delete(id);
    } else {
      delete got[id];
      // its 滿分 seal goes with it
      delete got["M:" + id.slice(2)];
      off.add(id);
    }
  });
  LS.set("stamps", JSON.stringify(got));
  localStorage.setItem("sbxStOff", [...off].join("\n"));
}

/** the stamps as they were before the tester changed any */
function sbxStampBack() {
  const was = sbxLs("sbxStWas");
  if (was != null) {
    LS.set("stamps", was);
  }
  localStorage.removeItem("sbxStWas");
  localStorage.removeItem("sbxStOff");
}

/** every stamp the tester can give, by page (a book's line, the milestones), as the Stamps tab lists them */
interface SbxPage {
  key: string;
  name: string;
  li: number | null;
  d?: Deck;
  items: Stamp[];
}
async function sbxStampPages(): Promise<SbxPage[]> {
  const ds = await dbAll("decks");
  const cat = await stampCatalog();
  const out: SbxPage[] = OB_LINES.slice(0, METRO_BOOKS.length).map((l, li) => {
    const d = ds.find(x => acicc(x) === li);
    // without its book a line's stamps can be looked at and replayed, not given: they are kept by the book's name
    return { key: String(li), name: l.zh + " Book " + (li + 1) + (d ? "" : " (not installed)"), li, d, items: d ? lineSeq(cat.filter(o => o.grp === d.name), d, li)
      : lineStops(li).map(p => ({ id: "S:" + p.code, code: p.code, plan: p.plan, label: METRO_STATIONS[p.st].zh, ok: false, num: p.lesson || undefined })) };
  });
  out.push({ key: "ms", name: "Milestones", li: null, items: cat.filter(o => o.grp === "Milestones") });
  return out;
}
const sbxStopOf = (p: SbxPage, o: Stamp) => p.li == null || !isStop(o) ? null : o.id.startsWith("S:") ? stopAtCode(p.li, o.id.slice(2)) : stampStop(p.d, o);

/** the stamp itself, as the finish screen presses it (session-end.ts) */
function sbxStampArt(p: SbxPage, o: Stamp) {
  const sp = sbxStopOf(p, o);
  if (!sp) {
    return isStop(o) ? artStamp(null, p.li!, -8, o.num) : ownStamp(o.art!, o.ink!);
  }
  return artStamp(sp, p.li!, -8, o.num);
}

/* everything the sandbox owns goes: progress, the day log, the review log, marks in the books and settings (books stay installed) */
async function sbxWipe() {
  for (const s of OWN_STORES) {
    await tx(s, "readwrite", o => {
      o.clear();
    });
  }
  for (const k of [...sbxKeys(), "sbxStOff", "sbxStWas"]) {
    LS.del(k);
  }
  [lsHeld, ...Object.values(dbHeld)].forEach(h => h.clear());
}

/* reload, and open the panel again afterwards */
function sbxReload() {
  try {
    sessionStorage.setItem("sbxOpen", "1");
  } catch {
    /* it just stays shut */
  }
  location.reload();
}

/* ---------- the sync guard ---------- */

/* While the sandbox is on, cloud.ts sends a request only for a throwaway test account made here (nickname "sandbox-…",
   its session token kept in sbxTest), or for the sandbox's own calls that make or link one (sbxAllow). The real
   account's session waits aside in sbxAcct, so nothing can reach it. */
const SBX_NICK = "sandbox-test";
let sbxAllow = false;
const sbxTestIn = () => sbxOn() && !!sbxLs("sbxTest") && LS.get("clTok", "") === sbxLs("sbxTest");
const sbxApiOk = () => !sbxOn() || sbxAllow || sbxTestIn();
async function sbxApi<T>(f: () => Promise<T>): Promise<T> {
  sbxAllow = true;
  try {
    return await f();
  } finally {
    sbxAllow = false;
  }
}

async function sbxEnter(): Promise<boolean> {
  if (sbxOn()) {
    return true;
  }
  if (sbxLs("sbxOn") === "1") {
    await uiConfirm("The sandbox is already on", "It was started on another account on this device. Leave it there first.", { note: true });
    return false;
  }
  const signed = typeof clSignedIn === "function" && clSignedIn();
  const ok = await uiConfirm("Start the sandbox?", signed ? "This device syncs once, then signs out of your account while you test, so no test data reaches it.\n\nLeave the sandbox to wipe the test data and sign back in: your real progress comes back from your account." : "Test data replaces the progress on this device. You’re not signed in: save a backup first (Settings › Sync and backup) if you want to keep it.", { ok: "Start", zi: "試" });
  if (!ok) {
    return false;
  }
  if (signed) {
    await cloudSync(true);
    const left = (await clChanges()).length + (await dbAll("revs")).filter(r => r.q).length + (await mkQueued()).length;
    if (!navigator.onLine || left) {
      await uiConfirm("Couldn’t sync", "Some progress hasn’t reached your account yet. Go online, sync in Settings, then try again.", { note: true });
      return false;
    }
    localStorage.setItem("sbxAcct", JSON.stringify({ clTok: LS.get("clTok", ""), clUser: LS.get("clUser", ""), clCode: LS.get("clCode", ""), ...sbxReset() }));
    clForget();
  }
  SBX_RESET.forEach(k => LS.del(k));
  localStorage.setItem("sbxAt", sbxHere);
  localStorage.setItem("sbxOn", "1");
  return true;
}

/* which account this device's progress is from, and its reset (reset.ts): put aside with the session */
const SBX_RESET = ["own", "rsAt"];
const sbxReset = () => Object.fromEntries(SBX_RESET.map(k => [k, LS.get(k, "")]));

/* the test account goes (deleted on the server, best effort) and this device forgets it */
async function sbxDropTest() {
  if (sbxTestIn()) {
    await api("DELETE", "/me").catch(() => undefined);
  }
  if (sbxLs("sbxTest")) {
    clForget();
    SBX_RESET.forEach(k => LS.del(k));
    localStorage.removeItem("sbxTest");
  }
}

async function sbxLeave() {
  let acct: Record<string, string> | null;
  try {
    acct = JSON.parse(sbxLs("sbxAcct") || "null") as Record<string, string> | null;
  } catch {
    acct = null;
  }
  const ok = await uiConfirm("Leave the sandbox?", "The test data on this device is wiped" + (sbxLs("sbxTest") ? ", and the test account deleted" : "") + "." + (acct ? " Then this device signs back in and your progress comes back from your account." : ""), { ok: "Leave", danger: true });
  if (!ok) {
    return;
  }
  await sbxDropTest();
  await sbxWipe();
  await rsCopyDrop();
  [...SBX_RESET, "rsSay"].forEach(k => LS.del(k));
  /* the account brings back only what other devices reported for each day: under a new id, that includes this one's own
     days, which were just wiped */
  LS.del("devId");
  /* everything the sandbox kept goes, but the unlock, the test flag and which sections were open */
  for (const k of Object.keys(localStorage).filter(x => /^sbx/.test(x) && !/^sbx(Key|T|Secs)$/.test(x))) {
    localStorage.removeItem(k);
  }
  if (acct) {
    clForget();
    for (const k of ["clTok", "clUser", "clCode", ...SBX_RESET]) {
      if (acct[k]) {
        LS.set(k, acct[k]);
      }
    }
  }
  /* the start-up sync (main.ts) pulls everything back: clForget cleared what had been synced */
  location.reload();
}

/* a test account: a new sync code named sandbox-test, so sync can be tried for real without the real account */
async function sbxMakeTest() {
  await sbxDropTest();
  const r = await sbxApi(() => api<NewCodeResult>("POST", "/auth/code/new", { device: devId(), nickname: SBX_NICK + " " + today() }));
  LS.set("clTok", r.token);
  LS.set("clUser", JSON.stringify(r.user || {}));
  LS.set("clCode", r.code);
  localStorage.setItem("sbxTest", r.token);
  await cloudSync(true);
}

/* another device's test code. A code of an account that isn't a test account is refused, and its new session ends at
   once, before anything syncs. */
async function sbxLinkTest(raw: string) {
  if (codeState(raw) !== "ok") {
    throw new Error("that isn’t a whole sync code");
  }
  await sbxDropTest();
  const r = await sbxApi(() => api<SignInResult>("POST", "/auth/code", { code: normCode(raw), device: devId() }));
  if (!String((r.user && r.user.nickname) || "").startsWith(SBX_NICK)) {
    LS.set("clTok", r.token);
    await sbxApi(() => api("POST", "/auth/logout", {})).catch(() => undefined);
    clForget();
    throw new Error("that code is a real account’s, not a test account’s: not linked");
  }
  await rsSignIn(r.user);
  LS.set("clTok", r.token);
  LS.set("clUser", JSON.stringify(r.user || {}));
  LS.set("clCode", fmtCode(raw));
  localStorage.setItem("sbxTest", r.token);
  await cloudSync(true);
}

/* ---------- making states ---------- */

/* the books that ride the Taipei Metro (lesson tags), else any */
const sbxLines = (ds: Deck[]) => {
  const l = ds.filter(d => d.pre !== false && d.cards.some(k => k.g)).sort((a, b) => a.name.localeCompare(b.name));
  return l.length ? l : ds.slice();
};
const sbxLessons = (d: Deck) => [...new Set(d.cards.map(k => k.g || "").filter(g => g))].sort();
/* card indexes in trip order: by lesson, then as in the book; cards without a lesson last */
const sbxOrder = (d: Deck) => d.cards.map((k, i) => i).sort((a, b) => (d.cards[a].g || "~").localeCompare(d.cards[b].g || "~") || a - b);
/* cards before lesson g (a station); "" counts every card with a lesson */
const sbxBefore = (d: Deck, g: string) => d.cards.filter(k => k.g && (!g || k.g < g)).length;
/* the stops as the app has them (a long lesson is two, then reviews and side trips; a deck on no line: its lessons),
   each with the number of words learned on arriving there */
function sbxStops(d: Deck): { label: string; before: number; g?: string; half?: 1 | 2 }[] {
  const empty = { id: d.id, c: {} };
  if (acicc(d) < 0) {
    return sbxLessons(d).map(g => ({ label: g, g, before: sbxBefore(d, g) }));
  }
  let n = 0;
  return lineStamps(d, empty).map(o => {
    const sp = o.code ? stopAtCode(acicc(d), o.code) : null;
    const at = { label: sp ? o.code + " " + sp.zh : o.g, g: o.g, half: o.plan?.k === "les" ? o.plan.half : undefined, before: n };
    if (o.plan?.k === "les") {
      n += stopCards(d, o.g, o.plan).length;
    }
    return at;
  });
}
const sbxLesson = (d: Deck, n: number) => sbxLessons(d)[Math.max(0, Math.min(n, sbxLessons(d).length - 1))] || "";

/** a lesson walked to its last stop: every part and question of it. false: it can't be read now */
async function sbxWalked(g: string) {
  const [, b, n] = /^B(\d+)L(\d+)$/.exec(g)!;
  try {
    const l = JSON.parse(await (await lsPage(`b${+b}m`, +n)).text()) as Lesson;
    return { l, ids: (half?: 1 | 2) => (half ? lsHalf(l, half) : l).parts.flatMap(p => p.sets ? p.sets.flatMap(s => s.items.map(i => i.id)) : [p.id]) };
  } catch {
    sbxUnread++;
    return null;
  }
}

/* lessons that didn't load while a state was made: said once, before the reload */
let sbxUnread = 0;

/** today's ride as if not begun: its plan, its tick and what was answered in lessons today */
function sbxNewDay() {
  ["day", "rideD", "lsDay"].forEach(k => LS.del(k));
}

/** the book's lessons follow its words: a lesson (or half) with every word learned is done, the others are untouched. So
    Home's ride goes on where the state says. Only lessons this device may open */
async function sbxLessonsTo(d: Deck, learned: Set<number>) {
  const li = acicc(d);
  if (li < 0) {
    return;
  }
  await bpSync();
  /* what was walked in this book before goes */
  const drop = (k: string, re: RegExp) => LS.set(k, JSON.stringify(Object.fromEntries(Object.entries(lsMap(k)).filter(x => !re.test(x[0])))));
  drop("lsOk", new RegExp(`^b0?${li + 1}\\.`));
  ["lsFin", "lsAt", "lsSp", "lsTry"].forEach(k => drop(k, new RegExp(`^B0?${li + 1}L`)));
  sbxNewDay();
  for (const g of deckGroups(d).filter((x): x is string => lsHas(x))) {
    const lesson = +/L(\d+)$/.exec(g)![1];
    const done = rideHalves(g).filter(half => {
      const cards = half ? stopCards(d, g, { k: "les", a: lesson, half } as StopPlan) : d.cards.flatMap((c, i) => c.g === g ? [i] : []);
      return cards.length > 0 && cards.every(i => learned.has(i));
    });
    const w = done.length ? await sbxWalked(g) : null;
    if (w) {
      done.forEach(half => lsAdd("lsOk", w.ids(half)));
      lsAdd("lsFin", done.map(h => g + (h || "")));
    }
  }
}

/** opens a lesson one tap before its end (its last dialogue, once more), so the train's arrival can be watched again and
    again: Go on rolls into the platform */
async function sbxArrive(d: Deck, g: string, half?: 1 | 2) {
  const w = await sbxWalked(g);
  if (!w) {
    throw new Error("the lesson didn’t load");
  }
  lsAdd("lsOk", w.ids(half));
  ride = null;
  await openLesson(g, d.id, half);
  const i = ls.l ? lsOrder(ls.l.parts).filter(x => ls.l!.parts[x].lines).at(-1) : undefined;
  if (i !== undefined) {
    lsw.fresh = true;
    lsw.pressed = false;
    lsAgain([i]);
  }
}

/** when a learned card is next due: now (due), later, tomorrow, a month overdue, or (mastered) far off */
type SbxDue = "due" | "later" | "tomorrow" | "old" | "master";

/* a learned card (step 2-6, so the counts spread over learning, reviewing and mastered) */
function sbxRec(now: number, i: number, k: SbxDue): Rec {
  const iv = k === "master" ? 60 + (i % 40) : 3 + (i % 18);
  const t = addDays(now, k === "old" ? -(40 + (i % 5)) : -(1 + (i % 5)));
  const d = k === "due" ? now - (1 + (i % 20)) * 36e5 : k === "tomorrow" ? addDays(sod(), 1) + (8 + (i % 12)) * 36e5 : k === "old" ? addDays(now, -(25 + (i % 8))) : addDays(now, iv);
  return { b: k === "master" ? 8 : 2 + (i % 5), d, s: 4 + (i % 3), r: 4, w: i % 3, t, S: iv, D: 5, L: t };
}

/* book d: the first `learned` cards in trip order learned (the n-th one due as due(n) says); the rest new */
async function sbxSetBook(d: Deck, learned: number, due: number | ((n: number) => SbxDue)) {
  const now = Date.now();
  const old = await dbGet("prog", d.id);
  const R: RecMap = {};
  const k = typeof due === "function" ? due : (n: number) => (n < due ? "due" : "later") as SbxDue;
  const got = sbxOrder(d).slice(0, Math.max(0, learned));
  got.forEach((i, n) => {
    R[i] = sbxRec(now, i, k(n));
  });
  await dbPut("prog", { id: d.id, c: {}, m: { [rideMode(d)]: R }, ...(old && old.u ? { u: old.u } : {}) });
  await sbxLessonsTo(d, new Set(got));
}

/* the day log: one day per entry, [days ago, answers] (8 of 10 right) */
async function sbxLog(days: [number, number][]) {
  await tx("log", "readwrite", o => {
    o.clear();
  });
  await putMany("log", days.filter(([, n]) => n > 0).map(([ago, n]) => {
    const ok = Math.round(n * .85);
    return { id: new Date(addDays(Date.now(), -ago)).toLocaleDateString("sv"), n, ok, mn: n, mok: ok };
  }));
}
/* `days` days in a row of 20 answers, ending today or (today off) yesterday, `gap` more days back */
const sbxStreak = (days: number, todayToo: boolean, gap = 0) => sbxLog(Array.from({ length: days }, (_, i) => [i + (todayToo ? 0 : 1) + gap, 20] as [number, number]));

/* stamps follow the state: what it earns is stamped today, nothing earlier is kept */
async function sbxStamps() {
  LS.set("stamps", "{}");
  await checkStamps();
  LS.set("lastEdit", String(Date.now()));
}

/* what is earned besides stamps, read from the app's own lists, so a new card, cover or ticket is in by itself
   (tests/sandbox.test.mjs fails on a new kind of award) */
const SBX_EARN: Record<string, () => string[]> = {
  card: () => Object.keys(CARDS).filter(k => CARDS[k].need),
  cover: () => Object.keys(COVERS).filter(k => COVERS[k].need),
  ticket: () => (Object.keys(TICKETS) as TicketKind[]).filter(k => TICKETS[k].need),
};
const sbxEarn = (kind: string) => SBX_EARN[kind]().map(k => kind + ":" + k);

/* everything that can be earned: every book (the ones missing are downloaded), every word mastered, every stamp with its
   滿分 seal, and every ID card, cover and ticket. Own decks and extra lines aren't earned: they stay locked (OWN_DECKS) */
async function sbxAllMastered() {
  const books = async () => (await dbAll("decks")).filter(d => acicc(d) >= 0).sort((a, b) => acicc(a) - acicc(b));
  const have = new Set((await books()).map(acicc));
  const missing = METRO_BOOKS.map((_, i) => "ACICC_Book" + (i + 1) + ".apkg").filter((_, i) => !have.has(i));
  let failed = "";
  if (missing.length) {
    await ghInstall(missing, { stay: true, on: t => toast(t, 60000) }).catch(e => {
      failed = (e as Error).message || String(e);
    });
  }
  const ds = await books();
  if (!ds.length) {
    throw new Error("no book could be installed" + (failed ? ": " + failed : ""));
  }
  if (ds.length < METRO_BOOKS.length) {
    await uiConfirm("Not every book installed", "Only " + ds.length + " of " + METRO_BOOKS.length + " books are filled" + (failed ? " (" + failed + ")" : "") + ". Press All mastered again to get the rest.", { note: true });
  }
  for (const d of ds) {
    await sbxSetBook(d, d.cards.length, () => "master");
  }
  await sbxLog(Array.from({ length: 120 }, (_, i) => [i, 100] as [number, number]));
  const stamps = (await sbxStampPages()).filter(p => p.li == null || p.d).flatMap(p => p.items);
  const ids = [...stamps.map(o => o.id), ...stamps.filter(isStop).map(o => "M:" + o.id.slice(2)), ...Object.keys(SBX_EARN).flatMap(sbxEarn)];
  LS.set("stamps", JSON.stringify(Object.fromEntries(ids.map(id => [id, today()]))));
  LS.set("lastDeck", ds[0].id);
}

/* each preset starts from a wiped device; d is the first Taipei Metro book, ds all of them (by name) */
type SbxPreset = { label: string; hint: string; books?: number; run: (d: Deck, ds: Deck[]) => Promise<void> };
const SBX_PRESETS: Record<string, Record<string, SbxPreset>> = {
  "Start": {
    fresh: { label: "Fresh install", hint: "No books, nothing seen: the first run, tips and guide from the start", books: 0, run: async () => {
      for (const x of await dbAll("decks")) {
        await removeDeck(x);
      }
      localStorage.removeItem("ghDecks");
    } },
    newu: { label: "New user", hint: "Books kept, no progress", run: async () => undefined },
    l1half: { label: "Lesson 1 half done", hint: "First ride started today", run: async d => {
      await sbxSetBook(d, Math.ceil(sbxBefore(d, sbxLesson(d, 1)) / 2), 0);
      await sbxLog([[0, 10]]);
    } },
    l1: { label: "First station done", hint: "Lesson 1 learned: its stamp", run: async d => {
      await sbxSetBook(d, sbxBefore(d, sbxLesson(d, 1)), 0);
      await sbxLog([[0, 25]]);
    } },
  },
  "Trip": {
    mid: { label: "Mid-trip", hint: "Half the line, 8 due, 5-day streak", run: async d => {
      await sbxSetBook(d, sbxBefore(d, sbxLesson(d, Math.floor(sbxLessons(d).length / 2))), 8);
      await sbxStreak(5, true);
    } },
    last: { label: "Last station next", hint: "All but the last lesson", run: async d => {
      await sbxSetBook(d, sbxBefore(d, sbxLesson(d, sbxLessons(d).length - 1)), 3);
      await sbxStreak(9, true);
    } },
    done: { label: "Line done", hint: "Every card learned, nothing due", run: async d => {
      await sbxSetBook(d, d.cards.length, 0);
      await sbxStreak(12, true);
    } },
    two: { label: "Two lines", hint: "First line done, second half way (2 books)", books: 2, run: async (d, ds) => {
      await sbxSetBook(ds[0], ds[0].cards.length, 0);
      await sbxSetBook(ds[1], sbxBefore(ds[1], sbxLesson(ds[1], Math.floor(sbxLessons(ds[1]).length / 2))), 6);
      LS.set("lastDeck", ds[1].id);
      await sbxStreak(20, true);
    } },
  },
  "Reviews": {
    due: { label: "Many due", hint: "Two thirds learned, up to 150 due", run: async d => {
      const n = Math.round(d.cards.length * 2 / 3);
      await sbxSetBook(d, n, Math.min(n, 150));
      await sbxStreak(3, false);
    } },
    tom: { label: "Due tomorrow only", hint: "Nothing due today, 30 tomorrow", run: async d => {
      await sbxSetBook(d, Math.round(d.cards.length / 2), n => n < 30 ? "tomorrow" : "later");
      await sbxStreak(4, true);
    } },
    back: { label: "Back after a month", hint: "Everything overdue, last study 35 days ago", run: async d => {
      await sbxSetBook(d, Math.round(d.cards.length * 2 / 3), () => "old");
      await sbxLog([[35, 30], [36, 20], [37, 25]]);
    } },
    master: { label: "All mastered", hint: "All six books mastered (downloads the missing ones, about 220 MB for all), every lesson done, every stamp, seal, ID card, cover and ticket", books: 0, run: sbxAllMastered },
  },
  "Streak and stamps": {
    risk: { label: "Streak at risk", hint: "6 days, not today: study now for the 7-day stamp", run: async d => {
      await sbxSetBook(d, sbxBefore(d, sbxLesson(d, Math.floor(sbxLessons(d).length / 3))), 5);
      await sbxStreak(6, false);
    } },
    s29: { label: "29-day streak", hint: "One day to the 30-day stamp", run: async d => {
      await sbxSetBook(d, sbxBefore(d, sbxLesson(d, Math.floor(sbxLessons(d).length / 2))), 10);
      await sbxStreak(29, false);
    } },
    s99: { label: "99-day streak", hint: "One day to the 100-day stamp", run: async d => {
      await sbxSetBook(d, d.cards.length, 20);
      await sbxStreak(99, false);
    } },
    broke: { label: "Streak just broke", hint: "10 days, then two missed", run: async d => {
      await sbxSetBook(d, sbxBefore(d, sbxLesson(d, 2)), 6);
      await sbxStreak(10, false, 2);
    } },
    a99: { label: "99 answers", hint: "One answer to the 100-answers stamp", run: async d => {
      await sbxSetBook(d, sbxBefore(d, sbxLesson(d, 1)), 4);
      await sbxLog([[1, 20], [2, 20], [3, 20], [4, 20], [5, 19]]);
    } },
  },
};
const sbxPreset = (id: string) => Object.values(SBX_PRESETS).map(g => g[id]).find(p => p);

/* tutorials and one-time notes, each shown again after the reload */
const SBX_TUTOR: Record<string, { label: string; run: () => void }> = {
  tips: { label: "Welcome tour and first-ride tips again", run: () => {
    LS.del("tips");
    LS.del("tipx");
  } },
  guide: { label: "Guide unread", run: () => LS.del("gread2") },
  wn: { label: "What's new again", run: () => localStorage.setItem("seenV", "v1.0.0") },
  ios: { label: "Home Screen tip again", run: () => localStorage.removeItem("iosTip") },
  kb: { label: "Keyboard tip again", run: () => localStorage.removeItem("kbTip") },
  mk: { label: "Book marks tip again", run: () => LS.del("mkTip") },
};

/* ---------- checking that progress is saved ---------- */

/** what a device holds, counted: compared before and after a reload, a closed app or a sync */
interface SbxCount {
  books: number;
  learned: number;
  due: number;
  answers: number;
  days: number;
  revs: number;
  unsynced: number;
  stamps: number;
  /** seals, ID cards, covers and tickets: kept with the stamps, counted apart */
  extras: number;
}
async function sbxCount(): Promise<SbxCount> {
  const ds = await dbAll("decks");
  let learned = 0;
  let due = 0;
  const now = Date.now();
  for (const d of ds) {
    const p = await dbGet("prog", d.id);
    if (!p) {
      continue;
    }
    learned += learnedSet(p).size;
    const R = (p.m || {})[rideMode(d)] || {};
    for (const i in R) {
      if (R[i].d <= now) {
        due++;
      }
    }
  }
  const log = await dbAll("log");
  const revs = await dbAll("revs");
  const got = Object.keys(stampsGot());
  const extras = got.filter(k => /^(M|card|cover|ticket):/.test(k)).length;
  return { books: ds.length, learned, due, answers: log.reduce((a, l) => a + (l.n || 0), 0), days: log.filter(l => l.n).length, revs: revs.length, unsynced: revs.filter(r => r.q).length, stamps: got.length - extras, extras };
}
const sbxCountText = (c: SbxCount) => c.books + " books · " + c.learned + " learned · " + c.due + " due · " + c.answers + " answers on " + c.days + " days · " + c.revs + " in review log (" + c.unsynced + " unsynced) · " + c.stamps + " stamps · " + c.extras + " seals, cards, covers and tickets";
function sbxCompare(a: SbxCount, b: SbxCount) {
  const out: string[] = [];
  for (const k of Object.keys(a) as (keyof SbxCount)[]) {
    if (a[k] !== b[k]) {
      out.push(k + " " + a[k] + " → " + b[k]);
    }
  }
  return out.length ? "Changed since the snapshot: " + out.join(", ") : "Same as the snapshot.";
}

/* a write and a read back of IndexedDB and localStorage: is saving working at all on this browser? */
async function sbxSaveCheck() {
  const t = performance.now();
  const id = "sbx-check";
  await dbPut("log", { id, n: 1, ok: 1 });
  const back = await dbGet("log", id);
  await dbDel("log", id);
  LS.set("sbxCheck", "1");
  const ls = sbxLs("sbxCheck") === "1";
  localStorage.removeItem("sbxCheck");
  let est = "";
  try {
    const e = await navigator.storage.estimate();
    est = " · using " + Math.round((e.usage || 0) / 1e6) + " MB of " + Math.round((e.quota || 0) / 1e6) + " MB";
  } catch {
    /* not reported */
  }
  const kept = await navigator.storage?.persisted?.().catch(() => false);
  return "IndexedDB " + (back && back.n === 1 ? "OK" : "FAILED") + " · localStorage " + (ls ? "OK" : "FAILED") + " · " + Math.round(performance.now() - t) + " ms · " + (kept ? "kept by the browser (persisted)" : "not persisted: the browser may clear it") + est;
}

/* the app's offline copy: every cache and the service worker go, so the next load downloads the app again */
async function sbxDropOffline() {
  for (const k of await caches.keys()) {
    await caches.delete(k);
  }
  for (const r of (await navigator.serviceWorker?.getRegistrations()) || []) {
    await r.unregister();
  }
}

/* ---------- seeds ---------- */

/* per-book localStorage ("mode@<deck id>", lastDeck) names a deck id, which differs per device: a seed names the book */
async function sbxMake(): Promise<Seed> {
  const ds = await dbAll("decks");
  const ids = new Map(ds.map(d => [d.id, deckKey(d)]));
  const books: Seed["books"] = [];
  for (const d of ds) {
    const p = await dbGet("prog", d.id);
    if (p) {
      books.push({ src: deckKey(d), n: d.cards.length, c: p.c, m: p.m, u: p.u });
    }
  }
  const ls: Record<string, string> = {};
  for (const k of sbxKeys()) {
    const at = /^(.*)@(.+)$/.exec(k);
    const v = LS.get(k, "");
    if (at && ids.has(at[2])) {
      ls[at[1] + "@@" + ids.get(at[2])] = v;
    } else if (k === "lastDeck" && ids.has(v)) {
      ls["lastDeck@"] = ids.get(v)!;
    } else {
      ls[k] = v;
    }
  }
  return { k: "learntw-seed", v: 1, now: Date.now(), books, log: await dbAll("log"), ls };
}

async function sbxLoad(s: Seed) {
  if (!s || s.k !== "learntw-seed" || s.v !== 1 || !Array.isArray(s.books) || !Array.isArray(s.log) || !s.ls || typeof s.ls !== "object") {
    throw new Error("not a Zhàntái seed");
  }
  const ds = await dbAll("decks");
  const byKey = new Map(ds.map(d => [deckKey(d), d]));
  const missing = s.books.filter(b => !byKey.has(b.src)).map(b => prettyDeck(b.src));
  if (missing.length) {
    throw new Error("install these books first: " + missing.join(", "));
  }
  /* whole days between the seed and now: every date moves by that much */
  const dd = dayDiff(+s.now || Date.now(), Date.now());
  const ms = (t: unknown) => Number.isFinite(t) && (t as number) > 0 ? addDays(t as number, dd) : t as number;
  const day = (id: string) => /^\d{4}-\d\d-\d\d$/.test(id) ? new Date(addDays(new Date(id + "T12:00").getTime(), dd)).toLocaleDateString("sv") : id;
  const shift = (R: RecMap | undefined) => {
    const o: RecMap = {};
    for (const i in R || {}) {
      const r = R![i];
      o[i] = { ...r, d: ms(r.d), t: ms(r.t), ...(r.L ? { L: ms(r.L) } : {}) };
    }
    return o;
  };
  await sbxWipe();
  for (const b of s.books) {
    const d = byKey.get(b.src)!;
    const m: Record<string, RecMap> = {};
    for (const k in b.m || {}) {
      m[k] = shift(b.m![k]);
    }
    await dbPut("prog", { id: d.id, c: shift(b.c), m, ...(b.u ? { u: b.u } : {}) });
  }
  await putMany("log", s.log.filter(l => l && typeof l.id === "string").map(l => ({ ...l, id: day(l.id) })));
  for (const k in s.ls) {
    const at = /^(.*)@@(.+)$/.exec(k);
    let v = String(s.ls[k]);
    if (k === "stamps") {
      try {
        const g = JSON.parse(v) as Record<string, string>;
        for (const x in g) {
          g[x] = day(g[x]);
        }
        v = JSON.stringify(g);
      } catch {
        /* kept as it was */
      }
    }
    if (SBX_KEEP.test(k)) {
      continue;
    }
    if (at) {
      if (byKey.has(at[2])) {
        LS.set(at[1] + "@" + byKey.get(at[2])!.id, v);
      }
    } else if (k === "lastDeck@") {
      if (byKey.has(v)) {
        LS.set("lastDeck", byKey.get(v)!.id);
      }
    } else {
      LS.set(k, v);
    }
  }
}

/* a seed as a short paste code: gzip, then base64url */
async function sbxEncode(s: Seed) {
  const z = new Uint8Array(await new Response(new Blob([JSON.stringify(s)]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer());
  let b = "";
  for (let i = 0; i < z.length; i += 8192) {
    b += String.fromCharCode(...z.subarray(i, i + 8192));
  }
  return SBX_CODE + btoa(b).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/* a paste code or a seed file's text */
async function sbxDecode(t: string): Promise<Seed> {
  t = t.trim();
  if (t.startsWith("{")) {
    return JSON.parse(t) as Seed;
  }
  const c = t.replace(/\s+/g, "");
  if (!c.startsWith(SBX_CODE)) {
    throw new Error("not a seed code (it starts with " + SBX_CODE + ")");
  }
  const b = atob(c.slice(SBX_CODE.length).replace(/-/g, "+").replace(/_/g, "/"));
  const z = Uint8Array.from(b, ch => ch.charCodeAt(0));
  return JSON.parse(await new Response(new Blob([z]).stream().pipeThrough(new DecompressionStream("gzip"))).text()) as Seed;
}


/* ---------- the panel ---------- */

const SBX_CSS = `
.sbx{position:fixed;inset:0;z-index:29;background:rgba(0,0,0,.45);display:flex;justify-content:center;align-items:flex-start;overflow:auto;padding:12px 8px calc(12px + env(safe-area-inset-bottom))}
.sbx-p{background:var(--card);color:var(--tx);border:1px solid var(--bd);border-radius:12px;max-width:480px;width:100%;padding:12px 14px;font-size:14px}
.sbx-p h2{font-size:17px;margin:0 0 4px;display:flex;justify-content:space-between;align-items:center}
.sbx-p details{border-top:1px solid var(--bd);padding:6px 0}
.sbx-p summary{font-weight:700;cursor:pointer;padding:4px 0}
.sbx-p h4{font-size:11px;text-transform:uppercase;letter-spacing:.06em;color:var(--mut);margin:8px 0 2px}
.sbx-p p{margin:4px 0;color:var(--mut);font-size:13px}
.sbx-r{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:4px 0}
.sbx-p button{min-height:34px;padding:0 10px;border:1px solid var(--bd);border-radius:8px;background:var(--page);color:var(--tx);font:inherit;cursor:pointer}
.sbx-p input,.sbx-p select,.sbx-p textarea{font:inherit;color:var(--tx);background:var(--page);border:1px solid var(--bd);border-radius:6px;padding:5px 6px}
.sbx-p input[type=number]{width:70px}
.sbx-p select{max-width:200px}
.sbx-p input.sbx-c{width:190px;font-family:monospace}
.sbx-p textarea{width:100%;height:64px;font-size:11px;font-family:monospace;box-sizing:border-box}
.sbx-p .sbx-x{border:0;font-size:20px;min-height:0}
.sbx-p .sbx-lv{border-color:var(--bad);color:var(--bad)}
.sbx-p .sbx-o{color:var(--tx);font-size:12px;word-break:break-word}
.sbx-stg{position:relative;display:grid;place-items:center;width:180px;height:180px;margin:6px auto;border-radius:10px;background:var(--page);overflow:hidden}
.sbx-stg>svg{width:150px;height:150px}
@keyframes press{
  0%{transform:translate(18px,-46px) scale(1.55) rotate(-10deg);opacity:0}
  25%{opacity:1}
  40%{transform:none}
  52%{transform:scale(.95)}
  70%{transform:scale(1.02)}
  100%{transform:none;opacity:1}}
.sbx-stg.go>svg{animation:press .62s cubic-bezier(.3,.6,.4,1) both;transform-origin:50% 55%}
.sbx-stg.go>.fin-seal{animation:press .5s .37s cubic-bezier(.3,.6,.4,1) both}
.sbx-stg>.fin-seal{right:12px;top:12px}
.rm .sbx-stg.go>*{animation:fade .3s both!important}
.sbx-pill{position:fixed;left:8px;bottom:calc(env(safe-area-inset-bottom) + 72px);z-index:28;background:#d81b1b;color:#fff;border:0;border-radius:99px;padding:5px 10px;font:600 12px/1 system-ui;box-shadow:0 1px 4px rgba(0,0,0,.3);cursor:pointer}
`;

function sbxStyle() {
  if (!document.getElementById("sbxcss")) {
    const s = document.createElement("style");
    s.id = "sbxcss";
    s.textContent = SBX_CSS;
    document.head.append(s);
  }
}

const sbxDays = () => Math.round(SBX_DT / DAY);
const sbxStatus = () => (sbxOn() ? "On · " + (sbxNet !== "normal" ? "network " + sbxNet + " · " : "") + (sbxFull ? "storage full · " : "") + (sbxTestIn() ? "syncing with a test account" : sbxLs("sbxAcct") ? "real account signed out, sync paused" : "sync paused") : "Off") + " · date " + today() + (SBX_DT ? " (+" + sbxDays() + " days)" : "");

/* runs a state change: the sandbox starts first (the sync guard), then the page reloads to show the new state */
async function sbxDo(f: () => Promise<void> | void, reload = true) {
  try {
    if (!(await sbxEnter())) {
      return;
    }
    sbxUnread = 0;
    await f();
    LS.set("lastEdit", String(Date.now()));
    if (sbxUnread) {
      await uiConfirm("Not every lesson marked", plural(sbxUnread, "lesson") + " didn’t load. Do it again when you’re online.", { note: true });
    }
    if (reload) {
      sbxReload();
    }
  } catch (e) {
    toast("Sandbox: " + ((e as Error).message || String(e)), 4000);
  }
}

/* which sections were open, kept across the reloads */
const sbxOpenSecs = () => (sbxLs("sbxSecs") || "pre").split(",");

async function sbxOpen() {
  sbxStyle();
  document.getElementById("sbx")?.remove();
  const ds = (await dbAll("decks")).sort((a, b) => a.name.localeCompare(b.name));
  const lines = sbxLines(ds);
  const w = document.createElement("div");
  w.id = "sbx";
  w.className = "sbx";
  const opt = (v: string, t: string) => "<option value=\"" + escH(v) + "\">" + escH(t) + "</option>";
  const btn = (attr: string, t: string, title = "") => "<button type=\"button\" " + attr + (title ? " title=\"" + escH(title) + "\"" : "") + ">" + escH(t) + "</button>";
  const sec = (id: string, t: string, body: string) => "<details data-s=\"" + id + "\"" + (sbxOpenSecs().includes(id) ? " open" : "") + "><summary>" + t + "</summary>" + body + "</details>";
  const presets = Object.keys(SBX_PRESETS).map(g => "<h4>" + escH(g) + "</h4><div class=\"sbx-r\">" + Object.keys(SBX_PRESETS[g]).map(k => btn("data-p=\"" + k + "\"", SBX_PRESETS[g][k].label, SBX_PRESETS[g][k].hint)).join("") + "</div>").join("");
  const testCode = sbxTestIn() ? LS.get("clCode", "") : "";
  w.innerHTML = "<div class=\"sbx-p\" role=\"dialog\" aria-label=\"Sandbox\"><h2>Sandbox <button class=\"sbx-x\" type=\"button\" data-a=\"close\" aria-label=\"Close\">×</button></h2>"
    + "<p id=\"sbxst\"></p><p>Testing only: never on the live site. Hold a preset for what it makes. Each one starts from a wiped device.</p>"
    + sec("pre", "Presets", presets + "<p id=\"sbxhint\"></p>")
    + sec("ed", "Edit", "<div class=\"sbx-r\">Book <select id=\"sbxbk\">" + ds.map(d => opt(d.id, prettyDeck(d.name))).join("") + "</select></div>"
      + "<div class=\"sbx-r\">Stop <select id=\"sbxst2\"></select>" + btn("data-a=\"jump\"", "Jump here") + btn("data-a=\"arrive\"", "Watch the arrival") + btn("data-a=\"newday\"", "Redo today’s ride") + "</div><p>Arrival: opens that stop’s lesson one tap before its end. Press Go on. Jump here, Set and the presets also mark the lessons before that point done.</p>"
      + "<div class=\"sbx-r\">Words learned <input id=\"sbxw\" type=\"number\" min=\"0\" value=\"0\"> due now <input id=\"sbxdu\" type=\"number\" min=\"0\" value=\"0\">" + btn("data-a=\"words\"", "Set") + "</div>"
      + "<div class=\"sbx-r\">Streak <input id=\"sbxsk\" type=\"number\" min=\"0\" value=\"5\"> days <label><input id=\"sbxtd\" type=\"checkbox\" checked> incl. today</label>" + btn("data-a=\"streak\"", "Set") + "</div>")
    + sec("st", "Stamps and unlocks", "<div class=\"sbx-r\">Line <select id=\"sbxsl\"></select></div><div class=\"sbx-r\">Stamp <select id=\"sbxss\"></select>" + btn("data-a=\"stp\" aria-label=\"Previous stamp\"", "‹") + btn("data-a=\"stn\" aria-label=\"Next stamp\"", "›") + "</div>"
      + "<div class=\"sbx-stg\" id=\"sbxstg\"></div>"
      + "<div class=\"sbx-r\">" + btn("data-a=\"stgo\"", "Replay the stamping") + "<label><input id=\"sbxsm\" type=\"checkbox\"> with the <span lang=\"zh-TW\">滿分</span> seal</label></div>"
      + "<div class=\"sbx-r\">" + btn("data-a=\"stgive\"", "Give") + btn("data-a=\"sttake\"", "Remove") + btn("data-a=\"stline\"", "Fill this line") + btn("data-a=\"stall\"", "Fill everything") + btn("data-a=\"stnone\"", "Remove all") + "</div>"
      + "<div class=\"sbx-r\">" + btn("data-a=\"stback\"", "Reset stamps") + btn("data-a=\"stsee\"", "See it in Stamps") + "</div>"
      + [["card", "ID cards"], ["cover", "covers"], ["ticket", "tickets"]].map(([k, t]) => "<div class=\"sbx-r\">" + btn("data-un=\"" + k + "\" data-on=\"1\"", "Unlock all " + t) + btn("data-un=\"" + k + "\"", "Lock " + t) + "</div>").join("")
      + "<p class=\"sbx-o\" id=\"sbxsc\"></p><p>Changes stamps only, never your words. A removed stamp stays off until you give it or reset. Reset puts back the stamps from before you changed any.</p>")
    + sec("dt", "Date", "<div class=\"sbx-r\">" + btn("data-t=\"1\"", "+1 day") + btn("data-t=\"7\"", "+1 week") + btn("data-t=\"30\"", "+30 days") + btn("data-a=\"midn\"", "Just before midnight") + btn("data-t=\"0\"", "Real date") + "</div><p>Due cards, streaks and stamps follow the fake date.</p>"
      + "<div class=\"sbx-r\">Train window <select id=\"sbxwh\" aria-label=\"Time outside\">" + opt("", "Taipei time") + opt("6.75", "Sunrise") + opt("12", "Noon") + opt("17.25", "Sunset") + opt("21", "Night") + "</select><select id=\"sbxww\" aria-label=\"Weather outside\">" + opt("", "Real weather") + Object.keys(CAR_WX).map(k => opt(k, CAR_WX[k][1])).join("") + "</select>" + btn("data-a=\"train\"", "Send a train by") + "</div>")
    + sec("tu", "Tutorials and notes", "<div class=\"sbx-r\">" + Object.keys(SBX_TUTOR).map(k => btn("data-u=\"" + k + "\"", SBX_TUTOR[k].label)).join("") + btn("data-a=\"tuall\"", "All of them") + "</div><p>The first run (welcome, no books): preset Fresh install. Only its questions: Settings, Set up again.</p>")
    + sec("dl", "Books and downloads", "<div class=\"sbx-r\">Remove <select id=\"sbxrm\">" + ds.map(d => opt(d.id, prettyDeck(d.name))).join("") + "</select>" + btn("data-a=\"rm\"", "Remove") + btn("data-a=\"rmall\"", "Remove all") + "</div>"
      + "<p>Then install again from Trip › More books, to test the download. Its progress goes with it.</p>"
      + "<div class=\"sbx-r\">" + btn("data-a=\"offline\"", "Clear the offline copy") + "</div><p>Drops the app's cached files and service worker: the next load downloads the app again (test offline after it).</p>")
    + sec("sy", "Sync (test account)", "<p>" + (sbxTestIn() ? "Signed in to test account " + escH(testCode) + "." : typeof clOn === "function" && clOn() ? "Make a throwaway account to test sync; the real one stays out of it. Link a second device with its code." : "Sync needs the server: on Next only (this site has none).") + "</p>"
      + "<div class=\"sbx-r\">" + btn("data-a=\"tmake\"", sbxTestIn() ? "New test account" : "Make test account") + (sbxTestIn() ? btn("data-a=\"tsync\"", "Sync now") + btn("data-a=\"tcopy\"", "Copy code") + btn("data-a=\"tdrop\"", "Delete test account") : "") + "</div>"
      + "<div class=\"sbx-r\"><input id=\"sbxtc\" class=\"sbx-c\" placeholder=\"Test account code\" autocomplete=\"off\" spellcheck=\"false\">" + btn("data-a=\"tlink\"", "Link") + "</div><p>Only codes of test accounts link here; a real account’s code is refused.</p>")
    + sec("sv", "Saving", "<p class=\"sbx-o\" id=\"sbxcnt\"></p><p class=\"sbx-o\" id=\"sbxcmp\"></p>"
      + "<div class=\"sbx-r\">" + btn("data-a=\"snap\"", "Take snapshot") + btn("data-a=\"check\"", "Save check") + btn("data-a=\"reload\"", "Reload app") + "</div>"
      + "<p>Snapshot, then study, close the app, reload, sync on another device: the counts above say what changed.</p><p class=\"sbx-o\" id=\"sbxchk\"></p>")
    + sec("nw", "Network, device, failures", "<div class=\"sbx-r\">Network <select id=\"sbxnet\">" + opt("normal", "Normal") + opt("offline", "Offline") + opt("slow", "Slow (+3 s)") + opt("down", "Server down") + "</select></div>"
      + "<div class=\"sbx-r\">Device <select id=\"sbxdev\">" + opt("", "This device") + opt("iphone", "iPhone") + opt("android", "Android") + "</select></div>"
      + "<div class=\"sbx-r\"><label><input id=\"sbxfull\" type=\"checkbox\"> Storage full (saves refused)</label></div>"
      + "<div class=\"sbx-r\">" + btn("data-a=\"err\"", "Throw a test error") + btn("data-a=\"upd\"", "Fake an update") + "</div>"
      + "<p>Offline: study, then go back to Normal and watch the sync in Events. The test error should reach the admin panel’s Health tab. Fake an update: tap Update ready, What’s new follows.</p>")
    + sec("ld", "Load test", "<div class=\"sbx-r\">Add <input id=\"sbxbn\" type=\"number\" min=\"1\" max=\"20000\" value=\"500\"> answers" + btn("data-a=\"bulk\"", "Add") + "</div><p>Spread over 30 days on the first book, in the review log and the day log: stats, stamps and sync under load.</p>")
    + sec("ev", "Events", "<div class=\"sbx-r\">" + btn("data-a=\"diag\"", "Copy diagnostics") + btn("data-a=\"evclr\"", "Clear") + "</div><p class=\"sbx-o\" id=\"sbxev\"></p>")
    + sec("sd", "Seed", "<div class=\"sbx-r\">" + btn("data-a=\"copy\"", "Copy code") + btn("data-a=\"file\"", "Save file") + ("share" in navigator ? btn("data-a=\"share\"", "Share") : "") + "</div>"
      + "<textarea id=\"sbxcode\" placeholder=\"Paste a seed code here\" spellcheck=\"false\" autocomplete=\"off\"></textarea>"
      + "<div class=\"sbx-r\">" + btn("data-a=\"load\"", "Load code") + btn("data-a=\"loadf\"", "Load file") + "<input id=\"sbxf\" type=\"file\" accept=\".json,.txt,application/json,text/plain\" hidden></div><p>Install the same books first. Dates move to today.</p>")
    + (sbxOn() ? "<div class=\"sbx-r\" style=\"margin-top:10px\">" + btn("class=\"sbx-lv\" data-a=\"leave\"", "Leave sandbox") + "</div>" : "")
    + "</div>";
  document.body.append(w);
  const q = <T extends HTMLElement>(s: string) => w.querySelector<T>(s)!;
  q("#sbxst").textContent = sbxStatus();
  w.querySelectorAll("details").forEach(x => x.addEventListener("toggle", () => {
    localStorage.setItem("sbxSecs", [...w.querySelectorAll<HTMLDetailsElement>("details[open]")].map(e => e.dataset.s).join(","));
  }));
  const paintCount = async () => {
    const c = await sbxCount();
    q("#sbxcnt").textContent = sbxCountText(c);
    let snap: SbxCount | null;
    try {
      snap = JSON.parse(sbxLs("sbxSnap") || "null") as SbxCount | null;
    } catch {
      snap = null;
    }
    q("#sbxcmp").textContent = snap ? sbxCompare(snap, c) : "No snapshot yet.";
  };
  void paintCount();
  const paintEv = () => {
    let ev: [number, string, string][] = [];
    try {
      ev = JSON.parse(sbxLs("sbxEv") || "[]") as [number, string, string][];
    } catch {
      /* none */
    }
    const box = q("#sbxev");
    box.replaceChildren(...ev.slice(-20).reverse().map(([t, k, x]) => {
      const l = document.createElement("div");
      l.textContent = new Date(t).toLocaleTimeString("en-GB") + " · " + k + " · " + x;
      return l;
    }));
    if (!ev.length) {
      box.textContent = sbxOn() ? "Nothing yet." : "Starts with the sandbox.";
    }
  };
  paintEv();
  q<HTMLSelectElement>("#sbxnet").value = sbxNet;
  q<HTMLSelectElement>("#sbxdev").value = sbxLs("sbxDev") || "";
  const [wh, ww] = [q<HTMLSelectElement>("#sbxwh"), q<HTMLSelectElement>("#sbxww")];
  [wh.value, ww.value] = (sbxLs("sbxWin") || "|").split("|");
  wh.onchange = ww.onchange = () => void live(() => {
    localStorage.setItem("sbxWin", wh.value + "|" + ww.value);
    void carPaint();
  });
  q<HTMLInputElement>("#sbxfull").checked = sbxFull;
  /* the network and full storage change at once while the sandbox is on; starting it reloads, to fake from the start */
  const live = async (f: () => void) => {
    if (sbxOn()) {
      f();
      paintEv();
      q("#sbxst").textContent = sbxStatus();
    } else {
      await sbxDo(f);
    }
  };
  q("#sbxnet").onchange = () => void live(() => sbxSetNet(q<HTMLSelectElement>("#sbxnet").value as SbxNet));
  q("#sbxfull").onchange = () => void live(() => sbxSetFull(q<HTMLInputElement>("#sbxfull").checked));
  q("#sbxdev").onchange = () => void sbxDo(() => {
    localStorage.setItem("sbxDev", q<HTMLSelectElement>("#sbxdev").value);
  });
  const bk = () => ds.find(d => d.id === q<HTMLSelectElement>("#sbxbk").value);
  const paintBook = async () => {
    const d = bk();
    if (!d) {
      return;
    }
    const p = await dbGet("prog", d.id);
    q("#sbxst2").innerHTML = sbxStops(d).map((s, i) => opt(String(i), s.label)).join("");
    let l = 0;
    let due = 0;
    const m = rideMode(d);
    d.cards.forEach((k, i) => {
      const r = p ? getRec(p, m, i) : null;
      if (r && r.b >= 2) {
        l++;
      }
      if (r && r.d <= Date.now()) {
        due++;
      }
    });
    q<HTMLInputElement>("#sbxw").value = String(l);
    q<HTMLInputElement>("#sbxdu").value = String(due);
  };
  if (lines.length) {
    q<HTMLSelectElement>("#sbxbk").value = lines[0].id;
    await paintBook();
  }
  q("#sbxbk").onchange = () => void paintBook();
  /* the stamps tester: the line and stamp picked stay picked while the panel is open */
  let pages: SbxPage[] = [];
  const pg = () => pages.find(p => p.key === q<HTMLSelectElement>("#sbxsl").value) || pages[0];
  const pick = () => pg().items.find(o => o.id === q<HTMLSelectElement>("#sbxss").value) || pg().items[0];
  const stage = (go: boolean) => {
    const g = q("#sbxstg");
    const seal = q<HTMLInputElement>("#sbxsm").checked && isStop(pick());
    g.classList.remove("go");
    g.innerHTML = sbxStampArt(pg(), pick()) + (seal ? "<span class=\"fin-seal\" aria-hidden=\"true\"><span lang=\"zh-TW\">滿</span><span lang=\"zh-TW\">分</span></span>" : "");
    if (go) {
      void g.offsetWidth;
      g.classList.add("go");
      // as each touches the paper
      sfx("ticket", .25);
      if (seal) {
        sfx("seal", .57);
      }
    }
  };
  const paintStamps = async (sel = "") => {
    pages = await sbxStampPages();
    const got = stampsGot();
    const own = (o: Stamp) => o.ok || !!got[o.id];
    const sl = q<HTMLSelectElement>("#sbxsl");
    const at = sl.value || String(Math.max(0, pages.findIndex(p => p.d)));
    sl.innerHTML = pages.map(p => opt(p.key, p.name)).join("");
    sl.value = at;
    const p = pg();
    const ss = q<HTMLSelectElement>("#sbxss");
    ss.innerHTML = p.items.map(o => {
      const sp = sbxStopOf(p, o);
      return opt(o.id, (own(o) ? "✓ " : "") + (sp ? sp.code + " " + sp.zh : o.label));
    }).join("");
    if (p.items.some(o => o.id === sel)) {
      ss.value = sel;
    }
    q("#sbxsc").textContent = pages.map(x => x.name.split(" ")[0] + " " + x.items.filter(own).length + "/" + x.items.length).join(" · ");
    q<HTMLInputElement>("#sbxsm").checked = !!got["M:" + pick().id.slice(2)];
    stage(false);
  };
  await paintStamps();
  q("#sbxsl").onchange = () => void paintStamps();
  q("#sbxss").onchange = () => void paintStamps(q<HTMLSelectElement>("#sbxss").value);
  q("#sbxsm").onchange = () => stage(false);
  /* a change of stamps shows at once; only starting the sandbox reloads */
  const stampDo = async (f: () => void) => {
    const id = pick().id;
    const was = sbxOn();
    await sbxDo(f, !was);
    if (was) {
      await paintStamps(id);
      artRepaint();
    }
  };
  const num = (id: string) => Math.max(0, Math.round(+q<HTMLInputElement>(id).value || 0));
  const needBook = () => {
    const d = bk();
    if (!d) {
      toast("Install a book first", 3000);
    }
    return d;
  };
  const close = () => w.remove();
  const fail = (e: unknown) => toast("Sandbox: " + ((e as Error).message || String(e)), 4000);
  /* a preset's hint shows while it is pressed or hovered */
  w.addEventListener("pointerover", e => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-p]");
    if (b) {
      q("#sbxhint").textContent = sbxPreset(b.dataset.p!)!.hint;
    }
  });
  w.onclick = async e => {
    const t = e.target as HTMLElement;
    if (t === w) {
      close();
      return;
    }
    const b = t.closest<HTMLButtonElement>("button");
    if (!b) {
      return;
    }
    const a = b.dataset.a;
    if (b.dataset.p) {
      const p = sbxPreset(b.dataset.p)!;
      const need = p.books ?? 1;
      if (lines.length < need) {
        toast(need === 2 ? "Install two books first" : "Install a book first", 3000);
        return;
      }
      await sbxDo(async () => {
        await sbxWipe();
        await p.run(lines[0], lines);
        if (need && !LS.get("lastDeck", "")) {
          LS.set("lastDeck", lines[0].id);
        }
        if (need) {
          await sbxStamps();
        }
      });
    } else if (b.dataset.t) {
      const n = +b.dataset.t;
      await sbxDo(() => {
        localStorage.setItem("sbxDt", n ? String(SBX_DT + n * DAY) : "0");
      });
    } else if (b.dataset.u) {
      await sbxDo(SBX_TUTOR[b.dataset.u].run);
    } else if (a === "tuall") {
      await sbxDo(() => Object.values(SBX_TUTOR).forEach(x => x.run()));
    } else if (a === "midn") {
      await sbxDo(() => {
        localStorage.setItem("sbxDt", String(SBX_DT + (addDays(sod(), 1) - 9e4 - Date.now())));
      });
    } else if (a === "err") {
      sbxThrow();
      toast("Test error thrown");
      setTimeout(paintEv, 300);
    } else if (a === "upd") {
      sbxFakeUpdate();
      close();
      toast("Update ready: tap it to reload");
    } else if (a === "bulk") {
      const d = needBook();
      if (d) {
        await sbxDo(() => sbxBulk(d, Math.min(20000, Math.max(1, num("#sbxbn")))));
      }
    } else if (a === "diag") {
      await copyText(await sbxDiag(), "Diagnostics");
    } else if (a === "evclr") {
      localStorage.removeItem("sbxEv");
      paintEv();
    } else if (a === "close") {
      close();
    } else if (a === "jump") {
      const d = needBook();
      if (d) {
        await sbxDo(async () => {
          await sbxSetBook(d, sbxStops(d)[+q<HTMLSelectElement>("#sbxst2").value].before, 0);
          LS.set("lastDeck", d.id);
          await sbxStamps();
        });
      }
    } else if (a === "newday") {
      await sbxDo(sbxNewDay);
    } else if (a === "train") {
      close();
      if (carAlive()) {
        void carBy();
      } else {
        toast("Open a lesson or practice with the window showing first", 3000);
      }
    } else if (a === "arrive") {
      const d = needBook();
      const at = d && sbxStops(d)[+q<HTMLSelectElement>("#sbxst2").value];
      if (!d || !at) {
        return;
      }
      /* the sandbox starts first, with its reload: then this button again */
      if (!sbxOn()) {
        await sbxDo(() => undefined);
        return;
      }
      if (!lsHas(at.g)) {
        toast("No lesson to open at this stop", 3000);
        return;
      }
      close();
      await sbxArrive(d, at.g!, at.half).catch(fail);
    } else if (a === "stp" || a === "stn") {
      const xs = pg().items;
      const i = xs.indexOf(pick()) + (a === "stn" ? 1 : -1);
      await paintStamps(xs[(i + xs.length) % xs.length].id);
      stage(true);
    } else if (a === "stgo") {
      stage(true);
    } else if (a === "stgive" || a === "sttake" || a === "stline") {
      const p = pg();
      const o = pick();
      if (p.li != null && !p.d) {
        toast("Install Book " + (p.li + 1) + " first", 3000);
        return;
      }
      const seal = q<HTMLInputElement>("#sbxsm").checked && isStop(o);
      await stampDo(() => {
        sbxStampSet(a === "stline" ? p.items.map(x => x.id) : [o.id], a !== "sttake");
        if (a === "stgive") {
          sbxStampSet(["M:" + o.id.slice(2)], seal);
        }
      });
      if (a === "stgive") {
        stage(true);
      }
    } else if (a === "stall" || a === "stnone") {
      const ids = pages.filter(p => p.li == null || p.d).flatMap(p => p.items.map(o => o.id));
      await stampDo(() => sbxStampSet(ids, a === "stall"));
    } else if (b.dataset.un) {
      await stampDo(() => sbxStampSet(sbxEarn(b.dataset.un!), !!b.dataset.on));
    } else if (a === "stback") {
      await stampDo(sbxStampBack);
    } else if (a === "stsee") {
      const p = pg();
      close();
      await openBook(p.d ? p.d.name : p.li == null ? "Milestones" : "line:" + p.li);
    } else if (a === "words") {
      const d = needBook();
      if (d) {
        await sbxDo(async () => {
          await sbxSetBook(d, num("#sbxw"), num("#sbxdu"));
          await sbxStamps();
        });
      }
    } else if (a === "streak") {
      await sbxDo(async () => {
        await sbxStreak(num("#sbxsk"), q<HTMLInputElement>("#sbxtd").checked);
        await sbxStamps();
      });
    } else if (a === "rm" || a === "rmall") {
      const gone = a === "rm" ? ds.filter(d => d.id === q<HTMLSelectElement>("#sbxrm").value) : ds;
      if (gone.length) {
        await sbxDo(async () => {
          for (const d of gone) {
            await removeDeck(d);
          }
        });
      }
    } else if (a === "offline") {
      await sbxDo(sbxDropOffline);
    } else if (a === "tmake" || a === "tlink") {
      const code = q<HTMLInputElement>("#sbxtc").value;
      await sbxDo(async () => {
        if (a === "tmake") {
          await sbxMakeTest();
        } else {
          await sbxLinkTest(code);
        }
      });
    } else if (a === "tsync") {
      try {
        const r = await cloudSync() as unknown as { pushed?: number; pulled?: number } | undefined;
        toast("Synced" + (r ? ": " + (r.pushed || 0) + " sent, " + (r.pulled || 0) + " received" : ""));
        await paintCount();
      } catch (err) {
        fail(err);
      }
    } else if (a === "tcopy") {
      await copyText(LS.get("clCode", ""), "Test code");
    } else if (a === "tdrop") {
      await sbxDo(sbxDropTest);
    } else if (a === "snap") {
      localStorage.setItem("sbxSnap", JSON.stringify(await sbxCount()));
      await paintCount();
      toast("Snapshot taken");
    } else if (a === "check") {
      try {
        q("#sbxchk").textContent = await sbxSaveCheck();
      } catch (err) {
        q("#sbxchk").textContent = "Save check failed: " + ((err as Error).message || String(err));
      }
    } else if (a === "reload") {
      sbxReload();
    } else if (a === "copy" || a === "share" || a === "file") {
      try {
        const s = await sbxMake();
        const code = await sbxEncode(s);
        q<HTMLTextAreaElement>("#sbxcode").value = code;
        if (a === "copy") {
          try {
            await navigator.clipboard.writeText(code);
            toast("Seed code copied (" + code.length + " characters)");
          } catch {
            q<HTMLTextAreaElement>("#sbxcode").select();
            toast("Select and copy the code", 3000);
          }
        } else if (a === "share") {
          await navigator.share({ title: "Zhàntái seed", text: code }).catch(() => undefined);
        } else {
          const u = URL.createObjectURL(new Blob([JSON.stringify(s)], { type: "application/json" }));
          const l = document.createElement("a");
          l.href = u;
          l.download = "learntw-seed-" + today() + ".json";
          l.click();
          setTimeout(() => URL.revokeObjectURL(u), 5000);
        }
      } catch (err) {
        fail(err);
      }
    } else if (a === "load") {
      const text = q<HTMLTextAreaElement>("#sbxcode").value;
      if (!text.trim()) {
        toast("Paste a seed code first");
        return;
      }
      await sbxDo(async () => sbxLoad(await sbxDecode(text)));
    } else if (a === "loadf") {
      q<HTMLInputElement>("#sbxf").click();
    } else if (a === "leave") {
      await sbxLeave();
    }
  };
  q<HTMLInputElement>("#sbxf").onchange = async () => {
    const f = q<HTMLInputElement>("#sbxf").files![0];
    if (f) {
      const text = await f.text();
      await sbxDo(async () => sbxLoad(await sbxDecode(text)));
    }
  };
}

const sbxB64 = (t: string) => Uint8Array.from(atob(t.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));

/* an unlock token "<claims>.<signature>" from the admin panel: signed with SANDBOX_KEY, for this site, not expired.
   Anything else (no token, a bad one, no WebCrypto) is false. */
async function sbxTokenOk(t: string | null): Promise<boolean> {
  try {
    const [body, sig] = String(t || "").split(".");
    if (!body || !sig) {
      return false;
    }
    const key = await crypto.subtle.importKey("jwk", SBX_PUB, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
    if (!(await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key, sbxB64(sig), new TextEncoder().encode(body)))) {
      return false;
    }
    const c = JSON.parse(new TextDecoder().decode(sbxB64(body))) as { h?: unknown; exp?: unknown };
    return c.h === location.hostname && typeof c.exp === "number" && c.exp > Date.now();
  } catch {
    return false;
  }
}

/* Next: a link from the admin panel (#sbx=…) is checked and kept on this device; the panel shows only with a good one */
async function sbxUnlocked(): Promise<boolean> {
  if (SBX_OPEN) {
    return true;
  }
  const m = /[#&]sbx=([\w.-]+)/.exec(location.hash);
  if (m) {
    history.replaceState(null, "", location.pathname + location.search);
    if (await sbxTokenOk(m[1])) {
      localStorage.setItem("sbxKey", m[1]);
      toast("Sandbox unlocked on this device");
      return true;
    }
    toast("That sandbox link isn’t valid", 3000);
  }
  if (await sbxTokenOk(sbxLs("sbxKey"))) {
    return true;
  }
  localStorage.removeItem("sbxKey");
  return false;
}

/* the way in: a row in Settings › Testing, and a red pill on screen while the sandbox is on */
async function sbxInit() {
  /* a sandbox left on stays visible, so it can always be left (and sync resumed), even after the unlock expires */
  if (!SBX || (!(await sbxUnlocked()) && !sbxOn())) {
    return;
  }
  if (SBX_NEXT) {
    markAdmin();
  }
  /* the book pages, without an account (book-pages.ts) */
  void bpSync();
  sbxStyle();
  if (sbxOn()) {
    sbxWatchSync();
  }
  if (!document.getElementById("setsbx")) {
    const b = document.createElement("button");
    b.className = "snr";
    b.id = "setsbx";
    b.type = "button";
    b.innerHTML = '<span class="zi" lang="zh-TW" aria-hidden="true">測</span><span class="snr-t"><b>Sandbox</b><small>Only on test builds</small></span>' + ic("chev").replace('class="i"', 'class="i chv"');
    b.onclick = () => {
      closeSettings();
      void sbxOpen();
    };
    $("tsgr").prepend(b);
    $("tsgr").classList.remove("hid");
    $("tsgh").classList.remove("hid");
  }
  if (sbxOn() || SBX_DT) {
    const p = document.createElement("button");
    p.className = "sbx-pill";
    p.id = "sbxpill";
    p.type = "button";
    p.textContent = "SANDBOX" + (SBX_DT ? " +" + sbxDays() + "d" : "") + (sbxNet !== "normal" ? " · " + sbxNet : "") + (sbxFull ? " · full" : "");
    p.onclick = () => void sbxOpen();
    document.body.append(p);
  }
  try {
    if (sessionStorage.getItem("sbxOpen") === "1") {
      sessionStorage.removeItem("sbxOpen");
      void sbxOpen();
    }
  } catch {
    /* no session storage: it stays shut */
  }
}
/* every script has loaded by then (the page's scripts sit at the end of the body) */
document.addEventListener("DOMContentLoaded", () => void sbxInit());
