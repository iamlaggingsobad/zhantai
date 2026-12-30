/* ---------- Book audio (2026-12-28): the recordings of the book page in view, and a whole book's kept for offline ----------
   A recording is the one the lessons play: a numbered track of the volume b1a, fetched and kept by lsPage (lesson.ts) in the
   Cache Storage "zt-books". Which page has which, and how high on it their marks are printed, comes with the list of volumes
   (GET /books, "on"), so only for whoever may read the books. */

/** the marks on a page: its tracks from top to bottom, each with the middle of its headphones there (0 the top or left, 1 the
    bottom or right) */
type BaMark = [track: number, y: number, x: number];

/** a book's recordings, when their pages are known. The list is read many times and is long: again only when it changed */
let baRead = { raw: "", vols: {} as BooksResult["vols"] };
function baVol(book: number) {
  const raw = bpWho() ? LS.get("books", "{}") : "";
  if (baRead.raw !== raw) {
    baRead = { raw, vols: bpVols() };
  }
  const v = baRead.vols[`b${book}a`];
  return v?.on && v.tracks ? v : null;
}
const baMarks = (book: number, kind: "t" | "w", page: number): BaMark[] => baVol(book)?.on![kind]?.[page] || [];
/** a track's name as the book prints it, "01-03" */
const baTrack = (book: number, n: number) => baVol(book)?.tracks![n - 1]?.[0] ?? String(n);
const saveData = () => !!(navigator as { connection?: { saveData?: boolean } }).connection?.saveData;

/* ---- the player: a button at each printed mark, then a bar above the arrows. It plays from there through the tracks of
   the page in view, whatever page is turned to meanwhile, until it is closed or the book is ---- */
const ba = {
  book: 0,
  /** where it was started: the volume, and its pages in view */
  kind: "t" as "t" | "w",
  pages: [] as number[],
  /** the tracks to play, none: the bar is closed; and which one is on */
  q: [] as number[],
  i: 0,
  url: "",
  load: false,
  /** why it can't be played */
  why: "",
  /** the same track again and again */
  rep: false,
  run: 0,
};
/** how far the two arrows go, in seconds */
const BA_SKIP = 5;
/** its own sound is in the app's player, not a word's */
const baMine = () => !!ba.url && aud.src === ba.url;
const baOn = () => ba.load || baMine() && !aud.paused && !aud.ended;

/** the pages in view and their tracks, each once */
function baHere() {
  const s = bpVol()?.sections[bp.sec];
  const pages = s ? (bp.slides[bpSl()] || []).filter(k => k >= 0).map(k => s.from + k) : [];
  return { pages, q: [...new Set(pages.flatMap(p => baMarks(bp.book, bp.kind, p).map(m => m[0])))] };
}

/** the play buttons of page k of the section, each on its printed headphones, as if they were the button; Book 1's grammar
    has none printed: after the heading */
function baBtns(k: number) {
  return baMarks(bp.book, bp.kind, bpVol().sections[bp.sec].from + k).map(([n, y, x]) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "ba-b";
    b.dataset.n = String(n);
    b.style.top = y * 100 + "%";
    b.style.left = x * 100 + "%";
    b.onclick = () => baTap(n);
    // two quick taps are play and pause, not a zoom; and no mark starts from here
    b.ondblclick = e => e.stopPropagation();
    b.onpointerdown = e => {
      if (mk.on) {
        e.stopPropagation();
      }
    };
    baFace(b);
    return b;
  });
}
/** play or pause, as this button's track is */
function baFace(b: HTMLElement) {
  const n = +b.dataset.n!;
  const on = ba.book === bp.book && ba.q[ba.i] === n && baOn();
  if (b.dataset.on !== String(on)) {
    b.dataset.on = String(on);
    b.innerHTML = `<span>${ic(on ? "pause" : "play")}</span>`;
    b.setAttribute("aria-label", `${on ? "Pause" : "Play"} recording ${baTrack(bp.book, n)}`);
  }
}

/** a mark's button: from that track on; the one that is on: pause, or go on */
function baTap(n: number) {
  if (ba.q.length && ba.book === bp.book && ba.q[ba.i] === n) {
    baToggle();
  } else {
    baStart(n);
  }
}

