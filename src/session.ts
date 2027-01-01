/* LearnTW · Starting sessions: lessons, pinyin over hanzi, theme, strokes, example sentences, inputs */

/* ---------- weak spots ---------- */
const isWeak = (c: Rec | null) => !!c && c.w > 0 && (c.w >= 2 || c.b <= 3);
const weakScore = (c: Rec) => c.w * 2 + Math.max(0, 4 - c.b) + (c.tw || 0);

/* ---------- quiz ---------- */
const M: Record<string, string> = { ā: "a1", á: "a2", ǎ: "a3", à: "a4", ē: "e1", é: "e2", ě: "e3", è: "e4", ī: "i1", í: "i2", ǐ: "i3", ì: "i4", ō: "o1", ó: "o2", ǒ: "o3", ò: "o4", ū: "u1", ú: "u2", ǔ: "u3", ù: "u4", ǖ: "v1", ǘ: "v2", ǚ: "v3", ǜ: "v4", ü: "v" };

function pin(s: string) {
  let L = "";
  let T = "";
  for (const c of s.toLowerCase()) {
    if (M[c]) {
      L += M[c][0];
      if (M[c][1]) {
        T += M[c][1];
      }
    } else if (/[1-4]/.test(c)) {
      T += c;
    } else if (/[a-z]/.test(c)) {
      L += c;
    }
  }
  return { L, T };
}
const norm = (s: string) => s.replace(/[\s,.!?，。！？、'’\-~～]/g, "").toLowerCase();
/* the lessons picked on this book, first and last ("B1L01", "B1L03"); null: all of them */
let lr: [string, string] | null = null;
const inL = (k: Card, d: Deck | null) => !lr || d !== deck || !k.g || (k.g >= lr[0] && k.g <= lr[1]);

function calcLR() {
  const o = [...$("lf").options].map(x => x.value);
  let a = $("lf").value;
  let b = $("lt").value;
  if (a > b) {
    [a, b] = [b, a];
  }
  lr = (a === o[0] && b === o[o.length - 1]) ? null : [a, b];
  // from where the book is started to its end: that is kept as the start alone (start-lesson.ts)
  LS.set("lr_" + deck!.id, lsMap("lsFrom")[startKey(deck!)] && a === startOf(deck!) && b === o[o.length - 1] ? "" : a + "|" + b);
  paintLR(a, b, o);
}

function curLesson(o: string[]) {
  const nx = startStops(deck!, lessonStamps(deck!, prog!), x => x.ok).find(x => !x.ok);
  const g = nx && nx.id.split(":").pop();
  return g && o.includes(g) ? g : o[o.length - 1];
}

function paintLR(a: string, b: string, o: string[]) {
  const lab = (g: string) => [...$("lf").options].find(x => x.value === g)?.textContent || g;
  const c = a === b ? a : curLesson(o);
  const q1 = $("lq1");
  const qa = $("lqa");
  const k = o.indexOf(c);
  q1.textContent = "Just " + lab(c).replace(/^Book \d+ · /, "");
  q1.title = "Study only " + lab(c);
  q1.dataset.g = c;
  $("lq1w").classList.toggle("on", a === c && b === c);
  $("lqp").disabled = k <= 0;
  $("lqn").disabled = k < 0 || k >= o.length - 1;
  $("lqp").title = k > 0 ? "Just " + lab(o[k - 1]) : "";
  $("lqn").title = k < o.length - 1 ? "Just " + lab(o[k + 1]) : "";
  qa.classList.toggle("on", a === o[0] && b === o[o.length - 1]);
  const n = deck!.cards.filter(k => k.g && k.g >= a && k.g <= b).length;
  const mk = modeKey();
  const nw = prog ? deck!.cards.filter((k, i) => k.g && k.g >= a && k.g <= b && !getRec(prog!, mk, i)).length : -1;
  $("lrs").textContent = (a === b ? lab(a) : lab(a) + " to " + lab(b).replace(/^Book \d+ · /, "")) + " · " + n + " words" + (nw === 0 ? " · no new words left" : nw > 0 ? " · " + nw + " new" : "");
}
const pickLesson = (g: string) => {
  $("lf").value = g;
  $("lt").value = g;
  calcLR();
  renderDeck();
};
$("lq1").onclick = () => pickLesson($("lq1").dataset.g!);

/* the arrows step the single lesson back and forth: any one lesson is two taps away */
const stepLesson = (d: number) => {
  const o = [...$("lf").options].map(x => x.value);
  const k = o.indexOf($("lq1").dataset.g!) + d;
  if (k >= 0 && k < o.length) {
    pickLesson(o[k]);
    sfx("pick");
  }
};
$("lqp").onclick = () => stepLesson(-1);
$("lqn").onclick = () => stepLesson(1);
$("lqa").onclick = () => {
  const o = [...$("lf").options].map(x => x.value);
  $("lf").value = o[0];
  $("lt").value = o[o.length - 1];
  calcLR();
  renderDeck();
};

/* "B1L03" → "Lesson 3" (or "Book 1 · Lesson 3" when the deck holds more than one book) */
const multiBook = new WeakMap<Deck, boolean>();

function lessonName(g: string | undefined, d?: Deck | null) {
  const m = /^B(\d+)L(\d+)/i.exec(g || "");
  if (!m) {
    return "";
  }
  d = d || deck;
  let mb = d ? multiBook.get(d) : false;
  if (d && mb === undefined) {
    mb = new Set(d.cards.map(k => (k.g || "").slice(0, 2)).filter(Boolean)).size > 1;
    multiBook.set(d, mb);
  }
  return (mb ? "Book " + +m[1] + " · " : "") + "Lesson " + +m[2];
}

function setupLessons() {
  lr = null;
  const gs = [...new Set(deck!.cards.map(k => k.g).filter(Boolean))].sort() as string[];
  const row = $("lrow");
  row.classList.toggle("hid", gs.length < 2);
  if (gs.length < 2) {
    return;
  }
  const multi = new Set(gs.map(g => g.slice(0, 2))).size > 1;
  const lab = (g: string) => {
    const m = /^B(\d+)L(\d+)/.exec(g);
    return m ? (multi ? "Book " + m[1] + " · " : "") + "Lesson " + +m[2] : g;
  };
  for (const id of ["lf", "lt"] as const) {
    // built as Option objects, never as HTML: tags come from deck data
    const s = $(id);
    s.textContent = "";
    gs.forEach(g => s.add(new Option(lab(g), g)));
  }
  const sv = startRange(deck!);
  $("lf").value = gs.includes(sv[0]) ? sv[0] : gs[0];
  $("lt").value = gs.includes(sv[1]) ? sv[1] : gs[gs.length - 1];
  calcLR();
}
$("lf").onchange = $("lt").onchange = () => {
  calcLR();
  renderDeck();
};

/* pinyin above each hanzi: only when the number of pinyin syllables equals the number of characters (＿ blanks count as one); otherwise the old side-by-side display is used */
const ZH = /[\u3400-\u9fff\uf900-\ufaff＿]/;
const rbOn = () => LS.get("rb", "1") === "1";

function rubyNode(h: string, p: string | undefined) {
  if (!rbOn() || !h || !p) {
    return null;
  }
  if (p.includes(" / ")) {
    const root = hzRoot([...h].length);
    const t = document.createElement("rt");
    t.append(pyNode(p));
    root.append(lsEl("ruby", "", lsEl("span", "hz", h), t));
    return root;
  }
  const ch = [...h];
  const n = ch.filter(x => ZH.test(x)).length;
  let syl = pySyls(p);
  if (syl.length !== n) {
    /* not plain pinyin: fall back to one annotation per space-separated chunk */
    syl = p.trim().split(/[\s'’-]+/).filter(t => /[\p{L}\p{N}]/u.test(t)).map(t => t.replace(/[^\p{L}\p{M}\p{N}]/gu, "")).map(t => ({ s: t, t: toneOf(t), z: toZhuyin(t) || t }));
  }
  if (!syl.length || syl.length !== n) {
    return null;
  }
  const root = hzRoot(n);
  let k = 0;
  for (const x of ch) {
    if (ZH.test(x)) {
      const r = document.createElement("ruby");
      const t = document.createElement("rt");
      const z = document.createElement("span");
      const y = syl[k++];
      z.className = "hz tn" + y.t;
      z.textContent = x;
      r.append(z);
      rtFill(t, y);
      r.append(t);
      root.append(r);
    } else if (/^[。，、！？；：」』）．.,!?]$/.test(x) && root.lastChild && root.lastChild.nodeName === "RUBY") {
      /* keep closing punctuation on the same line as its character */
      const last = root.lastChild;
      const nb = document.createElement("span");
      nb.className = "rbk";
      root.replaceChild(nb, last);
      nb.append(last, x);
    } else {
      root.append(x);
    }
  }
  return root;
}

function hzRoot(n: number) {
  const r = document.createElement("span");
  r.className = "rb" + (n >= 8 ? " l2" : n >= 6 ? " l1" : "");
  return r;
}

function gridNode(h: string) {
  const ch = [...h];
  const root = hzRoot(ch.filter(x => ZH.test(x)).length);
  for (const x of ch) {
    if (ZH.test(x)) {
      const z = document.createElement("span");
      z.className = "hz";
      z.textContent = x;
      root.append(z);
    } else {
      root.append(x);
    }
  }
  return root;
}
const LEECH = 6;
const CJK = /[\u3400-\u9fff]/;
/* fill-the-blank: each card's blank, kept for the session (ans the hidden characters, shown the rest) */
let clz = new Map<number, { ans: string; shown: string }>();
let toneMiss = false;
const sysDark = () => matchMedia("(prefers-color-scheme:dark)").matches;
const isDark = () => {
  const t = document.documentElement.dataset.theme;
  return t ? t === "dark" : sysDark();
};

function paintTheme() {
  const d = isDark();
  $("thm").innerHTML = ic(d ? "sun" : "moon");
  $("thm").title = $("thm").ariaLabel = d ? "Switch to light mode" : "Switch to dark mode";
  const m = document.querySelector<HTMLMetaElement>('meta[name=theme-color]');
  if (m) {
    /* the preview keeps its gold bar in both themes, unless its look is hidden (preview.ts) */
    m.content = pvLook() ? pvBar() : isDark() ? "#131412" : "#f6f4ee";
  }
  /* Settings may be open on the accent: Ink and the note under the sliders differ in the dark */
  if (!$("sp-acc").classList.contains("hid")) {
    accentPage();
  }
  if (!$("sp-tone").classList.contains("hid")) {
    tonesPage();
  }
}
$("thm").onclick = () => {
  const n = isDark() ? "light" : "dark";
  document.documentElement.dataset.theme = n;
  LS.set("theme", n);
  paintTheme();
};
paintTheme();
/* with the System theme, the phone's bars follow a system switch while the app is open (B17) */
matchMedia("(prefers-color-scheme:dark)").addEventListener("change", paintTheme);
$("cl").checked = LS.get("cl", "0") === "1";
$("cl").onchange = e => LS.set("cl", (e.target as HTMLInputElement).checked ? "1" : "0");
let hwW: HanziWriterChar | null = null;
let hwC: string[] = [];
let hwI = 0;
const cv = (n: string) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();

function hwLoad(ch: string, ok: (data: unknown) => void, bad: () => void) {
  dbGet("media", deck!.id + "|hw|" + ch).then(r => r ? ok(JSON.parse(new TextDecoder().decode(r.d))) : bad()).catch(bad);
}

function openHW(c: Card, mode?: string) {
  hwC = [...c.h].filter(x => CJK.test(x));
  if (!hwC.length) {
    return;
  }
  $("hwc").innerHTML = "";
  if (hwC.length > 1) {
    hwC.forEach((ch, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = ch;
      b.style.fontSize = "20px";
      b.onclick = () => hwShow(i);
      $("hwc").appendChild(b);
    });
  }
  need("strokes").then(() => hwShow(0, mode)).catch(() => {
    $("hwm").textContent = "Stroke order needs one online load first.";
  });
}

function hwShow(i: number, mode?: string) {
  hwI = i;
  $("hwb").innerHTML = "";
  $("hwm").textContent = "";
  [...$("hwc").children].forEach((b, k) => b.classList.toggle("p", k === i));
  try {
    const cs = getComputedStyle(document.documentElement);
    const cv = (k: string) => cs.getPropertyValue(k).trim();
    hwW = HanziWriter.create($("hwb"), hwC[i], { width: 260, height: 260, padding: 14, showOutline: true, strokeAnimationSpeed: 1.2, delayBetweenStrokes: 200, charDataLoader: hwLoad,
      onLoadCharDataError: () => {
        $("hwm").textContent = "No stroke data for this character. Re-import this deck to add it.";
      },
      strokeColor: cv("--tx"), outlineColor: cv("--bd"), highlightColor: cv("--ac"), drawingColor: cv("--ac"), radicalColor: cv("--ac") });
    if (mode === "q") {
      hwQuiz();
    } else {
      hwW.animateCharacter();
    }
  }
  catch (e) {
    $("hwm").textContent = "Couldn’t load the stroke library.";
  }
}

function hwQuiz() {
  if (!hwW) {
    return;
  }
  $("hwm").textContent = "Draw the strokes in order.";
  hwW.quiz({ onMistake: s => {
      $("hwm").textContent = "Not quite. Mistakes so far: " + s.totalMistakes;
    }, onComplete: s => {
      $("hwm").textContent = "Done! " + (s.totalMistakes ? s.totalMistakes + " mistake(s)." : "No mistakes ✓") + (hwI < hwC.length - 1 && !wrStep ? " Tap the next character." : "");
      if (wrStep) {
        wrNext(s);
      }
    } });
}
const hwClose = () => {
  hwW = null;
  $("hwb").innerHTML = "";
};
$("hwa").onclick = () => hwShow(hwI);
$("hwq").onclick = () => hwShow(hwI, "q");

/* example sentence for context; when the quiz asks you to type the hanzi, the word itself is blanked out so it can’t give the answer away */

function exampleFor(c: Card, a: string) {
  const s = (c.x || "").trim();
  if (!s) {
    return "";
  }
  if (!a.includes("h")) {
    return s;
  }
  const segs = String(c.h || "").split(/[/／、,，;；…⋯～〜~·（）()＝=－\-＋+\s]+/).filter(Boolean).sort((p, q) => q.length - p.length);
  let out = s;
  for (const g of segs) {
    out = out.split(g).join("＿".repeat([...g].length));
  }
  return out;
}

/* example sentence with its other fields (pinyin above the hanzi, English underneath), matching "Show the other two fields" */

/* blank: hide the word itself in it; all: show every field; bare: the sentence alone */
function renderEx(x: HTMLElement, c: Card, a: string, blank: boolean, all: boolean, bare?: boolean) {
  const s = blank ? exampleFor(c, a) : (c.x || "").trim();
  x.textContent = "";
  const hd = document.createElement("div");
  hd.className = "ex-h";
  hd.innerHTML = '<span class="zi" lang="zh-TW">例</span><span>Example sentence</span>';
  x.appendChild(hd);
  const showP = !bare && (all || a !== "p");
  const showE = !bare && (all || a !== "e");
  const rb = showP && c.xp ? rubyNode(s, c.xp) : null;
  const d = document.createElement("div");
  d.className = "ex-z";
  d.lang = "zh-TW";
  if (rb) {
    d.appendChild(rb);
  } else {
    d.textContent = s;
  }
  x.appendChild(d);
  const line = (t: string | undefined, k: string, py?: number) => {
    if (!t) {
      return;
    }
    const e = document.createElement("div");
    e.className = k;
    if (py) {
      setPy(e, t);
    } else {
      e.textContent = t;
    }
    x.appendChild(e);
  };
  if (showP && c.xp && !rb) {
    line(c.xp.replace(/\s*[。，．.]\s*$/, ""), "ex-p", 1);
  }
  if (showE) {
    line(c.xe, "ex-e");
  }
}

/* after an answer: the prompt fills in with every field, pinyin over the hanzi and the meaning under it */

function fillPrompt(force?: boolean) {
  if (!cur || sess.sent || sess.cl || (cur.intro && !force)) {
    return;
  }
  const c = cur.c;
  const q = $("qp");
  q.textContent = "";
  q.className = "prompt filled";
  const rb = rubyNode(c.h, pyOf(c));
  q.appendChild(rb || gridNode(c.h));
  const ln = (t: string | undefined, k: string) => {
    if (!t) {
      return;
    }
    const d = document.createElement("div");
    d.className = k;
    if (k === "pf-p") {
      setPy(d, t);
    } else {
      d.textContent = t;
    }
    q.appendChild(d);
    return d;
  };
  if (!rb) {
    ln(pyOf(c), "pf-p");
  }
  const pe = ln(c.e, "pf-e");
  if (pe) {
    withPos(pe, c);
  }
}

function clozeOf(it: Item) {
  let z = clz.get(it.i);
  if (z) {
    return z;
  }
  const ch = [...it.c.h];
  const ix = ch.map((c, k) => CJK.test(c) ? k : -1).filter(k => k >= 0);
  const s0 = ix[Math.floor(Math.random() * ix.length)];
  const len = ix.length >= 6 && CJK.test(ch[s0 + 1] || "") && Math.random() < .5 ? 2 : 1;
  z = { ans: ch.slice(s0, s0 + len).join(""), shown: ch.map((c, k) => k >= s0 && k < s0 + len ? "＿" : c).join("") };
  clz.set(it.i, z);
  return z;
}

function startCloze() {
  const n = Math.max(1, +$("n").value || 20);
  bookSet("n", $("n").value);
  clz = new Map();
  const pool = viewOf(deck!, isSent()).map((c, i) => ({ i, c })).filter(x => inL(x.c, deck) && (x.c.h.match(/[\u3400-\u9fff]/g) || []).length >= 3);
  if (!pool.length) {
    void uiAlert("Nothing to fill in", "No sentences in these lessons are long enough for fill-the-blank.");
    return;
  }
  pool.sort(() => Math.random() - .5);
  queue = pool.slice(0, n);
  reviewAhead = false;
  sess = { a: "h", ao: false, sb: true, cl: true };
  total0 = queue.length;
  right = 0;
  total = 0;
  seen = new Set();
  missed = [];
  $("qn").classList.add("hid");
  lineRidden(deck!.id);
  show_("quiz");
  next();
}

/* "Review all due": runs reviews only (no new words, no sentence or fill-the-blank mode), one deck after another */
let chain: string[] = [];

/** Home's reviews: every book's in one pile, met words first, then the ones due longest. Each book's are asked in a row, and one
    book leads on to the next without a stop */
let pile: DueCard[] = [];
/** what the books of the pile ridden so far came to */
let pileSum: { right: number; total: number; missed: Item[] } = { right: 0, total: 0, missed: [] };
/** words picked on All stats, due or not: practice, so it isn't part of the day's plan */
let pileOwn = false;
async function runPile() {
  pileOwn = false;
  const due = (await dueCards()).sort((a, b) => dueFirst(a.c, a.r, b.c, b.r));
  const n = new Map<string, number>();
  for (const x of due) {
    n.set(x.did, (n.get(x.did) || 0) + 1);
  }
  const books = [...n].map(([id, k]) => ({ id, due: k }));
  const day = ride?.on && ride.en ? dayGet() : null;
  const take = rideTake(books, day);
  if (day && dayMins()) {
    // one number for all books: the first ones of the whole pile
    pile = due.slice(0, [...take.values()].reduce((a, x) => a + x, 0));
  } else {
    pile = due.filter(x => {
      const k = take.get(x.did)!;
      take.set(x.did, k - 1);
      return k > 0;
    });
  }
  pileSum = { right: 0, total: 0, missed: [] };
  if (!pile.length) {
    // answered on another device since the stop was drawn: on with the ride, never an empty screen
    if (ride?.on) {
      rideOk();
      await rideNext();
    } else {
      await home();
    }
    return;
  }
  chain = [...new Set(pile.map(x => x.did))];
  await runChain();
}
async function runChain() {
  const id = chain.shift();
  if (!id) {
    return;
  }
  await openDeck(id);
  fromHome = true;
  const at = pile.findIndex(x => x.did === id) < 0 ? 0 : pileSum.total;
  const mine = pile.filter(x => x.did === id).map(({ i, c, did }) => ({ i, c, did }));
  const a = rideMode(deck!);
  sess = { a, ao: false, sb: $("sb").checked, sx: $("sx").checked, sent: false, mk: a, ask: askOn(deck), k: at, pile: chain.reduce((k, x) => k + pile.filter(y => y.did === x).length, 0) };
  queue = mine;
  reviewAhead = false;
  total0 = queue.length;
  right = 0;
  total = 0;
  seen = new Set();
  missed = [];
  $("qn").classList.add("hid");
  // reviewing another book leaves the ride's own as the one to go on with
  lineRidden(ride?.on ? ride.did : id);
  show_("quiz");
  next();
}
/** the open book's part of the pile is done */
function pileNext() {
  pileSum = { right: pileSum.right + right, total: pileSum.total + total, missed: [...pileSum.missed, ...missed.map(x => ({ ...x, did: deck!.id }))] };
  if (chain.length) {
    void runChain();
    return;
  }
  if (ride?.on && ride.stops[ride.at]?.k === "rev") {
    rideOk();
  }
  void finishSession({ ...pileSum });
}
/** a first answer on Home's reviews counts for the day's plan. d: 1, or -1 when it is taken back */
function dayAns(i: number, ok: boolean, d: 1 | -1 = 1) {
  if (sess.pile === undefined || pileOwn) {
    return;
  }
  const x = structuredClone(dayGet());
  const id = deck!.id;
  x.rv.n[id] = Math.max(0, (x.rv.n[id] || 0) + d);
  x.rv.ok = Math.max(0, x.rv.ok + (ok ? d : 0));
  x.rv.miss = x.rv.miss.filter(m => m[0] !== id || m[1] !== i);
  if (!ok && d > 0) {
    x.rv.miss.push(toneMiss ? [id, i, 1] : [id, i]);
  }
  dayPut(x);
}
/** so many more new words today than the limit, asked for by hand */
function newMore(n: number) {
  const [d, x] = LS.get("nwx", "").split("|");
  LS.set("nwx", today() + "|" + ((d === today() ? +x || 0 : 0) + n));
}
const NEW_MORE = 10;
/** starts a ride of the open book's reviews, over the whole line */
function reviewsOnly() {
  const sv = { ln: $("ln").checked, sm: $("sm").checked, cl: $("cl").checked, lln: LS.get("ln", "1"), lsm: LS.get("sm", "0"), lr };
  /* the line's page counts every due card in the book, so its reviews ignore the book's lesson filter.
     Otherwise "Just Lesson 1" would hide reviews from other lessons and re-drill Lesson 1 instead. */
  lr = null;
  $("ln").checked = false;
  $("sm").checked = false;
  $("cl").checked = false;
  syncLn();
  try {
    start();
  }
  finally {
    lr = sv.lr;
    $("ln").checked = sv.ln;
    $("sm").checked = sv.sm;
    $("cl").checked = sv.cl;
    syncLn();
    LS.set("ln", sv.lln);
    LS.set("sm", sv.lsm);
  }
}
let fcStart = false;
/** the next session is practice of any words of the lessons picked (lr), learned or not, past the day's limit on new ones */
let freeStart = false;
/** new words shown first, then asked, in one such session */
const FREE_NEW = 10;
/** what such sessions asked since the app was opened ("deck|mode|card"), so the next one brings others */
const freeHad = new Set<string>();
/** what goes on after the ride about to start, for its "Next station" (the line page's rides); and after the one on now */
let rideOn: (() => void) | null = null;
let rideThenGo: (() => void) | null = null;
let stayLesson = false;

/* the lessons picked on this book have no new words left: offer the next lesson that has some, instead of quietly
   reviewing the same lesson again. Returns true when it is asking (start() runs again once answered). */
function offerNextLesson(weak: boolean | undefined, fc: boolean) {
  if (stayLesson || weak === true || !lr || !$("ln").checked || isSent() || $("cl").checked) {
    stayLesson = false;
    return false;
  }
  const a = modeKey();
  const left = newCap() ? Math.max(0, newCap() - newCount()) : 1;
  if (!left || deck!.cards.some((k, i) => inL(k, deck) && usable(k, a, false) && !getRec(prog!, a, i))) {
    return false;
  }
  /* nextNew() reads the book's saved mode, so save the one picked now first */
  if (!askOn(deck)) {
    bookSet("mode", a);
  }
  const n = nextNew(deck!, prog!);
  if (!n || !n.moved || !n.g) {
    return false;
  }
  const from = lr[0] === lr[1] ? lessonName(lr[0]) : lessonName(lr[0]) + " to " + lessonName(lr[1]);
  const to = lessonName(n.g);
  void uiConfirm(from + " is done", "Every word in " + from + " has been started. Learn new words from " + to + " now?", { ok: "Go to " + to.replace(/^Book \d+ · /, ""), cancel: lr[0] === lr[1] ? "Stay on " + from.replace(/^Book \d+ · /, "") : "Stay on these", zi: "課" }).then(go => {
    if (go) {
      /* a single lesson moves on to the next one; a range grows to take it in (as Home's ride does) */
      $("lf").value = lr![0] === lr![1] ? n.g : lr![0];
      $("lt").value = n.g;
      calcLR();
      renderDeck();
    } else {
      stayLesson = true;
    }
    fcStart = fc;
    start(weak);
  });
  return true;
}

/** the order reviews come in: words met in a lesson and never answered (the easiest to lose), the ones missed there first; then
    the ones due longest */
function dueFirst(a: Card, r: Rec, b: Card, q: Rec) {
  const m = isMet(r);
  return +isMet(q) - +m || (m ? metMiss(b) - metMiss(a) : 0) || r.d - q.d;
}

/* weak: practise the weak spots */
function start(weak?: boolean) {
  const fc = fcStart;
  fcStart = false;
  const free = freeStart;
  freeStart = false;
  rideThenGo = rideOn;
  rideOn = null;
  /* a lesson's word list (lesson.ts): only those words, this once, and back to the lesson after */
  const only = lsWords;
  const met = lsMet;
  lsWords = lsMet = null;
  if (!only) {
    lsRet = "";
  }
  if (!only && !free && offerNextLesson(weak, fc)) {
    return;
  }
  if (!only && $("cl").checked && weak !== true) {
    return startCloze();
  }
  const a = modeKey();
  const ao = $("ao").checked;
  const ask = askOn(deck) && !ao && !isSent() && !fc && a === rideMode(deck!);
  const now = Date.now();
  if (!askOn(deck)) {
    bookSet("mode", a);
    LS.set("modeT", String(Date.now()));
  }
  bookSet("n", $("n").value);
  bookSet("nn", $("nn").value);
  LS.set("ao", ao ? "1" : "0");
  LS.set("ln", $("ln").checked ? "1" : "0");
  LS.set("si", $("si").checked ? "1" : "0");
  LS.set("ap", $("ap").checked ? "1" : "0");
  LS.set("rf", $("rf").checked ? "1" : "0");
  LS.set("sb", $("sb").checked ? "1" : "0");
  LS.set("sx", $("sx").checked ? "1" : "0");
  const sent = isSent();
  const mk = (sent ? "s:" : "") + a;
  LS.set("sm", sent ? "1" : "0");
  const n = Math.max(1, +$("n").value || 20);
  const nv = parseInt($("nn").value, 10);
  const nn = !$("ln").checked ? 0 : Number.isFinite(nv) ? Math.max(0, nv) : 10;
  const all = viewOf(deck!, sent).map((c, i) => ({ i, c })).filter(x => usable(x.c, a, ao) && inL(x.c, deck) && wordOn(x.c, a, ao, sent) && (!only || only.has(x.c.h)));
  if (!all.length) {
    void uiAlert("No cards for this mode", sent ? "No sentences have all the fields this mode needs. Re-import the deck (same name keeps your progress) so its sentences, translations and pinyin are loaded. Listening mode doesn’t work for sentences, since the audio is for the words." : promptOf(a, ao) === "a" ? "No cards have audio plus every field this mode needs. Turn off listening mode, untick a field, or re-import with “Include media” ticked." : "No cards have all the fields this mode needs.");
    return;
  }
  const rec = (x: Item) => getRec(prog!, mk, x.i);
  if (weak === true) {
    queue = all.filter(x => isWeak(rec(x))).sort((x, y) => weakScore(rec(y)!) - weakScore(rec(x)!)).slice(0, n);
    if (!queue.length) {
      void uiAlert("No weak spots yet", "Cards you miss in this mode will show up here.");
      return;
    }
    reviewAhead = false;
    sess = { a, ao, sb: $("sb").checked, sx: $("sx").checked, sent, mk, ask };
    total0 = queue.length;
    right = 0;
    total = 0;
    seen = new Set();
    missed = [];
    $("qn").textContent = "Weak-spot practice: your most-missed cards, due or not.";
    $("qn").classList.remove("hid");
    lineRidden(deck!.id);
    show_("quiz");
    return next();
  }
  if (free) {
    const show = $("si").checked && !sent && !fc;
    const had = (x: Item) => +freeHad.has(deck!.id + "|" + mk + "|" + x.i);
    let nw = show ? FREE_NEW : n;
    queue = namesLast(tshuf(all)).sort((x, y) => had(x) - had(y)).filter(x => rec(x) || nw-- > 0).slice(0, n).map(x => show && !rec(x) ? { ...x, intro: true } : x);
    reviewAhead = false;
    sess = { a, ao, sb: $("sb").checked, sx: $("sx").checked, sent, mk, fc, free };
    total0 = queue.length;
    right = 0;
    total = 0;
    seen = new Set();
    missed = [];
    $("qn").classList.add("hid");
    lineRidden(deck!.id);
    show_("quiz");
    return next();
  }
  const due = all.filter(x => rec(x) && rec(x)!.d <= now).sort((x, y) => dueFirst(x.c, rec(x)!, y.c, rec(y)!)).slice(0, n);
  const backlog = $("rf").checked && all.filter(x => rec(x) && rec(x)!.d <= now).length > due.length;
  const cap = newCap();
  const left = cap ? Math.max(0, cap - newCount()) : 1e9;
  const want = Math.min(nn, n - due.length);
  const capped = !backlog && want > left && all.some(x => !rec(x));
  const fresh = backlog ? [] : namesLast(all.filter(x => !rec(x))).slice(0, Math.min(want, left)).map(x => $("si").checked && !sent && !fc && !met?.has(x.c.h) ? { ...x, intro: true } : x);
  queue = [...due, ...fresh];
  reviewAhead = false;
  const pool = $("ln").checked && left > 0 ? all : all.filter(x => rec(x));
  if (!queue.length && !pool.length) {
    if (capped || (cap && !left)) {
      const was = { lr, on: rideThenGo, ret: lsRet, home: fromHome };
      void uiConfirm(`You’ve started ${plural(newCount(), "new word")} today`, "That’s your limit for a day. More words now means more reviews in the next days.", { ok: `${NEW_MORE} more today`, cancel: "Not now", zi: "量" }).then(go => {
        if (!go || !deck) {
          return;
        }
        // the same words as asked for
        newMore(NEW_MORE);
        const now = lr;
        lr = was.lr;
        lsWords = only;
        lsMet = met;
        lsRet = was.ret;
        rideOn = was.on;
        fromHome = was.home;
        fcStart = fc;
        try {
          start(weak);
        }
        finally {
          lr = now;
        }
      });
    } else {
      void uiAlert("Nothing to review yet", "Turn on “Learn new words” in Settings to start learning.");
    }
    return;
  }
  if (!queue.length) {
    reviewAhead = true;
    let nl = left;
    queue = namesLast(pool.slice()).sort((x, y) => (rec(x) ? rec(x)!.d : 1e18) - (rec(y) ? rec(y)!.d : 1e18)).filter(x => rec(x) || nl-- > 0).slice(0, n).map(x => rec(x) || !$("si").checked || sent || fc || met?.has(x.c.h) ? x : { ...x, intro: true });
  }
  sess = { a, ao, sb: $("sb").checked, sx: $("sx").checked, sent, mk, fc, ask };
  total0 = queue.length;
  right = 0;
  total = 0;
  seen = new Set();
  missed = [];
  $("qn").textContent = reviewAhead && only ? "None of these words are due yet, so you’re reviewing ahead." : reviewAhead ? "Nothing is due " + (lr ? "in " + $("lrs").textContent.split(" · ")[0] + " " : "") + "right now, so you’re reviewing ahead." : "Today’s new-word limit (" + cap + ") is reached, so this session is reviews only.";
  $("qn").classList.toggle("hid", !reviewAhead && !(capped && !fresh.length));
  lineRidden(deck!.id);
  show_("quiz");
  next();
}

function buildInputs() {
  const box = $("ansbox");
  box.innerHTML = "";
  const L = [...sess.a];
  L.forEach(f => {
    const w = document.createElement("div");
    w.className = "fld";
    if (L.length > 1) {
      const l = document.createElement("label");
      l.className = "lbl";
      l.textContent = FLD[f];
      w.appendChild(l);
    }
    const inp = document.createElement("input");
    inp.type = "text";
    inp.dataset.f = f;
    inp.lang = f === "h" ? "zh-TW" : "en";
    inp.className = "ans";
    inp.autocomplete = "off";
    inp.autocapitalize = "off";
    inp.setAttribute("autocorrect", "off");
    inp.spellcheck = false;
    inp.placeholder = L.length > 1 ? "Type the " + FLD[f].toLowerCase() : "Type your answer";
    inp.addEventListener("keydown", onKey);
    inp.addEventListener("focus", () => {
      lastIn = inp;
    });
    inp.addEventListener("input", () => inp.classList.remove("r-bad", "r-warn"));
    w.appendChild(inp);
    if (f === "h" && pickOn()) {
      addPick(w, inp, L);
    }
    box.appendChild(w);
  });
  $("tk").classList.toggle("hid", !L.includes("p"));
  return ins();
}
const ins = () => [...$("ansbox").querySelectorAll("input")];
let lastIn: HTMLInputElement | null = null;
const TK = ["āáǎà", "ēéěè", "īíǐì", "ōóǒò", "ūúǔù", "ǖǘǚǜ"];
$("tkb").innerHTML = TK.map(g => [...g].map(ch => `<button type="button">${ch}</button>`).join("")).join("");
$("tkb").addEventListener("mousedown", e => e.preventDefault());
$("tkb").addEventListener("click", e => {
  const b = (e.target as Element).closest("button");
  if (!b) {
    return;
  }
  const i = lastIn && !lastIn.disabled ? lastIn : ins().find(x => x.dataset.f === "p");
  if (!i) {
    return;
  }
  const a = i.selectionStart ?? i.value.length;
  const z = i.selectionEnd ?? a;
  i.value = i.value.slice(0, a) + b.textContent + i.value.slice(z);
  i.focus();
  i.setSelectionRange(a + 1, a + 1);
  i.dispatchEvent(new Event("input"));
});
