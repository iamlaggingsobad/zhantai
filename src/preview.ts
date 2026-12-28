/* LearnTW · Marks the preview copy of the site so it can't be mistaken for the live one.
   CI uploads one build, shows it at the preview link (next.zhantai-app.pages.dev, or pr-N.zhantai-app… for a pull request), and
   Approve makes that same build live. So the build can't know which it is: the page checks its own address.
   Preview: named "Zhàntái Next" (tab, Home Screen, installed app), its own icons (ink seal on construction yellow with
   a hazard band), a yellow status bar, and a yellow 施工中 ("under construction") strip at the top with a black and
   yellow hazard edge, the version and build. The tab bar gets a hazard edge and the loading screen
   turns yellow (css/base.css, css/shell.css; canvas board MT17). Each address keeps its own books, progress and
   offline copy; sign-in syncs the same account as live, so the strip says so. */

/* a phone preview of unfinished work (scripts/preview-phone.mjs): the API refuses its address, so nothing syncs */
const WIP = /^wip-/.test(location.hostname);
/* preview links are "<alias>.zhantai-app.pages.dev" (and, until the old address closes, "<alias>-learntw.<account>.workers.dev");
   "pv" in localStorage forces it (tests run on localhost) */
const PREVIEW = /^(next|pr-\d+|wip-[a-z0-9-]+)(-learntw\.|\.zhantai-app\.)/.test(location.hostname) || (() => {
  try {
    return localStorage.getItem("pv") === "1";
  } catch {
    return false;
  }
})();
const PREVIEW_BAR = "#ffd100";
/* the owner's Next app (markAdmin): the strip's colours swapped, so it can't be taken for a tester's */
const ADMIN_BAR = "#24231f";
let pvAdmin = false;
const pvBar = () => (pvAdmin ? ADMIN_BAR : PREVIEW_BAR);
/* the strip, yellow status bar and hazard edges can be hidden, to see the preview just as the live app will look;
   the × on the strip hides them, Settings › Testing brings them back. The tab title and icons stay "Next". */
function pvHidden() {
  try {
    return localStorage.getItem("pvHide") === "1";
  } catch {
    return false;
  }
}
function pvLook() {
  return PREVIEW && !pvHidden();
}
function setPvLook(on: boolean) {
  try {
    if (on) {
      localStorage.removeItem("pvHide");
    } else {
      localStorage.setItem("pvHide", "1");
    }
  } catch {
    /* private mode: it still changes for this visit */
  }
  document.documentElement.classList.toggle("preview", on);
  const m = document.querySelector<HTMLMetaElement>('meta[name=theme-color]');
  if (m && on) {
    m.content = pvBar();
  }
  /* only ever runs from a tap, once session.ts (paintTheme: the live colour) has loaded */
  if (!on) {
    paintTheme();
  }
}
/* the commit the build came from (scripts/build.mjs), "dev" when built without git */
const APP_BUILD = (document.querySelector<HTMLMetaElement>('meta[name="app-build"]') || {} as { content?: string }).content || "dev";
/* the version as shown: a Next or phone preview build's own (v1.12.0-next.7), else app-version. For display, and sent
   (as APP_FULL) with error reports and syncs so the admin panel can tell Next from live; updates go by app-version */
const APP_LABEL = (document.querySelector<HTMLMetaElement>('meta[name="app-label"]') || {} as { content?: string }).content || (document.querySelector<HTMLMetaElement>('meta[name="app-version"]') || {} as { content?: string }).content || "";
/* APP_LABEL and the commit: v1.12.0-next.7+abc1234 (a build without git, or "dev", has no commit) */
const APP_FULL = APP_LABEL + (/^[0-9a-f]{7,40}$/.test(APP_BUILD.split(" ")[0]) ? "+" + APP_BUILD.split(" ")[0] : "");

/* the version badge under the logo (Settings on a phone, the sidebar on a computer): always shown, no way to hide it,
   so a tester can hide the strip (which takes height) and still tell the builds apart. Release: 版本 on a blue
   station-code tag; Next: 施工中 on hazard yellow with a hazard edge; the owner's unlocked Next: a locked 管理 on ink in a yellow frame
   (css/base.css) */
