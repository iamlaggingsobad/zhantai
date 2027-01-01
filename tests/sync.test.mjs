/* Accounts: two devices of one person sync with each other; a second person never sees or changes their data.
   Runs the real Worker code locally (tests/helpers/api.mjs). */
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

const T0 = 1_796_300_000_000;
const R = (t, s) => ({ b: 1, d: t + 86400000, s, r: s, w: 0, t });
async function device(sub, prog, logs, stamps) {
  const o = await openApp(app, { cloud: { api: api.url, googleClientId: api.clientId } });
  await seed(o.page, { cards, prog, logs, local: { stamps: JSON.stringify(stamps || {}) } });
  const token = await api.googleToken(sub);
  await o.page.evaluate((c) => onGoogle({ credential: c }), token);
  return o;
}
const card = (page, i, mode = "h") => page.evaluate(([i, m]) => dbGet("prog", "d1").then((p) => ((p.m || {})[m] || {})[i] || null), [i, mode]);
const day = (page, id) => page.evaluate((id) => dbGet("log", id).then((l) => (l ? [l.n, l.ok] : null)), id);
const sync = (page) => page.evaluate(() => cloudSync());

test("two devices, one account: newest answer wins, daily counts add up, nothing is pushed twice", async () => {
  const today = new Date().toLocaleDateString("en-CA");
  const A = await device("me", { m: { h: { 0: R(T0 + 1000, 3), 1: R(T0 + 5000, 2) } }, u: { 0: { t: "A's note", at: T0 } } }, [{ id: today, n: 10, ok: 8 }, { id: "2026-11-30", n: 7, ok: 7 }], { first: "2026-12-02" });
  const B = await device("me", { m: { h: { 0: R(T0 + 9000, 5), 2: R(T0 + 2000, 1) }, e: { 3: R(T0 + 3000, 1) } } }, [{ id: today, n: 5, ok: 4 }, { id: "2026-11-30", n: 7, ok: 7 }], { first: "2026-12-01" });
  const C = await device("someone-else", { m: { h: { 0: R(T0 + 99999, 9) } } }, [{ id: today, n: 3, ok: 3 }]);
  await sync(A.page);

  assert.equal((await card(A.page, 0)).t, T0 + 9000, "A takes B's newer answer");
  assert.equal((await card(B.page, 0)).t, T0 + 9000);
  assert.ok(await card(B.page, 1), "B gets the card only A had");
  assert.ok(await card(A.page, 2), "A gets the card only B had");
  assert.ok(await card(A.page, 3, "e"), "other quiz modes too");
  assert.equal((await card(C.page, 0)).t, T0 + 99999, "the other person is untouched");
  assert.equal(await card(C.page, 1), null, "and sees nothing of theirs");

  assert.deepEqual(await day(A.page, today), [15, 12], "today: 10 + 5 answers");
  assert.deepEqual(await day(B.page, today), [15, 12]);
  assert.deepEqual(await day(A.page, "2026-11-30"), [7, 7], "copied history isn't counted twice");
  assert.deepEqual(await day(B.page, "2026-11-30"), [7, 7]);
  assert.equal(await B.page.evaluate(() => JSON.stringify(stampsGot())), '{"first":"2026-12-01"}', "earliest stamp date wins");
  const note = await B.page.evaluate(() => dbGet("prog", "d1").then((p) => p.u && p.u[0] && p.u[0].t));
  assert.equal(note, "A's note");

  assert.deepEqual(await sync(A.page), { pushed: 0, pulled: 0 }, "syncing again sends nothing");
  assert.deepEqual(await sync(B.page), { pushed: 0, pulled: 0 });
  assert.deepEqual([...A.errors, ...B.errors, ...C.errors], []);
});

test("B1: a push still being written while another device pulls isn't lost", async () => {
  const A = await device("slow-push", {}, []);
  await sync(A.page);
  const pulledAt = Date.now(); // the test API runs in this process: A's last pull happened just before this
  const B = await device("slow-push", { m: { h: { 5: R(T0, 1) } } }, []);
  await sync(B.page);
  /* B's push started a minute before A's pull, but its rows were written after it (a big push in 200-row chunks):
     the server stamps rows with the push's start time */
  api.exec("UPDATE cards SET updated_at = ? WHERE updated_at > ?", pulledAt - 60000, pulledAt - 1);
  await sync(A.page);
  assert.ok(await card(A.page, 5), "A still gets B's answer");
  assert.deepEqual([...A.errors, ...B.errors], []);
});

test("B2: a device whose clock is a day ahead doesn't win over newer answers", async () => {
  const DAY = 86400000;
  const now = Date.now();
  /* A answered a minute ago; B answered two minutes ago, but its clock says that was tomorrow */
  const A = await device("clock", { m: { h: { 0: R(now - 60000, 2) } } }, []);
  const B = await openApp(app, { cloud: { api: api.url, googleClientId: api.clientId } });
  /* from the next page load on (seed reloads), this browser's clock runs a day ahead */
  await B.context.addInitScript((DAY) => {
    const real = Date.now;
    Date.now = () => real() + DAY;
  }, DAY);
  await seed(B.page, { cards, prog: { m: { h: { 0: R(now - 120000 + DAY, 3) } } }, logs: [] });
  await B.page.evaluate((c) => onGoogle({ credential: c }), await api.googleToken("clock"));
  await sync(B.page);
  await sync(A.page);
  assert.equal((await card(A.page, 0)).t, now - 60000, "A keeps its newer answer");
  const b = await card(B.page, 0);
  assert.ok(Math.abs(b.t - (now - 60000)) < 1000, "B takes A's answer, not its own from 'tomorrow'");
  assert.deepEqual(await sync(B.page), { pushed: 0, pulled: 0 }, "B's fixed copy matches the server's: nothing to resend");
  assert.match(await B.page.evaluate(() => $("acs").textContent), /clock looks wrong/);
  assert.deepEqual([...A.errors, ...B.errors], []);
});

test("signing out keeps progress on the device", async () => {
  const A = await device("leaver", { m: { h: { 0: R(T0, 1) } } }, []);
  await A.page.evaluate(() => {
    clForget();
    paintAcct();
  });
  assert.equal(await A.page.evaluate(() => clSignedIn()), false);
  assert.ok(await card(A.page, 0));
});

