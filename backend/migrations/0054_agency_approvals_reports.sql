-- Agency layer: client approval links, shareable client reports, white-label
-- branding, and the cancel-flow save offer. Additive only: new tables and new
-- nullable columns, no existing row is touched.
CREATE TABLE IF NOT EXISTS "post_approvals" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "post_id" uuid NOT NULL REFERENCES "posts"("id") ON DELETE CASCADE,
  "user_id" text NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
  "created_by_user_id" text REFERENCES "user"("id") ON DELETE SET NULL,
  "token" text NOT NULL UNIQUE,
  "status" text DEFAULT 'pending' NOT NULL,
  "reviewer_name" text,
  "comment" text,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "decided_at" timestamp
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "post_approvals_post_idx" ON "post_approvals" ("post_id", "created_at");--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "client_report_links" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" text NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
  "workspace_id" uuid REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "token" text NOT NULL UNIQUE,
  "revoked_at" timestamp,
  "created_at" timestamp DEFAULT now() NOT NULL
);--> statement-breakpoint
ALTER TABLE "user_settings" ADD COLUMN IF NOT EXISTS "agency_brand_name" text;--> statement-breakpoint
ALTER TABLE "user_settings" ADD COLUMN IF NOT EXISTS "agency_brand_logo_url" text;--> statement-breakpoint
ALTER TABLE "subscription_cancellations" ADD COLUMN IF NOT EXISTS "save_offer" text;
