/* Book audio (src/book-audio.ts): the recordings of a book page, and a whole book's kept for offline. The real server code
   answers; pages, track list and recordings are made up here, never the book's own. */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { serveApp, openApp, closeBrowser, fixture, seed, PHONE } from "./helpers/app.mjs";
import { startApi } from "./helpers/api.mjs";

/** sec seconds of a quiet tone, as a WAV (the real ones are MP3s) */
function tone(sec) {
  const rate = 8000;
  const n = Math.round(rate * sec);
  const b = Buffer.alloc(44 + n, 128);
  b.write("RIFF", 0);
  b.writeUInt32LE(36 + n, 4);
  b.write("WAVEfmt ", 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24);
  b.writeUInt32LE(rate, 28);
  b.writeUInt16LE(1, 32);
  b.writeUInt16LE(8, 34);
  b.write("data", 36);
  b.writeUInt32LE(n, 40);
  for (let i = 0; i < n; i++) {
    b[44 + i] = 128 + Math.round(8 * Math.sin(i / 4));
  }
  return b;
}
const SECS = [60, 1, 60, 60, 60];
/* which page has which, and where its mark is: textbook page 3 (printed 2) has one, page 4 two, page 5 both again; workbook page 2 has one. The fifth is on no page: the lessons use it, so it is downloaded too */
const VOL = {
  pages: 5, sections: [{ n: 1, from: 1, to: 5 }], mime: "audio/wav", tracks: SECS.map((s, i) => ["T-" + (i + 1), s, 2e6]),
  on: { t: { 3: [[1, 0.2, 0.4]], 4: [[2, 0.3, 0.15], [3, 0.6, 0.85]], 5: [[3, 0.3, 0.5], [2, 0.6, 0.5]] }, w: { 2: [[4, 0.7, 0.5]] } },
};
const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

let app, api, cards;
before(async () => {
  app = await serveApp();
  api = await startApi(app.url);
  cards = await fixture("cards.json");
  const vols = {
    b1t: { pages: 9, sections: [{ zh: "目次", en: "Contents", from: 1, to: 1 }, { n: 1, from: 2, to: 7 }, { n: 2, from: 8, to: 9 }] },
    b1w: { pages: 2, sections: [{ n: 1, from: 1, to: 2 }] },
  };
  for (const [vol, v] of Object.entries(vols)) {
    for (let n = 1; n <= v.pages; n++) {
      api.execBooks("INSERT INTO page_parts VALUES (?, 0, ?)", `${vol}/${String(n).padStart(3, "0")}`, PNG);
    }
    api.execBooks("INSERT INTO volumes VALUES (?, 'aaa', ?)", vol, JSON.stringify(v));
  }
  SECS.forEach((s, i) => {
    // the third is stored in 40 parts, so it comes in two pieces
    const b = tone(s).toString("base64");
    const size = i === 2 ? Math.ceil(b.length / 160) * 4 : b.length;
    for (let k = 0; k * size < b.length; k++) {
      api.execAudio("INSERT INTO page_parts VALUES (?, ?, ?)", `b1a/00${i + 1}`, k, b.slice(k * size, (k + 1) * size));
    }
  });
  api.execAudio("INSERT INTO volumes VALUES ('b1a', 'aaa', ?)", JSON.stringify(VOL));
});
after(async () => {
  await closeBrowser();
  await api.close();
  await app.close();
});

async function reader(sub, opts = {}) {
  const o = await openApp(app, { cloud: { api: api.url, googleClientId: api.clientId }, device: PHONE, ...opts });
  await seed(o.page, { cards });
  await o.page.evaluate((c) => onGoogle({ credential: c }), await api.googleToken(sub));
  api.exec("UPDATE users SET books_at = 1 WHERE email = ?", sub + "@example.com");
  await o.page.evaluate(() => { bpTried = ""; return bpSync(); });
  await o.page.evaluate(() => openDeck("d1"));
  return o;
}
const count = (page) => page.innerText("#bpn");
/** the play button of a track, on the page in view */
const btn = (n) => `#bps .ba-b[data-n="${n}"]`;
const ready = (page) => page.waitForFunction(() => bp.urls.size === bp.slides.flat().filter((k) => k >= 0).length);
const playing = (page, name) => page.waitForFunction((n) => baMine() && !aud.paused && ba.q[ba.i] === n, name);
const kept = (page) => page.evaluate(async () => (await (await caches.open("zt-books")).keys()).map((r) => /b1a\/(\d+)/.exec(r.url)?.[1]).filter(Boolean).sort().join());

