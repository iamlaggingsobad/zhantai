/* LearnTW · The Settings sheet: settings for every book, reachable from every screen */

/* what the settings looked like when the sheet opened, to tell on close whether anything changed */
const setSnap = () => {
  const o: string[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)!;
      if (!/^(cl|gh|lastEdit|nwd|devId|stamps|tips|gread)/.test(k)) {
        o.push(k + "=" + localStorage.getItem(k));
      }
    }
  }
  catch (e) {
  }
  return o.sort().join("\n");
};
let setBefore = "";
let setCloseT = 0;

/* Settings is one sheet of pages: the first page (account, look, goal, sounds, then a row per group) and a page per group.
   openSettings("sync") opens straight at a group's page. */
type SetPage = "main" | "plan" | "py" | "card" | "snd" | "sync" | "code" | "done" | "new" | "help" | "fb" | "guide" | "g1" | "g2" | "g3" | "g4" | "g5" | "g6" | "g7" | "g8" | "req";
let setPg: SetPage = "main";

function setPage(pg: SetPage) {
  if (!document.getElementById("sp-" + pg)) {
    pg = "main";
  }
  const was = setPg;
  setPg = pg;
  document.querySelectorAll<HTMLElement>("#set .spg").forEach(e => e.classList.toggle("hid", e.id !== "sp-" + pg));
  const el = document.getElementById("sp-" + pg)!;
  $("sett").textContent = el.dataset.t || "Settings";
  $("setbk").classList.toggle("hid", pg === "main");
  $("setp").dataset.pg = pg;
  if (pg === "main") {
    paintSumm();
  }
  if (pg === "guide") {
    paintGuide();
  }
  if (pg === "req" && typeof paintReq === "function") {
    paintReq();
    void reqAsk();
  }
  if (/^g\d$/.test(pg)) {
    guideOpened(+pg.slice(1));
  }
  if (pg === "sync" && typeof paintAcct === "function") {
    paintAcct();
  }
  if (pg === "fb" && typeof paintFeedback === "function") {
    void paintFeedback();
  }
  const b = $("set").querySelector(".sh-b");
  if (b) {
    b.scrollTop = 0;
  }
  /* keyboard and screen readers land on the new page: its back button, or the row it came from */
  if (!$("set").classList.contains("hid")) {
    setTimeout(() => {
      const back = pg === "main" && was !== "main" ? document.querySelector<HTMLElement>('#sp-main [data-go="' + (was === "code" || was === "done" ? "sync" : was) + '"]') : null;
      (back || (pg === "main" ? $("setx") : $("setbk"))).focus();
    }, 40);
  }
}

/* one step back: a group page goes to the first page (the sync code pages to Sync and backup); the first page closes */
function setBack() {
  if (setPg === "main") {
    closeSettings();
  } else {
    setPage(setPg === "code" ? "sync" : /^g\d$/.test(setPg) ? "guide" : setPg === "req" ? "sync" : "main");
  }
}

/* the one-line summaries under each group's row on the first page */
function paintSumm() {
  const n = +LS.get("nwcap", "0") || 0;
  $("sum-plan").textContent = (fsrsOn() ? "Smart schedule" : "Simple steps") + " · " + (!$("ln").checked ? "reviews only" : n ? n + " new words a day" : "no limit on new words");
  $("sum-py").textContent = ({ p: "Pinyin", z: "Zhuyin", b: "Pinyin and zhuyin" } as Record<string, string>)[pyMode()] + " · tone colours " + (tcMode() === "off" ? "off" : "on");
  $("sum-card").textContent = ($("pk").checked ? "Pick the hanzi" : "Typing") + ($("sx").checked ? " · example sentence shown" : "");
  $("sum-snd").textContent = "Volume " + $("sfxv").value + "% · tap sounds " + ($("sfxt").checked ? "on" : "off") + " · word audio " + ($("ap").checked ? "on" : "off");
  {
    const n = gdRead().length;
    const t = n >= GD.length ? "All eight read" : n ? n + " of " + GD.length + " read" : "Eight short reads, about a minute each";
    $("sum-guide").textContent = $("sum-guide2").textContent = t;
  }
  $("sum-new").textContent = APP_LABEL;
}

