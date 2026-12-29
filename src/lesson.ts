/* ---------- Lesson: a book lesson one part at a time (plan/BOOKS.md) ----------
   Dialogue, words, grammar, practice, with a Next button. Its text is the book's, so it comes like the scans, from the
   volume b1m of the book database, and only for whoever may read those (book-pages.ts). Answers are checked on the
   device. What is done is kept on this device (lsOk, lsFin, lsAt), synced and in backups (cloud.ts). */
/** a place in the book's recordings (the volume b1a): track, from and to in seconds */
type LsAu = [number, number, number];
/** cut out of a scanned page (box), or one of an official test's own, kept in that lesson's file (n: its name, wh: its size) */
interface LsPic { vol: string; page: number; box?: [number, number, number, number]; n?: string; wh?: [number, number]; alt: string }
interface LsItem {
  id: string;
  k: "type" | "pick" | "order" | "free";
  /** the question, cut into words by spaces */
  q?: string;
  /** pick: the choices, the right one first */
  o?: string[];
  /** pick: other choices that are right too */
  also?: string[];
  /** pick: the choices as pictures, in the order of o, which is then only read out */
  op?: LsPic[];
  /** type and order: the answers taken as right, the best one first */
  a?: string[];
  /** type: any other answer that is right, in 台 spelling without punctuation */
  re?: string;
  /** type: only characters will do */
  hz?: 1;
  /** pick: the choices are pinyin; type: only pinyin will do */
  py?: 1;
  /** said by this device's voice, not shown before the answer (an official test, here or in stop.ts); a dialogue line by
      line, each with who says it ("男 ： 你 好 。"), a voice for each */
  hear?: string | string[];
  /** free (a: an example, line by line; none: about the learner, only done or not): the answer is spoken: record yourself, then compare */
  rec?: 1;
  /** the book's recording of it */
  au?: LsAu;
  /** what the recording says, line by line: shown after the answer */
  say?: string[];
  /** order: the closing punctuation */
  end?: string;
  tip?: string;
  note?: string;
  pic?: LsPic;
}
/** half: of a long lesson over two stops, 1 when it goes with the first; opt: extra practice a finished lesson doesn't need;
    vid: the publisher's animation of it, a YouTube id; hear: as an item's, for all its questions */
interface LsSet { zh?: string; en: string; vol?: string; page?: number; half?: 1; opt?: 1; vid?: string; hear?: string | string[]; au?: LsAu; say?: string[]; text?: string[]; ex?: [string, string, LsAu?][]; read?: string | string[]; ask?: string; pic?: LsPic; items: LsItem[] }
interface LsPart {
  id: string;
  type: "text" | "vocab" | "sets";
  zh: string;
  en: string;
  vol?: string;
  page?: number;
  pic?: LsPic;
  lines?: { who: string; zh: string; en: string; au?: LsAu }[];
  words?: string[];
  sets?: LsSet[];
}
/** to: an official test's last lesson (n its first) */
interface Lesson { book: number; n: number; to?: number; zh: string; en: string; words: Record<string, [string, string, string, string?]>; parts: LsPart[]; pics?: Record<string, string> }

/** the words the next session keeps to, and the lesson it goes back to (start() in session.ts) */
let lsWords: Set<string> | null = null;
let lsRet = "";

const ls = {
  from: "dk",
  g: "",
  /** a long lesson over two stops: which half is open */
  half: undefined as 1 | 2 | undefined,
  /** a stop's test is open (stop.ts): told of each answer; nothing is kept as done */
  test: null as ((ok: boolean) => void) | null,
  /** the installed book, for its word audio and practice */
  did: "",
  l: null as Lesson | null,
  at: 0,
  /** what the header says: its station, and the lesson (or the test) */
  stop: null as MetroStop | null,
  zh: "",
  en: "",
  cards: new Map<string, Card>(),
  run: 0,
};

/** the map kept under k, read-only. Asked for every question on screen, and thousands of answers long in the end: read
    again only when it changed */
const lsRead = new Map<string, { raw: string; map: Record<string, number> }>();
const lsMap = (k: string): Readonly<Record<string, number>> => {
  const raw = LS.get(k, "{}");
  let r = lsRead.get(k);
  if (r?.raw !== raw) {
    r = { raw, map: {} };
    try {
      r.map = JSON.parse(raw) as Record<string, number>;
    }
    catch (e) {
      // nothing kept
    }
    lsRead.set(k, r);
  }
  return r!.map;
};
const lsDone = (id: string) => !ls.test && !!lsMap("lsOk")[id];
const lsMark = (id: string) => {
  if (!ls.test) {
    LS.set("lsOk", JSON.stringify({ ...lsMap("lsOk"), [id]: 1 }));
    LS.set("lastEdit", String(Date.now()));
  }
};
/** exercises are done by their answers, so half a lesson's and the whole one's agree */
const lsPartDone = (p: LsPart) => p.sets ? p.sets.every(s => s.opt || lsOkSet(s) === s.items.length) : lsDone(p.id);
/** the half of a lesson that is one stop: its dialogue, words and grammar; the practice (and Book 6's third text) comes with the second */
function lsHalf(l: Lesson, half: 1 | 2): Lesson {
  const parts = l.parts.map(p => /\.g$/.test(p.id) ? { ...p, sets: p.sets!.filter(s => (s.half === 1) === (half === 1)) } : p);
  return { ...l, parts: parts.filter(p => p.sets ? p.sets.length && (half === 2 || /\.g$/.test(p.id)) : p.id.endsWith("1") === (half === 1)) };
}
/** a lesson as it opens here: one stop's half of it, without the listening exercises when there are no recordings */
function lsFit(l: Lesson, half?: 1 | 2): Lesson {
  const x = half ? lsHalf(l, half) : l;
  return bpVols()[`b${l.book}a`] ? x : { ...x, parts: x.parts.filter(p => !p.id.endsWith(".h")) };
}
const lsPy = () => LS.get("lsPy", "1") === "1";
const lsEn = () => LS.get("lsEn", "0") === "1";
const lsSlow = () => LS.get("lsSlow", "0") === "1";

/** "B1L01" → is there a lesson to open here? */
function lsHas(g: string | undefined) {
  const m = /^B(\d+)L(\d+)$/.exec(g || "");
  const v = m && "caches" in window ? bpVols()[`b${+m[1]}m`] : undefined;
  return !!(m && v && v.sections.some(s => s.n === +m[2]));
}

