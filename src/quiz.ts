/* LearnTW · Showing cards and the help button */

function onKey(e: KeyboardEvent) {
  if (e.key === "Enter" && e.ctrlKey) {
    e.preventDefault();
    void play(e.shiftKey ? SLOW : 1);
    return;
  }
  if (e.key === "Enter" && !e.isComposing) {
    e.preventDefault();
    e.stopPropagation();
    const L = ins();
    const k = L.indexOf(e.target as HTMLInputElement);
    if (!checked && k >= 0 && k < L.length - 1) {
      L[k + 1].focus();
      return;
    }
    act();
  }
}

function next() {
  if (checked && cur && !(lastRec && lastRec.undone && lastRec.card === cur)) {
    snapCard();
  }
  drawStop();
  closePeek(true);
  if (!queue.length) {
    clearTimeout(autoT);
    if (sess.pile !== undefined) {
      pileNext();
      return;
    }
    void finishSession({ right, total, missed: missed.slice() });
    return;
  }
  cur = queue.shift()!;
  sess.k = (sess.k || 0) + 1;
  shownAt = performance.now();
  checked = false;
  hinted = false;
  playedShow = false;
  $("quiz").classList.toggle("asks", !!sess.ask);
  if (sess.ask) {
    askCard();
    return;
  }
  {
    const sl = document.querySelector<HTMLElement>("#quiz .slip")!;
    sl.classList.remove("deal");
    void sl.offsetWidth;
    sl.classList.add("deal");
    sfx("deal");
  }
  const a = sess.a;
  const L = [...a];
  const pr = promptOf(a, sess.ao);
  const c = cur.c;
  const nm: Record<string, string> = { h: "hanzi", p: "pinyin", e: "English" };
  const flash = flashNow();
  $("ql").textContent = flash ? (cur.intro ? "New word: flip to meet it" : "Flashcard: recall the " + L.map(f => nm[f]).join(" + ")) : sess.cl ? "Type the missing characters" : cur.intro ? (a === "h" && pickOn() ? "New word: pick it once" : "New word: type it once") : L.length > 1 ? "Type " + L.map(f => nm[f]).join(" + ") : a === "h" ? (pickOn() ? "Pick the hanzi" : "Type the hanzi") : a === "p" ? "Type the pinyin" : "Type the English";
  paintTag();
  const q = $("qp");
  const x = $("qx");
  x.textContent = "";
  if (cur.intro && !flash) {
    const rb = rubyNode(c.h, pyOf(c));
    q.textContent = "";
    q.appendChild(rb || gridNode(c.h));
    q.className = "prompt";
    x.className = "intro";
    const add = (cls: string, t: string | undefined) => {
      if (!t) {
        return;
      }
      const d = document.createElement("div");
      d.className = cls;
      if (cls === "py") {
        setPy(d, t);
      } else {
        d.textContent = t;
      }
      x.appendChild(d);
      return d;
    };
    if (!rb) {
      add("py", pyOf(c));
    }
    const en = add("en", c.e);
    if (en) {
      withPos(en, c);
    }
    /* the example sentence in full, as on the answer card: pinyin over the hanzi, English under it */
    if (c.x && !sess.sent) {
      const ex = document.createElement("div");
      ex.className = "qex";
      ex.lang = "zh-TW";
      renderEx(ex, c, sess.a, false, true);
      x.appendChild(ex);
    }
    {
      const u = (prog!.u || {})[cur.i];
      if (u && u.t) {
        add("ex", "✎ " + u.t);
      }
    }
  } else if (sess.cl) {
    x.className = "hid";
    q.textContent = "";
    const d = document.createElement("div");
    const zs = clozeOf(cur).shown;
    const rbz = rubyNode(zs, c.p);
    if (rbz) {
      d.appendChild(rbz);
    } else {
      d.textContent = zs;
    }
    q.appendChild(d);
    (rbz ? [c.e] : [c.p, c.e]).forEach(t => {
      if (!t) {
        return;
      }
      const e = document.createElement("div");
      if (t === c.p) {
        setPy(e, t);
      } else {
        e.textContent = t;
      }
      e.style.cssText = "font-size:18px;color:var(--mut);margin-top:6px";
      q.appendChild(e);
    });
    q.className = "prompt";
  } else {
    x.className = "hid";
    q.textContent = "";
    /* tested on one field only: show the other two (hanzi, pinyin, English); otherwise show the one prompt field */
    const multi = L.length === 1 && !sess.ao && sess.sb;
    const shown = multi ? ["h", "p", "e"].filter(f => f !== a && c[f as "h" | "p" | "e"]) : [pr];
    if (!multi && pr === "a") {
      q.textContent = "🔊";
      q.className = "prompt";
    } else {
      const rbp = shown.includes("h") && shown.includes("p") ? rubyNode(c.h, pyOf(c)) : null;
      const sh = rbp ? shown.filter(f => f !== "p").map(f => f === "h" ? "hp" : f) : shown;
      sh.forEach((f, i) => {
        const d = document.createElement("div");
        if (f === "hp") {
          d.appendChild(rbp!);
        } else if (f === "h") {
          d.appendChild(gridNode(c.h));
        } else if (f === "p") {
          setPy(d, pyOf(c));
        } else {
          d.textContent = c[f as "h" | "p" | "e"];
        }
        if (i) {
          d.style.cssText = "font-size:20px;color:var(--mut);margin-top:6px";
        }
        q.appendChild(d);
      });
      q.className = "prompt" + (shown[0] === "e" || shown[0] === "p" || sess.sent ? " small" : "");
    }
    if (sess.sx) {
      const ex = exampleFor(c, a);
      if (ex) {
        x.className = "qex";
        renderEx(x, c, a, true, false, !multi);
      }
    }
  }
  $("prow").classList.toggle("hid", !c.a);
  if (c.a && $("ap").checked && !sess.cl && (cur.intro || pr === "a" || !a.includes("p"))) {
    playedShow = true;
    void play();
  }
  clearTimeout(autoT);
  paintMore(!!cur.intro && !flash);
  const inp = flash ? ($("ansbox").textContent = "", [] as HTMLInputElement[]) : buildInputs();
  {
    const fi = inp.find(i => i.type !== "hidden");
    if (fi) {
      fi.focus();
    } else if (document.activeElement) {
      (document.activeElement as HTMLElement).blur();
    }
  }
  paintAsk(pr, flash);
  paintKbTip();
  $("fb").className = "fb hid";
  $("ov").classList.add("hid");
  $("hb").className = "pv c hid";
  $("ip").classList.add("hid");
  help = 0;
  setGo("Check");
  setSkip(!!cur.intro);
  $("skip").classList.toggle("hid", !cur.intro);
  $("knw").classList.toggle("hid", !canKnow());
  paintHelp();
  paintScore();
  paintUndo();
  paintBack();
  flashDock();
  void guideCard();
}

