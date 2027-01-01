/* Zhàntái · Beginner's guide: a welcome tour of the tabs and Depart, first-ride tips with a spotlight, one-time tips,
   and the guide's chapters in Settings. Every tip points at the real button, so no screenshot can go out of date.
   Tips seen are kept in LS "tips" (ids, comma separated); "Skip tips" sets LS "tipx" = 1 and no tip shows again.
   Settings > Beginner's guide: "Take the tour again" runs the tour now; "Show the first-ride tips again" clears both. */

type TipOpts = { k: string; at: HTMLElement; kick?: string; title: string; body: string | Node; go?: string };

const tipSeen = () => LS.get("tips", "").split(",").filter(Boolean);
const tipHas = (k: string) => tipSeen().includes(k);
const tipsOff = () => LS.get("tipx", "0") === "1";
function tipMark(k: string) {
  if (!tipHas(k)) {
    LS.set("tips", [...tipSeen(), k].join(","));
  }
}
const tipWant = (k: string) => !tipsOff() && !tipHas(k) && !tipOpen();
const tipOpen = () => !!document.getElementById("tipl");

/* one tip: the screen dims except a ring round `at`, and a dark bubble points at it. Resolves "next" (the button),
   or "skip" (Skip tips: no tips any more). Esc closes it like the button. Clicks and keys elsewhere are held. */
function tipShow(o: TipOpts): Promise<"next" | "skip"> {
  return new Promise(done => {
    tipMark(o.k);
    const back = document.activeElement as HTMLElement | null;
    const l = document.createElement("div");
    l.id = "tipl";
    l.className = "tipl";
    l.dataset.tip = o.k;
    const hole = document.createElement("div");
    hole.className = "tip-o";
    const b = document.createElement("div");
    b.className = "tip-b";
    b.setAttribute("role", "dialog");
    b.setAttribute("aria-modal", "true");
    b.setAttribute("aria-labelledby", "tipt");
    b.innerHTML = '<small class="tip-k"></small><b id="tipt"></b><p class="tip-p" id="tipp"></p><div class="tip-a"><button class="lnk" type="button" id="tipx">Skip tips</button><button class="tip-go" type="button" id="tipgo"></button></div>';
    b.setAttribute("aria-describedby", "tipp");
    b.querySelector(".tip-k")!.textContent = o.kick || "";
    b.querySelector(".tip-k")!.classList.toggle("hid", !o.kick);
    b.querySelector("b")!.textContent = o.title;
    const p = b.querySelector("p")!;
    if (typeof o.body === "string") {
      p.textContent = o.body;
    } else {
      p.append(o.body);
    }
    b.querySelector<HTMLElement>("#tipgo")!.textContent = o.go || "Got it";
    l.append(hole, b);
    document.body.append(l);
    const place = () => {
      const r = o.at.getBoundingClientRect();
      const pad = 6;
      const vw = document.documentElement.clientWidth;
      const vh = window.innerHeight;
      Object.assign(hole.style, { left: r.left - pad + "px", top: r.top - pad + "px", width: r.width + 2 * pad + "px", height: r.height + 2 * pad + "px" });
      const bw = Math.min(360, vw - 32);
      const bh = b.offsetHeight;
      /* under the target when it fits, else over it; never off screen */
      const below = r.bottom + pad + 14 + bh <= vh - 8 || r.top - pad - 14 - bh < 8;
      const top = below ? Math.min(r.bottom + pad + 14, vh - bh - 8) : r.top - pad - 14 - bh;
      const left = Math.max(16, Math.min(r.left + r.width / 2 - bw / 2, vw - bw - 16));
      Object.assign(b.style, { width: bw + "px", left: left + "px", top: Math.max(8, top) + "px" });
      b.classList.toggle("up", !below);
      b.style.setProperty("--ax", Math.max(18, Math.min(bw - 18, r.left + r.width / 2 - left)) + "px");
    };
    o.at.scrollIntoView({ block: "center", behavior: "instant" as ScrollBehavior });
    place();
    requestAnimationFrame(place);
    const go = b.querySelector<HTMLElement>("#tipgo")!;
    const sk = b.querySelector<HTMLElement>("#tipx")!;
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        end("next");
        return;
      }
      if (e.key === "Tab") {
        e.preventDefault();
        e.stopImmediatePropagation();
        (document.activeElement === go ? sk : go).focus();
        return;
      }
      if (!b.contains(e.target as Node)) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    };
    const end = (how: "next" | "skip") => {
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("resize", place);
      window.removeEventListener("popstate", pop);
      l.remove();
      if (how === "skip") {
        LS.set("tipx", "1");
      }
      if (back && back.isConnected && typeof back.focus === "function") {
        back.focus({ preventScroll: true });
      }
      done(how);
    };
    window.addEventListener("keydown", key, true);
    window.addEventListener("resize", place);
    /* the phone's back button leaves the screen: the tip goes with it */
    const pop = () => end("next");
    window.addEventListener("popstate", pop);
    go.onclick = () => end("next");
    sk.onclick = () => end("skip");
    setTimeout(() => go.focus({ preventScroll: true }), 30);
  });
}

