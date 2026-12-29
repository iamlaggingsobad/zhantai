/* The admin panel's page: plain HTML, CSS and JS, no build step and no outside files (the CSP allows only this site).
   Everything shown is put in with textContent, never as HTML, since nicknames and error messages come from users. */

/* The admin panel's page: plain HTML, CSS and JS, no build step and no outside files (the CSP allows only this site).
   Everything shown is put in with textContent, never as HTML, since nicknames and error messages come from users.
   Style: the app's (css/base.css tokens, light and dark) with Taipei Metro blue (the BL line) as the admin's colour and a
   station-sign band over each page; sidebar on PC (1024 px and wider), tab chips on phones (design canvas, boards AD-*
   and MT15). It installs as its own app ("Zhàntái Admin": manifest and blue 管 seal icons, see index.ts and icons.ts);
   it has no service worker, so nothing is kept offline. */

export const HTML = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex"><title>Zhàntái admin</title>
<meta name="theme-color" content="#f6f4ee" media="(prefers-color-scheme: light)"><meta name="theme-color" content="#131412" media="(prefers-color-scheme: dark)">
<link rel="manifest" href="/manifest.webmanifest" crossorigin="use-credentials">
<link rel="icon" type="image/png" href="/icons/favicon-64.png"><link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">
<meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="ZT Admin">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<link rel="stylesheet" href="/admin.css"></head>
<body><aside id="side"><div class="brand"><span class="mk" aria-hidden="true">管</span><span class="zh">Zhàntái</span> <span class="adm">admin</span></div>
<nav id="tabs" aria-label="Admin"></nav><div id="foot" class="foot"></div></aside>
<div id="col"><header id="top"><h1 id="ttl">Overview</h1><span id="sync" class="pill" hidden></span></header>
<div id="banner" hidden></div><main id="main">Loading…</main></div><div id="toast" role="status" hidden></div>
<script src="/admin.js"></script></body></html>`;

export const CSS = `
:root{color-scheme:light dark;--paper:#f6f4ee;--card:#fff;--ink:#24231f;--mut:#5e5b53;--rule:#e3dfd4;--empty:#8f897d;--l1:#3a7765;
  --adm:#0070bd;--on-adm:#fff;--adm-tx:#005fa3;--band:13%;--soft:#e8e6e0;--bad:#b23a2c;--focus:#2747a0}
@media(prefers-color-scheme:dark){:root{--paper:#131412;--card:#1d1f1b;--ink:#ece9e1;--mut:#a6a398;--rule:#33352f;--empty:#6a6c63;--l1:#6fb39c;
  --adm:#2f8fdb;--on-adm:#131412;--adm-tx:#4da3e8;--band:24%;--soft:#2a2c27;--bad:#e0695a;--focus:#7fa8d6}}
*{box-sizing:border-box}
body{margin:0;font:15px/1.45 "Source Sans 3","Noto Sans TC",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:var(--paper);color:var(--ink);
  min-height:100vh;min-height:100dvh}
button:focus-visible,a:focus-visible,input:focus-visible,summary:focus-visible{outline:3px solid var(--focus);outline-offset:2px}
svg.i{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;flex:none}
/* shell: phone = brand, chips, page; PC = sidebar + page */
#side{padding:calc(14px + env(safe-area-inset-top)) 16px 0;position:sticky;top:0;z-index:3;background:var(--paper)}
.brand{font:900 22px/1.2 "Noto Sans TC",system-ui,sans-serif;padding:0 4px 12px}
.brand{display:flex;align-items:center;gap:10px}
.brand .mk{flex:none;width:30px;height:30px;border-radius:7px;background:var(--adm);color:var(--on-adm);font:900 16px/30px "Noto Sans TC",system-ui,sans-serif;text-align:center;transform:rotate(-6deg)}
.brand .adm{font:600 15px "Source Sans 3",system-ui,sans-serif;color:var(--mut)}
nav{display:flex;gap:8px;overflow-x:auto;scrollbar-width:none;padding-bottom:10px;margin:0 -16px;padding-left:16px;padding-right:16px}
nav::-webkit-scrollbar{display:none}
nav a{flex:none;display:flex;align-items:center;gap:12px;height:40px;padding:0 16px;border-radius:20px;background:var(--card);color:var(--ink);
  text-decoration:none;font-weight:700;font-size:15px}
nav a svg{display:none}
nav a[aria-current=page]{background:var(--adm);color:var(--on-adm)}
.foot{display:none}
#col{padding:6px 16px calc(24px + env(safe-area-inset-bottom));min-width:0}
/* the page title sits in a station-sign band: a light tint of the admin blue with a blue rule under it */
#top{display:flex;justify-content:space-between;align-items:center;gap:12px;margin:4px -16px 14px;padding:12px 16px;
  background:color-mix(in srgb,var(--adm) var(--band),var(--paper));border-bottom:4px solid var(--adm)}
h1{margin:0;font-size:24px;font-weight:700}
h2{font-size:17px;font-weight:700;margin:22px 0 10px}
.tbn{margin-left:auto;min-width:22px;height:22px;padding:0 7px;border-radius:11px;background:var(--bad,#b23a2c);color:#fff;font-size:12.5px;font-weight:700;display:inline-grid;place-items:center;font-variant-numeric:tabular-nums}
/* on a phone each request is a block, so Approve and Decline are in sight */
@media(max-width:699.98px){.reqs :is(table,tbody,tr,td){display:block}.reqs tr:first-child{display:none}.reqs td{border:0!important;padding:4px 12px}.reqs tr+tr{border-top:1px solid var(--rule);padding:8px 0}}
.req{display:grid;gap:4px}.req .note{white-space:pre-wrap;overflow-wrap:anywhere}.req p{margin:0}
.pill{height:30px;padding:0 12px;border-radius:15px;background:var(--card);display:inline-flex;align-items:center;gap:8px;font-size:14px;font-weight:700;white-space:nowrap}
.pill::before{content:"";width:8px;height:8px;border-radius:4px;background:var(--l1)}
.pill.bad{color:var(--bad)}.pill.bad::before{background:var(--bad)}
@media(min-width:1024px){
  body{display:grid;grid-template-columns:248px minmax(0,1fr)}
  #side{height:100vh;height:100dvh;display:flex;flex-direction:column;gap:4px;padding:24px 16px;background:var(--card);border-right:1px solid var(--rule)}
  .brand{font-size:24px;padding:0 10px 22px}
  nav{flex-direction:column;gap:4px;margin:0;padding:0;overflow:visible}
  nav a{height:48px;padding:0 14px;border-radius:10px;background:none;font-weight:600;font-size:16px}
  nav a svg{display:block}
  nav a:hover{background:var(--soft)}
  nav a[aria-current=page]{background:color-mix(in srgb,var(--adm) var(--band),var(--card));color:var(--adm-tx);font-weight:700;box-shadow:inset 4px 0 0 var(--adm)}
  .foot{display:block;margin-top:auto;padding:10px;border-top:1px solid var(--rule);font-size:13px;color:var(--mut);overflow-wrap:anywhere}
  .foot b{color:var(--ink)}
  #col{padding:32px 40px 40px}
  #top{margin:-32px -40px 20px;padding:28px 40px 18px}h1{font-size:30px}
  .ph-only{display:none!important}
}
@media(max-width:1023.98px){.pc-only{display:none!important}}
main{max-width:1200px}
.mut{color:var(--mut)}.bad{color:var(--bad)}
.card{background:var(--card);border-radius:14px;padding:16px 18px}
.tiles{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
@media(min-width:700px){.tiles{grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}}
.tile{background:var(--card);border-radius:14px;padding:14px 16px;display:flex;flex-direction:column;gap:2px;min-width:0}
.tile b{font-size:28px;font-weight:700;font-variant-numeric:tabular-nums;line-height:1.15}.tile span{color:var(--mut);font-size:14px}
.tile.warn{box-shadow:inset 4px 0 0 var(--bad)}.tile.warn b{color:var(--bad)}
.ovrow{display:grid;gap:16px;margin-top:16px}
@media(min-width:1024px){.ovrow{grid-template-columns:minmax(0,1fr) 360px}}
.card h3{font-size:17px;margin:0 0 10px}
.chart{display:block;width:100%;height:140px}
.chart rect{fill:var(--empty)}.chart rect.now{fill:var(--adm)}
.chartx{display:flex;justify-content:space-between;font-size:12px;color:var(--mut);margin-top:4px}
.sync{display:flex;flex-direction:column;gap:10px}.sync p{margin:0;color:var(--mut)}
.errlink{display:flex;align-items:center;gap:12px;margin-top:12px;color:inherit;text-decoration:none;min-height:56px}
.errlink div{flex:1}.errlink b{display:block}
.wrap{overflow-x:auto;background:var(--card);border-radius:14px;padding:4px 6px}
table{border-collapse:collapse;width:100%}
th,td{text-align:left;padding:10px 12px;vertical-align:top}
tr+tr td,tr+tr th{border-top:1px solid var(--rule)}
th{font-size:13px;color:var(--mut);font-weight:600;white-space:nowrap;padding-top:8px;padding-bottom:6px}
td.n{text-align:right;font-variant-numeric:tabular-nums}td.mono{font-family:ui-monospace,monospace;font-size:13px}
.tag{display:inline-block;font-size:12px;font-weight:600;padding:1px 8px;border-radius:10px;background:var(--soft);margin:0 4px 2px 0}
.tag.bad{background:none;box-shadow:inset 0 0 0 1px var(--bad)}
button.act,a.act{font:inherit;font-size:14px;font-weight:600;min-height:36px;padding:6px 12px;margin:2px;border-radius:10px;border:1px solid var(--rule);
  background:var(--card);color:var(--ink);cursor:pointer;display:inline-flex;align-items:center;text-decoration:none;vertical-align:middle}
button.act.main{background:var(--adm);color:var(--on-adm);border-color:var(--adm)}
button.act.bad{color:var(--bad);border:2px solid var(--bad);background:transparent}
button.act:disabled{opacity:.4;cursor:default}
.sync button.act{min-height:48px;justify-content:center;font-size:16px;font-weight:700;border-radius:12px;margin:auto 0 0}
@media(pointer:coarse){button.act,a.act{min-height:44px}}
input[type=search]{font:inherit;font-size:16px;height:44px;padding:0 14px;border:1px solid var(--rule);border-radius:10px;background:var(--card);color:var(--ink);
  width:340px;max-width:100%}
.bar{height:8px;background:var(--adm);border-radius:4px;min-width:1px}.barbg{background:var(--soft);border-radius:4px;width:160px}
#banner{background:var(--bad);color:#fff;padding:10px 14px;border-radius:12px;margin:0 0 14px;font-weight:600}
#toast{position:fixed;bottom:calc(16px + env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);background:var(--ink);color:var(--paper);
  padding:10px 16px;border-radius:12px;max-width:90vw;font-weight:600;z-index:5}
pre{white-space:pre-wrap;font-size:12px;margin:4px 0 0;color:var(--mut)}details summary{cursor:pointer}
.code{font:700 22px ui-monospace,monospace;letter-spacing:1px;padding:14px 18px;background:var(--card);border:2px solid var(--adm);border-radius:12px;display:inline-block;user-select:all}
ol{padding-left:20px}li{margin:4px 0}
.fb{margin:0 0 12px}.fb p{margin:0 0 8px}.fb.done{opacity:.6}
.fb-m{white-space:pre-wrap;overflow-wrap:anywhere;font-size:16px}
.fb-i{display:block;max-width:100%;max-height:360px;border-radius:8px;border:1px solid var(--rule);margin:0 0 8px}
/* the Feedback tab: what to show, and messages from people who can't get into their account */
.flt{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 14px}
.flt a{display:inline-flex;align-items:center;min-height:44px;padding:0 14px;border:1px solid var(--rule);border-radius:22px;background:var(--card);color:var(--ink);font-size:14px;font-weight:700;text-decoration:none}
.flt a[aria-current=true]{background:var(--adm);border-color:var(--adm);color:var(--on-adm)}
.tag.help{background:var(--adm);color:var(--on-adm)}
.hp.done{opacity:1}
.hp .hp-h{display:flex;flex-wrap:wrap;align-items:center;gap:4px 8px;margin:0 0 10px}
.hp-h b{font-size:17px}.hp-h .mut,.hp .keep{font-size:14px}
.hp-w{margin:0 0 12px;border:1px solid var(--rule);border-radius:10px}
.hp-w div{display:flex;flex-wrap:wrap;align-items:center;gap:0 12px;min-height:56px;padding:8px 12px}
.hp-w div+div{border-top:1px solid var(--rule)}
.hp-w dt{flex:0 0 100%;color:var(--mut);font-size:14px}.hp-w dd{flex:1 1 0;margin:0;font-weight:700;overflow-wrap:anywhere}
@media(min-width:700px){.hp-w dt{flex-basis:120px}}
.pics{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 6px}
.pics button{padding:0;border:1px solid var(--rule);border-radius:8px;background:var(--soft);overflow:hidden;cursor:zoom-in;line-height:0}
.pics button:focus-visible{outline:3px solid var(--focus);outline-offset:2px}
.pics img{width:112px;height:112px;object-fit:cover;object-position:top}
.hint{display:flex;gap:10px;margin:0 0 12px;padding:10px 12px;border-radius:10px;background:color-mix(in srgb,var(--adm) var(--band),var(--card));font-size:14px}
.hint b{display:block}
.hp details{margin:0 0 12px}.hp .acts{display:flex;flex-wrap:wrap;gap:8px;margin:0}.hp .acts .act{margin:0}
/* a picture over the page: Esc or Close goes back */
.look{width:100%;height:100%;max-width:none;max-height:none;margin:0;padding:16px;border:0;background:rgba(12,12,10,.88)}
.look[open]{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px}
.look img{max-width:100%;max-height:calc(100% - 60px);border-radius:8px;object-fit:contain}
.look p{display:flex;gap:8px;margin:0}
`;

export const JS = `"use strict";
const $ = (id) => document.getElementById(id);
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v); else if (k === "cls") el.className = v; else el.setAttribute(k, v === true ? "" : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) el.append(c instanceof Node ? c : String(c));
  return el;
}
const fmtN = (n) => (n == null ? "–" : Number(n).toLocaleString());
const fmtB = (n) => (n == null ? "–" : n > 1e9 ? (n / 1e9).toFixed(2) + " GB" : n > 1e6 ? (n / 1e6).toFixed(1) + " MB" : (n / 1e3).toFixed(0) + " kB");
const ago = (t) => { if (!t) return "never"; const s = (Date.now() - t) / 1000; return s < 3600 ? Math.round(s / 60) + " min ago" : s < 86400 ? Math.round(s / 3600) + " h ago" : Math.round(s / 86400) + " d ago"; };
const date = (t) => (t ? new Date(t).toLocaleString() : "–");
let ME = { actions: false, graceDays: 7 };

function toast(msg) { const t = $("toast"); t.textContent = msg; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => (t.hidden = true), 4000); }
/* the app's sandbox on Next: a signed link (sandbox.ts) that unlocks the testing panel on the device that opens it */
async function sandboxLink() {
  try { location.href = (await api("/api/sandbox-link")).link; } catch (e) { toast(e.message); }
}
async function api(path, body) {
  const opt = body === undefined ? {} : { method: "POST", headers: { "Content-Type": "application/json", "X-LearnTW-Admin": "1" }, body: JSON.stringify(body) };
  const r = await fetch(path, opt);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "HTTP " + r.status);
  return j;
}
const main = (...kids) => $("main").replaceChildren(...kids.flat().filter((k) => k != null && k !== false));
const fail = (e) => main(h("p", { cls: "bad" }, String(e.message || e)));

