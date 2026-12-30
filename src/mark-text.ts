/* ---------- Marks and notes on the book pages: text boxes, for filling in the exercises (2026-12-30) ----------
   Text on the page in the pen's ink, with no frame unless it is being written. On a computer it is written where it stands, on
   a phone on the sheet (mark-notes.ts), as a phone's keyboard would cover it. Its letters come in four sizes, in hundredths of
   the page's width, so they grow and shrink with the page; the handle at its side only makes it wider. */

const MK_SIZES = [3, 3.8, 4.8, 6];
/** the pen's inks, also for text; the same in dark mode, as the page stays white */
const MK_PENS = ["Blue", "Red", "Pencil"];
const mkSize0 = () => MK_SIZES.find(s => s === +LS.get("mkS", "3.8")) || 3.8;
/** the next size up or down */
const mkSizeTo = (s: number, by: number) => (by > 0 ? MK_SIZES.find(n => n > s + .05) : [...MK_SIZES].reverse().find(n => n < s - .05)) ?? s;
const mkAa = (s: number) => [["Smaller text", -1], ["Larger text", 1]].map(([name, by]) =>
  `<button class="ib mk-aa" type="button" data-by="${by}" aria-label="${name}" title="${name}"${mkSizeTo(s, +by) === s ? " disabled" : ""}><span${+by < 0 ? ' class="mk-as"' : ""} aria-hidden="true">A</span></button>`).join("");

mkSheet = r => r.k === "n" || !mkWide();
mkSizes = r => r.k === "x" ? mkAa(r.look.s!) : "";
mkListed.push({ k: "x", name: "Text", icon: "text" });

/** text only, where the browser knows how (an older one lets in formatting, which isn't kept) */
const MK_PLAIN = (() => {
  try {
    document.createElement("span").contentEditable = "plaintext-only";
    return "plaintext-only";
  }
  catch (e) {
    return "true";
  }
})();
mkDraw.x = r => {
  const e = mkEl("mk-x", r);
  const on = mkW.id === r.id;
  e.classList.toggle("on", on);
  e.dataset.c = String(r.look.c || 0);
  e.style.left = mkPct(r.look.x!);
  e.style.top = mkPct(r.look.y!);
  e.style.width = mkPct(r.look.w!);
  e.style.fontSize = r.look.s + "cqw";
  const t = document.createElement("span");
  t.lang = "zh-TW";
  t.textContent = r.text!;
  e.append(t);
  if (on) {
    const g = document.createElement("i");
    g.className = "mk-gr";
    g.dataset.g = "w";
    e.append(g);
  }
  if (on && mkWide()) {
    t.setAttribute("role", "textbox");
    t.setAttribute("aria-multiline", "true");
    t.setAttribute("aria-label", "Text box");
    t.spellcheck = false;
    t.tabIndex = 0;
    t.setAttribute("contenteditable", MK_PLAIN);
    const b = document.createElement("div");
    // under the box near the top of the page, and from its right side near the right edge
    b.className = "mk-xb" + (r.look.y! < .1 ? " dn" : "") + (r.look.x! > .6 ? " rt" : "");
    b.innerHTML = mkAa(r.look.s!) + mkBtn({ a: "del", icon: "trash", name: "Delete text box" });
    e.append(b);
  }
  return [e];
};
mkOnType = r => {
  if (r.k === "x") {
    $("bps").querySelectorAll(`.mk-l [data-m="${r.id}"] span`).forEach(t => t.textContent = r.text!);
  }
};
/** the box being written in on the page has the keys */
mkFreshs.push(() => {
  const t = mkW.id && $("bps").querySelector<HTMLElement>(`.mk-x[data-m="${mkW.id}"] [contenteditable]`);
  if (t && document.activeElement !== t) {
    t.focus({ preventScroll: true });
    const s = getSelection();
    s?.selectAllChildren(t);
    s?.collapseToEnd();
  }
});

/** a change of place or size: part of the writing while the box is written in, a step of its own otherwise */
function mkChange(r: BookMark) {
  if (mkW.id === r.id) {
    mkSay([r]);
  } else {
    mkStep([r]);
  }
}
/** text a size up or down; the next box starts with it */
function mkResize(by: number) {
  if (mkW.timer) {
    mkTypedSave();
  }
  const r = mkNow_();
  const s = r && mkSizeTo(r.look.s!, by);
  if (r && s !== r.look.s) {
    LS.set("mkS", String(s));
    mkChange({ ...r, look: { ...r.look, s } });
  }
}
{
  const by = (e: Event) => (e.target as Element).closest<HTMLElement>("[data-by]")?.dataset.by;
  $("mkez").addEventListener("click", e => by(e) && mkResize(+by(e)!));
  const box = $("bps");
  box.addEventListener("click", e => {
    if (!(e.target as Element).closest(".mk-xb")) {
      return;
    }
    if (by(e)) {
      mkResize(+by(e)!);
    } else if ((e.target as Element).closest('[data-a="del"]')) {
      mkWriteDel();
    }
  });
  // its buttons don't take the keys from the text
  box.addEventListener("mousedown", e => (e.target as Element).closest(".mk-xb") && e.preventDefault());
  box.addEventListener("beforeinput", e => {
    const t = e.target as HTMLElement;
    const more = e.data?.length ?? (e.dataTransfer?.getData("text/plain").length || 1);
    if (mkTyping(t) && e.inputType.startsWith("insert") && !e.isComposing && t.textContent!.length - String(getSelection() || "").length + more > MARK_MAX.box) {
      e.preventDefault();
      toast(`A text box holds ${MARK_MAX.box} characters.`, 2500);
    }
  });
  box.addEventListener("input", e => {
    const t = e.target as HTMLElement;
    if (t.closest(".mk-x")) {
      mkTyped((MK_PLAIN === "true" ? t.innerText : t.textContent!).slice(0, MARK_MAX.box));
    }
  });
}

mkPress.push((el, at, e) => {
  const r = mkRows?.get(el.dataset.m!);
  if (r?.k !== "x" || mk.tool !== "x" && mkW.id !== r.id) {
    return null;
  }
  const wide = (e.target as HTMLElement).dataset.g === "w";
  if (mkW.id === r.id && !wide) {
    // in the text being written: the browser puts the cursor there
    return null;
  }
  let to: BookMark | null = null;
  return {
    move: (x, y) => {
      to = wide ? { ...r, look: { ...r.look, w: r4(Math.min(1 - r.look.x!, Math.max(.05, r.look.w! + x - at.x))) } } : mkMoved(r, x - at.x, y - at.y);
      mk.as.set(r.id, to);
    },
    up: () => to ? mkChange({ ...to, text: mkRows?.get(r.id)?.text ?? to.text }) : wide || mkWrite(r, false),
  };
});
mkAdd({
  id: "x", icon: "text", name: "Text box",
  tap: at => {
    if (mkRoom(500)) {
      const x = r4(Math.min(.8, at.x));
      const s = mkSize0();
      // the first line stands where the tap was
      const h = s * 1.35 / 200 / (at.cell.offsetHeight / at.cell.offsetWidth || 1.414);
      mkWrite({ id: newId(), page: at.page, k: "x", look: { c: 0, x, y: r4(at.y - h), w: r4(Math.min(.3, .98 - x)), s }, text: "", t: 0, p: 0 }, true);
    }
  },
});