/* the bits of a tip's text: plain text, <b>, and tone-coloured digits */
function tipText(...parts: (string | [string, string])[]) {
  const f = document.createDocumentFragment();
  for (const x of parts) {
    if (typeof x === "string") {
      f.append(x);
    } else {
      const e = document.createElement(x[0] === "b" ? "b" : "span");
      if (x[0] !== "b") {
        e.className = x[0];
      }
      e.textContent = x[1];
      f.append(e);
    }
  }
  return f;
}

/* ---------- first ride: 4 tips. Three on the first card (the card, typing, Hint), one on the first right answer ---------- */
const FR = ["card", "type", "hint", "next"];
const quizOn = () => !$("quiz").classList.contains("hid") && $("set").classList.contains("hid") && $("dlg").classList.contains("hid");

async function guideCard() {
  if (tipsOff() || tipOpen() || FR.slice(0, 3).every(tipHas) || !cur || flashNow() || sess.cl) {
    return;
  }
  await new Promise(r => setTimeout(r, 450));
  const slip = document.querySelector<HTMLElement>("#quiz .slip");
  if (!slip || !quizOn() || checked) {
    return;
  }
  const kick = (n: number) => "First ride, tip " + n + " of 4";
  if (tipWant("card")) {
    const r = await tipShow({ k: "card", at: slip, kick: kick(1), title: "This is the word card", body: "Each card is one word from this station: what it looks like, what it means, and Listen to hear it. Below it, you type what it asks for.", go: "Next tip" });
    if (r === "skip" || !quizOn()) {
      return;
    }
  }
  const pick = !!document.querySelector("#ansbox .pick");
  const box = pick || ins().find(i => i.type !== "hidden");
  if (tipWant("type") && box && !checked) {
    const L = [...sess.a];
    const body = pick && L.length === 1 ? tipText("Tap the characters for this word. On a computer, the keys ", ["b", "1"], " to ", ["b", "4"], " work too.")
      : L.length > 1 ? tipText("Type each part it asks for, then press Check. Enter moves to the next box.")
      : L[0] === "p" ? tipText("Type the pinyin, with the tone as a number after each part: lao", ["tn3", "3"], " shi", ["tn1", "1"], " becomes ", ["tn3", "lǎo"], ["tn1", "shī"], ". Stuck? Press Hint.")
      : L[0] === "h" ? tipText("Type the characters with a Chinese keyboard, then press Check. No Chinese keyboard? Turn on ", ["b", "Pick the hanzi"], " in Settings, Cards and answers.")
      : tipText("Type the meaning in English, then press Check. Stuck? Press Hint.");
    const r = await tipShow({ k: "type", at: $("ansbox"), kick: kick(2), title: pick && L.length === 1 ? "Pick the characters" : "Type what you hear and see", body, go: "Next tip" });
    if (r === "skip" || !quizOn()) {
      return;
    }
  }
  const h = $("hint");
  if (tipWant("hint") && !checked && !h.classList.contains("hid") && h.offsetParent) {
    await tipShow({ k: "hint", at: h, kick: kick(3), title: "Stuck? Press Hint", body: "Hint shows part of the answer, and pressing again shows more. A word you needed help with comes back tomorrow." });
  }
}

