# Zhàntái API

Accounts and synced progress for Zhàntái (站臺, was LearnTW): a Cloudflare Worker (TypeScript) with a D1 database (SQLite).
The app is a static site (Cloudflare static assets, `wrangler.toml` at the top of the repo); this is the only server.

## Setting it up (once, about 20 minutes)

You need Node.js 20 or newer, a free Cloudflare account and a Google account.

1. **Install the tools**

   ```
   cd server
   npm install
   npx wrangler login
   ```

2. **Create the database**

   ```
   npx wrangler d1 create learntw
   ```

   Copy the `database_id` it prints into `wrangler.toml`, then create the tables:

   ```
   npm run db:migrate
   ```

   Optional: the `BOOKS` and `AUDIO_1` to `AUDIO_5` databases in `wrangler.toml` (book pages and recordings, `src/books.ts`). Without
   them, take those blocks out:
   everything else works.

3. **Get a Google sign-in client ID** at https://console.cloud.google.com
   - Create a project (any name, e.g. LearnTW).
   - Open **Google Auth Platform** (called "OAuth consent screen" in some versions). Choose **External**, fill in the app name and your email.
   - Under **Audience**, add your own Google account and your friends' as **test users**.
     Alternatively, press **Publish app**: sign-in only asks for name and email, which needs no review from Google.
   - Under **Clients**, create a client of type **Web application**. Under **Authorized JavaScript origins**, add
     the site `https://zhantai-app.pages.dev`, its preview link `https://next.zhantai-app.pages.dev` and
     `http://localhost:8000`. No redirect URIs are needed.
   - Copy the **Client ID** (it ends in `.apps.googleusercontent.com`) into `GOOGLE_CLIENT_ID` in `wrangler.toml`.

4. **Deploy**

   ```
   npm run deploy
   ```

   It prints the API's address, e.g. `https://learntw-api.yourname.workers.dev`.
   Open `https://…workers.dev/health` in a browser: it should say `{"ok":true}`.

5. **Point the app at it**: in `src/config.ts` at the top of the repo, fill in `api` (the address from step 4) and
   `googleClientId` (from step 3). Push the site. Settings › Sync and save files now shows **Sign in with Google**.

6. **Move your progress over**: sign in on the device with your progress first, then on your other devices.
   Once every device shows "Synced", you can delete the `progress/` folder from the repo. (The old GitHub-file
   sync has been removed from the app; it also forgets any GitHub token saved on a device.)

Neither the client ID nor the API address is a secret: both are visible in the page by design. Who can read
what is decided by the server, from the signed-in session.

## Working on it

| Command | What it does |
|---|---|
| `npm test` | Runs the API tests on your machine (SQLite stands in for D1, real RSA signatures stand in for Google) |
| `npm run typecheck` | TypeScript check |
| `npm run db:migrate:local` then `npm run dev` | Runs the Worker locally on http://localhost:8787 with a local database. Set `api` in `src/config.ts` to that address while testing, and put `ALLOWED_ORIGINS="http://localhost:8000"` in `server/.dev.vars` (not committed) so the local site may call it. |
| `npx wrangler tail` | Live logs from the deployed Worker |
| `npm run errors` | The 30 newest error reports from the app (when, how often, version, message, file and line, browser) |
| `npm run errors:stacks` | The 5 newest with their stack traces |
| `npm run errors:clear` | Deletes every error report (after fixing them) |
| `npm run deploy` | Publishes changes. Run `npm run db:migrate` first when there is a new migration: new code against an old database fails |

### Deploying from CI

Once the repo has a `CLOUDFLARE_API_TOKEN` secret, every push to `main` that passes the tests applies new (add-only)
migrations and uploads the API as the Next API (`.github/workflows/test.yml`); a release deploys it live after the
owner's Approve (`.github/workflows/release.yml`). Without the secret those jobs are skipped with a note, and `npm run deploy` by hand still works (run `npm run db:migrate` before it, as CI does).

To make the token: Cloudflare dashboard › My Profile › API Tokens › Create Token › template **Edit Cloudflare
Workers**, then add the permission **Account › D1 › Edit**. Limit it to your account. Copy it into GitHub: repo
Settings › Secrets and variables › Actions › New repository secret, name `CLOUDFLARE_API_TOKEN`. If the token can
see more than one account, also add `CLOUDFLARE_ACCOUNT_ID` (shown on the Workers overview page).

