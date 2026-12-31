/* ---------- All stats 統計: a page behind the flame, and the words missed most ----------
   Three things worth knowing, each with what to do about it: how much, which skill is weakest, which words won't stick
   (filbert's pick, 2026-12-30). The flame counts days in a row; there is no daily goal beside the minutes picked. */

/** the last seven days as minutes, an estimate: a review has its real time, a lesson's answer counts what one takes (DAY_MIN) */
interface SaDay { k: string; at: Date; min: number }
/** a skill: its questions in the last 30 days, and how many were right first try */
interface SaSkill { k: AskK; zh: string; en: string; what: string; later: string; n: number; ok: number }
/** a word missed again and again, with its place */
type SaWord = DueCard;

const SA_SKILLS: [k: AskK, log: string, zh: string, en: string, what: string, later: string][] = [
  ["m", "e", "閱讀", "Reading", "what it means", "Starts with your first reviews"],
  ["l", "l", "聽力", "Listening", "what you hear", "Starts about day 4"],
  ["p", "p", "拼音", "Pinyin", "with its tones", "Starts about two weeks in"],
  ["w", "h", "寫字", "Writing", "the characters", "Starts about seven weeks in"],
];
/** an answer longer than this was a break, not thinking */
const SA_MS = 60000;
/** fewer answers than this say nothing about a skill */
const SA_FEW = 10;

