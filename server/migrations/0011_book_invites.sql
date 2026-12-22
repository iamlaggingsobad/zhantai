-- Invite links to the book pages (src/books.ts), made in the admin panel: each lets one account in, once. Only the
-- code's hash is kept.

CREATE TABLE book_invites (
  hash       TEXT PRIMARY KEY,
  made_at    INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  used_by    TEXT,              -- the account it let in; NULL: not used yet
  used_at    INTEGER
);