const TABS = { overview: "Overview", users: "Users", recover: "Recover code", usage: "Usage", health: "Health", feedback: "Feedback", junk: "Junk", log: "Audit log" };
/* sidebar icons (24-unit, stroked), as on the AD boards */
const ICONS = {
  overview: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  users: "M5 8a4 4 0 1 0 8 0a4 4 0 1 0-8 0M2 21a7 7 0 0 1 14 0M16 4a4 4 0 0 1 0 8M22 21a7 7 0 0 0-5-6.7",
  recover: "M15 7a4 4 0 1 1-3.9 5H3v4h3v-2h3v2h2.1",
  usage: "M4 20V10M10 20V4M16 20v-7M22 20H2",
  health: "M3 12h4l3-8 4 16 3-8h4",
  feedback: "M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2zM8 9h8M8 13h5",
  junk: "M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4h8v2",
  log: "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 13h8M8 17h5",
};
const NS = "http://www.w3.org/2000/svg";
function svg(tag, attrs) { const el = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs || {})) el.setAttribute(k, v); return el; }
function icon(d) { const s = svg("svg", { class: "i", viewBox: "0 0 24 24", "aria-hidden": "true" }); s.append(svg("path", { d })); return s; }
function tabs(cur) {
  $("tabs").replaceChildren(...Object.entries(TABS).map(([k, v]) => h("a", { href: "#" + k, "aria-current": k === cur ? "page" : null }, icon(ICONS[k]), v)));
  const on = $("tabs").querySelector("[aria-current]");
  if (on && on.scrollIntoView && innerWidth < 1024) on.scrollIntoView({ block: "nearest", inline: "nearest" });
  reqBadge();
  helpBadge();
}
/* the count of open help messages, on the Feedback tab */
async function helpBadge(n) {
  if (n === undefined) { try { n = (await api("/api/help")).open; } catch { return; } }
  tabCount("feedback", n, n === 1 ? " person waiting for help" : " people waiting for help");
}
function tabCount(tab, n, what) {
  const a = $("tabs").querySelector('a[href="#' + tab + '"]');
  if (!a) return;
  a.querySelector(".tbn")?.remove();
  if (n > 0) a.append(h("span", { cls: "tbn", "aria-label": n + what }, n > 99 ? "99+" : n));
}
/* the count of waiting requests for full access, on the Users tab */
async function reqBadge(n) {
  if (n === undefined) { try { n = (await api("/api/requests")).open; } catch { return; } }
  tabCount("users", n, n === 1 ? " request waiting" : " requests waiting");
}
/* the "Sync running / paused" pill in the page header */
function syncPill(paused) {
  const p = $("sync");
  p.textContent = paused ? "Sync paused" : innerWidth < 1024 ? "Sync on" : "Sync running";
  p.className = "pill" + (paused ? " bad" : "");
  p.hidden = false;
}
async function show() {
  let t = (location.hash.slice(1) || "overview").split("?")[0];
  if (!VIEWS[t]) t = "overview";
  tabs(t);
  $("ttl").textContent = TABS[t];
  document.title = TABS[t] + " · Zhàntái admin";
  main("Loading…");
  try { await VIEWS[t](); } catch (e) { fail(e); }
}
const tile = (n, label, warn) => h("div", { cls: "tile" + (warn ? " warn" : "") }, h("b", {}, n), h("span", {}, label));
const table = (heads, rows) => h("div", { cls: "wrap" }, h("table", {}, h("tr", {}, heads.map((x) => h("th", {}, x))), rows));
/* answers per day, last 30 days (days without answers are 0): bars, today in ink. Days are local, like the app's own
   day keys (a UTC day would leave today empty until 8 am in Taiwan) */