/** new words among the cards still to come: each comes back once to be answered, so the count has them twice */
const introsLeft = () => queue.filter(x => x.intro).length;

/* the card count: this card's number out of the ride's (a missed card comes back, so the ride can grow) */
function paintScore() {
  const k = sess.k || 1;
  const n = k + queue.length + introsLeft() + (cur?.intro ? 1 : 0) + (sess.pile || 0);
  $("left").textContent = k + " / " + n;
  $("left").setAttribute("aria-label", "Card " + k + " of " + n + (total ? ", " + right + " of " + total + " right" : ""));
  $("left").title = total ? right + " of " + total + " right so far" : "";
  carSegs($("qsg"), k, n);
  paintRide();
}

/** the station a session rides to: the furthest lesson among its cards, the same for the whole ride */
function rideTo() {
  const gs = deckGroups(deck!);
  const g = [cur!, ...queue].map(x => x.c.g || "").reduce((a, b) => gs.indexOf(b) > gs.indexOf(a) ? b : a);
  return { g, s: deckStop(deck, g) };
}

/* the ride's header (train.ts): the board names the station, the train outside moves on with each card you are done
   with, and stays where it is after a miss, as that card comes back. The screen takes the book's line colour. A deck
   without stations has its lesson's name on the board. */
let rideNo = 0;
function paintRide() {
  if (!cur || !deck) {
    return;
  }
  // done with this one: answered, and not back in the queue
  const done = checked && !flashNow();
  const left = queue.length + introsLeft() + (done ? 0 : 1 + (cur.intro ? 1 : 0));
  if (!sess.to) {
    sess.to = { ...rideTo(), all: left, no: ++rideNo };
    setLine($("quiz"), deckLines.get(deck.id) ?? lineOf(deck, [deck]));
    carIn("qcar");
  }
  const { g, s, no } = sess.to;
  sess.to.all = Math.max(sess.to.all, left);
  carSet({
    key: "q" + no, to: s?.id || "", from: s ? carFrom(s) : "", line: s?.head, gone: sess.to.all - left, left,
    red: "下一站", big: s?.zh || "", small: s?.en || lessonName(g) || prettyDeck(deck.name), zh: s?.zh || "", en: s?.en || "",
  }, done && lastRec?.r === "ok");
}
$("qmo").onclick = () => {
  const b = document.createElement("button");
  b.type = "button";
  b.innerHTML = '<span><span lang="zh-TW">設定</span><small>Settings</small></span>';
  b.onclick = () => {
    carMenuShut();
    openSettings();
  };
  carMenu($("qmo"), [b]);
};

