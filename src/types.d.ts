/* LearnTW · Types used across src/. The scripts share one global scope (index.html loads them in order), so these
   are global too. Types only: the build blanks them out, nothing here runs. */

/* ---------- the account API: the same types the server is checked against (shared/api.ts) ---------- */
type CardRec = import("../shared/api").CardRec;
type SyncCard = import("../shared/api").SyncCard;
type SyncNote = import("../shared/api").SyncNote;
type SyncDay = import("../shared/api").SyncDay;
type SyncStamp = import("../shared/api").SyncStamp;
type SyncReview = import("../shared/api").SyncReview;
type PushBody = import("../shared/api").PushBody;
type WeatherResult = import("../shared/api").WeatherResult;
type PushResult = import("../shared/api").PushResult;
type PullResult = import("../shared/api").PullResult;
type ReviewsResult = import("../shared/api").ReviewsResult;
type SignInBody = import("../shared/api").SignInBody;
type SignInResult = import("../shared/api").SignInResult;
type AccountUser = import("../shared/api").AccountUser;
type ArtList = import("../shared/api").ArtList;
type BooksResult = import("../shared/api").BooksResult;
type BookPages = import("../shared/api").BookPages;
type BookJoinBody = import("../shared/api").BookJoinBody;
type AccessRequestBody = import("../shared/api").AccessRequestBody;
type AccessRequestResult = import("../shared/api").AccessRequestResult;
type NewCodeBody = import("../shared/api").NewCodeBody;
type NewCodeResult = import("../shared/api").NewCodeResult;
type CodeBody = import("../shared/api").CodeBody;
type CodeResult = import("../shared/api").CodeResult;
type LinkGoogleBody = import("../shared/api").LinkGoogleBody;
type MeResult = import("../shared/api").MeResult;
type ResetBody = import("../shared/api").ResetBody;
type ResetResult = import("../shared/api").ResetResult;
type BookMark = import("../shared/api").BookMark;
type MarkData = import("../shared/api").MarkData;
type MarkLook = import("../shared/api").MarkLook;
type MarkKind = import("../shared/api").MarkKind;
type MarkLimits = import("../shared/api").MarkLimits;
type MarksPushBody = import("../shared/api").MarksPushBody;
type MarksPushResult = import("../shared/api").MarksPushResult;
type MarksResult = import("../shared/api").MarksResult;
type OkResult = import("../shared/api").OkResult;
type ErrorResult = import("../shared/api").ErrorResult;
type ErrorItem = import("../shared/api").ErrorItem;
type ErrorReport = import("../shared/api").ErrorReport;
type FeedbackReport = import("../shared/api").FeedbackReport;
type FeedbackKind = import("../shared/api").FeedbackKind;
type HelpNeed = import("../shared/api").HelpNeed;
type HelpReport = import("../shared/api").HelpReport;
type HelpPicBody = import("../shared/api").HelpPicBody;
type HelpRoom = import("../shared/api").HelpRoom;

/** vendor/qrcode.min.js (qrcode-generator), loaded the first time a sync code is shown */
declare function qrcode(type: number, level: "L" | "M" | "Q" | "H"): { addData(s: string): void; make(): void; createSvgTag(o: { cellSize?: number; margin?: number; scalable?: boolean }): string };

/** src/config.ts: where the account server is (api empty: no accounts; googleClientId empty: sync codes only) */
interface CloudConfig {
  api: string;
  googleClientId: string;
}

/* ---------- decks and progress (IndexedDB, src/db.ts) ---------- */

/** One card of a deck: a note from the Anki file. */
interface Card {
  /** hanzi, pinyin, English */
  h: string;
  p: string;
  e: string;
  /** example sentence, its English and its pinyin */
  x?: string;
  xe?: string;
  xp?: string;
  /** lesson tag, "B1L03" ("" when the deck has none) */
  g?: string;
  /** the audio file's name in the deck ("" when none) */
  a?: string;
  /** word type (part of speech) */
  ps?: string;
  /** 1: one of the book's characters (a person in the story), tagged Character */
  nm?: number;
  /** what the deck file says, when the app corrected the hanzi, pinyin or meaning (word-info.ts): the card's key (kk) */
  o?: { h: string; p: string; e: string };
}

