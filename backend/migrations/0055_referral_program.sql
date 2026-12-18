-- Referral / affiliate program. Additive only: one nullable column on "user"
-- and two new tables; no existing row is touched.
ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "referred_by" text REFERENCES "user"("id") ON DELETE SET NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "user_referred_by_idx" ON "user" ("referred_by");--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "affiliates" (
  "user_id" text PRIMARY KEY NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
  "code" text NOT NULL UNIQUE,
  "clicks" integer DEFAULT 0 NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "affiliate_commissions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "affiliate_user_id" text NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
  "referred_user_id" text REFERENCES "user"("id") ON DELETE SET NULL,
  "payment_id" text NOT NULL UNIQUE,
  "net_amount_cents" integer NOT NULL,
  "commission_cents" integer NOT NULL,
  "currency" text NOT NULL,
  "status" text DEFAULT 'pending' NOT NULL,
  "flag" text,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "paid_at" timestamp,
  "reversed_at" timestamp
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "affiliate_commissions_affiliate_idx" ON "affiliate_commissions" ("affiliate_user_id", "created_at");
