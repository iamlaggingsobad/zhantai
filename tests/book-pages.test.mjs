/* Book pages (src/book-pages.ts): the scanned lessons, only for accounts the admin allowed. The real server code answers;
   the pages are made here (a number on white), never the books' own. */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { serveApp, openApp, closeBrowser, fixture, seed, PHONE } from "./helpers/app.mjs";
import { startApi } from "./helpers/api.mjs";
import { localBooks } from "../scripts/serve.mjs";

let app, api, cards;
before(async () => {
  app = await serveApp();
  api = await startApi(app.url);
  cards = await fixture("cards.json");
  const { page, context } = await openApp(app);
  const draw = (vol, n) => page.evaluate(([vol, n]) => {
    const c = document.createElement("canvas");
    c.width = 700;
    c.height = 990;
    const x = c.getContext("2d");
    x.fillStyle = "#fff";
    x.fillRect(0, 0, 700, 990);
    x.fillStyle = "#000";
    x.font = "80px sans-serif";
    x.fillText(vol + " " + n, 200, 500);
    return c.toDataURL("image/png").split(",")[1];
  }, [vol, n]);
  // textbook: contents, lesson 1 (pages 2-9), lesson 2 (10-12); workbook: lesson 1 (1-2), lesson 2 (3-4)
  const vols = {
    b1t: { pages: 12, sections: [{ zh: "目次", en: "Contents", from: 1, to: 1 }, { n: 1, from: 2, to: 9 }, { n: 2, from: 10, to: 12 }] },
    b1w: { pages: 4, sections: [{ n: 1, from: 1, to: 2 }, { n: 2, from: 3, to: 4 }] },
  };
  for (const [vol, v] of Object.entries(vols)) {
    for (let n = 1; n <= v.pages; n++) {
      api.execBooks("INSERT INTO page_parts VALUES (?, 0, ?)", `${vol}/${String(n).padStart(3, "0")}`, await draw(vol, n));
    }
    api.execBooks("INSERT INTO volumes VALUES (?, 'aaa', ?)", vol, JSON.stringify(v));
  }
  await context.close();
});
after(async () => {
  await closeBrowser();
  await api.close();
  await app.close();
});

async function signedIn(sub, allow, opts = {}) {
  const o = await openApp(app, { cloud: { api: api.url, googleClientId: api.clientId }, ...opts });
  await seed(o.page, { cards });
  const token = await api.googleToken(sub);
  if (allow) {
    await o.page.evaluate((c) => onGoogle({ credential: c }), token);
    api.exec("UPDATE users SET books_at = 1 WHERE email = ?", sub + "@example.com");
    await o.page.evaluate(() => { bpTried = ""; return bpSync(); });
  } else {
    await o.page.evaluate((c) => onGoogle({ credential: c }).then(() => bpSync()), token);
  }
  await o.page.evaluate(() => openDeck("d1"));
  return o;
}
const count = (page) => page.innerText("#bpn");
const shown = (page) => page.waitForFunction(() => {
  const i = document.querySelector(`#bps [data-k="${bp.at}"] img`);
  return i && i.complete && i.naturalWidth > 0;
});
const cached = (page) => page.evaluate(async () => (await caches.has("zt-books")) ? (await (await caches.open("zt-books")).keys()).length : 0);

test("signed out, or not allowed: no Book pages button, and the pages can't be opened", async () => {
  const o = await signedIn("stranger", false, { device: PHONE });
  assert.equal(await o.page.isVisible("#bpgo"), false);
  await o.page.evaluate(() => openPages("B1L01"));
  assert.equal(await o.page.isVisible("#bp"), false);
  assert.deepEqual(o.errors, []);
  await o.context.close();
});

test("access given while the app is open shows without a restart; an open lesson isn't changed under its reader", async () => {
  const { page, context, errors } = await signedIn("later", false, { device: PHONE });
  await page.evaluate(() => home());
  /* back to the app after a while: a sync, and the list with it */
  const back = () => page.evaluate(async () => {
    bpAt = Math.min(bpAt, Date.now() - 61e3);
    LS.set("clLast", "0");
    document.dispatchEvent(new Event("visibilitychange"));
    await clRun;
    await new Promise((ok) => setTimeout(ok, 300));
  });
  await back();
  assert.equal(await page.evaluate(() => bpHas("B1L01")), false);
  api.exec("UPDATE users SET books_at = 1 WHERE email = 'later@example.com'");
  let n = 0;
  page.on("request", (r) => /\/books$/.test(r.url()) && n++);
  await page.evaluate(() => bpSync());
  assert.equal(n, 0, "not asked again within a minute");
  await back();
  assert.equal(n, 1);
  assert.equal(await page.evaluate(() => bpHas("B1L01")), true, "open without a restart");
  await page.evaluate(() => openDeck("d1"));
  assert.equal(await page.isVisible("#bpgo"), true, "Book pages on the line page");

  api.exec("UPDATE users SET books_at = NULL WHERE email = 'later@example.com'");
  await page.click("#bpgo");
  await back();
  assert.equal(await page.evaluate(() => bpHas("B1L01")), true, "taken back only once the pages are shut");
  await page.click("#bpb");
  await back();
  assert.equal(await page.evaluate(() => bpHas("B1L01")), false);
  assert.deepEqual(errors, []);
  await context.close();
});