/* over the answer box: what to type, for what ("Pinyin for 老師"); under it a tip for typing tones, and on a computer
   the keys */
function paintAsk(pr: string, flash: boolean) {
  const L = [...sess.a];
  const c = cur!.c;
  const h = $("qhelp");
  h.classList.toggle("hid", flash);
  $("qtip").textContent = L.includes("p") && !sess.cl ? "Add the tone as a number: ma3 becomes mǎ" : "";
  h.classList.toggle("notip", !$("qtip").textContent);
  const inp = ins().filter(i => i.type !== "hidden");
  if (flash || L.length !== 1 || inp.length !== 1) {
    return;
  }
  const what = sess.cl ? "" : pr === "h" ? c.h : pr === "e" ? c.e : pr === "p" ? c.p : "";
  const l = document.createElement("label");
  l.className = "qask";
  l.htmlFor = inp[0].id = "qin";
  l.textContent = FLD[L[0]] + (what && [...what].length <= 24 ? " for " : "");
  if (what && [...what].length <= 24) {
    const w = document.createElement("span");
    w.lang = pr === "e" ? "en" : "zh-TW";
    w.textContent = what;
    l.append(w);
  }
  inp[0].placeholder = "";
  inp[0].before(l);
}

function finishIntro() {
  queue.splice(Math.min(3, queue.length), 0, { i: cur!.i, c: cur!.c });
  next();
}

/** the new word shown is known already: it leaves the ride */
function knowIt() {
  const { i, c } = cur!;
  const m = sess.mk || sess.a;
  void knowWord(deck!, prog!, m, i).then(n => knowSays(c.h, n)).catch(saveFail);
  sfx("pick");
  // the card before can't be taken back past it
  lastRec = null;
  checked = false;
  next();
}
/** a word of free practice gets no card, so there is nothing to put off */
const canKnow = () => !!cur?.intro && !curLoose();
$("knw").onclick = knowIt;

function introCheck() {
  const g = grade();
  if (g.r === "ok") {
    finishIntro();
    return;
  }
  const f = $("fb");
  /* the same box as a miss in a ride: a title, then what to do */
  f.className = "fb bad";
  f.innerHTML = '<div>Not quite</div><div class="note">Compare with the card above and try again.</div>';
  ins().forEach(i => {
    const v = g.res[i.dataset.f!];
    i.classList.toggle("r-bad", v === "bad");
    i.classList.toggle("r-warn", v === "warn");
  });
  const bad = ins().find(i => g.res[i.dataset.f!] !== "ok");
  if (bad) {
    bad.focus();
  }
}

/* the asked field with most of it blanked out: level 1 keeps the first letter of each word (the first character of
   the hanzi), level 2 ("More help") keeps the first half; a one-character hanzi answer is never shown */
function hintStr(f: string, c: Card, lvl = 1) {
  const keep = (n: number) => lvl > 1 ? Math.max(1, Math.ceil(n / 2)) : 1;
  const shape = (t: string) => t.split(/\s+/).filter(Boolean).map(w => {
    const g = [...w];
    return g.slice(0, keep(g.length)).join("") + "_".repeat(Math.max(0, g.length - keep(g.length)));
  }).join(" ");
  if (f === "h") {
    const g = [...c.h];
    /* a one-character word: its first character is the answer, so the clue is the start of its pinyin instead */
    if (g.length === 1) {
      return lvl > 1 || !c.p ? "＿" : "＿ (" + shape(c.p) + ")";
    }
    return g.slice(0, keep(g.length)).join("") + "＿".repeat(Math.max(0, g.length - keep(g.length)));
  }
  if (f === "p") {
    return shape(c.p);
  }
  return shape(c.e.replace(/\([^)]*\)|\[[^\]]*\]/g, " ").split(/[;/,]| or /)[0] || c.e);
}