/** A deck (a book). src: the name sync knows it by (the name it was installed under). */
interface Deck {
  id: string;
  name: string;
  src?: string;
  /** true: installed from the app's own books (More books), false: a file you imported. Only the app's own ACICC
      books ride the Taipei Metro; a deck from before this was kept has neither and goes by its name */
  pre?: boolean;
  cards: Card[];
  /** which version of data/deck-meta.json was applied (word-info.ts) */
  mv?: number;
  /** card key → index, made when first needed by sync (cloud.ts cardIx) and kept on the object in memory */
  _ix?: Map<string, number>;
}

/** A card's progress in one mode: b step on the Simple ladder, d due time, s times seen, r times right, w times
    wrong, t last answer time, tw tone misses; S D L the FSRS memory (stability, difficulty, last review). */
interface Rec {
  b: number;
  d: number;
  s: number;
  r: number;
  w: number;
  t?: number;
  tw?: number;
  S?: number;
  D?: number;
  L?: number;
}

/** progress by card index (the keys are indexes, as strings once read back) */
type RecMap = Record<string, Rec>;

/** a note on a card: text and when it was written */
interface CardNote {
  t: string;
  at: number;
}

/** A deck's progress: c the old shared record, m by quiz mode ("h", "pe", "s:h"…), u the notes, rs when it was reset. */
interface Prog {
  id: string;
  c: RecMap;
  m?: Record<string, RecMap>;
  u?: Record<string, CardNote>;
  rs?: number;
}

/** A day's answers: n answered, ok right; mn/mok this device's own, xn/xok other devices'; h: copied history. */
interface LogDay {
  id: string;
  n: number;
  ok: number;
  mn?: number;
  mok?: number;
  xn?: number;
  xok?: number;
  h?: number;
  /** the copies from a reset this day already has (reset.ts), so putting one back twice counts it once */
  rb?: number[];
}

/** One answer in the review log (see db.ts): as synced, plus q (still to sync) and sy (the edit count last synced). */
interface Rev extends SyncReview {
  q?: number;
  sy?: number;
}

/** a deck's audio file or stroke data */
interface MediaRec {
  id: string;
  d: Uint8Array;
  t: string;
}

/** the IndexedDB stores and what each holds */
interface Stores {
  decks: Deck;
  media: MediaRec;
  prog: Prog;
  log: LogDay;
  revs: Rev;
  marks: MarkRow;
}
type StoreName = keyof Stores;

/* ---------- importing (anki-import.ts) ---------- */

/** a note's fields, with its audio file names and Anki tags */
type NoteRow = string[] & { audio: string[]; tags: string[] };

/** the notes of one note type in the file being imported */
interface NoteGroup {
  name: string;
  fields: string[];
  rows: NoteRow[];
}

/* ---------- a study session ---------- */

/** a card in the session's queue: i its index in the deck (or in the sentence view), intro: shown as a new word */
interface Item {
  i: number;
  c: Card;
  /** its book, where a list goes over several */
  did?: string;
  intro?: boolean;
  /** missed for its tones alone: the letters were right */
  tn?: boolean;
  /** a missed review comes back with this, easier, question (ask.ts) */
  k?: AskK;
}

/** a session's options. a: the fields typed ("h", "pe"…); ao: audio only; mk: the progress key (mode, "s:" for
    sentences); sb: show the other fields; sx: example sentences; cl: fill the blank; fc: flashcards */
interface Sess {
  a: string;
  ao: boolean;
  sb?: boolean;
  sx?: boolean;
  sent?: boolean;
  mk?: string;
  fc?: boolean;
  cl?: boolean;
  /** practice of any words (practise.ts): one not learned yet stays new, its answers only count for the day */
  free?: boolean;
  /** the app picks each word's question (ask.ts) */
  ask?: boolean;
  /** the 3-word ride at the end of setting up (setup.ts) */
  first?: boolean;
  /** Home's reviews (runPile): how many more wait in the books after this one */
  pile?: number;
  /** cards dealt so far this session (the practice screen's "7 / 17") */
  k?: number;
  /** where it rides to: its lesson and station, all its stops, which ride it is (quiz.ts) */
  to?: { g: string; s: MetroStop | null; all: number; no: number };
  /** cards that count as new this session (s: the session it belongs to) */
  newSet?: Set<number> & { s?: Sess };
}