const lsComing = new Map<string, Promise<Blob>>();
/** one page of a volume, from this device or the server (then kept, as the reader does) */
function lsPage(vol: string, page: number): Promise<Blob> {
  // a recording fetched ahead and asked for meanwhile comes once
  const key = vol + "/" + page;
  let p = lsComing.get(key);
  if (!p) {
    p = lsFetch(vol, page).finally(() => lsComing.delete(key));
    lsComing.set(key, p);
  }
  return p;
}
async function lsFetch(vol: string, page: number): Promise<Blob> {
  const v = bpVols()[vol];
  if (!v) {
    throw new Error("this book isn’t open to you");
  }
  const c = await caches.open(BP_CACHE);
  const url = bpReq(vol, page, v.rev);
  const had = await c.match(url);
  if (had) {
    return had.blob();
  }
  const key = `${vol}/${String(page).padStart(3, "0")}`;
  const bits: Uint8Array<ArrayBuffer>[] = [];
  // a recording is up to 7 MB: it comes in pieces (a server from before that sends it whole)
  for (let at: number | undefined = 0; at !== undefined;) {
    const r: BookPages = await bpApi<BookPages>("/books/pages?keys=" + key + (vol[2] === "a" ? "&at=" + at : ""));
    if (r.pages[key]) {
      bits.push(Uint8Array.from(atob(r.pages[key]), ch => ch.charCodeAt(0)));
    }
    at = r.next;
  }
  if (!bits.length) {
    // 404: a book's download goes on without it (book-audio.ts)
    throw Object.assign(new Error("it is missing on the server"), { status: 404 });
  }
  const b = new Blob(bits, { type: { m: "application/json", a: v.mime || "audio/mp4" }[vol[2]] || "image/webp" });
  await c.put(url, new Response(b, { headers: { "Content-Type": b.type } })).catch(() => undefined);
  return b;
}

/** opens a lesson, "B1L01", of the installed book did, at the part last read; half: only that stop's part of it */
async function openLesson(g: string, did: string, half?: 1 | 2) {
  const m = /^B(\d+)L(\d+)$/.exec(g);
  if (!m || !lsHas(g)) {
    return;
  }
  lineRidden(did);
  const run = ++ls.run;
  const from = cur_() || "home";
  if (from !== "ls") {
    ls.from = from;
  }
  ls.g = g;
  ls.did = did;
  ls.half = half;
  ls.test = null;
  ls.l = null;
  const li = +m[1] - 1;
  $("ls").style.cssText = `--ln:${lnFill(li)};--ln-tx:${lnText(li)};--on-ln:${lnOn(li)}`;
  const one = half && lineStops(li).find(p => p.lesson === +m[2] && p.plan?.half === half);
  ls.stop = one ? stopAtCode(li, one.code) : metroStopAt(li, +m[2]);
  ls.zh = METRO_BOOKS[li].titles[+m[2] - 1] || "";
  ls.en = `Lesson ${+m[2]}`;
  lsRide("", ls.en, 0, 0);
  $("lsn").replaceChildren();
  $("lsm").innerHTML = "<p class=\"ls-msg\">Loading…</p>";
  $("lsnx").classList.add("hid");
  lsShut();
  show_("ls");
  try {
    const l = JSON.parse(await (await lsPage(`b${+m[1]}m`, +m[2])).text()) as Lesson;
    const d = await dbGet("decks", did);
    if (run !== ls.run) {
      return;
    }
    ls.cards = new Map();
    for (const c of d ? d.cards : []) {
      if (!ls.cards.has(c.h) || c.g === g) {
        ls.cards.set(c.h, c);
      }
    }
    ls.l = lsFit(l, half);
    ls.en = `Lesson ${l.n}${half ? ", part " + half : ""} · ${l.en}`;
    lsGo(Math.min(lsMap("lsAt")[g + (half || "")] || 0, ls.l.parts.length - 1));
    void lsAhead(run);
  }
  catch (e) {
    if (run !== ls.run) {
      return;
    }
    const p = document.createElement("p");
    p.className = "ls-msg";
    p.textContent = navigator.onLine ? "Couldn’t load this lesson: " + (e as Error).message + "." : "You’re offline, and this lesson isn’t on this device yet.";
    const b = lsBtn("btn2", "Try again", () => void openLesson(g, did, half));
    $("lsm").replaceChildren(p, b);
  }
}

/** stops its sounds and empties it */
function lsLeave() {
  ls.run++;
  lsHush();
  lsVoiceOff();
  lsTracks.forEach(u => URL.revokeObjectURL(u));
  lsTracks.clear();
  $("lsm").replaceChildren();
  ls.test = null;
}
function closeLesson() {
  lsLeave();
  if (ride?.on) {
    // left midway: Home plans the ride again from what is done
    stNew = false;
    void home();
    return;
  }
  if (stNew) {
    // a stamp was earned: the screen behind shows it
    stNew = false;
    void (ls.from === "dk" ? openDeck(ls.did, true) : home(ls.from === "trip" ? "trip" : undefined));
    return;
  }
  show_(ls.from, true);
  if (ls.from === "dk" && deck) {
    // the parts done since
    renderDeck();
  }
}

/** back from practising its words */
async function lsReturn() {
  const g = lsRet;
  lsRet = "";
  await openDeck(ls.did, true);
  await openLesson(g, ls.did, ls.half);
}

/* ---------- small builders ---------- */
function lsBtn(cls: string, t: string, f: () => void) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = cls;
  b.textContent = t;
  b.onclick = f;
  return b;
}
function lsEl(tag: string, cls: string, ...kids: (Node | string)[]) {
  const e = document.createElement(tag);
  e.className = cls;
  e.append(...kids);
  return e;
}
const LS_HAN = /[\u3400-\u9fff]/;

/** a word's pinyin where it stands: 不 is said bú before a fourth tone; 一 yí before a fourth tone or 個, else yì,
    but yī as a number in order (一樓, 一號) */
function lsPin(w: string, next?: string) {
  const p = ls.l!.words[w]?.[0] || "";
  const n = (w === "不" || w === "一") && next ? pySyls(ls.l!.words[next]?.[0] || "")[0] : undefined;
  if (!n || (w === "一" && /^[樓月號]/.test(next!))) {
    return p;
  }
  if (w === "不") {
    return n.t === 4 ? "bú" : p;
  }
  return n.t === 4 || next === "個" ? "yí" : "yì";
}

/** a word with its pinyin p above: each syllable centred over its own character. 兒 shares the syllable before it (哪兒 nǎr),
    a number may be read out (5分 wǔ fēn) or stand as it is (台北101) */
