/* The 37 recordings of single zhuyin symbols for the zhuyin branch (src/zhuyin.ts), once, on a computer that reaches the
   Ministry of Education's site and has ffmpeg: FFMPEG=<path to ffmpeg> node scripts/zhuyin-audio.mjs
   They are from its Manual of the Phonetic Symbols of Mandarin Chinese (國語注音符號手冊). The manual itself is CC BY-ND 3.0 TW,
   but its last page puts the recordings under CC BY 4.0. Its table plays F1 to F37 beside the symbols, in this order. The
   originals are stereo WAV files (5 MB); here they are mono MP3, all made about as loud. Writes vendor/zhuyin/1.mp3 to 37.mp3. */
import { spawnSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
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
let kb = 0;
for (const [i, b] of got.entries()) {
  /* the loudest point of the 16-bit sound, after the 44 bytes of the header */
  let top = 1;
  for (let k = 44; k + 1 < b.length; k += 2) {
    top = Math.max(top, Math.abs(b.readInt16LE(k)));
  }
  const r = spawnSync(process.env.FFMPEG || "ffmpeg", ["-loglevel", "error", "-i", "pipe:0", "-map_metadata", "-1", "-af", `volume=${(.7 * 32768 / top).toFixed(3)}`,
    "-ac", "1", "-ar", "32000", "-b:a", "64k", "-fflags", "+bitexact", "-f", "mp3", "pipe:1"], { input: b });
  if (r.status !== 0) {
    throw new Error(`${i + 1}: ffmpeg failed. ${r.error || r.stderr}`);
  }
  await writeFile(join(dir, `${i + 1}.mp3`), r.stdout);
  kb += r.stdout.length / 1024;
}
console.log(`${ALL.length} recordings, ${Math.round(kb)} KB`);