/* one help button: hint → full card → give up. The label always says what the next tap does. */
let help = 0;
const helpSteps = () => !cur || cur.intro ? [] : sess.cl ? ["show"] : ["hint", "more", "show"];

function paintHelp() {
  const b = $("hint");
  const st = helpSteps();
  const k = Math.min(help, st.length - 1);
  const nx = st[k];
  b.classList.toggle("hid", !st.length || checked);
  if (!st.length) {
    return;
  }
  const lab = { hint: ["bulb", "Hint", "A clue to the answer." + (curLoose() ? "" : " The word comes back tomorrow.")], more: ["book", "More help", "Shows the full card." + (curLoose() ? "" : " Still comes back tomorrow.")], show: ["eye", "Show answer", "Reveals the answer. Counts as wrong."] }[nx as "hint" | "more" | "show"];
  b.innerHTML = `<span class="hl">${ic(lab[0])}<span>${lab[1]}</span></span>` + (st.length > 1 ? `<span class="dots">${st.map((_, i) => `<i class="${i < help ? "on" : ""}"></i>`).join("")}</span>` : "") + (nx === "show" && st.length > 1 ? "" : "");
  if (nx === "show" && st.length > 1) {
    b.querySelector(".dots")!.outerHTML = '<small>counts as wrong</small>';
  }
  b.classList.toggle("last", nx === "show");
  b.title = lab[2];
  b.setAttribute("aria-label", lab[1] + ". " + lab[2]);
}

function helpTap() {
  if (!cur || checked || cur.intro) {
    return;
  }
  const st = helpSteps();
  const nx = st[Math.min(help, st.length - 1)];
  if (nx === "show") {
    reveal("bad", true, {});
    return;
  }
  if (nx === "hint") {
    useHint();
  } else if (nx === "more") {
    showInfo();
  }
  help++;
  paintHelp();
  const b = $("hint");
  b.classList.remove("bump");
  void b.offsetWidth;
  b.classList.add("bump");
}

function useHint() {
  if (!cur || checked || cur.intro) {
    return;
  }
  hinted = true;
  const L = [...sess.a];
  $("hb").textContent = "Hint: " + L.map(f => (L.length > 1 ? FLD[f] + " " : "") + hintStr(f, cur!.c)).join("   ·   ");
  $("hb").classList.remove("hid");
  const t = ins().find(i => !i.value && i.type !== "hidden");
  if (t) {
    t.focus();
  }
}

/* ================= Back: look at cards you've already answered =================
   Each answered card is kept as a still copy of how it looked when you finished it. Back shows the one before,
   Back again goes further, Return to card brings you to where you were. Looking back changes nothing;
   "Answer it again" on the most recent one is the same as Undo. */
/* node: a still copy of the card as it was answered; s: the session it belongs to */
let hist: { card: Item; s: Sess; node?: HTMLElement; /** a review's question instead (ask.ts) */ q?: AskQ }[] = [];
let peekAt = -1;

function snapCard() {
  if (sess.ask) {
    askSnap();
    return;
  }
  const st = document.querySelector("#quiz .stage");
  if (!st) {
    return;
  }
  const n = st.cloneNode(true) as HTMLElement;
  /* the drawing pad is left out: it's practice, not part of the answer, and its strokes are SVG shapes clipped by
     id (url(#…)). With the ids removed below, the copy would draw them as unclipped blobs. */
  n.querySelectorAll("#more,#ov,#kbtip,#tk,#hb,#prow,#draw,#qhelp,.hid").forEach(e => e.remove());
  n.querySelectorAll("[id]").forEach(e => e.removeAttribute("id"));
  n.querySelectorAll<HTMLInputElement>("input,button,textarea").forEach(e => {
    e.disabled = true;
    e.tabIndex = -1;
  });
  hist.push({ card: cur!, s: sess, node: n });
  if (hist.length > 12) {
    hist.shift();
  }
}
/** a word looked back at that this ride still asks: missed and back in the queue, or on screen now without its answer. The answer
    stays covered, or looking back would give it away */
