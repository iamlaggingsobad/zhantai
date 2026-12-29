-- Help messages (Settings › Help with my account; src/feedback.ts, server/src/help.ts), in a database of their own
-- (zhantai-help). Not in the main one: that is copied into the private repo every week (.github/workflows/d1-backup.yml),
-- whose history keeps everything, so nothing in it can really be deleted. Never add this one to that backup.
-- Read only by the admin panel (Feedback tab). The daily cron there deletes: pictures HELP_DONE_DAYS after "done" or
-- HELP_PIC_DAYS after they came, the message HELP_DAYS after it came (server/src/help.ts).

CREATE TABLE help (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  qid      TEXT NOT NULL UNIQUE,  -- the app's random id for this message: a retry isn't stored twice, and its pictures come with it
  created  INTEGER NOT NULL,      -- ms since 1970
  need     TEXT NOT NULL,         -- code, google, gone or else ('' when they picked none)
  who      TEXT NOT NULL,         -- the account name or email they remember, as typed
  reach    TEXT NOT NULL,         -- how to answer them, as typed
  message  TEXT NOT NULL,         -- what they typed
  version  TEXT NOT NULL,         -- app-version, e.g. v1.13.0
  build    TEXT,                  -- the build as the app shows it
  channel  TEXT NOT NULL,         -- live, next, wip or dev, from the page's address
  browser  TEXT NOT NULL,         -- e.g. "Safari 18 iOS"
  details  TEXT NOT NULL,         -- app details the person chose to include ('' when they didn't)
  done_at  INTEGER                -- when it was marked done in the admin panel (ms), NULL: open
);
CREATE INDEX help_created ON help (created);

-- One row a picture: a JPEG as a data: URL, made small by the app (a row may hold 2 MB)
CREATE TABLE help_pics (
  help_id  INTEGER NOT NULL,
  n        INTEGER NOT NULL,      -- 0, 1 or 2
  image    TEXT NOT NULL,
  PRIMARY KEY (help_id, n)
);

-- Messages per IP address per day (the address is stored hashed), like code_signups. Rows of earlier days are deleted
-- with every new message and by the daily cron.
CREATE TABLE help_senders (
  day      TEXT NOT NULL,         -- YYYY-MM-DD, UTC
  ip_hash  TEXT NOT NULL,
  n        INTEGER NOT NULL,
  PRIMARY KEY (day, ip_hash)
) WITHOUT ROWID;
