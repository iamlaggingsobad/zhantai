/* Accounts on this device (src/accounts.ts): each one's progress stays its own, here and on the server, whatever happens in
   between: offline, a sync cut off, the app closed halfway, two tabs, the sandbox. Runs the real Worker code locally. */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { serveApp, openApp, closeBrowser, fixture, seed } from "./helpers/app.mjs";
import { startApi } from "./helpers/api.mjs";

let app, api, cards;
before(async () => {
  app = await serveApp();
  api = await startApi(app.url);
  cards = await fixture("cards.json");
});
after(async () => {
  await closeBrowser();
  await api.close();
  await app.close();
});

const DAY = 864e5;
const T0 = Date.now() - 5 * DAY;
const R = (t, s = 3) => ({ b: 3, d: t + DAY, s, r: s, w: 0, t });
const dayId = (ago) => new Date(Date.now() - ago * DAY).toLocaleDateString("sv");
const BASE = { ob: "1", tipx: "1", stampsInit: "1", stamps: "{}" };
const up = (page) => page.waitForFunction(() => !window.__old && typeof appReady !== "undefined" && appReady && !clBusy && document.getElementById("swo").classList.contains("hid"));
/** f ends with the page reloading: waits until the app is up again */
async function reloads(page, f) {
  await page.evaluate(() => { window.__old = 1; });
  await f();
  await up(page);
}
const google = async (page, sub) => page.evaluate((c) => { void onGoogle({ credential: c }); }, await api.googleToken(sub));
/** a device where `sub` studied words 0..n-1 and is signed in */
async function device(sub, n = 2, local = {}, o = {}) {
  const x = await openApp(app, { cloud: { api: api.url, googleClientId: api.clientId }, ...o });
  await seed(x.page, { cards, prog: { m: { h: Object.fromEntries(Array.from({ length: n }, (_, i) => [i, R(T0 + i)])) }, u: { 0: { t: sub + "'s note", at: T0 } } }, logs: [{ id: dayId(1), n: n * 5, ok: n * 5 }], local: { ...BASE, ...local } });
  if (sub) {
    await google(x.page, sub);
    await x.page.waitForFunction(() => clSignedIn() && localStorage.getItem("clLast") && !clBusy);
  }
  return x;
}
/** Settings › Add an account, and somebody else signs in there */
const add = (page, sub) => reloads(page, async () => {
  await page.evaluate(() => openSettings("add"));
  await google(page, sub);
});
/** a tap on their row in Settings */
async function tapRow(page, name) {
  await page.evaluate(() => openSettings("sync"));
  await page.evaluate((name) => [...document.querySelectorAll("#acls .ac-r")].find((r) => r.querySelector("b").textContent === name).querySelector(".snr").click(), name);
}
const to = (page, name) => reloads(page, () => tapRow(page, name));
const rows = (page) => page.evaluate(() => { openSettings("sync"); paintAcct(); return [...document.querySelectorAll("#acls .ac-r")].map((r) => r.querySelector("b").textContent + " | " + r.querySelector("small").textContent + (r.classList.contains("me") ? " | open" : "")); });
const sync = (page) => page.evaluate(() => cloudSync(true).then((r) => !!r));
const state = (page) => page.evaluate(async () => {
  const p = (await dbGet("prog", "d1")) || {};
  const log = await dbAll("log");
  return { who: (clUser() || {}).name || "", at: ACCT, words: Object.keys((p.m || {}).h || {}).map(Number), note: ((p.u || {})[0] || {}).t || "", answers: log.reduce((n, l) => n + l.n, 0), revs: (await dbAll("revs")).length, books: (await dbAll("decks")).map((d) => d.name) };
});
const answer = (page, i) => page.evaluate(async (i) => {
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
function server(sub) {
  const id = api.rows("users").find((u) => u.google_sub === sub)?.id;
  const mine = (t) => api.rows(t).filter((r) => r.user_id === id);
  return { words: mine("cards").map((r) => cards.findIndex((c) => c.h + "|" + c.p + "|" + c.e === r.card)).sort((a, b) => a - b), answers: mine("days").reduce((n, d) => n + d.n, 0), sessions: mine("sessions").length };
}
/** the account exists already, with word i studied on another device */
async function elsewhere(sub, i) {
  const x = await device(sub, 0);
  await x.page.evaluate(() => dbPut("prog", { id: "d1", c: {} }));
  await answer(x.page, i);
  assert.equal(await sync(x.page), true);
  await x.context.close();
}

test("add someone, switch back and forth: progress, notes and settings never mix, here or on the server", async () => {
  await elsewhere("a-tom", 9);
  const A = await device("a-mei", 2, { goal: "35", idName: "Mei", theme: "dark" });
  await add(A.page, "a-tom");
  let s = await state(A.page);
  assert.deepEqual([s.who, s.at, s.words, s.answers, s.note], ["a-tom", 1, [9], 1, "a-tom's note"].map((x, i) => i === 4 ? s.note : x));
  assert.ok(!/mei/.test(s.note), "not Mei's note");
  assert.deepEqual(s.books, ["ACICC_Book1"], "the book is there without a download");
  assert.deepEqual(await A.page.evaluate(() => [LS.get("goal", "20"), LS.get("idName", ""), LS.get("theme", "")]), ["20", "", "dark"], "own settings; the look is the device's");
  assert.deepEqual(await rows(A.page), ["a-mei | Synced just now", "a-tom | a-tom@example.com | open"]);
  await answer(A.page, 4);
  await sync(A.page);
  await to(A.page, "a-mei");
  s = await state(A.page);
  assert.deepEqual([s.who, s.at, s.words, s.answers, s.note], ["a-mei", 0, [0, 1], 10, "a-mei's note"]);
  assert.equal(await A.page.evaluate(() => LS.get("goal", "")), "35");
  await answer(A.page, 6);
  await to(A.page, "a-tom");
  assert.deepEqual((await state(A.page)).words, [4, 9]);
  assert.deepEqual([server("a-mei").words, server("a-tom").words], [[0, 1, 6], [4, 9]]);
  assert.deepEqual([server("a-mei").answers, server("a-tom").answers], [11, 2]);
  assert.deepEqual(A.errors, []);
  await A.context.close();
});

test("offline: it says what isn't sent, switches anyway or stays, and sends it when that account is open again", async () => {
  const A = await device("b-mei", 1);
  await add(A.page, "b-tom");
  await to(A.page, "b-mei");
  await A.context.setOffline(true);
  // nothing waiting: straight there and back, with no internet
  await to(A.page, "b-tom");
  await to(A.page, "b-mei");
  await answer(A.page, 5);
  await answer(A.page, 6);
  await tapRow(A.page, "b-tom");
  await A.page.waitForSelector("#dlg:not(.hid)");
  assert.match(await A.page.innerText("#dlg"), /offline[^]*2 of b-mei’s answers aren’t in the account yet/);
  await A.page.click("#dlgc");
  await A.page.waitForSelector("#dlg", { state: "hidden" });
  assert.equal((await state(A.page)).who, "b-mei", "Stay stays");
  await reloads(A.page, async () => {
    await tapRow(A.page, "b-tom");
    await A.page.click("#dlgo");
  });
  assert.deepEqual((await rows(A.page))[0], "b-mei | 2 answers waiting to sync");
  await A.context.setOffline(false);
  await sync(A.page);
  assert.deepEqual([server("b-mei").words, server("b-tom").words], [[0], []], "Tom's sync takes nothing of Mei's along");
  await to(A.page, "b-mei");
  await sync(A.page);
  assert.deepEqual(server("b-mei").words, [0, 5, 6]);
  assert.equal((await rows(A.page))[0], "b-mei | b-mei@example.com | open");
  assert.deepEqual(A.errors, []);
  await A.context.close();
});

test("the server is down: the same question, and nothing is lost", async () => {
  let down = false;
  const A = await device("c-mei", 1, {}, { fake: async (route, u) => {
    if (!down || !u.includes("/sync/push")) return false;
    await route.fulfill({ status: 503, json: { error: "maintenance" } });
    return true;
  } });
  await add(A.page, "c-tom");
  await to(A.page, "c-mei");
  down = true;
  await answer(A.page, 3);
  await tapRow(A.page, "c-tom");
  await A.page.waitForSelector("#dlg:not(.hid)");
  assert.match(await A.page.innerText("#dlg"), /c-mei couldn’t sync[^]*1 of c-mei’s answers isn’t/);
  await reloads(A.page, () => A.page.click("#dlgo"));
  assert.equal((await state(A.page)).who, "c-tom");
  down = false;
  await to(A.page, "c-mei");
  await sync(A.page);
  assert.deepEqual(server("c-mei").words, [0, 3]);
  await A.context.close();
});

test("the app is closed while a new account's progress is still coming: the next start gets the rest", async () => {
  await elsewhere("d-tom", 8);
  let cut = false;
  const A = await device("d-mei", 2, {}, { fake: async (route, u) => {
    if (!cut || !u.includes("/sync/pull")) return false;
    await new Promise((r) => setTimeout(r, 400));
    await route.abort();
    return true;
  } });
  cut = true;
  await A.page.evaluate(() => { window.__old = 1; openSettings("add"); });
  await google(A.page, "d-tom");
  await A.page.waitForFunction(() => !window.__old && typeof ACCT !== "undefined" && ACCT === 1);
  await A.page.waitForTimeout(100);
  cut = false;
  await A.page.evaluate(() => { window.__old = 1; });
  await A.page.reload();
  await up(A.page);
  await sync(A.page);
  assert.deepEqual((await state(A.page)).words, [8]);
  assert.equal(await A.page.evaluate(() => LS.get("acNew", "none")), "none");
  assert.deepEqual([server("d-tom").words, server("d-mei").words], [[8], [0, 1]]);
  await to(A.page, "d-mei");
  assert.deepEqual((await state(A.page)).words, [0, 1]);
  await A.context.close();
});

test("the same account twice is one account; one that was signed out keeps its place; five at most", async () => {
  const A = await device("e-mei", 1);
  await A.page.evaluate(() => openSettings("add"));
  await google(A.page, "e-mei");
  await A.page.waitForFunction(() => /already open/.test(document.getElementById("toast").textContent));
  assert.equal((await rows(A.page)).length, 1);
  await A.page.waitForTimeout(100);
  assert.equal(server("e-mei").sessions, 1, "the second session is ended");
  await add(A.page, "e-tom");
  await add(A.page, "e-mei");
  assert.deepEqual([(await state(A.page)).who, (await rows(A.page)).length], ["e-mei", 2], "back to the place it has");

  // Mei's sessions end elsewhere: her row stays, her progress too, shut until she signs in again
  await to(A.page, "e-tom");
  api.exec("DELETE FROM sessions WHERE user_id = (SELECT id FROM users WHERE google_sub = 'e-mei')");
  await to(A.page, "e-mei");
  await A.page.waitForFunction(() => !clSignedIn());
  assert.equal((await rows(A.page))[0], "e-mei | Signed out. Sign in again | open");
  await to(A.page, "e-tom");
  assert.equal((await rows(A.page))[0], "e-mei | Signed out. Sign in again");
  await tapRow(A.page, "e-mei");
  assert.match(await A.page.innerText("#sp-add"), /Sign in as e-mei again/);
  await add(A.page, "e-mei");
  assert.deepEqual([(await state(A.page)).at, (await state(A.page)).words], [0, [0]]);

  for (const x of ["e-3", "e-4", "e-5"]) await add(A.page, x);
  assert.equal((await rows(A.page)).length, 5);
  assert.equal(await A.page.evaluate(() => !!document.querySelector("#acls .ac-add")), false);
  await A.page.evaluate(() => openSettings("add"));
  await google(A.page, "e-6");
  await A.page.waitForFunction(() => /5 accounts is the most/.test(document.getElementById("toast").textContent));
  await A.page.waitForTimeout(100);
  assert.equal(server("e-6").sessions, 0);
  await A.context.close();
});

test("signed out and somebody else signs in: their own place, not mixed; progress of nobody still joins", async () => {
  const A = await device("f-mei", 2);
  await A.page.evaluate(() => clForget());
  await reloads(A.page, () => google(A.page, "f-tom"));
  const s = await state(A.page);
  assert.deepEqual([s.who, s.at, s.words], ["f-tom", 1, []]);
  assert.deepEqual([server("f-tom").words, server("f-mei").words], [[], [0, 1]]);
  assert.equal((await rows(A.page))[0], "f-mei | Signed out. Sign in again");
  await A.context.close();
  const B = await device(null, 2);
  await google(B.page, "f-nobody");
  await B.page.waitForFunction(() => clSignedIn() && localStorage.getItem("clLast") && !clBusy);
  assert.deepEqual([(await state(B.page)).at, server("f-nobody").words], [0, [0, 1]]);
  await B.context.close();
});

test("removing: the session ends, the progress goes from the device and stays in the account; halfway is finished later", async () => {
  const A = await device("g-mei", 2, { idPhoto: "data:x" });
  await add(A.page, "g-tom");
  await answer(A.page, 7);
  await sync(A.page);
  const drop = async (name) => {
    await A.page.evaluate(() => openSettings("sync"));
    await A.page.evaluate((name) => { const r = [...document.querySelectorAll("#acls .ac-r")].find((r) => r.querySelector("b").textContent === name); (r.querySelector(".ib") || document.getElementById("acout")).click(); }, name);
    await A.page.waitForSelector("#dlg:not(.hid)");
  };
  // someone else's row
  await drop("g-mei");
  assert.match(await A.page.innerText("#dlg"), /stays in the account[^]*photo on the ID card is only on this device/);
  await A.page.click("#dlgo");
  await A.page.waitForFunction(() => document.querySelectorAll("#acls .ac-r").length === 1);
  await A.page.waitForFunction(() => !LS.get("acctRm", ""));
  assert.deepEqual(await A.page.evaluate(() => Object.keys(localStorage).filter((k) => ["clTok", "clSent", "stamps", "idPhoto", "own"].includes(k))), []);
  assert.equal(await A.page.evaluate(() => dbp.then((d) => new Promise((r) => { const q = d.transaction("prog").objectStore("prog").getAll(); q.onsuccess = () => r(q.result.length); }))), 0);
  assert.equal(server("g-mei").sessions, 0);
  assert.deepEqual([server("g-mei").words, (await state(A.page)).words, (await state(A.page)).books], [[0, 1], [7], ["ACICC_Book1"]]);

  // back again: everything returns from the account, into the free place
  await add(A.page, "g-mei");
  assert.deepEqual([(await state(A.page)).at, (await state(A.page)).words, (await state(A.page)).answers], [0, [0, 1], 10]);

  // the open one, with the app closed before its data is gone
  await to(A.page, "g-tom");
  await A.page.evaluate(() => { window.wipe = acWipe; });
  await drop("g-tom");
  await A.page.evaluate(() => { acRmAll = undefined; }).catch(() => undefined);
  await reloads(A.page, () => A.page.click("#dlgo"));
  assert.deepEqual([(await state(A.page)).who, (await rows(A.page)).length], ["g-mei", 1]);
  assert.deepEqual(await A.page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("@1:"))), []);

  // the first place is free now. An app without accounts (a rollback) that was used meanwhile knows only that one: it's listed
  await add(A.page, "g-tom");
  await reloads(A.page, async () => {
    await A.page.evaluate(() => { document.getElementById("dlgc")?.click(); openSettings("sync"); });
    await drop("g-mei");
    await A.page.click("#dlgo");
    await A.page.waitForFunction(() => document.querySelectorAll("#acls .ac-r").length === 1);
    await A.page.waitForFunction(() => !LS.get("acctRm", ""));
    await A.page.evaluate(() => { localStorage.setItem("lastEdit", "5"); localStorage.setItem("idName", "Old"); localStorage.setItem("idPhoto", "x"); });
    await A.page.reload();
  });
  assert.deepEqual(await rows(A.page), ["Old | Only on this device", "g-tom | g-tom@example.com | open"]);
  await drop("Old");
  assert.match(await A.page.innerText("#dlg"), /in no account, only on this device/);
  await A.page.click("#dlgo");
  await A.page.waitForFunction(() => !LS.get("acctRm", "") && !localStorage.getItem("lastEdit"));
  await add(A.page, "g-mei");
  await drop("g-tom");
  await A.page.click("#dlgo");
  await A.page.waitForFunction(() => !LS.get("acctRm", "") && document.querySelectorAll("#acls .ac-r").length === 1);

  // the last one: an empty app with its books, ready for anyone
  await drop("g-mei");
  await reloads(A.page, () => A.page.click("#dlgo"));
  const s = await state(A.page);
  assert.deepEqual([s.who, s.at, s.words, s.answers, s.note, s.books], ["", 0, [], 0, "", ["ACICC_Book1"]]);
  assert.equal(await A.page.evaluate(() => $("acwrap").classList.contains("hid")), true);
  assert.deepEqual(A.errors, []);
  await A.context.close();
});