/* ---- fixes from the bug scan ---- */
const past = "2026-11-20";
async function signedIn(sub, prog, logs, local = {}) {
  const o = await openApp(app, { cloud: { api: api.url, googleClientId: api.clientId } });
  await seed(o.page, { cards, prog, logs, local });
  await o.page.evaluate((c) => onGoogle({ credential: c }), await api.googleToken(sub));
  return o;
}

test("signing in again keeps this device's own past answers", async () => {
  /* both devices have synced before (clInit), each with its own answers on a past day */
  const A = await signedIn("again", {}, [{ id: past, n: 5, ok: 5 }], { clInit: "1" });
  const B = await signedIn("again", {}, [{ id: past, n: 3, ok: 3 }], { clInit: "1" });
  await sync(A.page);
  assert.deepEqual(await day(A.page, past), [8, 8]);
  /* B signs out and in: its next sync is a "first" sync again, which sends its days as history */
  await B.page.evaluate(() => clForget());
  await B.page.evaluate((c) => onGoogle({ credential: c }), await api.googleToken("again"));
  assert.deepEqual(await day(B.page, past), [8, 8], "B still counts its own 3 answers");
  await sync(A.page);
  assert.deepEqual(await day(A.page, past), [8, 8]);
  assert.deepEqual([...A.errors, ...B.errors], []);
});

test("restoring a backup on a signed-in device doesn't count a day twice", async () => {
  const B = await signedIn("restore", {}, [], { clInit: "1" });
  const A = await signedIn("restore", {}, [{ id: past, n: 5, ok: 4 }], { clInit: "1" });
  /* B, which hasn't synced since A did, restores a backup that A made: the same 5 answers */
  await B.page.evaluate((past) => importProgress({ v: 3, decks: [], log: [{ id: past, n: 5, ok: 4, mn: 5, mok: 4 }] }), past);
  await sync(B.page);
  await sync(A.page);
  assert.deepEqual(await day(A.page, past), [5, 4], "A: not 10");
  assert.deepEqual(await day(B.page, past), [5, 4], "B: not 10");
  assert.deepEqual([...A.errors, ...B.errors], []);
});

test("a renamed book keeps syncing with the same book on other devices", async () => {
  const A = await device("renamer", {}, []);
  const B = await device("renamer", {}, []);
  await A.page.evaluate(() => openDeck("d1"));
  await A.page.waitForTimeout(200);
  A.page.evaluate(() => $("ren").onclick());
  await A.page.waitForSelector("#dlgi", { state: "visible" });
  await A.page.fill("#dlgi", "My first book");
  await A.page.click("#dlgo");
  await A.page.waitForTimeout(300);
  assert.equal(await A.page.evaluate(() => dbGet("decks", "d1").then((d) => d.name)), "My first book");
  await A.page.evaluate((r) => dbGet("prog", "d1").then((p) => {
    p.m = { h: { 7: r } };
    prog = p;
    return dbPut("prog", p);
  }), R(T0 + 7000, 1));
  await sync(A.page);
  await sync(B.page);
  assert.ok(await card(B.page, 7), "B gets the answer made in the renamed book");
  assert.deepEqual([...A.errors, ...B.errors], []);
});

test("the wrong-clock fix keeps a card's FSRS memory (L moves with t)", async () => {
  const DAY = 86400000;
  const now = Date.now();
  const B = await openApp(app, { cloud: { api: api.url, googleClientId: api.clientId } });
  await B.context.addInitScript((DAY) => {
    const real = Date.now;
    Date.now = () => real() + DAY;
  }, DAY);
  const t = now + DAY - 5000;
  await seed(B.page, { cards, prog: { m: { h: { 1: { ...R(t, 1), S: 3.2, D: 5, L: t } } } }, logs: [] });
  await B.page.evaluate((c) => onGoogle({ credential: c }), await api.googleToken("fsrs-clock"));
  const c = await card(B.page, 1);
  assert.ok(Math.abs(c.t - (now - 5000)) < 2000, "t moved onto the server's clock");
  assert.equal(c.L, c.t, "L moved with it");
  assert.equal(c.S, 3.2, "the FSRS state is still there");
  assert.deepEqual(await sync(B.page), { pushed: 0, pulled: 0 }, "and matches the server's copy");
  assert.deepEqual(B.errors, []);
});

test("a reset deck stays reset when old progress is pulled again", async () => {
  const A = await device("resetter", { m: { h: { 0: R(T0, 3), 1: R(T0 + 1, 2) } } }, []);
  await A.page.evaluate(() => openDeck("d1"));
  await A.page.waitForTimeout(200);
  await A.page.evaluate(() => {
    autoYes = true;
    return $("reset").onclick();
  });
  await A.page.waitForTimeout(300);
  /* a full pull, as after installing another book */
  await A.page.evaluate(() => localStorage.setItem("clSince", "0"));
  await sync(A.page);
  assert.equal(await card(A.page, 0), null, "the old answer didn't come back");
  assert.equal(await card(A.page, 1), null);
  assert.deepEqual(A.errors, []);
});

test("an answer saved while a pull is running isn't overwritten by it", async () => {
  const A = await device("pull-race", {}, []);
  const B = await device("pull-race", { u: { 2: { t: "B's note", at: T0 } } }, []);
  /* while A works through the pull (after reading the notes), an answer for card 9 is saved */
  await A.page.evaluate(async (r) => {
    const db = await dbp;
    const get = LS.get;
    LS.get = (k, d) => {
      /* clInit is read once by the push, then once by the pull, just after it reads the notes */
      if (k === "clInit" && (window.__reads = (window.__reads || 0) + 1) === 2) {
        const t = db.transaction("prog", "readwrite");
        const o = t.objectStore("prog");
        const g = o.get("d1");
        g.onsuccess = () => {
          const p = g.result || { id: "d1", c: {}, m: {} };
          p.m = p.m || {};
          p.m.h = p.m.h || {};
          p.m.h[9] = r;
          o.put(p);
        };
      }
      return get.call(LS, k, d);
    };
  }, R(T0 + 9000, 1));
  await sync(A.page);
  assert.ok(await card(A.page, 9), "the answer made during the pull is still there");
  assert.equal(await A.page.evaluate(() => dbGet("prog", "d1").then((p) => p.u[2].t)), "B's note", "and the pulled note too");
  assert.deepEqual([...A.errors, ...B.errors], []);
});

