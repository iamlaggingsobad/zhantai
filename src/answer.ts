/* LearnTW · Recording answers and showing the result */

/* was: when an answer is changed afterwards ("Mark correct", a poor handwriting step), its review-log record, which is
   then updated instead of a second one being added. lm: the kind of question for the review log, when it isn't the
   schedule's own (ask.ts). know: not an answer but "I know this word" (knowWord), on this deck. Returns the review-log record. */
async function record(i: number, m: string, ok: boolean, fix: boolean, hint: boolean, easy?: boolean, was?: Rev | null | void, lm = m, know?: { d: Deck; p: Prog }): Promise<Rev | null> {
  const now = Date.now();
  const g = ok ? (hint ? 2 : easy ? 4 : 3) : 1;
  LS.set("lastEdit", String(now));
  const d = know?.d || deck!;
  const p = know?.p || prog!;
  const R = MP(p, m);
  const leg = m.length === 1 && p.c && p.c[i];
  const isNew = !R[i] && !leg;
  const c = R[i] || (R[i] = leg ? { ...leg } : { b: 0, d: 0, s: 0, r: 0, w: 0 });
  if (isNew && !fix && !know) {
    newCount(1);
  }
  const t0 = c.t || 0;
  /* FSRS keeps its own memory model next to the step counter b (b still decides learning / reviewing / mastered) */
  let ivl = 0;
  let st0: FsrsState | null = null;
  const fs = fsrsOn();
  if (fs) {
    st0 = c.S && c.L === c.t ? { S: c.S, D: c.D!, L: c.L! } : FSRS.from(c, now);
    const st = FSRS.next(st0, g, now);
    c.S = +st.S.toFixed(3);
    c.D = +st.D.toFixed(3);
    c.L = now;
    ivl = FSRS.ivl(st.S);
  }
  c.s++;
  c.t = now;
  if (ok && hint) {
    c.d = addDays(sod(), 1);
  } else if (ok) {
    c.r++;
    c.b = Math.min(c.b + (easy ? 2 : 1), INT.length - 1);
    const days = ivl || INT[c.b];
    const j = days >= 4 ? 1 + (Math.random() * .2 - .1) : 1;
    c.d = addDays(sod(), Math.round(days * j));
  } else {
    c.w++;
    if (toneMiss) {
      c.tw = (c.tw || 0) + 1;
    }
    c.b = c.b >= 3 ? c.b - 2 : 0;
    c.d = now;
    if (c.w % LEECH === 0) {
      c.d = addDays(sod(), 3);
    }
  }
  await dbKeep("prog", p);
  if (!know) {
    await logBump(today(), fix ? 0 : 1, ok && !hint ? 1 : 0);
  }
  return revLog(d, p, i, lm, g, c, now, t0, fs ? st0 : null, fs, fix, was);
}
/** "I know this word", on a word shown as new: its schedule starts as after an easy answer, so it is checked once in about two weeks.
    It is no answer: not one of the day's, nor one of its new words. Returns in how many days it comes back */
async function knowWord(d: Deck, p: Prog, m: string, i: number): Promise<number> {
  await record(i, m, true, true, false, true, null, m, { d, p });
  return Math.max(1, dayDiff(sod(), getRec(p, m, i)!.d));
}
const knowSays = (w: string, days: number) => toast(`${w} comes back in ${plural(days, "day")}, to check`, 2600);

/* the answer's record in the review log (db.js). A changed answer keeps its id and time, and counts one more edit. */

async function revLog(d: Deck, p: Prog, i: number, m: string, g: number, c: Rec, now: number, t0: number, st0: FsrsState | null, fs: boolean, fix: boolean, was: Rev | null | void | undefined) {
  const k = d.id === p.id && d.cards[i];
  if (!k) {
    return null;
  }
  const rv: Rev = { id: was ? was.id : newId(), deck: deckKey(d), card: kk(k), mode: m, t: was ? was.t : now, g, v: was ? (was.v || 0) + 1 : 0, el: was ? was.el : (t0 ? Math.max(0, now - t0) : 0), iv: Math.max(0, dayDiff(sod(), c.d)), q: 1 };
  if (was && was.ms != null) {
    rv.ms = was.ms;
  } else if (!fix && cur && cur.i === i && shownAt) {
    rv.ms = Math.min(REV_MS_MAX, Math.max(0, Math.round(performance.now() - shownAt)));
  }
  if (st0) {
    rv.S0 = +st0.S.toFixed(3);
    rv.D0 = +st0.D.toFixed(3);
  }
  if (fs) {
    rv.S = c.S;
    rv.D = c.D;
  }
  if (was && was.sy != null) {
    rv.sy = was.sy;
  }
  await revPut(rv);
  return rv;
}

