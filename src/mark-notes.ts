/* ---------- Marks and notes on the book pages: notes, and the list of everything (2026-12-30) ----------
   A tap with the note tool puts a pin on the page and opens it: a sheet from the bottom on a phone, with the pin left in sight
   above it, a card beside the pin on a computer. A pin opens with any tool, and with none. A note is saved while it is
   typed; undo takes all that was typed in one go, and one left empty is gone.
   The writing itself (mkWrite) is also what a text box uses (mark-text.ts). */

/** the note or text box being written in */
const mkW = {
  id: "",
  /** as it was before; none: it is new */
  was: null as BookMark | null,
  timer: 0,
};
const mkNow_ = () => mkRows?.get(mkW.id);

/** starts writing in a note or text box. fresh: it was just put there, and is only kept once something is in it */
function mkWrite(r: BookMark, fresh: boolean) {
  mkLeave();
  if (fresh) {
    mkRows!.set(r.id, { ...r, p: mkNow(), bt: 0, bp: 0, n: 0 });
  }
  mkW.id = r.id;
  mkW.was = fresh ? null : { ...mkRows!.get(r.id)! };
  mkFresh();
}
/** what was typed so far */
function mkTyped(text: string) {
  const r = mkNow_();
  if (!r || r.text === text) {
    return;
  }
  // in memory at once; on the device when the typing rests for a moment
  mkRows!.set(r.id, { ...r, text, t: 0 });
  clearTimeout(mkW.timer);
  mkW.timer = window.setTimeout(mkTypedSave, 600);
}
function mkTypedSave() {
  clearTimeout(mkW.timer);
  mkW.timer = 0;
  const r = mkNow_();
  if (r) {
    mkRows!.set(r.id, { ...r, text: undefined });
    void mkPut([{ ...r }]);
  }
}
/** done writing: one step for undo, however much was typed */
function mkWriteEnd() {
  const r = mkNow_();
  const { was, id } = mkW;
  if (!id) {
    return;
  }
  if (mkW.timer) {
    mkTypedSave();
  }
  mkW.id = "";
  mkW.was = null;
  if (!r) {
    return;
  }
  let now = mkRows!.get(id)!;
  // a line begun and left empty isn't kept
  if (now.text && now.text !== now.text.trimEnd() && now.text.trim()) {
    void mkPut([{ ...now, text: now.text.trimEnd() }]);
    now = mkRows!.get(id)!;
  }
  if (!now.text?.trim()) {
    if (was) {
      mk.undo.push({ was: [was], now: [mkGone(now)] });
      mk.redo = [];
    }
    if (now.n) {
      void mkPut([mkGone(now)]);
    } else {
      mkRows!.delete(id);
    }
  } else if (!was || was.text !== now.text || !mkSame(was.look, now.look)) {
    mk.undo.push({ was: [was || mkGone(now)], now: [now] });
    mk.redo = [];
  }
}
/** the note or box being written in is deleted */
function mkWriteDel() {
  const { was, id } = mkW;
  const now = mkNow_();
  clearTimeout(mkW.timer);
  mkW.timer = 0;
  mkW.id = "";
  mkW.was = null;
  if (now && (was || now.n)) {
    mk.undo.push({ was: [was || now], now: [mkGone(now)] });
    mk.redo = [];
    void mkPut([mkGone(now)]);
  } else {
    mkRows?.delete(id);
  }
  mkFresh();
}

/* ---- the sheet, or card ---- */

const mkWide = () => innerWidth >= 1024;
/** whether this is written on the sheet (or card), not on the page itself */
let mkSheet: (r: BookMark) => boolean = r => r.k === "n";