/* after the first right answer: why the word comes back in N days. Holds "Move on when right" while it shows. */
async function guideRight() {
  if (!tipWant("next") || !FR.slice(0, 3).every(tipHas) || sess.cl) {
    return;
  }
  clearTimeout(autoT);
  const me = cur;
  let n: HTMLElement | null = null;
  for (let i = 0; i < 12; i++) {
    n = document.querySelector<HTMLElement>("#fb .nxr");
    if (n && n.textContent) {
      break;
    }
    await new Promise(r => setTimeout(r, 100));
  }
  if (cur !== me || !checked || !quizOn() || !tipWant("next")) {
    return;
  }
  clearTimeout(autoT);
  const t = n && n.textContent ? n.textContent.replace(/^Next review |^Back /, "") : "";
  const at = n && n.textContent ? n : $("fb");
  await tipShow({ k: "next", at, kick: "First ride, tip 4 of 4", title: t ? "Why " + t + "?" : "Why words come back", body: "Words you get right come back later each time: 1 day, 4 days, 2 weeks, and so on. Words you miss come back sooner." });
}

/** the same four tips where the app picks the question (ask.ts). right: a word was just answered right */
async function guideAsk(right = false) {
  if (tipsOff() || tipOpen() || FR.every(tipHas) || !cur) {
    return;
  }
  const me = cur;
  await new Promise(r => setTimeout(r, 450));
  const see = (s: string) => document.querySelector<HTMLElement>("#ask " + s);
  const still = () => quizOn() && cur === me && !checked && !tipOpen();
  const show = async (n: number, at: HTMLElement | null, title: string, body: string | Node, go?: string) => {
    if (!at || !still() || !tipWant(FR[n - 1])) {
      return still();
    }
    return await tipShow({ k: FR[n - 1], at, kick: `First ride, tip ${n} of 4`, title, body, ...(go ? { go } : {}) }) !== "skip" && still();
  };
  if (!await show(1, see(".wp-q"), "This is the word", "One word at a time, first what it means. As you get to know it, it is asked by ear, by its pinyin and by its characters.", me.intro ? undefined : "Next tip") || me.intro) {
    return;
  }
  if (!await show(2, see(".wp-k"), "Answer here", tipText("Tap the one that fits. On a computer, the keys ", ["b", "1"], " to ", ["b", "4"], " work too. Right goes straight on."), "Next tip")
    || !await show(3, see(".wp-f"), "Not sure? Say so", "“I don’t know” shows the answer. The word comes back a few words later, with an easier question.")) {
    return;
  }
  if (right) {
    await show(4, see(".wp-s"), "Where the word goes", "The word you had right, and when it comes back. Each time you know it, it stays away longer.");
  }
}

/* ---------- one-time tips: what Home's ride holds, and what 字 / 拼 / A mean in Change ride ---------- */
function guideTicket() {
  if (!tipWant("ticket")) {
    return;
  }
  setTimeout(() => {
    const t = $("tdl");
    const shown = !$("home").classList.contains("hid") && !t.classList.contains("hid") && $("set").classList.contains("hid") && $("ride").classList.contains("hid") && $("dlg").classList.contains("hid");
    if (!shown || !tipWant("ticket") || !ride?.stops.length) {
      return;
    }
    const k = ride.stops[0].k;
    const body = k === "part" ? tipText(["b", "Your lesson"], " comes first, one part at a time. After it come the words due for review. The lesson’s own words join them from tomorrow. You can stop or go on after each.")
      : k === "rev" ? tipText(["b", "Reviews"], ": words you've met that are due today. New words come after them.")
      : tipText(["b", "New words"], ": words you haven't seen yet. Words you've met come back as reviews on later days.");
    void tipShow({ k: "ticket", at: t, kick: "What's on the ride", title: ride.stops[0].zh + " " + ride.stops[0].en, body });
  }, 700);
}

function guideModes() {
  if (!tipWant("modes")) {
    return;
  }
  setTimeout(() => {
    if ($("ride").classList.contains("hid") || $("ride").classList.contains("out") || $("rdkind").classList.contains("hid") || $("rdopt").classList.contains("hid") || !tipWant("modes")) {
      return;
    }
    const body = document.createElement("span");
    body.className = "tip-l";
    ([["字 Hanzi", ": see pinyin and meaning, type the characters."], ["拼 Pinyin", ": see 老師, type lao3 shi1."], ["A English", ": see 老師, type teacher."]] as const).forEach(([b, t]) => {
      const s = document.createElement("span");
      s.append(tipText(["b", b], t));
      body.append(s);
    });
    void tipShow({ k: "modes", at: $("seg"), kick: "Change ride", title: "What do you type?", body });
  }, 380);
}

/* ---------- the welcome tour: the five tabs and Depart, on the first Home after setting up (2026-12-28) ----------
   Each stop rings the real button. A stop whose button isn't on screen (no ride today, a tab bar hidden) is left out. */
