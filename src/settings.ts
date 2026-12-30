/* LearnTW · Settings toggles and deck actions */
const syncLn = () => {
  $("nn").disabled = !$("ln").checked;
  $("si").disabled = !$("ln").checked;
  $("nrow").classList.toggle("off", !$("ln").checked);
};
$("ln").onchange = () => {
  LS.set("ln", $("ln").checked ? "1" : "0");
  syncLn();
};
$("si").onchange = () => LS.set("si", $("si").checked ? "1" : "0");
$("sm").onchange = () => {
  LS.set("sm", $("sm").checked ? "1" : "0");
  if (deck) {
    renderDeck();
  }
};
document.querySelectorAll<HTMLElement>(".sw").forEach(l => {
  const t = l.querySelector("small");
  if (t) {
    l.title = t.textContent;
  }
});
$("sfx").checked = LS.get("sfx", "1") === "1";
$("sfxv").value = String(Math.round(+LS.get("sfxv", ".7") * 100));
$("sfxt").checked = LS.get("sfxt", "1") === "1";
const paintVol = () => {
  $("volrow").classList.toggle("off", !$("sfx").checked);
  $("sfxtrow").classList.toggle("off", !$("sfx").checked);
  $("sfxoff").classList.toggle("hid", $("sfx").checked);
  $("sfxv").style.setProperty("--p", $("sfxv").value + "%");
  paintPct($("sfxv"));
};
paintVol();
$("sfx").onchange = () => {
  LS.set("sfx", $("sfx").checked ? "1" : "0");
  paintVol();
  if ($("sfx").checked) {
    sfx("right");
  }
};
/* on the Sound page, whose rows are dimmed while the Sounds switch on the first page is off */
$("sfxon").onclick = () => $("sfx").click();
/* turning these off plays the off sound first: once "0" is saved, tap sounds are silent */
$("sfxt").onchange = () => {
  if (!$("sfxt").checked) {
    sfx("off");
  }
  LS.set("sfxt", $("sfxt").checked ? "1" : "0");
};
/* the volume's test sound plays once, at the new volume, when the finger or mouse lets go (that is "change"). Arrow
   keys change on every press, so those wait for a short pause */
let volT = 0;
let volKeys = false;
$("sfxv").onkeydown = () => {
  volKeys = true;
};
$("sfxv").onpointerdown = () => {
  volKeys = false;
};
$("sfxv").oninput = () => {
  clearTimeout(volT);
  LS.set("sfxv", String(+$("sfxv").value / 100));
  paintVol();
};
$("sfxv").onchange = () => {
  clearTimeout(volT);
  volT = setTimeout(() => sfx("right"), volKeys ? 400 : 0);
};

/* switches pop up when turned on and down when off; chips and the mode buttons tick */
document.addEventListener("change", e => {
  const t = e.target as HTMLInputElement;
  if (!t.matches || t.id === "sfx") {
    return;
  }
  if (t.matches(".sw input")) {
    sfx(t.checked ? "on" : "off");
  } else if (t.matches(".chp input,.seg input")) {
    sfx("pick");
  }
});
/* saved on change, and read at start: before, these were only saved when a session started, so a change made in
   Settings was lost on reload (B14) */
for (const id of ["ap", "rf", "sx"] as const) {
  $(id).checked = LS.get(id, "1") === "1";
  $(id).onchange = () => LS.set(id, $(id).checked ? "1" : "0");
}
/* these were read only when a line's page opened, so Settings opened before that showed them all at their defaults */
for (const [id, def] of [["ln", "1"], ["si", "1"], ["aa", "1"], ["sb", "1"], ["rb", "1"], ["pk", "0"]] as const) {
  $(id).checked = LS.get(id, def) === "1";
}
syncLn();
$("pk").onchange = () => LS.set("pk", $("pk").checked ? "1" : "0");
$("aa").onchange = () => LS.set("aa", $("aa").checked ? "1" : "0");
$("rb").onchange = () => LS.set("rb", $("rb").checked ? "1" : "0");
$("sb").onchange = () => {
  LS.set("sb", $("sb").checked ? "1" : "0");
  if (deck) {
    renderDeck();
  }
};
$("play").onclick = () => {
  void play();
  const t = ins().find(i => !i.disabled);
  if (t) {
    t.focus();
  }
};
$("slow").onclick = () => {
  void play(SLOW);
  const t = ins().find(i => !i.disabled);
  if (t) {
    t.focus();
  }
};
$("go").onclick = act;
$("skip").onclick = () => {
  if (checked) {
    return;
  }
  if (cur!.intro) {
    finishIntro();
    return;
  }
  reveal("bad", true, {});
};
$("hint").onclick = helpTap;
$("reset").onclick = async () => {
  if (await uiConfirm("Reset this deck?", "All progress for “" + deck!.name + "” goes back to new. Your stamps and notes stay.", { ok: "Reset", danger: true })) {
    /* rs: when it was reset. Sync then ignores answers from before it, so older progress kept in your account (or
       pulled again later) can't bring the deck back. Notes are not progress: they stay. */
    const old = ((prog && prog.id === deck!.id) ? prog : await dbGet("prog", deck!.id)) || {} as Partial<Prog>;
    await dbPut("prog", { id: deck!.id, c: {}, m: {}, u: old.u || {}, rs: Date.now() });
    LS.set("lastEdit", String(Date.now()));
    void openDeck(deck!.id);
  }
};
$("ren").onclick = async () => {
  const ds = await dbAll("decks");
  let n = deck!.name;
  let dup: Deck | undefined;
  /* a name another deck has: asked again with what was typed */
  do {
    n = ((await uiPrompt("Rename deck", dup ? "Another deck is already named “" + dup.name + "”." : "", n, { zi: "名" })) || "").trim();
    dup = ds.find(d => d.id !== deck!.id && d.name.toLowerCase() === n.toLowerCase());
  } while (dup);
  if (!n || n === deck!.name) {
    return;
  }
  const was = deck!.name;
  /* sync knows the deck by the name it was installed under, so it keeps syncing after a rename */
  deck!.src = deck!.src || was;
  deck!.name = n;
  await dbPut("decks", deck!);
  markRen(was, n);
  $("dt").textContent = n;
};
$("del").onclick = async () => {
  if (await uiConfirm("Delete “" + deck!.name + "”?", "The deck, its audio and its progress are removed from this device.", { ok: "Delete", danger: true })) {
    markDel(deck!.name);
    await removeDeck(deck!);
    void trip();
  }
};
["m_h", "m_p", "m_e", "ao"].forEach(id => $(id)!.addEventListener("change", e => {
  if (id[0] === "m" && !anyMode()) {
    (e.target as HTMLInputElement).checked = true;
  }
  bookSet("mode", modeKey());
  if (id[0] === "m") {
    // a kind picked by hand is asked as picked
    LS.set("ask4", "0");
  }
  LS.set("ao", $("ao").checked ? "1" : "0");
  if (deck) {
    renderDeck();
  }
}));
document.addEventListener("keydown", e => {
  if (e.key === "Enter" && !e.defaultPrevented && !e.ctrlKey && checked && !sess.ask && !$("quiz").classList.contains("hid") && document.activeElement !== $("go") && !(document.activeElement && document.activeElement.closest && document.activeElement.closest("#more"))) {
    next();
  }
});
