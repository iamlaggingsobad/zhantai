/* The sandbox (testing panel, src/sandbox.ts): every preset, a seed code that rebuilds the same state, the fake date,
   tutorials again, removing books, the save check, the sync guard (test data never reaches the real account), sync
   with a throwaway test account across two devices, and it staying hidden where it must (live, Next without the
   owner's unlock). */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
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

const state = (page) => page.evaluate(async () => {
  const p = await dbGet("prog", "d1");
  return { learned: p ? learnedSet(p).size : 0, streak: streak(await logs()), due: p ? stats((await dbAll("decks"))[0], p, "h").due : 0 };
});
/* taps a panel button, says yes, and waits for the reload to open the panel again */
async function act(page, sel, ask = false) {
  await page.evaluate(() => (window.__old = 1));
  await page.click("#sbx " + sel);
  if (ask) {
    await page.click("#dlgo");
  }
  await page.waitForFunction(() => !window.__old && typeof home === "function" && document.querySelector("#sbx #sbxst"));
  await page.waitForTimeout(300);
}
/* every section of the panel open (they are shut but Presets by default) */
const ALL = { sbxT: "1", sbxSecs: "pre,ed,st,dt,tu,dl,sy,sv,nw,ld,ev,sd" };
async function openPanel(page) {
  await page.evaluate(() => sbxOpen());
  await page.waitForSelector("#sbx #sbxst");
}

test("presets make a state, its seed code rebuilds it after a reset, and the date can run ahead", async () => {
  const { page, errors } = await openApp(app);
  await seed(page, { cards, local: ALL });
  assert.ok(await page.$("#setsbx"), "the way in sits in Settings, under Testing");
  await openPanel(page);
  await act(page, "[data-p=mid]", true);
  const mid = await state(page);
  assert.equal(mid.streak, 5);
  assert.ok(mid.learned > 0 && mid.learned < cards.length, "half way along the line: " + mid.learned);
  assert.ok(mid.due > 0, "some reviews due");
  assert.ok(await page.$("#sbxpill"), "a pill says the sandbox is on");

  await page.click("#sbx [data-a=copy]");
  await page.waitForFunction(() => document.querySelector("#sbxcode").value.startsWith("LTW1."));
  const code = await page.inputValue("#sbxcode");

  await act(page, "[data-p=newu]");
  assert.deepEqual(await state(page), { learned: 0, streak: 0, due: 0 }, "a new user has nothing");

  await page.fill("#sbxcode", code);
  await act(page, "[data-a=load]");
  assert.deepEqual(await state(page), mid, "the seed brings the same state back");

  const before = await page.evaluate(() => Date.now());
  await act(page, "[data-t='7']");
  const ahead = (await page.evaluate(() => Date.now())) - before;
  assert.ok(ahead > 6.9 * 864e5 && ahead < 7.1 * 864e5, "a week ahead: " + ahead);
  assert.equal((await state(page)).streak, 0, "a week off breaks the streak");
  assert.match(await page.textContent("#sbxpill"), /\+7d/);
  assert.deepEqual(errors, []);
});

test("the stamps tester gives, removes, fills and resets stamps, and never touches the words", async () => {
  const { page, errors } = await openApp(app);
  await seed(page, { cards, local: { ...ALL, stampsInit: "1" } });
  await openPanel(page);
  await act(page, "[data-p=mid]", true);
  const mid = await state(page);
  const got = () => page.evaluate(() => JSON.parse(localStorage.getItem("stamps") || "{}"));
  const before = await got();
  assert.ok(before["L:ACICC_Book1:B1L01"], "mid-trip: the first station is stamped");
  const own = () => page.evaluate(async () => (await stampCatalog()).filter((o) => o.ok || stampsGot()[o.id]).length);
  const tap = async (a) => {
    await page.click(`#sbx [data-a=${a}]`);
    await page.waitForTimeout(250);
  };

  assert.match(await page.locator("#sbxsl option").nth(0).innerText(), /淡水信義線 Book 1$/);
  assert.equal(await page.locator("#sbxsl option").count(), 7, "six lines and the milestones");
  await page.selectOption("#sbxss", "L:ACICC_Book1:B1L01");
  await tap("sttake");
  assert.equal((await got())["L:ACICC_Book1:B1L01"], undefined);
  await page.evaluate(() => checkStamps());
  assert.equal((await got())["L:ACICC_Book1:B1L01"], undefined, "its learned words don't stamp it again");
  await page.check("#sbxsm");
  await tap("stgive");
  assert.ok((await got())["L:ACICC_Book1:B1L01"] && (await got())["M:ACICC_Book1:B1L01"], "given, with the 滿分 seal");
  assert.equal(await page.locator("#sbxstg.go svg.st").count(), 1, "and the stamping plays");
  assert.equal(await page.locator("#sbxstg .fin-seal").count(), 1);

  await tap("stall");
  assert.equal(await own(), await page.evaluate(async () => (await stampCatalog()).length), "everything is stamped");
  await tap("stnone");
  assert.equal(await own(), 0, "nothing is stamped");
  await tap("stback");
  assert.deepEqual(await got(), before, "the stamps from before the first change");
  assert.deepEqual(await state(page), mid, "the words, due cards and streak never changed");

  await page.selectOption("#sbxsl", "1");
  await tap("stgive");
  assert.match(await page.textContent("#toast"), /Install Book 2 first/, "a line without its book can only be looked at");
  assert.deepEqual(await got(), before);
  assert.deepEqual(errors, []);
});

