/* When things go wrong outside the app: the account server is down, slow, never answers, refuses (rate limit) or
   answers garbage; GitHub refuses a download; the list of books is slow; the phone is offline. In every case the app
   keeps working on the device, says what happened in plain words, throws no errors, and catches up afterwards. */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { serveApp, openApp, closeBrowser, fixture, seed, startSession, sleep, openLines } from "./helpers/app.mjs";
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

/* what the fake network does to requests for the account server: "ok" passes them on */
function serverSwitch() {
  const s = { mode: "ok", delay: 0 };
  s.fake = async (route, u) => {
    if (!u.startsWith(api.url) || s.mode === "ok") {
      if (u.startsWith(api.url) && s.delay) {
        await sleep(s.delay);
      }
      return false;
    }
    if (s.mode === "down") {
      await route.abort("connectionrefused");
    } else if (s.mode === "429") {
      await route.fulfill({ status: 429, contentType: "application/json", headers: { "Retry-After": "60" }, body: JSON.stringify({ error: "too many requests, try again in a minute" }) });
    } else if (s.mode === "500") {
      /* a proxy's error page: not JSON */
      await route.fulfill({ status: 502, contentType: "text/html", body: "<html><body>Bad gateway</body></html>" });
    } else if (s.mode === "hang") {
      /* the request is never answered */
      await new Promise(() => {});
    }
    return true;
  };
  return s;
}

async function signedIn(sub, net) {
  const o = await openApp(app, { cloud: { api: api.url, googleClientId: api.clientId }, fake: net.fake });
  await seed(o.page, { cards, local: { si: "0", aa: "0", rb: "0" } });
  await o.page.evaluate((c) => onGoogle({ credential: c }), await api.googleToken(sub));
  await o.page.waitForFunction(() => !!localStorage.getItem("clLast"));
  return o;
}
/* answers one card right, in pinyin; begun: once the session has started */
async function answerOne(page, begun) {
  await startSession(page, "p");
  await begun?.();
  await page.fill("#ansbox input", await page.evaluate(() => cur.c.p));
  await page.click("#go");
  await page.waitForSelector("#fb.ok");
}
const answered = (page) => page.evaluate(() => dbGet("prog", "d1").then((p) => Object.keys(((p || {}).m || {}).p || {}).length));
const status = (page) => page.evaluate(() => $("acs").textContent);

for (const [mode, says] of [
  ["down", /Couldn’t sync: can’t reach the server/],
  ["429", /Couldn’t sync: too many requests, try again in a minute/],
  ["500", /Couldn’t sync: the server answered 502/],
]) {
  test(`account server ${mode}: studying still works, sync says why, and catches up once it's back`, async () => {
    const net = serverSwitch();
    const { page, context, errors } = await signedIn("fail-" + mode, net);
    net.mode = mode;
    await answerOne(page);
    assert.equal(await answered(page), 1, "the answer is saved on the device");
    assert.equal(await page.evaluate(() => cloudSync()), undefined);
    assert.match(await status(page), says);
    assert.equal(await page.evaluate(() => clSignedIn()), true, "a failed sync doesn't sign you out");

    net.mode = "ok";
    const r = await page.evaluate(() => cloudSync());
    assert.ok(r && r.pushed >= 1, "the waiting answer is sent: " + JSON.stringify(r));
    assert.match(await status(page), /Synced just now/);
    assert.deepEqual(errors, []);
    await context.close();
  });
}

test("account server that never answers: sync gives up after a while instead of staying busy for good", async () => {
  const net = serverSwitch();
  const { page, context, errors } = await signedIn("fail-hang", net);
  assert.equal(await page.evaluate(() => CL.ms), 60000, "a minute: long enough for a big first sync on a weak signal");
  await page.evaluate(() => {
    CL.ms = 1500;
  });
  net.mode = "hang";
  const t = Date.now();
  assert.equal(await page.evaluate(() => cloudSync()), undefined);
  assert.ok(Date.now() - t < 6000, "gave up in time");
  assert.match(await status(page), /Couldn’t sync: the server didn’t answer/);
  assert.equal(await page.evaluate(() => clBusy), false, "the next sync can run");

  net.mode = "ok";
  await answerOne(page);
  const r = await page.evaluate(() => cloudSync());
  assert.ok(r && r.pushed >= 1, JSON.stringify(r));
  assert.deepEqual(errors, []);
  await context.close();
});

