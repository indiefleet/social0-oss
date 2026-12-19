-- Auto-plug reads X once per plan interval per plug, not every cron run. Additive only: one nullable column.
ALTER TABLE "auto_plugs" ADD COLUMN IF NOT EXISTS "last_checked_at" timestamp;
