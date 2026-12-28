-- Requests for full access to the books and lessons (src/books.ts), from the app; answered in the admin panel (Users).
-- One row per account: asking again reopens it. Approving sets users.books_at, the same allowlist invites use.
-- Additive: the released API and admin ignore it. Deleted with the account (auth.ts, admin/api.ts daily wipe).

CREATE TABLE access_requests (
  user_id    TEXT PRIMARY KEY,
  name       TEXT NOT NULL,                 -- the name they gave, up to 60 characters
  note       TEXT,                          -- optional, up to 500 characters
  status     TEXT NOT NULL DEFAULT 'open',  -- open | approved | declined
  created_at INTEGER NOT NULL,              -- when last asked (ms)
  decided_at INTEGER,                       -- when approved or declined (ms)
  asks       INTEGER NOT NULL DEFAULT 1     -- how many times asked
);
CREATE INDEX access_requests_open ON access_requests (status, created_at);
