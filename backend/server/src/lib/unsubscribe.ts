import { createHmac, timingSafeEqual } from "node:crypto";
import { LEGAL_ENTITY } from "@social0/shared";
import { env, getAuthApiBaseUrl } from "./env.js";

/**
 * RFC 8058 one-click unsubscribe for recurring and marketing mail (lifecycle,
 * reminders, founder notes). Never on transactional mail (sign-in, receipts).
 * The link turns off the Settings "Automation emails" switch, nothing more.
 */
export const UNSUBSCRIBE_PATH = "/api/email/unsubscribe";

export function unsubscribeToken(userId: string): string {
  return createHmac("sha256", env.BETTER_AUTH_SECRET)
    .update(`list-unsubscribe:${userId}`)
    .digest("base64url");
}

export function verifyUnsubscribeToken(userId: string, token: string): boolean {
  const want = Buffer.from(unsubscribeToken(userId));
  const got = Buffer.from(token);
  return got.length === want.length && timingSafeEqual(got, want);
}

export function unsubscribeUrl(userId: string): string {
  const q = new URLSearchParams({ u: userId, t: unsubscribeToken(userId) });
  return `${getAuthApiBaseUrl()}${UNSUBSCRIBE_PATH}?${q}`;
}

export function unsubscribeHeaders(userId: string): Record<string, string> {
  return {
    "List-Unsubscribe": `<mailto:${LEGAL_ENTITY.supportEmail}?subject=unsubscribe>, <${unsubscribeUrl(userId)}>`,
    "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
  };
}