/* new words started today, across every book (for the daily limit) */

function newCount(add?: number) {
  /* d the day, n new words started on it */
  let o = {} as { d: string; n: number };
  try {
    o = JSON.parse(LS.get("nwd", "{}")) || {};
  }
  catch (e) {
  }
  if (o.d !== today()) {
    o = { d: today(), n: 0 };
  }
  if (add) {
    o.n = Math.max(0, o.n + add);
    LS.set("nwd", JSON.stringify(o));
  }
  return o.n;
}
/* today's limit on new words: the one set in Settings plus any extra asked for on Home (0: no limit) */
function newCap() {
  const c = +LS.get("nwcap", "0") || 0;
  if (!c) {
    return 0;
  }
  const [d, x] = LS.get("nwx", "").split("|");
  return c + (d === today() ? +x || 0 : 0);
}

/** new words left today in a book, of the fresh ones it still has, at the pace picked: the daily limit, or with none set
    the new words a ride brings, less the ones started today. "No limit" is no pace: it once said every word of the book */
function newLeft(id: string, fresh: number) {
  if (LS.get("ln", "1") !== "1") {
    return 0;
  }
  const pace = newCap() || +LS.get("nn@" + id, LS.get("nn", "10")) || 10;
  return Math.min(fresh, Math.max(0, pace - newCount()));
}

/** is the card on screen a word not learned yet, in practice of any words? It gets no card, so no next review */
const curLoose = () => !!sess.free && !!cur && !getRec(prog!, sess.mk || sess.a, cur.i);

/** keeps an answer to the card on screen: its record and the day's log (its first answer of the ride only), the ride's score, and a
    missed card's place three cards on. done: it can't be marked correct afterwards; easy: a flashcard's own; lm: record(); again: what
    it is asked when it comes back (ask.ts) */
function answered(r: Res, hint: boolean, o: { done?: boolean; easy?: boolean; lm?: string; again?: AskK } = {}) {
  const ok = r === "ok";
  const m = sess.mk || sess.a;
  const { i, c } = cur!;
  const loose = curLoose();
  if (sess.free) {
    freeHad.add(deck!.id + "|" + m + "|" + i);
  }
  lastRec = { card: cur!, loose, first: false, done: !!o.done, prev: null, m, lm: o.lm, p: null, r, h: hint, s: sess, ins: null };
  if (!seen.has(i)) {
    seen.add(i);
    total++;
    if (ok && !hint) {
      right++;
    } else {
      missed.push({ i, c, tn: toneMiss });
    }
    dayAns(i, ok && !hint);
    lastRec.first = true;
    lastRec.prev = JSON.stringify(getRec(prog!, m, i));
    lastRec.p = sess.cl ? Promise.resolve() : loose ? logBump(today(), 1, ok && !hint ? 1 : 0).then(() => LS.set("lastEdit", String(Date.now()))).catch(saveFail) : record(i, m, ok, false, hint, o.easy, null, o.lm).catch(saveFail);
  }
  if (!ok) {
    const it: Item = { i, c, ...(o.again ? { k: o.again } : {}) };
    queue.splice(Math.min(3, queue.length), 0, it);
    lastRec.ins = it;
  }
}
/** missed so often, with the answer just kept, that it rests (record): how often. 0: not now */
function leechNow() {
  const w = lastRec?.first && !sess.cl && lastRec.r !== "ok" ? (getRec(prog!, lastRec.m, lastRec.card.i) || {} as Partial<Rec>).w || 0 : 0;
  return w % LEECH ? 0 : w;
}