type TourStop = { k: string; at: () => HTMLElement | null; title: string; body: string };
const shown = (e: HTMLElement | null) => !!e && !!e.offsetParent && e.getBoundingClientRect().width > 0 ? e : null;
const departBtn = () => shown(document.getElementById("allbtn")) || shown(document.getElementById("start"));
const TOUR: TourStop[] = [
  { k: "t-home", at: () => shown($("tbhome")), title: "Home", body: "Today’s ride and your ID card. Come back here each day." },
  { k: "t-dep", at: departBtn, title: "Press Depart to ride", body: "The button says what it opens. Your lesson comes first, then the words due for review." },
  { k: "t-trip", at: () => shown($("tbtrip")), title: "Trip", body: "Every book is a metro line, and each lesson a station. Open a line to see its stations and change what you type." },
  { k: "t-prac", at: () => shown($("tbprac")), title: "Practise", body: "Drills, extras from your lessons, and things to look up. None of it is a must: today’s ride is enough." },
  { k: "t-book", at: () => shown($("tbbook")), title: "Stamps", body: "Finish a station and its stamp goes in your stamp book. A perfect ride adds the red seal." },
  { k: "t-set", at: () => shown($("tbset")), title: "Settings", body: "Sign in to keep your progress safe. The Beginner’s guide is here too, with how to install the app." },
];
const TOUR_K = TOUR.map(t => t.k);
/* a Show me in flight: Home's own tour waits */
let showUntil = 0;
const homeOn = () => !$("home").classList.contains("hid") && $("set").classList.contains("hid") && $("dlg").classList.contains("hid");

/** runs the tour's stops (all, or the ones named), each ringing its real button. Resolves false if skipped. */
async function guideTour(only?: string[], kick = "Welcome tour") {
  const stops = TOUR.filter(t => (!only || only.includes(t.k)) && t.at());
  for (let i = 0; i < stops.length; i++) {
    const at = stops[i].at();
    if (!at || tipOpen()) {
      continue;
    }
    const last = i === stops.length - 1;
    const r = await tipShow({ k: stops[i].k, at, kick: stops.length > 1 ? kick + ", " + (i + 1) + " of " + stops.length : kick, title: stops[i].title, body: stops[i].body, go: last ? "Done" : "Next" });
    if (r === "skip") {
      return false;
    }
  }
  return true;
}

/** Home's first paint after setting up: the tour once, then what's on the ride */
async function guideHome() {
  if (tipsOff() || tipOpen() || Date.now() < showUntil) {
    return;
  }
  if (!TOUR_K.every(tipHas)) {
    await new Promise(r => setTimeout(r, 600));
    if (!homeOn() || tipOpen() || tipsOff() || Date.now() < showUntil) {
      return;
    }
    if (!await guideTour(TOUR_K.filter(k => !tipHas(k)))) {
      return;
    }
    TOUR_K.forEach(tipMark);
  }
  guideTicket();
}

/* a chapter's Show me: close Settings, open the screen, and ring the real buttons */
const SHOW: Record<string, { tab: string; ks: string[] }> = {
  tabs: { tab: "tbhome", ks: ["t-home", "t-trip", "t-prac", "t-book", "t-set"] },
  depart: { tab: "tbhome", ks: ["t-dep"] },
  stamps: { tab: "tbhome", ks: ["t-card", "t-book"] },
  tour: { tab: "tbhome", ks: ["t-home", "t-dep", "t-trip", "t-prac", "t-book", "t-set"] },
};
TOUR.push({ k: "t-card", at: () => shown(document.getElementById("idc")), title: "Your ID card", body: "Your picture, name and numbers. Edit card changes it, and new cards come with streaks, answers and perfect rides." });

function guideShow(what: string, kick = "Show me") {
  const s = SHOW[what];
  if (!s) {
    return;
  }
  showUntil = Date.now() + 3000;
  closeSettings();
  document.getElementById(s.tab)?.click();
  setTimeout(() => void guideTour(s.ks, kick), 700);
}

/* ---------- installing: the device's own steps first, and the browser's own Install button where it offers one ---------- */
let instEv: (Event & { prompt: () => Promise<void> }) | null = null;
window.addEventListener("beforeinstallprompt", e => {
  e.preventDefault();
  instEv = e as Event & { prompt: () => Promise<void> };
});
window.addEventListener("appinstalled", () => {
  instEv = null;
});
const devKind = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1) ? "ios" : /Android/.test(navigator.userAgent) ? "android" : "pc";
const appInstalled = () => (navigator as Navigator & { standalone?: boolean }).standalone === true || matchMedia("(display-mode: standalone)").matches;

