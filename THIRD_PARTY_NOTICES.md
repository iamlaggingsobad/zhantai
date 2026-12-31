# Third-party notices

Zhàntái's own code is under the MIT License (see `LICENSE`). These parts come from other people and keep their own terms.

## Libraries in `vendor/`

| File | Project | License |
|---|---|---|
| `jszip.min.js` | [JSZip](https://stuk.github.io/jszip/) 3.10, by Stuart Knightley and contributors; includes [pako](https://github.com/nodeca/pako) | MIT or GPLv3 (used here under MIT); pako: MIT and Zlib |
| `fzstd.js` | [fzstd](https://github.com/101arrowz/fzstd), by Arjun Barrett | MIT |
| `sql-wasm.js`, `sql-wasm-binary.js` | [sql.js](https://github.com/sql-js/sql.js), SQLite compiled to WebAssembly | MIT; SQLite itself is public domain |
| `qrcode.min.js` | [QR Code Generator](https://github.com/kazuhikoarase/qrcode-generator) 2.0.4, by Kazuhiko Arase (minified). "QR Code" is a registered trademark of DENSO WAVE INCORPORATED | MIT |
| `hanzi-writer.min.js` | [Hanzi Writer](https://hanziwriter.org) 3.7, by David Chanin | MIT |

## Recordings in `vendor/zhuyin/`

The sounds of the 37 zhuyin symbols are from the [Manual of the Phonetic Symbols of Mandarin Chinese](https://language.moe.gov.tw/001/Upload/files/SITE_CONTENT/M0001/deploy/html_en/index.html)
(國語注音符號手冊) by the Ministry of Education, Taiwan, whose audio files are under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
Changed: turned into mono MP3 files and made about equally loud.

## Fonts

Stored in `fonts/` (downloaded from Google Fonts by `npm run fonts`; the app never calls Google for them):
Source Serif 4, Source Sans 3 and Noto Serif TC, all under the [SIL Open Font License 1.1](https://openfontlicense.org).
The licence text with each font's copyright line is in `fonts/OFL.txt`.

## Decks in `decks/`

The `ACICC_Book1`–`ACICC_Book6` decks are [Valentin Herrmann's Anki decks](https://valentin-herrmann.de/p/my-anki-decks-for-learning-chinese-v2/)
for *A Course in Contemporary Chinese* (當代中文課程, National Taiwan Normal University / Linking Publishing).
The vocabulary, example sentences, audio and stroke-order data in them belong to their respective authors and are
**not** covered by this repository's MIT License. They are included for personal study. Check the deck author's
terms before sharing them more widely; others can download the decks from his page and import them into the app.

## Services

Google Sign-In (Google Identity Services) and Cloudflare Workers / D1 are used under their providers' terms of service.
The train window's weather is from [Open-Meteo](https://open-meteo.com) (free for non-commercial use, CC BY 4.0).
