-- X bring-your-own-key (Agency): a user's own X developer app (OAuth 2.0 client id + secret),
-- and a nullable pointer on connected_accounts for X accounts connected through it.
-- Additive only: one new table, one nullable column, two indexes (no existing row changes). Null pointer = Social0's own X app (OAuth 1.0a), unchanged.
-- ON DELETE no action, not restrict: the pointer is never nulled behind the app's back (that would hand OAuth 2.0 tokens to the OAuth 1.0a path), and no action is checked at statement end, so a user delete cascading to both tables still works.
CREATE TABLE IF NOT EXISTS "x_app_credentials" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" text NOT NULL REFERENCES "user"("id") ON DELETE cascade,
  "label" text NOT NULL,
  "auth_mode" text DEFAULT 'oauth2' NOT NULL,
  "encrypted_client_id" text NOT NULL,
  "encrypted_client_secret" text NOT NULL,
  "key_last4" text NOT NULL,
  "status" text DEFAULT 'active' NOT NULL,
  "last_verified_at" timestamp,
  "last_error" text,
  "status_notified" text,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL,
  CONSTRAINT "x_app_credentials_auth_mode_check" CHECK ("auth_mode" in ('oauth2')),
  CONSTRAINT "x_app_credentials_status_check" CHECK ("status" in ('active','invalid','no_credits','revoked'))
);
-- One X app per user ("keys are per user"); also stops two racing saves from creating two.
CREATE UNIQUE INDEX IF NOT EXISTS "x_app_credentials_user_id_uidx" ON "x_app_credentials" ("user_id");

ALTER TABLE "connected_accounts" ADD COLUMN IF NOT EXISTS "x_app_credential_id" uuid REFERENCES "x_app_credentials"("id") ON DELETE no action;
CREATE INDEX IF NOT EXISTS "connected_accounts_x_app_credential_id_idx" ON "connected_accounts" ("x_app_credential_id") WHERE "x_app_credential_id" IS NOT NULL;
