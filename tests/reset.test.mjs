/* Reset all progress (src/reset.ts, server/src/reset.ts): on one device, across devices, offline, halfway through, signed
   out, and put back. Runs the real Worker code locally (tests/helpers/api.mjs). */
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
const T0 = Date.now() - 9 * DAY;
const R = (t, s) => ({ b: 3, d: t + DAY, s, r: s, w: 0, t });
const dayId = (ago) => new Date(Date.now() - ago * DAY).toLocaleDateString("sv");
const OLD = { m: { h: { 0: R(T0, 3), 1: R(T0 + 5, 4) } }, u: { 0: { t: "my note", at: T0 } } };
const OLDLOG = [{ id: dayId(1), n: 10, ok: 8 }, { id: dayId(2), n: 7, ok: 7 }];
const OLDLS = {
  stamps: JSON.stringify({ first: dayId(2), "S:R28": dayId(2), "card:sunrise": dayId(1) }), stampsInit: "1", ob: "1", tipx: "1",
  lsOk: '{"b1.l01.t1":1}', lsFin: '{"B1L01":1}', lsAt: '{"B1L01":3}', idStamp: "R28", rideD: dayId(1), lnOrd: '["ACICC_Book2"]', lnPins: '["ACICC_Book1"]', lnAuto: "0", idName: "Mei", goal: "35", theme: "dark",
  toneConf: '{"12":3}', skOk: '{"一":1790000000000}', pickT: JSON.stringify({ "at:B1L01": T0, idName: T0, idStamp: T0, rideD: T0 }),
};

/** a device: signed in as sub (null: signed out), with old progress on it, or none */
async function device(sub, old = true, o = {}) {
  const x = await openApp(app, { cloud: { api: api.url, googleClientId: api.clientId }, ...o });
  await seed(x.page, { cards, prog: old ? OLD : null, logs: old ? OLDLOG : [], local: old ? OLDLS : { ob: "1", tipx: "1", stampsInit: "1", stamps: "{}" } });
  if (sub) {
    await signIn(x.page, sub);
  }
  return x;
}
const signIn = async (page, sub) => page.evaluate((c) => onGoogle({ credential: c }), await api.googleToken(sub));
const sync = (page) => page.evaluate(() => cloudSync(true).then((r) => !!r));
/** everything a reset touches or must not */
const state = (page) => page.evaluate(async () => {
  const p = (await dbGet("prog", "d1")) || {};
  const log = await dbAll("log");
  return {
    // the answered ones; a done lesson's words join the reviews by themselves, five a day (met.ts)
    words: Object.values((p.m || {}).h || {}).filter((r) => r.r + r.w).length, recs: Object.keys((p.m || {}).h || {}).length, note: ((p.u || {})[0] || {}).t || "", answers: log.reduce((n, l) => n + l.n, 0), streak: streak(await logs()), revs: (await dbAll("revs")).length,
    stamps: Object.keys(stampsGot()).length, lessons: LS.get("lsOk", "{}") + LS.get("lsFin", "{}") + LS.get("lsAt", "{}"), name: LS.get("idName", ""), goal: LS.get("goal", ""),
    lines: LS.get("lnOrd", "") + LS.get("lnPins", "") + LS.get("lnAuto", ""),
  };
});
const ZERO = { words: 0, recs: 0, note: "my note", answers: 0, streak: 0, revs: 0, stamps: 0, lessons: "{}{}{}", name: "Mei", goal: "35", lines: "" };
/** an answer, as a ride saves it */
const answer = (page, i, t = Date.now()) => page.evaluate(async ([i, t]) => {
  const p = (await dbGet("prog", "d1")) || { id: "d1", c: {} };
  p.m ||= {};
  (p.m.h ||= {})[i] = { b: 1, d: t + 864e5, s: 1, r: 1, w: 0, t };
  await dbPut("prog", p);
  await logBump(today(), 1, 1);
  const d = await dbGet("decks", "d1");
  await revPut({ id: newId(), deck: deckKey(d), card: kk(d.cards[i]), mode: "h", t, g: 3, v: 0, el: 0, iv: 1, q: 1 });
  LS.set("lastEdit", String(Date.now()));
}, [i, t]);
/** runs f, which ends with the page reloading, and waits until the app is up again */
async function reloads(page, f) {
  await page.evaluate(() => { window.__old = 1; });
  await f();
  await page.waitForFunction(() => !window.__old && typeof appReady !== "undefined" && appReady);
}
const up = (page, id) => page.waitForFunction((id) => !document.getElementById(id).classList.contains("hid"), id);
/** the whole press, as a person makes it: Settings, Sync and backup, Reset all progress, and the button held */
async function reset(page) {
  await reloads(page, async () => {
    await page.evaluate(() => openSettings("reset"));
    await page.evaluate(() => document.getElementById("rshold").dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })));
  });
  await up(page, "rsok");
}
async function putBack(page) {
  await reloads(page, async () => {
    await page.evaluate(() => { void rsUndo(); });
    await page.waitForSelector("#dlg:not(.hid)");
    await page.click("#dlgo");
  });
  await up(page, "rsok");
}

