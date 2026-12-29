-- Reset all progress (src/reset.ts). A reset deletes nothing: it moves reset_at up, and rows stored up to then
-- (updated_at <= reset_at) stop counting. That is one row written, whatever the account holds, and it can be undone for
-- 30 days; then the admin panel's daily job deletes them. Additive: the released API ignores these columns.

ALTER TABLE users ADD COLUMN reset_at INTEGER NOT NULL DEFAULT 0;    -- progress stored up to then (ms) is reset; 0: never
ALTER TABLE users ADD COLUMN reset_prev INTEGER NOT NULL DEFAULT 0;  -- what reset_at was before, to undo it
ALTER TABLE stamps ADD COLUMN was TEXT;                              -- the day this stamp had before a reset, while it is earned again