test("allowed: the lesson opens on its first page; next, swipe, workbook, lesson list, and back", async () => {
  const { page, context, errors } = await signedIn("reader", true, { device: PHONE });
  await page.click("#bpgo");
  assert.equal(await count(page), "1 / 11");
  await shown(page);
  assert.equal(await page.isVisible("#tabs"), false, "the page has the whole screen");
  assert.equal(await page.isDisabled("#bpp"), false, "the contents are before it");
  await page.click("#bpx");
  assert.equal(await count(page), "2 / 11");
  await page.evaluate(() => $("bps").scrollTo({ left: $("bps").clientWidth * 5, behavior: "instant" }));
  await page.waitForFunction(() => $("bpn").textContent === "5 / 11");
  await shown(page);
  assert.ok((await page.locator("#bps img").count()) <= 5, "only the pages nearby are decoded");

  await page.click("#bpw");
  assert.equal(await count(page), "1 / 4", "the workbook's same lesson");
  await page.selectOption("#bpl", { label: "Lesson 2 · 我的家人" });
  assert.equal(await count(page), "3 / 4");
  await page.click("#bpt");
  assert.equal(await count(page), "9 / 11", "the textbook follows to lesson 2");
  await page.selectOption("#bpl", { index: 1 });
  assert.equal(await count(page), "5 / 11", "back at the page last read");

  await page.evaluate(() => appBack());
  assert.equal(await page.isVisible("#dk"), true, "back on the line page");
  assert.deepEqual(errors, []);
  await context.close();
});

test("zoom: buttons, limits, and the next page opens whole-page again only with zoom out", async () => {
  const { page, context, errors } = await signedIn("zoomer", true, { device: "desktop" });
  await page.click("#bpgo");
  await shown(page);
  const w = () => page.evaluate(() => document.querySelector(`#bps [data-k="${bp.at}"] img`).getBoundingClientRect().width);
  const w1 = await w();
  assert.ok(await page.evaluate(() => { const i = $("bps").children[bpSl()].querySelector("img").getBoundingClientRect(); const b = $("bps").getBoundingClientRect(); return i.top >= b.top - 1 && i.bottom <= b.bottom + 1; }), "a whole page fits on a computer");
  assert.equal(await page.isDisabled("#bpzo"), true);
  await page.click("#bpzi");
  await page.click("#bpzi");
  assert.ok(Math.abs((await w()) / w1 - 2) < 0.02, "twice as large");
  assert.ok(await page.evaluate(() => { const d = $("bps").children[bpSl()]; return d.scrollTop > 0; }), "zooms on the middle");
  await page.click("#bpzi");
  assert.equal(await page.isDisabled("#bpzi"), true, "3x at most");
  for (let i = 0; i < 3; i++) await page.click("#bpzo");
  assert.ok(Math.abs((await w()) - w1) < 1);
  await page.keyboard.press("ArrowRight");
  assert.equal(await count(page), "2–3 / 11");
  await page.keyboard.press("Escape");
  assert.equal(await page.isVisible("#dk"), true);
  assert.deepEqual(errors, []);
  await context.close();
});