test("signed in: progress goes, notes, name and settings stay; a new device starts at zero; put back, all of it returns", async () => {
  const A = await device("reset-one");
  await A.page.evaluate(() => openSettings("sync"));
  await A.page.click("#rsrow");
  await up(A.page, "sp-reset");
  await A.page.waitForFunction(() => document.querySelectorAll("#rsgo b").length === 5);
  assert.deepEqual(await A.page.$$eval("#rsgo b", (e) => e.map((x) => x.textContent)), ["2", "1", "2 days", "17", "1"], "your own numbers");
  const before = await state(A.page);
  await reset(A.page);
  assert.match(await A.page.innerText("#rsok"), /first station/);
  assert.deepEqual(await state(A.page), ZERO);
  assert.equal(await A.page.evaluate(() => LS.get("theme", "")), "dark");
  assert.equal(await sync(A.page), true);
  assert.deepEqual(await state(A.page), ZERO, "its next sync brings nothing back");

  const B = await device("reset-one", false);
  assert.deepEqual(await state(B.page), { ...ZERO, goal: "" }, "a new device gets the notes and the name, no progress");

  // today's stamp counts again although the account had one of that day before, and the day counts from one
  await answer(A.page, 5);
  await A.page.evaluate(() => LS.set("stamps", JSON.stringify({ first: today() })));
  await sync(A.page);
  await sync(B.page);
  const b = await state(B.page);
  assert.deepEqual([b.words, b.answers, b.stamps, b.revs], [1, 1, 1, 1]);

  await putBack(A.page);
  assert.match(await A.page.innerText("#rsok"), /Everything is back/);
  const s = await state(A.page);
  assert.deepEqual([s.words, s.answers, s.revs, s.lessons], [3, before.answers + 1, 1, before.lessons], "and the answer made since");
  assert.deepEqual(await A.page.evaluate(() => { const g = stampsGot(); return [g.first, g["S:R28"], g["card:sunrise"]]; }), [dayId(2), dayId(2), dayId(1)], "each stamp with its first day");
  assert.equal(await A.page.evaluate(() => LS.get("toneConf", "")), OLDLS.toneConf, "also what only this device kept");
  await sync(B.page);
  assert.deepEqual([(await state(B.page)).words, (await state(B.page)).answers], [3, before.answers + 1], "the other device follows, without starting over");
  assert.deepEqual([...A.errors, ...B.errors], []);
  await A.context.close();
  await B.context.close();
});

test("another device, online or offline at the time: it starts over at its next sync, says so, and can put it back", async () => {
  const A = await device("reset-two");
  const B = await device("reset-two", false);
  assert.equal((await state(B.page)).words, 2);
  await B.context.setOffline(true);
  // answered offline before and after the reset: the newest answers of all
  await answer(B.page, 0);
  await reset(A.page);
  await answer(B.page, 7, Date.now() + 60_000);
  await A.page.evaluate(() => closeSettings());
  await answer(A.page, 9);
  await sync(A.page);
  await reloads(B.page, () => B.context.setOffline(false));
  await B.page.waitForSelector('#bnr [data-b="rst"]');
  await B.page.waitForFunction(() => !clBusy);
  await sync(B.page);
  let s = await state(B.page);
  assert.deepEqual([s.words, s.answers, s.stamps, s.note], [1, 1, 0, "my note"], "only what was done since, on the device that knew");
  await sync(A.page);
  assert.equal((await state(A.page)).words, 1, "nothing old reached the first device");

  await reloads(B.page, async () => {
    await B.page.click('#bnr [data-b="rst"] .bn-a');
    await B.page.click("#dlgo");
  });
  s = await state(B.page);
  assert.deepEqual([s.words, s.answers], [4, 20], "0, 1, 7 and 9; and every day's count, the offline answers' too");
  await sync(A.page);
  assert.deepEqual([(await state(A.page)).words, (await state(A.page)).answers], [4, 20]);
  await A.context.close();
  await B.context.close();
});

