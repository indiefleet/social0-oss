-- Dates behind the payment-failed banner and the cancel / win-back emails.
-- New nullable columns only: no existing row is touched.
ALTER TABLE "user_settings" ADD COLUMN IF NOT EXISTS "payment_failed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "user_settings" ADD COLUMN IF NOT EXISTS "cancelled_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "user_settings" ADD COLUMN IF NOT EXISTS "plan_ended_at" timestamp with time zone;
