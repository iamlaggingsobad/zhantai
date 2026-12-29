/* What the tests of more than one account on a device share (accounts.test.mjs, accounts-safe.test.mjs) */
import assert from "node:assert/strict";
import { serveApp, openApp, closeBrowser, fixture, seed } from "./app.mjs";
import { startApi } from "./api.mjs";

export let app, api, cards;
export async function start() {
  app = await serveApp();
  api = await startApi(app.url);
  cards = await fixture("cards.json");
}
export async function stop() {
  await closeBrowser();
  await api.close();
  await app.close();
}

export const DAY = 864e5;
export const T0 = Date.now() - 5 * DAY;
export const R = (t, s = 3) => ({ b: 3, d: t + DAY, s, r: s, w: 0, t });
export const dayId = (ago) => new Date(Date.now() - ago * DAY).toLocaleDateString("sv");
export const BASE = { ob: "1", tipx: "1", stampsInit: "1", stamps: "{}" };
export const up = (page) => page.waitForFunction(() => !window.__old && typeof appReady !== "undefined" && appReady && !clBusy && document.getElementById("swo").classList.contains("hid"));
/** f ends with the page reloading: waits until the app is up again */
export async function reloads(page, f) {
  await page.evaluate(() => { window.__old = 1; });
  await f();
  await up(page);
}
/* offline: the app's own files still come, as its service worker (blocked in tests) would give them */
export const OFF = { init: () => Object.defineProperty(Navigator.prototype, "onLine", { get: () => !document.cookie.includes("off=1") }) };
export const offline = (x, on) => x.page.evaluate((on) => { document.cookie = "off=" + (on ? 1 : 0) + ";path=/"; dispatchEvent(new Event(on ? "offline" : "online")); }, on);
export const google = async (page, sub) => page.evaluate((c) => { void onGoogle({ credential: c }); }, await api.googleToken(sub));
/** a device where `sub` studied words 0..n-1 and is signed in */
export async function device(sub, n = 2, local = {}, o = {}) {
  let x = null;
  x = await openApp(app, { cloud: { api: api.url, googleClientId: api.clientId }, ...OFF, ...o, fake: async (route, u) => {
    if (u.startsWith(api.url) && (await x?.context.cookies())?.some((c) => c.name === "off" && c.value === "1")) {
      await route.abort();
      return true;
    }
    return !!(await o.fake?.(route, u));
  } });
  await seed(x.page, { cards, prog: { m: { h: Object.fromEntries(Array.from({ length: n }, (_, i) => [i, R(T0 + i)])) }, u: { 0: { t: sub + "'s note", at: T0 } } }, logs: [{ id: dayId(1), n: n * 5, ok: n * 5 }], local: { ...BASE, ...local } });
  if (sub) {
    await google(x.page, sub);
    await x.page.waitForFunction(() => clSignedIn() && localStorage.getItem("clLast") && !clBusy);
  }
  return x;
}
/** Settings › Add an account, and somebody else signs in there */
export const add = (page, sub) => reloads(page, async () => {
  await page.evaluate(() => openSettings("add"));
  await google(page, sub);
});
/** a tap on their row in Settings */
export async function tapRow(page, name) {
  await page.evaluate(() => openSettings("sync"));
  await page.evaluate((name) => [...document.querySelectorAll("#acls .ac-r")].find((r) => r.querySelector("b").textContent === name).querySelector(".snr").click(), name);
}
export const to = (page, name) => reloads(page, () => tapRow(page, name));
export const rows = (page) => page.evaluate(() => { openSettings("sync"); paintAcct(); return [...document.querySelectorAll("#acls .ac-r")].map((r) => r.querySelector("b").textContent + " | " + r.querySelector("small").textContent + (r.classList.contains("me") ? " | open" : "")); });
export const sync = (page) => page.evaluate(() => cloudSync(true).then((r) => !!r));
export const state = (page) => page.evaluate(async () => {
  const p = (await dbGet("prog", "d1")) || {};
  const log = await dbAll("log");
  return { who: (clUser() || {}).name || "", at: ACCT, words: Object.keys((p.m || {}).h || {}).map(Number), note: ((p.u || {})[0] || {}).t || "", answers: log.reduce((n, l) => n + l.n, 0), revs: (await dbAll("revs")).length, books: (await dbAll("decks")).map((d) => d.name) };
});
export const answer = (page, i) => page.evaluate(async (i) => {
  const p = (await dbGet("prog", "d1")) || { id: "d1", c: {} };
  const t = Date.now();
  p.m ||= {};
  (p.m.h ||= {})[i] = { b: 1, d: t + 864e5, s: 1, r: 1, w: 0, t };
  await dbPut("prog", p);
  await logBump(today(), 1, 1);
  const d = await dbGet("decks", "d1");
  await revPut({ id: newId(), deck: deckKey(d), card: kk(d.cards[i]), mode: "h", t, g: 3, v: 0, el: 0, iv: 1, q: 1 });
  LS.set("lastEdit", String(Date.now()));
}, i);
/** what the server holds of an account: its words, and its answers by day */
export function server(sub) {
  const id = api.rows("users").find((u) => u.google_sub === sub)?.id;
  const mine = (t) => api.rows(t).filter((r) => r.user_id === id);
  return { words: mine("cards").map((r) => cards.findIndex((c) => c.h + "|" + c.p + "|" + c.e === r.card)).sort((a, b) => a - b), answers: mine("days").reduce((n, d) => n + d.n, 0), sessions: mine("sessions").length };
}
/** the account exists already, with word i studied on another device */
export async function elsewhere(sub, i) {
  const x = await device(sub, 0);
  await x.page.evaluate(() => dbPut("prog", { id: "d1", c: {} }));
  await answer(x.page, i);
  assert.equal(await sync(x.page), true);
  await x.context.close();
}