test("a sync that pulls new answers while a book page is open refreshes it instead of failing", async () => {
  const A = await device("book-page", {}, []);
  const B = await device("book-page", { m: { h: { 4: R(T0 + 9000, 3) } } }, []);
  await sync(B.page);
  /* A is on the book's own page (not home) when the new answer arrives */
  await A.page.evaluate(() => openDeck("d1"));
  const res = await sync(A.page);
  assert.ok(res && res.pulled > 0, "the sync finishes and reports what it pulled");
  assert.ok(await card(A.page, 4), "the pulled answer is saved");
  assert.doesNotMatch(await A.page.evaluate(() => $("acs").textContent), /Couldn/, "no sync error is shown");
  assert.deepEqual([...A.errors, ...B.errors], []);
});

test("a sync leaves Change ride open as it is, and the ride it starts has the pulled answers", async () => {
  const A = await device("ride-open", {}, []);
  const B = await device("ride-open", { m: { h: { 4: R(T0 + 9000, 3) } } }, []);
  await sync(B.page);
  await A.page.evaluate(async () => {
    await openDeck("d1");
    openRide();
  });
  await A.page.waitForTimeout(300);
  await A.page.click("#rdmin .mn:nth-child(3)");
  await A.page.waitForFunction(() => LS.get("nn@" + deck.id, "") === "20");
  const nn = await A.page.inputValue("#nn");
  const res = await sync(A.page);
  assert.ok(res.pulled > 0);
  await A.page.waitForFunction(() => !!(prog.m || {}).h?.[4]);
  assert.ok(await A.page.isVisible("#ride"), "still open");
  assert.equal(await A.page.inputValue("#nn"), nn, "with what was picked");
  await A.page.click("#rdx");
  await A.page.waitForSelector("#ride", { state: "hidden" });
  assert.deepEqual([...A.errors, ...B.errors], []);
});

/* ---- the review log ---- */
const rev = (id, t, extra = {}) => ({ id, deck: "ACICC_Book1", card: "k" + id, mode: "h", t, g: 3, v: 0, el: 0, iv: 3, S: 3.2, D: 5, q: 1, ...extra });
const revs = (page) => page.evaluate(() => dbAll("revs").then((a) => a.sort((x, y) => (x.id < y.id ? -1 : 1))));
const queued = (page) => page.evaluate(() => revsQueued().then((a) => a.length));
const putRevs = (page, list) => page.evaluate((l) => Promise.all(l.map((r) => revPut(r))), list);

test("review log: two devices' answers add up on both, and nothing is sent twice", async () => {
  const A = await device("revs-two", {}, []);
  const B = await device("revs-two", {}, []);
  await putRevs(A.page, [rev("rev-a-000001", T0 + 1), rev("rev-a-000002", T0 + 2)]);
  await putRevs(B.page, [rev("rev-b-000001", T0 + 3, { g: 1, iv: 0 })]);
  await sync(A.page);
  await sync(B.page);
  await sync(A.page);
  const a = await revs(A.page);
  const b = await revs(B.page);
  assert.deepEqual(a.map((r) => r.id), ["rev-a-000001", "rev-a-000002", "rev-b-000001"]);
  assert.deepEqual(b.map((r) => r.id), a.map((r) => r.id));
  assert.equal(b.find((r) => r.id === "rev-a-000002").S, 3.2, "with all its fields");
  assert.equal(await queued(A.page), 0, "nothing left to send");
  assert.equal(await queued(B.page), 0);
  assert.equal(api.rows("reviews").filter((r) => r.id.startsWith("rev-a-") || r.id.startsWith("rev-b-")).length, 3, "each answer once on the server");
  const before = api.rows("reviews").map((r) => r.updated_at).join();
  await sync(A.page);
  await sync(B.page);
  assert.equal(api.rows("reviews").map((r) => r.updated_at).join(), before, "syncing again changes nothing");
  assert.deepEqual([...A.errors, ...B.errors], []);
});

test("review log: an answer made in a session reaches the other device, and so does its undo", async () => {
  const A = await device("revs-undo", {}, []);
  const B = await device("revs-undo", {}, []);
  await A.page.evaluate(() => {
    localStorage.setItem("si", "0");
    localStorage.setItem("aa", "0");
    localStorage.setItem("mode@d1", "p");
    return openDeck("d1");
  });
  await A.page.waitForTimeout(250);
  await A.page.evaluate(() => start());
  await A.page.waitForTimeout(400);
  await A.page.fill("#ansbox input", "wrong");
  await A.page.click("#go");
  await A.page.waitForTimeout(350);
  await sync(A.page);
  await sync(B.page);
  const [r] = await revs(B.page);
  assert.equal(r.g, 1);
  /* undone after it was synced: marked undone, and that reaches B */
  await A.page.keyboard.press("u");
  await A.page.waitForTimeout(350);
  await sync(A.page);
  await sync(B.page);
  const [u] = await revs(B.page);
  assert.deepEqual([u.id, u.x, u.v], [r.id, 1, 1]);
  assert.deepEqual([...A.errors, ...B.errors], []);
});

test("review log: a device whose clock is a day ahead logs its answers on the server's clock", async () => {
  const DAY = 86400000;
  const now = Date.now();
  const B = await openApp(app, { cloud: { api: api.url, googleClientId: api.clientId } });
  await B.context.addInitScript((DAY) => {
    const real = Date.now;
    Date.now = () => real() + DAY;
  }, DAY);
  await seed(B.page, { cards, prog: {}, logs: [] });
  await putRevs(B.page, [rev("rev-clock-01", now + DAY - 5000, { el: 2 * DAY })]);
  await B.page.evaluate((c) => onGoogle({ credential: c }), await api.googleToken("revs-clock"));
  const [r] = await revs(B.page);
  assert.ok(Math.abs(r.t - (now - 5000)) < 2000, "moved onto the server's clock");
  assert.equal(r.el, 2 * DAY, "a length of time isn't moved");
  assert.equal(api.rows("reviews").find((x) => x.id === "rev-clock-01").t, r.t, "the device and the server agree");
  /* edited later (Undo): sent again, but its time isn't moved twice */
  await B.page.evaluate(() => revUndo("rev-clock-01"));
  await sync(B.page);
  assert.equal((await revs(B.page))[0].t, r.t);
  assert.equal(api.rows("reviews").find((x) => x.id === "rev-clock-01").t, r.t);
  assert.deepEqual(B.errors, []);
});