function chart(perDay) {
  const by = new Map(perDay.map((d) => [d.day, d.answers]));
  const days = [];
  for (let i = 29; i >= 0; i--) { const t = new Date(); t.setDate(t.getDate() - i); const d = t.toLocaleDateString("sv"); days.push([d, by.get(d) || 0]); }
  const max = Math.max(1, ...days.map((d) => d[1]));
  const W = 680, H = 140, w = W / 30;
  const s = svg("svg", { class: "chart", viewBox: "0 0 " + W + " " + H, preserveAspectRatio: "none", role: "img",
    "aria-label": "Answers per day, last 30 days: today " + days[29][1] + ", most in a day " + max });
  days.forEach(([, n], i) => { const bh = Math.max(n ? 2 : 0, (H * n) / max); s.append(svg("rect", { x: (i * w + 2).toFixed(1), y: (H - bh).toFixed(1), width: (w - 4).toFixed(1), height: bh.toFixed(1), rx: 2, class: i === 29 ? "now" : "" })); });
  const md = (d) => new Date(d + "T12:00:00Z").toLocaleDateString(undefined, { month: "short", day: "numeric" });
  return h("div", {}, s, h("div", { cls: "chartx" }, h("span", {}, md(days[0][0])), h("span", {}, "Today " + fmtN(days[29][1]))));
}
const bar = (v, max) => h("div", { cls: "barbg" }, h("div", { cls: "bar", style: "width:" + Math.round((100 * v) / (max || 1)) + "%" }));