test("in the middle of a ride: the ride goes on, and the device starts over once it's done", async () => {
  const A = await device("reset-ride");
  const B = await device("reset-ride", false);
  await B.page.evaluate(() => show_("quiz"));
  await reset(A.page);
  await B.page.evaluate(() => { window.__old = 1; });
  await answer(B.page, 4);
  await sync(B.page);
  assert.equal(await B.page.evaluate(() => window.__old), 1, "no reload during the ride");
  assert.equal((await state(B.page)).words, 3);
  await sync(A.page);
  assert.equal((await state(A.page)).words, 0, "its answers are old progress, not new");
  await reloads(B.page, () => B.page.evaluate(() => { show_("home"); void cloudSync(true); }));
  assert.equal((await state(B.page)).words, 0);
  await A.context.close();
  await B.context.close();
});

test("offline: it can't be reset; and a press let go early, or a tap, does nothing", async () => {
  const A = await device("reset-off");
  await A.page.evaluate(() => openSettings("reset"));
  const press = (n) => A.page.evaluate((n) => { document.getElementById("rshold").dispatchEvent(new PointerEvent(n, { bubbles: true })); }, n);
  await press("pointerdown");
  await A.page.waitForTimeout(300);
  assert.match(await A.page.innerText("#rshl"), /Keep holding/);
  await press("pointerup");
  await A.page.waitForTimeout(1600);
  assert.equal(await A.page.isVisible("#rsa"), true);
  assert.equal((await state(A.page)).words, 2);
  await A.context.setOffline(true);
  await A.page.waitForFunction(() => document.getElementById("rshold").disabled);
  assert.match(await A.page.innerText("#rsx"), /offline/);
  await A.context.setOffline(false);
  await A.page.waitForFunction(() => !document.getElementById("rshold").disabled);
  await A.context.close();
});

test("a screen reader or keyboard: a click is asked first; holding Enter works like a finger", async () => {
  const A = await device("reset-key");
  await A.page.evaluate(() => { openSettings("reset"); document.getElementById("rshold").click(); });
  await A.page.waitForSelector("#dlg:not(.hid)");
  await A.page.click("#dlgc");
  await A.page.waitForSelector("#dlg", { state: "hidden" });
  assert.equal((await state(A.page)).words, 2);
  await reloads(A.page, () => A.page.evaluate(() => { document.getElementById("rshold").dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); }));
  assert.equal((await state(A.page)).words, 0);
  await A.context.close();
});

test("the account doesn't answer, or its answer gets lost: nothing is half reset", async () => {
  let mode = "";
  const A = await device("reset-lost", true, {
    fake: async (route, u) => {
      if (!mode || !u.endsWith("/me/reset")) return false;
      if (mode === "lost") await route.fetch();
      await route.abort();
      return true;
    },
  });
  const hold = () => A.page.evaluate(() => { openSettings("reset"); document.getElementById("rshold").dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })); });
  mode = "down";
  await hold();
  await A.page.waitForSelector("#rsx:not(.hid)");
  assert.match(await A.page.innerText("#rsx"), /Nothing was reset here/);
  assert.equal((await state(A.page)).words, 2);
  // the server did it, but this device never heard: pressing again doesn't reset twice, and it ends the same
  mode = "lost";
  await hold();
  await A.page.waitForFunction(() => !rsNow);
  assert.equal((await state(A.page)).words, 2);
  mode = "";
  await reloads(A.page, () => A.page.evaluate(() => { void cloudSync(); }));
  assert.equal((await state(A.page)).words, 0);
  await putBack(A.page);
  assert.equal((await state(A.page)).words, 2);
  await A.context.close();
});