test("removing with answers that never reached the account: it says how many are lost, and Keep keeps them", async () => {
  const A = await device("h-mei", 1);
  await A.context.setOffline(true);
  await answer(A.page, 3);
  await A.page.evaluate(() => { openSettings("sync"); document.getElementById("acout").click(); });
  await A.page.waitForSelector("#dlg:not(.hid)");
  assert.match(await A.page.innerText("#dlg"), /1 of h-mei’s answers isn’t in the account yet[^]*Remove, lose 1/);
  await A.page.click("#dlgc");
  await A.page.waitForSelector("#dlg", { state: "hidden" });
  assert.deepEqual((await state(A.page)).words, [0, 3]);
  // the same when the session has ended: only signing in again sends them
  await A.page.evaluate(() => { clForget(); openSettings("sync"); paintAcct(); document.getElementById("acout").click(); });
  await A.page.waitForSelector("#dlg:not(.hid)");
  assert.match(await A.page.innerText("#dlg"), /1 of h-mei’s answers isn’t[^]*Sign in as h-mei again first/);
  await A.page.click("#dlgc");
  await A.context.close();
});

test("books: one download for all; names, deletes and own decks stay each account's; an update moves everyone's progress", async () => {
  const A = await device("i-mei", 3);
  await A.page.evaluate(() => dbPut("decks", { id: "own1", name: "Mei's words", pre: false, cards: [{ h: "我", p: "wǒ", e: "me" }] }));
  await add(A.page, "i-tom");
  assert.deepEqual((await state(A.page)).books, ["ACICC_Book1"], "not Mei's own deck");
  await answer(A.page, 1);
  // renamed by Tom: his name for it only
  await A.page.evaluate(async () => { const d = await dbGet("decks", "d1"); d.src ||= d.name; d.name = "Tom's book"; await dbPut("decks", d); });
  assert.deepEqual((await state(A.page)).books, ["Tom's book"]);
  await sync(A.page);
  assert.deepEqual(server("i-tom").words, [1], "and it still syncs as the same book");
  // a new version of the book, with its cards in another order
  await A.page.evaluate(async () => {
    const d = await dbGet("decks", "d1");
    const now = d.cards.slice().reverse();
    const at = (i) => d.cards.length - 1 - i;
    await acMoveNote("d1", d.cards.map(kk), now.map(kk));
    const p = await dbGet("prog", "d1");
    await dbPut("decks", { ...d, cards: now });
    await dbPut("prog", { ...p, m: { h: { [at(1)]: p.m.h[1] } } });
    // closed here, before the others' progress was moved
  });
  await reloads(A.page, () => A.page.reload());
  assert.equal(await A.page.evaluate(() => LS.get("acctMv", "none")), "none");
  await to(A.page, "i-mei");
  const s = await A.page.evaluate(async () => { const d = await dbGet("decks", "d1"); const p = await dbGet("prog", "d1"); return { names: (await dbAll("decks")).map((x) => x.name), words: Object.keys(p.m.h).map((i) => kk(d.cards[i])).sort(), note: kk(d.cards[Object.keys(p.u)[0]]) }; });
  const key = (i) => cards[i].h + "|" + cards[i].p + "|" + cards[i].e;
  assert.deepEqual(s.words, [0, 1, 2].map(key).sort(), "the same words as before");
  assert.equal(s.note, key(0));
  assert.deepEqual(s.names, ["ACICC_Book1", "Mei's words"]);
  // Mei deletes it: Tom keeps it, with its progress; then Tom too, and it's gone
  await A.page.evaluate(async () => { const d = await dbGet("decks", "d1"); markDel(d.name); await removeDeck(d); });
  assert.deepEqual((await state(A.page)).books, ["Mei's words"]);
  await sync(A.page);
  assert.deepEqual((await state(A.page)).books, ["Mei's words"], "her account's progress for it doesn't bring it back");
  // Install puts it back at once
  assert.equal(await A.page.evaluate(() => acBooksHere().then((l) => l.map((d) => d.id).join())), "d1");
  await to(A.page, "i-tom");
  assert.deepEqual([(await state(A.page)).books, (await state(A.page)).words.length], [["Tom's book"], 1]);
  await A.page.evaluate(async () => { const d = await dbGet("decks", "d1"); await removeDeck(d); });
  assert.equal(await A.page.evaluate(() => tx("decks", "readonly", (o) => o.getAll()).then((l) => l.map((d) => d.id).join())), "own1");
  assert.deepEqual(A.errors, []);
  await A.context.close();
});