test("a wide screen shows two pages as printed: odd numbers on the right; one page by choice, and on a narrow window", async () => {
  const { page, context, errors } = await signedIn("spread", true, { device: "desktop" });
  await page.click("#bpgo");
  await shown(page);
  const views = () => page.evaluate(() => bp.slides.map((p) => p.join()).join(" "));
  assert.equal(await views(), "-1,1 -1,2 3,4 5,6 7,8 9,10 11,12", "printed page 1 is a right-hand page; the next lesson goes on beside this one's end");
  await page.click("#bpx");
  assert.equal(await count(page), "2–3 / 11");
  await page.waitForFunction(() => [3, 4].every((k) => bpCell(k).querySelector("img")?.naturalWidth));
  await page.waitForFunction(() => $("bps").scrollLeft === 2 * $("bps").clientWidth);
  const at = await page.evaluate(() => [3, 4].map((k) => bpCell(k).getBoundingClientRect().toJSON()));
  assert.ok(at[0].left >= 0 && at[0].right <= at[1].left && at[1].right <= 1280 && at[0].top === at[1].top, "side by side on the screen");
  assert.ok((await page.locator("#bps img").count()) <= 6, "only the pages nearby are decoded");
  await page.click("#bp2");
  assert.equal(await count(page), "2 / 11");
  await page.click("#bpx");
  /* the page has slid into place, and its number has settled */
  await page.waitForFunction(() => $("bps").scrollLeft === 3 * $("bps").clientWidth && $("bpn").textContent === "3 / 11");
  await page.keyboard.press("2");
  assert.equal(await count(page), "2–3 / 11", "the spread the page is in");
  await page.setViewportSize({ width: 800, height: 900 });
  await page.waitForFunction(() => $("bpn").textContent === "3 / 11");
  assert.equal(await page.isVisible("#bp2"), false);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.waitForFunction(() => $("bpn").textContent === "2–3 / 11");
  await page.selectOption("#bpl", { index: 0 });
  assert.equal(await count(page), "Cover");
  assert.equal(await page.isDisabled("#bpp"), true, "the start of the book");
  assert.deepEqual(errors, []);
  await context.close();
});

test("fit width, go to a printed page number in another lesson, and the keyboard", async () => {
  const { page, context, errors } = await signedIn("keys", true, { device: "desktop" });
  await page.click("#bpgo");
  await shown(page);
  const w = () => page.evaluate(() => bpCell(bp.at).getBoundingClientRect().width);
  await page.click("#bpfw");
  assert.ok(Math.abs(await w() * 2 - 1262) < 4, "the two pages fill the window: " + await w());
  await page.keyboard.press("ArrowRight");
  assert.ok(Math.abs(await w() * 2 - 1262) < 4, "kept on the next page");
  await page.keyboard.press("PageDown");
  await page.waitForFunction(() => $("bps").children[bpSl()].scrollTop > 50);
  assert.equal(await count(page), "2–3 / 11", "down the page first");
  await page.keyboard.press("0");
  assert.equal(await page.getAttribute("#bpfw", "aria-pressed"), "false");
  await page.keyboard.press("PageDown");
  assert.equal(await count(page), "4–5 / 11", "a page that fits: the next one");
  await page.keyboard.press("End");
  assert.equal(await count(page), "8–9 / 11", "the lesson's last page");
  await page.keyboard.press("Home");
  assert.equal(await count(page), "1 / 11");
  await page.keyboard.press("g");
  await page.waitForSelector("#dlgi", { state: "visible" });
  assert.equal(await page.inputValue("#dlgi"), "1");
  await page.fill("#dlgi", "10");
  await page.click("#dlgo");
  await page.waitForFunction(() => $("bpn").textContent === "10–11 / 11");
  assert.equal(await page.locator("#bpl option:checked").innerText(), "Lesson 2 · 我的家人");
  await page.click("#bpn");
  await page.waitForSelector("#dlgi", { state: "visible" });
  await page.fill("#dlgi", "99");
  await page.click("#dlgo");
  await page.waitForFunction(() => /no page 99/.test($("toast").textContent));
  assert.equal(await count(page), "10–11 / 11");
  assert.deepEqual(errors, []);
  await context.close();
});

test("the magnifier shows the spot under the pointer larger; Escape puts it down before it closes the book", async () => {
  const { page, context, errors } = await signedIn("lens", true, { device: "desktop" });
  await page.click("#bpgo");
  await shown(page);
  await page.click("#bplb");
  const r = await page.evaluate(() => bpCell(bp.at).getBoundingClientRect().toJSON());
  const [x, y] = [Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2)];
  await page.mouse.move(x, y);
  assert.equal(await page.isVisible("#bpz"), true);
  const z = await page.evaluate(() => {
    const s = $("bpz").style;
    const b = $("bpz").getBoundingClientRect();
    return { size: parseFloat(s.backgroundSize), pos: s.backgroundPosition.split(" ").map(parseFloat), w: $("bpz").clientWidth, h: $("bpz").clientHeight, mid: [b.left + b.width / 2, b.top + b.height / 2] };
  });
  const k = z.size / r.width;
  assert.ok(k >= 1.5, "larger: " + k);
  assert.ok(Math.abs(z.w / 2 - z.pos[0] - (x - r.left) * k) < 2 && Math.abs(z.h / 2 - z.pos[1] - (y - r.top) * k) < 2, "the same spot is in its middle");
  assert.ok(Math.abs(z.mid[0] - x) < 3 && Math.abs(z.mid[1] - y) < 3);
  await page.mouse.move(5, y);
  assert.equal(await page.isVisible("#bpz"), false, "off the page: away");
  await page.keyboard.press("Escape");
  assert.equal(await page.getAttribute("#bplb", "aria-pressed"), "false");
  assert.equal(await page.isVisible("#bp"), true);
  await page.keyboard.press("Escape");
  assert.equal(await page.isVisible("#bp"), false);
  assert.deepEqual(errors, []);
  await context.close();
});

