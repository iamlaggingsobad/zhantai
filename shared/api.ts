/* The account API's requests and answers, written once for both sides: the app (src/cloud.ts, src/errors.ts, through
   src/types.d.ts) and the server (server/src). Both are typechecked against these, so a field renamed or retyped on
   one side fails `npm run typecheck` instead of failing a sync on someone's phone.

   Types only: nothing here runs. The server still checks every value it is sent (server/src/http.ts), because a
   request can come from anything, including an older copy of the app. */

/* ---- sync: POST /sync/push, GET /sync/pull, GET /sync/reviews ---- */

/** A card's progress in one quiz mode, as it is synced and stored: plain numbers only (cleanRec in src/cloud.ts).
    b step on the Simple ladder, d due time, s times seen, r right in a row, w times wrong, t last answer time,
    tw times wrong in the tone drill; S D L the FSRS memory (stability, difficulty, last review time). */
export interface CardRec {
  b: number;
  d: number;
  s: number;
  r: number;
  w: number;
  t: number;
  tw?: number;
  S?: number;
  D?: number;
  L?: number;
}

/** A deck is known by its sync key (the name it was installed under), a card by "hanzi|pinyin|english". */
export interface SyncCard {
  deck: string;
  /** "c" (the old shared record), or the quiz mode: h/p/e combinations, "s:" for sentences */
  mode: string;
  card: string;
  rec: CardRec;
}

/** A note on a card. Two decks hold no notes but lesson progress and picks (LSN_DECK, PICK_DECK in src/cloud.ts). */
export interface SyncNote {
  deck: string;
  card: string;
  text: string;
  t: number;
}

/** One device's answers on one day. history: a day copied from another device (a first sync, a restored backup). */
export interface SyncDay {
  day: string;
  n: number;
  ok: number;
  history?: boolean;
}

/** A stamp in the stamp book and the day it was earned. */
export interface SyncStamp {
  k: string;
  day: string;
}

/** One answer in the review log (src/db.ts revOut, server/src/reviews.ts). */
export interface SyncReview {
  id: string;
  deck: string;
  /** what was asked: a mode as in SyncCard, or "l", the word only heard */
  mode: string;
  card: string;
  t: number;
  g: number;
  v: number;
  el: number;
  iv: number;
  ms?: number;
  S0?: number;
  D0?: number;
  S?: number;
  D?: number;
  x?: 1;
  /** restored from a backup file: stored at its own time */
  rs?: 1;
}

export interface PushBody {
  device: string;
  /** the device's Date.now() when it sent the push (older apps leave it out) */
  clock?: number;
  /** the app's version, e.g. v1.11.0 (shown in the admin panel; older apps leave it out) */
  app?: string;
  /** the build as the app shows it, e.g. v1.12.0-next.7+abc1234 (tells Next and previews from live; older apps leave it out) */
  build?: string;
  /** the reset of the account this device knows, 0: none (apps from before resets leave it out) */
  reset?: number;
  cards?: SyncCard[];
  notes?: SyncNote[];
  days?: SyncDay[];
  stamps?: SyncStamp[];
  reviews?: SyncReview[];
}

export interface PushResult {
  /** when the account's progress was last reset, 0: never. Later than the one sent: what was pushed counts as old
      progress, and this device starts over (older servers leave it out) */
  reset?: number;
  stored: number;
  /** how far the device clock was behind the server's (negative: ahead), 0 when close enough */
  skew: number;
  now: number;
  /** history days turned away: another device already reported them */
  skipped: string[];
  /** reviews stored (an app that sees no number knows the server doesn't keep the review log) */
  reviews: number;
  reviewsFull: boolean;
}

/** Other devices' answers for a day, added up. */
export interface PulledDay {
  day: string;
  n: number;
  ok: number;
}

export interface PullResult {
  now: number;
  /** as in PushResult; earlier than the one sent: the reset was undone */
  reset?: number;
  cards: SyncCard[];
  /** set when there are more cards: call again with after=next */
  next: string | null;
  /* the small tables come with the first page only */
  notes?: SyncNote[];
  days?: PulledDay[];
  stamps?: SyncStamp[];
}

/** GET /art: the private art this account may download (server/src/art.ts), with each file's hash */
export interface ArtList {
  /** type and body (base64) only when asked for with ?keys= */
  items: { key: string; etag: string; type?: string; body?: string }[];
}

/** part of a volume: a lesson (n), or something else (contents, word index) with its names; pages count from 1 */
export interface BookSection {
  n?: number;
  zh?: string;
  en?: string;
  from: number;
  to: number;
}