function mkEdit() {
  const r = mkNow_();
  const on = !!r && !r.gone && mkSheet(r);
  const e = $("mke");
  const opens = on && e.dataset.m !== r.id;
  e.classList.toggle("hid", !on);
  $("bps").classList.toggle("mk-up", on && !mkWide());
  if (!on) {
    delete e.dataset.m;
    return;
  }
  e.dataset.m = r.id;
  $("mket").textContent = r.k === "n" ? "Note" : "Text box";
  $("mkes").textContent = r.dup ? "Also changed on another device at the same time, so both are kept." : "";
  $("mkez").innerHTML = mkSizes?.(r) || "";
  const box = $("mkei") as HTMLTextAreaElement;
  box.maxLength = r.k === "n" ? MARK_MAX.note : MARK_MAX.box;
  if (document.activeElement !== box || opens) {
    box.value = r.text || "";
  }
  mkLeft();
  mkEditAt(r, opens);
  // a new one is for writing in; one that is opened to read doesn't bring up a phone's keyboard
  if (opens && (mkWide() || !r.text)) {
    box.focus({ preventScroll: true });
    box.setSelectionRange(box.value.length, box.value.length);
  }
}
/** the size buttons of a text box (mark-text.ts) */
let mkSizes: ((r: BookMark) => string) | null = null;
/** how much still fits, once that is little */
function mkLeft() {
  const box = $("mkei") as HTMLTextAreaElement;
  const left = box.maxLength - box.value.length;
  $("mkec").textContent = left <= box.maxLength / 10 ? left ? plural(left, "character") + " left" : "That’s all that fits in one." : "";
}
/** beside its pin on a computer; on a phone the page moves so the pin stays in sight over the sheet */
function mkEditAt(r: BookMark, opens: boolean) {
  const e = $("mke");
  const cell = [...$("bps").querySelectorAll<HTMLElement>("[data-k]")].find(c => bpHlKey(+c.dataset.k!) === r.page);
  if (!cell) {
    return;
  }
  const c = cell.getBoundingClientRect(), o = $("bp").getBoundingClientRect();
  const x = c.left + (r.look.x || 0) * c.width - o.left, y = c.top + (r.look.y || 0) * c.height - o.top;
  if (!mkWide()) {
    e.style.left = e.style.top = "";
    const top = $("bps").getBoundingClientRect().top;
    if (opens) {
      $("bps").children[bpSl()].scrollBy({ top: Math.max(0, y - top - innerHeight * .22), behavior: lessMotion() ? "instant" : "smooth" });
    }
    return;
  }
  const w = e.offsetWidth || 304, h = e.offsetHeight || 230;
  e.style.left = Math.max(8, x + 20 + w > o.width - 8 ? x - 20 - w : x + 20) + "px";
  e.style.top = Math.max(60, Math.min(o.height - h - 60, y - 24)) + "px";
}
$("mkei").oninput = () => {
  mkTyped(($("mkei") as HTMLTextAreaElement).value);
  mkLeft();
  const r = mkNow_();
  if (r) {
    mkOnType(r);
  }
};
/** what is typed on the sheet shows on the page too */
let mkOnType: (r: BookMark) => void = () => undefined;
$("mkeo").onclick = () => {
  mkLeave();
  mkFresh();
};
$("mked").onclick = mkWriteDel;
mkLeaves.push(mkWriteEnd);
mkPlaces.push(() => {
  const r = mkNow_();
  if (r && mkWide() && mkSheet(r)) {
    mkEditAt(r, false);
  }
});
mkFreshs.push(mkEdit);
mkEscs.push(() => {
  if (!mkW.id) {
    return false;
  }
  mkLeave();
  mkFresh();
  return true;
});

/* ---- the pins ---- */

const MK_PIN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3h18v12l-6 6H3z"/><path d="M21 15h-6v6M7 8h10M7 12h6"/></svg>';
mkDraw.n = r => {
  const e = mkEl("mk-pin", r, "button");
  e.setAttribute("type", "button");
  e.setAttribute("aria-label", "Note: " + (r.text || "new"));
  e.setAttribute("aria-pressed", String(mkW.id === r.id));
  e.style.left = mkPct(r.look.x!);
  e.style.top = mkPct(r.look.y!);
  e.innerHTML = MK_PIN;
  return [e];
};
/** a mark moved by a part of the page, and kept on it */
const mkMoved = (r: BookMark, dx: number, dy: number): BookMark => ({ ...r, look: { ...r.look, x: r4(Math.min(.97, r.look.x! + dx)), y: r4(Math.min(.97, r.look.y! + dy)) } });
mkPress.push((el, at) => {
  const r = mkRows?.get(el.dataset.m!);
  if (r?.k !== "n" || !mk.on || mk.tool === "s") {
    // without tools a pin is a button like any other
    return null;
  }
  let to: BookMark | null = null;
  return {
    move: (x, y) => mk.as.set(r.id, to = mkMoved(r, x - at.x, y - at.y)),
    up: () => to ? mkStep([to]) : mkWrite(r, false),
  };
});
$("bps").addEventListener("click", e => {
  const id = (e.target as Element).closest<HTMLElement>(".mk-pin")?.dataset.m;
  const r = id && mkRows?.get(id);
  // with tools open the press was seen to above; a keyboard's Enter has no press
  if (r && (!mk.on || !e.detail)) {
    mkWrite(r, false);
  }
});
mkAdd({
  id: "n", icon: "note", name: "Note", gap: true,
  tap: at => {
    if (mkRoom(500)) {
      mkWrite({ id: newId(), page: at.page, k: "n", look: { x: r4(Math.min(.95, at.x)), y: r4(Math.min(.97, at.y)) }, text: "", t: 0, p: 0 }, true);
    }
  },
});