function baStart(n?: number) {
  const { pages, q } = baHere();
  if (!q.length) {
    return;
  }
  Object.assign(ba, { book: bp.book, kind: bp.kind, pages, q });
  $("bas").replaceChildren(...q.map((t, i) => new Option(baName(t), String(i))));
  baRoom(true);
  void baPlay(Math.max(0, q.indexOf(n ?? q[0])));
}

async function baPlay(i: number) {
  const run = ++ba.run;
  const vol = `b${ba.book}a`;
  if (baMine()) {
    aud.pause();
  }
  ba.i = i;
  ba.why = "";
  ba.load = true;
  baBar();
  try {
    const url = URL.createObjectURL(await lsPage(vol, ba.q[i]));
    if (run !== ba.run) {
      URL.revokeObjectURL(url);
      return;
    }
    baDrop();
    ba.url = aud.src = url;
    baKeys(true);
    baRate();
    baLoud();
  }
  catch (e) {
    if (run === ba.run) {
      ba.load = false;
      ba.why = navigator.onLine ? "Couldn’t load it: " + (e as Error).message + "." : "You’re offline, and it isn’t on this device yet.";
      baBar();
    }
    return;
  }
  ba.load = false;
  await baGo();
  const next = ba.q[i + 1];
  if (run === ba.run && next && !saveData()) {
    // the one after it, so there is no gap
    void lsPage(vol, next).catch(() => undefined);
  }
}

/** play, or go on after a pause */
async function baGo() {
  const run = ba.run;
  try {
    await aud.play();
  }
  catch (e) {
    const { name } = e as Error;
    // AbortError: paused or closed before it began
    if (run === ba.run && name === "NotAllowedError") {
      // it took too long to come for the phone to count the tap
      toast("Ready. Tap again to listen", 2600);
    } else if (run === ba.run && name !== "AbortError") {
      ba.why = "This device can’t play it.";
    }
  }
  baBar();
}

function baToggle() {
  if (!ba.q.length) {
    baStart();
  } else if (ba.load) {
    ba.run++;
    ba.load = false;
    baBar();
  } else if (ba.why || !baMine()) {
    void baPlay(ba.i);
  } else if (aud.ended) {
    // the page's last one is over: from its first again
    void baPlay(0);
  } else if (aud.paused) {
    void baGo();
  } else {
    aud.pause();
  }
}

function baDrop() {
  if (baMine()) {
    aud.pause();
    aud.removeAttribute("src");
  }
  URL.revokeObjectURL(ba.url);
  ba.url = "";
  baLoud();
}

/** stops it and closes the bar */
function baStop() {
  if (!ba.q.length) {
    return;
  }
  const had = $("bab").contains(document.activeElement);
  ba.run++;
  baDrop();
  ba.q = [];
  ba.load = false;
  baKeys(false);
  baRoom(false);
  baBar();
  if (had) {
    $("bpn").focus();
  }
}

/** room for the bar: the pages get smaller, it never covers them */
function baRoom(on: boolean) {
  bpTnEnd();
  $("bp").classList.toggle("aud", on);
  $("bab").classList.toggle("hid", !on);
  $("bavl").classList.toggle("hid", iosDevice());
  $("bavo").value = String(baVolume());
  paintPct($("bavo"));
  if (bp.fit) {
    bpFit();
  }
}