const VIEWS = {
  async overview() {
    const [o, u, e] = await Promise.all([api("/api/overview"), api("/api/usage").catch(() => null), api("/api/errors?channel=live").catch(() => null)]);
    syncPill(o.syncPaused);
    const pct = o.dbBytes ? ((100 * o.dbBytes) / o.dbFreeBytes).toFixed(2) + "% of free 500 MB" : "size shows once deployed";
    const errs = e ? e.errors.slice(0, 3) : [];
    main(
      h("div", { cls: "tiles" },
        tile(fmtN(o.users), "accounts"), tile(fmtN(o.google), "with Google"), tile(fmtN(o.code), "with sync code"),
        tile(fmtN(o.activeWeek), "active this week"), tile(fmtN(o.blocked), "blocked", o.blocked),
        tile(fmtN(o.deleted), "deleted, wipe pending"), tile(fmtN(o.errorsWeek), "app errors this week (" + fmtN(o.errorTimesWeek) + " times)" + (o.previewErrorsWeek ? ", +" + fmtN(o.previewErrorsWeek) + " on Next/previews" : ""), o.errorsWeek),
        tile(fmtN(o.failsWeek), "failed syncs this week", o.failsWeek), tile(fmtB(o.dbBytes), "database, " + pct)),
      h("div", { cls: "ovrow" },
        h("section", { cls: "card" }, h("h3", {}, "Answers per day"), u ? chart(u.perDay) : h("p", { cls: "mut" }, "Couldn't load usage.")),
        h("section", { cls: "card sync" }, h("h3", {}, "Sync"),
          h("p", {}, o.syncPaused ? h("b", { cls: "bad" }, "Paused: apps can pull but not push. ") : "Running. ", "Pause during risky database work: apps can still pull, but not push."),
          h("button", { cls: "act" + (o.syncPaused ? " main" : " bad"), disabled: !ME.actions, onclick: () => pauseSync(!o.syncPaused) }, o.syncPaused ? "Resume sync" : "Pause sync"),
          h("p", { cls: "mut" }, "Free plan limits: 500 MB a database (5 GB in all), 5 million rows read and 100,000 written a day (row counts: Cloudflare dashboard › D1)."),
          h("p", {}, h("button", { cls: "act", onclick: sandboxLink }, "Sandbox on Next"), " ", h("span", { cls: "mut" }, "opens the testing panel on this device")))),
      h("section", { cls: "pc-only" }, h("h2", {}, "Newest live app errors"),
        errs.length ? table(["Last seen", "Times", "Version", "Error"], errs.map((x) => h("tr", {}, h("td", {}, ago(x.last_seen)), h("td", { cls: "n" }, x.count), h("td", {}, x.build || x.version), h("td", { cls: "mono" }, x.message))))
          : h("p", { cls: "mut" }, e ? "None." : "Couldn't load errors.")),
      h("a", { cls: "card errlink ph-only", href: "#health" },
        h("div", {}, h("b", { cls: o.errorsWeek ? "bad" : "" }, o.errorsWeek ? fmtN(o.errorsWeek) + (o.errorsWeek === 1 ? " new app error" : " new app errors") : "No new app errors"),
          h("span", { cls: "mut" }, errs.length ? "Newest " + ago(errs[0].last_seen) + ", " + (errs[0].build || errs[0].version) : "This week")),
        icon("m9 18 6-6-6-6")),
    );
  },
  async users() {
    const q = new URLSearchParams(location.hash.split("?")[1] || "").get("q") || "";
    const r = await api("/api/users?q=" + encodeURIComponent(q));
    const box = h("input", { type: "search", placeholder: "Search nickname, name, email or id", value: q,
      onkeydown: (e) => { if (e.key === "Enter") location.hash = "users?q=" + encodeURIComponent(box.value.trim()); } });
    main(await requestsCard(), h("p", {}, box, " ", h("span", { cls: "mut" }, r.users.length + " shown (newest first, up to 200)")), inviteCard(), userTable(r.users, true));
  },
  async recover() {
    const p = new URLSearchParams(location.hash.split("?")[1] || "");
    const id = p.get("id");
    if (id) return recoverOne(id);
    const q = p.get("q") || "";
    const box = h("input", { type: "search", placeholder: "Nickname they chose, or account id", value: q,
      onkeydown: (e) => { if (e.key === "Enter") location.hash = "recover?q=" + encodeURIComponent(box.value.trim()); } });
    const r = q ? await api("/api/users?q=" + encodeURIComponent(q)) : { users: [] };
    main(
      h("h2", {}, "Help someone who lost their sync code"),
      h("ol", {},
        h("li", {}, "Still signed in on any device? Then they need no help: Settings › Sync code › Make a new code."),
        h("li", {}, "Otherwise find the account by the nickname they chose (ask them), then open it with Check."),
        h("li", {}, "Ask them what only the owner knows: which books, roughly when they started and last practised, how many days, which devices. Ask first, don't read the answers out."),
        h("li", {}, "Only when it fits: Make a new code and send the code or link privately. The old code stops working.")),
      h("p", {}, box),
      q ? (r.users.length ? table(["Account", "Sign-in", "Created", "Last seen", "Cards", ""], r.users.map((u) => h("tr", {},
        h("td", {}, h("b", {}, u.nickname || u.name || "(no name)"), h("div", { cls: "mut" }, u.id)),
        h("td", {}, u.google && h("span", { cls: "tag" }, "Google"), u.code && h("span", { cls: "tag" }, "code")),
        h("td", {}, date(u.created)), h("td", {}, ago(u.seen)), h("td", { cls: "n" }, fmtN(u.cards)),
        h("td", {}, h("button", { cls: "act", onclick: () => (location.hash = "recover?id=" + u.id) }, "Check")))))
        : h("p", { cls: "mut" }, "No account found.")) : null,
    );
  },
  async usage() {
    const u = await api("/api/usage");
    const maxA = Math.max(1, ...u.perDay.map((d) => d.answers));
    const maxB = Math.max(1, ...u.books.map((d) => d.users));
    main(
      h("h2", {}, "Answers per day (30 days)"),
      table(["Day", "Answers", "", "Learners"], u.perDay.slice().reverse().map((d) => h("tr", {}, h("td", {}, d.day), h("td", { cls: "n" }, fmtN(d.answers)), h("td", {}, bar(d.answers, maxA)), h("td", { cls: "n" }, d.users)))),
      h("h2", {}, "Books"),
      table(["Book", "Learners", "", "Cards with progress"], u.books.map((b) => h("tr", {}, h("td", {}, b.deck), h("td", { cls: "n" }, b.users), h("td", {}, bar(b.users, maxB)), h("td", { cls: "n" }, fmtN(b.cards))))),
      h("h2", {}, "New accounts per day (30 days)"),
      u.signups.length ? table(["Day", "Sync code", "Google"], u.signups.slice().reverse().map((d) => h("tr", {}, h("td", {}, d.day), h("td", { cls: "n" }, d.code), h("td", { cls: "n" }, d.google)))) : h("p", { cls: "mut" }, "None."),
      h("h2", {}, "App versions (last push)"),
      table(["Version", "Accounts"], u.versions.map((v) => h("tr", {}, h("td", {}, (v.app === "?" ? "unknown (no push since the admin panel)" : v.app) + (v.channel !== "live" ? " · " + v.channel : "")), h("td", { cls: "n" }, v.users)))),
    );
  },
  async health() {
    /* which build the errors came from: live, the Next site (each push), phone previews (wip), or a copy on a computer */
    const ch = new URLSearchParams(location.hash.split("?")[1] || "").get("channel") || "";
    const [e, f] = await Promise.all([api("/api/errors?channel=" + encodeURIComponent(ch)), api("/api/fails")]);
    const n = (c) => e.counts[c] || 0;
    const all = Object.values(e.counts).reduce((a, b) => a + b, 0);
    const pick = h("select", { "aria-label": "Show errors from", onchange: (ev) => (location.hash = "health" + (ev.target.value ? "?channel=" + ev.target.value : "")) },
      [["", "All builds (" + all + ")"], ["live", "Live (" + n("live") + ")"], ["next", "Next (" + n("next") + ")"], ["wip", "Phone previews (" + n("wip") + ")"], ["dev", "This computer (" + n("dev") + ")"]]
        .map(([v, t]) => h("option", { value: v, selected: v === ch }, t)));
    main(
      h("h2", {}, "Failed syncs (14 days)"),
      f.fails.length ? table(["Day", "Route", "Status", "Times"], f.fails.map((x) => h("tr", {}, h("td", {}, x.day), h("td", {}, x.route), h("td", {}, x.status), h("td", { cls: "n" }, x.n)))) : h("p", { cls: "mut" }, "None."),
      h("h2", {}, "App error reports (newest 50)"),
      h("p", {}, pick),
      e.errors.length ? table(["Last seen", "Times", "Build", "Error"], e.errors.map((x) => h("tr", {},
        h("td", {}, ago(x.last_seen)), h("td", { cls: "n" }, x.count), h("td", {}, x.build || x.version, x.channel !== "live" ? h("div", { cls: "mut" }, x.channel) : null),
        h("td", {}, h("details", {}, h("summary", {}, x.message), h("pre", {}, x.source + "\\n" + x.browser + "\\nfirst seen " + date(x.first_seen) + "\\n\\n" + x.stack))))))
        : h("p", { cls: "mut" }, "None."),
    );
  },
  async junk() {
    const r = await api("/api/junk");
    const picked = new Set(r.users.map((u) => u.id));
    const btn = h("button", { cls: "act bad", disabled: !ME.actions || !r.users.length, onclick: async () => {
      if (!confirm("Delete " + picked.size + " accounts? They are wiped for good in " + ME.graceDays + " days; until then each can be undone.")) return;
      try { const x = await api("/api/junk/remove", { ids: [...picked] }); toast(x.n + " accounts deleted"); show(); } catch (e) { toast(e.message); }
    } }, "Delete picked");
    main(
      h("p", { cls: "mut" }, "Sync code accounts without Google, over 30 days old, that never stored anything or haven't been used in 180 days. (Empty ones are also removed automatically after 30 days when someone signs up.)"),
      h("p", {}, btn),
      table(["", "Account", "Created", "Last seen", "Cards"], r.users.map((u) => h("tr", {},
        h("td", {}, h("input", { type: "checkbox", checked: true, onchange: (e) => { e.target.checked ? picked.add(u.id) : picked.delete(u.id); btn.textContent = "Delete picked (" + picked.size + ")"; } })),
        h("td", {}, u.nickname || h("span", { cls: "mut" }, "(no nickname)"), h("div", { cls: "mut" }, u.id)), h("td", {}, date(u.created)), h("td", {}, ago(u.seen)), h("td", { cls: "n" }, fmtN(u.cards))))),
    );
    btn.textContent = "Delete picked (" + picked.size + ")";
  },
  async log() {
    const r = await api("/api/log");
    main(table(["When", "Who", "Action", "Account", "Detail"], r.log.map((x) => h("tr", {}, h("td", {}, date(x.at)), h("td", {}, x.admin), h("td", {}, x.action), h("td", { cls: "mut" }, x.user_id || ""), h("td", {}, x.detail || "")))));
  },
  /* messages from Settings › Send feedback, and from Help with my account above them: what they typed, their pictures, and
     the app details they chose to send */
  async feedback() {
    const f = new URLSearchParams(location.hash.split("?")[1] || "").get("show") || "open";
    const [r, p] = await Promise.all([api("/api/feedback"), api("/api/help")]);
    helpBadge(p.open);
    const KIND = { bug: "Bug", idea: "Idea", other: "Other" };
    const fbAct = async (x, what) => {
      if (what === "delete" && !confirm("Delete this feedback for good?")) return;
      try { await api("/api/feedback/" + x.id + "/" + what, {}); show(); } catch (e) { toast(e.message); }
    };
    const fb = r.feedback, hp = p.help;
    const SHOW = {
      open: ["Open", hp.filter((x) => !x.done_at), fb.filter((x) => !x.done), p.open + r.open],
      help: ["Account help", hp.filter((x) => !x.done_at), [], p.open],
      feedback: ["Feedback", [], fb.filter((x) => !x.done), r.open],
      done: ["Done", hp.filter((x) => x.done_at), fb.filter((x) => x.done), null],
    };
    const [, helps, backs] = SHOW[f] || SHOW.open;
    main(
      h("div", { cls: "flt" }, Object.entries(SHOW).map(([k, [t, , , n]]) => h("a", { href: "#feedback?show=" + k, "aria-current": k === (SHOW[f] ? f : "open") ? "true" : null }, n == null ? t : t + " (" + fmtN(n) + ")"))),
      helps.some((x) => !x.done_at) ? h("div", { cls: "hint" }, icon("M12 8v5M12 16.5v.01M12 3l9 16H3z"), h("span", {}, h("b", {}, "Pictures can be faked. Treat them as a hint."), "Reach the person yourself and ask what only the owner knows. Nothing here changes an account.")) : null,
      helps.map((x) => helpCard(x, p.doneDays)),
      backs.map((x) => h("div", { cls: "card fb" + (x.done ? " done" : "") },
        h("p", { cls: "fb-h" }, h("span", { cls: "tag" + (x.kind === "bug" ? " bad" : "") }, KIND[x.kind] || x.kind), " ", h("b", {}, date(x.created)), " ",
          h("span", { cls: "mut" }, (x.build || x.version) + (x.channel !== "live" ? " · " + x.channel : "") + " · " + x.browser)),
        h("p", { cls: "fb-m" }, x.message),
        x.has_image ? h("a", { href: "/api/feedback/" + x.id + "/image", target: "_blank", rel: "noopener" }, h("img", { cls: "fb-i", src: "/api/feedback/" + x.id + "/image", alt: "Screenshot", loading: "lazy" })) : null,
        x.details ? h("details", {}, h("summary", {}, "App details"), h("pre", {}, x.details)) : null,
        h("p", {}, x.done ? h("button", { cls: "act", disabled: !ME.actions, onclick: () => fbAct(x, "reopen") }, "Reopen")
          : h("button", { cls: "act main", disabled: !ME.actions, onclick: () => fbAct(x, "done") }, "Mark done"),
          h("button", { cls: "act bad", disabled: !ME.actions, onclick: () => fbAct(x, "delete") }, "Delete")))),
      helps.length + backs.length ? null : h("p", { cls: "mut" }, f === "done" ? "Nothing done yet." : "Nothing open."),
    );
  },
};

