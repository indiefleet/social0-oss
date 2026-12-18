import { sql } from "drizzle-orm";
import { db } from "../db/instance.js";
import { xSpend } from "../db/schema.js";
import type { SubscriptionTier } from "./plans.js";

/**
 * What X bills Social0 per API call (USD). Posts with a URL are 13x a plain one.
 * Change here when X changes its pricing; nothing else hard-codes a dollar figure.
 */
export const X_COST_USD = { linkPost: 0.2, post: 0.015, read: 0.005 } as const;
export type XSpendKind = keyof typeof X_COST_USD;

/**
 * Hidden monthly X API budget per user (USD), covering link posts, plain posts
 * and reads together. Each is kept well under what the plan pays after
 * Dodo's fee, yearly plans counted at price / 12 (Creator $24.17, Agency
 * $49.17, Starter $8.25, Growth $16.58, Pro $29.08, Max $49.92):
 * Creator $15 still fits the 50 link posts of the link cap ($10) plus $5 of
 * other posts and reads; Agency $35 fits its 150 ($30) plus $5. Legacy plans
 * sit below their own price, so on Starter and Growth the budget, not the
 * link cap, is what stops X first (about 70% of each plan's own price).
 */
export const X_MONTHLY_BUDGET_USD: Record<SubscriptionTier, number> = {
  free: 1,
  creator: 15,
  agency: 35,
  starter: 5,
  growth: 11,
  pro: 20,
  max: 34,
};

/** Everyone's X spend per UTC day before X is switched off for the day. Env X_DAILY_BUDGET_USD (0 = no ceiling). */
export const X_DAILY_CEILING_DEFAULT_USD = 15;

const MICRO = 1_000_000;
const micro = (usd: number): number => Math.round(usd * MICRO);

export const xDailyCeilingUsd = (): number => {
  const raw = process.env.X_DAILY_BUDGET_USD?.trim();
  const n = raw ? Number(raw) : NaN;
  return Number.isFinite(n) && n >= 0 ? n : X_DAILY_CEILING_DEFAULT_USD;
};

export const xBudgetUsd = (tier: string | null | undefined): number =>
  X_MONTHLY_BUDGET_USD[(tier ?? "free") as SubscriptionTier] ?? X_MONTHLY_BUDGET_USD.free;

export const X_USER_BUDGET_MESSAGE =
  "X posting limit reached for this month. Remove X from this post, or try again next month.";
export const X_CEILING_MESSAGE =
  "X is paused for today. Posts to other platforms are unaffected; try X again tomorrow.";

export type XSpendResult =
  | { ok: true; microUsd: number }
  | { ok: false; reason: "user_budget" | "daily_ceiling" | "error"; message: string };

const userScope = (userId: string, at: Date) => `u:${userId}:${at.toISOString().slice(0, 7)}`;
const dayScope = (at: Date) => `g:${at.toISOString().slice(0, 10)}`;

/** Where the counters live; the database in production, a map in tests. */
export type XSpendStore = {
  /** Add `add` to a scope unless that would pass `cap`; false = refused, nothing booked. */
  bump(scope: string, add: number, cap: number): Promise<boolean>;
  unbump(scope: string, sub: number): Promise<void>;
  /** Mark the day so the owner is told once. */
  trip(day: string): Promise<void>;
};

export const dbStore: XSpendStore = {
  async bump(scope, add, cap) {
    if (add > cap) return false;
    const rows = await db
      .insert(xSpend)
      .values({ scope, microUsd: add })
      .onConflictDoUpdate({
        target: xSpend.scope,
        set: { microUsd: sql`${xSpend.microUsd} + ${add}`, updatedAt: sql`now()` },
        setWhere: sql`${xSpend.microUsd} + ${add} <= ${cap}`,
      })
      .returning({ scope: xSpend.scope });
    return rows.length > 0;
  },
  async unbump(scope, sub) {
    await db
      .update(xSpend)
      .set({ microUsd: sql`greatest(${xSpend.microUsd} - ${sub}, 0)`, updatedAt: sql`now()` })
      .where(sql`${xSpend.scope} = ${scope}`);
  },
  async trip(day) {
    await db.insert(xSpend).values({ scope: `trip:${day}`, microUsd: 0 }).onConflictDoNothing();
  },
};

/**
 * Book one X API call (or `count` of them) before making it. Refuses, and
 * books nothing, when the user's monthly budget or the global daily ceiling
 * would be passed. Fails closed: a database error refuses too.
 * `tier` is the owner's effective plan; the caller already has it.
 */
export async function chargeXSpend(input: {
  userId: string;
  tier: string | null | undefined;
  kind: XSpendKind;
  count?: number;
  now?: Date;
  store?: XSpendStore;
}): Promise<XSpendResult> {
  const now = input.now ?? new Date();
  const store = input.store ?? dbStore;
  const add = micro(X_COST_USD[input.kind] * (input.count ?? 1));
  const uScope = userScope(input.userId, now);
  try {
    if (!(await store.bump(uScope, add, micro(xBudgetUsd(input.tier))))) {
      return { ok: false, reason: "user_budget", message: X_USER_BUDGET_MESSAGE };
    }
    const ceiling = xDailyCeilingUsd();
    if (ceiling > 0 && !(await store.bump(dayScope(now), add, micro(ceiling)))) {
      await store.unbump(uScope, add);
      await store.trip(now.toISOString().slice(0, 10)); // owner is told once (server lib/x-spend-alert.ts)
      return { ok: false, reason: "daily_ceiling", message: X_CEILING_MESSAGE };
    }
    if (ceiling === 0) await store.bump(dayScope(now), add, Number.MAX_SAFE_INTEGER);
    return { ok: true, microUsd: add };
  } catch (err) {
    console.error("[x-spend] charge failed, refusing:", String(err));
    return { ok: false, reason: "error", message: X_CEILING_MESSAGE };
  }
}

/** Give a charge back when the X call it paid for failed. Never throws. */
export async function refundXSpend(input: {
  userId: string;
  kind: XSpendKind;
  count?: number;
  now?: Date;
  store?: XSpendStore;
}): Promise<void> {
  const now = input.now ?? new Date();
  const store = input.store ?? dbStore;
  const sub = micro(X_COST_USD[input.kind] * (input.count ?? 1));
  try {
    await store.unbump(userScope(input.userId, now), sub);
    await store.unbump(dayScope(now), sub);
  } catch (err) {
    console.error("[x-spend] refund failed:", String(err));
  }
}

/** Spend this month, for read-only reports. */
export async function xSpentUsd(userId: string, now = new Date()): Promise<number> {
  const [row] = await db
    .select({ v: xSpend.microUsd })
    .from(xSpend)
    .where(sql`${xSpend.scope} = ${userScope(userId, now)}`);
  return (row?.v ?? 0) / MICRO;
}