/* ---- the list: everything written in this book, textbook and workbook, by page ---- */

interface MkListed {
  k: MarkKind;
  name: string;
  icon: string;
}
/** the kinds it can show alone */
const mkListed: MkListed[] = [{ k: "h", name: "Marker", icon: "marker" }, { k: "n", name: "Notes", icon: "note" }];
const mkL = { on: false, only: "" as "" | MarkKind, n: 0, urls: new Map<string, Promise<string>>() };
const MK_ROWS = 200;

function mkListShow(on: boolean) {
  mkL.on = on;
  mkL.n = MK_ROWS;
  if (!on) {
    mkL.urls.forEach(u => void u.then(x => x && URL.revokeObjectURL(x)));
    mkL.urls.clear();
  }
  mkFresh();
}
/** where a mark starts on its page */
const mkTop = (r: BookMark): [number, number] => r.k === "i" ? mkInkBox(r).slice(0, 2) as [number, number] : r.look.b ? [Math.min(...r.look.b.map(b => b[0])), r.look.b[0][1]] : [r.look.x || 0, r.look.y || 0];

/** the scan of a page if it is on this device already, "" if not: the list doesn't download a book */
function mkScan(page: string): Promise<string> {
  let u = mkL.urls.get(page);
  if (!u) {
    const [vol, n] = page.split("/");
    const v = bpVols()[vol];
    u = v ? caches.open(BP_CACHE).then(c => c.match(bpReq(vol, +n, v.rev))).then(async r => r ? URL.createObjectURL(await r.blob()) : "").catch(() => "") : Promise.resolve("");
    mkL.urls.set(page, u);
  }
  return u;
}
const mkSeen = "IntersectionObserver" in window ? new IntersectionObserver(es => es.forEach(e => {
  if (e.isIntersecting) {
    mkSeen!.unobserve(e.target);
    void mkCrop(e.target as HTMLElement);
  }
}), { rootMargin: "200px" }) : null;
/** the piece of the page a mark is on, with the mark */
async function mkCrop(el: HTMLElement) {
  const r = mkRows?.get(el.dataset.m!);
  const url = r ? await mkScan(r.page) : "";
  if (url && el.isConnected) {
    const i = new Image();
    i.src = url;
    i.alt = "";
    el.firstElementChild!.prepend(i);
  }
}