test("a play button at each printed mark, none without; it plays on through page turns, the workbook and another lesson, and the bar says what", async () => {
  const { page, context, errors } = await reader("listener");
  await page.click("#bpgo");
  await ready(page);
  assert.deepEqual(await page.evaluate(() => [0, 1, 2, 3, 4].map((k) => baBtns(k).map((b) => +b.dataset.n))), [[], [1], [2, 3], [3, 2], []]);
  assert.equal(await page.locator('#bps [data-k="0"] .ba-b').count(), 0, "no button without a recording");
  await page.click("#bpx");
  assert.equal(await page.getAttribute(btn(1), "aria-label"), "Play recording T-1");
  assert.equal(await page.isVisible("#bab"), false);
  await page.click(btn(1));
  await playing(page, 1);
  assert.equal(await page.getAttribute(btn(1), "aria-label"), "Pause recording T-1");
  assert.equal(await page.innerText("#ban"), "T-1 · p. 2");
  assert.equal(await page.isVisible("#bas"), false, "one recording: nothing to choose");
  await page.waitForFunction(() => /^0:0\d$/.test($("ba0").textContent) && $("ba1").textContent === "1:00");
  assert.equal(await page.getAttribute("#bat", "aria-label"), "Pause");

  const src = await page.evaluate(() => aud.src);
  const same = async (why) => {
    assert.deepEqual(await page.evaluate(() => [aud.src, aud.paused]), [src, false], why);
    assert.equal(await page.innerText("#ban"), "T-1 · p. 2");
  };
  await page.click("#bpx");
  await same("the page turn doesn't stop it");
  assert.equal(await page.getAttribute(btn(2), "aria-label"), "Play recording T-2", "this page's own wait");
  await page.click("#bpw");
  await same("nor the workbook");
  await page.click("#bpt");
  await page.selectOption("#bpl", { index: 2 });
  await same("nor another lesson");

  await page.selectOption("#bpl", { index: 1 });
  await ready(page);
  await page.click("#bpp");
  await page.waitForSelector(btn(1));
  assert.equal(await page.getAttribute(btn(1), "aria-label"), "Pause recording T-1", "back on its page: its button still knows");
  await page.click(btn(1));
  await page.waitForFunction(() => aud.paused && $("bat").getAttribute("aria-label") === "Play");
  await page.click("#bat");
  await playing(page, 1);
  await page.click("#bax");
  assert.equal(await page.evaluate(() => aud.paused && !ba.url), true);
  assert.equal(await page.isVisible("#bab"), false);
  assert.equal(await page.getAttribute(btn(1), "aria-label"), "Play recording T-1");
  assert.deepEqual(errors, []);
  await context.close();
});

test("several on a page: from the one tapped to the page's last, or the one picked; P plays and pauses; closing the book stops it", async () => {
  const { page, context, errors } = await reader("several");
  await page.click("#bpgo");
  await ready(page);
  await page.evaluate(() => bpGo(2, false));
  await page.keyboard.press("p");
  await playing(page, 2);
  assert.deepEqual(await page.evaluate(() => [...$("bas").options].map((o) => o.textContent)), ["T-2 · p. 3", "T-3 · p. 3"]);
  await playing(page, 3);
  assert.equal(await page.inputValue("#bas"), "1", "the next one began by itself");
  await page.selectOption("#bas", "0");
  await playing(page, 2);
  await page.click(btn(3));
  await playing(page, 3);
  await page.keyboard.press("p");
  await page.waitForFunction(() => aud.paused);
  await page.keyboard.press("p");
  await playing(page, 3);
  // Esc closes the book, also with the list of tracks in focus
  await page.focus("#bas");
  await page.keyboard.press("Escape");
  assert.equal(await page.isVisible("#dk"), true);
  assert.equal(await page.evaluate(() => aud.paused && !ba.q.length), true);
  assert.deepEqual(errors, []);
  await context.close();
});