test("a slow account server doesn't hold up studying", async () => {
  const net = serverSwitch();
  const { page, context, errors } = await signedIn("fail-slow", net);
  net.delay = 2500;
  const syncing = page.evaluate(() => cloudSync());
  const t = Date.now();
  await answerOne(page);
  assert.ok(Date.now() - t < 2500, "the answer didn't wait for the server");
  assert.equal(await answered(page), 1);
  await syncing;
  net.delay = 0;
  const r = await page.evaluate(() => cloudSync());
  assert.ok(r && r.pushed >= 1, "the answer made during the slow sync is sent next time: " + JSON.stringify(r));
  assert.deepEqual(errors, []);
  await context.close();
});

test("offline and signed in: no sync attempt, the account says so, and it syncs when back online", async () => {
  const net = serverSwitch();
  const { page, context, errors } = await signedIn("fail-offline", net);
  await context.setOffline(true);
  await answerOne(page);
  let asked = 0;
  page.on("request", (r) => {
    if (r.url().startsWith(api.url)) {
      asked++;
    }
  });
  assert.equal(await page.evaluate(() => cloudSync()), undefined);
  assert.equal(asked, 0, "no request while offline");
  assert.match(await status(page), /Offline\. Changes sync when you’re back online\./);
  await context.setOffline(false);
  await page.waitForFunction(() => /Synced just now/.test($("acs").textContent), null, { timeout: 10000 });
  assert.deepEqual(errors, []);
  await context.close();
});

/* a book download on a site that can't serve it goes to GitHub, which may refuse */
for (const [what, fake, says] of [
  ["refuses (rate limit)", (route) => route.fulfill({ status: 403, contentType: "application/json", body: JSON.stringify({ message: "API rate limit exceeded" }) }), /Couldn’t install: GitHub download failed \(403, rate limit, try again in a while\)/],
  ["is down", (route) => route.abort("connectionrefused"), /Couldn’t install: /],
]) {
  test(`installing a book while GitHub ${what}: a clear message, and the app still works`, async () => {
    const { page, context, errors } = await openApp(app, {
      fake: async (route, u) => {
        if (u.startsWith("https://api.github.com/")) {
          await fake(route);
          return true;
        }
        return false;
      },
    });
    await seed(page, { cards, local: { si: "0", aa: "0", rb: "0" } });
    await page.evaluate(() => trip());
    await openLines(page);
    await page.waitForSelector("#ghnew .gh-row button");
    await page.click("#ghnew .gh-row button");
    await page.waitForFunction(() => /Couldn’t install/.test(($("bm") || {}).textContent || ""), null, { timeout: 10000 });
    assert.match(await page.textContent("#bm"), says);
    assert.equal(await page.evaluate(() => ghInst), false, "another try is possible");
    await answerOne(page);
    assert.equal(await answered(page), 1, "studying still works");
    assert.deepEqual(errors, []);
    await context.close();
  });
}

test("a slow list of books doesn't hold up the home screen", async () => {
  const { page, context, errors } = await openApp(app, {
    fake: async (route, u) => {
      if (u.endsWith("/decks/index.json")) {
        await sleep(4000);
        await route.continue();
        return true;
      }
      return false;
    },
  });
  await seed(page, { cards, local: { si: "0", aa: "0", rb: "0" } });
  await page.evaluate(() => trip());
  await openLines(page);
  assert.ok(await page.isVisible("#decks .deck"), "your books show at once");
  await answerOne(page);
  assert.equal(await answered(page), 1);
  await page.evaluate(() => trip());
  await openLines(page);
  await page.waitForSelector("#ghnew .gh-row", { timeout: 10000 });
  assert.deepEqual(errors, []);
  await context.close();
});