function paintBadge() {
  const kind = pvAdmin ? "admin" : PREVIEW ? "next" : "rel";
  const zh = { rel: "版本", next: "施工中", admin: "管理" }[kind];
  const en = { rel: "Version", next: WIP ? "Preview" : "Next", admin: "Admin" }[kind];
  const commit = APP_BUILD.split(" ")[0];
  const c = kind !== "rel" && commit !== "dev" ? commit : "";
  const v = APP_LABEL + (c ? " · " + c : "");
  document.querySelectorAll<HTMLElement>(".vb").forEach(b => {
    b.className = "vb vb-" + kind;
    b.ariaLabel = en + " " + v;
    const z = b.querySelector(".vb-z")!;
    z.textContent = zh;
    /* admin: a lock, like a staff-only door, so it reads apart from Next's hazard tag at a glance */
    if (kind === "admin") {
      z.insertAdjacentHTML("afterbegin", '<svg class="i" aria-hidden="true"><use href="#i-lock"/></svg>');
    }
    /* the version and the commit, each kept whole: the commit drops under the version when both don't fit */
    const vv = b.querySelector(".vb-v")!;
    vv.textContent = "";
    const s1 = document.createElement("span");
    s1.textContent = APP_LABEL;
    vv.append(s1);
    if (c) {
      const s2 = document.createElement("span");
      s2.className = "vb-c";
      s2.textContent = c;
      vv.append(s2);
    }
  });
}
function markPreview() {
  paintBadge();
  if (!PREVIEW) {
    return;
  }
  const root = document.documentElement;
  if (!pvHidden()) {
    root.classList.add("preview");
  }
  document.title = "Zhàntái Next";
  /* Chrome reads the manifest when it offers to install, and Safari the icon and title when added to the Home
     Screen: both after this runs */
  document.querySelector<HTMLLinkElement>('link[rel="manifest"]')!.href = "manifest-next.json";
  document.querySelectorAll<HTMLLinkElement>('link[rel="icon"]').forEach(l => {
    l.href = l.sizes.value === "64x64" ? "icons/next-favicon-64.png" : "icons/next-favicon-192.png";
  });
  document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]')!.href = "icons/next-apple-touch-icon.png";
  document.querySelector<HTMLMetaElement>('meta[name="apple-mobile-web-app-title"]')!.content = "Zhàntái Next";
  const m = document.querySelector<HTMLMetaElement>('meta[name=theme-color]');
  if (m && pvLook()) {
    m.content = PREVIEW_BAR;
  }
  const bar = document.createElement("div");
  bar.id = "pvbar";
  bar.setAttribute("role", "note");
  const t1 = document.createElement("div");
  t1.className = "pv1";
  const tag = document.createElement("span");
  tag.className = "pvz";
  tag.lang = "zh-Hant";
  tag.textContent = "施工中";
  const rest = document.createElement("span");
  rest.textContent = ` Under construction · Next ${APP_LABEL} · ${APP_BUILD}`;
  const real = document.createElement("span");
  real.className = "pvw";
  real.textContent = WIP ? " · no sync" : " · syncs your real account";
  t1.append(tag, rest, real);
  const t2 = document.createElement("div");
  t2.className = "pv2";
  t2.textContent = WIP ? "Unfinished work, to try out. No sign-in or sync here." : "The next version, being tested. Syncs your real account.";
  const x = document.createElement("button");
  x.type = "button";
  x.className = "pvx";
  x.ariaLabel = x.title = "Hide the preview strip";
  x.innerHTML = '<svg class="i" aria-hidden="true"><use href="#i-x"/></svg>';
  x.onclick = () => {
    setPvLook(false);
    toast("Preview strip hidden. Settings › Testing brings it back.");
  };
  bar.append(t1, t2, x);
  document.body.prepend(bar);
}
/* Next on a device with the owner's unlock (sandbox.ts, sbxInit): a dark 管理 Admin strip, status bar, tab bar edge and
   tab title. Hiding the preview strip hides these too (the title stays). */
function markAdmin() {
  const tag = document.querySelector("#pvbar .pvz");
  if (!tag || pvAdmin) {
    return;
  }
  pvAdmin = true;
  document.documentElement.classList.add("admin");
  document.title = "Zhàntái Next · Admin";
  paintBadge();
  tag.textContent = "管理";
  tag.nextElementSibling!.textContent = ` Admin · Next ${APP_LABEL} · ${APP_BUILD}`;
  const m = document.querySelector<HTMLMetaElement>('meta[name=theme-color]');
  if (m && pvLook()) {
    m.content = ADMIN_BAR;
  }
}
markPreview();