test("the player: 5 seconds back and forward, a place on the bar, speed kept, repeat, keys, and the lock screen's controls", async () => {
  const { page, context, errors } = await reader("player");
  await page.evaluate(() => {
    window.keys = {};
    Object.defineProperty(navigator, "mediaSession", { configurable: true, value: { metadata: null, setActionHandler: (k, f) => (keys[k] = f) } });
    window.MediaMetadata ??= class {
      constructor(o) {
        Object.assign(this, o);
      }
    };
  });
  await page.click("#bpgo");
  await ready(page);
  await page.click("#bpx");
  await page.click(btn(1));
  await playing(page, 1);
  await page.click("#bat");
  await page.waitForFunction(() => aud.paused);
  const at = () => page.evaluate(() => Math.round(aud.currentTime));
  await page.evaluate(() => {
    $("bar").value = "30";
    $("bar").dispatchEvent(new Event("input", { bubbles: true }));
  });
  assert.equal(await at(), 30);
  assert.equal(await page.innerText("#ba0"), "0:30");
  assert.equal(await page.getAttribute("#bar", "aria-valuetext"), "0:30 of 1:00");
  await page.click("#baf");
  assert.equal(await at(), 35);
  await page.click("#bak");
  await page.click("#bak");
  assert.equal(await at(), 25);
  await page.keyboard.press("l");
  assert.equal(await at(), 30);
  await page.evaluate(() => baSeek(2));
  await page.keyboard.press("j");
  assert.equal(await at(), 0, "not before its start");
  assert.equal(await count(page), "2 / 6", "the page stays");

  await page.selectOption("#bav", "0.75");
  assert.equal(await page.evaluate(() => aud.playbackRate), 0.75);
  assert.equal(await page.evaluate(() => navigator.mediaSession.metadata.title), "T-1 · p. 2");
  await page.evaluate(() => keys.seekforward({}));
  assert.equal(await at(), 5);
  await page.evaluate(() => keys.play({}));
  await playing(page, 1);
  await page.evaluate(() => keys.pause({}));
  await page.waitForFunction(() => aud.paused);
  await page.click("#bax");
  assert.equal(await page.evaluate(() => navigator.mediaSession.metadata === null && keys.play === null), true, "closed: the lock screen has nothing of it");

  // the next one has the speed too, and repeats instead of going on
  await page.click("#bpx");
  await page.click(btn(2));
  await playing(page, 2);
  assert.equal(await page.evaluate(() => aud.playbackRate), 0.75);
  await page.click("#bao");
  assert.equal(await page.getAttribute("#bao", "aria-pressed"), "true");
  await page.evaluate(() => {
    window.ends = 0;
    aud.addEventListener("ended", () => ends++);
  });
  await page.waitForFunction(() => ends >= 2, null, { timeout: 8000 });
  await playing(page, 2);
  await page.keyboard.press("r");
  await playing(page, 3);
  assert.deepEqual(errors, []);
  await context.close();
});

const box = (page, sel) => page.evaluate((s) => {
  const { left, right, top, bottom, width, height } = document.querySelector(s).getBoundingClientRect();
  return { left, right, top, bottom, width, height };
}, sel);