test("B7: answers restored from a backup keep their time on a device whose clock is wrong", async () => {
  const DAY = 86400000;
  const t = Date.now() - 3 * DAY;
  const B = await openApp(app, { cloud: { api: api.url, googleClientId: api.clientId } });
  await B.context.addInitScript((DAY) => {
    const real = Date.now;
    Date.now = () => real() + DAY;
  }, DAY);
  await seed(B.page, { cards, prog: {}, logs: [] });
  await B.page.evaluate((r) => revsRestore([r]), rev("rev-restore-1", t));
  await B.page.evaluate((c) => onGoogle({ credential: c }), await api.googleToken("revs-restore"));
  const [r] = await revs(B.page);
  assert.equal(r.t, t, "not moved on the device");
  assert.equal(r.rs, undefined, "the restore mark is cleared once sent");
  assert.equal(api.rows("reviews").find((x) => x.id === "rev-restore-1").t, t, "nor on the server");
  assert.equal(await queued(B.page), 0);
  assert.deepEqual(B.errors, []);
});

test("review log: an older server without it is skipped quietly, and the answers wait on the device", async () => {
  const A = await device("revs-old", {}, []);
  await putRevs(A.page, [rev("rev-old-0001", T0)]);
  /* an older server: no /sync/reviews, and a push answer that doesn't mention reviews */
  await A.context.route("**/sync/reviews*", (route) => route.fulfill({ status: 404, contentType: "application/json", body: '{"error":"not found"}', headers: { "Access-Control-Allow-Origin": app.url.replace(/\/$/, "") } }));
  await A.context.route("**/sync/push", async (route) => {
    const res = await route.fetch();
    const j = await res.json();
    delete j.reviews;
    delete j.reviewsFull;
    return route.fulfill({ response: res, body: JSON.stringify(j) });
  });
  const res = await sync(A.page);
  assert.ok(res, "the sync finishes");
  assert.doesNotMatch(await A.page.evaluate(() => $("acs").textContent), /Couldn/);
  assert.equal(await queued(A.page), 1, "still waiting");
  /* the server is updated: the answer goes up */
  await A.context.unroute("**/sync/reviews*");
  await A.context.unroute("**/sync/push");
  await A.page.evaluate(() => localStorage.setItem("lastEdit", String(Date.now())));
  await sync(A.page);
  assert.equal(await queued(A.page), 0);
  assert.ok(api.rows("reviews").some((x) => x.id === "rev-old-0001"));
  assert.deepEqual(A.errors, []);
});

test("review log: signing in to an account sends the whole log once", async () => {
  const A = await device("revs-first", {}, []);
  /* answers that were synced to another account before (sy set, nothing queued). That one was deleted: somebody else's
     would stay apart (tests/accounts.test.mjs) */
  await putRevs(A.page, [{ ...rev("rev-first-01", T0), q: undefined, sy: 0 }]);
  await A.page.evaluate(() => {
    clForget();
    LS.del("own");
    acNote();
  });
  await A.page.evaluate((c) => onGoogle({ credential: c }), await api.googleToken("revs-first-2"));
  const owner = api.rows("users").find((u) => u.google_sub === "revs-first-2").id;
  assert.ok(api.rows("reviews").some((x) => x.id === "rev-first-01" && x.user_id === owner));
  assert.deepEqual(A.errors, []);
});

/* ---- the real station stamps (src/stamp-art.ts): a 1×1 PNG for every station here ---- */
const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAAAAAA6fptVAAAACklEQVR4nGP4DwABAQEAWk1v8QAAAABJRU5ErkJggg==";
async function withArt() {
  const A = await openApp(app, { cloud: { api: api.url, googleClientId: api.clientId } });
  const codes = await A.page.evaluate(() => METRO_BOOKS.flatMap((_, li) => lineStops(li).map((s) => s.code)));
  assert.equal(codes.length, 136);
  for (const c of codes) {
    api.exec("INSERT INTO art (key, type, body, etag, updated) VALUES (?, 'image/png', ?, 'e1', 1) ON CONFLICT (key) DO UPDATE SET etag = 'e1'", "stamps/" + c, PNG);
  }
  A.asked = [];
  A.page.on("request", (r) => r.url().includes("/art") && A.asked.push(decodeURIComponent(r.url().split("/art")[1])));
  return A;
}
const artOn = (page) => page.evaluate(() => [...artUrls.keys()].map((k) => k.slice(7)).sort());
const noArt = (A) => A.context.route("**/*", (r) => /\/art(\?|$)/.test(r.request().url()) ? r.abort() : r.fallback());
/** Playwright's WebKit empties the Cache Storage on a reload on some systems (Windows): nothing to test there */
const dropsCache = async (page, t) => {
  await page.evaluate(async () => (await caches.open("probe")).put("/probe", new Response("1")));
  await page.reload();
  const kept = await page.evaluate(async () => !!(await caches.match("/probe")));
  await page.evaluate(() => caches.delete("probe"));
  if (!kept) {
    t.skip("this browser build forgets its caches on a reload");
  }
  return !kept;
};
/** a start of the app, with its stamps settled */
async function again(A) {
  A.asked.length = 0;
  await A.page.reload();
  await A.page.waitForFunction(() => typeof artSync === "function" && appReady);
  await A.page.evaluate(() => artKept.then(() => artSync()));
}

test("real station stamps: none at a first start, then the lines being studied, in a few requests", async (t) => {
  const A = await withArt();
  if (await dropsCache(A.page, t)) {
    return A.context.close();
  }
  A.asked.length = 0;
  await A.page.evaluate(() => artSync());
  assert.deepEqual(A.asked, [], "a new device downloads none, nor their list");

  await seed(A.page, { cards });
  await A.page.evaluate(() => artSync());
  assert.deepEqual(await artOn(A.page), [], "a book added but not begun");

  await A.page.evaluate(() => dbPut("prog", { id: "d1", c: {}, m: { h: { 0: { b: 1, d: 1, s: 1, r: 1, w: 0, t: 1 } } } }));
  await again(A);
  const red = await artOn(A.page);
  assert.equal(red.length, 29);
  assert.ok(red.every((c) => c[0] === "R"), "Book 1's line and no other: " + red);
  assert.equal(A.asked.length, 2, "the list and one batch, not a request per file: " + A.asked);
  assert.equal(await A.page.evaluate(async () => (await (await caches.open("zt-art")).keys()).length), 29, "kept for offline use");
  await again(A);
  assert.deepEqual(A.asked, [""], "nothing new: only the list");
  await A.page.evaluate(() => artSync());
  assert.deepEqual(A.asked, [""], "and once per start");
  assert.deepEqual(A.errors, []);
  await A.context.close();
});

