import { randomBytes } from "node:crypto";
import { and, eq, isNull, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  affiliateCommissions,
  affiliates,
  user,
  userSettings,
} from "@/db/schema";

/**
 * Referral program: ?ref=<code> sets the `s0_ref` cookie (SPA, 60 days, last
 * click wins), the account is attributed once when it is created, and every
 * Dodo payment by a referred account earns its affiliate 30% of the net.
 */

export const REF_COOKIE = "s0_ref";
export const COMMISSION_RATE = 0.3;

const CODE_RE = /^[a-z0-9][a-z0-9_-]{2,31}$/;

/** A ref code as typed in a URL, or null when it can't be one. */
export function normalizeRefCode(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const code = raw.trim().toLowerCase();
  return CODE_RE.test(code) ? code : null;
}

export function refCodeFromCookieHeader(header: string | null | undefined): string | null {
  const m = (header ?? "").match(new RegExp(`(?:^|;\\s*)${REF_COOKIE}=([^;]+)`));
  if (!m) return null;
  try {
    return normalizeRefCode(decodeURIComponent(m[1]));
  } catch {
    return null;
  }
}

export function newAffiliateCode(): string {
  return randomBytes(6).toString("base64url").toLowerCase().replace(/[^a-z0-9]/g, "x");
}

/** "a.b+tag@x.com" -> "a.b@x.com": the same mailbox for self-referral checks. */
function mailbox(email: string): string {
  const [local = "", domain = ""] = email.trim().toLowerCase().split("@");
  return `${local.split("+")[0]}@${domain}`;
}

function emailDomain(email: string): string {
  return email.trim().toLowerCase().split("@")[1] ?? "";
}

// Everyone shares these, so a match says nothing about who owns the account.
const SHARED_MAIL_DOMAINS = new Set([
  "gmail.com", "googlemail.com", "outlook.com", "hotmail.com", "live.com",
  "yahoo.com", "icloud.com", "me.com", "proton.me", "protonmail.com",
  "aol.com", "gmx.com", "yandex.com", "mail.com", "zoho.com",
]);

export type ReferralCheck = { allowed: false } | { allowed: true; flag: string | null };

/**
 * Self-referral is blocked (same account or same mailbox); a shared private
 * email domain is allowed but flagged for review before payout.
 */
export function checkReferral(
  affiliate: { userId: string; email: string },
  referred: { userId: string; email: string },
): ReferralCheck {
  if (affiliate.userId === referred.userId) return { allowed: false };
  if (mailbox(affiliate.email) === mailbox(referred.email)) return { allowed: false };
  const domain = emailDomain(affiliate.email);
  const flag =
    domain && domain === emailDomain(referred.email) && !SHARED_MAIL_DOMAINS.has(domain)
      ? "same_email_domain"
      : null;
  return { allowed: true, flag };
}

/** Fields of a Dodo `payment.succeeded` payload this module reads. */
export type DodoPaymentData = {
  payment_id?: string | null;
  status?: string | null;
  subscription_id?: string | null;
  total_amount?: number | null;
  tax?: number | null;
  currency?: string | null;
  settlement_amount?: number | null;
  settlement_tax?: number | null;
  settlement_currency?: string | null;
  metadata?: Record<string, string> | null;
  customer?: { email?: string | null } | null;
};

/**
 * Net amount (after tax, in the settlement currency Dodo pays out in when it
 * has one) and the 30% commission, in minor units. Null for nothing to pay.
 */
export function commissionForPayment(
  p: DodoPaymentData,
): { netCents: number; commissionCents: number; currency: string } | null {
  const settled = typeof p.settlement_amount === "number";
  const gross = settled ? p.settlement_amount! : (p.total_amount ?? 0);
  const tax = (settled ? p.settlement_tax : p.tax) ?? 0;
  const currency = (settled ? p.settlement_currency : p.currency) ?? "USD";
  const netCents = Math.round(gross - tax);
  if (!Number.isFinite(netCents) || netCents <= 0) return null;
  return { netCents, commissionCents: Math.floor(netCents * COMMISSION_RATE), currency };
}

/**
 * Better Auth user.create.after: credit the new account to the affiliate in
 * its ref cookie. Runs once per account, so a later click can never move an
 * existing account to another affiliate.
 */