test("scans and lessons: kept once, shown only to an account that may read them, gone with the last one that may", async () => {
  const A = await device("j-mei", 1);
  const vols = { b1t: { rev: "r1", pages: 2, sections: [{ n: 1, from: 1, to: 2 }] } };
  await add(A.page, "j-tom");
  await to(A.page, "j-mei");
  const kept = () => A.page.evaluate(async () => (await caches.has("zt-books")) ? (await (await caches.open("zt-books")).keys()).length : 0);
  await A.page.evaluate(async (vols) => {
    LS.set("books", JSON.stringify(vols));
    await (await caches.open("zt-books")).put(CL.api + "/books/b1t/001?r=r1", new Response("x"));
  }, vols);
  // the test server gives nobody books: hold its answer back, as if offline, so only the switch is tested
  await A.context.setOffline(true);
  await to(A.page, "j-tom");
  assert.deepEqual([await A.page.evaluate(() => Object.keys(bpVols()).length), await kept()], [0, 1], "Tom doesn't see them, and they aren't thrown away");
  await A.page.evaluate(() => acPages({}));
  assert.equal(await kept(), 1, "nor by his own sync");
  await to(A.page, "j-mei");
  assert.equal(await A.page.evaluate(() => Object.keys(bpVols()).length), 1);
  await A.page.evaluate(() => { openSettings("sync"); document.getElementById("acout").click(); });
  await A.page.waitForSelector("#dlg:not(.hid)");
  await reloads(A.page, () => A.page.click("#dlgo"));
  assert.equal(await kept(), 0);
  await A.context.close();
});