function lsOver(w: string, p: string): Node[] {
  const col = (t: string, y: Node | "") => {
    const r = y && lsEl("span", "ls-py", y);
    if (r) {
      r.lang = "zh-Latn-pinyin";
    }
    return lsEl("span", "ls-k", r, t);
  };
  if (!p) {
    return [document.createTextNode(w)];
  }
  // one syllable has one tone mark: Tǔěrqí → Tǔ'ěrqí
  const sy = pySyls(p.replace(/([āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ][aeiouü]*)(?=[āáǎàēéěèōóǒò])/g, "$1'"));
  const cut = (re: RegExp) => w.match(re) || [];
  const read = (x: string, num: boolean) => LS_HAN.test(x) || (num && /[\d〇]/.test(x));
  for (const [re, num] of [[/./gu, false], [/./gu, true], [/.兒?/gu, false]] as [RegExp, boolean][]) {
    const cs = cut(re);
    if (sy.length && cs.filter(x => read(x, num)).length === sy.length) {
      let k = 0;
      return cs.map(x => {
        if (!read(x, num)) {
          return col(x, "");
        }
        const y = sy[k++].s;
        // diǎnr is read as diǎn: its r is written back
        return col(x, pyNode(x.length > 1 && !y.endsWith("r") ? y + "r" : y));
      });
    }
  }
  return [col(w, pyNode(p))];
}

/** "我 很 好 。" → a line of words to tap, pinyin above when it is on */
function lsZh(t: string, tap = true) {
  const box = lsEl("span", "ls-zh");
  if (!LS_HAN.test(t)) {
    // a question in English
    box.append(lsEl("span", "ls-pt", t));
    return box;
  }
  box.lang = "zh-TW";
  const a = t.split(" ");
  let last: HTMLElement | null = null;
  a.forEach((w, i) => {
    if (!LS_HAN.test(w)) {
      // punctuation stays with the word before it
      const s = lsEl("span", "ls-pt", w);
      (last || box).append(s);
      return;
    }
    const b = document.createElement(tap ? "button" : "span");
    b.className = "ls-c";
    b.append(...lsOver(w, lsPy() ? lsPin(w, a[i + 1]) : ""));
    if (tap) {
      (b as HTMLButtonElement).type = "button";
      b.setAttribute("aria-label", w);
      b.onclick = () => lsWord(w, b);
    }
    last = lsEl("span", "ls-g", b);
    box.append(last);
  });
  return box;
}
/** a run of characters cut into the lesson's words, the longest first: 日本人 → 日本 人 */
function lsCut(t: string) {
  const out: string[] = [];
  for (let i = 0; i < t.length;) {
    let n = t.length - i;
    while (n > 1 && !ls.l!.words[t.slice(i, i + n)]) {
      n--;
    }
    out.push(t.slice(i, i + n));
    i += n;
  }
  return out;
}
const lsPlain = (t: string) => t.replace(/ /g, "");
/** what is said, as the voice gets it: a text, or a dialogue line by line */
const lsTurns = (t: string | string[]) => {
  const l = [t].flat().map(lsPlain);
  return typeof t === "string" || (l.length === 1 && !/^[男女]：/.test(l[0])) ? l[0] : l;
};

/* ---------- sound: the book's recordings (a place in a track of the volume b1a), the deck's own of a word, and this
   device's Chinese voice for what neither has ---------- */
/** the volume of the open book's recordings, when there is one */
const lsRec = () => {
  const vol = `b${ls.l ? ls.l.book : 1}a`;
  return bpVols()[vol] ? vol : "";
};
/** tracks ready to play, by volume and page; let go when the lesson closes */
const lsTracks = new Map<string, string>();
/** what is playing: its button, and what to undo when it stops */
let lsNow: { b: HTMLButtonElement; end: () => void } | null = null;
let lsTurn = 0;

async function lsTrack(page: number) {
  const run = ls.run;
  const vol = lsRec();
  const key = vol + "/" + page;
  const had = lsTracks.get(key);
  if (had) {
    return had;
  }
  const b = await lsPage(vol, page);
  if (run !== ls.run) {
    // closed meanwhile: an address made now would never be let go
    throw new Error("closed");
  }
  // a second tap while it loaded: one address for both
  const url = lsTracks.get(key) || URL.createObjectURL(b);
  lsTracks.set(key, url);
  return url;
}

/** the tracks of an open lesson, one by one, the part being read first: ready when asked for, and offline */
async function lsAhead(run: number) {
  const vol = lsRec();
  if (!vol || (navigator as { connection?: { saveData?: boolean } }).connection?.saveData) {
    return;
  }
  const ps = ls.l!.parts;
  const au = [...ps.slice(ls.at), ...ps.slice(0, ls.at)].flatMap(p => [...(p.lines || []).map(x => x.au), ...(p.sets || []).flatMap(s => [s.au, ...(s.ex || []).map(x => x[2]), ...s.items.map(i => i.au)])]);
  for (const page of new Set(au.filter(a => a).map(a => a![0]))) {
    if (run !== ls.run) {
      return;
    }
    try {
      await lsPage(vol, page);
    }
    catch (e) {
      // offline: asked for again when it is played
      return;
    }
  }
}

/** plays a place in a recording; at: told the time as it goes. False when it can't be had */
async function lsPlay([page, from, to]: LsAu, stop: () => void, at?: (t: number) => void): Promise<boolean> {
  const turn = lsTurn;
  let url: string;
  try {
    url = await lsTrack(page);
  }
  catch (e) {
    return turn !== lsTurn;
  }
  if (turn !== lsTurn) {
    return true;
  }
  if (aud.src !== url) {
    aud.src = url;
    aud.load();
  }
  if (aud.readyState < 1) {
    const ok = await new Promise<boolean>(r => {
      aud.addEventListener("loadedmetadata", () => r(true), { once: true });
      aud.addEventListener("error", () => r(false), { once: true });
      // a phone may wait for play() before it reads anything
      setTimeout(() => r(true), 1500);
    });
    if (turn !== lsTurn) {
      return true;
    }
    if (!ok) {
      return false;
    }
  }
  aud.currentTime = from;
  aud.defaultPlaybackRate = aud.playbackRate = lsSlow() ? .75 : 1;
  aud.preservesPitch = true;
  try {
    await aud.play();
  }
  catch (e) {
    if (turn !== lsTurn) {
      return true;
    }
    if ((e as Error).name === "NotAllowedError") {
      // it took too long to come for the phone to count the tap
      toast("Ready. Tap again to listen", 2600);
      stop();
      return true;
    }
    return false;
  }
  const tick = setInterval(() => {
    if (turn !== lsTurn) {
      clearInterval(tick);
      return;
    }
    at?.(aud.currentTime);
    if (aud.currentTime >= to || aud.ended) {
      clearInterval(tick);
      stop();
    }
  }, 40);
  return true;
}