const peekSoon = (it: Item) => (cur!.i === it.i && !checked) || queue.some(x => x.i === it.i);
/** in place of its answer. The word is named by what doesn't give it away: its meaning where its characters are asked */
function peekCover(c: Card): HTMLElement {
  const name = !sess.a.includes("h") || sess.ask ? lsZhText(c.h) : sess.a.includes("e") ? "This word" : "“" + c.e + "”";
  return lsEl("div", "pk-cov", lsEl("span", "", lsEl("b", "", name, " is still to come in this ride."), " Its answer stays covered until you’ve answered it."));
}
const histNow = () => hist.filter(h => h.s === sess);

function paintBack() {
  const peeking = peekAt >= 0;
  const H = histNow();
  $("bk").classList.toggle("hid", peeking ? peekAt <= 0 : !H.length);
  $("qbk").classList.toggle("hid", !sess.ask || peeking || !H.length);
  /* Next: one card forward, while looking more than one card back */
  $("pnx").classList.toggle("hid", !peeking || peekAt >= H.length - 1);
}

/* The note drawer and the drawing pad move into the Back view, painted for the card shown there, and come back
   when you return. peekWas remembers what the current card had open, to put it back. */
let peekWas: { more: boolean; draw: boolean; writing: boolean } | null = null;

function infoBack() {
  $("ov").after($("draw"), $("more"));
}

function infoTo(p: HTMLElement, card: Item) {
  p.append($("draw"), $("more"));
  drawStop();
  paintMore(true, card);
  drawStart(card.c, "peek");
}

function openPeek(k: number) {
  const H = histNow();
  if (!H.length) {
    return;
  }
  clearTimeout(autoT);
  if (sess.ask) {
    peekAt = Math.max(0, Math.min(k, H.length - 1));
    askLook();
    return;
  }
  if (peekAt < 0) {
    peekWas = { more: !$("more").classList.contains("hid"), draw: !!drawRun && drawRun.mode === "live", writing: !!wrStep };
  }
  peekAt = Math.max(0, Math.min(k, H.length - 1));
  const h = H[peekAt];
  const p = $("peek");
  infoBack();
  p.textContent = "";
  const tag = document.createElement("div");
  tag.className = "pk-tag";
  const back = H.length - peekAt;
  tag.innerHTML = '<span class="zi" lang="zh-TW">回</span>';
  tag.append(back === 1 ? "The card before" : back + " cards back");
  const L = lastRec;
  if (back === 1 && L && !L.undone && L.s === sess && L.card === h.card && !checked) {
    const a = document.createElement("button");
    a.type = "button";
    a.className = "lnk";
    a.textContent = "Answer it again";
    a.onclick = () => {
      closePeek();
      undo().catch(saveFail);
    };
    tag.append(a);
  }
  if (peekSoon(h.card)) {
    p.append(tag, peekCover(h.card.c));
  } else {
    p.append(tag, h.node!);
    infoTo(p, h.card);
  }
  p.classList.remove("hid");
  document.querySelector("#quiz .stage:not(.peek)")!.classList.add("hid");
  p.classList.remove("in");
  void p.offsetWidth;
  p.classList.add("in");
  ["hint", "skip", "go", "undo"].forEach(id => $(id)!.classList.add("peekhid"));
  $("pret").classList.remove("hid");
  paintBack();
  if (document.activeElement) {
    (document.activeElement as HTMLElement).blur();
  }
  sfx("deal");
  scrollTo({ top: 0 });
}

