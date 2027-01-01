/* LearnTW · System back button, info panel */

/* ================= system back button (Android, browser back) ================= */

/* one extra history entry acts as a guard: back pops it, the app steps back one screen and puts the guard back */
const cur_ = () => ["bp", "ls", "quiz", "tn", "sk", "mw", "book", "dk", "imp", "trip", "sta", "ob", "crash", "prac", "home"].find(x => !$(x)!.classList.contains("hid"));
let exitArm = 0;

function toast(t: string, ms?: number) {
  const e = $("toast");
  e.textContent = t;
  e.classList.remove("hid");
  clearTimeout(e._t);
  e._t = setTimeout(() => e.classList.add("hid"), ms || 1800);
}

function guard() {
  try {
    history.pushState({ ltw: 1 }, "");
  }
  catch (e) {
  }
}

async function appBack() {
  if (!$("dlg").classList.contains("hid")) {
    dlgShut?.();
    return true;
  }
  /* Edit card, Change cover, Sign and the sync code: their own Done or Cancel */
  for (const [id, done] of [["cddlg", "cdok"], ["cvdlg", "cvok"], ["tkp", "tkok"], ["sgdlg", "sgno"], ["cdlg", "cdlgo"]] as const) {
    if (!$(id).classList.contains("hid")) {
      $(done).click();
      return true;
    }
  }
  if (lineSheetShut()) {
    return true;
  }
  if (!$("set").classList.contains("hid")) {
    setBack();
    return true;
  }
  if (carMenuShut()) {
    return true;
  }
  if (rideOpen()) {
    closeRide();
    return true;
  }
  if (lnMenuShut(true)) {
    return true;
  }
  if (!$("dmenu").classList.contains("hid")) {
    dmenu(false);
    return true;
  }
  if ($("more").open) {
    $("more").open = false;
    return true;
  }
  if (typeof peeking === "function" && peeking()) {
    closePeek();
    return true;
  }
  switch (cur_()) {
    case "quiz":
      await endRide();
      return true;
    case "bp":
      closePages();
      return true;
    case "ls":
      if (!lsShut()) {
        closeLesson();
      }
      return true;
    case "tn":
      $("tq").click();
      return true;
    case "sk":
      $("skq").click();
      return true;
    case "mw":
      $("mwq").click();
      return true;
    case "book":
      $("bb").click();
      return true;
    case "sta":
      closeAllStats();
      return true;
    case "dk":
      $("db").click();
      return true;
    case "imp":
      $("ib").click();
      return true;
    case "trip": {
      /* ⋯ under a station's ticket, then the line's panel, close first */
      if (stationMenu(false)) {
        return true;
      }
      const x = $("tpan").classList.contains("hid") ? null : $("tpan").querySelector<HTMLElement>(".tp-x");
      if (x) {
        x.click();
      } else {
        void home();
      }
      return true;
    }
    case "prac":
      // a list goes back to the tab, the tab to Home
      void (prView ? prac() : home());
      return true;
    case "crash":
      void home();
      return true;
    case "ob":
      /* a step of the first run goes back one step; its first step leaves the app */
      return obBack();
    case undefined:
      break;
  }
  return false;
}
/* the first run on a computer: Enter is the step's main button (on another button it presses that one, in the try-out's box
   it checks), Escape one step back */
addEventListener("keydown", e => {
  const t = e.target as Element;
  if (cur_() !== "ob" || e.repeat || e.isComposing || e.defaultPrevented || document.querySelector(".dlg:not(.hid),.sheet:not(.hid),.tipl")) {
    return;
  }
  if (e.key === "Enter" && !t.closest?.("button,a,input:not([type=radio])")) {
    e.preventDefault();
    $(obAt()).querySelector<HTMLElement>(".ob-a .btn")?.click();
  } else if (e.key === "Escape" && obAt() !== obPath()[0]) {
    e.preventDefault();
    obBack();
  }
});
/* Escape on a computer goes back from a line's page, All stats, Add a deck, a drill, a session's end and a stamp book opened from a
   line, as the back arrow does, and closes a line's panel on the Trip map. The lesson, the ride and everything that opens over a screen have their own */