const baTime = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** the bar: the track, where it is from, and how far it is; and the buttons on the pages */
function baBar() {
  if (ba.q.length) {
    const on = baOn();
    const b = $("bat");
    if (b.dataset.on !== String(on)) {
      b.dataset.on = String(on);
      b.innerHTML = ic(on ? "pause" : "play");
      b.setAttribute("aria-label", on ? "Pause" : "Play");
    }
    const one = ba.q.length < 2;
    $("bas").classList.toggle("hid", one);
    $("ban").classList.toggle("hid", !one);
    $("ban").textContent = baName(ba.q[ba.i]);
    $("bas").value = String(ba.i);
    baTick();
  }
  $("bps").querySelectorAll<HTMLElement>(".ba-b").forEach(baFace);
}
/** "01-03 · p. 5": its name, and the page's printed number; the workbook's says so */
function baName(n: number) {
  const page = ba.pages.find(p => baMarks(ba.book, ba.kind, p).some(m => m[0] === n)) ?? ba.pages[0];
  const p1 = bpVols()[`b${ba.book}${ba.kind}`]?.sections.find(s => s.n)?.from ?? 1;
  return baTrack(ba.book, n) + (page >= p1 ? ` · ${ba.kind === "w" ? "workbook " : ""}p. ${page - p1 + 1}` : "");
}
/** the bar to drag and the two times, or what is the matter in their place. */
function baTick() {
  const say = ba.why || (ba.load ? "Loading…" : "");
  $("bal").classList.toggle("hid", !!say);
  $("baw").classList.toggle("hid", !say);
  if ($("baw").textContent !== say) {
    $("baw").textContent = say;
  }
  const all = baLen();
  const at = baMine() ? aud.currentTime : 0;
  const r = $("bar");
  r.disabled = !baMine();
  r.max = String(all);
  r.value = String(at);
  r.setAttribute("aria-valuetext", `${baTime(at)} of ${baTime(all)}`);
  $("ba0").textContent = baTime(at);
  $("ba1").textContent = all ? baTime(all) : "";
}
/** the list's length until the recording is here, or if the browser can't tell */
const baLen = () => baMine() && isFinite(aud.duration) ? aud.duration : baVol(ba.book)?.tracks![ba.q[ba.i] - 1]?.[1] ?? 0;

/** to a place in the track, playing or not */
function baSeek(t: number) {
  const all = baLen();
  if (baMine()) {
    aud.currentTime = Math.min(all, Math.max(0, t));
    baTick();
  }
}
const baSkip = (by: number) => baSeek(aud.currentTime + by);

/* the volume picked, kept on this device, for these recordings only: the words and lessons share the player and stay at
   full. An iPhone or iPad leaves the volume to its own buttons, so there is no slider there */
const baVolume = () => {
  const v = parseFloat(LS.get("baVol", "1"));
  return v >= 0 && v <= 1 ? v : 1;
};
function baLoud() {
  aud.volume = baMine() ? baVolume() : 1;
}
/** the speed picked, kept on this device; a lesson may have left another */
function baRate() {
  const r = +LS.get("baRate", "1") || 1;
  aud.defaultPlaybackRate = aud.playbackRate = r;
  aud.preservesPitch = true;
}
function baRepeat() {
  ba.rep = !ba.rep;
  $("bao").setAttribute("aria-pressed", String(ba.rep));
}

/** the phone's lock screen and a keyboard's media keys: what plays, and the same controls; off: none of ours */
function baKeys(on: boolean) {
  const m = navigator.mediaSession;
  if (!m) {
    return;
  }
  const step = (d: number) => ba.q[ba.i + d] ? () => void baPlay(ba.i + d) : null;
  const f: Partial<Record<MediaSessionAction, MediaSessionActionHandler | null>> = {
    play: () => aud.paused && baToggle(),
    pause: () => aud.pause(),
    seekbackward: d => baSkip(-(d.seekOffset || BA_SKIP)),
    seekforward: d => baSkip(d.seekOffset || BA_SKIP),
    seekto: d => baSeek(d.seekTime ?? 0),
    previoustrack: step(-1),
    nexttrack: step(1),
  };
  for (const [k, h] of Object.entries(f)) {
    try {
      m.setActionHandler(k as MediaSessionAction, on ? h : null);
    }
    catch (e) {
      // this browser doesn't have that one
    }
  }
  m.metadata = on && "MediaMetadata" in window ? new MediaMetadata({ title: baName(ba.q[ba.i]), artist: "站臺 Zhàntái", album: "Book " + ba.book }) : null;
}