/* one message from Help with my account. Find opens Recover code with what they typed; nothing here changes an account */
const HELP_NEED = { code: "Lost my sync code", google: "Can’t sign in with Google", gone: "My progress is gone", else: "Something else" };
const day = (t) => new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "short" });
function helpCard(x, doneDays) {
  const go = async (what, said) => {
    if (what === "delete" && !confirm("Delete this message" + (x.pics.length ? " and its pictures" : "") + " for good?")) return;
    try { await api("/api/help/" + x.id + "/" + what, {}); toast(said); show(); } catch (e) { toast(e.message); }
  };
  const src = (n) => "/api/help/" + x.id + "/pic/" + n;
  return h("div", { cls: "card fb hp" + (x.done_at ? " done" : "") },
    h("p", { cls: "hp-h" }, h("span", { cls: "tag help" }, "Account help"), x.done_at ? h("span", { cls: "tag" }, "Done " + day(x.done_at)) : null, h("b", {}, HELP_NEED[x.need] || "Needs help"),
      h("span", { cls: "mut" }, date(x.created) + " · " + ago(x.created) + " · " + (x.build || x.version) + (x.channel !== "live" ? " · " + x.channel : "") + " · " + x.browser)),
    h("dl", { cls: "hp-w" },
      h("div", {}, h("dt", {}, "Their account"), h("dd", {}, x.who), h("a", { cls: "act", href: "#recover?q=" + encodeURIComponent(x.who), "aria-label": "Find this account" }, "Find")),
      h("div", {}, h("dt", {}, "Reach them at"), h("dd", {}, x.reach), h("button", { cls: "act", "aria-label": "Copy how to reach them", onclick: () => navigator.clipboard.writeText(x.reach).then(() => toast("Copied"), () => toast("Couldn’t copy")) }, "Copy"))),
    h("p", { cls: "fb-m" }, x.message),
    x.pics.length ? h("div", { cls: "pics" }, x.pics.map((n, i) => h("button", { "aria-label": "Open picture " + (i + 1), onclick: () => lookAt(x.pics.map(src), i) }, h("img", { src: src(n), alt: "", loading: "lazy" })))) : null,
    x.pics.length ? h("p", { cls: "keep mut" }, "Pictures delete themselves by " + day(x.picsGo) + (x.done_at ? "." : ", or within " + doneDays + " days of marking this done.")) : null,
    x.details ? h("details", {}, h("summary", {}, "App details"), h("pre", {}, x.details)) : null,
    h("p", { cls: "acts" },
      x.done_at ? h("button", { cls: "act", disabled: !ME.actions, onclick: () => go("reopen", "Open again") }, "Reopen") : h("button", { cls: "act main", disabled: !ME.actions, onclick: () => go("done", "Marked done") }, "Mark done"),
      h("button", { cls: "act bad", disabled: !ME.actions, onclick: () => go("delete", "Deleted") }, "Delete")));
}
function lookAt(list, i) {
  const img = h("img", {}), next = h("button", { cls: "act", onclick: () => put((i + 1) % list.length) });
  const d = h("dialog", { cls: "look", "aria-label": "Picture", onclose: () => d.remove() }, img, h("p", {}, list.length > 1 ? next : null, h("button", { cls: "act", onclick: () => d.close() }, "Close")));
  const put = (n) => { i = n; img.src = list[i]; img.alt = "Picture " + (i + 1) + " of " + list.length; next.textContent = "Next (" + (i + 1) + " of " + list.length + ")"; };
  put(i);
  document.body.append(d);
  d.showModal();
}