addEventListener("keydown", e => {
  if (e.key !== "Escape" || e.isComposing || e.repeat || document.querySelector(".dlg:not(.hid),.sheet:not(.hid),.tipl,#dmenu:not(.hid),#carmn")) {
    return;
  }
  const s = cur_() || "";
  if ((e.target as Element).closest?.("input[type=text],select,textarea") || !(["sta", "dk", "imp", "tn", "sk", "mw"].includes(s) || s === "prac" && !!prView || s === "book" && !$("bb").classList.contains("hid") || s === "trip" && !$("tpan").classList.contains("hid"))) {
    return;
  }
  e.preventDefault();
  void appBack();
}, true);
addEventListener("popstate", async () => {
  if (await appBack()) {
    exitArm = 0;
    guard();
    return;
  }
  if (Date.now() - exitArm < 2000) {
    history.back();
    return;
  }
  exitArm = Date.now();
  toast("Press back again to exit");
  guard();
});
try {
  history.replaceState({ ltw: 0 }, "");
  guard();
}
catch (e) {
}
$("ib").onclick = () => trip();
$("db").onclick = () => lineBack();
/* back to where the session started: Home for Home's ride, else the book */
const backFromSession = () => {
  chain = [];
  if (fromPrac) {
    void prac("", true);
  } else if (fromHome) {
    fromHome = false;
    void home();
  } else if (lsRet) {
    void lsReturn();
  } else {
    void openDeck(deck!.id);
  }
};
/** ×, Escape and a phone's back: asks first, unless nothing is typed or answered yet */
async function endRide() {
  // a review is kept the moment it is answered, and Home goes on from there: nothing to ask
  if (!sess.ask && (total || checked || hinted || ins().some(i => i.value))) {
    // the next word doesn't come up behind the question
    clearTimeout(autoT);
    if (!await uiConfirm("End this session?", "Answers so far are saved.", { ok: "End session", cancel: "Keep going", zi: "止" })) {
      return;
    }
  }
  aud.pause();
  /* the drawing pad stays in the hidden quiz screen otherwise, its quiz still listening until the next card */
  drawStop();
  backFromSession();
  void cloudSync(true);
}
$("quit").onclick = () => void endRide();

/* "More help" before you answer: the rest of the card, with what you are asked for still half blanked out
   (hintStr level 2), and the example with the word hidden. It used to show the whole card, which gave the answer
   away just like "Show answer" did. Counts as a hint. Only what the question doesn't already show is added: repeating
   it pushed the answer box below the screen on an iPhone (B12). */

function showInfo() {
  if (!cur) {
    return;
  }
  const p = $("ip");
  const c = cur.c;
  p.textContent = "";
  const onCard = $("qp").textContent + " " + ($("qx").classList.contains("hid") ? "" : $("qx").textContent);
  const add = (cls: string, t: string | undefined) => {
    if (!t || onCard.includes(t)) {
      return;
    }
    const d = document.createElement("div");
    d.className = cls;
    d.textContent = t;
    p.appendChild(d);
  };
  const asked = cur.intro ? "" : sess.a;
  const val = (f: "h" | "p" | "e") => asked.includes(f) ? hintStr(f, c, 2) : f === "p" ? pyOf(c) : c[f];
  /* skipped when the question already shows the hanzi with pinyin over it */
  if (!$("qp").querySelector("ruby")) {
    const rb = asked.includes("h") || asked.includes("p") ? null : rubyNode(c.h, pyOf(c));
    if (rb) {
      const d = document.createElement("div");
      d.className = "prompt";
      d.appendChild(rb);
      p.appendChild(d);
    } else {
      add("prompt", val("h"));
      add("py", val("p"));
    }
  }
  add("en", val("e"));
  add("ex", exampleFor(c, asked));
  if (!checked && !cur.intro) {
    hinted = true;
  }
  $("hb").classList.add("hid");
  p.classList.remove("hid");
  if (!checked) {
    const t = ins().find(i => !i.disabled);
    if (t) {
      t.focus();
    }
  }
}