(["play", "pause", "ended", "loadedmetadata"] as const).forEach(k => aud.addEventListener(k, () => {
  if (!baMine()) {
    return;
  }
  if (k === "ended" && ba.rep) {
    aud.currentTime = 0;
    void baGo();
  } else if (k === "ended" && ba.i + 1 < ba.q.length) {
    void baPlay(ba.i + 1);
  } else {
    baBar();
  }
}));
// another sound in the same player
aud.addEventListener("loadstart", baLoud);
aud.addEventListener("timeupdate", () => {
  if (baMine()) {
    baTick();
  }
});
$("bat").onclick = baToggle;
$("bak").onclick = () => baSkip(-BA_SKIP);
$("baf").onclick = () => baSkip(BA_SKIP);
$("bar").oninput = () => baSeek(+$("bar").value);
$("bav").value = String(+LS.get("baRate", "1") || 1);
$("bav").onchange = () => {
  LS.set("baRate", $("bav").value);
  if (baMine()) {
    baRate();
  }
};
$("bavo").oninput = () => {
  LS.set("baVol", $("bavo").value);
  paintPct($("bavo"));
  baLoud();
};
$("bao").onclick = baRepeat;
$("bax").onclick = baStop;
$("bas").onchange = () => void baPlay(+$("bas").value);

/* ---- "Download this book": every recording of a book, textbook and workbook, one after another into the same place the
   lessons keep theirs. What is there already isn't fetched again, so stopping, a dropped connection or a closed app only
   ever costs the track that was on its way ---- */
/** kept free for the app's own saving: the same 20 MB under which it warns "Storage almost full" (main.ts) */
const BD_ROOM = 20e6;
/** at most one request in this time (ms): the server takes 120 a minute from an account, and sync needs some. A track
    comes in pieces of about BD_PIECE bytes, a request each, so a long one is followed by a longer pause */
const BD_GAP = 700;
const BD_PIECE = 2.2e6;
/** this many failed tries in a row while online, then it waits for a tap */
const BD_TRIES = 6;

const bd = {
  /** the book on the line page, what is on this device of it, and the free room there (bytes; -1: the browser won't say) */
  book: 0,
  have: new Set<number>(),
  free: -1,
  /** the book being downloaded, or the last one */
  on: 0,
  st: "" as "" | "run" | "wait" | "full" | "err",
  why: "",
  run: 0,
  /** raised each time the line page asks: a slower answer for the book before then counts for nothing */
  ask: 0,
  /** the track on its way */
  cur: null as Promise<unknown> | null,
  /** ends a wait early */
  wake: null as (() => void) | null,
};
const bdBusy = () => bd.st === "run" || bd.st === "wait";
const bdMB = (n: number) => (n >= 1e7 ? Math.round(n / 1e6) : n > 0 ? Math.max(.1, Math.round(n / 1e5) / 10) : 0) + " MB";

/** the tracks of a book on this device */
async function bdHave(book: number) {
  const vol = `b${book}a`;
  const rev = bpVols()[vol]?.rev;
  const out = new Set<number>();
  if (rev && await caches.has(BP_CACHE)) {
    for (const r of await (await caches.open(BP_CACHE)).keys()) {
      const m = /\/books\/(\w+)\/(\d+)\?r=(\w+)$/.exec(r.url);
      if (m && m[1] === vol && m[3] === rev) {
        out.add(+m[2]);
      }
    }
  }
  return out;
}
/** the room left for the app, when the browser says */
async function bdFree() {
  try {
    const { quota, usage } = await navigator.storage.estimate();
    return quota ? quota - (usage || 0) : -1;
  }
  catch (e) {
    return -1;
  }
}

/** the line page shows a book (0: none that can be read here) */
async function bdRow(book: number) {
  const ask = ++bd.ask;
  const v = book ? baVol(book) : null;
  const have = v ? await bdHave(book) : new Set<number>();
  const free = v ? await bdFree() : -1;
  if (ask !== bd.ask) {
    return;
  }
  if (!v) {
    bd.book = 0;
    $("bd").classList.add("hid");
    return;
  }
  if (bd.book !== book) {
    bdOpen(false);
  }
  Object.assign(bd, { book, have, free });
  $("bd").classList.remove("hid");
  bdPaint();
}