test("two pages side by side: the recordings of both, each once, the bar covers nothing", async () => {
  const { page, context, errors } = await reader("spread", { device: "desktop" });
  await page.click("#bpgo");
  await ready(page);
  await page.click("#bpx");
  assert.equal(await count(page), "2–3 / 6");
  assert.deepEqual(await page.evaluate(() => baHere()), { pages: [3, 4], q: [1, 2, 3] });
  await page.waitForFunction(() => bpTnBox.hidden && Math.abs($("bps").scrollLeft - $("bps").clientWidth) < 2);
  await page.click(btn(1));
  await playing(page, 1);
  const [pages, bar, cell] = [await box(page, "#bps"), await box(page, "#bab"), await box(page, '#bps [data-k="1"]')];
  assert.ok((await box(page, "#bax")).top - bar.top < 12 && (await box(page, "#bat")).top - bar.top < 12, "one row on a computer");
  assert.ok(pages.bottom <= bar.top + 1 && cell.bottom <= bar.top + 1, "a whole page still fits, above the bar");
  assert.deepEqual(errors, []);
  await context.close();
});

test("a phone 360 wide: each button on its mark, as large as the mark, 44 px to tap, zoomed too; the bar fits", async () => {
  const { page, context } = await reader("narrow");
  await page.setViewportSize({ width: 360, height: 740 });
  await page.click("#bpgo");
  await ready(page);
  /** where the button's middle is on its page, from 0 to 1, and how wide its disc is there */
  const on = async (n, k) => {
    const sel = `#bps [data-k="${k}"] .ba-b[data-n="${n}"]`;
    const [b, c, d] = [await box(page, sel), await box(page, `#bps [data-k="${k}"]`), await box(page, sel + " span")];
    assert.ok(b.width > 43.9 && b.height > 43.9 && b.left >= c.left - 1 && b.top >= c.top - 1 && b.right <= c.right + 1 && b.bottom <= c.bottom + 1, "track " + n);
    return { x: ((d.left + d.right) / 2 - c.left) / c.width, y: ((d.top + d.bottom) / 2 - c.top) / c.height, d: d.width / c.width, b, c };
  };
  // the reader has come in
  await page.waitForFunction(() => !document.getAnimations().some((a) => a.playState === "running"));
  await page.evaluate(() => bpGo(1, false));
  for (const z of [1, 2]) {
    await page.evaluate((x) => bpZoom(x), z);
    const m = await on(1, 1);
    assert.ok(Math.abs(m.x - 0.4) < 0.004 && Math.abs(m.y - 0.2) < 0.004 && Math.abs(m.d - 0.042) < 0.002, `on its mark at zoom ${z}: ${m.x} ${m.y} ${m.d}`);
  }
  await page.evaluate(() => bpZoom(1));
  await page.evaluate(() => bpGo(2, false));
  // only the layout counts here, so also where the browser has no sound (WebKit on Windows)
  await page.evaluate(() => (aud.play = async () => undefined));
  await page.click(btn(2));
  await page.waitForFunction(() => baMine() && !ba.load);
  for (const id of ["bat", "bak", "baf", "bas", "bav", "bao", "bax", "bar"]) {
    const r = await box(page, "#" + id);
    assert.ok(r.width >= 44 && r.height >= 44 && r.left >= 0 && r.right <= 360, id);
  }
  assert.ok(await page.evaluate(() => $("bab").scrollWidth <= $("bab").clientWidth));
  await context.close();
});

test("offline: a recording that isn't here says so, and plays once back online", async () => {
  const { page, context } = await reader("dropped");
  await page.click("#bpgo");
  await ready(page);
  await page.click("#bpx");
  await context.setOffline(true);
  await page.click(btn(1));
  await page.waitForFunction(() => /offline/.test($("baw").textContent));
  assert.equal(await page.getAttribute("#bat", "aria-label"), "Play");
  await context.setOffline(false);
  await page.click("#bat");
  await playing(page, 1);
  await context.close();
});

test("recordings without their pages (no \"on\"): no play buttons, no download; no workbook list: none there", async () => {
  const set = (v) => api.execAudio("UPDATE volumes SET info = ? WHERE vol = 'b1a'", JSON.stringify(v));
  const { on, ...plain } = VOL;
  set(plain);
  try {
    const { page, context, errors } = await reader("listless");
    assert.equal(await page.isVisible("#bd"), false);
    await page.click("#bpgo");
    await ready(page);
    assert.equal(await page.locator("#bps .ba-b").count(), 0);
    await page.keyboard.press("p");
    assert.equal(await page.isVisible("#bab"), false);
    await page.click("#bpb");
    set({ ...VOL, on: { t: on.t } });
    await page.evaluate(() => { bpTried = ""; return bpSync(); });
    await page.click("#bpgo");
    await page.click("#bpw");
    await ready(page);
    assert.equal(await page.locator("#bps .ba-b").count(), 0);
    assert.deepEqual(errors, []);
    await context.close();
  } finally {
    set(VOL);
  }
});

