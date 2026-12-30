/* Accounts on this device (src/accounts.ts): each one's progress stays its own, here and on the server, whatever happens in
   between: offline, a sync cut off, the app closed halfway, two tabs, the sandbox. Runs the real Worker code locally. */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { start, stop, add, answer, api, cards, device, elsewhere, google, offline, reloads, rows, server, state, sync, tapRow, to, up } from "./helpers/accounts.mjs";

before(start);
after(stop);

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
  await offline(A, true);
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
  await offline(A, false);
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
  await offline(A, true);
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
  // Playwright's WebKit empties a page's caches at every reload, on any page: there only who sees them is tested
  const lost = process.env.BROWSER === "webkit";
  const kept = () => A.page.evaluate(async () => (await caches.has("zt-books")) ? (await (await caches.open("zt-books")).keys()).length : 0);
  const put = () => A.page.evaluate(async () => (await caches.open("zt-books")).put(CL.api + "/books/b1t/001?r=r1", new Response("x")));
  // the test server gives nobody books: hold its answer back, as if offline, so only the switch is tested
  await A.page.waitForLoadState("networkidle");
  await offline(A, true);
  await A.page.evaluate((vols) => LS.set("books", JSON.stringify(vols)), vols);
  await put();
  await to(A.page, "j-tom");
  assert.deepEqual([await A.page.evaluate(() => Object.keys(bpVols()).length), await kept()], [0, lost ? 0 : 1], "Tom doesn't see them, and they aren't thrown away");
  await A.page.evaluate(() => acPages({}));
  assert.equal(await kept(), lost ? 0 : 1, "nor by his own sync");
  await to(A.page, "j-mei");
  assert.equal(await A.page.evaluate(() => Object.keys(bpVols()).length), 1);
  await A.page.evaluate(() => { openSettings("sync"); document.getElementById("acout").click(); });
  await A.page.waitForSelector("#dlg:not(.hid)");
  await reloads(A.page, () => A.page.click("#dlgo"));
  assert.equal(await kept(), 0);
  await A.context.close();
});

test("the order and pins of Your lines are each account's own, here and on the server", async () => {
  await elsewhere("o-tom", 9);
  const A = await device("o-mei", 2);
  const mine = () => A.page.evaluate(() => ["lnOrd", "lnPins", "lnAuto"].map((k) => LS.get(k, "")));
  await A.page.evaluate(() => {
    pickSet("lnOrd", '["ACICC_Book2","ACICC_Book1"]');
    pickSet("lnPins", '["ACICC_Book1"]');
    pickSet("lnAuto", "0");
  });
  await sync(A.page);
  await add(A.page, "o-tom");
  assert.deepEqual(await mine(), ["", "", ""], "Tom starts in book order");
  await A.page.evaluate(() => pickSet("lnPins", "[]"));
  await sync(A.page);
  await to(A.page, "o-mei");
  await sync(A.page);
  assert.deepEqual(await mine(), ['["ACICC_Book2","ACICC_Book1"]', '["ACICC_Book1"]', "0"]);
  const kept = (sub) => {
    const id = api.rows("users").find((u) => u.google_sub === sub).id;
    return api.rows("notes").filter((n) => n.user_id === id && /^ln/.test(n.card)).map((n) => n.card).sort();
  };
  assert.deepEqual([kept("o-mei"), kept("o-tom")], [["lnAuto", "lnOrd", "lnPins"], ["lnPins"]]);
  assert.deepEqual(A.errors, []);
  await A.context.close();
});