/** waits, or until the connection or the app is back */
const bdNap = (ms: number) => new Promise<void>(ok => {
  let t = 0;
  const done = () => {
    clearTimeout(t);
    bd.wake = null;
    ok();
  };
  if (ms < Infinity) {
    t = window.setTimeout(done, ms);
  }
  bd.wake = done;
});

/** one track, and it is really kept: a lesson only loses its offline copy on a full device, here that is the point */
async function bdOne(vol: string, n: number, rev: string): Promise<number> {
  const { run } = bd;
  const b = await lsPage(vol, n);
  if (run !== bd.run) {
    // stopped meanwhile, or signed out: it isn't put back
    return b.size;
  }
  const c = await caches.open(BP_CACHE);
  const url = bpReq(vol, n, rev);
  if (!await c.match(url)) {
    await c.put(url, new Response(b, { headers: { "Content-Type": b.type } })).catch(() => {
      throw Object.assign(new Error("full"), { full: true });
    });
  }
  return b.size;
}

async function bdGo(book: number) {
  if (bdBusy()) {
    return;
  }
  const run = ++bd.run;
  const vol = `b${book}a`;
  const rev = bpVols()[vol]?.rev;
  Object.assign(bd, { on: book, st: "run", why: "" });
  bdPaint();
  const tracks = baVol(book)?.tracks || [];
  const all = tracks.length;
  const have = await bdHave(book);
  const end = (st: typeof bd.st, why = "") => {
    Object.assign(bd, { st, why });
    bdPaint();
    if ($("dk").classList.contains("hid") || bd.book !== book) {
      toast(st ? `Book ${book}’s download stopped: open its line to see why` : `Book ${book}’s recordings are on this device`, 4000);
    }
  };
  if (!all || !rev) {
    end("err", "These recordings aren’t open to you.");
    return;
  }
  let gone = 0;
  let tries = 0;
  for (let n = 1; n <= all;) {
    if (run !== bd.run) {
      return;
    }
    if (bd.book === book) {
      bd.have = have;
      bdPaint();
    }
    if (have.has(n)) {
      n++;
      continue;
    }
    if (bpVols()[vol]?.rev !== rev) {
      end("err", "The recordings were updated meanwhile. Start again to get the new ones.");
      return;
    }
    const t0 = Date.now();
    let pieces = 1;
    try {
      const free = await bdFree();
      if (free >= 0 && free < BD_ROOM + tracks[n - 1][2]) {
        throw Object.assign(new Error("full"), { full: true });
      }
      if (run !== bd.run) {
        return;
      }
      const one = bdOne(vol, n, rev);
      bd.cur = one;
      pieces = Math.max(1, Math.ceil(await one / BD_PIECE));
      have.add(n);
      tries = 0;
      n++;
    }
    catch (e) {
      const { status, full, message } = e as Error & { status?: number; full?: boolean };
      if (run !== bd.run) {
        return;
      }
      if (full) {
        end("full");
        return;
      }
      if (status === 404) {
        gone++;
        n++;
      } else if (status && status !== 429 && status < 500) {
        end("err", "Couldn’t go on: " + message + ". What came is kept.");
        return;
      } else {
        // dropped, or a busy server: goes on by itself
        if (navigator.onLine && status !== 429 && ++tries > BD_TRIES) {
          end("err", "The connection keeps dropping. What came is kept.");
          return;
        }
        bd.st = "wait";
        bdPaint();
        await bdNap(!navigator.onLine ? Infinity : status === 429 ? 6e4 : Math.min(3e4, 1e3 * 2 ** tries));
        if (run !== bd.run) {
          return;
        }
        bd.st = "run";
        continue;
      }
    }
    await bdNap(Math.max(0, pieces * BD_GAP - (Date.now() - t0)));
  }
  if (run === bd.run) {
    end(gone ? "err" : "", gone ? `${gone} of them ${gone > 1 ? "aren’t" : "isn’t"} on the server yet.` : "");
  }
}

/** stops it; what came stays */
function bdCancel() {
  bd.run++;
  bd.st = "";
  bd.why = "";
  bd.wake?.();
  bdPaint();
}

