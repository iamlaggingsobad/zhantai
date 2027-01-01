/* npm run build && node scripts/train-smooth.mjs [6]: how smoothly the train window moves on a slow phone. It opens the
   built app at a phone's size with the processor slowed down (6 times by default, about a cheap Android phone), rides at
   four stations by day and in the rain, and counts the frames that come late. Needs a browser: run it on a computer.
   Fails when more than 5% of the frames take over two screen refreshes. Aim: none of a ride's pictures is painted again
   while it moves, every layer only slides. */
/* global carSet, carPaint, carBy */
import { fixture, openApp, closeBrowser, seed, serveApp, startSession } from "../tests/helpers/app.mjs";

const SLOW = +(process.argv.slice(2).find((a) => /^\d+$/.test(a)) || 6);
const app = await serveApp();
const { page, context, errors } = await openApp(app, { device: "android" });
await seed(page, { cards: (await fixture("cards.json")).slice(0, 3), local: { si: "0", aa: "0", ob: "1", ap: "0" } });
await startSession(page, "p");
await page.waitForSelector("#carout .car-s", { state: "attached" });
const cdp = await context.newCDPSession(page);
await cdp.send("Emulation.setCPUThrottlingRate", { rate: SLOW });

let bad = 0;
for (const [id, w] of [["ximen", "clear"], ["tamsui", "clear"], ["taipei101", "clear"], ["zoo", "rain"]]) {
  const r = await page.evaluate(async ([id, w]) => {
    const wait = (ms) => new Promise((ok) => { setTimeout(ok, ms); });
    window.carNow = () => ({ h: 12, w });
    window.carSoon = () => {};
    const t0 = performance.now();
    const ride = (gone) => carSet({ key: "smooth " + id, to: id, from: "cks", gone, left: 4 - gone, red: "下一站", big: id, small: id, zh: id, en: id }, true);
    ride(0);
    await carPaint();
    const paint = performance.now() - t0;
    await wait(1500);
    const gaps = [];
    let last = 0;
    let on = true;
    requestAnimationFrame(function tick(t) {
      if (last) {
        gaps.push(t - last);
      }
      last = t;
      if (on) {
        requestAnimationFrame(tick);
      }
    });
    for (let g = 1; g <= 4; g++) {
      ride(g);
      if (g === 2) {
        void carBy();
      }
      await wait(1300);
    }
    on = false;
    return { paint, gaps };
  }, [id, w]);
  const s = [...r.gaps].sort((a, b) => a - b);
  const late = r.gaps.filter((g) => g > 34).length / r.gaps.length * 100;
  bad = Math.max(bad, late);
  console.log(`${id.padEnd(10)} ${w.padEnd(6)} ${Math.round(1000 * r.gaps.length / r.gaps.reduce((a, b) => a + b, 0))} frames a second, ${late.toFixed(1)}% late, longest ${Math.round(s.at(-1))} ms, drawn in ${Math.round(r.paint)} ms`);
}
if (errors.length) {
  console.log(errors.join("\n"));
}
await closeBrowser();
await app.close();
console.log(bad > 5 || errors.length ? `too slow at ${SLOW}x` : `smooth at ${SLOW}x`);
process.exitCode = bad > 5 || errors.length ? 1 : 0;