test("real station stamps: one of another line comes when it is on screen, and shows offline after that", async (t) => {
  const A = await withArt();
  if (await dropsCache(A.page, t)) {
    return A.context.close();
  }
  await seed(A.page, { cards, local: { stamps: '{"tone":"2026-11-30","S:G19":"2026-12-01","S:BL23":"2026-12-02"}' } });
  /* the page of the book with this station; no line but the Red one has its book on this device */
  const show = (li, code) => A.page.evaluate(async ([li, code]) => {
    await openBook("Milestones");
    bkSel = "line:" + li;
    bkPage = Math.floor(lineStops(li).findIndex((s) => s.code === code) / perView());
    bkPaint();
  }, [li, code]);
  const cell = (code) => `#bkb .bkcell[data-id="S:${code}"] svg`;
  await show(1, "G19");
  await A.page.waitForSelector(cell("G19") + ".st-real", { state: "attached" });
  assert.deepEqual(await artOn(A.page), ["G19"], "that one only: the Blue line's isn't on screen");
  // offline from now on, also after a restart
  await noArt(A);
  await again(A);
  await show(1, "G19");
  await A.page.waitForSelector(cell("G19") + ".st-real", { state: "attached" });
  await show(2, "BL23");
  await A.page.waitForSelector(cell("BL23"), { state: "attached" });
  await A.page.evaluate(() => artSync());
  assert.equal(await A.page.locator(cell("BL23") + ".st-real").count(), 0, "one never seen shows the app's drawing");
  assert.deepEqual(await artOn(A.page), ["G19"]);
  assert.deepEqual(A.errors, []);
  await A.context.close();
});

test("real station stamps: a device that has them all from an older version keeps them, changed ones renewed", async (t) => {
  const A = await withArt();
  if (await dropsCache(A.page, t)) {
    return A.context.close();
  }
  await A.page.evaluate(async (png) => {
    const c = await caches.open("zt-art");
    const tags = {};
    const b = Uint8Array.from(atob(png), (x) => x.charCodeAt(0));
    for (const { code } of METRO_BOOKS.flatMap((_, li) => lineStops(li))) {
      await c.put(artReq("stamps/" + code), new Response(new Blob([b], { type: "image/png" }), { headers: { "Content-Type": "image/png" } }));
      tags["stamps/" + code] = "e1";
    }
    LS.set("artTags", JSON.stringify(tags));
  }, PNG);
  await again(A);
  assert.equal((await artOn(A.page)).length, 136, "all still here, without a book");
  assert.deepEqual(A.asked, [""], "only the list");
  api.exec("UPDATE art SET etag = 'e2' WHERE key = 'stamps/BR05'");
  api.exec("DELETE FROM art WHERE key = 'stamps/Y20'");
  await again(A);
  assert.deepEqual(A.asked, ["", "?keys=stamps/BR05"]);
  assert.equal((await artOn(A.page)).includes("Y20"), false, "taken off the server: off the device");
  await noArt(A);
  await again(A);
  assert.equal((await artOn(A.page)).length, 135, "offline: every one still shows");
  assert.deepEqual(A.errors, []);
  await A.context.close();
});

/* ---- lesson progress and the picks on Home's card (LSN_DECK and PICK_DECK in src/cloud.ts) ---- */
const J = JSON.stringify;
const own = (page) => page.evaluate(() => ({
  ok: Object.keys(lsMap("lsOk")).sort(), fin: Object.keys(lsMap("lsFin")).sort(), at: { ...lsMap("lsAt") },
  card: LS.get("idCard", ""), pic: LS.get("idPic", ""), name: LS.get("idName", ""), stamp: LS.get("idStamp", ""), rideD: LS.get("rideD", ""),
}));

test("lessons: two devices' done marks add up, also those made offline, and what a device had before is kept", async () => {
  const A = await signedIn("lessons", {}, [], { lsOk: J({ "b1.l01.t1": 1, "b1.l01.g1.1": 1 }), lsAt: J({ B1L01: 2 }) });
  const B = await signedIn("lessons", {}, [], { lsOk: J({ "b1.l01.v1": 1, "b2.l03.t1": 1 }), lsFin: J({ B2L03: 1 }) });
  await sync(A.page);
  const all = ["b1.l01.g1.1", "b1.l01.t1", "b1.l01.v1", "b2.l03.t1"];
  for (const x of [A, B]) {
    const o = await own(x.page);
    assert.deepEqual([o.ok, o.fin, o.at], [all, ["B2L03"], { B1L01: 2 }]);
  }
  /* both go on with the same lesson, B offline */
  await B.context.setOffline(true);
  await B.page.evaluate(() => {
    ls.test = null;
    lsMark("b1.l01.g1.2");
  });
  await sync(B.page);
  assert.equal(await B.page.evaluate(() => clDirty()), true, "waits to be sent");
  await A.page.evaluate(() => lsMark("b1.l01.g1.3"));
  await sync(A.page);
  await B.context.setOffline(false);
  await sync(B.page);
  await sync(A.page);
  const now = [...all, "b1.l01.g1.2", "b1.l01.g1.3"].sort();
  assert.deepEqual((await own(A.page)).ok, now);
  assert.deepEqual((await own(B.page)).ok, now);
  await sync(B.page);
  await sync(A.page);
  assert.deepEqual([await sync(A.page), await sync(B.page)], [{ pushed: 0, pulled: 0 }, { pushed: 0, pulled: 0 }], "nothing is sent twice");
  assert.deepEqual([...A.errors, ...B.errors], []);
});