test("a phone keeps one page and only the tools that fit", async () => {
  const { page, context, errors } = await signedIn("small", true, { device: PHONE });
  await page.setViewportSize({ width: 360, height: 740 });
  await page.click("#bpgo");
  await shown(page);
  assert.equal(await count(page), "1 / 11");
  assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll(".bp-f button")].filter((b) => b.offsetWidth).map((b) => b.id)), ["bpzo", "bpzi", "bph", "bpp", "bpn", "bpx"]);
  assert.ok(await page.evaluate(() => [...document.querySelectorAll(".bp-f button")].every((b) => !b.offsetWidth || (b.offsetWidth >= 44 && b.getBoundingClientRect().left >= 0 && b.getBoundingClientRect().right <= innerWidth))), "all on the screen, 44 px or more");
  assert.deepEqual(errors, []);
  await context.close();
});

test("an opened lesson works offline; one never opened says so; signing out removes the pages", async () => {
  const { page, context, errors } = await signedIn("offline", true, { device: PHONE });
  await page.click("#bpgo");
  await page.waitForFunction(() => bp.got.size === 10 && !bp.busy);
  assert.equal(await cached(page), 10, "the lesson, and the pages beside it");
  await page.evaluate(() => appBack());
  await context.setOffline(true);
  await page.click("#bpgo");
  await shown(page);
  await page.selectOption("#bpl", { index: 2 });
  await page.waitForFunction(() => /offline/.test($("bps").textContent));
  await context.setOffline(false);
  await page.locator("#bps button").first().click();
  await shown(page);
  await page.evaluate(() => appBack());

  // the scans were made again: the old copies go, the new ones are fetched
  api.execBooks("UPDATE volumes SET rev = 'bbb' WHERE vol = 'b1t'");
  await page.evaluate(() => { bpTried = ""; return bpSync(); });
  assert.equal(await cached(page), 0);
  await page.click("#bpgo");
  await page.waitForFunction(() => bp.got.size === 10 && !bp.busy);
  await page.evaluate(() => appBack());

  // taken off the list by the admin: nothing left on the device
  api.exec("UPDATE users SET books_at = NULL WHERE email = 'offline@example.com'");
  await page.evaluate(() => { bpTried = ""; return bpSync(); });
  assert.equal(await cached(page), 0);
  assert.equal(await page.isVisible("#bpgo"), false);
  assert.deepEqual(errors.filter((e) => !/ERR_INTERNET_DISCONNECTED|offline/i.test(e)), []);
  await context.close();
});

test("a station on Trip opens its lesson's pages and comes back to the map", async () => {
  const { page, context, errors } = await signedIn("tripper", true, { device: PHONE });
  await page.evaluate(() => trip());
  await page.waitForTimeout(400);
  await page.evaluate(() => openStation("hongshulin"));
  // a press the moment the panel is drawn counts as the second of a double click
  await page.waitForTimeout(400);
  await page.click("#tpan .tps-mo");
  await page.click('#tpan .tps-mn [data-do="pages"]');
  assert.equal(await page.locator("#bpl option:checked").innerText(), "Lesson 2 · 我的家人");
  await shown(page);
  await page.click("#bpb");
  assert.equal(await page.isVisible("#tpan .tps-tk"), true);
  assert.deepEqual(errors, []);
  await context.close();
});

test("an invite link: asks to sign in, then opens the books, and works once", async () => {
  const hash = async (c) => Buffer.from(await crypto.subtle.digest("SHA-256", new TextEncoder().encode("zhantai-books:" + c))).toString("hex");
  const code = "invite-code-for-a-friend";
  api.exec("INSERT INTO book_invites (hash, made_at, expires_at) VALUES (?, 1, ?)", await hash(code), Date.now() + 1e9);
  const visit = async (sub) => {
    const o = await openApp(app, { cloud: { api: api.url, googleClientId: api.clientId }, device: PHONE });
    await seed(o.page, { cards });
    await o.page.goto(app.url + "?i=1#books=" + code);
    await o.page.click("#dlgo");
    await o.page.waitForSelector("#set", { state: "visible" });
    assert.equal(await o.page.evaluate(() => location.hash), "", "the code leaves the address");
    await o.page.evaluate((c) => onGoogle({ credential: c }), await api.googleToken(sub));
    await o.page.waitForFunction(() => !localStorage.getItem("bpInv"));
    return o;
  };
  const a = await visit("invited");
  await a.page.waitForFunction(() => bpHas("B1L01"));
  assert.deepEqual(a.errors, []);
  await a.context.close();
  const b = await visit("latecomer");
  assert.match(await b.page.innerText("#toast"), /already used or has expired/);
  assert.equal(await b.page.evaluate(() => bpHas("B1L01")), false);
  await b.context.close();
});