test("two tabs: one left open stays with its account, and what is answered there goes to that account", async () => {
  const A = await device("k-mei", 1);
  await add(A.page, "k-tom");
  await to(A.page, "k-mei");
  const two = await A.context.newPage();
  await two.goto(app.url);
  await two.waitForFunction(() => typeof appReady !== "undefined" && appReady && !clBusy);
  await to(A.page, "k-tom");
  await answer(two, 5);
  await answer(A.page, 6);
  assert.equal(await sync(two), true);
  assert.equal(await sync(A.page), true);
  assert.deepEqual([server("k-mei").words, server("k-tom").words], [[0, 5], [6]]);
  // Mei is removed in one tab: the other can't go on writing in a place that is free for somebody else
  await two.evaluate(() => { window.__old = 1; });
  await A.page.evaluate(() => { openSettings("sync"); [...document.querySelectorAll("#acls .ac-r")].find((r) => r.querySelector("b").textContent === "k-mei").querySelector(".ib").click(); });
  await A.page.waitForSelector("#dlg:not(.hid)");
  await A.page.click("#dlgo");
  await up(two);
  assert.deepEqual([(await state(two)).who, (await rows(two)).length], ["k-tom", 1]);
  await A.context.close();
});

test("Delete account: its progress stays on the device as nobody's, and the other account is left alone", async () => {
  const A = await device("o-mei", 2);
  await add(A.page, "o-tom");
  await answer(A.page, 6);
  await sync(A.page);
  await A.page.evaluate(() => { openSettings("sync"); document.getElementById("acdel").click(); });
  await A.page.waitForSelector("#dlg:not(.hid)");
  await A.page.click("#dlgo");
  await A.page.waitForFunction(() => !clSignedIn());
  assert.deepEqual((await state(A.page)).words, [6]);
  assert.match((await rows(A.page))[1], /Only on this device \| open/);
  await to(A.page, "o-mei");
  await sync(A.page);
  assert.deepEqual([(await state(A.page)).words, server("o-mei").words], [[0, 1], [0, 1]]);
  await A.context.close();
});

