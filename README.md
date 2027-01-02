<div align="center">

<img src="docs/readme/logo.svg" alt="站臺 Zhàntái logo: six Taipei Metro lines running through a 站 station tile" width="320">

# 站臺 · Zhàntái

**你的中文月台 · Your platform to Taiwan Mandarin.** Learn Traditional Chinese one metro stop at a time.

See a word, type its hanzi, pinyin or English, and spaced repetition brings it back at the right time.<br>
Built on the Anki decks of *A Course in Contemporary Chinese* (books 1–6), each book a real Taipei Metro line.

[![Tests](https://github.com/iamlaggingsobad/zhantai/actions/workflows/test.yml/badge.svg?branch=main)](https://github.com/iamlaggingsobad/zhantai/actions/workflows/test.yml)
[![Version](https://img.shields.io/github/v/tag/iamlaggingsobad/zhantai?label=version&sort=semver)](CHANGELOG.md)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

### [Open the app →](https://zhantai-app.pages.dev/)

Free · no account needed · works offline · installs on iPhone, Android and PC

<img src="docs/readme/lines.svg" alt="" width="100%" height="6">

<br>

<img src="docs/readme/today-phone-light.png" alt="Home on a phone, light theme: your card, today's ride at 淡水 R28 and the Depart button" width="250">&nbsp;
<img src="docs/readme/trip-phone-light.png" alt="Trip on a phone: the Taipei Metro map with the red line you ride" width="250">&nbsp;
<img src="docs/readme/today-phone-dark.png" alt="Home on a phone, dark theme" width="250">

<img src="docs/readme/today-pc.png" alt="Home on a computer, dark theme: your card, today's ride, the word of the day, the timetable and the map round where you are" width="780">

</div>

## Six books, six lines

Each book rides a real Taipei Metro line in its real colour, and each lesson is a real station with its code.

| Book | Line | |
|:-:|---|---|
| 1 | <img src="docs/readme/line-R.svg" alt="紅 R" height="22" align="absmiddle"> **淡水信義線** | Tamsui-Xinyi Line |
| 2 | <img src="docs/readme/line-G.svg" alt="綠 G" height="22" align="absmiddle"> **松山新店線** | Songshan-Xindian Line |
| 3 | <img src="docs/readme/line-BL.svg" alt="藍 BL" height="22" align="absmiddle"> **板南線** | Bannan Line |
| 4 | <img src="docs/readme/line-O.svg" alt="橘 O" height="22" align="absmiddle"> **中和新蘆線** | Zhonghe-Xinlu Line |
| 5 | <img src="docs/readme/line-Y.svg" alt="黃 Y" height="22" align="absmiddle"> **環狀線** | Circular Line |
| 6 | <img src="docs/readme/line-BR.svg" alt="棕 BR" height="22" align="absmiddle"> **文湖線** | Wenhu Line |

The free lines, with their own city maps, are for decks of your own. Importing them is locked for now (coming later); decks already imported still ride.

## Features

- **One ride a day:** pick 10, 20 or 40 minutes. Depart on Home takes you through your lesson first, then the reviews
  due.
- **Start where you are:** setting up asks whether you have learned Chinese before; pick your lesson from a list or find
  it with twelve words. "I know this word" and a test that skips a lesson move you on.
- **A view from the train:** your ride passes Taipei scenes by the city's time and weather and arrives at a platform.
  It can be turned off.
- **Book lessons and pages**, for accounts the owner lets in (the books are not in this repo): dialogues, words, grammar
  (with the mistakes the book warns about), tones, how characters are built, extras such as culture and maps, speaking
  practice and checked exercises with the recordings, and the pages themselves with a marker, pen, text boxes and notes.
- **Practise:** a tab with the drills, the lessons' extras and things to look up, open on any words from the start.
- **Zhuyin:** bopomofo in ten short, optional stops, with the sound of each symbol.
- **The app picks the question:** in the six books a review starts with a word's meaning, then asks it by ear, by its pinyin and
  by its characters, as it is known better. Missed, it comes back a little later with an easier question.
- **Three directions:** type the hanzi, the pinyin or the English, with progress kept for each; a sentence mode too.
- **Forgiving grading:** synonyms, small typos, pinyin syllable by syllable, zhuyin.
- **Spaced repetition:** FSRS-5 or a simple step ladder, a daily limit, undo, lessons by tag, leech handling.
- **Help when stuck:** hints, tone colours, pinyin over hanzi, stroke order, example sentences with pinyin and meaning.
- **Drills:** a tone ear drill, a measure word drill (一＿書 → 本), listening, and Writing: watch a word's strokes, trace
  them, then write it from memory.
- **Offline first:** everything runs and saves on the device; the six books install from the site.
- **Optional sync:** sign in with Google, or use a sync code (no account anywhere else needed), to keep progress on all your devices, or move it with a backup file.
  More than one account fits on a device, and progress can be reset (with 30 days to put it back).
- **Trip and Stamps:** each book is a real Taipei Metro line and each lesson a real station, on a map you can pan and zoom; a stamp book with each finished station's stamp (and a 滿分 seal on a perfect ride), milestone and whole-book stamps.
- **Yours:** an ID card to earn and change, train tickets, stamp book covers, your own order and pins for your lines,
  accent and tone colours, a streak, a timetable, light and dark themes.
- **Private:** no ads, no tracking; see [PRIVACY.md](PRIVACY.md).

## Tech stack

- **App:** strict TypeScript, no framework, plain scripts built into `dist/`; IndexedDB storage; a service worker
  for offline use; Anki `.apkg` files read in the browser (sql.js, JSZip, fzstd); stroke order by hanzi-writer.
- **Hosting:** Cloudflare Pages (each push gets a preview link; a release goes live after it passes).
- **Accounts (optional):** a Cloudflare Worker with a D1 (SQLite) database, Google sign-in or a sync code ([server/README.md](server/README.md)).
- **Tests:** node:test and Playwright in Chromium and WebKit (iPhone), run by GitHub Actions on every push.

## Run it locally

You need Node.js 22.5 or newer and git.

```
git clone https://github.com/iamlaggingsobad/zhantai.git
cd zhantai
npm install
npm run serve      # builds the site into dist/ and serves it, rebuilding on save; open the address it prints
npm run preview:phone -- <name>   # uploads it, unpushed, to a link to open on a phone
```

Local copies keep their own progress, separate from the live site. With `src/config.ts` left empty there are no
accounts: everything stays on the device. To run the account server too, see [server/README.md](server/README.md).
Tests are under [Tests](#tests) below.

## For contributors

The rest of this file is the map of the code, how to make a change, and the test list.

### Folders

<details>
<summary>The map of every folder and file</summary>

The top level is what the site serves (CI publishes the built copy in `dist/` to Cloudflare, with the same paths),
plus the account server, the build and the tests. Unfinished work lives on local `wip/<topic>` branches, not in folders.

```
README.md, CHANGELOG.md   this file; every version's changes (the app's What's new is made from it)
LICENSE, THIRD_PARTY_NOTICES.md, PRIVACY.md
                          licences, and what the account feature stores (published with the site)
docs/readme/              this file's logo, line strip and screenshots (not part of the site)

── the site ──
index.html        the page: markup only, loads the styles and scripts below
manifest.json     app name, colours and icons for "Install app" / "Add to Home screen"
manifest-next.json the same for the preview link ("Zhàntái Next", gold icons; src/preview.ts switches to it)
_headers          response headers Cloudflare adds to every file (no framing by other sites)

css/              styles, loaded in this order
  base.css          colour tokens (light/dark), base elements, animations
  controls.css      buttons, inputs, collapsible sections
  home.css          header, Home (your card, the ride), the first run's ticket, book list, timetable, stamp-book row, What's new and the iPhone tip
  forms.css         switches, steppers, chips
  deck.css          deck screen, statistics panels, import screen
  line.css          the line page, its sheets, and the tickets
  quiz.css          question card, answers, pinyin over hanzi
  ask.css           a review and the tone drill: the word, the answers, the strip with the word before
  stats.css         All stats and the trickiest words
  page-turn.css     a book whose pages turn
  stamps.css        stamps, Stamps tab, Trip map, end-of-session screen
  overlays.css      stroke order, dialogs, toasts, Settings pages, beginner tips and guide
  practise.css      the Practise tab
  shell.css         tabs (bottom bar, PC sidebar), banners, loading screen, first run, error screen
  books.css         the Book pages reader (one page or two, magnifier)
  marks.css         marks and notes on the book pages: the tools and what they leave on a page
  lesson.css        the interactive lessons
  train.css         the train window: the header of word practice, lessons and tests
  type.css          which font goes where (Source Serif 4, Source Sans 3, Noto Serif TC; files in fonts/)

src/              app code in TypeScript; the build makes js/<name>.js of each, loaded in this order (later files
                  use earlier ones; they share one global scope, so they are plain scripts, not modules)
  config.ts         where the account server is (empty = no accounts, progress stays on the device)
  errors.ts         error reports: sends uncaught errors (scrubbed, counted, capped) to the server's /errors
  core.ts           shared helpers, app state, settings storage, on-demand library loader
  tones.ts          pinyin syllables and tones, pinyin → zhuyin, tone colours
  fsrs.ts           FSRS scheduler (the "Simple" step ladder lives in answer.ts)
  sfx.ts            sound effects, all made in code in the browser (chimes, UI sounds, paper and wood)
  db.ts             IndexedDB storage (decks, audio, progress, daily log, review log)
  anki-import.ts    reading .apkg / .txt / .csv / .tsv decks
  stats.ts          audio playback, quiz modes, per-deck statistics
  word-info.ts      word types (part of speech) and their legend, the People's names setting
  metro-map.ts      the Taipei Metro map's layout, traced from the official map (lines, bends, tags, name spots)
  metro.ts          the metro data: the six Taipei Metro lines the books ride (stations, codes, colours, the
                    station of each lesson), the free lines other decks ride with their city maps, Taiwan's outline
  own-stamps.ts     the app's own stamps (icons/stamps): the milestones, a whole book, a deck you added; the book, a lesson and the end of a ride draw the same ones
  card-art.ts       the cards themselves: parodies of real metro cards, drawn here (no real logos)
  card-pics.ts      the pictures for the card's back: mascots, animals, food and things, all drawn here
  idcard.ts         your card on Home: it turns over, cards earned by studying, Edit card (Home, or Settings › Your things)
  board.ts          Your lines on Trip: its rows open in place, one at a time
  line-order.ts     Your lines: the order you give them and their pins (hold or pull a line, its menu, the title's ⋯)
  led.ts            the LED boards' sideways slide: a lesson's sign on Next and Back, the month on Home's timetable
  home.ts           Home (your card, the word of the day, the timetable) and Trip (the books), the line page's header
  accent.ts         the accent colour (Settings › Accent colour): Auto takes the line you ride, or any colour, adjusted to stay readable
  tone-colours.ts   the tone colours (Settings › Tone colours): four ready sets, one from the accent or five of your own, and the pitch line
  dialog.ts         in-app dialogs (instead of alert / confirm / prompt)
  book-covers.ts    the stamp book's covers, after real Taiwanese stamp books, Change cover (also Settings › Your things), the owner's name and signature
  page-turn.ts      a book whose pages turn: the stamp book, ready for the book reader
  stamps.ts         stamps and the Stamps tab
  stamp-art.ts      the real station stamps: fetched from the server, kept for offline
  map-move.ts       how Trip's map moves by itself: to a line opened in Your lines, and back out
  line-page.ts      the line page: the line to hold and slide, the station's ticket, one main button for what's next, its
                    parts, the words board, All stations
  line-ticket.ts    its ticket in ten designs after real ones (three free, seven earned), and Your ticket (Settings › Your things, ⋯) to pick one
  ticket-art.ts     five of the tickets, drawn here (no photos, no real logos)
  trip.ts           the Trip tab's map: the Taipei Metro (pan, zoom, a line's panel, with the ticket and next step of the
                    station picked), each free line's city map, and 全台 for all of Taiwan
  session-end.ts    the end of a ride, of one stop on it, of practice and of a drill
  answer-help.ts    answer breakdown, pick-the-hanzi, practice modes, note drawer
  session.ts        starting a session: lessons, pinyin over hanzi, theme, strokes, examples
  train.ts          the train window: the LED board (下一站 …) and the view outside, and what happens there by chance
  train-light.ts    its light: the sky, weather and colours by Taipei's clock and weather, or the scene picked in Settings
  tone-drill.ts     tone ear drill
  stroke-drill.ts   writing (stroke mode): watch, trace, then write words from memory, learned ones or any picked on Practise; no review date moves
  measure-words.ts  measure word drill (一＿書 → 本), and which measure words go with which of the books' nouns
  quiz.ts           showing cards, the help button
  ask.ts            the reviews of the six books: the app picks each word's question (meaning, listening, pinyin, writing); one switch, ASK4, turns it off
  grading.ts        checking answers
  answer.ts         recording answers, showing the result
  draw.ts           "Draw after the answer": the ungraded stroke pad (and its stroke order) under each answer
  navigation.ts     Android / browser back button
  settings.ts       settings toggles, deck actions
  settings-sheet.ts the Settings sheet: first page (account card, then groups: Learning, Look and sound, Your things, Lessons and book pages, Help, Testing) and a page per row (Study plan, Cards and answers, Pinyin and zhuyin, Accent colour, Sound and motion, Full access, Beginner's guide, Send feedback, About and updates, Sync and backup); side by side on a computer
  save-file.ts      export / import save files
  deck-install.ts   installing the books: the list from decks/index.json, the files from the site
  cloud.ts          accounts (Sign in with Google, or a sync code with its QR link) and syncing progress with the server
  reset.ts          Settings › Reset all progress: starts over on every device, and puts it back within 30 days
  accounts.ts       more than one account on a device: switch, add, remove, each with its own progress
  lesson.ts         Lesson: loads a book lesson, its words, pictures and recordings, and checks answers; same access as Book pages
  lesson-ink.ts     the stamps in a lesson: right, wrong and milestones, and the wooden ones that press them
  people.ts         the books' people: met before their first dialogue, their faces in it, "Who is this?"
  lesson-steps.ts   the lesson on screen, stop by stop: its line, a word, a check, the dialogue, a rule, a question, the end
  tone-rules.ts     tones that change (你好, 不, 一, the light tone): a card and two questions after the words of Lessons 1 and 2, or of a lesson that brings its own; and how pinyin is spelled, Lessons 3 to 8
  char-parts.ts     how characters are built and came about (strokes, layouts, components, 35 radicals, old scripts, the six kinds): a card and two questions after a dialogue, Book 1 Lessons 1 to 6, and punctuation in Lesson 7
  extra-cards.ts    what else a book has (culture, useful words, maps, questions): cards that come with the lesson, before or after a dialogue or words, and “I can…” at its end
  practise.ts       the Practise tab: one pick (Home offers it too once the day is done), the drills (on the words met, one lesson's or the whole book's), extra questions and short reads from the lessons, grammar, tones and characters to look up; extras are also at their station and after their part in the lesson
  mrt-trip.ts       the drawing of an extra card with a metro trip: the stretch of the two lines it needs, with every name
  zhuyin.ts         the zhuyin branch: bopomofo in ten optional stops on the lesson screen (symbols, what to watch for, typing on the Taiwanese keyboard)
  stop.ts           Stop: a review, the side trip or the book review, as a test that stamps the station; also a test that skips a lesson
  ride.ts           Home's ride: what Depart does, stop by stop (today's pieces of the lesson, then the reviews due)
  day.ts            the day's plan: minutes in, a list of lesson pieces and a number of reviews out; kept for the day
  met.ts            words met in a lesson become review cards, due the next day; five a day of lessons done before or skipped with a test, and of the last ones skipped
  start-lesson.ts   the lesson a book is started at: what comes next from there, and the list to pick it from (setting up, Change ride)
  book-pages.ts     Book pages: the textbooks and workbooks from cover to cover, for accounts the admin allowed or invited; a lesson's pages are kept offline once it is reached; two pages on a wide screen, fit width, go to page, magnifier
  book-audio.ts     Book audio: a play button at each recording's mark on a book page, a player (skip, a bar to drag, speed, repeat, lock screen) that goes on through page turns, and "Download this book" (every recording of a book, for offline)
  marks.ts          Marks and notes on the book pages, how they are kept: on the device, synced, in backups; each account's own
  mark-tools.ts     the tools on a book page: the bar, undo and redo, the marker (along the lines of text where they are known) and the eraser
  mark-notes.ts     notes on a book page (a pin that opens), and the list of everything written in the book
  mark-text.ts      text boxes on a book page, for the exercises, in four sizes
  mark-pen.ts       the pen on a book page: strokes, the pieces they make, and rubbing them out
  mark-select.ts    selecting what is on a book page, one thing or a loop around several: move, size, colour, copy, delete
  feedback.ts       Settings › Send feedback (message, screenshot, app details; waits offline, sent to the server's /feedback) and Help with my account (which account, how to answer, up to 3 pictures; sent to /help)
  (changelog.js     every version's changes, for What's new: made by the build from CHANGELOG.md)
  whats-new.ts      the "Updated to …" note after an update, and Settings › About and updates (What's new)
  preview.ts        marks the preview link (next-…, pr-N-…): "Zhàntái Next", its own icons, a gold strip with
                    the version and build. Same build as live, so it checks its own address
  ios-tip.ts        on an iPhone's browser, a one-time tip to add the app to the Home Screen (Safari can delete
                    a site's data after about a week without a visit)
  shell.ts          tabs (Home, Trip, Practise, Stamps, Settings), banners, loading and error screens, first run
  change-ride.ts    the Change ride sheet: minutes a day, what is asked, stations; a deck of your own sets its numbers
  all-stats.ts      All stats, behind the flame: minutes a day, each skill, the trickiest words and a ride of them
  setup.ts          setting up: learned Chinese before or not, how long a day, a look at tones and a short
                    tone drill, the 3-word first ride, Settings › Set up again
  word-check.ts     setting up, for someone who learned another way: twelve words that find the lesson to start at
  guide.ts          beginner's guide: welcome tour of the tabs and Depart, first-ride tips with a spotlight, one-time tips (Home's ride, Change ride), Settings › Beginner's guide chapters (install, tabs, rides, stamps, typing, sign-in) with Show me
  sandbox.ts        the testing panel (Settings › Testing, on a test device only): presets, fake date, test accounts
  main.ts           start-up
  types.d.ts        the types the scripts share (cards, progress, the review log…); the account API's come from
                    shared/api.ts
  dom-ids.d.ts      every element id in index.html with its type (made by `npm run typecheck`, don't edit)
  sw.ts             the service worker (offline cache); the build fills in its VERSION and file lists
vendor/           third-party libraries, loaded only when needed; zhuyin/ holds the 37 symbol recordings (Ministry of Education, CC BY 4.0)
  jszip.min.js, fzstd.js, sql-wasm.js, sql-wasm-binary.js   for importing Anki decks
  hanzi-writer.min.js                                        for stroke order
fonts/            the web fonts, self-hosted (made by `npm run fonts`, don't edit): fonts.css, files/, OFL.txt
train/            the views from the train window, one file a station (s-*.json), and what goes by (life.json), made by
                  scripts/train-art.mjs from drawings kept outside this repo, don't edit
icons/            app and browser icons, made by `npm run icons` (scripts/icons.mjs) from one seal drawing
data/             deck-meta.json: each book word's part of speech and the people's names, for books installed before
                  v1.4.0, and corrections to the books' own mistakes (made by `npm run deck-meta` from decks/; run it
                  again when a deck there changes); check-words.json: a few words of every lesson, for word-check.ts
decks/            Anki decks (.apkg) that the app can install, and index.json listing them (run `npm run deck-index`
                  after changing a book). The build cuts each into parts under Cloudflare's 25 MiB file limit

── shared, server ──
shared/           api.ts: the account API's requests and answers, for both the app and server/
server/           the account server: a Cloudflare Worker + D1 database. Setup guide in server/README.md
  src/              the Worker (index.ts routes; auth, sync, marks, books, errors, help, …)
  migrations/       the database schema, one numbered file per change (CI applies them before deploying)
  migrations-help/  the same for the help messages' own database (zhantai-help)
  test/             the server's tests

── build, tests ──
scripts/          build.mjs: builds the site into dist/ (`npm run build`)
                  changelog.mjs: the app's What's new from CHANGELOG.md (lines for people using the app only); a Next
                  build adds "Since v1.x.y" from the commits since the release (release-notes.mjs unreleased())
                  dom-ids.mjs: makes src/dom-ids.d.ts from index.html
                  docs.mjs: before a push, warns which docs the changes probably need
                  deck-index.mjs: makes decks/index.json, the list of books the app shows (`npm run deck-index`)
                  deck-meta.mjs: makes data/deck-meta.json and check-words.json from the books in decks/; deck-readings.json: the example
                  sentences' wrong readings it corrects
                  fetch-fonts.mjs: downloads the fonts from Google Fonts into fonts/
tests/            the app's tests; helpers/, fixtures/ (a small deck), screenshots/ (CI's)
.github/          CI: typecheck, tests, Next API, preview of dist/ on Cloudflare smoke-tested on phones; a release goes
                  live after Approve, then is tagged
dist/             the built site (`npm run build`, not in git): what CI publishes and the tests serve
```

</details>

### Making changes

1. Edit the file you need, then `npm run typecheck` (the app, its service worker, and the API types it shares with
   the server). `npm run build` makes the site in `dist/`; `npm run serve` builds and serves it, and rebuilds when you save.
2. If you add, rename or remove a file in `src/` or `css/`, also update the `<script>` / `<link>` list in
   `index.html` (a new `src/x.ts` is loaded as `js/x.js`). The service worker's lists are made by the build.
3. Bump `app-version` in `index.html` (for example `v1.0.0` → `v1.0.1`) so installed copies update; the build gives
   the service worker the same version. Fixes only bump the last number, new or changed things the middle one,
   breaking changes the first (the table is at the top of `CHANGELOG.md`). Also bump `LIBS` in `src/sw.ts` if a
   library or icon changed, and `FONTS` if fonts/ changed.
4. Add a section for the new version at the top of `CHANGELOG.md`; the build makes the app's What's new from it
   (`npm run changelog` shows what it will list). `npm test` checks steps 2–4.

### Tests

You need Node.js 22.5 or newer and git. The commands are the same on Windows (PowerShell), macOS and Linux.

```
npm install                 # once: TypeScript, Playwright and tsx
npx playwright install chromium webkit
npm run typecheck           # the types, without running anything
npm test                    # builds dist/, then tests the app in Chromium (Chrome on Android, Edge and Chrome on Windows)
npm run test:webkit         # the app, in WebKit (Safari's engine: every browser on an iPhone)
npm run test:screens        # only the screenshots of the key screens
npm run test:server         # the account server
```

Screenshot tests compare each key screen with the last good picture in `tests/screenshots/<system>-<browser>/`. Fonts
draw a little differently on each system, so only CI's (`linux-*`) are kept in git; a missing one is saved on the
first run. After a change to a screen on purpose, run with `UPDATE_SCREENSHOTS=1`, or take CI's new pictures from the
run's `screenshots-chromium-N` / `screenshots-webkit-N` artifacts (one per test machine; the screenshot tests run on one). Every picture and any difference image also land in
`test-results/screenshots/`.

Each test file starts with a comment saying what it checks (`tests/`, `server/test/`). `tests/preview.smoke.mjs` is
not part of `npm test`: CI runs it on the preview link (`SITE_URL=… npm run test:preview`).

GitHub runs all of them on every push (`.github/workflows/test.yml`); results show on the repo's Actions tab.
The app tests are split over several machines per browser, picked each run from how long each file took last time
(`scripts/test-shards.mjs`), so a run takes about as long as the slowest file plus setup. No setting to keep up: new
files are timed on their first run. Each machine runs two test files at once (the speed check alone). Every browser test runs in Playwright's own image, browsers ready
(`scripts/in-browsers.mjs`, the version from `package.json`, kept in GitHub's cache), so no machine waits on
installing them. A test file that fails runs once more (`scripts/test-ci.mjs`); if it passes then, the run passes
with a "Flaky test" warning naming it. A draft pull request runs the app tests in Chromium only; marking it ready
runs WebKit (iPhone) too, and it merges only after both pass. A change to READMEs only starts no run.
A newer push to `main` stops the older commit's app tests. Before a push, `scripts/hooks/pre-push` runs lint,
typecheck and the few tests that need no browser (turn it on once per clone: `git config core.hooksPath scripts/hooks`);
`npm run test:changed` runs only the tests your changes can break. `npm run ci:why` shows why CI is red.
On `main`, once lint, types and the server's tests pass, CI uploads the site as a preview (https://next.zhantai-app.pages.dev)
and smoke-tests it on phones (`tests/preview.smoke.mjs`); when every test has passed, it deploys the admin panel and the Next API. A new
`app-version` also releases (`release.yml`): after the owner's Approve the API and that same site version go live,
then it is tagged `vX.Y.Z`. See the comments at the top of the workflows.
If CI is red on `main`, `.github/workflows/ci-autofix.yml` re-runs the failed jobs once; still red, an automatic fixer works
from a trimmed page of the errors (`scripts/ci-failure-summary.mjs`) and pushes one commit to `main`, or opens an issue
(needs its token secret, see the workflow; at most two tries per red push). Cheaper ways first: a failure already
in an open issue gets a comment, a runner or network failure only re-runs, a lint-only failure gets `eslint --fix`, a screenshot-only failure goes straight to an issue (baselines are never
changed automatically);
a fix that turns CI green is remembered by its failure's signature (`.github/autofix-known.tsv`, newest 50) and
shown to the fixer as a hint if that failure comes back.
Other workflows: CodeQL code scanning (`codeql.yml`, each release push and weekly), Dependabot (`.github/dependabot.yml`, one
grouped PR a week per ecosystem), Lighthouse on the Next preview (`lighthouse.yml`, weekly and after a release),
and the D1 backup and its monthly restore test
(`d1-backup.yml`, `d1-restore-test.yml`). `npm run release-notes` drafts the next CHANGELOG section from the commits.
Tests never touch the internet: GitHub, Google and fonts are blocked, and the server runs locally on SQLite.

## License

The code is MIT licensed (see `LICENSE`). The decks and the libraries in `vendor/` keep their own terms: see
`THIRD_PARTY_NOTICES.md`. What the account feature stores is described in `PRIVACY.md`.
