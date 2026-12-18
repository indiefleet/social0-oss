-- Single-use win-back discount codes. Additive only: one new table.
CREATE TABLE IF NOT EXISTS "winback_codes" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" text NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
  "code" text NOT NULL UNIQUE,
  "dodo_discount_id" text NOT NULL UNIQUE,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "expires_at" timestamp NOT NULL,
  "used_at" timestamp
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "winback_codes_user_idx" ON "winback_codes" ("user_id", "created_at");