test("hidden in other tests, on the live site, and on Next without the owner's unlock link", async () => {
  const plain = await openApp(app);
  await seed(plain.page, { cards });
  assert.equal(await plain.page.$("#setsbx"), null, "Playwright runs don't see it unless asked");

  const live = await openApp(app, { at: "https://zhantai-app.pages.dev/" });
  await seed(live.page, { cards, local: { sbxT: "1", sbxOn: "1", sbxDt: String(7 * 864e5) } });
  assert.equal(await live.page.$("#setsbx"), null, "never on live");
  assert.equal(await live.page.evaluate(() => sbxOn()), false, "nor its pause");
  assert.ok(Math.abs((await live.page.evaluate(() => Date.now())) - Date.now()) < 6e4, "nor its fake date");

  const next = await openApp(app, { at: "https://next.zhantai-app.pages.dev/" });
  await seed(next.page, { cards, local: { sbxT: "1", sbxKey: "e30.AAAA" } });
  assert.equal(await next.page.$("#setsbx"), null, "Next: a forged key opens nothing");
  assert.equal(await next.page.evaluate(() => localStorage.getItem("sbxKey")), null, "and is dropped");
  const forged = "eyJoIjoibmV4dC56aGFudGFpLWFwcC5wYWdlcy5kZXYiLCJleHAiOjk5OTk5OTk5OTk5OTl9." + "A".repeat(86);
  await next.page.goto("https://next.zhantai-app.pages.dev/?n=1#sbx=" + forged);
  await next.page.waitForFunction(() => typeof home === "function");
  await next.page.waitForTimeout(500);
  assert.equal(await next.page.$("#setsbx"), null, "a link with a made-up signature opens nothing");
  assert.equal(await next.page.evaluate(() => location.hash), "", "the link's token leaves the address bar");
  assert.equal(await next.page.evaluate(() => sbxTokenOk(null)), false);
  assert.equal(await next.page.evaluate(() => document.documentElement.classList.contains("admin")), false, "a tester's Next is plain");

  /* the signing key is private, so the signature check is stubbed to stand in for the owner's link */
  await next.page.addInitScript(() => (crypto.subtle.verify = async () => true));
  await next.page.goto("https://next.zhantai-app.pages.dev/?n=2#sbx=" + forged);
  await next.page.waitForSelector("html.admin");
  assert.match(await next.page.textContent("#pvbar"), /管理 Admin · Next/);
  assert.equal(await next.page.title(), "Zhàntái Next · Admin");
  assert.equal(await next.page.evaluate(() => document.querySelector('meta[name="theme-color"]').content), "#24231f");
  assert.deepEqual([...plain.errors, ...live.errors, ...next.errors], []);
});