/** a button that plays, and stops when tapped again: the recording when there is one, else a voice says t */
function lsHear(b: HTMLButtonElement, t: string | string[], au?: LsAu, at?: (t: number) => void) {
  const mine = lsNow?.b === b;
  lsHush();
  if (mine) {
    return;
  }
  if (!au || !lsRec()) {
    void lsSay(t);
    return;
  }
  const icon = b.innerHTML;
  const name = b.getAttribute("aria-label");
  b.innerHTML = ic("stop") + (name ? "" : "Stop");
  if (name) {
    b.setAttribute("aria-label", "Stop");
  }
  lsNow = { b, end: () => {
    b.innerHTML = icon;
    if (name) {
      b.setAttribute("aria-label", name);
    }
    at?.(-1);
  } };
  void lsPlay(au, lsHush, at).then(ok => {
    if (!ok && lsNow?.b === b) {
      lsHush();
      void lsSay(t);
    }
  });
}
/** the wide button of a dialogue or a question */
function lsListen(name: string, t: string | string[], au?: LsAu, at?: (t: number) => void) {
  const b = lsBtn("btn2 ls-hear", "", () => lsHear(b, t, au, at));
  b.innerHTML = ic("volume") + name;
  return b;
}

function lsHush() {
  lsTurn++;
  aud.pause();
  const was = lsNow;
  lsNow = null;
  was?.end();
  if ("speechSynthesis" in window) {
    speechSynthesis.cancel();
  }
}
/** the lines of a dialogue as said, without who says them, and a voice for each speaker: 男 a man's, 女 a woman's, others by
    turns. A device with one Chinese voice says them higher and lower */
function lsCast(vs: SpeechSynthesisVoice[], said: string | string[]) {
  const tw = vs.filter(x => /^zh[-_]TW/i.test(x.lang));
  const zh = tw.length ? tw : vs.filter(x => /^zh[-_](?!HK)/i.test(x.lang));
  // some voices need the network
  const near = zh.filter(x => x.localService);
  const all = !navigator.onLine && near.length ? near : zh;
  const men = /li-?mu|zhiwei|yun-?(jhe|j|x|y)|x-ct[de]-|(^|[^e])male|男/i;
  const man = all.find(x => men.test(x.name));
  const woman = all.find(x => x !== man && !men.test(x.name));
  if (typeof said === "string") {
    return [{ t: said, v: all[0], pitch: 1 }];
  }
  const who: string[] = [];
  return said.map(l => {
    const m = /^([^：，。？！、]{1,3}(?<![說問答]))：/.exec(l);
    const t = m ? l.slice(m[0].length) : l;
    if (!m) {
      return { t, v: all[0], pitch: 1 };
    }
    if (!who.includes(m[1])) {
      who.push(m[1]);
    }
    const low = m[1] === "男" || m[1] !== "女" && who.indexOf(m[1]) % 2 === 0;
    return low ? { t, v: man || all[0], pitch: man ? 1 : .7 } : { t, v: woman || all[0], pitch: woman ? 1 : 1.3 };
  });
}

async function lsSay(t: string | string[]) {
  lsHush();
  // the deck may write the word another way (好幾（種）): the lesson then names the card
  const c = typeof t === "string" ? ls.cards.get(t) ?? ls.cards.get(ls.l?.words[t]?.[3] ?? "") : undefined;
  if (c && c.a) {
    const k = ls.did + "|" + c.a;
    const r = urls[k] ? null : await dbGet("media", k);
    if (r) {
      urls[k] = URL.createObjectURL(new Blob([r.d as BlobPart], { type: r.t }));
    }
    if (urls[k]) {
      aud.src = urls[k];
      aud.defaultPlaybackRate = 1;
      aud.playbackRate = 1;
      await aud.play().catch(() => undefined);
      return;
    }
  }
  if (!("speechSynthesis" in window)) {
    toast("This device has no voice for sentences", 2600);
    return;
  }
  const vs = speechSynthesis.getVoices();
  const lines = lsCast(vs, t);
  if (vs.length && !lines[0].v) {
    toast("This device has no Chinese voice", 2600);
    return;
  }
  lines.forEach(l => {
    const u = new SpeechSynthesisUtterance(l.t);
    u.lang = "zh-TW";
    u.rate = .8;
    u.pitch = l.pitch;
    if (l.v) {
      u.voice = l.v;
    }
    speechSynthesis.speak(u);
  });
}
function lsSnd(t: string, au?: LsAu) {
  const b = lsBtn("ls-snd", "", () => lsHear(b, t, au));
  b.innerHTML = ic("volume");
  b.setAttribute("aria-label", "Listen");
  return b;
}

/* ---------- a tapped word ---------- */
function lsWord(w: string, from: HTMLElement) {
  lsShut();
  const [p, e, ps] = ls.l!.words[w];
  from.classList.add("on");
  const h = lsEl("b", "", w);
  h.lang = "zh-TW";
  const x = lsBtn("ls-snd ls-x", "", () => {
    lsShut();
    from.focus();
  });
  x.innerHTML = ic("x");
  x.setAttribute("aria-label", "Close");
  const m = lsEl("p", "", e);
  if (ps) {
    m.prepend(posChip(ps));
  }
  $("lss").replaceChildren(lsEl("div", "ls-sr", h, pyNode(p), lsSnd(w), x), m);
  $("lss").classList.remove("hid");
}
/** closes the word; false when none was open */
function lsShut() {
  const open = !$("lss").classList.contains("hid");
  $("lss").classList.add("hid");
  document.querySelectorAll("#ls .ls-c.on").forEach(x => x.classList.remove("on"));
  return open;
}

/** a picture: cut out of its scanned page, or an official test's own */
function lsPic(p: LsPic) {
  const c = document.createElement("canvas");
  c.className = "ls-pic";
  c.setAttribute("role", "img");
  c.setAttribute("aria-label", p.alt);
  const [x0, y0, x1, y1] = p.box || [0, 0, 1, 1];
  // every scan is 1400 wide and about 1.39 times as tall: the right room before it is there
  c.width = p.wh ? p.wh[0] : Math.round((x1 - x0) * 1400);
  c.height = p.wh ? p.wh[1] : Math.round((y1 - y0) * 1945);
  void (async () => {
    const page = await lsPage(p.vol, p.page);
    const url = p.n ? "data:image/webp;base64," + (JSON.parse(await page.text()) as Lesson).pics![p.n] : URL.createObjectURL(page);
    const i = new Image();
    i.src = url;
    await i.decode();
    c.getContext("2d")!.drawImage(i, x0 * i.naturalWidth, y0 * i.naturalHeight, (x1 - x0) * i.naturalWidth, (y1 - y0) * i.naturalHeight, 0, 0, c.width, c.height);
    URL.revokeObjectURL(url);
  })().catch(() => c.replaceWith(lsEl("p", "ls-msg", "Picture not loaded: " + p.alt)));
  return c;
}