test("closed halfway through clearing: the next start finishes it, and the copy made before is still whole", async () => {
  const A = await device(null);
  await A.page.evaluate(async () => {
    await rsCopyMake();
    LS.set("rsDo", "0");
    // the day log is gone, the rest isn't yet
    await tx("log", "readwrite", (o) => { o.clear(); });
  });
  await reloads(A.page, () => A.page.reload());
  assert.deepEqual(await state(A.page), ZERO);
  assert.equal(await A.page.evaluate(() => LS.get("rsDo", "none")), "none");
  await putBack(A.page);
  assert.deepEqual([(await state(A.page)).words, (await state(A.page)).answers], [2, 17]);
  await A.context.close();
});

test("signed out: reset and put back on this device alone; without room for the copy nothing is reset", async () => {
  const A = await device(null);
  const was = await state(A.page);
  await A.page.evaluate(() => {
    window.realPut = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...a) {
      if (this.name === "copy") throw new DOMException("full", "QuotaExceededError");
      return window.realPut.apply(this, a);
    };
    openSettings("reset");
    document.getElementById("rshold").dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
  });
  await A.page.waitForSelector("#rsx:not(.hid)");
  assert.match(await A.page.innerText("#rsx"), /no room/);
  assert.deepEqual(await state(A.page), was);
  await A.page.evaluate(() => { IDBObjectStore.prototype.put = window.realPut; });

  await reset(A.page);
  assert.deepEqual(await state(A.page), ZERO);
  await answer(A.page, 6);
  await putBack(A.page);
  const s = await state(A.page);
  assert.deepEqual([s.words, s.answers, s.lessons], [3, 18, was.lessons]);
  assert.equal(await A.page.evaluate(() => stampsGot()["card:sunrise"]), dayId(1));
  await A.page.evaluate(() => openSettings("sync"));
  await A.page.waitForTimeout(100);
  assert.equal(await A.page.evaluate(() => $("rsback").classList.contains("hid")), true, "nothing left to put back");
  await A.context.close();
});

test("signing in on a device with progress: the account's own from before its reset goes; someone's own joins, as always", async () => {
  const A = await device("reset-in");
  const B = await device("reset-in", false);
  await B.page.evaluate(() => { clForget(); });
  await reset(A.page);
  // B was in this account before: what it has is from before the reset
  await reloads(B.page, () => signIn(B.page, "reset-in"));
  assert.equal((await state(B.page)).words, 0);
  // progress of nobody the app knows: asked, and here it is added
  const C = await device(null);
  const done = signIn(C.page, "reset-in");
  await C.page.waitForSelector("#dlg:not(.hid)");
  assert.match(await C.page.innerText("#dlg"), /This account was reset/);
  await C.page.click("#dlgc");
  await done;
  assert.equal((await state(C.page)).words, 2);
  await sync(B.page);
  assert.equal((await state(B.page)).words, 2);
  // and one that says it's from before
  const D = await device(null);
  await answer(D.page, 8);
  const done2 = signIn(D.page, "reset-in");
  await D.page.waitForSelector("#dlg:not(.hid)");
  await reloads(D.page, async () => { await D.page.click("#dlgo"); await done2.catch(() => undefined); });
  await D.page.waitForFunction(() => !clBusy);
  await sync(D.page);
  assert.equal((await state(D.page)).words, 2, "the account as it is, without word 8");
  // an account never reset takes a device's progress in without asking
  const E = await device("reset-in-other");
  assert.equal((await state(E.page)).words, 2);
  for (const x of [A, B, C, D, E]) await x.context.close();
});

test("two tabs: the other one reloads, so its old screen can't save the old progress again", async () => {
  const A = await device("reset-tabs");
  const two = await A.context.newPage();
  await two.goto(app.url);
  await two.waitForFunction(() => typeof appReady !== "undefined" && appReady);
  await two.evaluate(async () => { window.__old = 1; await openDeck("d1"); });
  await reset(A.page);
  await two.waitForFunction(() => !window.__old && typeof appReady !== "undefined" && appReady);
  assert.equal(await two.evaluate(() => !prog), true);
  assert.equal((await state(two)).words, 0);
  await A.context.close();
});

