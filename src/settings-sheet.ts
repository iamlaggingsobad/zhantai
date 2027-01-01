/* LearnTW · The Settings sheet: settings for every book, reachable from every screen */

/* what the settings looked like when the sheet opened, to tell on close whether anything changed */
const setSnap = () => {
  const o: string[] = [];
  try {
    for (const k of lsOwnKeys()) {
      if (!/^(cl|gh|rs|ac|own$|lastEdit|nwd|devId|stamps|tips|gread)/.test(k)) {
        o.push(k + "=" + LS.get(k, ""));
      }
    }
  }
  catch (e) {
  }
  return o.sort().join("\n");
};
let setBefore = "";
let setCloseT = 0;

/* Settings is one sheet of pages: the first page (the account, then groups of rows) and a page per row that needs one.
   openSettings("sync") opens straight at a page; "new" is the list of changes on About and updates.
   A phone shows one page at a time. A computer shows the first page as a list with the page picked beside it, so there is
   no first page on its own: it starts on Study plan, and only a page inside a page has a way back. */
type SetPage = "main" | "plan" | "py" | "card" | "acc" | "tone" | "win" | "snd" | "sync" | "code" | "done" | "reset" | "add" | "new" | "help" | "fb" | "guide" | "g1" | "g2" | "g3" | "g4" | "g5" | "g6" | "g7" | "g8" | "req";
let setPg: SetPage = "main";
const setWide = matchMedia("(min-width:1024px)");
/** where a page's way back goes */
const setUp = (pg: SetPage): SetPage => /^g\d$/.test(pg) ? "guide" : pg === "code" && acAdding ? "add" : pg === "code" || pg === "done" || pg === "reset" || pg === "add" ? "sync" : pg === "fb" ? fbFrom() : "main";
/** the row on the first page that a page belongs to */
const setRowOf = (pg: SetPage): string => pg === "code" ? "sync" : pg === "fb" ? (fbHelp() ? "hm" : "fb") : setUp(pg) === "main" ? pg : setUp(pg);
/** how far down the first page was left, on a phone: coming back lands there */
let setTop = 0;

function setPage(pg: SetPage) {
  if (pg === "new") {
    pg = "help";
  }
  if (!document.getElementById("sp-" + pg)) {
    pg = "main";
  }
  const wide = setWide.matches;
  if (wide && pg === "main") {
    pg = "plan";
  }
  const was = setPg;
  const b = $("set").querySelector(".sh-b")!;
  if (was === "main") {
    setTop = b.scrollTop;
  }
  setPg = pg;
  document.querySelectorAll<HTMLElement>("#set .spg").forEach(e => e.classList.toggle("hid", e.id !== "sp-" + pg && !(wide && e.id === "sp-main")));
  const el = document.getElementById("sp-" + pg)!;
  $("sett").textContent = el.dataset.t || "Settings";
  const top = pg === "main" || (wide && setUp(pg) === "main");
  $("setbk").classList.toggle("hid", top);
  $("setp").dataset.pg = pg;
  document.querySelectorAll<HTMLElement>("#sp-main [data-go]").forEach(e => {
    if (wide && e.dataset.go === setRowOf(pg)) {
      e.setAttribute("aria-current", "page");
    } else {
      e.removeAttribute("aria-current");
    }
  });
  if (pg === "main" || wide) {
    paintSumm();
  }
  if (pg === "acc") {
    accentPage();
  }
  if (pg === "tone") {
    tonesPage();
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
    void rsPaintRows();
  }
  if (pg === "reset") {
    paintReset();
  }
  /* the way in for another account: its own page, and the sync code page opened from it */
  acAdding = pg === "add" || (pg === "code" && acAdding);
  if (pg === "add") {
    paintAdd();
  }
  if (pg === "code") {
    paintCodePage();
  }
  if (pg === "fb" && typeof paintFeedback === "function") {
    void paintFeedback();
  }
  b.scrollTop = pg === "main" ? setTop : 0;
  el.scrollTop = 0;
  /* keyboard and screen readers land on the new page: its back button, or the row it came from. On a computer the focus
     stays on the list's row */
  if (!$("set").classList.contains("hid") && !(wide && top)) {
    setTimeout(() => {
      const back = pg === "main" && was !== "main" ? document.querySelector<HTMLElement>('#sp-main [data-go="' + setRowOf(was) + '"]') : null;
      (back || (pg === "main" ? $("setx") : $("setbk"))).focus({ preventScroll: true });
    }, 40);
  }
}

/* one step back: a page goes to the first page, a page inside one to that one; the first page closes, and so does any page
   beside the list on a computer */
function setBack() {
  const up = setUp(setPg);
  if (setPg === "main" || (up === "main" && setWide.matches)) {
    closeSettings();
  } else {
    setPage(up);
  }
}
/* the window passes the line between the two while Settings is open */
setWide.addEventListener("change", () => {
  if (!$("set").classList.contains("hid")) {
    setPage(setPg);
  }
});