async function recoverOne(id) {
  const r = await api("/api/users/" + encodeURIComponent(id) + "/recovery");
  const u = r.user, pr = r.practice || {};
  const who = u.nickname || u.name || id;
  const row = (k, v) => h("tr", {}, h("th", {}, k), h("td", {}, v));
  const blockedOrGone = u.deleted || u.blocked;
  main(
    h("p", {}, h("button", { cls: "act", onclick: () => history.back() }, "‹ Back")),
    h("h2", {}, "Check: " + who),
    h("p", { cls: "mut" }, "Ask first, then compare. Opening this is logged."),
    h("div", { cls: "wrap" }, h("table", {}, [
      row("Nickname", u.nickname || "(none)"),
      row("Sign-in", (u.google ? "Google (they can sign in with Google instead) " : "") + (u.code ? "sync code, made " + date(r.codeAt) : "no sync code")),
      row("Account made", date(u.created)),
      row("Books with progress", r.books.length ? r.books.map((b) => b.deck + " (" + fmtN(b.cards) + (b.cards === 1 ? " card)" : " cards)")).join(", ") : "none"),
      row("Practised", pr.days ? fmtN(pr.days) + (pr.days === 1 ? " day, " : " days, ") + fmtN(pr.answers) + " answers, first " + pr.first + ", last " + pr.last : "never"),
      row("Stamps", fmtN(r.stamps)),
      row("Devices signed in", r.devices.length ? h("div", {}, r.devices.map((d) => h("div", {}, d.device + " · " + (d.via || "google") + " · since " + date(d.created_at) + " · last " + ago(d.last_used)))) : "none"),
      row("Status", blockedOrGone ? h("span", { cls: "bad" }, u.deleted ? "deleted" : "blocked") : "ok"),
    ])),
    h("p", {},
      h("button", { cls: "act bad", disabled: !ME.actions || !!u.deleted, onclick: () => act({ id, nickname: u.nickname, name: u.name }, "reset-code", "Make a new sync code for " + who + "? The old code stops working and devices signed in with it are signed out.") }, "Make a new code"),
      ME.actions ? null : h("span", { cls: "mut" }, " (actions are switched off: ADMIN_ACTIONS)")),
  );
}

