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

<img src="docs/readme/today-phone-light.png" alt="Today on a phone, light theme: the ticket for 淡水 R28 on the red line, and the next stations" width="250">&nbsp;
<img src="docs/readme/trip-phone-light.png" alt="Trip on a phone: the Taipei Metro map with the red line you ride" width="250">&nbsp;
<img src="docs/readme/today-phone-dark.png" alt="Today on a phone, dark theme" width="250">

<img src="docs/readme/today-pc.png" alt="Today on a computer, dark theme: the ticket, the next stations, the map round where you are and this week's answers" width="780">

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

- **The app picks the question:** in the six books a review starts with a word's meaning, then asks it by ear, by its pinyin and
  by its characters, as it is known better. Missed, it comes back a little later with an easier question.
- **Three directions:** type the hanzi, the pinyin or the English, with progress kept for each; a sentence mode too.
- **Forgiving grading:** synonyms, small typos, pinyin syllable by syllable, zhuyin.
- **Spaced repetition:** FSRS-5 or a simple step ladder, a daily limit, undo, lessons by tag, leech handling.
- **Help when stuck:** hints, tone colours, pinyin over hanzi, stroke order, example sentences with pinyin and meaning.
- **Drills:** a tone ear drill, a measure word drill (一＿書 → 本), listening, writing new words by hand.
- **Offline first:** everything runs and saves on the device; the six books install from the site.
- **Optional sync:** sign in with Google, or use a sync code (no account anywhere else needed), to keep progress on all your devices, or move it with a backup file.
- **Trip and Stamps:** each book is a real Taipei Metro line and each lesson a real station, on a map you can pan and zoom; a stamp for each finished station (with a 滿分 seal on a perfect ride), milestones, a streak, a calendar, light and dark themes.
- **Private:** no ads, no tracking; see [PRIVACY.md](PRIVACY.md).

## Tech stack

- **App:** strict TypeScript, no framework, plain scripts built into `dist/`; IndexedDB storage; a service worker
  for offline use; Anki `.apkg` files read in the browser (sql.js, JSZip, fzstd); stroke order by hanzi-writer.