function mkListPaint() {
  const p = $("mkp");
  $("mkl").classList.toggle("hid", !mk.on);
  $("mkl").setAttribute("aria-pressed", String(mkL.on));
  p.classList.toggle("hid", !mkL.on);
  if (!mkL.on) {
    p.replaceChildren();
    return;
  }
  const at = p.querySelector(".mk-li")?.scrollTop || 0;
  const vols = bpVols();
  const n = (r: BookMark) => +r.page.split("/")[1];
  const l = [...mkRows!.values()].filter(r => !r.gone && r.id !== mkW.id && r.page.startsWith("b" + bp.book) && (!mkL.only || r.k === mkL.only))
    .sort((a, b) => a.page.slice(0, 3).localeCompare(b.page.slice(0, 3)) || n(a) - n(b) || mkTop(a)[1] - mkTop(b)[1]);
  p.innerHTML = `<header><b id="mkph">Marks and notes</b>${mkBtn({ a: "close", icon: "x", name: "Close" })}</header>
    <div class="mk-ch" role="group" aria-label="Show">${[{ k: "", name: "All" }, ...mkListed].map(x => `<button type="button" data-k="${x.k}" aria-pressed="${mkL.only === x.k}">${x.name}</button>`).join("")}</div>
    <div class="mk-li"></div>`;
  const box = p.querySelector<HTMLElement>(".mk-li")!;
  let head = "";
  for (const r of l.slice(0, mkL.n)) {
    if (r.page !== head) {
      head = r.page;
      const vol = r.page.slice(0, 3);
      const h = document.createElement("h3");
      const p1 = vols[vol]?.sections.find(s => s.n)?.from ?? 1;
      h.append(zhSpan(vol[2] === "t" ? "課本" : "作業本"), n(r) >= p1 ? ` Page ${n(r) - p1 + 1}` : " Contents");
      box.append(h);
    }
    const b = document.createElement("button");
    b.type = "button";
    b.className = "mk-r";
    b.dataset.id = r.id;
    if (r.k === "h" || r.k === "i") {
      const [x, y] = mkTop(r);
      const crop = document.createElement("span");
      crop.className = "mk-cr";
      crop.dataset.m = r.id;
      const pg = document.createElement("span");
      pg.style.transform = `translate(${mkPct(-Math.max(0, Math.min(.58, x - .03)))},${mkPct(-Math.max(0, y - .008))})`;
      const lay = document.createElement("span");
      lay.className = "mk-l";
      lay.append(...mkDraw[r.k]!(r));
      pg.append(lay);
      crop.append(pg);
      b.append(crop);
      b.setAttribute("aria-label", (r.k === "h" ? MK_INK[r.look.c || 0] + " marker" : "Handwriting") + ", " + box.querySelector("h3:last-of-type")!.textContent);
      if (mkSeen) {
        mkSeen.observe(crop);
      } else {
        void mkCrop(crop);
      }
    } else {
      b.innerHTML = ic(mkListed.find(x => x.k === r.k)!.icon) + "<span></span>";
      b.lastElementChild!.textContent = r.text!;
      if (r.dup) {
        const s = document.createElement("small");
        s.textContent = "Also changed on another device";
        b.lastElementChild!.append(s);
      }
    }
    box.append(b);
  }
  if (!l.length) {
    const e = document.createElement("p");
    e.textContent = mkL.only ? "None of these in this book yet." : "Nothing in this book yet.";
    box.append(e);
  } else if (l.length > mkL.n) {
    const m = document.createElement("button");
    m.type = "button";
    m.className = "ob";
    m.dataset.a = "more";
    m.textContent = `Show ${Math.min(MK_ROWS, l.length - mkL.n)} more`;
    box.append(m);
  }
  box.scrollTop = at;
}
mkFreshs.push(mkListPaint);
$("mkl").onclick = () => {
  mkLeave();
  mkListShow(!mkL.on);
};
$("mkp").onclick = e => {
  const b = (e.target as Element).closest<HTMLElement>("button");
  if (!b) {
    return;
  }
  if (b.dataset.k !== undefined) {
    mkL.only = b.dataset.k as "" | MarkKind;
    mkL.n = MK_ROWS;
    mkFresh();
    $("mkp").querySelector<HTMLElement>(`[data-k="${mkL.only}"]`)?.focus();
  } else if (b.dataset.a === "close") {
    mkListShow(false);
    $("mkl").focus();
  } else if (b.dataset.a === "more") {
    mkL.n += MK_ROWS;
    mkFresh();
  } else if (b.dataset.id) {
    mkGo(b.dataset.id);
  }
};
mkEscs.push(() => {
  const was = mkL.on;
  if (was) {
    mkListShow(false);
  }
  return was;
});
/** turns to a mark, shows which one it is, and opens it when it is a note */
function mkGo(id: string) {
  const r = mkRows?.get(id);
  if (!r) {
    return;
  }
  const vol = r.page.slice(0, 3), n = +r.page.split("/")[1];
  const v = bpVols()[vol];
  const i = v ? v.sections.findIndex(s => n >= s.from && n <= s.to) : -1;
  if (i < 0) {
    return;
  }
  if (vol[2] !== bp.kind) {
    bpKind(vol[2] as "t" | "w");
  }
  if (i !== bp.sec) {
    bpOpen(i, n - v.sections[i].from);
  } else {
    bpGo(bpSl(n - v.sections[i].from), false);
  }
  // on a phone the list lies over the page
  if (!mkWide()) {
    mkListShow(false);
  }
  if (r.k === "n") {
    mkWrite(r, false);
  }
  const find = (left: number) => {
    const els = $("bps").querySelectorAll(`.mk-l [data-m="${id}"]`);
    els.forEach(x => x.classList.add("mk-hit"));
    if (els.length) {
      if (bp.zoom > 1) {
        els[0].scrollIntoView({ block: "center", inline: "center" });
      }
    } else if (left) {
      // the page is still on its way
      setTimeout(() => find(left - 1), 150);
    }
  };
  find(20);
}
mkCloses.push(() => mkL.on && mkListShow(false));
