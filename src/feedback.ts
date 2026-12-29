/* LearnTW · Settings › Send feedback: a message, an optional screenshot and, if the person keeps it on, app details
   they can read before sending (build, browser, screen, recent errors; in the sandbox, its event log too).
   Sent to POST /feedback (server/src/feedback.ts), read in the admin panel's Feedback tab. No sign-in needed, and
   no progress, account or device id goes with it.
   Offline, or when the server is busy, the message waits in localStorage (fbQ) and goes out when the app is online
   again: on start, and on the browser's "online" event.
   The same form is Help with my account (kind "help"), for someone who can't get in: from its own row in Settings, the
   sign-in page and the sync code page, signed out too. It also asks which account and how to answer, takes three
   pictures, and goes to POST /help (server/src/help.ts), the words first and then each picture. It never waits on the
   device: it holds private details, and the phone may be shared. Sending it changes no account. */

/* the server's caps (server/src/feedback.ts): message length, and a screenshot's data URL */
const FB_TEXT = 4000;
const FB_IMAGE = 690_000;
/* waiting messages: at most this many, each for at most two weeks */
const FB_QMAX = 5;
const FB_QDAYS = 14;

interface FbQueued {
  t: number;
  r: FeedbackReport;
}

/* pictures with a help message, and with feedback */
const HM_PICS = 3;
const FB_PICS = 1;
/* what may put it right at once, by what they need */
const HM_TIP: Record<string, string> = {
  code: "Still signed in on another phone or computer? Its Settings, Sync and backup, Sync code shows your code.",
  google: "Also have a sync code for this account? It opens the same progress: Sync and backup, I have a code.",
  gone: "First check that Settings shows the account you used before. A saved backup file brings progress back too.",
};

interface FbPic {
  /** the shrunk picture, a data URL */
  d: string;
  /** its number with the message it was sent with */
  n?: number;
}
let fbPics: FbPic[] = [];
/* where Back goes from the form: the page it was opened from */
let fbSrc: SetPage = "main";
const fbFrom = () => fbSrc;
/* pictures can be added (GET /help) */
let hmRoom = true;
/* the message being sent: the same id while its words stay the same, so sending again never stores it twice */
let hmNow: { q: string; words: string } | null = null;

const fbOn = () => typeof CLOUD !== "undefined" && !!CLOUD.api;

function fbQueue(): FbQueued[] {
  try {
    const a = JSON.parse(localStorage.getItem("fbQ") || "[]") as FbQueued[];
    return Array.isArray(a) ? a.filter(x => x && x.r && Date.now() - x.t < FB_QDAYS * 864e5) : [];
  }
  catch (e) {
    return [];
  }
}

/* false: the browser wouldn't keep it (storage full or blocked) */
function fbSave(list: FbQueued[]): boolean {
  try {
    if (list.length) {
      localStorage.setItem("fbQ", JSON.stringify(list.slice(-FB_QMAX)));
    } else {
      localStorage.removeItem("fbQ");
    }
    return true;
  }
  catch (e) {
    return false;
  }
}

/* puts a message in the queue; when storage is too full for its screenshot, keeps the words without it */
function fbKeep(r: FeedbackReport): boolean {
  if (fbSave([...fbQueue(), { t: Date.now(), r }])) {
    return true;
  }
  if (!r.i) {
    return false;
  }
  const words: FeedbackReport = { ...r };
  delete words.i;
  return fbSave([...fbQueue(), { t: Date.now(), r: words }]);
}

/* a random id, so a retry after a lost answer is stored once */
function fbId(): string {
  const b = new Uint8Array(12);
  crypto.getRandomValues(b);
  return "f" + [...b].map(x => x.toString(36).padStart(2, "0")).join("");
}

/* what goes with the message when "Include app details" is on: shown in the form before sending */
async function fbDetails(): Promise<string> {
  const standalone = matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  const out = [
    "Zhàntái " + (typeof APP_FULL === "string" ? APP_FULL : ERR_V) + " on " + location.hostname,
    errBrowser() + " · " + screen.width + "x" + screen.height + " @" + (devicePixelRatio || 1) + "x · " + (standalone ? "installed app" : "browser tab") + " · " + (navigator.onLine ? "online" : "offline") + " · " + navigator.language,
    "Recent errors: " + (errRecent.length ? "" : "none"),
    ...errRecent.map(e => "  " + e),
  ];
  /* in the sandbox: its own diagnostics, with the event log (sync, saves, network) */
  if (typeof sbxOn === "function" && sbxOn()) {
    try {
      out.push("", await sbxDiag());
    }
    catch (e) {
    }
  }
  return errScrub(out.join("\n")).slice(0, 6000);
}