export async function attributeNewUser(
  newUser: { id: string; email: string },
  cookieHeader: string | null | undefined,
): Promise<void> {
  const code = refCodeFromCookieHeader(cookieHeader);
  if (!code) return;
  const [aff] = await db
    .select({ userId: affiliates.userId, email: user.email })
    .from(affiliates)
    .innerJoin(user, eq(user.id, affiliates.userId))
    .where(eq(affiliates.code, code))
    .limit(1);
  if (!aff) return;
  if (!checkReferral(aff, { userId: newUser.id, email: newUser.email }).allowed) return;
  await db
    .update(user)
    .set({ referredBy: aff.userId })
    .where(and(eq(user.id, newUser.id), isNull(user.referredBy)));
}

/**
 * The referring affiliate's code for checkout metadata, from the account's
 * stored attribution (never the cookie, so a later click can't re-credit it).
 */
export async function referralCodeForUser(userId: string): Promise<string | null> {
  const [row] = await db
    .select({ code: affiliates.code })
    .from(user)
    .innerJoin(affiliates, eq(affiliates.userId, user.referredBy))
    .where(eq(user.id, userId))
    .limit(1);
  return row?.code ?? null;
}

/** The Social0 account a Dodo payment belongs to: checkout metadata, subscription, then email. */
async function payerUserId(p: DodoPaymentData): Promise<string | null> {
  const metaId = p.metadata?.userId;
  if (metaId) {
    const [row] = await db.select({ id: user.id }).from(user).where(eq(user.id, metaId)).limit(1);
    if (row) return row.id;
  }
  if (p.subscription_id) {
    const [row] = await db
      .select({ id: userSettings.userId })
      .from(userSettings)
      .where(eq(userSettings.subscriptionId, p.subscription_id))
      .limit(1);
    if (row) return row.id;
  }
  const email = p.customer?.email?.trim().toLowerCase();
  if (email) {
    const [row] = await db.select({ id: user.id }).from(user).where(eq(user.email, email)).limit(1);
    if (row) return row.id;
  }
  return null;
}

/**
 * Record the commission for one successful payment by a referred account.
 * Idempotent on payment_id, so a redelivered webhook adds nothing.
 */
export async function recordReferralCommission(p: DodoPaymentData): Promise<"recorded" | "skipped"> {
  if (!p.payment_id) return "skipped";
  if (p.status && p.status !== "succeeded") return "skipped";
  const amount = commissionForPayment(p);
  if (!amount) return "skipped";

  const payerId = await payerUserId(p);
  if (!payerId) return "skipped";
  const [payer] = await db
    .select({ id: user.id, email: user.email, referredBy: user.referredBy })
    .from(user)
    .where(eq(user.id, payerId))
    .limit(1);
  if (!payer?.referredBy) return "skipped";
  const [aff] = await db
    .select({ userId: affiliates.userId, email: user.email })
    .from(affiliates)
    .innerJoin(user, eq(user.id, affiliates.userId))
    .where(eq(affiliates.userId, payer.referredBy))
    .limit(1);
  if (!aff) return "skipped";
  const check = checkReferral(aff, { userId: payer.id, email: payer.email });
  if (!check.allowed) return "skipped";

  await db
    .insert(affiliateCommissions)
    .values({
      affiliateUserId: aff.userId,
      referredUserId: payer.id,
      paymentId: p.payment_id,
      netAmountCents: amount.netCents,
      commissionCents: amount.commissionCents,
      currency: amount.currency,
      flag: check.flag,
    })
    .onConflictDoNothing({ target: affiliateCommissions.paymentId });
  return "recorded";
}

/**
 * Refund or lost chargeback: reverse that payment's commission. A partial
 * refund reverses the whole row too (shortcut: no partial reversal; split the
 * row if partial refunds become common).
 */
export async function reverseReferralCommission(paymentId: string | null | undefined): Promise<void> {
  if (!paymentId) return;
  await db
    .update(affiliateCommissions)
    .set({ status: "reversed", reversedAt: new Date() })
    .where(
      and(eq(affiliateCommissions.paymentId, paymentId), ne(affiliateCommissions.status, "reversed")),
    );
}

/** Count one ?ref landing. Unknown codes are ignored. */
export async function countReferralClick(rawCode: unknown): Promise<void> {
  const code = normalizeRefCode(rawCode);
  if (!code) return;
  await db
    .update(affiliates)
    .set({ clicks: sql`${affiliates.clicks} + 1` })
    .where(eq(affiliates.code, code));
}
