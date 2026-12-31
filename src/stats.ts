/* LearnTW · Audio playback, quiz modes and per-deck statistics */

/* ---------- audio ---------- */

/** did: the book the recording is in, when it may not be the open one */
async function getUrl(name: string, did?: string): Promise<string | null> {
  const k = (did ?? deck!.id) + "|" + name;
  if (urls[k]) {
    return urls[k];
  }
  const r = await dbGet("media", k);
  if (!r) {
    return null;
  }
  return urls[k] = URL.createObjectURL(new Blob([r.d as BlobPart], { type: r.t }));
}
const SLOW = 0.6;

async function play(rate?: number): Promise<void> {
  if (!cur || !cur.c.a) {
    return;
  }
  rate = rate || 1;
  const c0 = cur;
  try {
    const u = await getUrl(cur.c.a);
    if (!u) {
      return;
    }
    /* after an answer: the answer sound first, then the word (unless the card has moved on meanwhile) */
    await afterSfx();
    if (cur !== c0) {
      return;
    }
    aud.pause();
    aud.src = u;
    /* set after src (loading a new source resets the speed); keep the pitch natural so tones stay recognisable */
    aud.defaultPlaybackRate = rate;
    aud.playbackRate = rate;
    aud.preservesPitch = true;
    aud.webkitPreservesPitch = true;
    await aud.play();
  }
  catch (e) {
  }
}

/* ---------- stats ---------- */
const MODES = "hpe";
const FLD: Record<string, string> = { h: "Hanzi", p: "Pinyin", e: "English" };
const anyMode = () => MODES.split("").some(f => ($("m_" + f) as HTMLInputElement).checked);
const modeKey = () => MODES.split("").filter(f => ($("m_" + f) as HTMLInputElement).checked).join("") || "h";

function setModeChecks(k: string): void {
  k = /^[hpe]{1,3}$/.test(k) ? k : "h";
  MODES.split("").forEach(f => ($("m_" + f) as HTMLInputElement).checked = k.includes(f));
}

/* what the card shows: a = quizzed fields; "a" = audio only */

function promptOf(a: string, ao: boolean): string {
  if (ao) {
    return "a";
  }
  if (a.includes("h")) {
    if (!a.includes("e")) {
      return "e";
    }
    if (!a.includes("p")) {
      return "p";
    }
    return "a";
  }
  return "h";
}

function usable(c: Card, a: string, ao: boolean): boolean {
  const pr = promptOf(a, ao);
  return [...a].every(f => c[f as keyof Card]) && (pr === "a" ? !!c.a : !!c[pr as keyof Card]);
}

function modeLabel(a: string, ao: boolean): string {
  const pr = promptOf(a, ao);
  const L = [...a].map(f => f === "e" ? "English" : FLD[f].toLowerCase());
  return ((a.length === 1 && !ao && $("sb").checked) ? ["h", "p", "e"].filter(f => f !== a).map(f => FLD[f]).join(" + ") + " shown" : pr === "a" ? "Audio only" : FLD[pr === "h" ? "h" : pr] + " shown") + " → type " + L.join(" + ") + (L.length > 1 ? " (all must be right)" : "");
}

/* progress is kept separately for each mode; old shared progress is used as the starting point for single modes */
const MP = (p: Prog, m: string): RecMap => ((p.m || (p.m = {}))[m] || (p.m[m] = {}));
const getRec = (p: Prog, m: string, i: number | string): Rec | null => MP(p, m)[i] || (m.length === 1 && p.c && p.c[i] ? p.c[i] : null);

/* sentence mode: the same quiz engine, but each card stands for its example sentence (Chinese, pinyin, English).
   Its progress is kept under its own "s:" mode keys, separate from word progress. */
const sCard = (c: Card): Card => ({ h: c.x || "", p: c.xp || "", e: c.xe || "", x: "", g: c.g || "", a: "" });
const viewOf = (d: Deck, sent?: boolean) => sent ? d.cards.map(sCard) : d.cards;
const isSent = () => !!($("sm") && $("sm").checked);