function openSettings(pg?: SetPage) {
  const s = $("set");
  /* the Update ready card sits at the top of Settings on a phone: look for a new version now (main.ts) */
  if (typeof swCheck === "function") {
    swCheck();
  }
  /* reopened while still sliding away: stop the close and open afresh */
  if (s.classList.contains("out")) {
    clearTimeout(setCloseT);
    s.className = "sheet hid";
  }
  if (!s.classList.contains("hid")) {
    if (pg) {
      setPage(pg);
    }
    return;
  }
  clearTimeout(autoT);
  setBefore = setSnap();
  paintSettings();
  setPage(pg || "main");
  s.className = "sheet";
  sfx("sopen");
  document.documentElement.classList.add("noscroll");
  setTimeout(() => (pg && pg !== "main" ? $("setbk") : $("setx")).focus(), 60);
}

function closeSettings() {
  const s = $("set");
  if (s.classList.contains("hid")) {
    return;
  }
  s.classList.add("out");
  sfx("sclose");
  document.documentElement.classList.remove("noscroll");
  setCloseT = setTimeout(async () => {
    s.className = "sheet hid";
    if (setSnap() === setBefore) {
      return;
    }
    /* something changed: redraw the screen underneath in place, without its entrance animations */
    const r = document.documentElement;
    r.classList.add("calm");
    try {
      if (!$("dk").classList.contains("hid") && deck) {
        renderDeck();
      }
      if (!$("home").classList.contains("hid") || !$("trip").classList.contains("hid")) {
        await redraw();
      }
    }
    finally {
      requestAnimationFrame(() => requestAnimationFrame(() => r.classList.remove("calm")));
    }
  }, 230);
}

function paintSettings() {
  const t = LS.get("theme", "") || "system";
  document.querySelectorAll<HTMLInputElement>('#thseg input').forEach(i => i.checked = i.value === t);
  const m = LS.get("motion", "") || "auto";
  document.querySelectorAll<HTMLInputElement>('#mtseg input').forEach(i => i.checked = i.value === m);
  $("sgv").textContent = LS.get("goal", "20");
  paintReading();
  paintAsks();
  paintSched();
  paintAcct();
  paintBackup();
  paintChanges();
  /* Page turn: only where the book pages can be read (book-pages.ts) */
  $("bpflr").classList.toggle("hid", !Object.keys(bpVols()).length);
  /* the preview's strip, chips and yellow can be hidden to see it as the live app looks (preview.ts) */
  $("setpv").classList.toggle("hid", !PREVIEW);
  $("setpv").lastChild!.textContent = pvLook() ? "Hide preview strip" : "Show preview strip";
  $("setv").textContent = (PREVIEW ? "Zhàntái Next · " : "Zhàntái · ") + APP_LABEL + " (" + APP_BUILD + ")";
}
document.querySelectorAll(".setb").forEach(b => b.addEventListener("click", () => openSettings()));
$("setx").onclick = closeSettings;
dragClose($("set"), closeSettings);
$("setbk").onclick = setBack;
document.querySelectorAll<HTMLElement>("#set [data-go]").forEach(b => b.onclick = () => setPage(b.dataset.go as SetPage));
$("setupd").onclick = () => updateApp();
$("setpv").onclick = () => {
  setPvLook(!pvLook());
  paintSettings();
};
$("set").addEventListener("click", e => {
  if ((e.target as Element).id === "set") {
    closeSettings();
  }
});
document.addEventListener("keydown", e => {
  if (e.key === "Escape" && !$("set").classList.contains("hid") && $("dlg").classList.contains("hid")) {
    e.preventDefault();
    setBack();
  }
}, true);
$("set").addEventListener("keydown", e => {
  if (e.key === "Enter") {
    e.stopPropagation();
  }
});
document.querySelectorAll<HTMLInputElement>('#thseg input').forEach(i => i.onchange = () => {
  const v = i.value;
  const r = document.documentElement;
  if (v === "system") {
    delete r.dataset.theme;
    try {
      localStorage.removeItem("theme");
    }
    catch (e) {
    }
  } else {
    r.dataset.theme = v;
    LS.set("theme", v);
  }
  paintTheme();
  if (typeof paintAcct === "function") {
    paintAcct();
  }
});
/* Reduce motion: Auto follows the device's own setting; On drops the map's glide and animated zoom, and turns slides
   and stamps into fades (html.rm) */
document.querySelectorAll<HTMLInputElement>('#mtseg input').forEach(i => i.onchange = () => {
  if (i.value === "auto") {
    try {
      localStorage.removeItem("motion");
    }
    catch (e) {
    }
  } else {
    LS.set("motion", i.value);
  }
  paintMotion();
});
const goalStep = (d: number) => {
  const v = Math.max(5, Math.min(500, (+LS.get("goal", "20") || 20) + d));
  LS.set("goal", String(v));
  $("sgv").textContent = String(v);
};
$("sgm").onclick = () => goalStep(-5);
$("sgp").onclick = () => goalStep(5);