function reveal(r: Res, skip: boolean, res: Record<string, Res>) {
  checked = true;
  res = res || {};
  if (skip) {
    litHit = "";
  }
  const qx = $("qx");
  const inQx = qx.classList.contains("qex") && !!cur!.c.x;
  if (inQx) {
    renderEx(qx, cur!.c, sess.a, false, true);
    qx.classList.remove("fillin");
    void qx.offsetWidth;
    qx.classList.add("fillin");
  }
  fillPrompt();
  /* "More help" showed the card half blanked out; the filled prompt now shows all of it */
  $("ip").classList.add("hid");
  ins().forEach(i => {
    i.disabled = true;
    if (res[i.dataset.f!]) {
      i.classList.add("r-" + res[i.dataset.f!]);
    }
  });
  const f = $("fb");
  const c = cur!.c;
  const L = [...sess.a];
  f.className = "fb " + (r === "ok" ? "ok" : r === "warn" ? "warn" : "bad");
  f.textContent = "";
  /* the stamp goes in once the title is first (the title is styled as the first child); none for "tones missing" */
  if (r !== "warn") {
    const back = seen.has(cur!.i);
    queueMicrotask(() => inkOn(f, r === "ok", back));
  }
  const hd = document.createElement("div");
  if (r === "ok" && litHit && L.includes("e")) {
    const n = document.createElement("div");
    n.className = "note";
    n.style.marginTop = "2px";
    n.textContent = "That’s the literal meaning. It’s used to mean: " + litHit;
    queueMicrotask(() => hd.after(n));
  }
  hd.textContent = r === "ok" ? (hinted ? curLoose() ? "Correct, with a hint." : "Correct, with a hint. It will come back tomorrow." : "Correct!") : r === "warn" ? "Letters right, tones missing. Check them:" : skip ? "Answer:" : "Not quite. Answer:";
  f.appendChild(hd);
  const pi = ins().find(i => i.dataset.f === "p");
  toneMiss = false;
  if (pi && r === "bad") {
    const x = pin(pi.value);
    const y = pin(c.p);
    if (x.L === y.L && x.T !== y.T) {
      toneMiss = true;
    }
  }
  if (L.length === 1) {
    const m = L[0];
    const b = document.createElement("b");
    const rb = m !== "e" ? rubyNode(c.h, pyOf(c)) : null;
    if (rb) {
      b.appendChild(rb);
    } else if (!c.p) {
      b.textContent = m === "e" ? c.e : c.h;
    } else if (m === "p") {
      b.append(pyNode(pyOf(c)), "  ·  " + c.h);
    } else {
      b.append(m === "h" ? c.h + "  " : c.e + "  ·  ", pyNode(pyOf(c)));
    }
    f.appendChild(b);
  } else {
    const rb = c.h && c.p ? rubyNode(c.h, pyOf(c)) : null;
    ["h", "p", "e"].forEach(k => {
      if (!c[k as "h" | "p" | "e"]) {
        return;
      }
      if (rb && (k === "h" || k === "p")) {
        if (k === "h") {
          const mk = ["h", "p"].filter(z => L.includes(z) && res[z]).map(z => (res[z] === "ok" ? "✓ " : res[z] === "warn" ? "~ " : "✗ ") + FLD[z]).join("    ");
          if (mk) {
            const m2 = document.createElement("div");
            m2.className = "rbm";
            m2.textContent = mk;
            f.appendChild(m2);
          }
          const d = document.createElement("div");
          d.className = "al";
          d.appendChild(rb);
          f.appendChild(d);
        }
        return;
      }
      const d = document.createElement("div");
      d.className = "al" + (L.includes(k) ? "" : " dim");
      const mk = L.includes(k) && res[k] ? (res[k] === "ok" ? "✓ " : res[k] === "warn" ? "~ " : "✗ ") : "";
      d.textContent = mk + FLD[k] + ": ";
      if (k === "p") {
        d.append(pyNode(pyOf(c)));
      } else {
        d.append(c[k as "h" | "e"]);
      }
      f.appendChild(d);
    });
  }
  if (!skip && r !== "ok" && !toneHelp(f)) {
    diffBlock(f, res);
  }
  document.querySelectorAll<HTMLButtonElement>("#ansbox .pick button").forEach(b => {
    b.disabled = true;
    if (b.dataset.v === c.h) {
      b.classList.add("ok");
    } else if (b.classList.contains("on")) {
      b.classList.add("bad");
    }
  });
  if (c.x && !inQx) {
    const n = document.createElement("div");
    n.className = "note";
    n.textContent = c.x;
    f.appendChild(n);
  }
  {
    const un = (prog!.u || {})[cur!.i];
    if (un && un.t) {
      const n2 = document.createElement("div");
      n2.className = "note";
      n2.textContent = "✎ " + un.t;
      f.appendChild(n2);
    }
  }
  answered(r, hinted);
  {
    const w = leechNow();
    if (w) {
      const t = document.createElement("div");
      t.className = "note";
      t.textContent = "Leech: you’ve missed this card " + w + "×, so it’s paused for 3 days. Try a mnemonic and add it to the card’s notes.";
      f.appendChild(t);
    }
  }
  $("ov").classList.toggle("hid", r === "ok");
  $("hint").classList.add("hid");
  if (c.a && $("ap").checked && !playedShow) {
    void play();
  }
  paintUndo();
  paintBack();
  {
    const q = $("qp");
    if (q.classList.contains("filled")) {
      f.querySelectorAll(":scope>b,:scope>.al,:scope>.rbm").forEach(e => e.remove());
      f.classList.add("slim");
      const on = toneMiss ? toneOn() : "";
      hd.textContent = r === "ok" ? (hinted ? "Right, with a hint" : "Right") : r === "warn" ? "Almost: add the tones" : skip ? "Here’s the answer" : toneMiss ? "Almost: check the tone" + (on ? " on " + on : "s") : "Not quite";
      if (r === "ok") {
        hd.after(nextNote());
      } else {
        /* the answer in one line: the card above shows it all too */
        const an = document.createElement("div");
        an.className = "fans";
        const b = document.createElement("b");
        L.forEach((k, i) => {
          if (i) {
            b.append("  ·  ");
          }
          if (k === "p") {
            b.append(pyNode(pyOf(c)));
          } else {
            b.append(sess.cl && k === "h" ? clozeOf(cur!).ans : c[k as "h" | "e"]);
          }
        });
        b.lang = L.includes("e") ? "" : "zh-TW";
        an.append("Answer ", b);
        hd.after(an);
      }
      q.classList.remove("ask-h", "ask-p", "ask-e", "r-ok", "r-bad", "r-warn");
      [...sess.a].forEach(k => q.classList.add("ask-" + k));
      q.classList.add("r-" + (skip ? "bad" : r));
    }
  }
  $("kbtip").classList.add("hid");
  $("qhelp").classList.add("hid");
  setGo("Next word");
  $("skip").classList.add("hid");
  paintScore();
  paintMore(true);
  /* a miss: bring the answer and its help into view (on a laptop screen they can sit under the fold) */
  if (r !== "ok") {
    requestAnimationFrame(() => $("fb").scrollIntoView({ block: "nearest", behavior: lessMotion() ? "auto" : "smooth" }));
  }
  sfx(r === "ok" ? "right" : r === "warn" ? "almost" : "wrong", r === "ok" ? .3 : 0);
  const writing = startWrite();
  /* "Draw after the answer": not with the new-word writing step, which already has you draw it */
  const drawing = !writing && drawStart(c);
  if (r === "ok") {
    buzz(12);
    if ($("aa").checked && !writing && !drawing) {
      const me = cur;
      clearTimeout(autoT);
      autoT = setTimeout(() => {
        if (checked && cur === me && !$("quiz").classList.contains("hid")) {
          next();
        }
      }, 1400);
    }
    void guideRight();
  }
}