test("Reset all progress in one account leaves the other alone", async () => {
  const A = await device("l-mei", 2);
  await add(A.page, "l-tom");
  await answer(A.page, 6);
  await reloads(A.page, () => A.page.evaluate(() => { void rsDoIt(); }));
  assert.deepEqual((await state(A.page)).words, []);
  await to(A.page, "l-mei");
  assert.deepEqual([(await state(A.page)).words, await A.page.evaluate(() => rsAt())], [[0, 1], 0]);
  await to(A.page, "l-tom");
  await reloads(A.page, async () => { await A.page.evaluate(() => { void rsUndo(); }); await A.page.click("#dlgo"); });
  assert.deepEqual((await state(A.page)).words, [6]);
  await A.context.close();
});

test("the sandbox works on the open account, and wiping there never touches another one", async () => {
  const ALL = { sbxT: "1", sbxSecs: "pre" };
  const A = await device("m-mei", 2, ALL);
  await add(A.page, "m-tom");
  await answer(A.page, 8);
  await sync(A.page);
  for (const [who, words, other, others] of [["m-tom", [8], "m-mei", [0, 1]], ["m-mei", [0, 1], "m-tom", [8]]]) {
    await reloads(A.page, async () => {
      await A.page.evaluate(() => sbxOpen());
      await A.page.click("#sbx [data-p=done]");
      await A.page.click("#dlgo");
    });
    assert.equal(await A.page.evaluate(() => sbxOn() && !clSignedIn()), true, who + " is signed out while testing");
    assert.ok((await state(A.page)).words.length > 3);
    await A.page.evaluate(() => { document.getElementById("sbx")?.remove(); openSettings("sync"); });
    assert.equal(await A.page.evaluate(() => $("acwrap").classList.contains("hid")), true, "no switching in the sandbox");
    await reloads(A.page, async () => { await A.page.evaluate(() => { closeSettings(); void sbxLeave(); }); await A.page.click("#dlgo"); });
    await A.page.waitForFunction(() => clSignedIn() && LS.get("clLast", "") && !clBusy);
    assert.deepEqual([(await state(A.page)).who, (await state(A.page)).words], [who, words]);
    await to(A.page, other);
    assert.deepEqual((await state(A.page)).words, others, "and " + other + " never noticed");
  }
  assert.deepEqual([server("m-mei").words, server("m-tom").words], [[0, 1], [8]]);
  assert.deepEqual(A.errors, []);
  await A.context.close();
});