/* waiting requests for full access to the books: their own name and note (text only), Approve or Decline */
async function requestsCard() {
  let r;
  try { r = await api("/api/requests"); } catch (e) { return h("p", { cls: "bad" }, "Requests: " + e.message); }
  reqBadge(r.open);
  if (!r.requests.length) return h("section", { cls: "card" }, h("h2", {}, "Requests for full access"), h("p", { cls: "mut" }, "None waiting."));
  const decide = async (x, what) => {
    if (what === "decline" && !confirm("Decline the request from " + x.name + "? They stay locked, and can ask again in 14 days.")) return;
    try { await api("/api/requests/" + encodeURIComponent(x.id) + "/" + what, {}); toast(what === "approve" ? "Approved: the books open on their next start" : "Declined"); show(); } catch (e) { toast(e.message); }
  };
  return h("section", { cls: "card reqs" }, h("h2", {}, "Requests for full access (" + r.open + ")"),
    table(["Name and note", "Account", "Asked", ""], r.requests.map((x) => h("tr", {},
      h("td", { cls: "req" }, h("b", {}, x.name), x.note ? h("p", { cls: "note" }, x.note) : h("p", { cls: "mut" }, "No note"), x.asks > 1 ? h("p", { cls: "mut" }, "Asked " + x.asks + " times") : null),
      h("td", {}, x.nickname || "", x.email ? h("div", { cls: "mut" }, x.email) : h("div", { cls: "mut" }, x.google ? "Google" : "Sync code"), h("div", { cls: "mut" }, x.id)),
      h("td", {}, date(x.created), h("div", { cls: "mut" }, ago(x.created))),
      h("td", {}, h("button", { cls: "act", disabled: !ME.actions, onclick: () => decide(x, "approve") }, "Approve"), " ",
        h("button", { cls: "act bad", disabled: !ME.actions, onclick: () => decide(x, "decline") }, "Decline"))))));
}

