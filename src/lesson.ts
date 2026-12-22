/* ---------- Lesson: a book lesson one part at a time (plan/BOOKS.md) ----------
   Dialogue, words, grammar, practice, with a Next button. Its text is the book's, so it comes like the scans, from the
   volume b1m of the book database, and only for whoever may read those (book-pages.ts). Answers are checked on the
   device. What is done is kept on this device (lsOk); it is not synced yet. */
interface LsPic { vol: string; page: number; box: [number, number, number, number]; alt: string }
interface LsItem {
  id: string;
  k: "type" | "pick" | "order" | "free";
  /** the question, cut into words by spaces */
  q?: string;
  /** pick: the choices, the right one first */
  o?: string[];
  /** type and order: the answers taken as right, the best one first */
  a?: string[];
  /** type: any other answer that is right, in 台 spelling without punctuation */
  re?: string;
  /** type: only characters will do */
  hz?: 1;
  /** pick: the choices are pinyin; type: only pinyin will do */
  py?: 1;
  /** said aloud, never shown before the answer (a stop's test, stop.ts) */
  hear?: string;
  /** order: the closing punctuation */
  end?: string;
  tip?: string;
  note?: string;
  pic?: LsPic;
}
/** half: of a long lesson over two stops, 1 when it goes with the first; hear: as an item's, for all its questions */
interface LsSet { zh?: string; en: string; vol?: string; page?: number; half?: 1; hear?: string; text?: string[]; ex?: [string, string][]; read?: string | string[]; ask?: string; pic?: LsPic; items: LsItem[] }
interface LsPart {
  id: string;
  type: "text" | "vocab" | "sets";
  zh: string;
  en: string;
  vol?: string;
  page?: number;
  pic?: LsPic;
  lines?: { who: string; zh: string; en: string }[];
  words?: string[];
  sets?: LsSet[];
}
/** to: an official test's last lesson (n its first) */
interface Lesson { book: number; n: number; to?: number; zh: string; en: string; words: Record<string, [string, string, string]>; parts: LsPart[] }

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
  cards: new Map<string, Card>(),
  run: 0,
};

const lsMap = (k: string): Record<string, number> => {
  try {
    return JSON.parse(LS.get(k, "{}")) as Record<string, number>;
  }
  catch (e) {
    return {};
  }
};
const lsDone = (id: string) => !ls.test && !!lsMap("lsOk")[id];
const lsMark = (id: string) => {
  if (!ls.test) {
    LS.set("lsOk", JSON.stringify({ ...lsMap("lsOk"), [id]: 1 }));
  }
};
/** exercises are done by their answers, so half a lesson's and the whole one's agree */
const lsPartDone = (p: LsPart) => p.sets ? p.sets.every(s => lsOkSet(s) === s.items.length) : lsDone(p.id);
/** the half of a lesson that is one stop: its dialogue, words and grammar; the practice comes with the second */
function lsHalf(l: Lesson, half: 1 | 2): Lesson {
  const parts = l.parts.map(p => /\.g$/.test(p.id) ? { ...p, sets: p.sets!.filter(s => (s.half === 1) === (half === 1)) } : p);
  return { ...l, parts: parts.filter(p => p.sets ? p.sets.length && (half === 2 || /\.g$/.test(p.id)) : p.id.endsWith(String(half))) };
}
const lsPy = () => LS.get("lsPy", "1") === "1";
const lsEn = () => LS.get("lsEn", "0") === "1";

/** "B1L01" → is there a lesson to open here? */
function lsHas(g: string | undefined) {
  const m = /^B(\d+)L(\d+)$/.exec(g || "");
  const v = m && "caches" in window ? bpVols()[`b${+m[1]}m`] : undefined;
  return !!(m && v && v.sections.some(s => s.n === +m[2]));
}

/** one page of a volume, from this device or the server (then kept, as the reader does) */
async function lsPage(vol: string, page: number): Promise<Blob> {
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
  const { pages } = await bpApi<BookPages>("/books/pages?keys=" + key);
  if (!pages[key]) {
    throw new Error("it is missing on the server");
  }
  const b = new Blob([Uint8Array.from(atob(pages[key]), ch => ch.charCodeAt(0))], { type: vol.endsWith("m") ? "application/json" : "image/webp" });
  await c.put(url, new Response(b, { headers: { "Content-Type": b.type } })).catch(() => undefined);
  return b;
}

