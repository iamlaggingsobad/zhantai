/* Lighthouse check of a published copy of the site (the Next preview by default), as a phone:
   - installs Book 1 the way a person does (no account), then
   - Today: three page loads, median scores (performance, accessibility, best practices);
   - Trip and Practice: one snapshot each (accessibility, best practices: a snapshot has no load to time).
   Gates: accessibility must not fall below the last run's score on any page (and never under 90); performance fails
   only on a drop of more than 10 points from the last run (scores jitter by a few points between runs).
     npm i --no-save lighthouse@13.8.0
     SITE_URL=https://next.zhantai-app.pages.dev/ node scripts/lighthouse.mjs [last.json] [out.json]
   last.json: the previous run's scores (none on the first run: then only the floor counts); out.json: this run's.
   Run weekly and after each release by .github/workflows/lighthouse.yml (not part of CI, so no auto-fix). */
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const BOOK = "ACICC_Book1.apkg";
export const A11Y_FLOOR = 90;
export const PERF_DROP = 10;
const CATS = ["performance", "accessibility", "best-practices"];

export function median(xs) {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
}

/* this run's and the last run's scores ({ page: { category: 0-100 } }) → the problems, empty when all is well */
export function gate(now, last) {
  const problems = [];
  for (const [page, s] of Object.entries(now)) {
    const was = last?.[page] ?? {};
    if (s.accessibility < A11Y_FLOOR) {
      problems.push(`${page}: accessibility ${s.accessibility}, under ${A11Y_FLOOR}`);
    } else if (was.accessibility != null && s.accessibility < was.accessibility) {
      problems.push(`${page}: accessibility fell ${was.accessibility} → ${s.accessibility}`);
    }
    if (s.performance != null && was.performance != null && s.performance < was.performance - PERF_DROP) {
      problems.push(`${page}: performance fell ${was.performance} → ${s.performance}`);
    }
  }
  return problems;
}

/* an lhr → { category: 0-100 } for the categories it has */
function scores(lhr) {
  const out = {};
  for (const c of CATS) {
    if (lhr.categories[c]?.score != null) {
      out[c] = Math.round(lhr.categories[c].score * 100);
    }
  }
  return out;
}

/* the failing accessibility audits of an lhr, for the log */
function a11yFails(lhr) {
  return (lhr.categories.accessibility?.auditRefs ?? [])
    .map((r) => lhr.audits[r.id])
    .filter((a) => a.score != null && a.score < 1)
    .map((a) => a.id);
}

async function main(url, lastPath, outPath) {
  const { startFlow } = await import("lighthouse");
  const { getChromePath } = await import("chrome-launcher");
  const puppeteer = (await import("puppeteer-core")).default;
  /* Chrome (GitHub's runners have it), else Playwright's Chromium (this repo's tests install it) */
  let chrome = process.env.CHROME_PATH;
  if (!chrome) {
    try {
      chrome = getChromePath();
    } catch {
      chrome = (await import("playwright")).chromium.executablePath();
    }
  }
  const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ["--no-sandbox"] });
  try {
    const page = await browser.newPage();
    /* no What's new note, iPhone tip, intro step or auto audio in the way (as tests/preview.smoke.mjs) */
    await page.evaluateOnNewDocument(() => {
      if (!localStorage.getItem("seenV")) {
        Object.entries({ seenV: "v999.0.0", iosTip: "1", ob: "1", tipx: "1", si: "0", aa: "0", rb: "0" }).forEach(([k, v]) => localStorage.setItem(k, v));
      }
    });
    /* the app redraws often: wait, then click in the page, so a node swapped out in between can't be hit */
    const tap = async (sel, timeout = 30_000) => {
      await page.waitForFunction((q) => {
        const el = document.querySelector(q);
        return el && el.getClientRects().length > 0;
      }, { timeout }, sel);
      await page.evaluate((q) => document.querySelector(q).click(), sel);
    };
    await page.goto(url, { waitUntil: "networkidle2" });
    await tap("#tbtrip");
    await tap(`#ghnew .gh-row[data-n="${BOOK}"] button`);
    await page.waitForSelector("#decks .deck", { timeout: 4 * 60_000 });
    await new Promise((r) => setTimeout(r, 2500));

    /* storage kept between steps: the book stays installed, and loads come from the service worker like a real visit */
    const flow = await startFlow(page, { flags: { disableStorageReset: true } });
    for (let i = 0; i < 3; i++) {
      await flow.navigate(url, { name: "Today " + (i + 1) });
      await page.waitForSelector("#home:not(.hid)");
    }
    await tap("#tbtrip");
    await page.waitForSelector("#trip:not(.hid)");
    await new Promise((r) => setTimeout(r, 1000));
    await flow.snapshot({ name: "Trip" });
    if ((await page.$eval("#trltg", (b) => b.getAttribute("aria-expanded")).catch(() => null)) === "false") {
      await tap("#trltg");
      await new Promise((r) => setTimeout(r, 600));
    }
    await tap("#decks .deck .lb-r");
    // on a phone, Line page is in the panel's More menu
    await tap("#tpan .tps-mo");
    await tap("#tpan .tps-mn .tp-ln");
    await tap("#start");
    await page.waitForSelector("#ansbox input", { visible: true });
    await flow.snapshot({ name: "Practice" });

    const steps = (await flow.createFlowResult()).steps;
    const today = steps.filter((s) => s.name.startsWith("Today")).map((s) => scores(s.lhr));
    const now = {
      today: Object.fromEntries(CATS.map((c) => [c, median(today.map((t) => t[c]))])),
      trip: scores(steps.find((s) => s.name === "Trip").lhr),
      practice: scores(steps.find((s) => s.name === "Practice").lhr),
    };
    /* a snapshot has no load to time: its performance score means nothing */
    delete now.trip.performance;
    delete now.practice.performance;
    for (const s of steps) {
      const f = a11yFails(s.lhr);
      if (f.length > 0) {
        console.log(`${s.name}: accessibility audits not passing: ${f.join(", ")}`);
      }
    }
    console.log(JSON.stringify(now, null, 2));
    if (outPath) {
      await writeFile(outPath, JSON.stringify(now) + "\n");
    }
    const last = lastPath ? JSON.parse(await readFile(lastPath, "utf8").catch(() => "null")) : null;
    const problems = gate(now, last);
    if (problems.length > 0) {
      console.error("Lighthouse check FAILED:\n  " + problems.join("\n  "));
      process.exitCode = 1;
    } else {
      console.log("Lighthouse check passed" + (last ? " (compared with the last run)" : " (no last run to compare)"));
    }
  } finally {
    await browser.close();
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const url = process.env.SITE_URL || "https://next.zhantai-app.pages.dev/";
  await main(url, process.argv[2], process.argv[3]).catch((e) => {
    console.error("Lighthouse check FAILED: " + e.message);
    process.exit(1);
  });
}
