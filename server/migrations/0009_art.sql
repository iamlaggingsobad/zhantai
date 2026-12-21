-- Private art the app shows only to allowed accounts (ART_USERS): the real station stamps, one per official station
-- code ("stamps/R28"). Uploaded from the owner's PC (scripts/art-upload.mjs), never in the public repo or site.
-- Read by GET /art and GET /art/<key> (server/src/art.ts). A new table only: safe to apply before the release.

CREATE TABLE art (
  key      TEXT PRIMARY KEY,   -- e.g. stamps/R28
  type     TEXT NOT NULL,      -- content type, e.g. image/png
  body     TEXT NOT NULL,      -- the file in base64 (a stamp is about 25 KB); uploaded in parts, as one SQL statement is
                               -- at most 100 KB
  etag     TEXT NOT NULL,      -- sha-256 of body, hex; the app re-downloads only what changed
  updated  INTEGER NOT NULL    -- ms since 1970
);