test("sync guard: the sandbox signs out, sends nothing, and leaving brings the account's progress back", async () => {
  const { page, errors } = await openApp(app, { cloud: { api: api.url, googleClientId: api.clientId } });
  const T = Date.now() - 864e5;
  await seed(page, { cards, prog: { m: { h: { 0: { b: 3, d: T + 3 * 864e5, s: 3, r: 3, w: 0, t: T } } } }, logs: [0, 1].map((ago) => ({ id: new Date(Date.now() - ago * 864e5).toLocaleDateString("sv"), n: 4, ok: 4 })), local: ALL });
  await page.evaluate((c) => onGoogle({ credential: c }), await api.googleToken("me"));
  const real = await state(page);
  assert.deepEqual([real.learned, real.streak], [1, 2]);

  await openPanel(page);
  await act(page, "[data-p=done]", true);
  assert.equal((await state(page)).learned, cards.length, "the whole line, on this device only");
  assert.equal(await page.evaluate(() => clSignedIn()), false, "signed out while testing");
  assert.ok(await page.evaluate(() => JSON.parse(localStorage.getItem("sbxAcct")).clTok), "the session waits aside");
  await assert.rejects(page.evaluate(() => api("GET", "/sync/pull?device=x&since=0")), /paused in the sandbox/);

  /* another device on the account sees none of the test data */
  const other = await openApp(app, { cloud: { api: api.url, googleClientId: api.clientId } });
  await seed(other.page, { cards });
  await other.page.evaluate((c) => onGoogle({ credential: c }), await api.googleToken("me"));
  assert.equal((await state(other.page)).learned, 1, "the account still holds only the real progress");

  await page.click("#sbx [data-a=leave]");
  await page.evaluate(() => (window.__old = 1));
  await page.click("#dlgo");
  await page.waitForFunction(() => !window.__old && typeof appReady !== "undefined" && appReady);
  await page.waitForFunction(() => clSignedIn() && localStorage.getItem("clLast"));
  await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => localStorage.getItem("sbxOn")), null);
  assert.deepEqual(await state(page), real, "the real progress is back from the account, and the days answered on this device");
  assert.deepEqual([...errors, ...other.errors], []);
});

test("Reset all progress on a test account: its other device starts over, and the real account is untouched on leaving", async () => {
  const o = { cloud: { api: api.url, googleClientId: api.clientId } };
  const { page, errors } = await openApp(app, o);
  const T = Date.now() - 864e5;
  await seed(page, { cards, prog: { m: { h: { 0: { b: 3, d: T + 3 * 864e5, s: 3, r: 3, w: 0, t: T } } } }, local: ALL });
  await page.evaluate((c) => onGoogle({ credential: c }), await api.googleToken("reset-me"));
  await openPanel(page);
  await act(page, "[data-p=mid]", true);
  await page.evaluate(() => sbxMakeTest());
  const other = await openApp(app, o);
  await seed(other.page, { cards, local: ALL });
  await openPanel(other.page);
  await act(other.page, "[data-p=newu]", true);
  await other.page.evaluate((c) => sbxLinkTest(c), await page.evaluate(() => LS.get("clCode", "")));
  assert.ok((await state(other.page)).learned > 1);

  const again = (p) => p.waitForFunction(() => !window.__old && typeof appReady !== "undefined" && appReady);
  await page.evaluate(() => { window.__old = 1; rsNow = false; void rsDoIt(); });
  await again(page);
  assert.equal((await state(page)).learned, 0);
  await other.page.evaluate(() => { document.getElementById("sbx")?.remove(); window.__old = 1; void cloudSync(); });
  await again(other.page);
  assert.equal((await state(other.page)).learned, 0);

  await page.evaluate(() => { closeSettings(); window.__old = 1; void sbxLeave(); });
  await page.click("#dlgo");
  await again(page);
  await page.waitForFunction(() => clSignedIn() && localStorage.getItem("clLast") && !clBusy);
  assert.equal((await state(page)).learned, 1);
  assert.equal(await page.evaluate(() => rsAt()), 0, "the real account was never reset");
  assert.deepEqual([...errors, ...other.errors], []);
});

