/* LearnTW · Reading Anki .apkg and text decks */

/* ---------- reading Anki / text files ---------- */

/* a protobuf varint at p.i (Anki's newer media list) */
function rv(d: Uint8Array, p: { i: number }): number {
  let r = 0;
  let s = 0;
  let b;
  do {
    b = d[p.i++];
    r += (b & 127) * Math.pow(2, s);
    s += 7;
  } while (b & 128);
  return r;
}

/* the .apkg's media list: file name → its name inside the zip */
function parseMedia(d: Uint8Array): Record<string, string> {
  if (d[0] === 0x7b) {
    const j = JSON.parse(new TextDecoder().decode(d));
    const m: Record<string, string> = {};
    for (const k in j) {
      m[j[k]] = k;
    }
    return m;
  }
  try {
    d = fzstd.decompress(d);
  }
  catch (e) {
  }
  const p = { i: 0 };
  const m: Record<string, string> = {};
  let idx = 0;
  while (p.i < d.length) {
    rv(d, p);
    const len = rv(d, p);
    const end = p.i + len;
    const q = { i: p.i };
    let name = "";
    while (q.i < end) {
      const t = rv(d, q);
      const f = t >> 3;
      const w = t & 7;
      if (w === 2) {
        const l = rv(d, q);
        if (f === 1) {
          name = new TextDecoder().decode(d.subarray(q.i, q.i + l));
        }
        q.i += l;
      } else if (w === 0) {
        rv(d, q);
      } else if (w === 1) {
        q.i += 8;
      } else if (w === 5) {
        q.i += 4;
      } else {
        break;
      }
    }
    m[name] = String(idx++);
    p.i = end;
  }
  return m;
}

async function zipBytes(name: string): Promise<Uint8Array> {
  let d = await zipRef!.file(media[name])!.async("uint8array");
  if (d[0] === 0x28 && d[1] === 0xb5 && d[2] === 0x2f && d[3] === 0xfd) {
    d = fzstd.decompress(d);
  }
  return d;
}
const mime = (n: string) => (({ mp3: "audio/mpeg", ogg: "audio/ogg", oga: "audio/ogg", opus: "audio/ogg", wav: "audio/wav", m4a: "audio/mp4", mp4: "audio/mp4", flac: "audio/flac" } as Record<string, string>)[n.split(".").pop()!.toLowerCase()] || "audio/mpeg");
const soundsOf = (t: unknown) => [...String(t).matchAll(/\[sound:([^\]]+)\]/g)].map(m => m[1]);

async function loadApkg(buf: ArrayBuffer): Promise<NoteGroup[]> {
  await need("import");
  const zip = await JSZip.loadAsync(buf);
  let name = ["collection.anki21b", "collection.anki21", "collection.anki2"].find(n => zip.file(n));
  if (!name) {
    throw new Error("No collection found in this .apkg");
  }
  let data = await zip.file(name)!.async("uint8array");
  if (name.endsWith("21b")) {
    data = fzstd.decompress(data);
  }
  media = {};
  zipRef = zip;
  const mf = zip.file("media");
  if (mf) {
    try {
      media = parseMedia(await mf.async("uint8array"));
    }
    catch (e) {
      media = {};
    }
  }
  const SQL = await initSqlJs({ wasmBinary: b64(self.WASM_B64!).buffer as ArrayBuffer });
  const db = new SQL.Database(data);
  /* note types: their names, and their field names, by id */
  const names: Record<string, string> = {};
  const fnames: Record<string, string[]> = {};
  try {
    const r = db.exec("select models from col")[0];
    const m = JSON.parse(r.values[0][0] as string) as Record<string, { name: string; flds: { name: string }[] }>;
    for (const id in m) {
      names[id] = m[id].name;
      fnames[id] = m[id].flds.map(f => f.name);
    }
  }
  catch (e) {
  }
  try {
    const r = db.exec("select id,name from notetypes");
    if (r[0]) {
      r[0].values.forEach(v => names[v[0] as string] = v[1] as string);
    }
    const f = db.exec("select ntid,ord,name from fields order by ntid,ord");
    if (f[0]) {
      f[0].values.forEach(v => {
        (fnames[v[0] as string] = fnames[v[0] as string] || [])[v[1] as number] = v[2] as string;
      });
    }
  }
  catch (e) {
  }
  const res = db.exec("select mid,flds,tags from notes");
  const g: Record<string, NoteGroup> = {};
  if (res[0]) {
    for (const [mid, flds, tags] of res[0].values as [string, string, string][]) {
      const parts = String(flds).split("\x1f").map(strip) as NoteRow;
      parts.audio = soundsOf(flds);
      /* Anki tags: the ACICC books mark names with "Name" and the book's characters with "Character" */
      parts.tags = String(tags || "").trim().split(/\s+/).filter(Boolean);
      const key = mid + "_" + parts.length;
      (g[key] = g[key] || { name: (names[mid] || "Note type " + mid), fields: (fnames[mid] && fnames[mid].length === parts.length ? fnames[mid] : parts.map((_, i) => "Field " + (i + 1))), rows: [] }).rows.push(parts);
    }
  }
  db.close();
  return Object.values(g).sort((a, b) => b.rows.length - a.rows.length);
}