/* a link for a friend: the account that opens it first may read the book pages */
function inviteCard() {
  const out = h("div", {});
  const make = async () => {
    try {
      const r = await api("/api/books-invite", {});
      const box = h("input", { type: "search", readonly: true, value: r.link, "aria-label": "Invite link", onfocus: () => box.select() });
      out.replaceChildren(h("p", {}, box, " ", h("button", { cls: "act", onclick: async () => { try { await navigator.clipboard.writeText(r.link); toast("Link copied"); } catch { box.select(); } } }, "Copy")),
        h("p", { cls: "mut" }, "For one friend, once, within " + r.days + " days. They sign in and the books appear. Shown only now."));
    } catch (e) { toast(e.message); }
  };
  return h("section", { cls: "card" }, h("p", {}, h("button", { cls: "act", disabled: !ME.actions, onclick: make }, "Invite a friend to the books")), out);
}

function userTable(list, withActions) {
  return table(["Account", "Sign-in", "Created", "Last seen", "App", "Cards", "Storage", withActions ? "Actions" : ""], list.map((u) => {
    const email = h("span", { cls: "mut" }, u.email || "");
    const tags = [u.google && h("span", { cls: "tag" }, "Google"), u.code && h("span", { cls: "tag" }, "code"), u.books && h("span", { cls: "tag" }, "books"), u.blocked && h("span", { cls: "tag bad" }, "blocked"), u.deleted && h("span", { cls: "tag bad" }, "deleted " + ago(u.deleted))];
    return h("tr", {},
      h("td", {}, h("b", {}, u.nickname || u.name || "(no name)"), " ", u.email ? h("button", { cls: "act", title: "Show the full email (logged)", onclick: async () => { try { email.textContent = (await api("/api/users/" + u.id + "/email")).email; } catch (e) { toast(e.message); } } }, email) : null, h("div", { cls: "mut" }, u.id)),
      h("td", {}, tags, h("div", { cls: "mut" }, u.sessions + " devices")), h("td", {}, date(u.created)), h("td", {}, ago(u.seen)), h("td", {}, u.app || "–", u.channel && u.channel !== "live" ? h("div", { cls: "mut" }, u.channel) : null),
      h("td", { cls: "n" }, fmtN(u.cards)), h("td", { cls: "n" }, fmtB(u.used)),
      h("td", {}, withActions ? actions(u) : null));
  }));
}

function actions(u) {
  const off = !ME.actions;
  const b = (label, what, ask, bad, disabled) => h("button", { cls: "act" + (bad ? " bad" : ""), disabled: off || disabled, onclick: () => act(u, what, ask) }, label);
  const who = u.nickname || u.name || u.id;
  return [
    b("New sync code", "reset-code", "Make a new sync code for " + who + "? The old code stops working and devices signed in with it are signed out.", false, !!u.deleted),
    u.google && b("Unlink Google", "unlink-google", "Unlink Google from " + who + "? They then sign in with the sync code only.", false, !u.code),
    u.books ? b("Remove books", "books-off", "Stop " + who + " from opening the book pages?") : b("Allow books", "books-on", "Let " + who + " open the book pages?", false, !!u.deleted),
    b("Sign out everywhere", "signout", "Sign " + who + " out on all " + u.sessions + " devices?", false, !u.sessions),
    u.blocked ? b("Unblock", "unblock", "Unblock " + who + "?") : b("Block", "block", null, true),
    u.deleted ? b("Undo delete", "undelete", "Restore " + who + "?") : b("Delete", "delete", "Delete " + who + " and all their progress? Wiped for good in " + ME.graceDays + " days; until then you can undo it.", true),
    h("a", { cls: "act", href: "/api/users/" + u.id + "/export", download: "", title: "Download everything stored for this account (logged)" }, "Export"),
  ];
}

async function act(u, what, ask) {
  let body = {};
  if (what === "block") {
    const reason = prompt("Block " + (u.nickname || u.name || u.id) + "? They are signed out and can't sign in or sync.\\n\\nReason (for the audit log):");
    if (reason === null) return;
    body = { reason };
  } else if (!confirm(ask)) return;
  try {
    const r = await api("/api/users/" + u.id + "/" + what, body);
    if (r.code) {
      const copy = (t) => navigator.clipboard.writeText(t).then(() => toast("Copied"));
      main(h("h2", {}, "New sync code for " + (u.nickname || u.name || u.id)), h("p", {}, "Shown once: copy it now and send it to them privately. They enter it in Settings › I have a code, or open the link."), h("div", { cls: "code" }, r.code),
        r.link ? h("p", { cls: "mut" }, r.link) : null,
        h("p", {}, h("button", { cls: "act", onclick: () => copy(r.code) }, "Copy code"), " ", r.link ? h("button", { cls: "act", onclick: () => copy(r.link) }, "Copy link") : null, " ", h("button", { cls: "act", onclick: show }, "Done")));
      return;
    }
    toast("Done: " + what);
    show();
  } catch (e) { toast(e.message); }
}

async function pauseSync(on) {
  if (!confirm(on ? "Pause sync? Apps can still pull, but pushes are refused until you resume." : "Resume sync?")) return;
  try { await api("/api/flags", { syncPaused: on }); syncPill(on); show(); } catch (e) { toast(e.message); }
}

(async () => {
  try {
    ME = await api("/api/me");
    $("foot").replaceChildren("Signed in through Cloudflare Access as ", h("b", {}, ME.admin), h("br"),
      ME.actions ? h("b", {}, "Actions on") : h("b", { cls: "bad" }, "Read-only"), " · every change is logged");
    if (!ME.actions) { $("banner").textContent = "Read-only: actions are switched off (ADMIN_ACTIONS in wrangler.admin.toml)."; $("banner").hidden = false; }
    if ((location.hash.slice(1) || "overview").split("?")[0] !== "overview") api("/api/overview").then((o) => syncPill(o.syncPaused), () => {});
  } catch (e) { return fail(e); }
  addEventListener("hashchange", show);
  show();
})();
`;