test("characters written by hand: the latest writing wins on every device, also one that needed help or was made offline", async () => {
  const t = 1_790_000_000_000;
  const A = await signedIn("writing", {}, [], { skOk: J({ 一: 20000, 人: t, 大: -t }) });
  const B = await signedIn("writing", {}, [], { skOk: J({ 人: -(t - 5), 大: t + 5 }) });
  await sync(A.page);
  const wrote = (page) => page.evaluate(() => skGot());
  const both = { 一: 20000 * 864e5, 人: t, 大: t + 5 };
  assert.deepEqual([await wrote(A.page), await wrote(B.page)], [both, both], "whole days from the first version count too");
  assert.deepEqual([await sync(A.page), await sync(B.page)], [{ pushed: 0, pulled: 0 }, { pushed: 0, pulled: 0 }]);
  /* B needs help with one while offline, then A writes another */
  await B.context.setOffline(true);
  await B.page.evaluate(() => skKeep("人", false));
  await sync(B.page);
  assert.equal(await B.page.evaluate(() => clDirty()), true, "waits to be sent");
  await A.page.evaluate(() => skKeep("丁", true));
  await sync(A.page);
  await B.context.setOffline(false);
  await sync(B.page);
  await sync(A.page);
  const known = (page) => page.evaluate(() => Object.keys(skKnown()).sort().join(""));
  assert.deepEqual([await known(A.page), await known(B.page)], ["一丁大", "一丁大"], "人 is traced again on both");
  assert.deepEqual([await sync(A.page), await sync(B.page)], [{ pushed: 0, pulled: 0 }, { pushed: 0, pulled: 0 }], "nothing is sent twice");
  /* a clock far ahead doesn't win for ever: the time is brought back to the server's */
  await A.page.evaluate(() => skTake("丁", false, Date.now() + 9e8));
  await A.page.evaluate(() => LS.set("lastEdit", String(Date.now())));
  await sync(A.page);
  assert.ok(await A.page.evaluate(() => Math.abs(skGot()["丁"]) <= Date.now() + 1000));
  await new Promise((ok) => setTimeout(ok, 1100));
  await B.page.evaluate(() => skKeep("丁", true));
  await sync(B.page);
  await sync(A.page);
  assert.equal(await known(A.page), "一丁大");
  assert.deepEqual([...A.errors, ...B.errors], []);
});

test("a sync asked for while one is running isn't dropped: what changed meanwhile is sent right after", async () => {
  const A = await signedIn("busy", {}, [], {});
  const B = await signedIn("busy", {}, [], {});
  /* A's sync has looked for changes and waits for the server when a part is done and the app asks for a sync again */
  const r = await A.page.evaluate(async () => {
    const real = window.fetch;
    let go;
    let reached;
    const held = new Promise((ok) => (go = ok));
    const asked = new Promise((ok) => (reached = ok));
    window.fetch = async (...a) => {
      reached();
      await held;
      return real(...a);
    };
    const first = cloudSync();
    await asked;
    ls.test = null;
    await new Promise((ok) => setTimeout(ok, 5));
    lsMark("b1.l01.t1");
    const more = [cloudSync(true), cloudSync(true), cloudSync()];
    window.fetch = real;
    go();
    return { first: await first, more: await Promise.all(more), busy: clBusy };
  });
  assert.equal(r.first.pushed, 0, "the running sync looked before the part was done");
  assert.deepEqual(r.more, Array(3).fill({ pushed: 1, pulled: 0 }), "one more sync, shared by everyone who asked");
  assert.equal(r.busy, false);
  await sync(B.page);
  assert.deepEqual((await own(B.page)).ok, ["b1.l01.t1"], "and it is on the other device");
  assert.deepEqual([...A.errors, ...B.errors], []);
});

test("a change made while a sync is running still counts as waiting to be sent", async () => {
  const A = await signedIn("busy-dirty", {}, [], {});
  const d = await A.page.evaluate(async () => {
    const real = window.fetch;
    let first = true;
    window.fetch = async (...a) => {
      if (first) {
        first = false;
        ls.test = null;
        await new Promise((ok) => setTimeout(ok, 5));
        lsMark("b1.l01.t1");
      }
      return real(...a);
    };
    await cloudSync();
    window.fetch = real;
    const during = clDirty();
    await cloudSync();
    return [during, clDirty()];
  });
  assert.deepEqual(d, [true, false]);
  assert.deepEqual(A.errors, []);
});

test("the card on Home: the latest choice wins, one made offline earlier doesn't; the photo is never sent", async () => {
  const photo = "data:image/jpeg;base64,QUJDREVG";
  const A = await signedIn("card", {}, [], { idCard: "easy", idName: "Before", idPhoto: photo });
  const B = await signedIn("card", {}, [], {});
  assert.equal((await own(B.page)).name, "Before", "chosen before choices had times: still synced");
  await B.context.setOffline(true);
  await B.page.evaluate(() => {
    pickSet("idName", "Offline first");
    pickSet("idStamp", "R28");
  });
  await A.page.waitForTimeout(20);
  await A.page.evaluate(() => {
    pickSet("idName", "Later");
    pickSet("idPic", "seal");
  });
  await sync(A.page);
  await B.context.setOffline(false);
  await sync(B.page);
  await sync(A.page);
  for (const x of [A, B]) {
    const o = await own(x.page);
    assert.deepEqual([o.card, o.name, o.pic, o.stamp], ["easy", "Later", "seal", "R28"]);
  }
  /* a name taken away again is a choice too */
  await B.page.evaluate(() => pickSet("idName", ""));
  await sync(B.page);
  await sync(A.page);
  assert.equal((await own(A.page)).name, "");
  assert.equal(await A.page.evaluate(() => LS.get("idPhoto", "")), photo, "the photo stays on its device");
  assert.equal(await B.page.evaluate(() => LS.get("idPhoto", "")), "");
  assert.doesNotMatch(J(["notes", "stamps", "cards", "days"].map((t) => api.rows(t))), /QUJDREVG|idPhoto/, "and never reaches the server");
  assert.deepEqual([await sync(A.page), await sync(B.page)], [{ pushed: 0, pulled: 0 }, { pushed: 0, pulled: 0 }]);
  assert.deepEqual([...A.errors, ...B.errors], []);
});

