/* ---------- Change ride: a sheet over the line's page ----------
   For the six books it asks one thing, how long a day; what is asked and where the reviews come from wait under More. A deck
   of your own has no lessons to plan, so there you set the numbers, as before (filbert's pick, 2026-12-30). */

/** what each choice of minutes would take today, in words, and the first stop of the one picked. Only a look: the day's plan
    stays as it is */
async function dayLooks(d: Deck, p: Prog): Promise<{ says: string[]; next: string; begun: boolean }> {
  const nx = nextNew(d, p);
  const lessons = deckGroups(d).some(g => lsHas(g));
  rideMiss = false;
  rideBy = Date.now() + RIDE_WAIT;
  const les = lessons ? await rideLesson(d, p, nx?.g || "") : null;
  const sta = lessons && !rideMiss ? rideStation(d, les) : null;
  const due = (await dueCards()).length;
  const x = dayGet();
  const begun = x.stops.some(dayDone);
  const fresh = !begun && !(await dbAll("log")).some(l => l.n > 0 && l.id < today());
  const one = async (plan: DayPlan) => {
    const some = sta ? [staName(sta.p)]
      : les ? dayStops(les.l, les.g, les.half, les.parts, dayPick(les.pieces, { min: dayLesson(plan, due, fresh), words: Math.max(fresh ? 10 : 0, plan.words), pause: dayPause(plan, due) })).map(s => s.en)
        : [Math.min(OB_TYPE[plan.min], newInRide(d, p))].filter(n => n > 0).map(n => plural(n, "new word"));
    const revs = Math.min(due, les || sta ? plan.revs : rideRev(d.id));
    return [...some, ...(revs ? [plural(revs, "review")] : [])];
  };
  const all = await Promise.all(DAY_PLANS.map(one));
  const kept = begun ? x.stops.find(s => !dayDone(s) && s.g === les?.g)?.en : "";
  const at = DAY_PLANS.findIndex(q => q.min === dayPlanOf(d.id).min);
  return { says: all.map(s => s.join(", ") || "Nothing is due"), next: les || sta ? kept || all[at][0] || "" : "", begun };
}
/** the minutes a day from now on, and the new words a day that go with them where no lesson brings them */
async function daySet(min: number) {
  LS.set("mins", String(min));
  const n = String(OB_TYPE[min]);
  LS.set("nwcap", n);
  LS.set("nn", n);
  for (const d of await dbAll("decks")) {
    LS.set("nn@" + d.id, n);
  }
}

let rdRun = 0;
/** is this deck one of the six books, whose days are planned in minutes? */
const rdBook = () => !!deck && acicc(deck) >= 0;
function paintChange() {
  const book = rdBook();
  const auto = askOn(deck);
  $("rdday").classList.toggle("hid", !book);
  $("rdown").classList.toggle("hid", book);
  $("rdnum").classList.toggle("hid", book);
  $("rdrst").classList.toggle("hid", book);
  if (book) {
    const n = lessonNum(startOf(deck!)) || 1;
    const sp = metroStopAt(acicc(deck!), n);
    $("rdsts").replaceChildren(...zhRuns(`Lesson ${n}${sp?.title ? ", " + sp.title : ""}`));
  }
  $("rdauto").checked = auto;
  $("rdautor").classList.toggle("hid", !book || !ASK4);
  $("rdkind").classList.toggle("hid", auto);
  $("rdms").textContent = auto ? "Question kinds, stations" : "You pick what you type";
  $("rdopt").classList.toggle("hid", book && $("rdmore").getAttribute("aria-expanded") !== "true");
  void paintMins();
}
async function paintMins() {
  const run = ++rdRun;
  const d = deck!;
  const words = +$("n").value + ($("ln").checked ? +$("nn").value : 0);
  const say = (t: string) => departText($("rdgo"), t);
  if (!rdBook()) {
    say(plural(words, "word"));
    return;
  }
  const now = dayPlanOf(d.id).min;
  const draw = (says: string[]) => {
    const had = $("rdmin").contains(document.activeElement);
    $("rdmin").replaceChildren(...DAY_PLANS.map((q, i) => {
      const on = q.min === now;
      const b = lsBtn("mn", "", () => void daySet(q.min).then(() => {
        $("nn").value = LS.get("nn", "10");
        syncSt();
        sfx("pick");
        return paintMins();
      }));
      b.setAttribute("role", "radio");
      b.setAttribute("aria-checked", String(on));
      b.tabIndex = on ? 0 : -1;
      const tick = lsEl("i", "");
      tick.innerHTML = on ? ic("check") : "";
      b.append(lsEl("span", "mn-n", lsEl("b", "", String(q.min)), " min"), lsEl("span", "mn-t", lsEl("b", "", says[i] || "\u00a0"), lsEl("small", "", q.s.split(",")[0])), tick);
      return b;
    }));
    if (had) {
      $("rdmin").querySelector<HTMLElement>("[aria-checked=true]")!.focus();
    }
  };
  draw($("rdmin").childElementCount ? [...$("rdmin").querySelectorAll(".mn-t>b")].map(b => b.textContent) : []);
  const x = await dayLooks(d, prog!);
  if (run !== rdRun || deck !== d) {
    return;
  }
  draw(x.says);
  $("rdnote").textContent = (x.begun ? "Today’s lesson has begun, so its part of the day changes tomorrow." : "It counts from this ride on.") + " No review dates move.";
  // stations picked by hand ride their words; otherwise it is the day's ride
  say(startPicked() || !x.next ? "" : x.next);
}
$("rdmin").onkeydown = e => {
  const by = e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : e.key === "ArrowUp" || e.key === "ArrowLeft" ? -1 : 0;
  const all = [...$("rdmin").querySelectorAll<HTMLElement>(".mn")];
  const at = all.indexOf(document.activeElement as HTMLElement);
  if (by && at >= 0) {
    e.preventDefault();
    all[(at + by + all.length) % all.length].click();
  }
};
$("rdmore").onclick = () => {
  const open = $("rdmore").getAttribute("aria-expanded") !== "true";
  $("rdmore").setAttribute("aria-expanded", String(open));
  paintChange();
  if (open) {
    guideModes();
  }
};
$("rdauto").onchange = () => {
  LS.set("ask4", $("rdauto").checked ? "1" : "0");
  setModeChecks(rideMode(deck!));
  renderDeck();
  paintChange();
};