test("every preset runs; tutorials, removing books and the save check work", async () => {
  const { page, errors } = await openApp(app);
  await seed(page, { cards, local: ALL });
  await openPanel(page);
  const ids = await page.$$eval("#sbx [data-p]", (bs) => bs.map((b) => b.dataset.p));
  assert.ok(ids.length >= 17, "an extensive list: " + ids.length);
  let first = true;
  const got = {};
  for (const id of ids.filter((x) => x !== "fresh" && x !== "two" && x !== "master")) {
    await act(page, "[data-p=" + id + "]", first);
    first = false;
    got[id] = await state(page);
  }
  assert.deepEqual(got.newu, { learned: 0, streak: 0, due: 0 });
  assert.equal(got.l1.learned, cards.filter((c) => c.g === "B1L01").length, "first station: lesson 1");
  assert.equal(got.done.learned, cards.length);
  assert.equal(got.tom.due, 0, "nothing due today");
  assert.equal(got.back.streak, 0);
  assert.ok(got.back.due > 0, "a month away: everything overdue");
  assert.equal(got.risk.streak, 6);
  assert.equal(got.s29.streak, 29);
  assert.equal(got.s99.streak, 99);
  assert.equal(got.broke.streak, 0);
  assert.equal(await page.evaluate(() => Object.values(stampsGot()).length > 0), true, "stamps follow the state");

  /* two lines needs two books: it says so and changes nothing */
  await page.click("#sbx [data-p=two]");
  await page.waitForTimeout(300);
  assert.ok(await page.$("#sbx"), "no reload");

  await page.evaluate(() => localStorage.setItem("tipx", "1"));
  await act(page, "[data-a=tuall]");
  /* (tipx is set again by the test helper on each load, so tips don't cover the screen) */
  assert.deepEqual(await page.evaluate(() => ["tips", "gread2", "iosTip", "kbTip"].map((k) => localStorage.getItem(k))), [null, null, null, null]);
  await page.waitForFunction(() => !document.querySelector("#wn").classList.contains("hid"));
  await page.evaluate(() => hideWhatsNew());

  await page.click("#sbx [data-a=snap]");
  await page.waitForFunction(() => !/No snapshot/.test(document.querySelector("#sbxcmp").textContent));
  await page.click("#sbx [data-a=check]");
  await page.waitForFunction(() => /IndexedDB OK · localStorage OK/.test(document.querySelector("#sbxchk").textContent));
  assert.match(await page.textContent("#sbxcmp"), /Same as the snapshot/);

  await act(page, "[data-a=rmall]");
  assert.equal(await page.evaluate(() => dbAll("decks").then((d) => d.length)), 0, "books removed, to download again");
  assert.match(await page.textContent("#sbxcmp"), /books 1 → 0/, "the snapshot shows what changed");

  await act(page, "[data-p=fresh]");
  assert.equal(await page.evaluate(() => localStorage.getItem("ob")), null, "a fresh install: the welcome comes back");
  assert.deepEqual(errors, []);
});

test("sync with a test account: two sandbox devices share it, the real account stays out, a real code is refused", async () => {
  const cloud = { api: api.url, googleClientId: api.clientId };
  /* the real account, with one learned card and a sync code */
  const real = await openApp(app, { cloud });
  const T = Date.now() - 864e5;
  await seed(real.page, { cards, prog: { m: { h: { 0: { b: 3, d: T + 3 * 864e5, s: 3, r: 3, w: 0, t: T } } } } });
  await real.page.evaluate((c) => onGoogle({ credential: c }), await api.googleToken("me"));
  const realCode = await real.page.evaluate(() => api("POST", "/me/code", {}).then((r) => r.code));

  const A = await openApp(app, { cloud });
  await seed(A.page, { cards, local: ALL });
  await A.page.evaluate((c) => onGoogle({ credential: c }), await api.googleToken("me"));
  await openPanel(A.page);
  await act(A.page, "[data-p=done]", true);
  await act(A.page, "[data-a=tmake]");
  assert.equal(await A.page.evaluate(() => sbxTestIn()), true, "signed in to a test account");
  assert.match(await A.page.evaluate(() => clUser().nickname), /^sandbox-test/);
  await A.page.waitForFunction(() => !clBusy && localStorage.getItem("clLast"));
  assert.deepEqual(await A.page.evaluate(() => cloudSync()), { pushed: 0, pulled: 0 }, "the start-up sync already sent it");
  const testCode = await A.page.evaluate(() => localStorage.getItem("clCode"));

  const B = await openApp(app, { cloud });
  await seed(B.page, { cards, local: ALL });
  await openPanel(B.page);
  await act(B.page, "[data-p=newu]", true);
  await B.page.fill("#sbxtc", realCode);
  await B.page.click("#sbx [data-a=tlink]");
  await B.page.waitForSelector(".toast");
  assert.match(await B.page.textContent(".toast"), /real account/);
  assert.equal(await B.page.evaluate(() => clSignedIn()), false, "a real code doesn't link");
  await B.page.fill("#sbxtc", testCode);
  await act(B.page, "[data-a=tlink]");
  await B.page.waitForFunction(() => sbxTestIn() && localStorage.getItem("clLast"));
  await B.page.evaluate(() => cloudSync());
  assert.equal((await state(B.page)).learned, cards.length, "B gets A's test progress");

  await real.page.evaluate(() => cloudSync());
  assert.equal((await state(real.page)).learned, 1, "the real account never saw it");

  await A.page.click("#sbx [data-a=leave]");
  await A.page.evaluate(() => (window.__old = 1));
  await A.page.click("#dlgo");
  await A.page.waitForFunction(() => !window.__old && typeof appReady !== "undefined" && appReady);
  await A.page.waitForFunction(() => clSignedIn() && localStorage.getItem("clLast"));
  assert.equal(await A.page.evaluate(() => clUser().nickname || ""), "", "back on the real account");
  assert.equal((await state(A.page)).learned, 1);
  assert.deepEqual([...real.errors, ...A.errors, ...B.errors], []);
});

