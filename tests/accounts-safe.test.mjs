/* Accounts on this device, the rarer ways to lose or mix progress: two tabs, the sandbox, a deleted account, a lost list, a
   book update that fails for one of them (src/accounts.ts). Runs the real Worker code locally. */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { start, stop, add, answer, api, app, cards, device, google, reloads, rows, server, state, sync, to, up } from "./helpers/accounts.mjs";

before(start);
after(stop);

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

/** Settings › the bin beside someone else's row */
const bin = (page, name) => page.evaluate((name) => { openSettings("sync"); [...document.querySelectorAll("#acls .ac-r")].find((r) => r.querySelector("b").textContent === name).querySelector(".ib").click(); }, name);
/** the admin (or the person, on another device) deletes the account: it is gone on the server */
const gone = (sub) => api.exec("DELETE FROM users WHERE google_sub = ?", sub);

test("an account deleted and made again with the same Google address: what is on the device joins it, open or not", async () => {
  const A = await device("p-mei", 2);
  await add(A.page, "p-tom");
  await answer(A.page, 7);
  await sync(A.page);
  gone("p-mei");
  gone("p-tom");
  // Tom's is open: his session ends, and he signs in again
  await sync(A.page);
  assert.equal(await A.page.evaluate(() => clSignedIn()), false);
  await google(A.page, "p-tom");
  await A.page.waitForFunction(() => clSignedIn() && LS.get("clLast", "") && !clBusy);
  assert.deepEqual([(await state(A.page)).at, server("p-tom").words, server("p-tom").answers], [1, [7], 1], "all of it is sent again");
  // Mei's isn't
  await add(A.page, "p-mei");
  await A.page.waitForFunction(() => LS.get("clLast", "") && !clBusy);
  assert.deepEqual([(await state(A.page)).at, server("p-mei").words, server("p-mei").answers, (await rows(A.page)).length], [0, [0, 1], 10, 2]);
  assert.deepEqual(A.errors, []);
  await A.context.close();
});

test("the list of accounts got lost: nobody's progress is emptied for somebody new", async () => {
  const A = await device("q-mei", 2);
  await add(A.page, "q-tom");
  await answer(A.page, 7);
  await to(A.page, "q-mei");
  await A.page.evaluate(() => localStorage.setItem("accts", "{}"));
  await add(A.page, "q-lina");
  assert.equal((await state(A.page)).at, 2);
  await A.page.evaluate(() => { localStorage.setItem("acctAt", "1"); });
  await reloads(A.page, () => A.page.reload());
  assert.deepEqual([(await state(A.page)).who, (await state(A.page)).words], ["q-tom", [7]]);
  await A.context.close();
});

test("removing: an answer from a tab still open is counted, own decks are named, and a sync that ends late lists nobody again", async () => {
  const A = await device("r-mei", 1);
  await A.page.evaluate(() => dbPut("decks", { id: "own1", name: "Mei's words", pre: false, cards: [{ h: "我", p: "wǒ", e: "me" }] }));
  await add(A.page, "r-tom");
  await to(A.page, "r-mei");
  const two = await A.context.newPage();
  await two.goto(app.url);
  await two.waitForFunction(() => typeof appReady !== "undefined" && appReady && !clBusy);
  await to(A.page, "r-tom");
  await answer(two, 5);
  await bin(A.page, "r-mei");
  await A.page.waitForSelector("#dlg:not(.hid)");
  assert.match(await A.page.innerText("#dlg"), /1 of r-mei’s answers isn’t in the account yet[^]*The deck “Mei's words” is only on this device/);
  await A.page.click("#dlgc");
  await two.close();
  await A.page.evaluate(() => {
    const all = acInfo();
    delete all[ACCT];
    LS.set("acctRm", JSON.stringify([ACCT]));
    acSave(all);
    acNote(0);
  });
  assert.equal(await A.page.evaluate(() => !!acInfo()[ACCT]), false);
  await A.context.close();
});

test("signed out, then a lesson done: removing the account says something would be lost", async () => {
  const A = await device("s-mei", 1);
  await add(A.page, "s-tom");
  await A.page.evaluate(() => { clForget(); LS.set("lsOk", '{"b1.l01.t1":1}'); LS.set("lastEdit", String(Date.now())); });
  await to(A.page, "s-mei");
  await bin(A.page, "s-tom");
  await A.page.waitForSelector("#dlg:not(.hid)");
  assert.match(await A.page.innerText("#dlg"), /Sign in as s-tom again first to keep them/);
  await A.context.close();
});

test("a book update that can't move another account's progress yet: it waits, and no second update starts", async () => {
  const A = await device("t-mei", 2);
  await add(A.page, "t-tom");
  const why = await A.page.evaluate(async () => {
    const d = await dbGet("decks", "d1");
    const now = d.cards.slice().reverse();
    await acMoveNote("d1", d.cards.map(kk), now.map(kk));
    await dbPut("decks", { ...d, cards: now });
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...a) {
      if (this.name === "prog") throw new DOMException("full", "QuotaExceededError");
      return put.apply(this, a);
    };
    const e = await acMove().then(() => acMoveNote("d1", now.map(kk), d.cards.map(kk))).then(() => "", (x) => x.message);
    IDBObjectStore.prototype.put = put;
    return e;
  });
  assert.match(why, /couldn’t be saved/);
  await to(A.page, "t-mei");
  const s = await A.page.evaluate(async () => { const d = await dbGet("decks", "d1"); return Object.keys((await dbGet("prog", "d1")).m.h).map((i) => kk(d.cards[i])).sort(); });
  assert.deepEqual(s, [0, 1].map((i) => cards[i].h + "|" + cards[i].p + "|" + cards[i].e).sort(), "moved at the next start: the same words");
  await A.context.close();
});

test("the sandbox on in one account: a tab left open on another one isn't in it, and can't leave it", async () => {
  const A = await device("u-mei", 2, { sbxT: "1", sbxSecs: "pre" });
  await add(A.page, "u-tom");
  await to(A.page, "u-mei");
  const two = await A.context.newPage();
  await two.goto(app.url);
  await two.waitForFunction(() => typeof appReady !== "undefined" && appReady && !clBusy);
  await to(A.page, "u-tom");
  await reloads(A.page, async () => {
    await A.page.evaluate(() => sbxOpen());
    await A.page.click("#sbx [data-p=done]");
    await A.page.click("#dlgo");
  });
  assert.deepEqual([await A.page.evaluate(() => sbxOn()), await two.evaluate(() => sbxOn())], [true, false]);
  await answer(two, 5);
  assert.equal(await sync(two), true);
  assert.deepEqual(server("u-mei").words, [0, 1, 5]);
  await A.context.close();
});