The same token publishes the site (CI's "Preview site", then `release.yml` after the Approve): the site is a Worker
with only static assets, which **Edit Cloudflare Workers** covers. Optional narrower tokens: `CLOUDFLARE_SITE_TOKEN`
(Workers Scripts Edit only) for the preview and its cleanup, `CLOUDFLARE_D1_TOKEN` (D1 Edit only) for the backup and
the error digest; each falls back to `CLOUDFLARE_API_TOKEN`.

Each push to main also uploads this API as a version that is never live, on
https://next-learntw-api.iamlaggingsobad.workers.dev (`preview_urls`, alias `next`): the Next site talks to it.
`MIN_APP` (`[vars]`) turns away apps older than it with 426 (`src/app-version.ts`); empty by default.

### Rate limits

`wrangler.toml` sets three Cloudflare rate limiters: sign-in, 10 a minute per IP address (`AUTH_LIMIT`); every
other route, 300 a minute per IP address, checked before the session so made-up tokens can't hammer the database
(`IP_LIMIT`); and 120 a minute per user (`API_LIMIT`). Over the limit the API answers 429 with `Retry-After: 60`,
and the app shows "Couldn't sync: too many requests". `/health` is never limited. Error reports (`POST /errors`,
no sign-in) have their own limit: 10 a minute per IP address (`ERROR_LIMIT`); feedback (`POST /feedback`) 5 a minute
per IP address (`FEEDBACK_LIMIT`); help messages and their pictures (`/help`) 10 a minute per IP address
(`HELP_LIMIT`).

### Weather

`GET /weather` (no sign-in, `IP_LIMIT`) gives the sky over Taipei for the app's train window: `{ "sky": "rain" }`. The
Worker asks Open-Meteo (free for non-commercial use, no key, credited in the window's ⋯ menu) at most every 30 minutes
per running copy and keeps the last answer up to 3 hours; otherwise 503, and the app shows a clear sky. Nothing about
the person is sent on.

### Error reports

When the app hits an error nothing caught, `src/errors.ts` sends a short report to `POST /errors`
(`src/errors.ts`): the message, file and line, stack, app version and build
(e.g. `v1.12.0-next.7+abc1234`) and browser name. Each row also has a channel (live, next, wip, dev) taken from the
page's address, so the Next site's and phone previews' errors stay apart from the live app's (admin › Health filter).
Phone previews (`wip-*`) may send error reports and feedback and ask for the weather, nothing else. Emails, tokens, long numbers and
URL queries are removed on the device and again on the server. The same error adds to one row's count; only the
newest 500 rows are kept, none older than 90 days, and at most 100 new ones a day (so junk can't push real errors
out); no user, device or IP address is stored. Only the app's own site
may send them (`ALLOWED_ORIGINS`). Read them with `npm run errors` (needs `npx wrangler login`).

### Feedback

Settings › Send feedback (`src/feedback.ts`) posts to `POST /feedback` (`src/feedback.ts`), no sign-in: kind (bug,
idea, other), the message as typed, an optional screenshot (JPEG data URL the app made small, at most ~700 kB), app
version, build, browser and the app details the person left on (scrubbed). Same origins as error reports (phone
previews too, tagged `wip`). At most 50 new messages a day in all (429 after that; the app keeps it and retries), the
newest 1000 rows kept, screenshots only on the newest 100; the app's id per message makes retries a no-op. Table
`feedback` (migration 0008); read in the admin panel's Feedback tab (mark done, delete; logged).

### Help messages

Settings › Help with my account is the same form (`src/feedback.ts`), for someone who can't get in; it is also linked
from the sign-in and sync code pages. No sign-in, same origins as feedback. `src/help.ts`:
- `GET /help` says whether pictures can be added; `POST /help` stores the words (what they need, account name, how to
  answer, message, app details), `POST /help/pic` one picture of a message sent in the last hour, named by the app's own random id.
- Stored in a D1 database of its own, `zhantai-help` (binding `HELP`, `migrations-help/`), because `learntw` is backed up
  weekly into a git history that keeps everything. Never add it to that backup. No binding: 503, and the app says help
  messages are off. Setting it up: plan/OPERATIONS.md › Help messages.
- Limits: 3 messages a day per IP address (an IPv6 one by its /64; hashed, kept that day only), 20 a day in all; 3 pictures a message, JPEG, at
  most 700,000 characters each (about 525 kB); 200 pictures in all. When that is full, messages still arrive without
  pictures; an older one is never pushed out. A message that holds a sync code is refused.
- Read in the admin panel's Feedback tab (picture, mark done, reopen, delete; logged without the message's words).
  Nothing can be read back through this API, and nothing here touches an account.
- The admin panel's daily cron (`helpDaily`) deletes pictures within 7 days of "done" and 30 days of their coming, and the
  whole message within 90 days. D1 Time Travel can still bring rows back for 7 days.

### Reset all progress

`POST /me/reset` (`src/reset.ts`, `migrations/0013_reset.sql`) writes one row, whatever the account holds: `users.reset_at`.
Progress stored up to then no longer counts in pushes and pulls; `back` undoes it for 30 days (`RESET_DAYS`), then the admin
Worker's daily job deletes it, at most 10,000 rows a day. `RESET_NEXT = "test"` in `wrangler.toml` lets only Sandbox test
accounts reset on Next while the live API doesn't know resets.

### Storage limit

Each account may store up to 25 million characters (`USAGE_CAP` in `src/sync.ts`; all six books in every mode take
about 5 million). `users.used` keeps the count, updated by triggers (`migrations/0002_usage.sql`, and
`0003_reviews.sql` for the review log). A full account gets 413 "this account's online storage is full" on push;
pulling still works. The review log (about 150 characters an answer) stops being stored 5 million characters before
the limit (`REVIEW_ROOM` in `src/reviews.ts`), so it can never crowd out progress: the push still succeeds, says
`reviewsFull`, and the app keeps those answers on the device.

Marks and notes on the book pages are counted apart (`users.marks_n`, `users.marks_used`), kept by the API itself: at most
20,000 of them and 10 MB an account (`MARK_LIMITS` in `src/marks.ts`), 2,000 characters a note and 500 a text box. A mark
takes about 200 bytes and a handwritten character about 300, so 3,000 characters and 5,000 marks and notes come to 2 or 3 MB. A
push past the limit stores what fits and names the rest (`full`); the app says so before anything is written.

To change the database, add a new file in `migrations/` (e.g. `0002_add_x.sql`) and run `npm run db:migrate`, always
before deploying the code that uses it. CI applies new migrations on every push to main (with the admin panel), while
the live API is still the released code: so a migration only adds (tables, indexes, nullable or DEFAULT columns).
Anything else starts with `-- release-only` and waits for a release (`test/migrations.test.ts` checks).
Never edit a migration that has already run. The same rules hold for `migrations-help/` (database `zhantai-help`).

## How it works

```
 Phone / laptop (static site + IndexedDB)               Cloudflare
 ┌──────────────────────────────┐   HTTPS + Bearer token   ┌───────────────┐     ┌──────────┐
 │ study offline, saves locally │ ───── POST /sync/push ──▶ │    Worker     │ ──▶ │ D1 (SQL) │
 │ cloud.ts: what changed?      │ ◀──── GET  /sync/pull ─── │ src/index.ts  │ ◀── │          │
 └──────────────────────────────┘                           └───────────────┘     └──────────┘
          │  Google sign-in button gives an ID token (JWT)          ▲
          └──────────────── POST /auth/google ──────────────────────┘ checks Google's signature → session
```

**Offline first.** The app never waits for the server: answers are saved on the device and synced later
(on open, on return to the app, at the end of a session, and from Settings).

**Sign-in** (`src/auth.ts`). Google's button gives the app an ID token, a JWT signed by Google. The Worker checks
the RS256 signature against Google's published keys (cached), plus the issuer, the audience (it must be *our*
client ID, so a token made for another site is useless here) and the expiry. It then issues its own random
session token, valid 90 days and renewed on use. Only a SHA-256 hash of the token is stored.

