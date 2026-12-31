/* Settings › Send feedback (js/feedback.js → POST /feedback): what is sent, the screenshot, and the offline queue; and
   the same form as Help with my account (POST /help), with its ways in, checks, pictures and limits.
   Runs the real Worker locally (tests/helpers/api.mjs). */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { serveApp, openApp, closeBrowser, ROOT, sleep } from "./helpers/app.mjs";
import { startApi } from "./helpers/api.mjs";

/* its bytes, not its path: Playwright's WebKit fails to read about half of the files it is given by path */
const PNG = { name: "icon-192.png", mimeType: "image/png", buffer: readFileSync(join(ROOT, "icons", "icon-192.png")) };

let app, api;
before(async () => {
  app = await serveApp();
  api = await startApi(app.url);
});
after(async () => {
  await closeBrowser();
  await api.close();
  await app.close();
});

const open = () => openApp(app, { cloud: { api: api.url, googleClientId: "" } });
const rows = () => api.rows("feedback");

/* types into a field, again if it went nowhere: Settings moves the focus to its Back button just after it opens, and WebKit
   can lose what is typed in that instant */
async function write(page, sel, text) {
  for (let i = 0; i < 5; i++) {
    await page.fill(sel, text);
    if ((await page.inputValue(sel)) === text) {
      return;
    }
  }
  throw new Error(sel + " didn't take the text");
}

async function openForm(page) {
  await page.evaluate(() => openSettings());
  await page.click('#sp-main [data-go="fb"]');
  await page.locator("#fbm").waitFor();
}

test("feedback: the message, its kind, a screenshot and the app details shown before sending reach the admin", async () => {
  api.exec("DELETE FROM feedback");
  const { page, context } = await open();
  await openForm(page);
  assert.ok(await page.getByText("Send feedback", { exact: true }).first().isVisible());
  await page.check('input[name="fbk"][value="idea"]', { force: true });
  await write(page, "#fbm", "A dark Trip map, please");
  await page.setInputFiles("#fbfile", PNG);
  await page.locator("#fbpics img").waitFor();
  await page.click(".hm-d summary");
  const shown = await page.locator("#fbdp").textContent();
  assert.match(shown, /^Zhàntái v\d+\.\d+\.\d+/);
  assert.match(shown, /Recent errors: none/);
  await page.click("#fbgo");
  await page.getByText("Thank you! Your feedback was sent.").waitFor();
  const [r] = rows();
  assert.equal(r.kind, "idea");
  assert.equal(r.message, "A dark Trip map, please");
  assert.equal(r.channel, "dev");
  assert.match(r.image, /^data:image\/jpeg;base64,/);
  assert.equal(r.details, shown, "exactly what the form showed");
  assert.equal(await page.inputValue("#fbm"), "", "the form is cleared");
  await context.close();
});

test("feedback: empty is refused in the form; app details can be left out", async () => {
  api.exec("DELETE FROM feedback");
  const { page, context } = await open();
  await openForm(page);
  await page.click("#fbgo");
  await page.getByText("Write a few words first.").waitFor();
  await write(page, "#fbm", "Stamp didn't show");
  await page.uncheck("#fbd", { force: true });
  await page.click("#fbgo");
  await page.getByText("Thank you! Your feedback was sent.").waitFor();
  const r = rows();
  assert.equal(r.length, 1);
  assert.equal(r[0].kind, "bug");
  assert.equal(r[0].details, "");
  await context.close();
});

test("feedback: offline it waits on the device and goes out once the app is online again", async () => {
  api.exec("DELETE FROM feedback");
  /* the test's routing can answer for the network while WebKit is "offline", leaving the request hanging: refuse it */
  let down = false;
  const { page, context } = await openApp(app, {
    cloud: { api: api.url, googleClientId: "" },
    fake: async (route, u) => {
      if (down && u.startsWith(api.url)) {
        await route.abort();
        return true;
      }
      return false;
    },
  });
  await openForm(page);
  down = true;
  await context.setOffline(true);
  await write(page, "#fbm", "Sent from the train");
  await page.click("#fbgo");
  await page.getByText("Saved. It will be sent when you’re back online.").waitFor();
  assert.equal(rows().length, 0);
  assert.equal(await page.evaluate(() => fbQueue().length), 1);
  down = false;
  await context.setOffline(false);
  await page.evaluate(() => fbFlush());
  for (let i = 0; i < 20 && !rows().length; i++) {
    await sleep(100);
  }
  assert.deepEqual(rows().map((x) => x.message), ["Sent from the train"]);
  /* the server has it a moment before the app hears so */
  await page.waitForFunction(() => fbQueue().length === 0, null, { timeout: 5000 });
  await context.close();
});

/* ---- Help with my account ---- */
const help = () => api.helpRows("help");
const pics = () => api.helpRows("help_pics");
const clearHelp = () => {
  api.exec("DELETE FROM feedback");
  ["help", "help_pics", "help_senders"].forEach((t) => api.execHelp("DELETE FROM " + t));
};
async function fillHelp(page) {
  await page.check('input[name="hmn"][value="code"]', { force: true });
  await write(page, "#hmwho", "Mei");
  await write(page, "#hmto", "mei@example.com");
  await write(page, "#fbm", "New phone, and I can't find my code");
}