/* after a right answer: when the card comes back ("Next review in 4 days"), filled in once the answer is saved */
function nextNote() {
  const n = document.createElement("div");
  n.className = "note nxr";
  const L = lastRec;
  if (curLoose()) {
    return n;
  }
  if (hinted) {
    n.textContent = "Back tomorrow";
    return n;
  }
  if (sess.cl || !L || !L.first || !L.p) {
    return n;
  }
  const me = cur;
  void L.p.then(() => {
    const R = getRec(prog!, L.m, me!.i);
    if (cur === me && checked && R && R.d) {
      n.textContent = "Next review " + dueIn(R.d);
    }
  });
  return n;
}
function dueIn(d: number) {
  // by the calendar: the start of tomorrow is "tomorrow" in the afternoon too
  const days = dayDiff(Date.now(), d);
  return days < 1 ? "later today" : days === 1 ? "tomorrow" : "in " + days + " days";
}

async function override() {
  const L = lastRec;
  if (!L || L.done) {
    return;
  }
  L.done = true;
  const k = queue.findIndex(x => x.i === L.card.i);
  if (k >= 0) {
    queue.splice(k, 1);
  }
  missed = missed.filter(x => x.i !== L.card.i);
  if (L.first && L.loose) {
    await L.p;
    right++;
    await logBump(today(), 0, 1, true);
  } else if (L.first && !sess.cl) {
    const was = await L.p;
    const R = MP(prog!, L.m);
    if (L.prev && L.prev !== "null") {
      R[L.card.i] = JSON.parse(L.prev);
    } else {
      delete R[L.card.i];
    }
    right++;
    dayAns(L.card.i, false, -1);
    dayAns(L.card.i, true);
    L.p = record(L.card.i, L.m, true, true, false, false, was, L.lm);
    await L.p;
  }
  const fb = $("fb");
  fb.className = "fb ok";
  fb.textContent = "Marked correct.";
  const b = document.createElement("b");
  b.textContent = L.card.c.h + (L.card.c.p ? "  (" + L.card.c.p + ")" : "") + "  " + L.card.c.e;
  fb.appendChild(b);
  inkOn(fb, true);
  L.r = "ok";
  L.h = false;
  L.ins = null;
  $("ov").classList.add("hid");
  paintScore();
}

