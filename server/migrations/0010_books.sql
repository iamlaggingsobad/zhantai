-- Who may read the book pages (src/books.ts): set from the admin panel, per account. Additive: older code ignores it.

ALTER TABLE users ADD COLUMN books_at INTEGER;  -- when it was allowed (ms); NULL: not allowed
