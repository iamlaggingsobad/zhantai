-- The book pages (server/src/books.ts), in a database of their own (zhantai-books): large, and nothing here is anyone's
-- progress. Filled from the owner's PC (scripts/books/upload.mjs, which also applies this folder); never in the public repo.

CREATE TABLE page_parts (
  key   TEXT NOT NULL,      -- volume and page, e.g. b1t/051 (book 1, textbook, PDF page 51; w: workbook)
  part  INTEGER NOT NULL,   -- 0, 1, …: a page is cut into parts, as one SQL statement is at most 100 KB
  body  TEXT NOT NULL,      -- WebP in base64
  PRIMARY KEY (key, part)
);

CREATE TABLE volumes (
  vol   TEXT PRIMARY KEY,   -- b1t
  rev   TEXT NOT NULL,      -- hash of all its pages: the app downloads them again when it changes
  info  TEXT NOT NULL       -- JSON { pages, sections }; written last, so a half-uploaded volume isn't listed
);