/* a picked image, made small enough to send: JPEG, at most 1280 px on its longer side (960 if that is still too big) */
async function fbShrink(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    for (const [side, q] of [[1280, 0.72], [960, 0.6], [720, 0.5]]) {
      const k = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(img.naturalWidth * k));
      c.height = Math.max(1, Math.round(img.naturalHeight * k));
      const g = c.getContext("2d")!;
      /* a transparent PNG gets a white page under it, not black */
      g.fillStyle = "#fff";
      g.fillRect(0, 0, c.width, c.height);
      g.drawImage(img, 0, 0, c.width, c.height);
      const d = c.toDataURL("image/jpeg", q);
      if (d.length <= FB_IMAGE && d.startsWith("data:image/jpeg")) {
        return d;
      }
    }
    throw new Error("too big");
  }
  finally {
    URL.revokeObjectURL(url);
  }
}

/* "sent", "kept" (offline, busy: waits in the queue) or the server's reason for refusing it */
async function fbPost(r: FeedbackReport): Promise<"sent" | "kept" | string> {
  let res: Response;
  try {
    res = await fetch(CLOUD.api.replace(/\/$/, "") + "/feedback", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(r), credentials: "omit" });
  }
  catch (e) {
    return "kept";
  }
  if (res.ok) {
    return "sent";
  }
  if (res.status === 429 || res.status >= 500) {
    return "kept";
  }
  const j = await res.json().catch(() => ({})) as { error?: string };
  return j.error || "refused (" + res.status + ")";
}

let fbFlushing = false;
/* sends the waiting messages, oldest first; stops at the first that has to wait again */
async function fbFlush() {
  if (fbFlushing || !fbOn() || !navigator.onLine) {
    return;
  }
  fbFlushing = true;
  try {
    let q = fbQueue();
    let sent = 0;
    while (q.length) {
      const res = await fbPost(q[0].r);
      if (res === "kept") {
        break;
      }
      /* sent, or refused for good (a bad field): either way it leaves the queue */
      q = q.slice(1);
      fbSave(q);
      if (res === "sent") {
        sent++;
      }
    }
    fbSave(q);
    if (sent) {
      toast(sent === 1 ? "Your feedback was sent" : sent + " feedback messages were sent");
    }
  }
  finally {
    fbFlushing = false;
  }
}

const fbKind = () => (document.querySelector<HTMLInputElement>('input[name="fbk"]:checked') || { value: "other" }).value;
const fbHelp = () => fbKind() === "help";
const fbShow = (e: Element, on: boolean) => e.classList.toggle("hid", !on);
const fbMax = () => fbHelp() ? HM_PICS : FB_PICS;

function fbStatus(t: string) {
  $("fbst").textContent = t;
}

/* the box over Send when it didn't go; "" takes it away */
function fbStop(title: string, body = "", icon = "info") {
  fbShow($("fbx"), !!title);
  $("fbxt").textContent = title;
  $("fbxp").textContent = body;
  $("fbxi").setAttribute("href", "#i-" + icon);
}

/* a field that has to be filled in or changed first; "" when it is fine */
function fbErr(id: "hmwho" | "hmto" | "fbm", t: string) {
  const e = $((id + "e") as "hmwhoe");
  e.textContent = t;
  fbShow(e, !!t);
  $(id).classList.toggle("no", !!t);
  $(id).setAttribute("aria-invalid", t ? "true" : "false");
}

/* something written like a sync code, or 20 characters that are one: nobody should send it (server/src/help.ts too) */
function fbHoldsCode(t: string): boolean {
  if (/(?:^|[^0-9a-z])(?:[0-9a-z]{4}[-\u2010-\u2015]){4}[0-9a-z]{4}(?![0-9a-z])/i.test(t)) {
    return true;
  }
  return [...t.match(/[0-9a-z]{20}/gi) || [], ...t.match(/(?:[0-9a-z]{4} ){4}[0-9a-z]{4}/gi) || []].some(x => codeState(x) === "ok");
}