function loadText(t: string): NoteGroup[] {
  const lines = t.split(/\r?\n/).filter(l => l.trim() && !l.startsWith("#"));
  const tab = lines.some(l => l.includes("\t"));
  media = {};
  zipRef = null;
  const rows = lines.map(l => {
    const r = (tab ? l.split("\t") : l.split(",")).map(strip) as NoteRow;
    r.audio = soundsOf(l);
    r.tags = [];
    return r;
  });
  const n = Math.max(...rows.map(r => r.length));
  return [{ name: "Text file", fields: Array.from({ length: n }, (_, i) => "Column " + (i + 1)), rows: rows.filter(r => r.length === n || tab) }];
}
/* also called with a made-up event when installing from GitHub (deck-install.ts): only target.files is read */
type FilePick = (e: Event | { target: { files: File[] } }) => Promise<void>;
$("file").onchange = async (e: Event | { target: { files: File[] } }) => {
  const f = (e.target as HTMLInputElement).files![0];
  if (!f) {
    return;
  }
  lastFile = f;
  $("msg").textContent = "Reading " + f.name + " (" + Math.max(1, Math.round(f.size / 1048576)) + " MB)… big decks take a few seconds.";
  $("ibar").classList.add("hid");
  $("map").classList.add("hid");
  try {
    groups = /\.(apkg|colpkg)$/i.test(f.name) ? await loadApkg(await f.arrayBuffer()) : loadText(await f.text());
    if (!groups.length) {
      throw new Error("No notes found");
    }
    $("grp").innerHTML = groups.map((g, i) => `<option value="${i}"></option>`).join("");
    [...$("grp").options].forEach((o, i) => o.textContent = groups[i].name + " (" + groups[i].rows.length + " notes)");
    $("dn").value = f.name.replace(/\.[^.]+$/, "");
    $("msg").textContent = "Loaded “" + f.name + "”.";
    $("map").classList.remove("hid");
    if (!$("imp").classList.contains("hid")) {
      await imPrep();
    }
    fillFields();
  }
  catch (err: any) {
    $("msg").textContent = "Couldn’t read that file: " + err.message + ". If this is a newer Anki export, tick “Support older Anki versions” when exporting.";
  }
};

/* a computer: a deck file dropped anywhere on Add a deck is read as one chosen there. Without this, a file dropped a
   little beside the box replaced the app in the tab */
{
  const over = (on: boolean) => $("impk").classList.toggle("over", on);
  const files = (e: DragEvent) => !$("imp").classList.contains("hid") && !!e.dataTransfer && [...e.dataTransfer.types].includes("Files");
  addEventListener("dragover", e => {
    if (files(e)) {
      e.preventDefault();
      over(true);
    }
  });
  addEventListener("dragleave", e => {
    if (!e.relatedTarget) {
      over(false);
    }
  });
  addEventListener("drop", e => {
    if (!files(e)) {
      return;
    }
    e.preventDefault();
    over(false);
    const f = e.dataTransfer!.files[0];
    if (!f || $("impk").classList.contains("hid")) {
      return;
    }
    if (!/\.(apkg|colpkg|txt|csv|tsv)$/i.test(f.name)) {
      $("msg").textContent = "“" + f.name + "” isn’t a deck file. Choose an .apkg, .txt, .csv or .tsv.";
      return;
    }
    void ($("file").onchange as unknown as FilePick)({ target: { files: [f] } });
  });
}