/* Pinyin and tones: spelling (pinyin / zhuyin / both) and tone colours, with a live sample */

function paintReading() {
  document.querySelectorAll<HTMLInputElement>('#pyseg input').forEach(i => i.checked = i.value === pyMode());
  document.querySelectorAll<HTMLInputElement>('#tcseg input').forEach(i => i.checked = i.value === tcMode());
  const k = $("tkey");
  k.textContent = "";
  const r = rubyNode("媽麻馬罵嗎", "mā má mǎ mà ma");
  k.lang = "zh-TW";
  k.append(r || pyNode("mā má mǎ mà ma"));
}
document.querySelectorAll<HTMLInputElement>('#pyseg input,#tcseg input').forEach(i => i.onchange = () => {
  LS.set(i.name, i.value);
  applyReading();
  paintReading();
  if (!$("quiz").classList.contains("hid") && cur) {
    repaintCard();
  }
});
$("rb").addEventListener("change", () => {
  if (!$("set").classList.contains("hid")) {
    paintReading();
  }
});

/* the open card picks up a new spelling straight away once it's answered (tone colours are pure CSS and switch on their own) */

function repaintCard() {
  if (!checked || sess.sent || sess.cl) {
    return;
  }
  const q = $("qp");
  const keep = [...q.classList];
  fillPrompt();
  q.className = keep.join(" ");
  const qx = $("qx");
  if (qx.classList.contains("qex") && cur!.c.x) {
    renderEx(qx, cur!.c, sess.a, false, true);
  }
}

/* Schedule: FSRS or the simple step ladder, and a daily limit on new words across all books (0 = no limit) */

function paintSched() {
  document.querySelectorAll<HTMLInputElement>('#scseg input').forEach(i => i.checked = i.value === LS.get("sched", "fsrs"));
  const r = retPct(LS.get("ret", String(RET_DEF)));
  $("rtv").textContent = r + "%";
  $("rtn").textContent = "You’ll still know about " + r + "% of words when they come back. Lower means fewer reviews but more forgetting.";
  /* only FSRS uses it: the Simple ladder has fixed steps. Dimmed rows can't be changed, so nothing changes unseen. */
  const fs = fsrsOn();
  $("rtm").disabled = !fs || r <= RET_MIN;
  $("rtp").disabled = !fs || r >= RET_MAX;
  $("rtrow").classList.toggle("off", !fs);
  $("rtrow").title = fs ? "" : "Used by the FSRS scheduler only.";
  const n = +LS.get("nwcap", "0") || 0;
  $("nwv").textContent = n ? String(n) : "No limit";
  $("nwrow").title = n ? newCount() + " of " + n + " started today" : "";
  const ln = $("ln").checked;
  $("nwrow").classList.toggle("off", !ln);
  $("nwm").disabled = !ln;
  $("nwp").disabled = !ln;
  $("wr").checked = LS.get("wr", "0") === "1";
  document.querySelectorAll<HTMLInputElement>('#nmseg input').forEach(i => i.checked = i.value === namesMode());
}
document.querySelectorAll<HTMLInputElement>('#nmseg input').forEach(i => i.onchange = () => {
  LS.set("names", i.value);
  /* the book page's counts of new and due words leave skipped names out */
  if (deck && !$("dk").classList.contains("hid")) {
    renderDeck();
  }
});
document.querySelectorAll<HTMLInputElement>('#scseg input').forEach(i => i.onchange = () => {
  LS.set("sched", i.value);
  paintSched();
});
const capStep = (d: number) => {
  const v = Math.max(0, Math.min(200, (+LS.get("nwcap", "0") || 0) + d));
  LS.set("nwcap", String(v));
  paintSched();
};
/* recall target (desired retention): new due dates use it from each word's next answer; words already scheduled keep theirs.
   retT is when it was set, so restoring an older backup doesn't undo a newer choice. */
const retStep = (d: number) => {
  const v = retPct(retPct(LS.get("ret", String(RET_DEF))) + d);
  LS.set("ret", String(v));
  LS.set("retT", String(Date.now()));
  paintSched();
};
$("rtm").onclick = () => retStep(-1);
$("rtp").onclick = () => retStep(1);
$("nwm").onclick = () => capStep(-5);
$("nwp").onclick = () => capStep(5);
$("ln").addEventListener("change", paintSched);
$("fci").checked = LS.get("fci", "0") === "1";
$("fci").onchange = () => LS.set("fci", $("fci").checked ? "1" : "0");
$("wr").checked = LS.get("wr", "0") === "1";
$("wr").onchange = () => LS.set("wr", $("wr").checked ? "1" : "0");