const lsBook = (vol: string, page: number) => {
  const b = lsBtn("ls-bk", "Book page", () => {
    lsHush();
    lsMic?.();
    openPages(ls.g, { kind: vol.endsWith("w") ? "w" : "t", page });
  });
  return b;
};

/* ---------- the parts ---------- */
const lsOkSet = (s: LsSet) => s.items.filter(i => lsDone(i.id)).length;

/** the header (train.ts): the board says the station, then zh and en; stop at of n, done: that one is finished */
function lsRide(zh: string, en: string, at: number, n: number, done = false) {
  const s = ls.stop;
  $("lsct").textContent = n ? `${Math.min(at + 1, n)} / ${n}` : "";
  carIn("lscar");
  carSet({
    key: `l${ls.run}.${n}`, part: at, to: n && s ? s.id : "", from: n && s ? carFrom(s) : "", gone: at + +done, left: Math.max(n, 1) - at - +done,
    red: s?.zh || "", big: zh, small: en, zh: s?.zh || "", en: s?.en || "",
  }, done);
}
$("lsmo").onclick = () => {
  const head = lsEl("p", "car-wn", Object.assign(lsEl("b", "", ls.zh), { lang: "zh-TW" }), lsEl("small", "", ls.en));
  const parts = ls.test || !ls.l ? [] : ls.l.parts.map((p, i) => {
    const b = lsBtn("", "", () => {
      carMenuShut();
      lsGo(i);
    });
    b.append(Object.assign(lsEl("span", "", p.zh), { lang: "zh-TW" }), lsEl("span", "", p.en));
    if (lsPartDone(p)) {
      b.insertAdjacentHTML("beforeend", ic("check"));
      b.setAttribute("aria-label", p.zh + " " + p.en + ", done");
    }
    if (i === ls.at) {
      b.setAttribute("aria-current", "step");
    }
    return b;
  });
  carMenu($("lsmo"), [head, ...parts]);
};

function lsNav() {
  const l = ls.l!;
  const now = l.parts[ls.at];
  // the last part done is the platform; a text has no answers to say it is done
  lsRide(now.zh, now.en, ls.at, l.parts.length, ls.at === l.parts.length - 1 && !!now.sets && lsPartDone(now));
  $("lsn").replaceChildren(...l.parts.map((p, i) => {
    const b = lsBtn((i <= ls.at ? "on" : "") + (lsPartDone(p) ? " ls-dn" : ""), "", () => lsGo(i));
    b.setAttribute("aria-label", p.zh + " " + p.en + (lsPartDone(p) ? ", done" : ""));
    b.title = p.zh + " " + p.en;
    if (i === ls.at) {
      b.setAttribute("aria-current", "step");
    }
    return b;
  }));
  const next = l.parts[ls.at + 1];
  $("lsnx").classList.remove("hid", "ls-skip");
  const then = rideThen();
  $("lsnx").textContent = rideHere() ? (then ? "Next: " + then.en : "Arrive") : next ? "Next: " + next.en : "Finish lesson";
}

function lsGo(i: number) {
  ls.at = i;
  pickSet("at:" + ls.g + (ls.half || ""), String(i));
  lsHush();
  lsShut();
  lsDraw();
  $("lsm").scrollTop = 0;
}

function lsDraw() {
  const p = ls.l!.parts[ls.at];
  // the board above says it: here for screen readers
  const h = lsEl("h2", "tt-k", p.zh + " ", Object.assign(lsEl("small", "", p.en), { lang: "en" }));
  h.lang = "zh-TW";
  const tg = (k: string, t: string, on: boolean) => {
    const b = lsBtn("ls-tg", t, () => {
      LS.set(k, on ? "0" : "1");
      const y = $("lsm").scrollTop;
      lsHush();
      lsShut();
      lsDraw();
      $("lsm").scrollTop = y;
      document.querySelector<HTMLElement>(`#ls [data-k="${k}"]`)?.focus();
    });
    b.dataset.k = k;
    b.setAttribute("aria-pressed", String(on));
    return b;
  };
  const rec = lsRec();
  const tgs = lsEl("div", "ls-tgs", tg("lsPy", "Pinyin", lsPy()), tg("lsEn", "English", lsEn()));
  if (rec && (p.lines?.some(x => x.au) || p.sets?.some(s => s.au || s.ex?.some(x => x[2]) || s.items.some(i => i.au)))) {
    tgs.append(tg("lsSlow", "Slow", lsSlow()));
  }
  const box = lsEl("div", "ls-w", lsEl("div", "ls-bar", h, tgs));
  if (p.pic) {
    box.append(lsPic(p.pic));
  }
  const rows = (p.lines || []).map(x => lsLine(x.zh, x.en, x.au));
  const first = p.lines?.[0]?.au;
  const last = p.lines?.at(-1)?.au;
  if (rec && first && last && first[0] === last[0]) {
    box.append(lsListen("Play the dialogue", p.lines!.map(x => lsPlain(x.zh)).join(""), [first[0], first[1], last[2]], t => {
      p.lines!.forEach((x, i) => {
        const on = !!x.au && t >= x.au[1] && t < x.au[2];
        if (on && !rows[i].classList.contains("on")) {
          rows[i].scrollIntoView({ block: "nearest" });
        }
        rows[i].classList.toggle("on", on);
      });
    }));
  }
  p.lines?.forEach((x, i) => {
    // a reading has nobody speaking
    if (x.who) {
      const who = lsEl("div", "ls-who", x.who);
      who.lang = "zh-TW";
      box.append(who);
    }
    box.append(rows[i]);
  });
  if (p.words) {
    box.append(...p.words.map(w => {
      const [py, en] = ls.l!.words[w];
      const b = lsEl("b", "", w);
      b.lang = "zh-TW";
      return lsEl("div", "ls-wd", b, lsEl("span", "", pyNode(py), lsEl("small", "", en)), lsSnd(w));
    }));
    if (p.words.some(w => ls.cards.has(w))) {
      box.append(lsBtn("btn2 ls-q", "Quiz me on these words", () => void lsQuiz(p.words!)));
    }
  }
  p.sets?.forEach((s, i) => box.append(lsSet(s, p, i)));
  if (p.vol && p.page) {
    box.append(lsBook(p.vol, p.page));
  }
  $("lsm").replaceChildren(box);
  lsNav();
}