function openRide() {
  const r = $("ride");
  if (!r.classList.contains("hid") || !deck) {
    return;
  }
  dmenu(false);
  // what was set by hand is seen without opening More
  $("rdmore").setAttribute("aria-expanded", String(startPicked() || !askOn(deck)));
  $("rdmin").replaceChildren();
  $("rdnote").textContent = "";
  paintChange();
  r.className = "sheet ride";
  sfx("sopen");
  document.documentElement.classList.add("noscroll");
  setTimeout(() => $("rdx").focus(), 60);
  guideModes();
}
function closeRide(now?: boolean) {
  const r = $("ride");
  if (r.classList.contains("hid")) {
    return;
  }
  rdRun++;
  document.documentElement.classList.remove("noscroll");
  const end = () => {
    r.className = "sheet ride hid";
    lpPaint();
  };
  if (now) {
    end();
    return;
  }
  r.classList.add("out");
  sfx("sclose");
  setTimeout(() => {
    end();
    $("dcr").focus();
  }, 220);
}
const rideOpen = () => !$("ride").classList.contains("hid");
$("dcr").onclick = () => openRide();
$("rdx").onclick = () => closeRide();
dragClose($("ride"), () => closeRide());
$("ride").addEventListener("click", e => {
  if ((e.target as Element).id === "ride") {
    closeRide();
  }
});
document.addEventListener("keydown", e => {
  if (e.key !== "Escape" || e.defaultPrevented || !$("dlg").classList.contains("hid") || !$("stsh").classList.contains("hid")) {
    return;
  }
  if (rideOpen()) {
    e.preventDefault();
    closeRide();
  } else if (!$("dmenu").classList.contains("hid")) {
    dmenu(false);
    $("dmo").focus();
  }
});
// the numbers, the stations and the kind of answer are on what Depart says
(["nm", "np", "nnm", "nnp", "lqa", "lq1", "lqp", "lqn"] as const).forEach(id => $(id).addEventListener("click", () => void paintMins()));
(["lf", "lt"] as const).forEach(id => $(id).addEventListener("change", () => void paintMins()));
$("rdrst").onclick = () => {
  setModeChecks("h");
  bookSet("mode", "h");
  $("n").value = "20";
  $("nn").value = "10";
  bookSet("n", "20");
  bookSet("nn", "10");
  syncSt();
  if (!$("lrow").classList.contains("hid")) {
    $("lqa").click();
  } else {
    renderDeck();
  }
  paintChange();
  toast("Ride reset: hanzi, 20 words, 10 new");
};
$("rdgo").onclick = async () => {
  const day = rdBook() && !startPicked();
  closeRide(true);
  if (day) {
    const r = await rideNow(deck!);
    if (r.stops[r.at]?.day) {
      // the day's ride, as Home's Depart
      lineRidden(deck!.id);
      ride = r;
      await depart();
      return;
    }
  }
  start();
};