/* ---- a full phone: the browser refuses every save (localStorage and IndexedDB) until there is room ---- */
/** runs before the app: window.phoneFull(true) fills the phone, phoneFull(false) makes room */
function fullPhone() {
  let full = false;
  window.phoneFull = (on) => (full = on);
  const refuse = (o, k) => {
    const real = o[k];
    o[k] = function (...a) {
      if (full) {
        throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
      }
      return real.apply(this, a);
    };
  };
  refuse(Storage.prototype, "setItem");
  refuse(IDBObjectStore.prototype, "put");
}
const fill = (page) => page.evaluate(async () => {
  // the book's word types are saved once after it is installed: not what this is about
  await deckMetaAll();
  phoneFull(true);
});
const progress = (page) => page.evaluate(async () => ({
  tick: !!lsMap("lsOk")["b1.l01.t1"], fin: !!lsMap("lsFin").B1L01, stamp: !!stampsGot().perfect, card: LS.get("idCard", ""),
  word: getRec((await dbGet("prog", "d1")) || { c: {} }, "h", 0)?.s || 0, day: (await logs())[today()]?.n || 0, revs: (await dbAll("revs")).length,
}));
const ALL = { tick: true, fin: true, stamp: true, card: "octo", word: 2, day: 2, revs: 2 };
/** a tick, a finished lesson, a stamp, a card choice and two answers */
const study = (page) => page.evaluate(async () => {
  await openDeck("d1");
  lsMark("b1.l01.t1");
  lsAdd("lsFin", ["B1L01"]);
  award("perfect");
  pickSet("idCard", "octo");
  await record(0, "h", true, false, false);
  await record(0, "h", true, false, false);
  await home();
});

test("a full phone: ticks, stamps, a card choice and answers are kept while the app is open, it says so, and they are saved once there is room", async () => {
  const { page, context, errors } = await openApp(app, { init: fullPhone });
  await seed(page, { cards });
  assert.ok(await page.evaluate(() => Object.hasOwn(CARDS, "octo")));
  await fill(page);
  await study(page);
  assert.deepEqual(await progress(page), ALL, "all of it still counts after going Home");
  assert.match(await page.innerText("#warn"), /儲存空間已滿 Storage is full\. New progress is kept only while the app is open\. Free some space/);
  assert.equal(await page.isVisible("#warn"), true);

  // tapped away, it stays away for a while; what is held doesn't depend on it
  await page.click("#warn");
  await page.evaluate(() => lsMark("b1.l01.v1"));
  assert.equal(await page.isVisible("#warn"), false);
  await page.evaluate(() => { fullShut = Date.now() - 6 * 60e3; lsMark("b1.l01.t2"); });
  assert.equal(await page.isVisible("#warn"), true, "said again five minutes later");

  // still full: nothing lost by trying
  await page.evaluate(() => saveAgain());
  assert.deepEqual(await progress(page), ALL);

  await page.evaluate(() => { phoneFull(false); document.dispatchEvent(new Event("visibilitychange")); });
  await page.waitForFunction(() => !anyHeld());
  assert.equal(await page.isVisible("#warn"), false, "the note goes");
  assert.match(await page.innerText("#toast"), /Saved/);
  await page.reload();
  await page.waitForFunction(() => typeof home === "function");
  assert.deepEqual(await progress(page), ALL, "saved: there after a restart");
  assert.deepEqual(await page.evaluate(() => Object.keys(lsMap("lsOk")).sort()), ["b1.l01.t1", "b1.l01.t2", "b1.l01.v1"]);
  assert.deepEqual(errors, []);
  await context.close();
});

test("a full phone: Undo takes a held answer back", async () => {
  const { page, context, errors } = await openApp(app, { init: fullPhone });
  await seed(page, { cards, local: { si: "0", aa: "0", rb: "0" } });
  await answerOne(page, () => fill(page));
  await page.evaluate(() => lastRec.p);
  assert.equal(await answered(page), 1);
  await page.evaluate(() => undo());
  assert.equal(await answered(page), 0);
  assert.deepEqual(await page.evaluate(async () => [(await logs())[today()]?.n || 0, (await dbAll("revs")).length, (await revsQueued()).length]), [0, 0, 0]);
  await page.evaluate(() => { phoneFull(false); return saveAgain(); });
  assert.equal(await page.evaluate(() => anyHeld()), false);
  assert.equal(await answered(page), 0);
  assert.deepEqual(errors, []);
  await context.close();
});