/** opens a lesson, "B1L01", of the installed book did, at the part last read; half: only that stop's part of it */
async function openLesson(g: string, did: string, half?: 1 | 2) {
  const m = /^B(\d+)L(\d+)$/.exec(g);
  if (!m || !lsHas(g)) {
    return;
  }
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
  $("lstag").textContent = (half ? lineStops(li).find(p => p.lesson === +m[2] && p.plan?.half === half) : metroStopAt(li, +m[2]))?.code || "L" + +m[2];
  $("lst1").textContent = METRO_BOOKS[li].titles[+m[2] - 1] || "";
  $("lst2").textContent = `Lesson ${+m[2]}`;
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
    ls.l = half ? lsHalf(l, half) : l;
    $("lst2").textContent = `Lesson ${l.n}${half ? ", part " + half : ""} · ${l.en}`;
    lsGo(Math.min(lsMap("lsAt")[g + (half || "")] || 0, ls.l.parts.length - 1));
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

function closeLesson() {
  ls.run++;
  lsHush();
  $("lsm").replaceChildren();
  ls.test = null;
  if (stNew) {
    // a stamp was earned: the screen behind shows it
    stNew = false;
    void (ls.from === "dk" ? openDeck(ls.did) : home(ls.from === "trip" ? "trip" : undefined));
    return;
  }
  show_(ls.from);
}

/** back from practising its words */
async function lsReturn() {
  const g = lsRet;
  lsRet = "";
  await openDeck(ls.did);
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
    if (lsPy() && lsPin(w)) {
      const r = lsEl("span", "ls-py", pyNode(lsPin(w, a[i + 1])));
      r.lang = "zh-Latn-pinyin";
      b.append(r);
    }
    b.append(w);
    if (tap) {
      (b as HTMLButtonElement).type = "button";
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

/* ---------- sound: the book's own recording of a word, this device's Chinese voice for a sentence ---------- */
function lsHush() {
  aud.pause();
  if ("speechSynthesis" in window) {
    speechSynthesis.cancel();
  }
}
async function lsSay(t: string) {
  lsHush();
  const c = ls.cards.get(t);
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
  const v = vs.find(x => /^zh[-_]TW/i.test(x.lang)) || vs.find(x => /^zh[-_](?!HK)/i.test(x.lang));
  if (vs.length && !v) {
    toast("This device has no Chinese voice", 2600);
    return;
  }
  const u = new SpeechSynthesisUtterance(t);
  u.lang = "zh-TW";
  u.rate = .8;
  if (v) {
    u.voice = v;
  }
  speechSynthesis.speak(u);
}
function lsSnd(t: string) {
  const b = lsBtn("ls-snd", "", () => void lsSay(t));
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

/** a picture cut out of its scanned page */
function lsPic(p: LsPic) {
  const c = document.createElement("canvas");
  c.className = "ls-pic";
  c.setAttribute("role", "img");
  c.setAttribute("aria-label", p.alt);
  const [x0, y0, x1, y1] = p.box;
  // every scan is 1400 wide and about 1.39 times as tall: the right room before it is there
  c.width = Math.round((x1 - x0) * 1400);
  c.height = Math.round((y1 - y0) * 1945);
  void (async () => {
    const url = URL.createObjectURL(await lsPage(p.vol, p.page));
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
    openPages(ls.g, { kind: vol.endsWith("w") ? "w" : "t", page });
  });
  return b;
};

/* ---------- the parts ---------- */
const lsOkSet = (s: LsSet) => s.items.filter(i => lsDone(i.id)).length;

function lsNav() {
  const l = ls.l!;
  $("lsn").replaceChildren(...l.parts.map((p, i) => {
    const b = lsBtn(lsPartDone(p) ? "ls-dn" : "", p.zh, () => lsGo(i));
    b.lang = "zh-TW";
    b.setAttribute("aria-label", p.en + (lsPartDone(p) ? ", done" : ""));
    if (i === ls.at) {
      b.setAttribute("aria-current", "step");
    }
    return b;
  }));
  const next = l.parts[ls.at + 1];
  $("lsnx").classList.remove("hid", "ls-skip");
  $("lsnx").textContent = next ? "Next: " + next.en : "Finish lesson";
}

function lsGo(i: number) {
  ls.at = i;
  LS.set("lsAt", JSON.stringify({ ...lsMap("lsAt"), [ls.g + (ls.half || "")]: i }));
  lsHush();
  lsShut();
  lsDraw();
  $("lsm").scrollTop = 0;
}

function lsDraw() {
  const p = ls.l!.parts[ls.at];
  const h = lsEl("h2", "", p.zh + " ", Object.assign(lsEl("small", "", p.en), { lang: "en" }));
  h.lang = "zh-TW";
  const tg = (k: string, t: string, on: boolean) => {
    const b = lsBtn("ls-tg", t, () => {
      LS.set(k, on ? "0" : "1");
      const y = $("lsm").scrollTop;
      lsShut();
      lsDraw();
      $("lsm").scrollTop = y;
      document.querySelector<HTMLElement>(`#ls [data-k="${k}"]`)?.focus();
    });
    b.dataset.k = k;
    b.setAttribute("aria-pressed", String(on));
    return b;
  };
  const box = lsEl("div", "ls-w", lsEl("div", "ls-bar", h, lsEl("div", "ls-tgs", tg("lsPy", "Pinyin", lsPy()), tg("lsEn", "English", lsEn()))));
  if (p.pic) {
    box.append(lsPic(p.pic));
  }
  for (const x of p.lines || []) {
    const who = lsEl("div", "ls-who", x.who);
    who.lang = "zh-TW";
    box.append(who, lsLine(x.zh, x.en));
  }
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

function lsLine(zh: string, en: string) {
  const d = lsEl("div", "ls-ln", lsEl("div", "", lsZh(zh)), lsSnd(lsPlain(zh)));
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
  if ([...$("lf").options].some(x => x.value === g)) {
    pickLesson(g);
  }
  // words, not sentences, this once
  $("sm").checked = false;
  lsWords = new Set(ws);
  lsRet = g;
  start();
}

/* ---------- a grammar point or a practice set: opened one by one ---------- */
/** the sets opened or shut by hand; else the first one not finished is open */
const lsOpen = new Map<string, boolean>();

function lsSet(s: LsSet, p: LsPart, at: number) {
  const key = p.id + "." + at;
  const d = document.createElement("details");
  d.className = "ls-set";
  d.open = lsOpen.get(key) ?? p.sets!.findIndex(x => lsOkSet(x) < x.items.length) === at;
  const count = lsEl("span", "ls-ct");
  const paint = () => {
    const n = lsOkSet(s);
    count.textContent = n === s.items.length ? "✓ Done" : `${n} / ${s.items.length}`;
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
    s.ex?.forEach(x => body.append(lsLine(x[0], x[1])));
    if (s.read) {
      body.append(...[s.read].flat().map(x => lsLine(x, "")));
    }
    if (s.pic) {
      body.append(lsPic(s.pic));
    }
    if (s.ask) {
      body.append(lsEl("p", "ls-ask", ...zhRuns(s.ask)));
    }
    body.append(...s.items.map(i => lsItem(i, () => {
      paint();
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

/** "warn": right, but typed in pinyin without its tones */
function lsGrade(it: LsItem, v: string): Res {
  if (LS_HAN.test(v)) {
    if (it.py) {
      return "bad";
    }
    const x = lsNorm(v);
    return it.a!.some(a => lsNorm(a) === x) || (it.re && new RegExp(it.re).test(x)) ? "ok" : "bad";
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

function lsItem(it: LsItem, done: () => void) {
  const box = lsEl("div", "ls-i");
  box.dataset.id = it.id;
  const fb = lsEl("p", "ls-fb");
  fb.setAttribute("aria-live", "polite");
  /** count false: not an answer yet, so a stop's test doesn't count it */
  const say = (ok: boolean, t: string, count = true) => {
    fb.className = "ls-fb " + (ok ? "ok" : "bad");
    fb.replaceChildren((ok ? "✓ " : "✗ ") + "", ...zhRuns(t));
    if (count) {
      ls.test?.(ok);
    }
    if (ok) {
      lsMark(it.id);
      done();
    }
  };
  if (it.note) {
    box.append(lsEl("p", "ls-note", it.note));
  }
  if (it.pic) {
    box.append(lsPic(it.pic));
    if (!it.q) {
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
    } else {
      box.append(lsEl("p", "", lsZh(it.q)));
    }
  }
  const was = lsDone(it.id);
  if (it.k === "pick") {
    const row = lsEl("div", "ls-o");
    // True and False keep their places
    (it.py || LS_HAN.test(it.o![0]) ? lsMix(it.o!) : [...it.o!].sort().reverse()).forEach(o => {
      const b = lsBtn("ls-op", "", () => {
        const ok = o === it.o![0];
        row.querySelectorAll(".ls-op").forEach(x => x.classList.remove("ok", "bad"));
        b.classList.add(ok ? "ok" : "bad");
        say(ok, ok ? "Right." : "Not this one. " + (it.tip || "Try another."));
      });
      if (it.py) {
        b.append(pyNode(o));
        b.lang = "zh-Latn-pinyin";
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
      if (lsPy()) {
        const cut = lsCut(w);
        const r = lsEl("span", "ls-py", pyNode(cut.map((x, i) => lsPin(x, cut[i + 1])).join(" ")));
        r.lang = "zh-Latn-pinyin";
        c.append(r);
      }
      c.append(w);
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
    best.replaceChildren(lsLine(it.a![0], ""));
    best.classList.remove("hid");
    if (it.k === "free") {
      lsMark(it.id);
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
  btns.append(show);
  box.append(inp, btns, fb, best);
  return box;
}

$("lsb").onclick = closeLesson;
$("lsgo").onclick = () => void openLesson($("lsgo").dataset.g!, deck!.id);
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