/** the last answer, for Undo and "Mark correct" */
interface LastRec {
  card: Item;
  first: boolean;
  done: boolean;
  undone?: boolean;
  /** a word not learned yet, in practice of any words (Sess.free): no card was made or moved */
  loose?: boolean;
  /** the card's record before the answer, as JSON */
  prev: string | null;
  m: string;
  /** the kind of question, when the review log keeps another than the schedule's (ask.ts) */
  lm?: string;
  /** saving the answer: its review-log record */
  p: Promise<Rev | null | void> | null;
  r: string;
  h: boolean;
  s: Sess;
  /** the copy put back into the queue after a wrong answer */
  ins: Item | null;
}

/** grading result for one field */
type Res = "ok" | "warn" | "bad";

/* ---------- What's new (js/changelog.js, made from CHANGELOG.md by the build) ---------- */
interface Change {
  v: string;
  d: string;
  s: [string, string[]][];
}
declare const CHANGES: Change[];
/** Next builds only: the work since the last release, from the commit messages (scripts/build.mjs) */
declare const UNRELEASED: { since: string; s: [string, string[]][] } | null;

/* ---------- libraries in vendor/ (loaded on demand) and Google sign-in ---------- */
interface ZipFile {
  async(type: "uint8array"): Promise<Uint8Array>;
}
interface Zip {
  file(name: string): ZipFile | null;
}
declare const JSZip: { loadAsync(data: ArrayBuffer): Promise<Zip> };
declare const fzstd: { decompress(data: Uint8Array): Uint8Array };
interface SqlResult {
  columns: string[];
  values: unknown[][];
}
interface SqlDatabase {
  exec(sql: string): SqlResult[];
  close(): void;
}
declare function initSqlJs(o: { wasmBinary: ArrayBuffer }): Promise<{ Database: new (data: Uint8Array) => SqlDatabase }>;

interface StrokeQuizInfo {
  totalMistakes: number;
  mistakesOnStroke: number;
  strokeNum: number;
  strokesRemaining: number;
}
interface HanziWriterOptions {
  width: number;
  height: number;
  padding: number;
  showCharacter?: boolean;
  showOutline?: boolean;
  showHintAfterMisses?: number;
  strokeColor?: string;
  outlineColor?: string;
  drawingColor?: string;
  highlightColor?: string;
  radicalColor?: string;
  drawingWidth?: number;
  strokeAnimationSpeed?: number;
  delayBetweenStrokes?: number;
  charDataLoader?: (ch: string, ok: (data: unknown) => void, bad: () => void) => void;
  onLoadCharDataError?: () => void;
}
interface HanziWriterChar {
  quiz(o: { onMistake?: (s: StrokeQuizInfo) => void; onCorrectStroke?: (s: StrokeQuizInfo) => void; onComplete?: (s: StrokeQuizInfo) => void }): void;
  cancelQuiz(): void;
  animateCharacter(o?: { onComplete?: () => void }): void;
  /** shows one stroke for a moment, by its number from 0 */
  highlightStroke(n: number): void;
}
declare const HanziWriter: { create(el: HTMLElement, ch: string, o: HanziWriterOptions): HanziWriterChar };

declare const google: {
  accounts: {
    id: {
      initialize(o: { client_id: string; callback: (r: { credential: string }) => void; ux_mode: string; auto_select: boolean; cancel_on_tap_outside: boolean }): void;
      renderButton(el: HTMLElement, o: Record<string, string | number>): void;
    };
  };
};

/* browser extras the app uses where they exist */
interface Window {
  /** sql.js's WebAssembly, base64 (vendor/sql-wasm-binary.js) */
  WASM_B64?: string;
  webkitAudioContext?: typeof AudioContext;
}
interface HTMLMediaElement {
  webkitPreservesPitch?: boolean;
}

/* the browser turns these values into text itself ("true", "12"); the code relies on it, e.g. aria-expanded */
interface Element {
  setAttribute(qualifiedName: string, value: string | number | boolean): void;
}
/* kept on the app's own elements: _t a timer (toast, stamp book scroll), _on its handler is set (stats panels) */
interface HTMLElement {
  _t?: number;
  _on?: number;
}
interface CSSStyleDeclaration {
  setProperty(property: string, value: string | number | null, priority?: string): void;
}