function saDays(L: Record<string, LogDay>, revs: Rev[], from: number, n: number): SaDay[] {
  const ms: Record<string, number> = {};
  const count: Record<string, number> = {};
  for (const r of revs) {
    const k = new Date(r.t).toLocaleDateString("sv");
    ms[k] = (ms[k] || 0) + Math.min(SA_MS, r.ms ?? 8000);
    count[k] = (count[k] || 0) + 1;
  }
  return Array.from({ length: n }, (_, i) => {
    const at = new Date(addDays(from, i));
    const k = dkey(at.getFullYear(), at.getMonth(), at.getDate());
    const all = L[k]?.n || 0;
    const min = (ms[k] || 0) / 60000 + Math.max(0, all - (count[k] || 0)) * DAY_MIN.q;
    return { k, at, min: all ? Math.max(1, Math.round(min)) : 0 };
  });
}
function saSkills(revs: Rev[]): SaSkill[] {
  return SA_SKILLS.map(([k, log, zh, en, what, later]) => {
    const mine = revs.filter(r => r.mode.includes(log));
    return { k, zh, en, what, later, n: mine.length, ok: mine.filter(r => r.g > 2).length };
  });
}
/** the words missed twice or more in these decks, on the schedule they are on, the most missed first */
const saWords = (ds: [Deck, Prog][]): SaWord[] => ds.flatMap(([d, p]) => {
  const m = rideMode(d);
  return d.cards.flatMap((c, i) => {
    const r = getRec(p, m, i);
    return r && r.w > 1 ? [{ did: d.id, i, c, r }] : [];
  });
}).sort((a, b) => b.r.w - a.r.w);
/** missed so often that it rests a few days (record, answer.ts) */
const saRests = (r: Rec) => r.w % LEECH === 0 && r.d > Date.now() && dayDiff(r.t || 0, r.d) === 3;
const saTones = (r: Rec) => (r.tw || 0) * 2 >= r.w;
const saTime = (m: number) => m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`;

let saFrom = "home";
async function openAllStats() {
  const from = cur_() || "home";
  if (from !== "sta") {
    saFrom = from;
  }
  await metQ;
  const L = await logs();
  const since = addDays(sod(), -29);
  const revs = (await tx("revs", "readonly", o => o.index("t").getAll(IDBKeyRange.lowerBound(since)) as IDBRequest<Rev[]>)).filter(r => !r.x && /^[hpel]{1,3}$/.test(r.mode));
  const ds = await Promise.all((await dbAll("decks")).map(async (d): Promise<[Deck, Prog]> => {
    const p = await progNow(d.id) || { id: d.id, c: {} };
    askLearn(p);
    return [d, p];
  }));
  $("stad").replaceChildren(lsEl("b", "", String(streak(L))), streak(L) === 1 ? " day" : " days");
  $("stag").replaceChildren(saWeek(L, revs), saSkillBox(L, saSkills(revs), ds), saTricky(ds));
  show_("sta", from === "sta");
  $("stab").focus({ preventScroll: true });
}
function closeAllStats() {
  show_(saFrom, true);
}

const saBox = (cls: string, h: string, ...kids: (Node | string)[]) => lsEl("section", cls, lsEl("h2", "", h), ...kids);
function saWeek(L: Record<string, LogDay>, revs: Rev[]): HTMLElement {
  const first = Object.keys(L).filter(k => (L[k].n || 0) > 0).sort()[0];
  const old = first ? Math.max(0, dayNo(today()) - dayNo(first)) : 0;
  const n = Math.max(3, Math.min(7, old + 1));
  const days = saDays(L, revs, addDays(sod(), 1 - n), n);
  const sum = days.reduce((a, d) => a + d.min, 0);
  const on = days.filter(d => d.min).length;
  const plan = dayPlanOf(LS.get("lastDeck", "")).min;
  const top = Math.max(plan * 1.3, ...days.map(d => d.min * 1.15));
  const bars = lsEl("div", "sa-c", ...days.map(d => {
    const now = d.k === today();
    const em = lsEl("em", "", d.min ? String(d.min) : "–");
    const bar = lsEl("i", "");
    em.style.bottom = bar.style.height = 100 * d.min / top + "%";
    return lsEl("div", "sa-d" + (now ? " now" : ""), lsEl("span", "sa-p", em, bar), lsZhText("日一二三四五六"[d.at.getDay()], "b"), lsEl("small", "", now ? "Today" : d.at.toLocaleDateString("en", { weekday: "short" })));
  }));
  bars.setAttribute("role", "img");
  bars.setAttribute("aria-label", "Minutes a day: " + days.map(d => `${d.at.toLocaleDateString("en", { weekday: "short" })} ${d.min}`).join(", "));
  const line = lsEl("span", "sa-l", lsEl("small", "", String(plan)));
  line.setAttribute("aria-hidden", "true");
  line.style.setProperty("--at", String(plan / top));
  // a day missed that the streak goes over (streakTo): said, so a free day is seen as one
  const S = dayNos(L);
  const t = dayNo(today());
  const off = [1, 2, 3, 4, 5, 6].find(i => i < n && !S.has(t - i) && streak(L) > [...Array(i).keys()].filter(j => S.has(t - j)).length);
  return saBox("sa-w", n < 7 ? "Your first days" : "Last 7 days", lsEl("p", "sa-n", lsEl("b", "", "About " + saTime(sum)), " on " + plural(on, "day")), lsEl("div", "sa-ch", bars, line),
    lsEl("p", "sa-s", `The line is your ${plan} minutes.` + (off ? ` ${new Date(addDays(sod(), -off)).toLocaleDateString("en", { weekday: "long" })} was a free day, so your streak goes on.` : "")));
}
function saSkillBox(L: Record<string, LogDay>, sk: SaSkill[], ds: [Deck, Prog][]): HTMLElement {
  const asked = sk.filter(s => s.n >= SA_FEW);
  const low = asked.length > 1 ? asked.reduce((a, s) => s.ok / s.n < a.ok / a.n ? s : a) : null;
  const young = Object.keys(L).filter(k => (L[k].n || 0) > 0).length < 50;
  return saBox("sa-k", "Each skill", lsEl("p", "sa-s", "Right first try, last 30 days"), ...sk.map(s => {
    const p = s.n ? Math.round(100 * s.ok / s.n) : 0;
    const row = lsEl("div", "sa-sk" + (s.n ? "" : " z"), lsEl("div", "sa-kr", lsEl("span", "sa-kt", lsEl("b", "", lsZhText(s.zh), " " + s.en), lsEl("small", "", s.n ? `${s.what}, ${plural(s.n, "answer")}` : young ? s.later : "Not asked in this time")), s.n ? lsEl("span", "sa-kp", p + "%") : ""));
    if (s.n) {
      const i = lsEl("i", "");
      i.style.width = p + "%";
      const bar = lsEl("div", "sa-kb", i);
      bar.setAttribute("aria-hidden", "true");
      row.append(bar);
    }
    if (s === low && p < 100) {
      const [w, tw] = ds.reduce(([a, b], [d, q]) => Object.values((q.m || {})[rideMode(d)] || {}).reduce(([x, y], r) => [x + (r.w || 0), y + (r.tw || 0)], [a, b]), [0, 0]);
      const tone = (s.k === "p" || s.k === "l") && tw * 2 > w;
      const say = lsEl("div", "sa-kd", lsEl("span", "", "Your weakest" + (tone ? ": most misses were the tones." : " right now.")));
      if (s.k === "p" || s.k === "l") {
        say.append(lsBtn("btn2", "Tone drill", () => void saDrill()));
      }
      row.append(say);
    }
    return row;
  }));
}
/** the tone drill, on the book ridden last */
async function saDrill() {
  const ds = await dbAll("decks");
  const d = ds.find(x => x.id === LS.get("lastDeck", "")) || ds[0];
  await openDeck(d.id);
  tnStart();
}
const saTile = ({ c, did }: SaWord) => {
  const b = lsBtn("ls-tile", "", () => void askPlay(c, 1, did));
  b.append(wordB(c.h, "span"));
  b.lang = "zh-TW";
  b.setAttribute("aria-label", "Hear " + c.h);
  return b;
};
function saTricky(ds: [Deck, Prog][]): HTMLElement {
  const w = saWords(ds);
  if (!w.length) {
    return saBox("sa-t", "Trickiest words", lsEl("p", "sa-s", "Words you miss twice show up here."));
  }
  return saBox("sa-t", "Trickiest words", lsEl("div", "ls-tiles", ...w.slice(0, 4).map(saTile), lsBtn("ls-tx-b", w.length > 4 ? "All " + w.length : "See " + (w.length > 1 ? "them" : "it"), () => openTrickiest(w, 0))));
}

/* ---------- the words missed most: from All stats (every book), or from a line's ⋯ menu ---------- */
const TRK_MAX = 60;
let trkFrom: HTMLElement | null = null;
function openTrickiest(all: SaWord[], li: number, only = false) {
  const tones = all.filter(x => saTones(x.r));
  const w = (only ? tones : all).slice(0, TRK_MAX);
  const go = w.filter(x => !saRests(x.r));
  const pick = (t: string, on: boolean, f: () => void) => {
    const b = lsBtn("", t, f);
    b.setAttribute("aria-pressed", String(on));
    return b;
  };
  const filter = lsEl("div", "trk-f", pick("All " + all.length, !only, () => openTrickiest(all, li)), pick("Mostly tones " + tones.length, only, () => openTrickiest(all, li, true)));
  filter.setAttribute("role", "group");
  filter.setAttribute("aria-label", "Show");
  $("dw").replaceChildren(...(all.length ? [...(tones.length && tones.length < all.length ? [filter] : []), ...w.map(({ c, r, did }) => {
    const n = lsEl("em", "", lsEl("b", "", r.w + "×"), lsEl("small", "", saRests(r) ? "rests to " + new Date(r.d).toLocaleDateString("en", { month: "short", day: "numeric" }) : r.tw ? r.tw + " for tones" : "missed"));
    return lsEl("div", "ls-mr trk-r", wordB(c.h), lsEl("span", "", pyNode(pyMain(pyOf(c))), lsEl("small", "", c.e)), n, askSnd(c, "ls-snd", did));
  })] : [lsEl("div", "trk-0", lsEl("b", "", "None yet"), lsEl("p", "", "Words you miss twice show up here, with their sound."))]));
  $("trkg").classList.toggle("hid", !go.length);
  $("trkgo").textContent = "Practise " + plural(go.length, "word");
  $("trkgo").onclick = () => void saPractise(go);
  if ($("trk").classList.contains("hid")) {
    trkFrom = document.activeElement as HTMLElement | null;
    setLine($("trk"), li);
    sheetOpen($("trk"), $("trkx"));
  }
}
const closeTrickiest = () => sheetShut($("trk"), trkFrom?.isConnected ? trkFrom : $("dmo"));
/** a ride of these words, book after book, whether or not they are due. It isn't today's reviews */
async function saPractise(ws: SaWord[]) {
  $("trk").classList.add("hid");
  document.documentElement.classList.remove("noscroll");
  ride = null;
  pile = ws;
  pileSum = { right: 0, total: 0, missed: [] };
  pileOwn = true;
  chain = [...new Set(ws.map(x => x.did))];
  await runChain();
}

$("gset").onclick = () => void openAllStats();
$("stab").onclick = () => closeAllStats();
$("trkx").onclick = () => closeTrickiest();
modalKeys($("trk"), () => closeTrickiest());
dragClose($("trk"), () => closeTrickiest());