function closePeek(quiet?: boolean) {
  if (peekAt < 0) {
    return;
  }
  peekAt = -1;
  infoBack();
  drawStop();
  if (sess.ask) {
    if (!quiet) {
      askDraw();
      paintBack();
    }
    return;
  }
  $("peek").classList.add("hid");
  $("peek").textContent = "";
  document.querySelector("#quiz .stage:not(.peek)")!.classList.remove("hid");
  ["hint", "skip", "go", "undo"].forEach(id => $(id)!.classList.remove("peekhid"));
  $("pret").classList.add("hid");
  paintBack();
  /* quiet: on the way to the next card, which paints its own */
  const W = peekWas;
  peekWas = null;
  if (!quiet && W) {
    paintMore(W.more);
    if (W.writing) {
      startWrite();
    } else if (W.draw && checked) {
      drawStart(cur!.c);
    }
  }
  if (!quiet) {
    const t = ins().find(i => !i.disabled && i.type !== "hidden");
    if (t) {
      t.focus();
    } else {
      $("go").focus();
    }
  }
}
const peeking = () => peekAt >= 0;
$("qbk").onclick = $("bk").onclick = () => openPeek(peeking() ? peekAt - 1 : histNow().length - 1);
$("pret").onclick = () => closePeek();
$("pnx").onclick = () => {
  if (peeking()) {
    openPeek(peekAt + 1);
  }
};
document.addEventListener("keydown", e => {
  if ($("quiz").classList.contains("hid") || e.ctrlKey || e.metaKey || e.altKey) {
    return;
  }
  if (peeking()) {
    const a = document.activeElement;
    /* typing a note in the drawer while looking back */
    if (a && a.tagName === "TEXTAREA" && e.key !== "Escape") {
      return;
    }
    if (e.key === "Enter" || e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      closePeek();
    } else if (e.key === "b" || e.key === "B" || e.key === "ArrowLeft") {
      e.preventDefault();
      if (peekAt > 0) {
        openPeek(peekAt - 1);
      }
    } else if ((e.key === "n" || e.key === "N" || e.key === "ArrowRight") && peekAt < histNow().length - 1) {
      e.preventDefault();
      openPeek(peekAt + 1);
    }
    return;
  }
  const t = document.activeElement as HTMLInputElement | null;
  if (t && (t.tagName === "TEXTAREA" || (t.tagName === "INPUT" && !t.disabled && t.type === "text"))) {
    return;
  }
  if ((e.key === "b" || e.key === "B") && histNow().length) {
    e.preventDefault();
    openPeek(histNow().length - 1);
  }
}, true);

/* Esc on a computer: end the ride (asks first, like the back button); it closes an open drawer or Back view first */
document.addEventListener("keydown", e => {
  if (e.key !== "Escape" || e.defaultPrevented || $("quiz").classList.contains("hid") || peeking() || !$("set").classList.contains("hid") || !$("dlg").classList.contains("hid")) {
    return;
  }
  e.preventDefault();
  void appBack();
}, true);

/* the card's tag under the instruction: 新 New for a word you haven't met yet (it stays "new" for the rest of this session), and its lesson */

function paintTag() {
  const t = $("qtag");
  t.textContent = "";
  if (!cur) {
    return;
  }
  const c = cur.c;
  if (!sess.newSet || sess.newSet.s !== sess) {
    sess.newSet = new Set();
    sess.newSet.s = sess;
  }
  const r = sess.cl ? null : getRec(prog!, sess.mk || sess.a, cur.i);
  if (!sess.cl && (cur.intro || !r)) {
    sess.newSet.add(cur.i);
  }
  const isNew = sess.newSet.has(cur.i);
  const ln = lessonName(c.g);
  if (isNew) {
    const n = document.createElement("span");
    n.className = "qnew";
    n.innerHTML = '<span class="zi" lang="zh-TW" aria-hidden="true">新</span>New word';
    t.append(n);
  }
  if (ln) {
    const l = document.createElement("span");
    l.className = "qles";
    l.textContent = ln;
    t.append(l);
  }
  t.classList.toggle("hid", !t.childNodes.length);
}

/* ================= Flashcards =================
   A flashcard shows the front (what you'd be prompted with), you recall the rest, then flip.
   In a Flashcards session you rate yourself: Again (missed), Hard (with effort, back tomorrow), Good, Easy.
   With "Introduce as a flashcard" on, a new word's intro card is a flashcard you flip; you type it later in the session. */
const fcIntroOn = () => LS.get("fci", "0") === "1";
const flashNow = () => !!(cur && sess && !sess.cl && !sess.sent && !sess.ask && (sess.fc || (cur.intro && fcIntroOn())));