/* the one-line summaries under each group's row on the first page */
function paintSumm() {
  const n = +LS.get("nwcap", "0") || 0;
  $("sum-plan").textContent = (!$("ln").checked ? "Reviews only" : n ? plural(n, "new word") + " a day" : "No limit on new words") + " · " + (fsrsOn() ? "Smart" : "Simple");
  $("sum-py").textContent = ({ p: "Pinyin", z: "Zhuyin", b: "Pinyin and zhuyin" } as Record<string, string>)[pyMode()] + ($("rb").checked ? " · above the hanzi" : "");
  const ask = document.querySelector<HTMLInputElement>("#rkseg input:checked");
  $("sum-card").textContent = (ask ? ask.nextElementSibling!.textContent : "Set for each book") + ($("pk").checked ? " · pick the hanzi" : $("sx").checked ? " · example sentence shown" : " · no example sentence");
  $("sum-acc").textContent = accentName();
  $("sum-tone").textContent = tcMode() === "off" ? "Off" : tonesName();
  $("sum-win").textContent = !carOn() ? "Off" : (({ en }) => en[0].toUpperCase() + en.slice(1))(carPicked() || { en: "Taipei’s time and weather" });
  $("sum-snd").textContent = "Volume " + $("sfxv").value + "% · word audio " + ($("ap").checked ? "on" : "off");
  $("sum-id").innerHTML = escRuns(CARDS[cardNow()].zh + " " + CARDS[cardNow()].en);
  $("sum-cv").innerHTML = escRuns(COVERS[coverNow()].zh + " " + COVERS[coverNow()].en);
  $("sum-tk").textContent = ticketName(ticketNow());
  const r = gdRead().length;
  $("sum-guide").textContent = r >= GD.length ? "All eight read" : r ? r + " of " + GD.length + " read" : "Eight short reads, about a minute each";
  $("sum-new").textContent = APP_LABEL + " · what’s new";
  if (typeof reqSt === "function") {
    $("sum-req").textContent = bpAny() ? "Lessons and book pages are open" : ({ none: "Ask to open lessons and book pages", open: "Request sent", approved: "Approved", declined: "Not approved this time" })[reqSt()];
  }
}
/* on a computer the list is beside the page: a change there shows in its row at once */
for (const ev of ["change", "click"]) {
  $("set").addEventListener(ev, () => {
    if (setWide.matches && !$("set").classList.contains("hid")) {
      paintSumm();
    }
  });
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
  setPg = "main";
  setTop = 0;
  setPage(pg || "main");
  s.className = "sheet";
  // only now: a hidden sheet can't be scrolled, and comes back where it was
  s.querySelectorAll(".sh-b,.spg").forEach(e => e.scrollTop = 0);
  sfx("sopen");
  document.documentElement.classList.add("noscroll");
  setTimeout(() => ($("setbk").classList.contains("hid") ? $("setx") : $("setbk")).focus(), 60);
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
  paintWindow();
  paintReading();
  paintAsks();
  paintSched();
  paintAcct();
  paintBackup();
  paintChanges();
  /* Full access: where there are accounts. Page turn: only where the book pages can be read (book-pages.ts) */
  $("reqrow").classList.toggle("hid", !clOn());
  $("bpflr").classList.toggle("hid", !Object.keys(bpVols()).length);
  const none = $("reqrow").classList.contains("hid") && $("bpflr").classList.contains("hid");
  $("bkgh").classList.toggle("hid", none);
  $("bkgr").classList.toggle("hid", none);
  /* the preview's strip, chips and yellow can be hidden to see it as the live app looks (preview.ts) */
  $("setpvr").classList.toggle("hid", !PREVIEW);
  $("setpv").checked = pvLook();
  const test = PREVIEW || !!document.getElementById("setsbx");
  $("tsgh").classList.toggle("hid", !test);
  $("tsgr").classList.toggle("hid", !test);
  $("setv").textContent = (PREVIEW ? "Zhàntái Next · " : "Zhàntái · ") + APP_LABEL + " (" + APP_BUILD + ")";
}
document.querySelectorAll(".setb").forEach(b => b.addEventListener("click", () => openSettings()));
$("setx").onclick = closeSettings;
dragClose($("set"), closeSettings);
$("setbk").onclick = setBack;
document.querySelectorAll<HTMLElement>("#set [data-go]").forEach(b => b.onclick = () => setPage(b.dataset.go as SetPage));
$("setupd").onclick = () => updateApp();
$("setpv").onchange = () => setPvLook($("setpv").checked);
/* signed out, it goes to sign-in first */
$("reqrow").onclick = () => reqOpen();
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
    LS.del("theme");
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
   and stamps into fades (html.rm); Off keeps everything moving whatever the device says */
document.querySelectorAll<HTMLInputElement>('#mtseg input').forEach(i => i.onchange = () => {
  if (i.value === "auto") {
    LS.del("motion");
  } else {
    LS.set("motion", i.value);
  }
  paintMotion();
});

/* Train window: on or off, and the hour and weather outside (train-light.ts); Auto is Taipei's own */
function paintWindow() {
  $("wnon").checked = carOn();
  for (const e of [$("wnsh"), $("wnsc"), $("wnsn")]) {
    e.classList.toggle("hid", !carOn());
  }
  for (const [seg, k] of [["wntseg", "winT"], ["wnwseg", "winW"]]) {
    document.querySelectorAll<HTMLInputElement>("#" + seg + " input").forEach(i => {
      i.checked = i.value === LS.get(k, "");
      i.onchange = () => {
        if (i.value) {
          LS.set(k, i.value);
        } else {
          LS.del(k);
        }
        void carPaint();
        paintSumm();
      };
    });
  }
}
$("wnon").onchange = () => {
  carWindow($("wnon").checked);
  paintWindow();
  paintSumm();
};

/* Pinyin and zhuyin: the spelling, with a live sample. What the tones colour is on Tone colours */

function paintReading() {
  document.querySelectorAll<HTMLInputElement>('#pyseg input').forEach(i => i.checked = i.value === pyMode());
  document.querySelectorAll<HTMLInputElement>('#tcseg input').forEach(i => i.checked = i.value === tcMode());
  $("sum-zy").textContent = zySays();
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
$("zyrow").onclick = () => {
  closeSettings();
  void openZhuyin();
};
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
