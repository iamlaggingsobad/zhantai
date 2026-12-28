/* LearnTW · What's new: a note on the home page once after each update, and every version's changes in Settings.
   The lines are CHANGES, from js/changelog.js (the build makes it from CHANGELOG.md). */

/* the note shows at most this many lines; the rest are one tap away in Settings */
const WN_MAX = 5;
/* plain words for the CHANGELOG.md sections */
const WN_CAT: Record<string, string> = { Added: "New", Changed: "Changed", Removed: "Removed", Fixed: "Fixed", Security: "Security" };
const WN_MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/* "v1.2.3" → [1, 2, 3]; null for anything else (such as the old "v76") */
const semv = (v: unknown) => {
  const m = /^v(\d+)\.(\d+)\.(\d+)$/.exec(String(v || ""));
  return m ? [+m[1], +m[2], +m[3]] : null;
};

/* both must be vX.Y.Z: < 0 when a is older than b */
function vCmp(a: string, b: string) {
  const x = semv(a);
  const y = semv(b);
  for (let i = 0; i < 3; i++) {
    if (x![i] !== y![i]) {
      return x![i] - y![i];
    }
  }
  return 0;
}

/* "2026-12-04" → "4 Dec 2026", the same on every phone whatever its language */
const wnDate = (d: string) => {
  const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(d || "");
  return m ? (+m[3]) + " " + WN_MON[+m[2] - 1] + " " + m[1] : "";
};
const wnLines = (c: Change) => c.s.flatMap(x => x[1]);
const wnAll = () => (typeof CHANGES === "undefined" ? [] : CHANGES).filter(c => semv(c.v));

function wnEl<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string | null) {
  const e = document.createElement(tag);
  if (cls) {
    e.className = cls;
  }
  if (text != null) {
    e.replaceChildren(...zhRuns(text));
  }
  return e;
}

/* The versions the note covers: newer than the one this device last ran, up to this one. A copy that last ran a
   version from before the note existed (no seenV, or an old "v76") only hears about this one. */
function wnSince(seen: string, now: string) {
  if (!semv(now)) {
    return [];
  }
  if (!semv(seen)) {
    return wnAll().filter(c => c.v === now);
  }
  return wnAll().filter(c => vCmp(c.v, seen) > 0 && vCmp(c.v, now) <= 0);
}

/* On start: the note, once per update. Saved as seen as soon as it shows, so it never comes back after a reload.
   ranBefore: an older version's service worker was already running this page, so this isn't a first install. */
async function whatsNew(now: string, ranBefore: boolean) {
  const seen = LS.get("seenV", "");
  if (seen === now || !semv(now)) {
    return;
  }
  /* the page is newer than the list of changes it loaded (a reload during an update can pair the new page with an
     old js/changelog.js): don't mark this version seen without its note; the next start has the right list */
  const top = wnAll()[0];
  if (top && vCmp(top.v, now) < 0) {
    return;
  }
  LS.set("seenV", now);
  /* a browser that won't keep it would show the note on every start: better none */
  if (lsHeld.delete("seenV") || LS.get("seenV", "") !== now) {
    return;
  }
  if (!seen && !ranBefore) {
    /* a first install has nothing new to tell; a device that already has a book ran an older version (the service
       worker can be missing: a browser that blocks it, or the app opened from a file) */
    let n = 0;
    try {
      n = (await dbKeys("decks")).length;
    }
    catch (e) {
    }
    if (!n) {
      return;
    }
  }
  const list = wnSince(seen, now).filter(c => wnLines(c).length);
  if (list.length) {
    showWhatsNew(now, list);
  }
}

function showWhatsNew(now: string, list: Change[]) {
  const box = $("wnb");
  box.textContent = "";
  $("wnt").textContent = "Updated to " + now;
  let left = WN_MAX;
  let more = 0;
  for (const c of list) {
    const L = wnLines(c);
    if (left <= 0) {
      more += L.length;
      continue;
    }
    /* after skipping versions, each one gets its number */
    if (list.length > 1) {
      box.append(wnEl("p", "wn-v", c.v));
    }
    const ul = wnEl("ul");
    L.slice(0, left).forEach(t => ul.append(wnEl("li", "", t)));
    box.append(ul);
    more += Math.max(0, L.length - left);
    left -= Math.min(left, L.length);
  }
  if (more) {
    box.append(wnEl("p", "wn-m", "And " + more + " more under All changes."));
  }
  $("wn").classList.remove("hid");
}
const hideWhatsNew = () => $("wn").classList.add("hid");
$("wnx").onclick = hideWhatsNew;
$("wnall").onclick = () => {
  hideWhatsNew();
  openSettings("new");
  const s = $("wnset");
  const d = s.querySelector("details");
  if (d) {
    d.open = true;
  }
  /* after the sheet has laid out */
  setTimeout(() => s.scrollIntoView({ block: "start" }), 80);
};

/* Settings › What's new: every version, newest first; the newest is open. Built once, the first time it's needed. */
function paintChanges() {
  const box = $("wnl");
  if (box.childElementCount) {
    return;
  }
  /* on Next: what testers can try that isn't in a release yet, on top and open */
  const un = PREVIEW && typeof UNRELEASED !== "undefined" ? UNRELEASED : null;
  if (un) {
    const d = wnEl("details", "wn-un");
    d.open = true;
    const s = wnEl("summary");
    s.append(wnEl("b", "", "Since " + un.since), wnEl("small", "", "On Next only, not released yet"));
    d.append(s);
    for (const [cat, L] of un.s) {
      d.append(wnEl("p", "wnc", WN_CAT[cat] || cat));
      const ul = wnEl("ul");
      L.forEach(t => ul.append(wnEl("li", "", t)));
      d.append(ul);
    }
    box.append(d);
  }
  wnAll().forEach((c, i) => {
    const d = wnEl("details");
    d.open = i === 0 && !un;
    const s = wnEl("summary");
    s.append(wnEl("b", "", c.v), wnEl("small", "", wnDate(c.d)));
    d.append(s);
    if (!c.s.length) {
      d.append(wnEl("p", "wnc", "Small fixes behind the scenes."));
    }
    for (const [cat, L] of c.s) {
      d.append(wnEl("p", "wnc", WN_CAT[cat] || cat));
      const ul = wnEl("ul");
      L.forEach(t => ul.append(wnEl("li", "", t)));
      d.append(ul);
    }
    box.append(d);
  });
}
