/* The book pages for the tests of what is written on them: made here (a number on white), never the books' own. The real
   server code answers. */
import { openApp, fixture, seed } from "./app.mjs";

/** a textbook with lesson 1 on pages 2-9 and lesson 2 on 10-12, a workbook, and where the textbook's lines of text are */
export async function fillBooks(app, api) {
  const { page, context } = await openApp(app);
  const png = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 700;
    c.height = 990;
    const x = c.getContext("2d");
    x.fillStyle = "#fff";
    x.fillRect(0, 0, 700, 990);
    return c.toDataURL("image/png").split(",")[1];
  });
  const vols = {
    b1t: { pages: 12, sections: [{ zh: "目次", en: "Contents", from: 1, to: 1 }, { n: 1, from: 2, to: 9 }, { n: 2, from: 10, to: 12 }] },
    b1w: { pages: 4, sections: [{ n: 1, from: 1, to: 2 }, { n: 2, from: 3, to: 4 }] },
    b1l: { pages: 2, sections: [] },
  };
  // page 3: three lines in one column, and one in another beside the second
  const lines = { 3: [[1000, 2000, 6000, 200, 0], [1000, 2400, 6000, 200, 0], [7500, 2400, 1500, 200, 1], [1000, 2800, 3000, 200, 0]] };
  for (const [vol, v] of Object.entries(vols)) {
    for (let n = 1; n <= v.pages; n++) {
      api.execBooks("INSERT INTO page_parts VALUES (?, 0, ?)", `${vol}/${String(n).padStart(3, "0")}`, vol === "b1l" ? Buffer.from(JSON.stringify(n === 1 ? lines : {})).toString("base64") : png);
    }
    api.execBooks("INSERT INTO volumes VALUES (?, 'aaa', ?)", vol, JSON.stringify(v));
  }
  await context.close();
}

/** the app, signed in as sub, with the books allowed */
export async function reader(app, api, sub, opts = {}) {
  const o = await openApp(app, { cloud: { api: api.url, googleClientId: api.clientId }, ...opts });
  await seed(o.page, { cards: await fixture("cards.json") });
  await signIn(o.page, api, sub);
  return o;
}
export async function signIn(page, api, sub) {
  await page.evaluate((c) => onGoogle({ credential: c }), await api.googleToken(sub));
  api.exec("UPDATE users SET books_at = 1 WHERE email = ?", sub + "@example.com");
  await page.evaluate(() => { bpTried = ""; return bpSync(); });
}

/** opens the reader at lesson 1, on the k-th page of it (from 0) */
export async function openBook(page, k = 0) {
  await page.evaluate((k) => openPages("B1L01", { kind: "t", page: k + 2 }), k);
  await page.waitForFunction(() => {
    const i = document.querySelector(`#bps [data-k="${bp.at}"] img`);
    return i && i.complete && i.naturalWidth > 0 && mkRows;
  });
}
/** a drag over the page in view, through points in parts of it */
export async function drag(page, pts) {
  const at = await spots(page, pts);
  await page.mouse.move(...at[0]);
  await page.mouse.down();
  for (const p of at.slice(1)) {
    await page.mouse.move(...p, { steps: 4 });
  }
  await page.mouse.up();
}
export const tapAt = async (page, x, y) => page.mouse.click(...(await spots(page, [[x, y]]))[0]);
const spots = (page, pts) => page.evaluate((pts) => {
  const r = bpCell(bp.at).getBoundingClientRect();
  return pts.map(([x, y]) => [r.left + r.width * x, r.top + r.height * y]);
}, pts);
/** what is written, as it is kept: every mark that isn't deleted, without its times */
export const marks = (page) => page.evaluate(async () => (await dbAll("marks")).filter((r) => !r.gone).sort((a, b) => a.p - b.p || a.t - b.t)
  .map(({ page, k, look, text, ink, off, dup }) => ({ page, k, look, ...(text !== undefined ? { text } : {}), ...(ink ? { ink, off: off || [] } : {}), ...(dup ? { dup } : {}) })));
export const sync = (page) => page.evaluate(() => cloudSync(true));