test("Request full access: signed out signs in first, then the form; offline says so; a request alone opens nothing; approved opens the books", async () => {
  const o = await openApp(app, { cloud: { api: api.url, googleClientId: api.clientId }, device: PHONE });
  const { page, context, errors } = o;
  await seed(page, { cards });
  await page.evaluate(() => reqOpen());
  await page.waitForSelector("#sp-sync:not(.hid)");
  assert.equal(await page.evaluate(() => localStorage.getItem("reqGo")), "1");
  await page.evaluate((c) => onGoogle({ credential: c }), await api.googleToken("asker"));
  await page.waitForSelector("#sp-req:not(.hid)", { timeout: 8000 });
  assert.doesNotMatch(await page.innerText("#sp-req"), /Contemporary|課本|作業本/, "the books aren't named");
  await context.setOffline(true);
  await page.fill("#rqn", "Asker");
  await page.click("#rqgo");
  assert.match(await page.innerText("#rqst"), /offline/);
  await context.setOffline(false);
  await page.fill("#rqm", "A classmate");
  await page.click("#rqgo");
  await page.waitForSelector("#rqdone:not(.hid)");
  assert.match(await page.innerText("#rqdt"), /Request sent/);
  assert.equal(await page.isVisible("#rqf"), false, "no second request from here");
  assert.equal(await page.evaluate(() => bpHas("B1L01")), false, "a request alone opens nothing");
  api.exec("UPDATE users SET books_at = ? WHERE id = (SELECT user_id FROM access_requests WHERE name = 'Asker')", Date.now());
  api.exec("UPDATE access_requests SET status = 'approved', decided_at = ? WHERE name = 'Asker'", Date.now());
  await page.evaluate(() => cloudSync());
  await page.waitForFunction(() => bpHas("B1L01"), null, { timeout: 8000 });
  assert.equal(await page.evaluate(() => localStorage.getItem("reqSt")), "approved");
  // access taken back since: the page asks the server, so it offers the form again instead of saying Approved
  api.exec("UPDATE users SET books_at = NULL WHERE id = (SELECT user_id FROM access_requests WHERE name = 'Asker')");
  await page.evaluate(() => {
    closeSettings();
    localStorage.setItem("books", "{}");
    reqOpen();
  });
  await page.waitForSelector("#rqf:not(.hid)", { timeout: 8000 });
  assert.equal(await page.evaluate(() => localStorage.getItem("reqSt")), "none");
  assert.deepEqual(errors, []);
  await context.close();
});

test("the sandbox on this PC has the books without an account; the app outside it doesn't", async () => {
  const dir = await mkdtemp(join(tmpdir(), "zt-books-"));
  await mkdir(join(dir, "pages", "b1t"), { recursive: true });
  await writeFile(join(dir, "books.json"), JSON.stringify({ v: 1, vols: { b1t: { pages: 1, sections: [{ n: 1, from: 1, to: 1 }] } } }));
  await writeFile(join(dir, "pages", "b1t", "001.webp"), Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64"));
  const pc = await serveApp((u, res) => localBooks(u, res, dir));
  const plain = await openApp(pc);
  await seed(plain.page, { cards });
  await plain.page.evaluate(() => bpSync());
  assert.equal(await plain.page.evaluate(() => bpHas("B1L01")), false);
  const { page, errors, context } = await openApp(pc);
  await seed(page, { cards, local: { sbxT: "1" } });
  await page.waitForFunction(() => bpHas("B1L01"));
  await page.evaluate(() => openDeck("d1"));
  await page.click("#bpgo");
  await shown(page);
  assert.deepEqual(errors, []);
  await context.close();
  await plain.context.close();
  await pc.close();
  await rm(dir, { recursive: true });
});

test("the sandbox on Next asks with the device's unlock token, not with an account", async () => {
  const asked = [];
  const o = await openApp(app, { at: "https://next.zhantai-app.pages.dev/", cloud: { api: "https://next-learntw-api.iamlaggingsobad.workers.dev", googleClientId: "x" }, fake: (route, url) => {
    if (!url.startsWith("https://next-learntw-api.iamlaggingsobad.workers.dev/books")) return false;
    asked.push(route.request().headers().authorization);
    void route.fulfill({ json: { vols: { b1t: { rev: "a", pages: 1, sections: [{ n: 1, from: 1, to: 1 }] } } }, headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "Authorization" } });
    return true;
  } });
  await o.page.addInitScript(() => (crypto.subtle.verify = async () => true));
  const key = "eyJoIjoibmV4dC56aGFudGFpLWFwcC5wYWdlcy5kZXYiLCJleHAiOjk5OTk5OTk5OTk5OTl9." + "A".repeat(86);
  await seed(o.page, { cards, local: { sbxT: "1", sbxKey: key } });
  await o.page.waitForFunction(() => bpHas("B1L01"));
  assert.ok(asked.includes("Sandbox " + key), String(asked));
  await o.context.close();
});

