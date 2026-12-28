/* LearnTW · End-of-session screen */

/* ================= end of a session ================= */
let missed: Item[] = [];

/** how a session went. kind: "tone" or "mw" for the drills (picked from choices, not typed) */
interface SessionResult {
  right: number;
  total: number;
  missed?: Item[];
  kind?: "tone" | "mw";
  title?: string;
}

/* the stamp moment: the stamp comes down onto the ticket, lands (sound, a buzz, the ticket gives a little), then the
   滿分 seal on a perfect ride. Reduced motion: the stamps fade in, nothing moves. Times in seconds from the screen
   opening; HIT is when the stamp touches the paper (40% into the press animation). */
const FIN = { at: .25, hit: .25, seal: .62 };

/** the words of this ride that come back tomorrow (their next review falls on tomorrow) */
function backTomorrow(): Card[] {
  if (!deck || !prog) {
    return [];
  }
  const m = sess.mk || sess.a;
  const out: Card[] = [];
  for (const i of seen) {
    const r = typeof i === "number" ? getRec(prog, m, i) : null;
    if (r && dueTomorrow(r.d) && deck.cards[i]) {
      out.push(deck.cards[i]);
    }
  }
  return out;
}

async function finishSession(o: SessionResult) {
  show_("done");
  const tot = o.total || 0;
  /* the tone and measure word drills pick from choices: no "Practise again" (that types the words), no 滿分 seal */
  const drill = o.kind === "tone" || o.kind === "mw";
  const r = tot ? o.right / tot : 1;
  const perfect = !drill && tot >= 5 && o.right === tot;
  if (tot >= 10 && o.right === tot && !drill) {
    award("perfect");
  }
  if (o.kind === "tone" && tot && o.right === tot) {
    award("tone");
  }
  /* which station: the lesson of the ride's last card; arrived when its lesson stamp is new this ride */
  const d = deck;
  const g = (!drill && cur && cur.c.g) || "";
  const num = lessonNum(g);
  const li = d ? (deckLines.get(d.id) ?? lineOf(d, [d])) : 0;
  setLine($("done"), li);
  /* a perfect ride on a station: its stamp in the Stamps tab carries the 滿分 seal */
  if (perfect && d && g) {
    award("M:" + d.name + ":" + g);
  }
  /* the last stop of Home's ride: its lesson part is done, so the lesson may be too */
  const rode = !!ride?.on && fromHome;
  const then = rode ? rideThen() : undefined;
  const nw = rode && !then && !chain.length ? await rideDone() : await checkStamps();
  const lid = d && g ? "L:" + d.name + ":" + g : "";
  /* a long lesson over two stops: its first half has a stamp of its own */
  const half = nw.some(x => x.id === lid) ? undefined : nw.find(x => x.plan?.half === 1 && x.g === g);
  const arrived = !!lid && (!!half || nw.some(x => x.id === lid));
  const ls = d && prog ? lineStamps(d, prog) : [];
  const sp = drill ? null : half ? stampStop(d, half) : deckStop(d, g);
  const here = ls.find(x => x.g === g && (!sp || !x.code || x.code === sp.code));
  const stn = (g && lessonName(g, d)) || (d ? prettyDeck(d.name) : "");
  /* the station on the map (an ACICC book): the ticket gets the line strip, the code tag and the station's name */
  /* the heading and the ticket */
  const h = $("dm");
  h.textContent = "";
  const zh = document.createElement("span");
  zh.lang = "zh-TW";
  zh.className = "zh";
  const big = arrived ? "到站" : r >= .9 ? "優" : r >= .7 ? "好" : "加油";
  zh.textContent = big;
  h.append(zh, " " + (arrived ? "You made it" : drill ? (o.title || "Drill done") : r >= .9 ? "Excellent" : r >= .7 ? "Good work" : "Keep going"));
  /* the 3-word ride at the end of setting up: a warmer word, and one way on, to Home and its tour */
  const first = !!sess.first && !drill;
  if (first && !arrived) {
    h.replaceChildren(zhSpan("好的開始"), " A good start");
    (h.firstChild as HTMLElement).className = "zh";
  }
  $("dsub").textContent = first && !arrived ? "Your first " + plural(tot, "word") + ", and a stamp for today." : drill ? (tot ? o.right + " of " + tot + " right first try" : "")
    : arrived ? (perfect ? "Every word right. Ticket stamped, plus the 滿分 seal." : "Your ticket got its stamp.")
    : perfect ? "Every word right: the 滿分 seal." : "Ride done. " + (num ? "Keep riding to stamp " + (sp ? sp.zh : stn) + "." : "");
  $("dtix").classList.toggle("met", !!sp);
  const lnb = $("dln");
  lnb.textContent = "";
  if (sp) {
    const l = OB_LINES[li];
    lnb.innerHTML = '<b lang="zh-TW"></b><span></span><i lang="zh-TW"></i>';
    lnb.querySelector("b")!.textContent = l.zh;
    lnb.querySelector("span")!.textContent = l.en;
    lnb.querySelector("i")!.textContent = sp.no;
  }
  const stub = $("dstub");
  if (sp) {
    stub.innerHTML = stopTag(sp, "big" + (arrived ? " ok" : ""));
  } else {
    stub.innerHTML = '<span class="tix-z" lang="zh-TW"></span><b></b><small></small>';
    ziSet(stub.querySelector(".tix-z")!, li);
    stub.querySelector("b")!.textContent = num ? pad2(num) : drill ? (o.kind === "tone" ? "聲" : "量") : "—";
    stub.querySelector("small")!.textContent = num ? "Lesson " + num : d ? prettyDeck(d.name) : "";
  }
  $("dtk").innerHTML = arrived ? 'Arrived <span lang="zh-TW">到站</span>' : drill ? 'Side trip <span lang="zh-TW">支線</span>' : 'Toward <span lang="zh-TW">往</span>';
  const tt = $("dtt");
  tt.classList.toggle("st-nm", !!sp);
  if (sp) {
    stopName(tt, sp, "");
  } else {
    tt.textContent = drill ? (o.kind === "tone" ? "Tone drill" : "Measure words") : stn;
  }
  const ds_ = $("dts");
  ds_.textContent = drill ? (o.title || "") : arrived ? (num ? "Lesson " + num + (half ? ", part 1" : "") + " done" : "Station done") + (sp ? " · " + fmtD(today()) : "")
    : first && here && here.prog ? tot + " of " + here.prog.n + " words started" : here && here.prog ? here.prog.l + " of " + here.prog.n + " words learned" : tot ? o.right + " of " + tot + " right first try" : "";
  if (sp && sp.title) {
    const ti = document.createElement("span");
    ti.className = "fin-ti";
    ti.lang = "zh-TW";
    ti.textContent = sp.title;
    ds_.prepend(ti);
  }
  /* the stamp: the station's landmark stamp in the line's colour on arrival (its 第N站 ring stamp while it has no drawing), else the day's
     ride stamp in ink; the 滿分 seal on top on a perfect ride */
  const ds = $("dstamp");
  const stInk = sp && sp.li < METRO_LINES.length ? "var(--l" + (sp.li + 1) + "-st, var(--l" + (sp.li + 1) + "))" : "var(--ln)";
  ds.className = "dstamp" + (arrived ? " arr" : "");
  ds.innerHTML = arrived
    ? artStamp(sp, stInk, -8, () => lmStamp(sp, stInk, stationBig(num || 0), -8) || stampSVG({ shape: "circle", ink: stInk, big: stationBig(num || 0), label: sp ? sp.zh : stn, date: fmtD(today()), rot: -8 }))
    : stampSVG({ shape: "circle", ink: "var(--ink)", big: "乘", label: "Zhàntái", date: fmtD(today()), rot: -6 });
  if (perfect) {
    const sl = document.createElement("span");
    sl.className = "fin-seal";
    sl.setAttribute("role", "img");
    sl.setAttribute("aria-label", "滿分, every word right");
    sl.innerHTML = '<span lang="zh-TW">滿</span><span lang="zh-TW">分</span>';
    ds.appendChild(sl);
  }
  ds.setAttribute("role", "img");
  ds.setAttribute("aria-label", arrived ? "Stamp: " + (sp ? sp.zh + " " + sp.en : stn) : "Ride stamp, " + fmtD(today()));
  const tix = $("dtix");
  tix.classList.remove("thud");
  void tix.offsetWidth;
  tix.classList.add("thud");
  if (r >= .7) {
    sfx("good");
  }
  sfx("ticket", FIN.at + FIN.hit);
  setTimeout(() => buzz(arrived ? [22, 40, 14] : 14), (FIN.at + FIN.hit) * 1000);
  if (perfect) {
    sfx("seal", FIN.seal + FIN.hit * .8);
    setTimeout(() => buzz(12), (FIN.seal + FIN.hit * .8) * 1000);
  }
  /* right, and the line's stamps so far */
  const st = $("dstats");
  st.innerHTML = '<div class="fin-n"><b></b><small>right</small></div>' + (ls.length ? '<div class="fin-n"><b></b><small></small></div>' : "");
  st.querySelector("b")!.textContent = tot ? o.right + "/" + tot : "—";
  if (ls.length) {
    const nb = st.querySelectorAll("b")[1];
    const gt0 = stampsGot();
    nb.textContent = ls.filter(x => stamped(x, gt0)).length + "/" + ls.length;
    st.querySelectorAll("small")[1].innerHTML = '<span lang="zh-TW"></span> stamps';
    st.querySelector("small span")!.textContent = OB_LINES[li].zh;
  }
  /* the next station, after an arrival */
  const nx = $("dnext");
  const nn = !drill && d && prog ? nextNew(d, prog, LS.get("mode", "h")) : null;
  const ng = half ? g : nn && nn.g !== g ? nn.g : "";
  nx.classList.toggle("hid", !arrived || !ng);
  const sn = ng ? deckStop(d, ng) : null;
  if (arrived && ng && sn) {
    // the next station's tag, its name, and its number with the lesson's title
    nx.innerHTML = stopTag(sn) + '<div><small><span lang="zh-TW">下一站</span> Next station</small><span class="st-nm fin-nn"></span><small class="fin-nl"></small></div>';
    stopName(nx.querySelector(".fin-nn")!, sn, "");
    const nl = nx.querySelector(".fin-nl")!;
    const t = document.createElement("span");
    t.lang = "zh-TW";
    t.textContent = sn.title;
    nl.append(sn.no + (sn.title ? " · " : ""), t);
  } else if (arrived && ng) {
    const n2 = lessonNum(ng);
    nx.innerHTML = '<span class="fin-bd"><span lang="zh-TW"></span><b></b></span><div><small>Next station</small><b class="fin-nn"></b></div>';
    ziSet(nx.querySelector(".fin-bd span")!, li);
    nx.querySelector(".fin-bd b")!.textContent = n2 ? pad2(n2) : "";
    nx.querySelector(".fin-nn")!.textContent = lessonName(ng, d) || "";
  }
  /* the words that come back tomorrow */
  const bk = drill ? [] : backTomorrow();
  const bt = $("dback");
  bt.classList.toggle("hid", !bk.length);
  bt.textContent = "";
  if (bk.length) {
    const t = document.createElement("b");
    t.textContent = bk.length === 1 ? "This one comes back tomorrow" : "These " + bk.length + " come back tomorrow";
    const w = document.createElement("div");
    w.className = "fin-w";
    bk.slice(0, 12).forEach(c => {
      const s = document.createElement("span");
      s.lang = "zh-TW";
      s.textContent = c.h;
      s.title = [c.p, c.e].filter(Boolean).join(" · ");
      w.appendChild(s);
    });
    if (bk.length > 12) {
      const s = document.createElement("span");
      s.className = "more";
      s.textContent = "+" + (bk.length - 12);
      w.appendChild(s);
    }
    bt.append(t, w);
  }
  const ms = $("dmiss");
  ms.textContent = "";
  const mm = o.missed || [];
  if (mm.length) {
    const h = document.createElement("div");
    h.className = "lbl";
    h.textContent = (o.kind === "tone" ? "Listen to these again" : o.kind === "mw" ? "Look at these again" : "Words to look at again") + " (" + mm.length + ")";
    ms.appendChild(h);
    mm.forEach((x, mi) => {
      const c = x.c;
      const row = document.createElement("div");
      row.className = "miss stg";
      row.style.setProperty("--i", mi + 4);
      const pb = document.createElement("button");
      pb.type = "button";
      pb.className = "round";
      pb.innerHTML = ic("volume");
      pb.setAttribute("aria-label", "Play");
      pb.disabled = !c.a;
      pb.onclick = async () => {
        try {
          const u = await getUrl(c.a!);
          if (u) {
            aud.pause();
            aud.src = u;
            aud.playbackRate = 1;
            await aud.play();
          }
        }
        catch (e) {
        }
      };
      const hz = document.createElement("div");
      hz.className = "mh";
      hz.lang = "zh-TW";
      hz.appendChild(rubyNode(c.h, c.p) || document.createTextNode(c.h + (c.p ? "  " + c.p : "")));
      const en = document.createElement("div");
      en.className = "me";
      en.textContent = c.e || "";
      row.append(pb, hz, en);
      ms.appendChild(row);
    });
  }
  const rd = $("redo");
  rd.classList.toggle("hid", !mm.length || drill);
  rd.innerHTML = '<span class="zi" lang="zh-TW">再</span>' + (mm.length === 1 ? "Practise this word again" : "Practise these " + mm.length + " again");
  rd.onclick = () => {
    queue = mm.map(x => ({ i: x.i, c: x.c }));
    total0 = queue.length;
    right = 0;
    total = 0;
    seen = new Set();
    missed = [];
    reviewAhead = false;
    $("qn").classList.add("hid");
    show_("quiz");
    next();
  };
  {
    $("again").textContent = fromHome ? "Home" : "Back to book";
    const nb = $("nxt");
    nb.classList.toggle("hid", !chain.length);
    nb.innerHTML = ic("arrow") + "<span>Next book (" + chain.length + " left)</span>";
    /* mid-ride: on to the next stop. Next station: Home works out the next ride; ride it when there is one, else stay */
    const go = $("dgo");
    $("again").classList.toggle("hid", first);
    go.classList.toggle("hid", drill || !!chain.length);
    // one text node: a span would be its own flex item in the button and break the line
    go.textContent = then ? "Next: " + then.en : first ? "On to Home" : arrived && sn ? "Ride to " + sn.zh : "Next station";
    go.onclick = async () => {
      if (first) {
        backFromSession();
        return;
      }
      if (then) {
        fromHome = false;
        await rideNext();
        return;
      }
      if (!fromHome) {
        (rideThenGo || start)();
        return;
      }
      fromHome = false;
      await home();
      await depart();
    };
  }
  const dn = $("dnew");
  dn.textContent = "";
  /* other new stamps (milestones, a whole book); the station's own is the big one on the ticket */
  const all = nw.filter(x => x.id !== lid && x !== half);
  const gt = stampsGot();
  if (all.length) {
    const t0 = perfect ? FIN.seal + .5 : FIN.at + .6;
    all.slice(0, 6).forEach((x, k) => {
      /* a station's stamp is its ring stamp in the line's colour, as in the Stamps tab */
      const stn_ = isStop(x);
      const c = stampCell({ ...x, ok: true, date: gt[x.id] || today(), ...(stn_ ? { shape: "circle", ink: "var(--ln)", big: stationBig(x.num || 0), rot: hashRot(x.id) } : {}) });
      if (stn_) {
        c.querySelector("b")!.textContent = (x.label || "").replace(/^Book \d+ · /, "");
      }
      c.querySelector("small")!.textContent = "New stamp!";
      (c.firstChild as SVGSVGElement).classList.add("press");
      (c.firstChild as SVGSVGElement).style.animationDelay = (t0 + k * .28) + "s";
      dn.appendChild(c);
      /* each stamp lands with a tap; the last one also gets the two notes */
      sfx(k === Math.min(all.length, 6) - 1 ? "newst" : "newtap", t0 + k * .28 + .27);
    });
    if (all.length > 6) {
      const m = document.createElement("div");
      m.className = "scell";
      m.textContent = "+" + (all.length - 6) + " more in Stamps";
      dn.appendChild(m);
    }
  }
  void cloudSync(true);
  // a line just begun: its stamps
  void artSync();
}