test("a full phone with an account: a sync still sends it all, and after a restart it comes back from the account", async () => {
  const cloud = { api: api.url, googleClientId: api.clientId };
  const { page, context, errors } = await openApp(app, { init: fullPhone, cloud });
  await seed(page, { cards });
  await page.evaluate((c) => onGoogle({ credential: c }), await api.googleToken("full"));
  await page.evaluate(() => cloudSync());
  await fill(page);
  await study(page);
  const r = await page.evaluate(() => cloudSync());
  assert.ok(r && r.pushed > 0, "sent");
  assert.equal(await page.evaluate(async () => (await revsQueued()).length), 0, "the answers' log too");
  // closed before there was room: this device never saved any of it
  await page.reload();
  await page.waitForFunction(() => typeof cloudSync === "function" && clSignedIn());
  await page.evaluate(() => cloudSync());
  const p = await progress(page);
  assert.deepEqual({ ...p, day: ALL.day }, ALL);
  assert.deepEqual(errors, []);
  await context.close();
});

test("a full phone: signing out drops what was held of the account, and another tab's newer ticks aren't lost", async () => {
  const { page, context, errors } = await openApp(app, { init: fullPhone });
  await seed(page, { cards });
  const r = await page.evaluate(() => {
    phoneFull(true);
    LS.set("clUser", "someone");
    lsMark("b1.l01.t1");
    LS.set("goal", "30");
    clForget();
    // another tab got its own tick and goal saved
    dispatchEvent(new StorageEvent("storage", { key: "lsOk", newValue: '{"b1.l01.t2":1}' }));
    dispatchEvent(new StorageEvent("storage", { key: "goal", newValue: "40" }));
    return [LS.get("clUser", ""), Object.keys(lsMap("lsOk")).sort(), lsHeld.has("goal")];
  });
  assert.deepEqual(r, ["", ["b1.l01.t1", "b1.l01.t2"], false]);
  assert.deepEqual(errors, []);
  await context.close();
});

test("a full phone with an account: another device's progress still comes in, and the answers' log still goes out", async () => {
  const cloud = { api: api.url, googleClientId: api.clientId };
  const A = await openApp(app, { init: fullPhone, cloud });
  const B = await openApp(app, { cloud });
  for (const x of [A, B]) {
    await seed(x.page, { cards });
    await x.page.evaluate((c) => onGoogle({ credential: c }), await api.googleToken("fullpull"));
    await x.page.evaluate(() => cloudSync());
  }
  await B.page.evaluate(async () => { await openDeck("d1"); await record(1, "h", true, false, false); await cloudSync(); });
  await fill(A.page);
  await study(A.page);
  const r = await A.page.evaluate(() => cloudSync());
  assert.ok(r && r.pulled > 0, "the sync went through");
  const has = () => A.page.evaluate(async () => { const p = await dbGet("prog", "d1"); return [0, 1].map((i) => !!getRec(p, "h", i)?.s); });
  assert.deepEqual(await has(), [true, true], "both devices' words");
  assert.equal(await A.page.evaluate(async () => (await revsQueued()).length), 0);
  await A.page.evaluate(() => { phoneFull(false); return saveAgain(); });
  assert.equal(await A.page.evaluate(() => anyHeld()), false);
  await A.page.reload();
  await A.page.waitForFunction(() => typeof cloudSync === "function" && clSignedIn());
  assert.deepEqual(await has(), [true, true], "saved once there is room");
  // fullPhone throws inside the browser's own callback; a real full phone fails the save instead
  assert.deepEqual([...A.errors, ...B.errors].filter((e) => !/QuotaExceeded/.test(e)), []);
  await A.context.close();
  await B.context.close();
});