test("the page turn: a page turns like paper over the pages and gets out of the way; a swipe turns it; off in Settings or with Reduce motion", async () => {
  const { page, context, errors } = await signedIn("turner", true, { device: PHONE });
  await page.click("#bpgo");
  await shown(page);
  const tap = (id) => page.evaluate((id) => {
    $(id).click();
    return [!bpTnBox.hidden, bpTnBox.querySelectorAll(".pt-fo").length];
  }, id);
  const gone = () => page.waitForFunction(() => bpTnBox.hidden && !bpTnBox.querySelector(".pt-fo"));
  assert.equal(await page.isVisible(".bp-tn"), false);
  assert.deepEqual(await tap("bpx"), [true, 1], "the paper folds over the pages");
  assert.equal(await count(page), "2 / 11", "the number changes at once");
  await gone();
  assert.equal(await page.evaluate(() => $("bps").scrollLeft), await page.evaluate(() => 2 * $("bps").clientWidth), "the page under it is already there");
  // back while it turns: the same leaf goes back
  await page.evaluate(() => {
    $("bpx").click();
    $("bpp").click();
  });
  assert.equal(await count(page), "2 / 11");
  await gone();

  // a swipe turns the page; up and down doesn't
  const swipe = (dx, dy = 0) => page.evaluate(([dx, dy]) => {
    const r = $("bps").getBoundingClientRect();
    const at = (type, x, y) => $("bps").dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 7, isPrimary: true, pointerType: "touch", clientX: x, clientY: y }));
    at("pointerdown", r.left + r.width / 2, r.top + 200);
    at("pointerup", r.left + r.width / 2 + dx, r.top + 200 + dy);
  }, [dx, dy]);
  await swipe(-150);
  assert.equal(await count(page), "3 / 11");
  await gone();
  await swipe(20, 200);
  assert.equal(await count(page), "3 / 11", "scrolling down isn't a turn");
  await swipe(150);
  assert.equal(await count(page), "2 / 11");
  await gone();

  // with the marker in hand a drag marks; it doesn't turn (tests/marks.test.mjs)
  await page.click("#bph");
  await swipe(-150);
  assert.equal(await count(page), "2 / 11");
  await page.click("#bph");
  // zoomed, the page slides as it is panned
  await page.click("#bpzi");
  assert.deepEqual(await tap("bpx"), [false, 0]);
  await page.click("#bpzo");

  await page.evaluate(() => openSettings());
  assert.equal(await page.isVisible("#bpflr"), true, "Settings has the switch where the books can be read");
  await page.click("#bpflr");
  assert.equal(await page.evaluate(() => localStorage.getItem("bpFlip")), "0");
  await page.evaluate(() => closeSettings());
  assert.deepEqual(await tap("bpx"), [false, 0], "off: the page slides as before");
  assert.equal(await page.evaluate(() => $("bps").classList.contains("flip")), false);
  await page.evaluate(() => {
    localStorage.removeItem("bpFlip");
    localStorage.setItem("motion", "less");
    paintMotion();
  });
  assert.deepEqual(await tap("bpp"), [false, 0], "Reduce motion: the page just changes");
  assert.deepEqual(errors, []);
  await context.close();
});