/** what a recording said: behind a button until the question is answered */
function lsSaid(say: string[], open: boolean) {
  const box = lsEl("div", "ls-tx");
  const show = () => {
    box.classList.add("on");
    box.replaceChildren(...say.map(x => lsZh(x)));
  };
  if (open) {
    show();
  } else {
    box.append(lsBtn("ls-bk", "Show the words", show));
  }
  return { box, show };
}

const lsRow = (...x: (HTMLElement | undefined)[]) => lsEl("div", "ls-rec", ...x.filter(e => !!e));

function lsLine(zh: string, en: string, au?: LsAu) {
  const d = lsEl("div", "ls-ln", lsEl("div", "", lsZh(zh)), lsSnd(lsPlain(zh), au));
  if (lsEn() && en) {
    d.firstElementChild!.append(lsEl("p", "ls-en", en));
  }
  return d;
}

/** the existing practice, on these words only */
async function lsQuiz(ws: string[]) {
  const g = ls.g;
  lsHush();
  await openDeck(ls.did);
  // words, not sentences, this once
  $("sm").checked = false;
  lsWords = new Set(ws);
  lsRet = g;
  // this lesson's cards, for these words only: the lesson picked on the book stays as it is
  const picked = lr;
  if ([...$("lf").options].some(x => x.value === g)) {
    lr = [g, g];
  }
  try {
    start();
  }
  finally {
    lr = picked;
  }
}

/* ---------- a grammar point or a practice set: opened one by one ---------- */
/** the sets opened or shut by hand; else the first one not finished is open */
const lsOpen = new Map<string, boolean>();

function lsSet(s: LsSet, p: LsPart, at: number) {
  const key = p.id + "." + at;
  const d = document.createElement("details");
  d.className = "ls-set";
  d.open = lsOpen.get(key) ?? p.sets!.findIndex(x => !x.opt && lsOkSet(x) < x.items.length) === at;
  const count = lsEl("span", "ls-ct");
  const paint = () => {
    const n = lsOkSet(s);
    count.textContent = n === s.items.length ? "✓ Done" : s.opt && !n ? "Optional" : `${n} / ${s.items.length}`;
    count.classList.toggle("ok", n === s.items.length);
  };
  const t = lsEl("span", "ls-st");
  if (s.zh) {
    const z = lsEl("b", "", lsPlain(s.zh));
    z.lang = "zh-TW";
    t.append(z);
  }
  t.append(lsEl("span", "", ...zhRuns(s.en)));
  const sum = lsEl("summary", "", t, count);
  const body = lsEl("div", "ls-sb");
  const fill = () => {
    if (body.childNodes.length) {
      return;
    }
    s.text?.forEach(x => body.append(lsEl("p", "", ...zhRuns(x))));
    s.ex?.forEach(x => body.append(lsLine(x[0], x[1], x[2])));
    if (s.vid) {
      const a = lsEl("a", "ls-bk", "Watch the animation (YouTube)") as HTMLAnchorElement;
      a.href = "https://www.youtube.com/watch?v=" + encodeURIComponent(s.vid);
      a.target = "_blank";
      a.rel = "noopener";
      a.addEventListener("click", lsHush);
      body.append(a);
    }
    if (s.read) {
      body.append(...[s.read].flat().map(x => lsLine(x, "")));
    }
    if (s.pic) {
      body.append(lsPic(s.pic));
    }
    if (s.ask) {
      body.append(lsEl("p", "ls-ask", ...zhRuns(s.ask)));
    }
    const say = s.say || (s.hear ? [s.hear].flat() : undefined);
    const said = say && lsSaid(say, lsOkSet(s) === s.items.length || (!s.say && !stVoice()));
    if (s.au || said) {
      body.append(lsRow(s.au || s.hear ? lsListen("Listen", lsTurns(say || []), s.au) : undefined, said?.box));
    }
    body.append(...s.items.map(i => lsItem(i, () => {
      paint();
      if (lsOkSet(s) === s.items.length) {
        said?.show();
      }
      if (lsPartDone(p)) {
        lsNav();
      }
    })));
    if (s.vol && s.page) {
      body.append(lsBook(s.vol, s.page));
    }
  };
  if (d.open) {
    fill();
  }
  d.addEventListener("toggle", () => {
    if (d.open) {
      fill();
    }
  });
  sum.addEventListener("click", () => lsOpen.set(key, !d.open));
  paint();
  d.append(sum, body);
  return d;
}

/* ---------- questions ---------- */
/** an answer as it is compared: one spelling of variant characters, 她 as 他, 妳 as 你, no spaces or punctuation */
const lsNorm = (t: string) => hzVar(normS(t)).replace(/她/g, "他").replace(/妳/g, "你");

/** a blank filled together with some of the words beside it, as they stand in the sentence: 我＿＿, answered 我去不成 */
function lsBlank(it: LsItem, x: string) {
  const [q, r, more] = (it.q || "").split("＿＿").map(lsNorm);
  if (r === undefined || more !== undefined) {
    return false;
  }
  return it.a!.some(a => {
    let g = lsNorm(a);
    if (g.length > q.length + r.length && g.startsWith(q) && g.endsWith(r)) {
      g = g.slice(q.length, g.length - r.length);
    }
    for (let i = x.indexOf(g); i >= 0; i = x.indexOf(g, i + 1)) {
      if (q.endsWith(x.slice(0, i)) && r.startsWith(x.slice(i + g.length))) {
        return true;
      }
    }
    return false;
  });
}

/** one of the answers listed; 請問 in front is only politeness, but a dictation is what was said */
function lsListed(it: LsItem, x: string): boolean {
  return it.a!.some(a => lsNorm(a) === x) || lsBlank(it, x) || !it.hz && x.startsWith("請問") && lsListed(it, x.slice(2));
}

/** "warn": right, but typed in pinyin without its tones */
function lsGrade(it: LsItem, v: string): Res {
  if (LS_HAN.test(v)) {
    if (it.py) {
      return "bad";
    }
    const x = lsNorm(v);
    return lsListed(it, x) || it.re && new RegExp(it.re).test(x.replace(/^請問/, "")) ? "ok" : "bad";
  }
  if (it.hz) {
    return "bad";
  }
  let best: Res = "bad";
  for (const a of it.a!) {
    const w = a.split(" ");
    // as it is said (bú shì), or as the dictionary has it (bù shì)
    for (const p of [w.map((x, i) => lsPin(x, w[i + 1])), w.map(x => lsPin(x))]) {
      const r = pyGrade(v, p.join(" "), lsPlain(a));
      if (r === "ok") {
        return r;
      }
      if (r === "warn") {
        best = r;
      }
    }
  }
  return best;
}

function lsMix<T>(a: T[]): T[] {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}