test("Download this book: the size first, then every recording, for offline; Remove takes them off again", async () => {
  const { page, context, errors } = await reader("traveller");
  await page.waitForFunction(() => /5 recordings · 10 MB/.test($("bds").textContent));
  await page.click("#dmo");
  await page.click("#bdgo");
  assert.equal(await page.innerText("#bdg"), "Download · 10 MB");
  assert.equal(await kept(page), "", "nothing before the tap");
  await page.click("#bdg");
  await page.waitForFunction(() => /^On this device · 5 recordings, 10 MB$/.test($("bds").textContent));
  assert.equal(await kept(page), "001,002,003,004,005");
  assert.equal(await page.isVisible("#bdg"), false);
  await page.click("#bpgo");
  await ready(page);
  await context.setOffline(true);
  await page.click("#bpx");
  await page.click(btn(1));
  await playing(page, 1);
  await page.click("#bpb");
  await context.setOffline(false);
  await page.click("#dmo");
  await page.click("#bdr");
  await page.click("#dlgo");
  await page.waitForFunction(() => /^5 recordings · 10 MB/.test($("bds").textContent));
  assert.equal(await kept(page), "");
  assert.deepEqual(errors.filter((e) => !/ERR_INTERNET_DISCONNECTED|offline/i.test(e)), []);
  await context.close();
});

test("a download that is cancelled or drops goes on from where it was, by itself when the connection is back", async () => {
  const asked = [];
  let down = false;
  const { page, context } = await reader("tunnel");
  await page.route("**/books/pages**", (route, req) => {
    const k = /keys=(b1a\/\d+&at=\d+)/.exec(req.url())?.[1];
    if (k && down) return void route.abort();
    if (k) asked.push(k);
    return void route.continue();
  });
  await page.waitForFunction(() => $("bds").textContent);
  await page.click("#dmo");
  await page.click("#bdgo");
  await page.click("#bdg");
  await page.waitForFunction(() => bd.have.size === 1);
  await page.click("#bdx");
  assert.equal(await page.evaluate(() => bd.st), "");
  // the one on its way may still land
  await page.waitForTimeout(300);
  const n = (await kept(page)).split(",").length;
  assert.ok(n >= 1 && n < 5, "stopped, and kept what came: " + n);
  await page.evaluate(() => bdRow(1));
  assert.match(await page.innerText("#bdg"), /^Download the rest · \d MB$/);

  down = true;
  await page.click("#bdg");
  await page.waitForFunction(() => bd.st === "wait");
  assert.match(await page.innerText("#bdn"), /goes on by itself/);
  down = false;
  await page.evaluate(() => dispatchEvent(new Event("online")));
  await page.waitForFunction(() => /^On this device/.test($("bds").textContent));
  assert.equal(new Set(asked).size, asked.length, "none was fetched twice: " + asked);
  // the one in two pieces is whole
  assert.equal(await page.evaluate(async () => (await (await lsPage("b1a", 3)).arrayBuffer()).byteLength), tone(60).length);
  await context.close();
});