function paintPics() {
  const ul = $("fbpics");
  const max = fbMax();
  const on = !fbHelp() || hmRoom;
  ul.textContent = "";
  fbPics.slice(0, on ? max : 0).forEach((p, i) => {
    const li = document.createElement("li");
    li.innerHTML = '<img><button type="button" data-rm><span>' + ic("x") + "</span></button><small></small>";
    const img = li.querySelector("img")!;
    img.src = p.d;
    img.alt = "Picture " + (i + 1);
    const b = li.querySelector("button")!;
    b.setAttribute("aria-label", "Remove picture " + (i + 1));
    b.onclick = () => {
      fbPics.splice(fbPics.indexOf(p), 1);
      paintPics();
      (document.getElementById("fbadd") || $("fbm")).focus();
    };
    li.querySelector("small")!.textContent = Math.max(1, Math.round(p.d.length * 0.75 / 1000)) + " KB";
    ul.append(li);
  });
  if (on && fbPics.length < max) {
    const li = document.createElement("li");
    li.innerHTML = '<button type="button" class="hm-add" id="fbadd">' + ic("plus") + (fbPics.length ? "Add" : "Add picture") + "</button>";
    li.querySelector("button")!.onclick = () => $("fbfile").click();
    ul.append(li);
  }
  $("fbpl").textContent = fbHelp() ? "Pictures that show it’s yours" : "Picture";
  $("fbps").textContent = !fbHelp()
    ? "A screenshot, if it helps."
    : on
      ? "Up to 3, if you have any, like an old screenshot of your ID card in the app. No passports or real ID cards. Only the person who makes Zhàntái sees them, and they’re deleted within 30 days."
      : "Pictures can’t be added right now. Your message still goes through, and you can send pictures once you get an answer.";
}

async function paintFeedback() {
  const h = fbHelp();
  document.querySelectorAll("#fbf .hm-ac").forEach(e => fbShow(e, h));
  $("fbin").textContent = h
    ? "It goes straight to the person who makes Zhàntái, who reads it and answers you. Sending it doesn’t change or unlock an account."
    : "A problem, an idea or a question? It goes straight to the person who makes Zhàntái. To get an answer, add your email.";
  $("sp-fb").dataset.t = h ? "Help with my account" : "Send feedback";
  if (setPg === "fb") {
    $("sett").textContent = $("sp-fb").dataset.t!;
    document.querySelectorAll<HTMLElement>("#sp-main [data-go]").forEach(e => {
      if (setWide.matches && e.dataset.go === setRowOf("fb")) {
        e.setAttribute("aria-current", "page");
      } else {
        e.removeAttribute("aria-current");
      }
    });
  }
  const tip = HM_TIP[(document.querySelector<HTMLInputElement>('input[name="hmn"]:checked') || { value: "" }).value];
  fbShow($("hmtip"), h && !!tip);
  $("hmtipt").textContent = tip || "";
  $("fbml").textContent = h ? "What happened?" : "Your message";
  $("fbm").placeholder = h ? "It helps to say which books you study, when you started and what you used it on." : "What happened, or what would help?";
  $("fbgo").textContent = "Send";
  paintPics();
  const n = fbQueue().length;
  if (!h && n && !$("fbst").textContent) {
    fbStatus(n === 1 ? "One message is waiting to be sent." : n + " messages are waiting to be sent.");
  } else if (h && /waiting to be sent/.test($("fbst").textContent || "")) {
    fbStatus("");
  }
  $("fbdp").textContent = $("fbd").checked ? await fbDetails() : "Nothing: app details are off.";
}

/* the form, for feedback or for help; words already typed stay, as long as nothing was sent */
function fbOpen(k: "bug" | "help", src: SetPage) {
  fbSrc = src;
  fbShow($("fbf"), true);
  fbShow($("fbok"), false);
  fbStop("");
  fbStatus("");
  if ((k === "help") !== fbHelp()) {
    document.querySelector<HTMLInputElement>('input[name="fbk"][value="' + k + '"]')!.checked = true;
  }
  void paintFeedback();
  openSettings("fb");
  if (k === "help") {
    void hmAsk();
  }
}

/* before anyone types: are help messages taken now, and is there room for pictures? Offline, that shows on Send */
async function hmAsk() {
  const r = await hmCall("GET", "/help");
  if (!fbHelp()) {
    return;
  }
  if (r.status === 503 || r.status === 404) {
    fbStop("Help messages are off right now", "Please try again later.", "clock");
  } else if (r.ok && r.room) {
    hmRoom = r.room.pics;
    paintPics();
  }
}