test("a backup file restored after a reset brings its progress back, to the other devices too", async () => {
  const A = await device("reset-file");
  const B = await device("reset-file", false);
  const file = await A.page.evaluate(() => buildExport().then((o) => JSON.stringify(o)));
  await reset(A.page);
  await reloads(B.page, () => B.page.evaluate(() => { void cloudSync(); }));
  await A.page.evaluate((f) => importProgress(JSON.parse(f)).then(() => LS.set("lastEdit", String(Date.now()))), file);
  await sync(A.page);
  await B.page.waitForFunction(() => !clBusy);
  await sync(B.page);
  assert.deepEqual([(await state(B.page)).words, (await state(B.page)).answers, (await state(B.page)).stamps], [2, 17, 3]);
  // and the days don't count twice when the reset is put back after all
  await putBack(A.page);
  assert.equal((await state(A.page)).answers, 17);
  await sync(B.page);
  assert.equal((await state(B.page)).answers, 17);
  await A.context.close();
  await B.context.close();
});

test("signed out and reset twice: putting it back brings back both, and each day once", async () => {
  const A = await device(null);
  await reset(A.page);
  await answer(A.page, 6);
  await reset(A.page);
  await answer(A.page, 7);
  assert.deepEqual([(await state(A.page)).words, await A.page.evaluate(() => rsCopyGet().then((c) => !!c.prev))], [1, true]);
  // closed halfway through putting it back, then done again
  await A.page.evaluate(() => rsCopyGet().then((c) => rsFromCopy(c)));
  await putBack(A.page);
  const s = await state(A.page);
  assert.deepEqual([s.words, s.answers], [4, 19]);
  await A.context.close();
});

test("a copy no account has stays when the account's own reset is put back, and comes back on its own", async () => {
  const A = await device(null);
  await reset(A.page);
  await signIn(A.page, "reset-both");
  await answer(A.page, 6);
  assert.equal(await sync(A.page), true);
  await reset(A.page);
  await putBack(A.page);
  assert.equal((await state(A.page)).words, 1, "what the account had");
  await A.page.evaluate(() => rsPaintRows());
  assert.equal(await A.page.evaluate(() => $("rsback").classList.contains("hid")), false, "the first reset can still be put back");
  await putBack(A.page);
  assert.equal((await state(A.page)).words, 3);
  assert.equal(await sync(A.page), true);
  const B = await device("reset-both", false);
  assert.equal((await state(B.page)).words, 3);
  await A.context.close();
  await B.context.close();
});

test("a reset in another tab while a sync reads the old progress: it still counts as old", async () => {
  const A = await device("reset-race");
  await answer(A.page, 6);
  await A.page.evaluate(async () => {
    const real = clChanges;
    globalThis.clChanges = async () => {
      const ch = await real();
      globalThis.clChanges = real;
      LS.set("rsAt", String((await api("POST", "/me/reset", { from: 0 })).reset));
      return ch;
    };
    await clPush();
  });
  const B = await device("reset-race", false);
  assert.equal((await state(B.page)).words, 0);
  await A.context.close();
  await B.context.close();
});

test("words only met in a lesson: a reset takes them on every device, and its undo brings them back", async () => {
  const A = await device("reset-met", false);
  await answer(A.page, 6);
  await A.page.evaluate(async () => {
    const p = await dbGet("prog", "d1");
    p.m.h[7] = metRec();
    await dbPut("prog", p);
    LS.set("lastEdit", String(Date.now()));
  });
  assert.equal(await sync(A.page), true);
  const B = await device("reset-met", false);
  assert.equal((await state(B.page)).recs, 2);
  await reset(A.page);
  assert.equal(await sync(A.page), true);
  assert.equal((await state(A.page)).recs, 0);
  await reloads(B.page, () => B.page.evaluate(() => { void cloudSync(true); }));
  assert.equal((await state(B.page)).recs, 0, "the other device");
  await putBack(A.page);
  assert.equal((await state(A.page)).recs, 2);
  await A.context.close();
  await B.context.close();
});