export interface BookVolume {
  /** changes when its pages do */
  rev: string;
  pages: number;
  sections: BookSection[];
  /** recordings: what their files are; audio/mp4 when it isn't said */
  mime?: string;
  /** recordings: the tracks printed on a page of the textbook or workbook, top to bottom: [track, y, x] with the middle
      of its mark's headphones (Book 1's grammar has none: after the heading), from 0 (top, left) to 1 */
  on?: Partial<Record<"t" | "w", Record<string, [track: number, y: number, x: number][]>>>;
  /** recordings: every track in order (b1a/001 is the first), also those on no page: [name as printed, seconds, bytes] */
  tracks?: [name: string, sec: number, bytes: number][];
}

/** GET /books: volumes by id, b1t = book 1 textbook, b1w = its workbook, b1m = its interactive lessons, b1a = its recordings; none when the account isn't allowed */
export interface BooksResult {
  vols: Record<string, BookVolume>;
}

/** POST /books/join: the code of an invite link (#books=…) */
export interface BookJoinBody {
  code: string;
}

/** POST /books/request: ask the admin for full access to the books and lessons */
export interface AccessRequestBody {
  /** 1 to 60 characters */
  name: string;
  /** up to 500 characters */
  note?: string;
}

/** GET and POST /books/request: where this account's request stands. approved: the account may read the books now */
export interface AccessRequestResult {
  status: "none" | "open" | "approved" | "declined";
  /** when it was sent, or answered (ms) */
  at?: number;
}

/** GET /books/pages?keys=b1t/051,b1t/052: WebP in base64 (b1m/001: lesson 1 as JSON, b1a/001: a recording, in base64). With &at=0, one page in pieces */
export interface BookPages {
  pages: Record<string, string>;
  /** the at of the next piece; none: that was the last */
  next?: number;
}

export interface ReviewsResult {
  now: number;
  reviews: SyncReview[];
  next: string | null;
}

/* ---- marks and notes on the book pages: POST and GET /sync/marks (src/marks.ts, server/src/marks.ts) ---- */

/** where a mark is and how it looks. Places are parts of the page, from 0 (left, top) to 1, so they hold at every size */
export interface MarkLook {
  /** which of the marker's or the pen's colours */
  c?: number;
  /** marker: the boxes it covers, [x, y, width, height] */
  b?: [number, number, number, number][];
  x?: number;
  y?: number;
  /** text box: its width */
  w?: number;
  /** text box: the size of its letters, in hundredths of the page's width */
  s?: number;
  /** handwriting: how wide the pen is (0 to 2), and how much larger than it was written */
  n?: number;
  f?: number;
}

export interface MarkData {
  look: MarkLook;
  /** what a note or text box says */
  text?: string;
  /** handwriting: each stroke's points x, y, x, y … in half thousandths of the page's width, from (look.x, look.y) */
  ink?: number[][];
  /** handwriting: the strokes that were erased */
  off?: number[];
  /** 1: the other text of a note that two devices changed at once */
  dup?: 1;
}

/** h marker, i handwriting, n note, x text box */
export type MarkKind = "h" | "i" | "n" | "x";

export interface BookMark extends MarkData {
  id: string;
  /** b1t/012: the volume and its page */
  page: string;
  k: MarkKind;
  /** when the text was changed (0: it has none), and when the look was */
  t: number;
  p: number;
  gone?: 1;
}

/** a mark as a device sends it */
export interface SyncMark extends BookMark {
  /** the t and p the server had when this device last saw it (0: never): what else changed meanwhile */
  bt: number;
  bp: number;
  /** from a backup file: only fills in what is missing or deleted */
  rs?: 1;
}

export interface MarksPushBody {
  device: string;
  clock: number;
  app?: string;
  /** as in PushBody */
  reset: number;
  marks: SyncMark[];
}

export interface MarksPushResult {
  now: number;
  reset: number;
  /** what the server has for each mark sent, and the notes made for texts that were changed on two devices */
  marks: BookMark[];
  /** marks that weren't stored, because the account has no room for more */
  full: string[];
}

export interface MarksResult {
  now: number;
  reset: number;
  marks: BookMark[];
  /** set when there are more: call again with after=next */
  next: string | null;
}

/** What an account can hold. The app keeps to it before anything is made; the server refuses the rest. */
export interface MarkLimits {
  marks: number;
  /** characters stored, about the same in bytes */
  size: number;
  note: number;
  box: number;
}