/* six small books by their real names, so All mastered has nothing to download */
async function sixBooks(page, local = ALL) {
  await seed(page, { cards, local });
  await page.evaluate(async (cards) => {
    await removeDeck((await dbAll("decks"))[0]);
    for (let n = 1; n <= 6; n++) {
      await dbPut("decks", { id: "b" + n, name: "ACICC_Book" + n, cards: cards.map((c) => ({ ...c, g: c.g && c.g.replace(/^B\d/, "B" + n) })) });
    }
  }, cards);
}
/* what is still locked, going by the app's own lists */
const locked = (page) => page.evaluate(async () => {
  const got = stampsGot();
  const stamps = (await stampCatalog()).concat((await sbxStampPages()).flatMap((p) => p.items));
  const out = [
    ...stamps.filter((o) => !got[o.id]).map((o) => o.id),
    ...stamps.filter((o) => isStop(o) && !got["M:" + o.id.slice(2)]).map((o) => "M:" + o.id.slice(2)),
    ...Object.keys(CARDS).filter((k) => !cardHas(k)).map((k) => "card:" + k),
    ...Object.keys(COVERS).filter((k) => !coverHas(k)).map((k) => "cover:" + k),
    ...Object.keys(TICKETS).filter((k) => !ticketHas(k)).map((k) => "ticket:" + k),
  ];
  return [...new Set(out)];
});

test("all mastered unlocks everything that is earned, on all six books; a test account carries it; own decks stay locked", async () => {
  const cloud = { api: api.url, googleClientId: api.clientId };
  const A = await openApp(app, { cloud });
  await sixBooks(A.page);
  await openPanel(A.page);
  await act(A.page, "[data-p=master]", true);
  assert.deepEqual(await locked(A.page), []);
  assert.equal(await A.page.evaluate(() => OWN_DECKS), false);
  await act(A.page, "[data-a=tmake]");
  await A.page.waitForFunction(() => !clBusy && localStorage.getItem("clLast"));
  const code = await A.page.evaluate(() => localStorage.getItem("clCode"));

  const B = await openApp(app, { cloud });
  await sixBooks(B.page);
  await openPanel(B.page);
  await act(B.page, "[data-p=newu]", true);
  await B.page.fill("#sbxtc", code);
  await act(B.page, "[data-a=tlink]");
  await B.page.waitForFunction(() => sbxTestIn() && !clBusy && localStorage.getItem("clLast"));
  await B.page.evaluate(() => cloudSync());
  assert.deepEqual(await locked(B.page), [], "the second device gets it all from the test account");
  assert.deepEqual([...A.errors, ...B.errors], []);
});

test("a new kind of award has to be added to what All mastered gives", async () => {
  const src = new URL("../src/", import.meta.url);
  const kinds = new Set();
  for (const f of (await readdir(src)).filter((x) => x.endsWith(".ts"))) {
    for (const m of (await readFile(new URL(f, src), "utf8")).matchAll(/\baward\(\s*"([^"]*)"/g)) {
      kinds.add(m[1]);
    }
  }
  /* cards, covers and tickets: SBX_EARN; seals: M:; perfect and tone are stamps in the catalog */
  assert.deepEqual([...kinds].sort(), ["M:", "card:", "cover:", "perfect", "ticket:", "tone"]);
});