- **Hosting:** Cloudflare Workers static assets (each push gets a preview link; a release goes live after it passes).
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
wrangler.toml     the site on Cloudflare: a Worker with only static assets, serving dist/ (CI publishes it)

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
  train.ts          the train window: the LED board (下一站 …) and the view outside, by Taipei's clock and weather
  tone-drill.ts     tone ear drill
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
  lesson-steps.ts   the lesson on screen, stop by stop: its line, a word, a check, the dialogue, a rule, a question, the end
  zhuyin.ts         the zhuyin branch: bopomofo in ten optional stops on the lesson screen (symbols, what to watch for, typing on the Taiwanese keyboard)
  stop.ts           Stop: a review, the side trip or the book review, as a test that stamps the station
  ride.ts           Home's ride: what Depart does, stop by stop (today's pieces of the lesson, then the reviews due)
  day.ts            the day's plan: minutes in, a list of lesson pieces and a number of reviews out; kept for the day
  met.ts            words met in a lesson become review cards, due the next day; five a day of lessons done before
  book-pages.ts     Book pages: a lesson's book pages, for accounts the admin allowed or invited; kept offline once opened; two pages on a wide screen, fit width, go to page, magnifier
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
  shell.ts          tabs (Home, Trip, Stamps, Settings), banners, loading and error screens, first run
  change-ride.ts    the Change ride sheet: minutes a day, what is asked, stations; a deck of your own sets its numbers
  all-stats.ts      All stats, behind the flame: minutes a day, each skill, the trickiest words and a ride of them
  setup.ts          setting up: how much you know, how long a day, a look at tones and a short
                    tone drill, the 3-word first ride, Settings › Set up again
  guide.ts          beginner's guide: welcome tour of the tabs and Depart, first-ride tips with a spotlight, one-time tips (Home's ride, Change ride), Settings › Beginner's guide chapters (install, tabs, rides, stamps, typing, sign-in) with Show me
  main.ts           start-up
  types.d.ts        the types the scripts share (cards, progress, the review log…); the account API's come from
                    shared/api.ts
  dom-ids.d.ts      every element id in index.html with its type (made by `npm run typecheck`, don't edit)
  sw.ts             the service worker (offline cache); the build fills in its VERSION and file lists
vendor/           third-party libraries, loaded only when needed; zhuyin/ holds the 37 symbol recordings (Ministry of Education, CC BY 4.0)
  jszip.min.js, fzstd.js, sql-wasm.js, sql-wasm-binary.js   for importing Anki decks
  hanzi-writer.min.js                                        for stroke order
fonts/            the web fonts, self-hosted (made by `npm run fonts`, don't edit): fonts.css, files/, OFL.txt
train/            the views from the train window: v-*.json (32 views), s-*.json (a station's own part), made by
                  scripts/train-art.mjs from drawings kept outside this repo, don't edit
icons/            app and browser icons, made by `npm run icons` (scripts/icons.mjs) from one seal drawing
data/             deck-meta.json: each book word's part of speech and the people's names, for books installed before
                  v1.4.0, and corrections to the books' own mistakes (made by `npm run deck-meta` from decks/; run it
                  again when a deck there changes)
decks/            Anki decks (.apkg) that the app can install, and index.json listing them (run `npm run deck-index`
                  after changing a book). The build cuts each into parts under Cloudflare's 25 MiB file limit

── shared, server ──
shared/           api.ts: the account API's requests and answers, for both the app and server/
server/           the account server: a Cloudflare Worker + D1 database. Setup guide in server/README.md
  src/              the Worker (index.ts routes; auth, sync, reviews, errors, weather)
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
                  deck-meta.mjs: makes data/deck-meta.json from the books in decks/; deck-readings.json: the example
                  sentences' wrong readings it corrects
                  fetch-fonts.mjs: downloads the fonts from Google Fonts into fonts/
tests/            the app's tests (see the table below); helpers/, fixtures/ (a small deck), screenshots/ (CI's)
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

<details>
<summary>What each test file checks</summary>

| File | What it checks |
|---|---|
| `tests/docs.test.mjs` | Every command, workflow and secret has a description for the owner's guide; the out-of-date-docs warning names the right files |
| `tests/release.test.mjs` | Release check, no browser: versions match and follow the naming rules, every src/css file is in `index.html` and `CORE`, CHANGELOG has this version, fonts are all there; the build keeps every line and column, refuses what it can't blank out, and cuts books into parts; CI previews the site before making it live; the API accepts the site's addresses |
| `tests/test-shards.test.mjs` | CI's split of the test files between machines (`scripts/test-shards.mjs`): balanced by each file's last time, no more machines than help (at most 9 a browser, free), new files guessed, times averaged run to run; Next waits for the quick checks, the database and a release for every machine; browser tests run in Playwright's image of the `package.json` version |
| `tests/test-close.test.mjs` | Test browsers close by themselves (`scripts/test-close.mjs`): a test program that hangs, or whose starter is gone, ends with its browser; only browsers nothing runs any more are swept up |
| `tests/whats-new.test.mjs` | What's new: only lines for people using the app reach `js/changelog.js`; the note shows once after an update (not on a first install), and Settings lists every version |
| `tests/idcard.test.mjs` | Your card on Home: it turns over, studying earns cards (older days count), a card not earned can only be looked at, the name, photo and stamp you pick, Edit card on a small phone |
| `tests/storage.test.mjs` | A v1 database upgrades (the review log store is added); a future storage version opens without losing data |
| `tests/grading.test.mjs` | Every meaning, pinyin and zhuyin in the six books: right answers in any normal form are accepted, wrong ones aren't |
| `tests/setup.test.mjs` | Setting up: the two questions and Try it, the defaults of every Skip, tones and the short drill, the 3-word first ride, Set up again, Settings › Cards ask for |
| `tests/shell.test.mjs` | Tabs and the PC sidebar, back from a tab, the first run (its steps, pick a line, pace, Depart), banners, the error screen |
| `tests/study.test.mjs` | Sessions, FSRS and Simple scheduling, undo, Back, lesson tags, the daily limit, flashcards, moving on to the next lesson |
| `tests/ride.test.mjs` | Home's ride: the lesson first (which one, where you stopped), then reviews, then new words; done for today, leaving midway, a lesson's end, many reviews piled up, back after a week, no lesson to open and why, the first run, a station's button, the stamp once every part is done |
| `tests/review-log.test.mjs` | Every answer is logged with grade, timing and FSRS state; Undo, Mark correct, flashcards, backup and restore |
| `tests/measure-words.test.mjs` | Measure word drill: the noun list matches the books, only lessons so far are used, no wrong choice that also fits |
| `tests/settings-and-backup.test.mjs` | Settings redraws, tone colours and zhuyin, saving and restoring a backup file |
| `tests/feedback.test.mjs` | Send feedback: message, kind, screenshot and the app details shown reach the server; empty refused; offline it waits and goes out once online. Help with my account: reachable signed out, three pictures, a sync code refused, Send again never sends twice |
| `tests/accent.test.mjs` | The accent colour: Auto, a ready colour, My own (sliders, code), every colour readable in light and dark, painted before the scripts run, the line's own pieces and green right answers left alone |
| `tests/tones.test.mjs` | The tone colours: the ready sets, From my accent, My own (one tone at a time, what looks alike), every set readable and told apart, the pitch line |
| `tests/settings-pages.test.mjs` | Settings as pages: every setting one or two taps away, back and Esc step back a page, the use-a-sync-code page checks the code as you type, centred and dark on PC |
| `tests/guide.test.mjs` | Beginner's guide: the welcome tour rings the real tabs once and can be taken again, the 4 first-ride tips show once, Skip tips turns them all off, the ride and Change ride tips, the guide's chapters two taps from Settings, read ones marked, tips shown again |
| `tests/accounts.test.mjs` | More than one account on a device: progress, notes and settings never mix, here or on the server, whatever happens (offline, a sync cut off, closed halfway, two tabs, a book update, removing one, a reset) |
| `tests/accounts-safe.test.mjs` | The rarer ways to lose or mix them: a tab left open, the sandbox, an account deleted and made again, a lost list, a book update that fails for one of them |
| `tests/reset.test.mjs` | Reset all progress: what goes and what stays, on every device, offline ones and old versions too, and putting it back |
| `tests/sync.test.mjs` | Two devices and a second person syncing through the real server code, the review log included |
| `tests/pwa.test.mjs` | The site as CI publishes it, service worker on: installs with no missing file, works offline, an installed copy updates (Update ready, old cache removed, What's new), a deploy missing a file keeps the old version working, sign-in and sync |
| `tests/errors.test.mjs` | Error reports: sent once and counted, personal data removed (same rules as the server), at most five a visit, other sites' errors ignored |
| `tests/screens.test.mjs` | The key screens on a phone (home, answer card with the example's pinyin and meaning, Hint and More help, measure word drill, Settings): what must be on screen, then a screenshot compared with the last good one |
| `tests/devices.test.mjs` | Start a book and answer a card by tapping on an iPhone, an Android phone and a computer, with nothing wider than the screen |
| `tests/failures.test.mjs` | The account server down, slow, never answering, rate-limiting or answering garbage; GitHub refusing a download; a slow list of books; offline: studying keeps working, the message is plain, and sync catches up. A full phone: progress is held, said, and saved once there is room |
| `tests/data-safety.test.mjs` | Updating a book, saving answers quickly, and imported copies: progress and notes are never lost or mixed up |
| `tests/deck-list.test.mjs` | The list of books to install comes from the site, not GitHub's API, and the last list that worked is kept; a book kept in parts downloads as one file |
| `tests/marks.test.mjs` | Marks on the book pages: the marker, the eraser, undo; synced both ways with deletions, backed up, reset and put back, apart for each account, kept when access to the books goes, a full phone, and an older server |
| `tests/mark-notes.test.mjs` | Notes on the book pages: written, opened, moved, deleted and undone; one changed on two devices; the list and its jump to the page |
| `tests/mark-text.test.mjs` | Text boxes on the book pages: written on the page or on a phone's sheet, moved, made wider and larger, and undone |
| `tests/mark-pen.test.mjs` | The pen on the book pages: pieces, inks and widths, the eraser and undo stroke by stroke, synced both ways, and a stylus: only it writes, fingers move the page |
| `tests/mark-select.test.mjs` | Selecting on the book pages: one thing or a loop, strokes out of a piece, moved, sized, recoloured, copied, deleted and undone |
| `tests/help.test.mjs` | Hint, More help, Show answer: More help never gives the answer away, and stays on an iPhone-sized screen |
| `tests/word-info.test.mjs` | Word types and people's names: the label, its legend, the setting, older books getting the labels |
| `tests/draw.test.mjs` | "Draw after the answer": the practice pad under the answer |
| `tests/ios-tip.test.mjs` | The iPhone tip: shows once in an iPhone's browser with a book on it; never when opened from the Home Screen, on Android or a computer; waits for the Updated note; Sign in when accounts are on |
| `tests/preview-mark.test.mjs` | The preview link shows "Zhàntái Next" with its own manifest, icons, bar colour and a strip with version and build; the live address shows none of it; Settings shows the build |
| `tests/preview.smoke.mjs` | Not in `npm test`: CI runs it on the preview link before it can go live (`SITE_URL=… npm run test:preview`). On an iPhone and an Android phone: the new version shows with the preview strip, Book 1 installs from the site, three cards are answered, it opens offline, no errors |
| `server/test/api.test.ts` | Sign-in checks, data isolation, conflict rules, paging, input validation, rate limits, error reports, feedback |
| `server/test/marks.test.ts` | Marks and notes: two devices changing the same one, deletions, resets, backups, the limits, and that they go with the account |
| `server/test/help.test.ts` | Help messages: what is stored, the limits, sync codes refused, only the admin reads them, mark done, delete, and what the daily clean-up deletes |

</details>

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
If CI is red on `main`, `.github/workflows/ci-autofix.yml` re-runs the failed jobs once; still red, Claude fixes it
from a trimmed page of the errors (`scripts/ci-failure-summary.mjs`) as one commit on `main`, or opens an issue
(needs the `CLAUDE_CODE_OAUTH_TOKEN` secret; at most two tries per red push). Cheaper ways first: a failure already
in an open issue gets a comment, a runner or network failure only re-runs, a lint-only failure gets `eslint --fix`, a screenshot-only failure goes straight to an issue (baselines are never
changed automatically);
a fix that turns CI green is remembered by its failure's signature (`.github/autofix-known.tsv`, newest 50) and
shown to Claude as a hint if that failure comes back.
Other workflows: CodeQL code scanning (`codeql.yml`, each release push and weekly), Dependabot (`.github/dependabot.yml`, one
grouped PR a week per ecosystem), Lighthouse on the Next preview (`lighthouse.yml`, weekly and after a release),
and the D1 backup and its monthly restore test
(`d1-backup.yml`, `d1-restore-test.yml`). `npm run release-notes` drafts the next CHANGELOG section from the commits.
Tests never touch the internet: GitHub, Google and fonts are blocked, and the server runs locally on SQLite.

## License

The code is MIT licensed (see `LICENSE`). The decks and the libraries in `vendor/` keep their own terms: see
`THIRD_PARTY_NOTICES.md`. What the account feature stores is described in `PRIVACY.md`.