test("a card picture an older app doesn't know: it keeps its own and settles; once updated it gets the new one", async () => {
  const A = await signedIn("picture", {}, [], {});
  const B = await signedIn("picture", {}, [], {});
  await B.page.evaluate(() => {
    pickSet("idPic", "cat");
    // B is the app from before this picture
    window.giraffe = CARD_PICS.giraffe;
    delete CARD_PICS.giraffe;
  });
  await sync(B.page);
  await sync(A.page);
  await A.page.waitForTimeout(20);
  await A.page.evaluate(() => pickSet("idPic", "giraffe"));
  await sync(A.page);
  await sync(B.page);
  assert.equal((await own(B.page)).pic, "cat", "the one it can draw stays");
  assert.match(await B.page.evaluate(() => cardPicSVG("giraffe")), /^<svg/, "even asked for, it draws something");
  await sync(B.page);
  await sync(A.page);
  assert.equal((await own(A.page)).pic, "giraffe", "and doesn't win over the newer choice");
  await B.page.evaluate(() => { CARD_PICS.giraffe = window.giraffe; });
  await sync(B.page);
  assert.equal((await own(B.page)).pic, "giraffe", "after the update");
  assert.deepEqual([...A.errors, ...B.errors], []);
});

test("an earned card syncs with the stamps, and can be used on the other device", async () => {
  const A = await signedIn("earned", {}, [], {});
  const k = await A.page.evaluate(() => {
    const x = Object.keys(CARDS).find((c) => CARDS[c].need);
    award("card:" + x);
    pickSet("idCard", x);
    return x;
  });
  await sync(A.page);
  const B = await signedIn("earned", {}, [], {});
  assert.deepEqual(await B.page.evaluate((x) => [cardHas(x), cardNow()], k), [true, k]);
  assert.deepEqual([...A.errors, ...B.errors], []);
});

test("the stamp book's cover, earned and picked, is on the other device too; one it doesn't know is not taken", async () => {
  const A = await signedIn("cover", {}, [], {});
  await A.page.evaluate(() => {
    award("cover:orange");
    pickSet("bookCv", "orange");
  });
  await sync(A.page);
  const B = await signedIn("cover", {}, [], {});
  assert.deepEqual(await B.page.evaluate(() => [coverHas("orange"), coverHas("old"), coverNow()]), [true, false, "orange"]);
  assert.deepEqual(await B.page.evaluate(() => ["blue", "constructor", "x", 5].map((v) => pickOk("bookCv", v))), [true, false, false, false]);
  assert.deepEqual([await sync(A.page), await sync(B.page)], [{ pushed: 0, pulled: 0 }, { pushed: 0, pulled: 0 }]);
  assert.deepEqual([...A.errors, ...B.errors], []);
});

test("a ticket earned and picked is on the other device too", async () => {
  const A = await signedIn("ticket", {}, [], {});
  await A.page.evaluate(() => {
    award("ticket:qg");
    pickSet("lineTk", "qg");
  });
  await sync(A.page);
  const B = await signedIn("ticket", {}, [], {});
  assert.deepEqual(await B.page.evaluate(() => [ticketHas("qg"), ticketHas("al"), ticketNow()]), [true, false, "qg"]);
  assert.deepEqual([...A.errors, ...B.errors], []);
});

test("the accent colour is on the other device at once, Auto too; what isn't a colour is not taken", async () => {
  const A = await signedIn("accent", {}, [], {});
  await A.page.evaluate(() => pickSet("accent", "#14205c"));
  await sync(A.page);
  const B = await signedIn("accent", {}, [], {});
  const seen = () => B.page.evaluate(() => [accentNow(), document.documentElement.style.getPropertyValue("--ul-bt"), document.documentElement.hasAttribute("data-own"), !!localStorage.getItem("accV")]);
  assert.deepEqual(await seen(), ["#14205c", "#14205c", true, true]);
  assert.deepEqual(await B.page.evaluate(() => ["auto", "ink", "#A0B0C0", "#fff", "red", "#14205c;--x:1", 5].map((v) => pickOk("accent", v))), [true, true, false, false, false, false, false]);
  await A.page.evaluate(() => pickSet("accent", "auto"));
  await sync(A.page);
  await sync(B.page);
  assert.deepEqual(await seen(), ["auto", "", false, false]);
  assert.deepEqual([await sync(A.page), await sync(B.page)], [{ pushed: 0, pulled: 0 }, { pushed: 0, pulled: 0 }]);
  assert.deepEqual([...A.errors, ...B.errors], []);
});

test("the order and pins of Your lines are on the other device too, the newest of each", async () => {
  const A = await signedIn("lines", {}, [], {});
  await A.page.evaluate(() => {
    pickSet("lnOrd", '["ACICC_Book2","ACICC_Book1"]');
    pickSet("lnPins", '["ACICC_Book3"]');
  });
  await sync(A.page);
  const B = await signedIn("lines", {}, [], {});
  const seen = (x) => x.page.evaluate(() => ["lnOrd", "lnPins", "lnAuto"].map((k) => LS.get(k, "")));
  assert.deepEqual(await seen(B), ['["ACICC_Book2","ACICC_Book1"]', '["ACICC_Book3"]', ""]);
  await B.page.evaluate(() => pickSet("lnPins", "[]"));
  await A.page.waitForTimeout(20);
  await A.page.evaluate(() => pickSet("lnAuto", "0"));
  await sync(B.page);
  await sync(A.page);
  await sync(B.page);
  for (const x of [A, B]) {
    assert.deepEqual(await seen(x), ['["ACICC_Book2","ACICC_Book1"]', "[]", "0"]);
  }
  assert.deepEqual([await sync(A.page), await sync(B.page)], [{ pushed: 0, pulled: 0 }, { pushed: 0, pulled: 0 }]);
  assert.deepEqual([...A.errors, ...B.errors], []);
});

test("the tone colours are on the other device at once; what isn't five colours or a set is not taken", async () => {
  const A = await signedIn("tones", {}, [], {});
  await A.page.evaluate(() => pickSet("tones", "sea"));
  await sync(A.page);
  const B = await signedIn("tones", {}, [], {});
  const seen = () => B.page.evaluate(() => [tonesNow(), document.documentElement.style.getPropertyValue("--vl-1")]);
  assert.deepEqual(await seen(), ["sea", "#00667a"]);
  const five = "#3b41c9,#637500,#783400,#a51d8e,#736e64";
  assert.deepEqual(await B.page.evaluate((f) => ["ink", "acc", f, f + ",#000000", f.slice(8), "red", "#3b41c9;--x:1", 5].map((v) => pickOk("tones", v)), five), [true, true, true, false, false, false, false, false]);
  await A.page.evaluate(() => pickSet("tones", "ink"));
  await sync(A.page);
  await sync(B.page);
  assert.deepEqual(await seen(), ["ink", ""]);
  assert.deepEqual([...A.errors, ...B.errors], []);
});