test("ID cards, covers and tickets lock and unlock; a locked one isn't earned back; the photo survives; stops are listed", async () => {
  const { page, errors } = await openApp(app);
  await sixBooks(page, { ...ALL, idPhoto: "data:image/jpeg;base64,AAAA", stampsInit: "1" });
  await openPanel(page);
  await act(page, "[data-p=master]", true);
  for (const kind of ["card", "cover", "ticket"]) {
    await page.click(`#sbx [data-un=${kind}]:not([data-on])`);
    await page.waitForFunction((k) => !Object.keys(stampsGot()).some((x) => x.startsWith(k + ":")), kind);
  }
  /* Home counts again, and what was locked by hand stays locked */
  await page.evaluate(() => home());
  await page.waitForTimeout(500);
  assert.deepEqual(await page.evaluate(() => Object.keys(stampsGot()).filter((x) => /^(card|cover|ticket):/.test(x))), []);
  await openPanel(page);
  for (const kind of ["card", "cover", "ticket"]) {
    await page.click(`#sbx [data-un=${kind}][data-on]`);
  }
  await page.waitForFunction(() => Object.keys(CARDS).every(cardHas) && Object.keys(COVERS).every(coverHas) && Object.keys(TICKETS).every(ticketHas));

  assert.equal(await page.evaluate(() => localStorage.getItem("idPhoto")), "data:image/jpeg;base64,AAAA", "a preset keeps the photo");
  assert.equal(await page.evaluate(async () => "idPhoto" in (await sbxMake()).ls), false, "a seed doesn't carry it");
  const stops = await page.$$eval("#sbxst2 option", (o) => o.map((x) => x.textContent));
  assert.ok(stops.length > 3 && /^R\d+ /.test(stops[0]), "stops by code and station: " + stops.slice(0, 3));
  assert.deepEqual(errors, []);
});

test("network, device and failures are faked; load test, midnight, events and diagnostics", async () => {
  const { page, errors } = await openApp(app);
  await seed(page, { cards, local: ALL });
  await openPanel(page);
  await act(page, "[data-p=mid]", true);

  /* offline: requests fail and the app is told; back to normal says online */
  await page.selectOption("#sbxnet", "offline");
  assert.equal(await page.evaluate(() => navigator.onLine), false);
  await assert.rejects(page.evaluate(() => fetch("decks/index.json")), /Failed to fetch/);
  await page.selectOption("#sbxnet", "normal");
  assert.equal(await page.evaluate(() => fetch("decks/index.json").then((r) => r.ok)), true);
  assert.match(await page.textContent("#sbxev"), /net · online/);

  /* storage full: saves are refused, as on a full phone */
  await page.check("#sbxfull");
  await assert.rejects(page.evaluate(() => dbPut("log", { id: "2020-01-01", n: 1, ok: 1 })), /quota/i);
  await page.uncheck("#sbxfull");
  await page.evaluate(() => dbPut("log", { id: "2020-01-01", n: 1, ok: 1 }));

  await page.click("#sbx [data-a=err]");
  await page.waitForFunction(() => /error · .*Sandbox test error/.test(document.querySelector("#sbxev").textContent));
  errors.length = 0;

  const before = await page.evaluate(() => logs().then((m) => Object.values(m).reduce((a, l) => a + l.n, 0)));
  await page.fill("#sbxbn", "500");
  await act(page, "[data-a=bulk]");
  const after = await page.evaluate(() => logs().then((m) => Object.values(m).reduce((a, l) => a + l.n, 0)));
  assert.equal(after - before, 500, "500 answers in the day log");
  assert.equal(await page.evaluate(() => dbAll("revs").then((r) => r.filter((x) => x.q).length)), 500, "and the review log, to sync");

  await page.evaluate(() => (window.__old = 1));
  await page.selectOption("#sbxdev", "iphone");
  await page.waitForFunction(() => !window.__old && typeof appReady !== "undefined" && appReady && document.querySelector("#sbx #sbxst"));
  assert.equal(await page.evaluate(() => iosDevice()), true, "looks like an iPhone");

  await act(page, "[data-a=midn]");
  const hm = await page.evaluate(() => new Date().getHours() * 60 + new Date().getMinutes());
  assert.ok(hm >= 23 * 60 + 57, "just before midnight: " + hm);

  await page.click("#sbx [data-a=upd]");
  assert.equal(await page.evaluate(() => ["updc", "updr"].every((id) => !document.getElementById(id).classList.contains("hid"))), true, "Update ready shows");
  await openPanel(page);
  await page.click("#sbx [data-a=diag]");
  const diag = await page.evaluate(() => sbxDiag());
  assert.match(diag, /Zhàntái v[\d.]+/);
  assert.match(diag, /iPhone/);
  assert.match(diag, /Events:/);
  assert.deepEqual(errors, []);
});