async function bdRemove(book: number) {
  if (!await uiConfirm(`Remove Book ${book}’s recordings?`, "They leave this device only. Lessons and book pages fetch theirs again when you play them.", { ok: "Remove", zi: "刪", danger: true })) {
    return;
  }
  if (bd.on === book) {
    bdCancel();
  }
  const run = bd.run;
  const wipe = async () => {
    const c = await caches.open(BP_CACHE);
    for (const r of await c.keys()) {
      if (r.url.includes(`/books/b${book}a/`)) {
        await c.delete(r);
      }
    }
    if (bd.book === book) {
      await bdRow(book);
    }
  };
  const cur = bd.cur;
  await wipe();
  // the track that was on its way may still land
  void cur?.catch(() => undefined).then(() => run === bd.run ? wipe() : undefined);
}

function bdOpen(on: boolean) {
  $("bdp").classList.toggle("hid", !on);
  $("bdgo").setAttribute("aria-expanded", String(on));
}

function bdPaint() {
  const v = bd.book ? baVol(bd.book) : null;
  if (!v) {
    return;
  }
  const mine = bd.on === bd.book;
  const st = mine ? bd.st : "";
  const all = v.tracks!.length;
  const n = bd.have.size;
  const size = v.tracks!.reduce((a, t) => a + t[2], 0);
  const left = v.tracks!.reduce((a, t, i) => a + (bd.have.has(i + 1) ? 0 : t[2]), 0);
  const full = n === all;
  const some = `${n} of ${all}`;
  $("bds").textContent = st === "run" ? `Downloading · ${some}`
    : st === "wait" ? `Waiting for the connection · ${some}`
    : st ? `Stopped · ${some} on this device`
    : full ? `On this device · ${all} recordings, ${bdMB(size)}`
    : n ? `${some} recordings on this device · ${bdMB(left)} to go`
    : `${all} recordings · ${bdMB(size)}`;
  $("bdt").textContent = full ? "Every recording of the textbook and the workbook plays without internet."
    : "Every recording of the textbook and the workbook, to play without internet. The pages are kept as you open them.";
  const bar = !full && (n > 0 || !!st);
  $("bdb").classList.toggle("hid", !bar);
  $("bdb").setAttribute("aria-valuenow", String(Math.round(100 * n / all)));
  $("bdb").setAttribute("aria-valuetext", `${some} recordings`);
  ($("bdb").firstElementChild as HTMLElement).style.transform = `scaleX(${n / all})`;
  $("bdc").textContent = bar ? `${some} · ${bdMB(left)} to go` : "";
  const busy = bdBusy();
  const note = st === "wait" ? "The connection dropped. It goes on by itself when it’s back."
    : st === "full" ? "儲存空間快滿了 Storage is almost full. It stopped to leave room for your progress. Free some space on this device, then download the rest."
    : st === "err" ? bd.why
    : full || st ? ""
    : busy ? `Book ${bd.on} is downloading. This one can start after it.`
    : bd.free >= 0 && bd.free < left + BD_ROOM ? `This device may not have room: about ${bdMB(Math.max(0, bd.free - BD_ROOM))} is free for it.`
    : saveData() ? `Data saver is on. This uses ${bdMB(left)} of data.`
    : "";
  if ($("bdn").textContent !== note) {
    // it is read out when it changes
    $("bdn").replaceChildren(...zhRuns(note));
  }
  $("bdg").classList.toggle("hid", full || mine && busy);
  $("bdg").disabled = busy;
  $("bdg").textContent = (n || st ? "Download the rest" : saveData() ? "Download anyway" : "Download") + " · " + bdMB(left);
  $("bdx").classList.toggle("hid", !(mine && busy));
  $("bdr").classList.toggle("hid", !n || mine && busy);
}

$("bdgo").onclick = () => bdOpen($("bdp").classList.contains("hid"));
$("bdg").onclick = () => void bdGo(bd.book);
$("bdx").onclick = bdCancel;
$("bdr").onclick = () => void bdRemove(bd.book);
addEventListener("online", () => {
  bd.wake?.();
});
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") {
    bd.wake?.();
  }
});