/** the choices as they are shown: mixed, but True and False, and numbers or letters, keep their order */
function lsChoices(it: LsItem) {
  if (it.py || it.op || it.o!.some(o => LS_HAN.test(o))) {
    return lsMix(it.o!);
  }
  const yes = (o: string) => o === "True" || o === "Yes" ? 0 : 1;
  return [...it.o!].sort((a, b) => yes(a) - yes(b) || a.localeCompare(b, "en", { numeric: true }));
}

/* ---------- speaking: record yourself, listen, compare. The recording is kept in memory only: it goes when the screen
   changes, and is never saved or sent ---------- */
const LS_REC_MAX = 120;
/** what is being recorded: stops it and lets the microphone go */
let lsMic: (() => void) | null = null;

function lsRecord() {
  const box = lsEl("div", "ls-mic");
  const say = lsEl("p", "ls-note", "Your recording stays on this device and is gone when you move on.");
  say.setAttribute("aria-live", "polite");
  let url = "";
  const play = lsBtn("btn2 hid", "", () => {
    const mine = lsNow?.b === play;
    lsHush();
    if (mine) {
      return;
    }
    const icon = play.innerHTML;
    play.innerHTML = ic("stop") + "Stop";
    lsNow = { b: play, end: () => {
      play.innerHTML = icon;
      aud.onended = null;
    } };
    aud.src = url;
    aud.defaultPlaybackRate = aud.playbackRate = 1;
    aud.onended = lsHush;
    void aud.play().catch(lsHush);
  });
  play.innerHTML = ic("volume") + "Play mine";
  const rec = lsBtn("btn2", "", () => void go());
  const idle = () => {
    rec.classList.remove("ls-on");
    rec.innerHTML = ic("mic") + (url ? "Record again" : "Record");
  };
  const go = async () => {
    if (lsMic) {
      lsMic();
      return;
    }
    lsHush();
    if (!navigator.mediaDevices?.getUserMedia || !("MediaRecorder" in window)) {
      say.textContent = "This device can’t record here. Say it aloud, then compare.";
      return;
    }
    const run = ls.run;
    rec.disabled = true;
    let mic: MediaStream;
    try {
      mic = await navigator.mediaDevices.getUserMedia({ audio: true });
    }
    catch (e) {
      rec.disabled = false;
      say.textContent = (e as Error).name === "NotAllowedError" ? "The microphone is off for this app. Allow it in your browser, or say it aloud and compare." : "No microphone found. Say it aloud, then compare.";
      return;
    }
    rec.disabled = false;
    const free = () => mic.getTracks().forEach(x => x.stop());
    if (run !== ls.run || !box.isConnected) {
      free();
      return;
    }
    let m: MediaRecorder;
    try {
      m = new MediaRecorder(mic);
    }
    catch (e) {
      free();
      say.textContent = "This device can’t record here. Say it aloud, then compare.";
      return;
    }
    const got: Blob[] = [];
    const from = Date.now();
    const tick = setInterval(() => {
      const n = Math.floor((Date.now() - from) / 1000);
      // another question, or the lesson closed
      if (n >= LS_REC_MAX || !box.isConnected) {
        lsMic?.();
        return;
      }
      rec.innerHTML = ic("stop") + `Stop ${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")}`;
    }, 250);
    const stop = () => {
      lsMic = null;
      clearInterval(tick);
      if (m.state !== "inactive") {
        m.stop();
      }
      free();
      idle();
    };
    m.ondataavailable = e => got.push(e.data);
    m.onstop = () => {
      if (lsMic === stop) {
        // the microphone was taken away
        stop();
      }
      if (!box.isConnected || !got.some(b => b.size)) {
        return;
      }
      lsVoiceOff();
      url = lsMine = URL.createObjectURL(new Blob(got, { type: m.mimeType }));
      lsMineB = play;
      play.classList.remove("hid");
      idle();
    };
    lsMic = stop;
    rec.classList.add("ls-on");
    rec.innerHTML = ic("stop") + "Stop 0:00";
    m.start();
  };
  idle();
  box.append(lsEl("div", "ls-o", rec, play), say);
  return box;
}
/** the last recording: one at a time is kept */
let lsMine = "";
let lsMineB: HTMLElement | null = null;
function lsVoiceOff() {
  lsMineB?.classList.add("hid");
  lsMineB = null;
  if (lsMine) {
    if (aud.src === lsMine) {
      aud.removeAttribute("src");
    }
    URL.revokeObjectURL(lsMine);
    lsMine = "";
  }
}