function flashDock() {
  const on = flashNow();
  const rate = on && checked && !cur!.intro;
  ["hint", "skip"].forEach(id => $(id)!.classList.toggle("fchid", on));
  ["go", "bk"].forEach(id => $(id)!.classList.toggle("fchid", rate));
  $("fcr").classList.toggle("hid", !rate);
  if (on && !checked) {
    $("go").innerHTML = "<span>Show answer</span>" + ic("eye");
  } else if (on && cur!.intro) {
    $("go").innerHTML = "<span>Got it</span>" + ic("check");
  }
  if (rate) {
    ["1", "2", "3", "4"].forEach(g => {
      $("fcr").querySelector('[data-g="' + g + '"] small')!.textContent = fcIvl(+g);
    });
  }
}

function flashAct() {
  if (!checked) {
    return flip();
  }
  if (cur!.intro) {
    return finishIntro();
  }
  return rate(3);
}

function flip() {
  if (!flashNow() || checked) {
    return;
  }
  checked = true;
  const c = cur!.c;
  fillPrompt(true);
  const x = $("qx");
  if (c.x) {
    x.className = "qex";
    renderEx(x, c, sess.a, false, true);
    x.classList.remove("fillin");
    void x.offsetWidth;
    x.classList.add("fillin");
  } else {
    x.className = "hid";
  }
  {
    const u = (prog!.u || {})[cur!.i];
    if (u && u.t) {
      const n = document.createElement("div");
      n.className = "note";
      n.textContent = "✎ " + u.t;
      x.appendChild(n);
      x.classList.remove("hid");
    }
  }
  const s = document.querySelector<HTMLElement>("#quiz .slip")!;
  s.classList.remove("flip");
  void s.offsetWidth;
  s.classList.add("flip");
  sfx("fback");
  if (c.a && $("ap").checked && !playedShow) {
    playedShow = true;
    void play();
  }
  paintMore(true);
  flashDock();
  $("prow").classList.toggle("hid", !c.a);
  if (!cur!.intro) {
    drawStart(c);
  }
  const f = cur!.intro ? $("go") : $("fcr").querySelector<HTMLElement>(".g3");
  if (f) {
    f.focus({ preventScroll: true });
  }
}
const fmtDays = (d: number) => d < 1 ? "now" : d < 30 ? d + "d" : d < 365 ? Math.round(d / 30) + "mo" : (Math.round(d / 36.5) / 10) + "y";

function fcIvl(g: number) {
  if (g === 1) {
    return "again";
  }
  if (curLoose()) {
    // only practice: it gets no date
    return "";
  }
  const R = getRec(prog!, sess.mk || sess.a, cur!.i) || { b: 0, s: 0 } as Partial<Rec>;
  if (g === 2) {
    return "1d";
  }
  const now = Date.now();
  if (fsrsOn()) {
    const st = FSRS.next(R.S && R.L === R.t ? { S: R.S, D: R.D!, L: R.L! } : FSRS.from(R, now), g, now);
    return fmtDays(FSRS.ivl(st.S));
  }
  return fmtDays(INT[Math.min((R.b || 0) + (g === 4 ? 2 : 1), INT.length - 1)]);
}

function rate(g: number) {
  if (!flashNow() || !checked || cur!.intro) {
    return;
  }
  const ok = g > 1;
  const hint = g === 2;
  // nothing was typed: a tone missed on the card before isn't this one's
  toneMiss = false;
  answered(ok ? "ok" : "bad", hint, { done: true, easy: g === 4 });
  sfx(ok ? "right" : "wrong", 0);
  buzz(ok ? 10 : [20, 40, 20]);
  $("fcr").classList.add("hid");
  next();
}
$("fcr").addEventListener("click", e => {
  const b = (e.target as Element).closest<HTMLElement>("button[data-g]");
  if (b) {
    rate(+b.dataset.g!);
  }
});
document.addEventListener("keydown", e => {
  if ($("quiz").classList.contains("hid") || !flashNow() || peeking() || e.ctrlKey || e.metaKey || e.altKey) {
    return;
  }
  const t = document.activeElement as HTMLInputElement | null;
  if (t && (t.tagName === "TEXTAREA" || (t.tagName === "INPUT" && t.type === "text"))) {
    return;
  }
  if (!$("set").classList.contains("hid") || !$("dlg").classList.contains("hid")) {
    return;
  }
  if (e.key === " " || e.key === "Enter") {
    e.preventDefault();
    e.stopPropagation();
    flashAct();
    return;
  }
  if (checked && !cur!.intro && /^[1-4]$/.test(e.key)) {
    e.preventDefault();
    e.stopPropagation();
    rate(+e.key);
  }
}, true);