/* the selects' values are numbers as text: they index groups and rows the same way */
function fillFields(): void {
  const g = groups[$("grp").value as unknown as number];
  const opts = g.fields.map((n, i) => `<option value="${i}"></option>`).join("");
  for (const [id, gs] of [["fh", 0], ["fp", 1], ["fe", 2]] as const) {
    const s = $(id);
    s.innerHTML = opts;
    [...s.options].forEach((o, i) => o.textContent = g.fields[i]);
    const hit = g.fields.findIndex(n => (id === "fh" && /han|char|chinese|simpl|trad|word|front/i.test(n)) || (id === "fp" && /pin|zhuyin|roman|read/i.test(n)) || (id === "fe" && /eng|mean|defin|trans|back/i.test(n)));
    s.value = (hit >= 0 ? hit : Math.min(gs, g.fields.length - 1)) as unknown as string;
  }
  const sx = $("fx");
  sx.innerHTML = "";
  sx.add(new Option("(none)", "-1"));
  g.fields.forEach((n, i) => sx.add(new Option(n, String(i))));
  const hx = g.fields.findIndex(n => /exam|sent|note|usage|context|grammar/i.test(n));
  sx.value = hx >= 0 ? String(hx) : "-1";
  for (const [id, test] of [["fxe", (n: string) => /(exam|sent)/i.test(n) && /(transl|english|meaning)/i.test(n)], ["fxp", (n: string) => /(exam|sent)/i.test(n) && /pin/i.test(n) && !/with/i.test(n)]] as const) {
    const s = $(id);
    s.innerHTML = "";
    s.add(new Option("(none)", "-1"));
    g.fields.forEach((n, i) => s.add(new Option(n, String(i))));
    const k = g.fields.findIndex(test);
    s.value = k >= 0 ? String(k) : "-1";
  }
  const sg = $("fg");
  sg.innerHTML = "";
  sg.add(new Option("(none)", "-1"));
  g.fields.forEach((n, i) => sg.add(new Option(n, String(i))));
  const hg = g.fields.findIndex((n, i) => /^id$/i.test(n) || g.rows.slice(0, 5).every(r => /^B\d+L\d+/i.test(r[i] || "")));
  sg.value = hg >= 0 ? String(hg) : "-1";
  const sp = $("fps");
  sp.innerHTML = "";
  sp.add(new Option("(none)", "-1"));
  g.fields.forEach((n, i) => sp.add(new Option(n, String(i))));
  const hp = g.fields.findIndex(n => /^pos$|part.?of.?speech|word.?(class|type)/i.test(n));
  sp.value = hp >= 0 ? String(hp) : "-1";
  preview();
}