/* status 0: no answer */
async function hmCall(method: "GET" | "POST", path: string, body?: HelpReport | HelpPicBody): Promise<{ ok: boolean; status: number; error: string; room?: HelpRoom }> {
  try {
    const res = await fetch(CLOUD.api.replace(/\/$/, "") + path, body ? { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), credentials: "omit" } : { credentials: "omit" });
    const j = await res.json().catch(() => ({})) as { error?: string; pics?: boolean };
    return { ok: res.ok, status: res.status, error: j.error || "", room: typeof j.pics === "boolean" ? { pics: j.pics } : undefined };
  }
  catch (e) {
    return { ok: false, status: 0, error: "" };
  }
}

function fbBusy(on: boolean) {
  $("fbgo").disabled = on;
  $("fbgo").textContent = on ? "Sending…" : "Send";
  fbShow($("fbg"), on && fbHelp());
  if (!on) {
    fbStatus("");
  }
}
const fbBar = (p: number) => ($("fbg").firstElementChild as HTMLElement).style.setProperty("--p", String(p));

/* sent (or kept for later): the form empties, and says what happens next */
function fbDone(title: string, body: string, to = "") {
  for (const id of ["hmwho", "hmto", "fbm"] as const) {
    $(id).value = "";
    fbErr(id, "");
  }
  document.querySelectorAll<HTMLInputElement>('input[name="hmn"]').forEach(i => i.checked = false);
  fbPics = [];
  hmNow = null;
  fbShow($("fbf"), false);
  fbShow($("fbok"), true);
  $("fbokt").textContent = title;
  const p = $("fbokp");
  p.textContent = body;
  if (to) {
    const b = document.createElement("b");
    b.textContent = to;
    p.prepend("The answer comes to ", b, ". ");
  }
  fbShow($("fbokq"), !!to);
  $("set").querySelector(".sh-b")!.scrollTop = $("sp-fb").scrollTop = 0;
  $("fbokt").focus({ preventScroll: true });
}

/* the words, then each picture on its own: one that fails is tried twice more, and Send again sends only what's missing */
async function hmSend() {
  const w = $("hmwho").value.trim();
  const r = $("hmto").value.trim();
  const m = $("fbm").value.trim();
  const n = (document.querySelector<HTMLInputElement>('input[name="hmn"]:checked') || { value: "" }).value as HelpNeed;
  const words = JSON.stringify([n, w, r, m]);
  if (!hmNow || hmNow.words !== words) {
    hmNow = { q: fbId(), words };
    fbPics.forEach(p => delete p.n);
  }
  const q = hmNow.q;
  const pics = hmRoom ? fbPics.slice(0, HM_PICS) : [];
  fbStop("");
  fbBusy(true);
  fbStatus("Sending your message");
  fbBar(0.5 / (1 + pics.length));
  const res = await hmCall("POST", "/help", { q, n, w, r, m: m.slice(0, FB_TEXT), v: ERR_V, l: ERR_L, b: errBrowser(), d: $("fbd").checked ? await fbDetails() : "" });
  if (!res.ok) {
    fbBusy(false);
    if (res.status === 429 && /today/.test(res.error)) {
      fbStop("That’s the most for today", res.error, "clock");
    } else if (res.status === 429) {
      fbStop("Not sent", "Wait a minute, then press Send again. Everything you wrote is still here.", "clock");
    } else if (res.status === 503 || res.status === 404) {
      fbStop("Help messages are off right now", "Please try again later. Everything you wrote is still here.", "clock");
    } else if (res.status >= 400 && res.status < 500) {
      fbStop("Not sent", res.error || "Something in the message wasn’t accepted.");
    } else {
      fbStop("Not sent", "Check your connection, then press Send again. Everything you wrote is still here.", "wifi-off");
    }
    return;
  }
  let full = !!res.room && !res.room.pics;
  let left = 0;
  for (const [i, p] of pics.entries()) {
    if (p.n !== undefined || full) {
      continue;
    }
    fbStatus("Sending picture " + (i + 1) + " of " + pics.length);
    fbBar((i + 1.5) / (1 + pics.length));
    const num = [0, 1, 2].find(x => !fbPics.some(o => o.n === x))!;
    let a = await hmCall("POST", "/help/pic", { q, n: num, i: p.d });
    for (let t = 0; t < 2 && !a.ok && (a.status === 0 || a.status >= 500); t++) {
      await new Promise(ok => setTimeout(ok, 800));
      a = await hmCall("POST", "/help/pic", { q, n: num, i: p.d });
    }
    if (a.ok) {
      p.n = num;
    } else if (a.status === 409) {
      full = true;
    } else {
      left++;
    }
  }
  fbBusy(false);
  if (left) {
    fbStop("Your message arrived, but not every picture", "Press Send again within an hour to send the rest.", "wifi-off");
    return;
  }
  const lost = full && pics.some(p => p.n === undefined);
  fbDone("Message sent", (lost ? "There was no room for all your pictures, so send them when you get an answer. " : "") + "One person reads these, so give it a few days.", r);
}

