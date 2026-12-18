-- X API spend ledger (per user per month, per day for everyone). Additive only: one new table.
CREATE TABLE IF NOT EXISTS "x_spend" (
  "scope" text PRIMARY KEY NOT NULL,
  "micro_usd" bigint DEFAULT 0 NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);