/* ---- accounts: POST /auth/google, GET /me, POST /auth/logout, DELETE /me ---- */

export interface SignInBody {
  credential: string;
  device: string;
}

export interface AccountUser {
  /** the same on every device, so one can tell that it is the same account again (older servers leave it out) */
  id?: string;
  /** when its progress was last reset (server time, 0: never), as it was when this was sent */
  reset?: number;
  email: string | null;
  name: string | null;
  /** chosen when a sync code was made (older servers leave it out) */
  nickname?: string | null;
  /** the account has a sync code */
  code?: boolean;
  /** the account is linked to a Google account */
  google?: boolean;
}

export interface SignInResult {
  token: string;
  user: AccountUser;
}

/* ---- sync codes: POST /auth/code/new, POST /auth/code, POST /me/code, DELETE /me/code, POST /me/google ---- */

/** POST /auth/code/new: make an account with a sync code */
export interface NewCodeBody {
  device: string;
  nickname?: string;
}

/** POST /auth/code: sign this device in with a sync code */
export interface CodeBody {
  code: string;
  device: string;
}

/** a new code, "K7QM-3XPA-9TRW-HC4N-B2VD": shown once, the server keeps only its hash */
export interface NewCodeResult {
  token: string;
  code: string;
  user: AccountUser;
}

/** POST /me/code: a new code for this account (the old one stops working) */
export interface CodeResult {
  code: string;
  user: AccountUser;
}

/** POST /me/google: link a Google account to this (sync code) account */
export interface LinkGoogleBody {
  credential: string;
}

export interface MeResult {
  user: AccountUser;
}

/** POST /me/reset: all progress starts over; back: undoes the last reset */
export interface ResetBody {
  /** the reset this device knows (0: none). If the account has another by now, nothing changes */
  from: number;
  back?: boolean;
  /** with back: the day of that reset where this device is, e.g. 2026-12-30 */
  day?: string;
}

export interface ResetResult {
  /** the account's reset now */
  reset: number;
}

export interface OkResult {
  ok: true;
}

/** GET /weather: the sky over Taipei now */
export interface WeatherResult {
  sky: "clear" | "cloudy" | "rain" | "storm" | "fog";
}

/** What every route answers when it refuses a request. */
export interface ErrorResult {
  error: string;
}

/* ---- error reports: POST /errors (src/errors.ts, server/src/errors.ts) ---- */

export interface ErrorItem {
  k: "error" | "rejection";
  /** message */
  m: string;
  /** "js/answer.js:120:9" */
  s: string;
  /** stack */
  st: string;
  /** how many times it happened */
  n: number;
}

export interface ErrorReport {
  /** app version, "v1.2.3" */
  v: string;
  /** browser, "Chrome 131 Android" */
  b: string;
  /** the build as the app shows it, e.g. v1.12.0-next.7+abc1234 (older apps leave it out) */
  l?: string;
  e: ErrorItem[];
}

/* ---- feedback: POST /feedback (src/feedback.ts, server/src/feedback.ts) ---- */

export type FeedbackKind = "bug" | "idea" | "other";

export interface FeedbackReport {
  /** the app's random id for this message: a retry of the same message is stored once */
  q: string;
  k: FeedbackKind;
  /** what the person typed */
  m: string;
  /** app version, "v1.2.3" */
  v: string;
  /** the build as the app shows it, e.g. v1.12.0-next.7+abc1234 */
  l?: string;
  /** browser, "Chrome 131 Android" */
  b: string;
  /** app details the person chose to send (build, screen, recent errors); "" when they didn't */
  d: string;
  /** a screenshot as a data:image/jpeg;base64 URL, made small by the app; left out when none */
  i?: string;
}

/* ---- help with an account: GET and POST /help, POST /help/pic (src/feedback.ts, server/src/help.ts) ---- */

/** lost the sync code, can't sign in with Google, progress is gone, something else; "" when none was picked */
export type HelpNeed = "code" | "google" | "gone" | "else" | "";

/** the message, without its pictures; q, m, v, l, b and d as in FeedbackReport */
export interface HelpReport extends Omit<FeedbackReport, "k" | "i"> {
  n: HelpNeed;
  /** the account name or email they remember */
  w: string;
  /** how to answer them */
  r: string;
}

/** whether pictures can be added right now */
export interface HelpRoom {
  pics: boolean;
}

/** one picture, sent after its message */
export interface HelpPicBody {
  /** the message's id */
  q: string;
  /** 0, 1 or 2 */
  n: number;
  /** a data:image/jpeg;base64 URL */
  i: string;
}