test("a full device: it stops with room left for progress, says so, and keeps what came; data saver is told the size", async () => {
  const { page, context } = await reader("full");
  await page.evaluate(() => {
    Object.defineProperty(navigator, "connection", { configurable: true, value: { saveData: true } });
    StorageManager.prototype.estimate = async () => ({ quota: 1e9, usage: 0 });
    return bdRow(1);
  });
  await page.click("#dmo");
  await page.click("#bdgo");
  assert.match(await page.innerText("#bdn"), /Data saver is on. This uses 10 MB/);
  assert.equal(await page.innerText("#bdg"), "Download anyway · 10 MB");
  await page.evaluate(() => {
    StorageManager.prototype.estimate = async () => ({ quota: 1e9, usage: 1e9 - 28e6 });
    return bdRow(1);
  });
  assert.match(await page.innerText("#bdn"), /may not have room: about 8 MB/);
  // room for two of them, less what the app keeps for itself
  await page.evaluate(() => {
    StorageManager.prototype.estimate = async () => ({ quota: 1e9, usage: 1e9 - 25e6 + bd.have.size * 2e6 });
  });
  await page.click("#bdg");
  await page.waitForFunction(() => bd.st === "full");
  assert.equal(await kept(page), "001,002");
  assert.match(await page.innerText("#bdn"), /^儲存空間快滿了 Storage is almost full\. It stopped to leave room for your progress/);

  // the browser refuses to keep one: the same
  await page.evaluate(() => {
    StorageManager.prototype.estimate = async () => ({ quota: 1e9, usage: 0 });
    Cache.prototype.put = async () => {
      throw new DOMException("no room", "QuotaExceededError");
    };
  });
  await page.click("#bdg");
  await page.waitForFunction(() => bd.st === "full" && bd.run > 1);
  assert.equal(await kept(page), "001,002");
  await context.close();
});

test("one missing on the server is left out and told; signing out stops a download and removes everything", async () => {
  api.execAudio("UPDATE page_parts SET key = 'b1a/902' WHERE key = 'b1a/002'");
  try {
    const { page, context } = await reader("leaver");
    await page.waitForFunction(() => $("bds").textContent);
    await page.click("#dmo");
    await page.click("#bdgo");
    await page.click("#bdg");
    await page.waitForFunction(() => bd.st === "err");
    assert.equal(await kept(page), "001,003,004,005");
    assert.match(await page.innerText("#bdn"), /1 of them isn’t on the server yet/);
    await page.click("#bdg");
    await page.waitForFunction(() => bd.st === "run");
    await page.evaluate(() => { clForget(); return bpClear(); });
    assert.equal(await page.evaluate(() => bd.st), "");
    assert.equal(await page.isVisible("#bd"), false);
    assert.equal(await kept(page), "");
    await context.close();
  } finally {
    api.execAudio("UPDATE page_parts SET key = 'b1a/002' WHERE key = 'b1a/902'");
  }
});

test("a long track came in several requests: the next one waits as many times as long", async () => {
  const { page, context } = await reader("pacer");
  const naps = await page.evaluate(async () => {
    const wait = (ok) => new Promise((done) => {
      const t = setInterval(() => ok() && (clearInterval(t), done()), 10);
    });
    // the first is 5 MB (three pieces), the others are small; none takes time to come
    lsPage = async (vol, n) => new Blob([new Uint8Array(n === 1 ? 5e6 : 1e3)], { type: "audio/wav" });
    const at = [Date.now()];
    void bdGo(1);
    for (const n of [1, 2, 3]) {
      await wait(() => bd.have.size >= n);
      at.push(Date.now());
    }
    bdCancel();
    return [at[2] - at[0], at[3] - at[2]];
  });
  // what the first took to keep counts as waiting too
  assert.ok(naps[0] > 2000 && naps[1] < 1500, String(naps));
  await context.close();
});

test("not allowed: the server gives neither the pages' list nor a recording", async () => {
  const { page, context } = await openApp(app, { cloud: { api: api.url, googleClientId: api.clientId } });
  await seed(page, { cards });
  await page.evaluate((c) => onGoogle({ credential: c }), await api.googleToken("outsider"));
  assert.deepEqual(await page.evaluate(() => bpApi("/books")), { vols: {} });
  assert.equal(await page.evaluate(() => bpApi("/books/pages?keys=b1a/001").then(() => "open", (e) => e.status)), 403);
  assert.equal(await page.evaluate(() => baVol(1)), null);
  await context.close();
});

