import { count, desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { affiliateCommissions, affiliates, user } from "@/db/schema";
import { requireSessionUserId } from "@/lib/require-session-user";
import { newAffiliateCode } from "@/lib/referrals";
import { isUniqueViolation } from "@/lib/pg-errors";

export type AffiliateCommissionRow = {
  createdAt: string;
  netAmountCents: number;
  commissionCents: number;
  currency: string;
  status: string;
};

export type AffiliateDashboard = {
  code: string;
  clicks: number;
  signups: number;
  payingUsers: number;
  /** Owed: pending rows, less any already-paid rows that were later reversed. */
  pendingCents: number;
  paidCents: number;
  commissions: AffiliateCommissionRow[];
} | null;

export async function loadAffiliateDashboard(userId: string): Promise<AffiliateDashboard> {
  const [aff] = await db.select().from(affiliates).where(eq(affiliates.userId, userId)).limit(1);
  if (!aff) return null;

  const mine = eq(affiliateCommissions.affiliateUserId, userId);
  const [[signups], [totals], rows] = await Promise.all([
    db.select({ n: count() }).from(user).where(eq(user.referredBy, userId)),
    db
      .select({
        payingUsers: sql<number>`count(distinct case when ${affiliateCommissions.status} <> 'reversed'
          then ${affiliateCommissions.referredUserId} end)`.mapWith(Number),
        pendingCents: sql<number>`coalesce(sum(case
          when ${affiliateCommissions.status} = 'pending' then ${affiliateCommissions.commissionCents}
          when ${affiliateCommissions.status} = 'reversed' and ${affiliateCommissions.paidAt} is not null
            then -${affiliateCommissions.commissionCents}
          else 0 end), 0)`.mapWith(Number),
        paidCents: sql<number>`coalesce(sum(case when ${affiliateCommissions.paidAt} is not null
          then ${affiliateCommissions.commissionCents} else 0 end), 0)`.mapWith(Number),
      })
      .from(affiliateCommissions)
      .where(mine),
    db
      .select({
        createdAt: affiliateCommissions.createdAt,
        netAmountCents: affiliateCommissions.netAmountCents,
        commissionCents: affiliateCommissions.commissionCents,
        currency: affiliateCommissions.currency,
        status: affiliateCommissions.status,
      })
      .from(affiliateCommissions)
      .where(mine)
      .orderBy(desc(affiliateCommissions.createdAt))
      .limit(1000),
  ]);

  return {
    code: aff.code,
    clicks: aff.clicks,
    signups: signups?.n ?? 0,
    payingUsers: totals?.payingUsers ?? 0,
    pendingCents: totals?.pendingCents ?? 0,
    paidCents: totals?.paidCents ?? 0,
    commissions: rows.map((r) => ({
      createdAt: r.createdAt.toISOString(),
      netAmountCents: r.netAmountCents,
      commissionCents: r.commissionCents,
      currency: r.currency,
      status: r.status,
    })),
  };
}

export async function getAffiliateDashboard(): Promise<AffiliateDashboard> {
  return loadAffiliateDashboard(await requireSessionUserId());
}

/** Join the program: any signed-in user, one code each. Safe to call twice. */
export async function becomeAffiliate(): Promise<AffiliateDashboard> {
  const userId = await requireSessionUserId();
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      await db
        .insert(affiliates)
        .values({ userId, code: newAffiliateCode() })
        .onConflictDoNothing({ target: affiliates.userId });
      break;
    } catch (e) {
      // A code collision (unique on code): draw another.
      if (!isUniqueViolation(e) || attempt === 2) throw e;
    }
  }
  return loadAffiliateDashboard(userId);
}