test("a sync code: a link adds that account beside the open one, and a new code is shown once its account is open", async () => {
  const A = await device("n-mei", 1);
  const code = await A.page.evaluate(() => fetch(CL.api + "/auth/code/new", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ device: "device-zzzz", nickname: "Lina" }) }).then((r) => r.json()).then((r) => r.code));
  await A.page.evaluate((c) => { location.hash = "code=" + c; }, code);
  await A.page.reload();
  await A.page.waitForSelector("#dlg:not(.hid)");
  assert.match(await A.page.innerText("#dlg"), /Add this account/);
  await reloads(A.page, () => A.page.click("#dlgo"));
  assert.deepEqual([(await rows(A.page)).map((r) => r.split(" |")[0]), await A.page.evaluate(() => normCode(LS.get("clCode", "")))], [["n-mei", "Lina"], code.replace(/-/g, "")]);
  await reloads(A.page, async () => {
    await A.page.evaluate(() => { openSettings("add"); document.getElementById("adnew").click(); });
    await A.page.fill("#dlgi", "Kai");
    await A.page.click("#dlgo");
  });
  await A.page.waitForSelector("#cdlg:not(.hid)");
  assert.equal(await A.page.evaluate(() => acInfo()[ACCT].name), "Kai");
  assert.equal(await A.page.textContent("#cdlgc"), await A.page.evaluate(() => LS.get("clCode", "")));
  await A.context.close();
});