/** a deck's counts in mode m: n new, l learning, r reviewing, m mastered, due, s answers, ok right, tot cards */
/* dueAt: filled with the index of each card that is due */
function stats(d: Deck, p: Prog, m: string, key?: string, sent?: boolean, dueAt?: Set<number>) {
  const now = Date.now();
  const s = { n: 0, l: 0, r: 0, m: 0, due: 0, s: 0, ok: 0, tot: 0 };
  viewOf(d, sent).forEach((k, i) => {
    if (!usable(k, m, false) || !inL(k, d) || !wordOn(k, m, false, sent)) {
      return;
    }
    s.tot++;
    const c = getRec(p, key || m, i);
    if (!c) {
      s.n++;
      return;
    }
    s.s += c.s;
    s.ok += c.r;
    if (c.b <= 2) {
      s.l++;
    } else if (c.b <= 4) {
      s.r++;
    } else {
      s.m++;
    }
    if (c.d <= now) {
      s.due++;
      dueAt?.add(i);
    }
  });
  return s;
}
const logs = async () => {
  const a = await dbAll("log");
  const m: Record<string, LogDay> = {};
  a.forEach(x => m[x.id] = x);
  return m;
};

/** a day as a number, one more each day */
const dayNo = (k: string) => Date.parse(k) / 864e5;
const dayNos = (m: Record<string, LogDay>) => new Set(Object.keys(m).filter(k => (m[k].n || 0) > 0).map(dayNo));
/** the days in a row that end at day t, or at the day before it. One missed day in seven is forgiven (filbert's plan, 2026-12-30: a day
    off doesn't end a habit); it isn't counted, and two in a row end the streak */
function streakTo(S: Set<number>, t: number): number {
  let n = 0;
  for (let free = Infinity; ; t--) {
    if (S.has(t)) {
      n++;
    } else if (S.has(t - 1) && free - t >= 7) {
      free = t;
    } else {
      return n;
    }
  }
}
function streak(m: Record<string, LogDay>): number {
  const S = dayNos(m);
  const t = dayNo(today());
  // today isn't over yet
  return streakTo(S, S.has(t) ? t : t - 1);
}

/* sync at a glance (Home's header): a cloud with a tick while your account is in step, amber with ! when changes are
   stuck offline, still waiting after 10 minutes, or never synced; crossed out when progress lives only in this browser,
   amber once you've studied a while (2+ stamps) with no backup for two weeks. Its words show on hover; a tap opens Settings */
function updSync(): void {
  const b = $("syc");
  if (!b) {
    return;
  }
  const set = (icon: string, tip: string, warn: boolean) => {
    b.innerHTML = ic(icon);
    b.title = b.ariaLabel = tip;
    b.className = "ib syc" + (warn ? " warn" : "");
  };
  b.onclick = () => openSettings("sync");
  b.onmouseenter = updSync;
  if (typeof clSignedIn !== "function" || !clSignedIn()) {
    const bk = +LS.get("bkLast", "0");
    const studied = Object.keys(stampsGot()).length >= 2;
    set("cloud-off", typeof clOn === "function" && clOn() ? "Your progress is only saved in this browser. Sign in, or save a backup, in Settings." : "Your progress is only saved in this browser. Save a backup in Settings.", studied && Date.now() - bk > 14 * 864e5);
    return;
  }
  const last = +LS.get("clLast", "0");
  const edit = +LS.get("lastEdit", "0");
  const off = !navigator.onLine;
  const dirty = edit > last;
  const ago = (t: number) => {
    const m = Math.round((Date.now() - t) / 6e4);
    return m < 1 ? "just now" : m < 60 ? m + " min ago" : m < 1440 ? Math.round(m / 60) + " h ago" : Math.round(m / 1440) + " d ago";
  };
  const stuck = !last || (dirty && (off || Date.now() - edit > 6e5));
  set(stuck ? "cloud-warn" : "cloud-ok", (off ? "Offline. " : "") + (last ? "Last synced with your account " + ago(last) + "." : "Not synced with your account yet.") + (dirty ? " You have unsaved changes." : ""), stuck);
}
addEventListener("online", updSync);
addEventListener("offline", updSync);
setInterval(updSync, 6e4);