test("the zoom in percent: shown, typed, and kept between 100 and 300; its keys don't turn pages", async () => {
  const { page, context, errors } = await signedIn("zoomer", true, { device: PHONE });
  await page.setViewportSize({ width: 360, height: 740 });
  await page.click("#bpgo");
  await shown(page);
  assert.equal(await page.inputValue("#bpzv"), "100%");
  await page.click("#bpzi");
  assert.equal(await page.inputValue("#bpzv"), "150%");
  const type = async (t) => {
    await page.fill("#bpzv", t);
    await page.press("#bpzv", "Enter");
    return [await page.evaluate(() => bp.zoom), await page.inputValue("#bpzv")];
  };
  assert.deepEqual(await type("175"), [1.75, "175%"]);
  assert.deepEqual(await type("900"), [3, "300%"]);
  assert.deepEqual(await type("20"), [1, "100%"]);
  assert.deepEqual(await type("abc"), [1, "100%"]);
  await page.fill("#bpzv", "220");
  await page.locator("#bpzv").blur();
  assert.equal(await page.evaluate(() => bp.zoom), 2.2, "leaving the box applies it too");
  await page.focus("#bpzv");
  await page.keyboard.press("2");
  await page.keyboard.press("Escape");
  assert.equal(await page.isVisible("#bp"), true, "Escape leaves the box, not the book");
  assert.equal(await count(page), "1 / 11");
  const fits = await page.evaluate(() => [...document.querySelector(".bp-f").children].every((e) => e.getBoundingClientRect().right <= innerWidth));
  assert.ok(fits, "the whole footer fits a narrow phone");
  assert.deepEqual(errors, []);
  await context.close();
});

test("a page on its own, two pages wide, stands in the middle, also after turning there and back", async () => {
  const { page, context, errors } = await signedIn("centred", true, { viewport: { width: 1440, height: 900 } });
  await page.click("#bpgo");
  await shown(page);
  const off = () => page.evaluate(() => {
    const r = [...$("bps").children[bpSl()].querySelectorAll("[data-k]")].map((c) => c.getBoundingClientRect());
    return r.length === 1 ? Math.abs((r[0].left + r[0].right) / 2 - innerWidth / 2) : -1;
  });
  assert.ok(await off() >= 0 && await off() < 2);
  await page.click("#bpx");
  await page.waitForSelector(".bp-tn", { state: "hidden" });
  await page.click("#bpp");
  await page.waitForSelector(".bp-tn", { state: "hidden" });
  assert.ok(await off() >= 0 && await off() < 2);
  assert.equal(await page.evaluate(() => $("bps").classList.contains("slides")), false);
  assert.deepEqual(errors, []);
  await context.close();
});

test("the book reads straight through: past a lesson's last page is the next lesson, and back again, up to the cover and the last page", async () => {
  const { page, context, errors } = await signedIn("through", true, { device: PHONE });
  await page.evaluate(() => openPages("B1L01", { kind: "t", page: 9 }));
  await shown(page);
  const now = () => page.evaluate(() => [$("bpn").textContent, $("bpl").selectedOptions[0].textContent.split(" · ")[0]]);
  assert.deepEqual(await now(), ["8 / 11", "Lesson 1"]);
  /* what stands on the pages next to it, before they are turned to */
  await page.waitForFunction(() => [8, 10].every((k) => bpCell(k).querySelector("img")?.complete));
  await page.click("#bpx");
  assert.equal(await page.evaluate(() => /Loading/.test($("bps").children[bpSl()].textContent)), false, "no wait at the seam");
  assert.deepEqual(await now(), ["9 / 11", "Lesson 2"], "the list follows");
  assert.equal(await page.evaluate(() => bpHlKey(bp.at)), "b1t/10", "marks are kept by the volume's page, as before");
  await page.click("#bpp");
  assert.deepEqual(await now(), ["8 / 11", "Lesson 1"], "back to the last page of the lesson before");
  assert.deepEqual(await page.evaluate(() => bpAts()), { b1t1: 7, b1t2: 0 }, "each lesson's own page, counted within it as before");

  // a swipe, with the page turn on, and sliding without it
  const gone = () => page.waitForFunction(() => bpTnBox.hidden);
  await gone();
  await page.evaluate(() => {
    const r = $("bps").getBoundingClientRect();
    const at = (type, x) => $("bps").dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 7, isPrimary: true, pointerType: "touch", clientX: x, clientY: r.top + 200 }));
    at("pointerdown", r.left + 300);
    at("pointerup", r.left + 100);
  });
  assert.deepEqual(await now(), ["9 / 11", "Lesson 2"]);
  await gone();
  await page.evaluate(() => $("bps").scrollTo({ left: $("bps").clientWidth * 8, behavior: "instant" }));
  await page.waitForFunction(() => $("bpn").textContent === "8 / 11");
  // the workbook opens at the lesson that was turned to
  await page.click("#bpx");
  await page.click("#bpw");
  assert.deepEqual(await now(), ["3 / 4", "Lesson 2"]);
  await page.click("#bpt");
  assert.deepEqual(await now(), ["9 / 11", "Lesson 2"]);

  // Home and End are the lesson's; the arrows stop at the ends of the book only
  await page.keyboard.press("End");
  assert.deepEqual(await now(), ["11 / 11", "Lesson 2"]);
  assert.equal(await page.isDisabled("#bpx"), true);
  await page.selectOption("#bpl", { index: 1 });
  await page.keyboard.press("Home");
  assert.deepEqual(await now(), ["1 / 11", "Lesson 1"]);
  await page.click("#bpp");
  assert.deepEqual(await now(), ["Cover", "Contents"]);
  assert.equal(await page.isDisabled("#bpp"), true);
  assert.deepEqual(errors, []);
  await context.close();
});