$("fbfile").onchange = async () => {
  const f = [...$("fbfile").files || []];
  $("fbfile").value = "";
  const max = fbMax();
  let bad = fbPics.length + f.length > max ? (max === 1 ? "One picture goes with feedback. The rest were left out." : "Three pictures at most. The rest were left out.") : "";
  for (const x of f.slice(0, Math.max(0, max - fbPics.length))) {
    try {
      fbPics.push({ d: await fbShrink(x) });
    }
    catch (e) {
      bad = "Couldn’t use that file. Pick a photo or a screenshot.";
    }
  }
  $("fbpe").textContent = bad;
  fbShow($("fbpe"), !!bad);
  paintPics();
};
$("fbd").onchange = () => void paintFeedback();
document.querySelectorAll<HTMLInputElement>('input[name="fbk"],input[name="hmn"]').forEach(i => i.onchange = () => {
  fbStop("");
  void paintFeedback();
  if (i.name === "fbk" && fbHelp()) {
    void hmAsk();
  }
});
for (const id of ["hmwho", "hmto", "fbm"] as const) {
  $(id).oninput = () => {
    fbErr(id, "");
    fbStatus("");
  };
}
$("fbf").onsubmit = async e => {
  e.preventDefault();
  if ($("fbgo").disabled) {
    return;
  }
  const m = $("fbm").value.trim();
  const h = fbHelp();
  const code = "That looks like a sync code. Take it out before you send.";
  fbErr("hmwho", !h ? "" : !$("hmwho").value.trim() ? "Write the name or email you remember." : fbHoldsCode($("hmwho").value) ? code : "");
  fbErr("hmto", !h ? "" : !$("hmto").value.trim() ? "Without this there’s no way to answer you." : fbHoldsCode($("hmto").value) ? code : "");
  fbErr("fbm", !m ? "Write a few words first." : fbHoldsCode(m) ? code : "");
  const no = document.querySelector<HTMLElement>("#fbf .no");
  if (no) {
    no.focus();
    return;
  }
  if (h) {
    await hmSend();
    return;
  }
  const r: FeedbackReport = { q: fbId(), k: fbKind() as FeedbackKind, m: m.slice(0, FB_TEXT), v: ERR_V, l: ERR_L, b: errBrowser(), d: $("fbd").checked ? await fbDetails() : "" };
  if (fbPics.length) {
    r.i = fbPics[0].d;
  }
  fbStop("");
  fbBusy(true);
  /* older messages first, so they arrive in order */
  await fbFlush();
  const res = fbQueue().length ? "kept" : await fbPost(r);
  fbBusy(false);
  if (res === "sent") {
    fbDone("Message sent", "Thank you! Your feedback was sent.");
  } else if (res !== "kept") {
    fbStop("Not sent", res);
  } else if (fbKeep(r)) {
    fbDone("Saved for later", "Saved. It will be sent when you’re back online.");
  } else {
    fbStop("Not sent", "Couldn’t keep it on this device. Try again when you’re online.", "wifi-off");
  }
};
$("setfb").onclick = () => fbOpen("bug", "main");
$("sethm").onclick = () => fbOpen("help", "main");
$("hmin").onclick = () => fbOpen("help", "sync");
$("hmcode").onclick = () => fbOpen("help", "code");
$("fbokb").onclick = () => {
  fbSrc = "main";
  setPage("main");
};

if (!fbOn()) {
  $("setfb").classList.add("hid");
  $("sethm").classList.add("hid");
}
addEventListener("online", () => void fbFlush());
/* after start-up has settled */
setTimeout(() => void fbFlush(), 8000);