test("the play buttons keep their size on the turning page, which folds from its corner as the stamp book's does", async () => {
  for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
    const { page, context, errors } = await reader("turner" + viewport.width, { device: null, viewport });
    await page.click("#bpgo");
    await ready(page);
    for (const to of ["#bpx", "#bpp"]) {
      await page.click(to);
      await page.waitForSelector(".bp-tn:not([hidden]) .pt-fo", { state: "attached" });
      const size = await page.evaluate(() => [".bp-tn", "#bps"].map((s) => [...new Set([...document.querySelectorAll(s + " .ba-b span")].map((e) => e.offsetWidth))].join()));
      assert.equal(size[0], size[1], `${viewport.width}px, ${to}`);
      await page.waitForSelector(".bp-tn", { state: "hidden" });
    }
    assert.deepEqual(errors, []);
    await context.close();
  }
});

test("the volume is kept on this device and leaves the words at full; on a computer the row sits mid screen, under the book", async () => {
  const { page, context, errors } = await reader("louder", { device: null, viewport: { width: 1280, height: 800 } });
  await page.click("#bpgo");
  await ready(page);
  await page.click("#bpx");
  await page.waitForSelector(".bp-tn", { state: "hidden" });
  await page.click(btn(1));
  await playing(page, 1);
  await page.fill("#bavo", "0.4");
  assert.deepEqual(await page.evaluate(() => [Math.round(aud.volume * 100), LS.get("baVol", "")]), [40, "0.4"]);
  const mid = await page.evaluate(() => {
    const r = (s) => document.querySelector(s).getBoundingClientRect();
    return [Math.abs((r(".ba-n").left + r("#bavl").right) / 2 - innerWidth / 2), innerWidth - r("#bax").right];
  });
  assert.ok(mid[0] < 2 && mid[1] < 12, "from the track to the volume, the close button at the edge: " + mid);
  await page.click("#bax");
  assert.equal(await page.evaluate(() => aud.volume), 1);
  await page.click(btn(1));
  await playing(page, 1);
  assert.equal(await page.evaluate(() => Math.round(aud.volume * 100)), 40);
  await page.setViewportSize({ width: 360, height: 740 });
  const play = await page.evaluate(() => {
    const r = $("bat").getBoundingClientRect();
    return Math.abs((r.left + r.right) / 2 - innerWidth / 2);
  });
  assert.ok(play < 2, "on a phone too: " + play);
  assert.deepEqual(errors, []);
  await context.close();
});

test("while a page turns, the buttons of the page under it stay covered until it is uncovered", async () => {
  for (const [who, viewport, turns] of [["cover1", { width: 390, height: 844 }, ["#bpx", "#bpx"]], ["cover2", { width: 1440, height: 900 }, ["#bpx", "#bpx", "#bpp"]]]) {
    const { page, context, errors } = await reader(who, { device: null, viewport });
    await page.click("#bpgo");
    await ready(page);
    /* the turning layer takes no finger: for the test it does, so it can be asked what is on top */
    await page.addStyleTag({ content: ".bp-tn, .bp-tn * { pointer-events: auto !important }" });
    let seen = 0;
    for (const to of turns) {
      /* at the very start the page on top still lies flat over the one under it */
      const top = await page.evaluate((to) => {
        document.querySelector(to).click();
        const held = document.querySelector(".bp-tn .pt-fp").getBoundingClientRect();
        /* (a button beside it is on the other page of the two, which stays in sight until the paper gets there) */
        return [...document.querySelectorAll(".bp-tn .pt-pg .ba-b")].map((b) => {
          const r = b.getBoundingClientRect();
          const x = r.left + r.width / 2, y = r.top + r.height / 2;
          return x > held.left && x < held.right ? !!document.elementFromPoint(x, y).closest(".pt-fp") : null;
        }).filter((c) => c !== null);
      }, to);
      seen += top.length;
      assert.ok(top.every(Boolean), `${viewport.width}px ${to}: ${top}`);
      await page.waitForSelector(".bp-tn", { state: "hidden" });
    }
    assert.ok(seen > 0, "a page under the turning one had a button");
    assert.deepEqual(errors, []);
    await context.close();
  }
});