function lsItem(it: LsItem, done: () => void) {
  const box = lsEl("div", "ls-i");
  box.dataset.id = it.id;
  const fb = lsEl("p", "ls-fb");
  fb.setAttribute("aria-live", "polite");
  /** count false: not an answer yet, so a stop's test doesn't count it */
  // a stop's test has its own button (stDraw)
  const hear = ls.test ? undefined : it.hear;
  const said = it.say ? lsSaid(it.say, lsDone(it.id)) : hear ? lsSaid([hear].flat(), lsDone(it.id) || !stVoice()) : undefined;
  const say = (ok: boolean, t: string, count = true) => {
    fb.className = "ls-fb " + (ok ? "ok" : "bad");
    fb.replaceChildren((ok ? "✓ " : "✗ ") + "", ...zhRuns(t));
    if (count) {
      ls.test?.(ok);
    }
    if (ok) {
      lsMark(it.id);
      said?.show();
      done();
    }
  };
  if (it.note) {
    box.append(lsEl("p", "ls-note", ...zhRuns(it.note)));
  }
  if (it.pic) {
    box.append(lsPic(it.pic));
    if (!it.q && !it.hear) {
      box.append(lsEl("p", "", ...zhRuns(it.pic.alt)));
    }
  }
  if (it.q) {
    if (it.py || it.hz) {
      // the pinyin is the answer, or the question itself
      const w = it.q.split(" ");
      const e = it.hz ? pyNode(w.map((x, i) => LS_HAN.test(x) ? lsPin(x, w[i + 1]) : x.replace("。", ".").replace("，", ",").replace("？", "?")).join(" ").replace(/ ([.,?])/g, "$1")) : lsEl("span", "ls-big", it.q);
      e.lang = it.hz ? "zh-Latn-pinyin" : "zh-TW";
      box.append(lsEl("p", "", e));
    } else if (it.rec && LS_HAN.test(it.q)) {
      // the teacher's question, said too
      box.append(lsLine(it.q, ""));
    } else {
      box.append(lsEl("p", "", lsZh(it.q)));
    }
  }
  if (said || (it.au && lsRec())) {
    box.append(lsRow(it.au || hear ? lsListen("Listen", lsTurns(it.say || hear || (it.hz ? it.a![0] : it.q || "")), it.au) : undefined, said?.box));
  }
  const was = lsDone(it.id);
  if (it.k === "pick") {
    const row = lsEl("div", it.op ? "ls-o" : "ls-o ls-pk");
    lsChoices(it).forEach(o => {
      const b = lsBtn("ls-op", "", () => {
        const also = !!it.also?.includes(o);
        const ok = also || o === it.o![0];
        row.querySelectorAll(".ls-op").forEach(x => x.classList.remove("ok", "bad"));
        b.classList.add(ok ? "ok" : "bad");
        say(ok, also ? "Right too. The book has " + lsPlain(it.o![0]) : ok ? "Right." : "Not this one. " + (it.tip || "Try another."));
      });
      if (it.py) {
        b.append(pyNode(o));
        b.lang = "zh-Latn-pinyin";
      } else if (it.op) {
        b.append(lsPic(it.op[it.o!.indexOf(o)]));
      } else {
        b.append(lsZh(o, false));
      }
      if (was && o === it.o![0]) {
        b.classList.add("ok");
      }
      row.append(b);
    });
    box.append(row, fb);
    return box;
  }
  if (it.k === "order") {
    const want = it.a![0].split(" ");
    const slot = lsEl("div", "ls-slot");
    const row = lsEl("div", "ls-o");
    slot.setAttribute("aria-label", "Your sentence");
    slot.lang = row.lang = "zh-TW";
    const made = () => [...slot.children].map(x => (x as HTMLElement).dataset.w).join("");
    let mix = lsMix(want);
    if (mix.join() === want.join()) {
      mix = [...mix.slice(1), mix[0]];
    }
    mix.forEach(w => {
      const b = lsBtn("ls-op", "", () => {
        fb.textContent = "";
        (b.parentNode === row ? slot : row).append(b);
        if (!row.childNodes.length) {
          const ok = it.a!.some(a => a.split(" ").join("") === made());
          say(ok, ok ? "Right: " + made() + (it.end || "") : "Not yet. Tap a word to take it back.");
        }
      });
      b.dataset.w = w;
      const c = lsEl("span", "ls-c");
      const cut = lsCut(w);
      cut.forEach((x, i) => c.append(...lsOver(x, lsPy() ? lsPin(x, cut[i + 1]) : "")));
      b.append(c);
      row.append(b);
    });
    if (was) {
      fb.className = "ls-fb ok";
      fb.append("✓ Done before");
    }
    box.append(slot, row, fb);
    return box;
  }
  const inp = document.createElement(it.k === "free" ? "textarea" : "input");
  inp.className = "ls-in";
  inp.id = "ls-" + it.id.replace(/\W/g, "-");
  inp.setAttribute("aria-label", "Your answer");
  inp.placeholder = it.hz || it.k === "free" ? "Type Chinese" : it.py ? "Type pinyin" : "Type Chinese or pinyin";
  inp.autocomplete = "off";
  inp.spellcheck = false;
  inp.setAttribute("autocapitalize", "off");
  const best = lsEl("div", "ls-best hid");
  const show = lsBtn("btn2", it.k === "free" ? "Show an example" : "Show answer", () => {
    best.replaceChildren(...(it.k === "free" ? it.a! : [it.a![0]]).map(x => lsLine(x, "")));
    best.classList.remove("hid");
    if (it.k === "free") {
      lsMark(it.id);
      said?.show();
      ls.test?.(true);
      done();
    }
  });
  const btns = lsEl("div", "ls-o");
  if (it.k === "type") {
    show.classList.add("hid");
    const check = () => {
      if (!inp.value.trim()) {
        say(false, "Type your answer first.", false);
        return;
      }
      const r = lsGrade(it, inp.value);
      if (r === "bad") {
        const kind = it.hz && !LS_HAN.test(inp.value) ? "This one needs characters." : it.py && LS_HAN.test(inp.value) ? "This one needs pinyin." : "";
        say(false, kind || "Not yet. " + (it.tip || "Try again, or look at the answer."), !kind);
        show.classList.remove("hid");
        return;
      }
      if (LS_HAN.test(inp.value) && !lsListed(it, lsNorm(inp.value))) {
        // only its pattern was checked, so the rest of the sentence is for the learner to compare
        say(true, "Right pattern. Compare: " + lsPlain(it.a![0]));
        return;
      }
      const a = it.a!.find(x => lsNorm(x) === lsNorm(inp.value)) || (LS_HAN.test(inp.value) ? inp.value : it.a![0]);
      say(true, (r === "warn" ? "Right, tones aside: " : "Right: ") + lsPlain(a));
    };
    inp.addEventListener("keydown", e => {
      const k = e as KeyboardEvent;
      // Enter while a Chinese keyboard is still composing picks the word, it doesn't send
      if (k.key === "Enter" && !k.isComposing) {
        k.preventDefault();
        check();
      }
    });
    btns.append(lsBtn("btn2", "Check", check));
    if (was) {
      fb.className = "ls-fb ok";
      fb.append("✓ Done before");
    }
  }
  if (it.k === "free" && !it.a) {
    btns.append(lsBtn("btn2", "Done", () => say(true, "Done")));
    if (was) {
      fb.className = "ls-fb ok";
      fb.append("✓ Done before");
    }
    box.append(inp, btns, fb);
    return box;
  }
  btns.append(show);
  if (it.rec) {
    show.textContent = "Show an answer";
    box.append(lsRecord(), btns, best);
    return box;
  }
  box.append(inp, btns, fb, best);
  return box;
}

$("lsb").onclick = closeLesson;
$("lsnx").onclick = () => {
  if (ls.test) {
    stNext();
    return;
  }
  const p = ls.l!.parts[ls.at];
  // read and words are done by moving on; exercises only by their answers
  if (p.type !== "sets") {
    lsMark(p.id);
  }
  if (rideHere()) {
    lsLeave();
    void rideNext();
    return;
  }
  if (ls.at < ls.l!.parts.length - 1) {
    lsGo(ls.at + 1);
    $("lsm").focus({ preventScroll: true });
    return;
  }
  const left = ls.l!.parts.filter(x => !lsPartDone(x));
  toast(left.length ? "Still to finish: " + left.map(x => x.en).join(", ") : `Lesson ${ls.l!.n} finished`, 3500);
  closeLesson();
};
$("lsm").addEventListener("click", e => {
  if (!(e.target as HTMLElement).closest(".ls-c")) {
    lsShut();
  }
});
document.addEventListener("keydown", e => {
  if (e.key === "Escape" && !$("ls").classList.contains("hid") && !lsShut()) {
    closeLesson();
  }
});