function paintInstall() {
  const k = devKind();
  const w = $("gdins");
  w.querySelectorAll<HTMLElement>(".gd-dv").forEach(d => {
    d.querySelector(".gd-me")!.classList.toggle("hid", d.dataset.dv !== k);
    if (d.dataset.dv === k) {
      w.prepend(d);
    }
  });
  $("gdinok").classList.toggle("hid", !appInstalled());
  $("gdinst").classList.toggle("hid", !instEv || appInstalled());
}
$("gdinst").onclick = async () => {
  if (!instEv) {
    return;
  }
  const e = instEv;
  instEv = null;
  await e.prompt();
  paintInstall();
};

/* ---------- the guide: Settings > Beginner's guide, 8 chapters on a mini line ---------- */
const GD = [
  ["Install the app", "iPhone, Android and computer"],
  ["Find your way around", "Home, Trip, Stamps and Settings"],
  ["Depart, lessons and reviews", "How a ride works"],
  ["Stamps and ID cards", "What you collect"],
  ["Typing pinyin and tones", "Numbers for tones, v for ü"],
  ["Why words come back", "Reviews and spacing"],
  ["How words are asked", "Four questions, easiest first"],
  ["Sign in and invites", "Sync code, invite links, backups"],
] as const;
/* "gread2": the chapters changed on 2026-12-28, so the old marks ("gread") no longer match */
const gdRead = () => LS.get("gread2", "").split(",").filter(Boolean).map(Number);
function paintGuide() {
  const read = gdRead();
  const nxt = GD.findIndex((_, i) => !read.includes(i + 1));
  const ol = $("gdl");
  ol.textContent = "";
  GD.forEach(([t, s], i) => {
    const li = document.createElement("li");
    li.className = "gd-c" + (read.includes(i + 1) ? " rd" : "") + (i === nxt ? " nx" : "") + (nxt < 0 || i < nxt ? " on" : "");
    li.innerHTML = '<button type="button" class="gd-r"><i class="gd-d" aria-hidden="true"></i><span class="gd-n"></span><span class="gd-t"><b></b><small></small></span></button>';
    const btn = li.querySelector("button")!;
    btn.dataset.go = "g" + (i + 1);
    li.querySelector(".gd-n")!.textContent = pad2(i + 1);
    li.querySelector("b")!.textContent = t;
    li.querySelector("small")!.textContent = s;
    if (read.includes(i + 1)) {
      const r = document.createElement("em");
      r.className = "gd-rd";
      r.textContent = "Read";
      btn.append(r);
    } else {
      btn.insertAdjacentHTML("beforeend", '<svg class="i chv" aria-hidden="true"><use href="#i-chev"/></svg>');
    }
    btn.onclick = () => setPage(("g" + (i + 1)) as SetPage);
    ol.append(li);
  });
  const k = nxt < 0 ? 0 : nxt;
  $("gdgo").textContent = (nxt < 0 ? "Read again: " : read.length ? "Continue: " : "Start: ") + GD[k][0];
  $("gdgo").onclick = () => setPage(("g" + (k + 1)) as SetPage);
}

/* a chapter page opened: it counts as read */
function guideOpened(n: number) {
  if (n === 1) {
    paintInstall();
  }
  if (n === 8) {
    $("gdreq").classList.toggle("hid", typeof bpAny === "function" && bpAny());
  }
  const r = gdRead();
  if (!r.includes(n)) {
    LS.set("gread2", [...r, n].sort((a, b) => a - b).join(","));
  }
}

$("gdtips").onclick = () => {
  LS.set("tips", "");
  LS.set("tipx", "0");
  toast("The first-ride tips will show on your next ride.", 2600);
};
document.querySelectorAll<HTMLElement>("#set [data-gnext]").forEach(b => b.onclick = () => setPage(b.dataset.gnext as SetPage));
$("gdsync").onclick = () => setPage("sync");
$("gdreq").onclick = () => reqOpen();
$("gdtour").onclick = () => guideShow("tour", "Welcome tour");
document.querySelectorAll<HTMLElement>("#set [data-show]").forEach(b => b.onclick = () => guideShow(b.dataset.show!));