/* undo the last answer: put its record, the day's log and the session score back, and show the card again.
   Works while the answer is on screen and on the next card, until that one is answered. */

async function undo() {
  const L = lastRec;
  if (!L || L.undone || L.s !== sess || $("quiz").classList.contains("hid")) {
    return;
  }
  L.undone = L.done = true;
  clearTimeout(autoT);
  if (L.ins) {
    const k = queue.indexOf(L.ins);
    if (k >= 0) {
      queue.splice(k, 1);
    }
  }
  if (L.first) {
    seen.delete(L.card.i);
    dayAns(L.card.i, L.r === "ok" && !L.h, -1);
    total = Math.max(0, total - 1);
    if (L.r === "ok" && !L.h) {
      right = Math.max(0, right - 1);
    } else {
      const k = missed.map(x => x.i).lastIndexOf(L.card.i);
      if (k >= 0) {
        missed.splice(k, 1);
      }
    }
    if (L.loose) {
      await L.p;
      await logBump(today(), -1, L.r === "ok" && !L.h ? -1 : 0, true);
      LS.set("lastEdit", String(Date.now()));
    } else if (!sess.cl) {
      const rv = await L.p;
      const R = MP(prog!, L.m);
      if (L.prev && L.prev !== "null") {
        R[L.card.i] = JSON.parse(L.prev);
      } else {
        delete R[L.card.i];
        newCount(-1);
      }
      await logBump(today(), -1, L.r === "ok" && !L.h ? -1 : 0, true);
      await revUndo(rv && rv.id);
      LS.set("lastEdit", String(Date.now()));
      await dbKeep("prog", prog!);
    }
  }
  hist = hist.filter(h => h.card !== L.card);
  if (!checked && cur && cur !== L.card) {
    queue.unshift(cur);
  }
  queue.unshift(L.card);
  toast("Answer undone");
  next();
}

function paintUndo() {
  const L = lastRec;
  $("undo").classList.toggle("hid", !(L && !L.undone && L.s === sess));
}
$("undo").onclick = () => {
  undo().catch(saveFail);
};
document.addEventListener("keydown", e => {
  if (!checked || $("quiz").classList.contains("hid") || e.defaultPrevented) {
    return;
  }
  const t = document.activeElement as HTMLInputElement | null;
  if (t && (t.tagName === "TEXTAREA" || (t.tagName === "INPUT" && !t.disabled && t.type === "text"))) {
    return;
  }
  if ((e.key === "u" || e.key === "U") && !e.ctrlKey && !e.metaKey || (e.key === "z" && (e.ctrlKey || e.metaKey))) {
    e.preventDefault();
    undo().catch(saveFail);
  }
});
$("ov").onclick = () => {
  override().catch(saveFail);
  $("go").focus();
};
const act = () => {
  if (flashNow()) {
    return flashAct();
  }
  if (checked) {
    return next();
  }
  /* a tap meant for "Next word" can land just after the auto-advance: don't grade the new card's empty box */
  const E = ins();
  if (performance.now() - shownAt < 700 && E.length && E.every(i => !i.value.trim())) {
    E[0].focus();
    return;
  }
  if (cur!.intro) {
    return introCheck();
  }
  const L = ins();
  if (L.length > 1 && L.some(i => !i.value.trim())) {
    L.find(i => !i.value.trim())!.focus();
    return;
  }
  const g = grade();
  reveal(g.r, false, g.res);
};
$("new").onclick = () => {
  if (!OWN_DECKS) {
    return;
  }
  $("msg").textContent = "";
  $("map").classList.add("hid");
  $("impk").classList.remove("hid");
  $("imdone").classList.add("hid");
  $("imp").removeAttribute("style");
  $("file").value = "";
  zipRef = null;
  media = {};
  lastFile = null;
  void ghListDecks();
  paintFreeLine();
  show_("imp");
};
