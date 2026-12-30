/* The 37 recordings of single zhuyin symbols for the zhuyin branch (src/zhuyin.ts), once, on a computer that reaches the
   Ministry of Education's site: node scripts/zhuyin-audio.mjs
   They are from its Manual of the Phonetic Symbols of Mandarin Chinese (國語注音符號手冊), whose audio is CC BY 4.0. Writes
   vendor/zhuyin/1.wav to 37.wav, credits them in THIRD_PARTY_NOTICES.md and turns ZY_AUDIO on. Then listen to every one
   (the page says which symbol each should be) before committing: the site doesn't say that F1 to F37 follow its table. */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const FROM = "https://language.moe.gov.tw/001/Upload/files/SITE_CONTENT/M0001/deploy/html_en/";
const ALL = [..."ㄅㄆㄇㄈㄉㄊㄋㄌㄍㄎㄏㄐㄑㄒㄓㄔㄕㄖㄗㄘㄙㄚㄛㄜㄝㄞㄟㄠㄡㄢㄣㄤㄥㄦㄧㄨㄩ"];

const got = [];
for (let i = 1; i <= ALL.length; i++) {
  const r = await fetch(`${FROM}audio/F${i}.WAV`);
  const b = Buffer.from(await r.arrayBuffer());
  if (!r.ok || b.toString("latin1", 0, 4) !== "RIFF") {
    throw new Error(`F${i}.WAV: ${r.status}, not a recording. Nothing was written.`);
  }
  got.push(b);
}
const dir = join(ROOT, "vendor", "zhuyin");
await mkdir(dir, { recursive: true });
for (const [i, b] of got.entries()) {
  await writeFile(join(dir, `${i + 1}.wav`), b);
}
await writeFile(join(dir, "check.html"), `<!DOCTYPE html><html lang="zh-TW"><meta charset="utf-8"><title>Check the recordings</title>${ALL.map((z, i) => `<p style="font-size:32px">${i + 1} ${z} <audio controls src="${i + 1}.wav"></audio></p>`).join("")}`);

const swap = async (f, a, b) => {
  const s = await readFile(join(ROOT, f), "utf8");
  if (!s.includes(b)) {
    await writeFile(join(ROOT, f), s.replace(a, () => b));
  }
};
await swap("src/zhuyin.ts", "const ZY_AUDIO = false;", "const ZY_AUDIO = true;");
await swap("THIRD_PARTY_NOTICES.md", "\n## Fonts", `\n## Recordings in \`vendor/zhuyin/\`

The sounds of the 37 zhuyin symbols are from the [Manual of the Phonetic Symbols of Mandarin Chinese](${FROM}index.html)
by the Ministry of Education, Taiwan, under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Unchanged but for the file names.

## Fonts`);
console.log(`37 recordings, ${Math.round(got.reduce((n, b) => n + b.length, 0) / 1024)} KB. Open vendor/zhuyin/check.html, listen to each, delete that page, then commit.`);
