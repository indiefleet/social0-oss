-- Mastodon accounts (instance URL + per-instance OAuth app).
ALTER TYPE "platform" ADD VALUE IF NOT EXISTS 'mastodon';