function preview(): void {
  const g = groups[$("grp").value as unknown as number];
  const na = g.rows.filter(r => (r.audio || []).some(n => n in media)).length;
  $("pv").textContent = "Audio found for " + na + " of " + g.rows.length + " notes" + (zipRef && !Object.keys(media).length ? " (no media in this file)" : "") + ".\nPreview:\n" + g.rows.slice(0, 3).map(r => [r[$("fh").value as unknown as number], r[$("fp").value as unknown as number], r[$("fe").value as unknown as number]].join("  |  ")).join("\n");
  imCount();
}
$("grp").onchange = fillFields;
(["fh", "fp", "fe"] as const).forEach(i => $(i).onchange = preview);
/* one import at a time: a second click (or Enter) while it saves would add the deck twice. More books installs with this too */
$("save").onclick = async () => {
  const b = $("save");
  if (b.disabled && !ghInst) {
    return;
  }
  b.disabled = true;
  try {
    await importSave();
  }
  finally {
    b.disabled = false;
  }
};
async function importSave() {
  const g = groups[$("grp").value as unknown as number];
  const a = $("fh").value as unknown as number;
  const b = $("fp").value as unknown as number;
  const c = $("fe").value as unknown as number;
  const xi = +$("fx").value;
  const xei = +$("fxe").value;
  const xpi = +$("fxp").value;
  const gi = +$("fg").value;
  const psi = +$("fps").value;
  const srt = gi >= 0 ? g.rows.slice().sort((p, q) => String(p[gi] || "") < String(q[gi] || "") ? -1 : String(p[gi] || "") > String(q[gi] || "") ? 1 : 0) : g.rows;
  const cards = srt.map(r => {
    const k: Card = { h: r[a] || "", p: r[b] || "", e: r[c] || "", x: xi >= 0 ? (r[xi] || "") : "", xe: xei >= 0 ? (r[xei] || "") : "", xp: xpi >= 0 ? (r[xpi] || "") : "", g: gi >= 0 ? lessonOf(r[gi]) : "", a: (r.audio || []).find(n => n in media) || "" };
    /* word type (part of speech): the deck's field, or "Name" for a word tagged Name that has none */
    const tg = r.tags || [];
    const ps = (psi >= 0 ? posClean(r[psi]) : "") || (tg.includes("Name") ? "Name" : "");
    if (ps) {
      k.ps = ps;
    }
    if (tg.includes("Character")) {
      k.nm = 1;
    }
    return k;
  }).filter(x => x.h && (x.p || x.e));
  if (!cards.length) {
    void uiAlert("No usable cards", "None of the notes have both a hanzi field and a pinyin or English field. Check the field choices above.");
    return;
  }
  const name = $("dn").value || "My deck";
  const all = await dbAll("decks");
  /* the same book, even if it was renamed since it was installed */
  const old = all.find(d => d.name.toLowerCase() === name.toLowerCase()) || all.find(d => String(d.src || "").toLowerCase() === name.toLowerCase());
  const ans = !!old && await uiConfirm("Update “" + old.name + "”?", "A deck with this name already exists. Update it with this file and keep your progress, or save this as a separate copy.", { ok: "Update it", cancel: "Save a copy", zi: "冊" });
  if (ans === null) {
    // closed without choosing: nothing is saved, the form stays as it was
    return;
  }
  const upd = ans;
  const id = upd ? old!.id : "d" + Date.now();
  /* a separate copy gets its own name ("Book (2)"): two decks with one name would share their progress in sync */
  let nm = name;
  if (old && !upd) {
    const taken = new Set(all.map(d => d.name.toLowerCase()));
    for (let k = 2; taken.has(nm.toLowerCase()); k++) {
      nm = name + " (" + k + ")";
    }
  }
  const names = [...new Set(cards.map(x => x.a).filter(Boolean))] as string[];
  try {
    const recs: MediaRec[] = [];
    let i = 0;
    const bar = $("ibar");
    const setB = (f: number) => {
      bar.classList.remove("hid");
      (bar.firstChild as HTMLElement).style.width = Math.round(f * 100) + "%";
    };
    for (const n of names) {
      $("msg").textContent = "Saving audio " + (++i) + " / " + names.length + "…";
      setB(.85 * i / Math.max(1, names.length));
      recs.push({ id: id + "|" + n, d: await zipBytes(n), t: mime(n) });
    }
    const hz = [...new Set(cards.flatMap(k => [...k.h]).filter(ch => CJK.test(ch) && ("hanzi_writer_" + ch + ".json") in media))];
    let j = 0;
    for (const ch of hz) {
      if (++j % 100 === 0) {
        $("msg").textContent = "Saving stroke data " + j + " / " + hz.length + "…";
        setB(.85 + .15 * j / hz.length);
      }
      recs.push({ id: id + "|hw|" + ch, d: await zipBytes("hanzi_writer_" + ch + ".json"), t: "application/json" });
    }
    await putMany("media", recs);
    const np: Prog = { id, c: {}, m: {} };
    if (upd) {
      const op: Partial<Prog> = (await dbGet("prog", id)) || { c: {} };
      /* progress moves with each card's key: the new file may hold the cards in another order */
      const remap = <T,>(src: Record<string, T>, dst: Record<string, T>) => {
        const m = new Map();
        old!.cards.forEach((k, i) => {
          if (src[i]) {
            m.set(kk(k), src[i]);
          }
        });
        cards.forEach((k, i) => {
          const r = m.get(kk(k));
          if (r) {
            dst[i] = r;
          }
        });
      };
      remap(op.c || {}, np.c);
      for (const md in (op.m || {})) {
        np.m![md] = {};
        remap(op.m![md], np.m![md]);
      }
      /* notes and the reset time belong to the deck too */
      if (op.u) {
        np.u = {};
        remap(op.u, np.u);
      }
      if (op.rs) {
        np.rs = op.rs;
      }
    }
    /* src: the name sync knows this deck by; it stays the same when the deck is renamed or updated */
    /* pre: installed from More books (ghInstall runs this same import) or a file of your own; an update keeps it */
    const nd: Deck = { id, name: upd ? old!.name : nm, src: (upd && (old!.src || old!.name)) || nm, cards, pre: upd && old!.pre !== undefined ? old!.pre : ghInst };
    /* the people's names and any labels the file didn't have (offline: added later, when the app starts) */
    const meta = await deckMetaGet();
    if (meta) {
      deckMetaApply(nd, meta);
    }
    if (upd) {
      await acMoveNote(id, old!.cards.map(kk), nd.cards.map(kk));
    }
    await dbPut("decks", nd);
    await dbPut("prog", np);
    await acMove();
    /* the open book's copies in memory are from before the update (old card order): replace them, or the next save
       or sync would write the old progress back over the new one */
    if (prog && prog.id === id) {
      prog = np;
    }
    if (deck && deck.id === id) {
      deck = nd;
    }
    markLive(nd.name);
    $("msg").textContent = "";
    $("ibar").classList.add("hid");
    /* from Add a deck: back to the list of books; a book installed from a list stays where it was */
    if (!$("imp").classList.contains("hid")) {
      impDone(nd, upd);
    } else {
      void redraw();
    }
  }
  catch (err: any) {
    $("msg").textContent = "Couldn’t save: " + err.message;
  }
}