test("the stamp book's signature syncs, and a cleared one is cleared on the other device too", async () => {
  const A = await signedIn("signature", {}, [], {});
  const sig = "M100,120l20,-40l20,60l20,-50M80,160l300,0";
  await A.page.evaluate((v) => pickSet("bookSig", v), sig);
  await sync(A.page);
  const B = await signedIn("signature", {}, [], {});
  assert.equal(await B.page.evaluate(() => sigNow()), sig);
  assert.deepEqual(await B.page.evaluate(() => ["", "M1,2l3,-4", 'M1,1"/><script>', "M1,2 l3,4", "x".repeat(10)].map((v) => pickOk("bookSig", v))), [true, true, false, false, false]);
  /* a device whose app didn't know signatures yet skipped it: once updated it gets it, with nothing new on the server */
  await B.page.evaluate(() => { localStorage.removeItem("bookSig"); LS.set("pickT", "{}"); LS.set("clDecks", LS.get("clDecks", "").replace(",bookSig", "")); });
  await sync(B.page);
  assert.equal(await B.page.evaluate(() => sigNow()), sig, "after the update");
  /* a damaged one is neither shown nor sent; the next sync brings the good one back, and the other device keeps its own */
  await B.page.evaluate(() => LS.set("bookSig", "M1,2l9999,1"));
  assert.deepEqual(await B.page.evaluate(() => [sigNow(), picksGot().bookSig ?? null]), ["", null]);
  await sync(B.page);
  await sync(A.page);
  assert.equal(await B.page.evaluate(() => sigNow()), sig, "repaired");
  assert.equal(await A.page.evaluate(() => sigNow()), sig);
  /* a backup: a damaged or oversized one is left out, a newer good one is taken */
  const restore = (v) => B.page.evaluate(async (v) => { const o = await buildExport(); o.picks.bookSig = [v, Date.now()]; await importProgress(o); return sigNow(); }, v);
  assert.equal(await restore("M1,1" + "l1,1".repeat(1000)), sig, "too long");
  assert.equal(await restore('M1,1"/><script>'), sig);
  assert.equal(await restore("M5,5l0,0"), "M5,5l0,0");
  await B.page.evaluate(() => pickSet("bookSig", ""));
  await sync(B.page);
  await sync(A.page);
  assert.equal(await A.page.evaluate(() => sigNow()), "", "signed again or cleared: the latest wins");
  assert.deepEqual([...A.errors, ...B.errors], []);
});

test("a device whose clock is a day ahead doesn't win the card, and settles", async () => {
  const A = await signedIn("card-clock", {}, [], {});
  const B = await openApp(app, { cloud: { api: api.url, googleClientId: api.clientId } });
  await B.context.addInitScript(() => {
    const real = Date.now;
    Date.now = () => real() + 86400000;
  });
  await seed(B.page, { cards, prog: {}, logs: [] });
  await B.page.evaluate(() => pickSet("idName", "Tomorrow"));
  await B.page.evaluate((c) => onGoogle({ credential: c }), await api.googleToken("card-clock"));
  await sync(A.page);
  assert.equal((await own(A.page)).name, "Tomorrow");
  await A.page.waitForTimeout(20);
  await A.page.evaluate(() => pickSet("idName", "Today"));
  await sync(A.page);
  await sync(B.page);
  assert.equal((await own(B.page)).name, "Today");
  assert.deepEqual([await sync(A.page), await sync(B.page)], [{ pushed: 0, pulled: 0 }, { pushed: 0, pulled: 0 }]);
  assert.deepEqual([...A.errors, ...B.errors], []);
});

test("signed out, lessons and picks stay on the device; Delete account removes them from the server", async () => {
  const A = await signedIn("lessons-gone", {}, [], { lsOk: J({ "b1.l01.t1": 1 }), idName: "Deleted" });
  const mine = () => api.rows("notes").filter((x) => x.text === "Deleted").length;
  assert.equal(mine(), 1);
  await A.page.evaluate(() => api("DELETE", "/me"));
  assert.equal(mine(), 0);
  await A.page.evaluate(() => {
    clForget();
    lsMark("b1.l01.v1");
    pickSet("idName", "Alone");
  });
  await sync(A.page);
  const o = await own(A.page);
  assert.deepEqual([o.ok, o.name], [["b1.l01.t1", "b1.l01.v1"], "Alone"]);
  assert.deepEqual(A.errors, []);
});

/** holds the server's answers to a sync until window.go(); window.held ends when one is waiting */
const slowSync = (page) => page.evaluate(() => {
  const real = window.fetch;
  const gate = new Promise((r) => {
    window.go = r;
  });
  window.held = new Promise((r) => {
    window.fetch = async (u, o) => {
      const a = await real(u, o);
      if (/\/sync/.test(String(u && u.url || u))) {
        r();
        await gate;
      }
      return a;
    };
  });
});

test("Delete account while a sync runs: the account signed in to next gets everything", async () => {
  const A = await device("deleted", { m: { h: { 0: R(T0, 1) } } }, []);
  await sync(A.page);
  await A.page.evaluate(async (r) => {
    const p = await dbGet("prog", "d1");
    p.m.h[1] = r;
    await dbPut("prog", p);
  }, R(T0 + 1000, 2));
  await slowSync(A.page);
  await A.page.evaluate(async () => {
    void cloudSync(true);
    await window.held;
    const out = $("acdel").onclick();
    await new Promise((r) => setTimeout(r, 100));
    $("dlgo").click();
    setTimeout(window.go, 700);
    await out;
    await new Promise((r) => setTimeout(r, 500));
  });
  assert.equal(await A.page.evaluate(() => clSignedIn()), false);
  await A.page.evaluate((c) => onGoogle({ credential: c }), await api.googleToken("after-deleted"));
  const next = await device("after-deleted", {}, []);
  assert.ok(await card(next.page, 0) && await card(next.page, 1), "both cards");
  assert.ok(await card(A.page, 1), "and they stay on this device");
  assert.deepEqual([...A.errors, ...next.errors], []);
});