test("help: signed out, from the sign-in page: the account, how to answer, and two pictures reach the server, and the form says so", async () => {
  clearHelp();
  const { page, context, errors } = await open();
  await page.evaluate(() => openSettings("sync"));
  await page.click("#hmin");
  assert.equal(await page.textContent("#sett"), "Help with my account");
  assert.ok(await page.isVisible("#hmwho"));
  assert.ok(await page.getByText("Never send a password, sign-in code or sync code.").isVisible());
  await fillHelp(page);
  assert.match(await page.textContent("#hmtip"), /Try this first.*shows your code/);
  await page.setInputFiles("#fbfile", [PNG, PNG]);
  await page.locator("#fbpics li:nth-child(2) img").waitFor();
  await page.click("#fbgo");
  await page.locator("#fbok:not(.hid)").waitFor();
  assert.match(await page.textContent("#fbokp"), /The answer comes to mei@example\.com/);
  const [r] = help();
  assert.deepEqual([r.need, r.who, r.reach, r.message], ["code", "Mei", "mei@example.com", "New phone, and I can't find my code"]);
  assert.deepEqual(pics().map((x) => x.n), [0, 1]);
  assert.match(pics()[0].image, /^data:image\/jpeg;base64,\/9j\//);
  assert.equal(rows().length, 0, "nothing in the database that is backed up");
  assert.equal(await page.inputValue("#hmto"), "", "nothing private stays in the form");
  assert.equal(await page.evaluate(() => fbQueue().length), 0);
  assert.deepEqual(errors, []);
  await context.close();
});

test("help: each way in, and Back goes where it came from; feedback stays as it was", async () => {
  const { page, context } = await open();
  await page.evaluate(() => openSettings());
  await page.click("#sethm");
  assert.ok(await page.isVisible("#hmwho"));
  await page.click("#setbk");
  assert.ok(await page.isVisible("#sethm"), "back on the first page");
  await page.click("#setfb");
  assert.equal(await page.textContent("#sett"), "Send feedback");
  assert.equal(await page.isVisible("#hmwho"), false);
  await page.click("#setbk");
  await page.evaluate(() => setPage("sync"));
  await page.click("#achave");
  await page.click("#hmcode");
  assert.ok(await page.isVisible("#hmwho"));
  await page.click("#setbk");
  assert.ok(await page.isVisible("#sci"), "back on the sync code page");
  await context.close();
});

test("help: nothing goes without the account, a way to answer and words, or with a sync code in it", async () => {
  clearHelp();
  const { page, context } = await open();
  await page.evaluate(() => openSettings());
  await page.click("#sethm");
  await page.click("#fbgo");
  assert.deepEqual(await page.$$eval("#fbf .hm-e:not(.hid)", (e) => e.map((x) => x.id)), ["hmwhoe", "hmtoe", "fbme"]);
  await fillHelp(page);
  await write(page, "#fbm", "It was ABCD-1234-EFGH-5678-JKMN");
  await page.click("#fbgo");
  assert.match(await page.textContent("#fbme"), /looks like a sync code/);
  assert.equal(help().length, 0);
  await context.close();
});

test("help: offline it isn't kept on the device; the words stay in the form, and Send again stores it once", async () => {
  clearHelp();
  let down = true;
  let lost = 1;
  const { page, context } = await openApp(app, {
    cloud: { api: api.url, googleClientId: "" },
    fake: async (route, u) => {
      if (u.startsWith(api.url + "/help") && down) {
        await route.abort();
        return true;
      }
      /* the second picture's first three tries get lost */
      if (u.endsWith("/help/pic") && lost && JSON.parse(route.request().postData()).n === 1) {
        lost = (lost + 1) % 4;
        await route.abort();
        return true;
      }
      return false;
    },
  });
  await page.evaluate(() => openSettings());
  await page.click("#sethm");
  await fillHelp(page);
  await page.setInputFiles("#fbfile", [PNG, PNG]);
  await page.locator("#fbpics li:nth-child(2) img").waitFor();
  await page.click("#fbgo");
  await page.locator("#fbx:not(.hid)").waitFor();
  assert.equal(await page.textContent("#fbxt"), "Not sent");
  assert.equal(await page.inputValue("#hmwho"), "Mei");
  assert.equal(await page.evaluate(() => localStorage.getItem("fbQ")), null);
  down = false;
  await page.click("#fbgo");
  await page.waitForFunction(() => /arrived, but/.test($("fbxt").textContent), null, { timeout: 8000 });
  assert.deepEqual([help().length, pics().length], [1, 1]);
  await page.click("#fbgo");
  await page.locator("#fbok:not(.hid)").waitFor();
  assert.deepEqual([help().length, pics().length], [1, 2], "only the missing picture went");
  await context.close();
});

test("help: the day's limit and full pictures are said plainly, and the words stay", async () => {
  clearHelp();
  const { page, context } = await open();
  for (let i = 0; i < 200; i++) {
    api.execHelp("INSERT INTO help_pics (help_id, n, image) VALUES (?, 0, 'x')", 9000 + i);
  }
  await page.evaluate(() => openSettings());
  await page.click("#sethm");
  await page.waitForFunction(() => /can’t be added right now/.test($("fbps").textContent), null, { timeout: 5000 });
  assert.equal(await page.locator("#fbadd").count(), 0);
  await fillHelp(page);
  await page.click("#fbgo");
  await page.locator("#fbok:not(.hid)").waitFor();
  api.execHelp("UPDATE help_senders SET n = 3");
  await page.click("#fbokb");
  await page.evaluate(() => $("sethm").click());
  await fillHelp(page);
  await page.click("#fbgo");
  await page.locator("#fbx:not(.hid)").waitFor();
  assert.equal(await page.textContent("#fbxt"), "That’s the most for today");
  assert.match(await page.textContent("#fbxp"), /your internet connection today/);
  assert.equal(await page.inputValue("#hmwho"), "Mei");
  await context.close();
});