test("two pages: a lesson's end and the next one's start lie side by side; scrolling down goes on into the next lesson", async () => {
  const { page, context, errors } = await signedIn("seam", true, { device: "desktop" });
  await page.evaluate(() => openPages("B1L01", { kind: "t", page: 7 }));
  await shown(page);
  assert.equal(await count(page), "6–7 / 11");
  await page.keyboard.press("PageDown");
  assert.equal(await count(page), "8–9 / 11");
  assert.match(await page.locator("#bpl option:checked").innerText(), /^Lesson 2/, "the lesson that begins there");
  await page.waitForFunction(() => bpTnBox.hidden && [9, 10].every((k) => bpCell(k).querySelector("img")?.naturalWidth));
  const [a, b] = await page.evaluate(() => [9, 10].map((k) => bpCell(k).getBoundingClientRect().toJSON()));
  assert.ok(a.right <= b.left && b.left - a.right < 5 && a.top === b.top, "one open book");
  await page.keyboard.press("PageUp");
  assert.equal(await count(page), "6–7 / 11");
  assert.match(await page.locator("#bpl option:checked").innerText(), /^Lesson 1/);
  // asked for by its number, the left page is the one in view, and the other lesson's place stays
  await page.evaluate(() => LS.set("bpAt", JSON.stringify({ ...bpAts(), b1t2: 2 })));
  await page.evaluate(() => bpTo(9));
  assert.deepEqual(await page.evaluate(() => [bp.sec, bpAts().b1t2]), [1, 2]);
  assert.deepEqual(errors, []);
  await context.close();
});

test("a long volume: the cover and foreword before the contents are there, numbered as printed, and only the pages around the one in view are held", async () => {
  const png = await openApp(app).then(async (o) => {
    const b = await o.page.evaluate(() => {
      const c = document.createElement("canvas");
      c.width = 70;
      c.height = 99;
      return c.toDataURL("image/png").split(",")[1];
    });
    await o.context.close();
    return b;
  });
  // cover, title page, foreword (3-6), contents (7-9): IX is a right-hand page, so a blank one before lesson 1 wasn't scanned
  const v = { pages: 120, sections: [{ zh: "目次", en: "Contents", from: 7, to: 10 }, { n: 1, from: 11, to: 60 }, { n: 2, from: 61, to: 120 }] };
  for (let n = 1; n <= v.pages; n++) {
    api.execBooks("INSERT INTO page_parts VALUES (?, 0, ?)", `b2t/${String(n).padStart(3, "0")}`, png);
  }
  api.execBooks("INSERT INTO volumes VALUES ('b2t', 'aaa', ?)", JSON.stringify(v));
  const { page, context, errors } = await signedIn("long", true, { device: "desktop" });
  await page.evaluate(() => openPages("B2L01"));
  await shown(page);
  const held = () => page.evaluate(() => [bp.urls.size <= 17, $("bps").querySelectorAll("img").length <= 6]);
  await page.waitForFunction(() => !bp.busy);
  assert.deepEqual(await held(), [true, true]);
  assert.equal(await cached(page), 58, "the whole lesson is kept for offline, and the pages beside it");
  assert.equal(await page.evaluate(() => bp.slides.slice(0, 7).map((p) => p.join()).join(" ")), "-1,1 -1,2 3,4 5,6 7,8 9,10 -1,11", "the cover and the title page alone, then left and right as printed");
  await page.click("#bpp");
  assert.equal(await count(page), "VIII–IX");
  await page.selectOption("#bpl", { index: 0 });
  assert.equal(await page.locator("#bpl option:checked").innerText(), "Cover and foreword · 封面、序");
  assert.equal(await count(page), "Cover");
  await page.click("#bpx");
  await page.click("#bpx");
  assert.equal(await count(page), "II–III");
  // far away: that page first, not the rest of the lesson left behind
  await page.evaluate(() => bpTo(100));
  await shown(page);
  assert.equal(await count(page), "90–91 / 110");
  assert.deepEqual(await held(), [true, true]);
  assert.deepEqual(errors, []);
  await context.close();
  api.execBooks("DELETE FROM volumes WHERE vol = 'b2t'");
});
