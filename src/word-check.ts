/* ---------- Twelve words to find where to start (filbert's pick, 2027-01-02) ----------
   For someone who learned Chinese another way, in setting up. Each word comes from the lesson that would tell the most: the
   middle of what is still likely after the answers so far. What comes out is a guess (tried on made-up learners: half land
   within two lessons, one with patchy knowledge within five), so it is said as one and can be changed.
   data/check-words.json: five plain words of every lesson (scripts/deck-meta.mjs). Nothing of this is kept. */

const CK_N = 12;
/** how sharply knowing falls off around one's level, in lessons; how often a word far below it is known, and a guess is right */
const CK_SLOPE = 2.5;
const CK_TOP = .9;
const CK_LUCK = .08;
type CkWord = [h: string, e: string];
/** every lesson of the six books in order, with its book and number */
let ckAll: { li: number; n: number; ws: CkWord[] }[] = [];
/** how likely each lesson is the first one not known; all.length: none is */
let ckP: number[] = [];
let ckAt = 0;
let ckOk = 0;
let ckQ: { k: number; w: CkWord } | null = null;
/** the lesson it came to */
let ckRes: { li: number; n: number; ok: number } | null = null;
const ckUsed = new Set<string>();

function ckStart() {
  ckAt = ckOk = 0;
  ckP = [];
  ckQ = ckRes = null;
  ckUsed.clear();
}
async function ckLoad() {
  const x = await (await fetch("data/check-words.json")).json() as Record<string, CkWord[][]>;
  ckAll = METRO_BOOKS.flatMap((_, li) => (x["B" + (li + 1)] || []).map((ws, i) => ({ li, n: i + 1, ws })));
}
const ckMid = () => {
  let c = 0;
  return Math.max(0, ckP.findIndex(p => (c += p) >= .5));
};
/** how likely a word of lesson k is answered right by someone whose first unknown lesson is x */
function ckRight(x: number, k: number) {
  const knows = CK_LUCK + (CK_TOP - CK_LUCK) / (1 + Math.exp((k - x) / CK_SLOPE));
  return knows + (1 - knows) * CK_LUCK;
}
function ckNext() {
  const at = Math.min(ckAll.length - 1, ckMid());
  // the nearest lesson with a word not asked yet
  const k = ckAll.map((_, i) => i).sort((a, b) => Math.abs(a - at) - Math.abs(b - at)).find(i => ckAll[i].ws.some(w => !ckUsed.has(w[0])))!;
  const w = lsMix(ckAll[k].ws.filter(x => !ckUsed.has(x[0])))[0];
  ckUsed.add(w[0]);
  ckQ = { k, w };
}
/** the step as it stands: called whenever it is shown */
function ckDraw() {
  $("obck").querySelector(".ob-top small")!.textContent = `Question ${Math.min(ckAt + 1, CK_N)} of ${CK_N}`;
  if (!ckAll.length) {
    $("obckm").textContent = "Getting the words…";
    $("obckn").disabled = true;
    ckLoad().then(() => {
      $("obckm").textContent = "";
      $("obckn").disabled = false;
      if (obAt() === "obck") {
        ckDraw();
      }
    }, () => {
      $("obckm").textContent = "Couldn’t get the words. Check the connection, or press Skip to pick a lesson yourself.";
    });
    return;
  }
  if (!ckP.length || ckAt >= CK_N) {
    // the first time, or back from the result: from the start
    ckStart();
    ckP = Array.from({ length: ckAll.length + 1 }, () => 1 / (ckAll.length + 1));
    ckNext();
    $("obck").querySelector(".ob-top small")!.textContent = `Question 1 of ${CK_N}`;
  }
  const { k, w } = ckQ!;
  $("obckp").style.width = 100 * ckAt / CK_N + "%";
  $("obckw").textContent = w[0];
  // wrong ones from the lessons around it, so they don't give it away; none that shares a word with the right one
  const parts = (e: string) => e.split(/[^a-z]+/).filter(x => x.length > 3);
  const near = lsMix(ckAll.slice(Math.max(0, k - 5), k + 6).flatMap(x => x.ws)).filter(x => x[0] !== w[0] && x[1] !== w[1] && !parts(x[1]).some(p => parts(w[1]).includes(p)));
  const es = lsMix([w[1], ...[...new Set(near.map(x => x[1]))].sort((a, b) => +b.startsWith("to ") * (w[1].startsWith("to ") ? 1 : -1) - +a.startsWith("to ") * (w[1].startsWith("to ") ? 1 : -1)).slice(0, 3)]);
  $("obcko").replaceChildren(...es.map(e => lsBtn("ls-op", e, () => ckSaid(e === w[1]))));
}
function ckSaid(ok: boolean) {
  const { k } = ckQ!;
  ckP = ckP.map((p, x) => p * (ok ? ckRight(x, k) : 1 - ckRight(x, k)));
  const all = ckP.reduce((a, p) => a + p, 0);
  ckP = ckP.map(p => p / all);
  ckOk += +ok;
  ckAt++;
  sfx("pick");
  if (ckAt < CK_N) {
    ckNext();
    ckDraw();
    $("obckt").focus({ preventScroll: true });
    return;
  }
  const { li, n } = ckAll[Math.min(ckAll.length - 1, ckMid())];
  ckRes = { li, n, ok: ckOk };
  obStep("obrs");
}
/** what it came to */
function ckEnd() {
  const { li, n, ok } = ckRes!;
  obHand = false;
  obLine = li;
  obFrom = n;
  obSet.add("line").add("from");
  setLine($("ob"), li);
  obCount();
  $("obrsp").textContent = `You knew ${ok} of ${CK_N} words. This is a rough guess, so change it if the first lesson feels wrong.`;
  const sp = metroStopAt(li, n)!;
  const t = lsEl("span", "");
  t.innerHTML = stopTag(sp);
  $("obrsl").replaceChildren(t, lsEl("span", "", lsZhText(sp.title || sp.zh, "b"), lsEl("small", "", `Book ${li + 1}, Lesson ${n}`)));
  $("obrse").textContent = n > 1 ? startSays(n) : li ? "The books before it stay open." : startSays(n);
  $("obrsn").textContent = "Start at Lesson " + n;
}
$("obckn").onclick = () => ckSaid(false);
