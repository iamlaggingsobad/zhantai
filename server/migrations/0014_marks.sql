-- Marks and notes on the book pages (src/marks.ts): marker, handwriting, notes and text boxes, one row each. Only what
-- the person put on a page and where: never anything of the book. Additive: the released API ignores all of it.

CREATE TABLE marks (
  user_id     TEXT NOT NULL,
  id          TEXT NOT NULL,             -- made on the device that made the mark
  page        TEXT NOT NULL,             -- the volume and its page, b1t/012
  k           TEXT NOT NULL,             -- h marker, i handwriting, n note, x text box
  data        TEXT NOT NULL,             -- {look, text, ink, off, dup} as JSON (MarkData in shared/api.ts); '' once deleted
  t           INTEGER NOT NULL,          -- when its text was changed (0: it has none)
  p           INTEGER NOT NULL,          -- when its place, size or colour was changed
  gone        INTEGER NOT NULL,          -- 1: deleted. The row stays, so other devices hear of it
  v           INTEGER NOT NULL,          -- counts the writes: a push only writes over the row it read
  updated_at  INTEGER NOT NULL,          -- server time of the last change, for incremental pulls and resets
  PRIMARY KEY (user_id, id)
) WITHOUT ROWID;
CREATE INDEX marks_pull ON marks(user_id, updated_at);

-- what they take, kept by the API (a trigger could trip the released one)
ALTER TABLE users ADD COLUMN marks_n INTEGER NOT NULL DEFAULT 0;     -- marks that aren't deleted
ALTER TABLE users ADD COLUMN marks_used INTEGER NOT NULL DEFAULT 0;  -- characters, deleted ones included