**Sync codes** (`src/code.ts`). An account without Google: `POST /auth/code/new` makes it and answers with a
20-character code (95 random bits and a check character), shown once; only its SHA-256 hash is stored.
`POST /auth/code` signs another device in with it; `POST /me/code` replaces it (other code devices are signed out);
`POST /me/google` links Google to it. New code accounts are limited per IP address and per day, and empty ones are
deleted after 30 days. Details in `plan/ARCHITECTURE.md` (Accounts and sync).

**Admin panel** (`src/admin/`, `wrangler.admin.toml`). A second Worker, `zhantai-admin` (was `learntw-admin`), on the same database and its
own workers.dev address, behind Cloudflare Access (only the owner's email, one-time PIN). The Worker checks Access's
signed JWT again itself (`src/admin/access.ts`), and refuses everything until its secrets are set. It shows accounts
(emails masked, click to show; logged), usage, app errors and failed syncs, and can make a new sync code, unlink
Google, sign out everywhere, block, delete (undoable for 7 days; a daily cron wipes it), clean up junk code accounts,
export an account's data, and pause sync. "Recover code" helps someone who lost their sync code: find the account by
nickname, check what only the owner knows (books, practice days, devices; logged), then make a new code with a sign-in
link (`APP_URL`). "Sandbox on Next" hands out a signed link that unlocks the app's testing panel on Next for the
owner's device (`src/admin/sandbox.ts`, secret `SANDBOX_KEY`); with it the device also reads the book pages
without an account (`SANDBOX_PUB`). "Invite a friend to the books" makes a link that lets one account read them. Every action goes to `admin_log`. `ADMIN_ACTIONS = "off"` makes it
read-only. Setup: `plan/OPERATIONS.md` › Admin panel.

**Isolation.** Every table's primary key starts with `user_id`, and every query takes the user id from the
session, never from the request. Tested: a user id sent in a request body is ignored.

**Sync and conflicts** (`src/sync.ts`). The app sends only rows whose fingerprint changed since the last sync.
Conflicts are settled per row inside a single SQL upsert, so requests can arrive in any order, or twice:

| Data | Rule | Why |
|---|---|---|
| Card progress | later answer time wins, then more reviews | last-writer-wins per card, never per file. A word only met in a lesson has no time and no answers, so any real answer beats it |
| Notes | later edit wins | |
| Lesson progress, the card on Home | kept as notes of two made-up decks (`LSN_DECK`, `PICK_DECK` in `src/cloud.ts`): one row per device and lesson, the app adds them up; a choice is one row, the latest wins | no table of their own: export and Delete account already cover them, and older apps skip them |
| Answers per day | one row per device, totals are sums | two devices studying the same day add up instead of overwriting |
| Stamps | earliest date wins | |
| Review log | each answer has its own id, made on the device: a row is stored once; only an edit of that answer (Undo, "Mark correct", with a higher edit count `v`) replaces it, and its time never changes | append-only, so two devices' logs simply add up. What was asked is its mode, or `l` for a word only heard (`REVIEW_MODE_RE`); an unknown one refuses the whole push, so the server learns a new one first (`src/reviews.ts`, `GET /sync/reviews`) |
| Marks and notes on the book pages | one row a mark, with the id its device gave it. Its place and look: the later change wins. Its text, changed on two devices: the later stays, the other becomes a note under it. Erased strokes add up; a mark deleted by a device that hadn't seen its latest change stays | nothing written is ever lost (`src/marks.ts`, `POST` and `GET /sync/marks`) |

Pulls are incremental (`updated_at > since`) with keyset pagination over `(updated_at, deck, mode, card)`, so
large first syncs come in pages without skipping or repeating rows. The app keeps a 10-second overlap on `since`;
since every merge is idempotent, re-reading a row is harmless.

**Limits.** Request bodies are capped (2 MB, 2,000 items per push), every field is validated before it reaches
SQL, and all SQL uses bound parameters. The free plans (Workers: 100,000 requests/day; D1: 100,000 rows
written/day, 5 GB) cover far more than a study group needs.

**Ideas for later:** syncing settings, storing imported decks in R2, and a sync code for people who don't use Google.
