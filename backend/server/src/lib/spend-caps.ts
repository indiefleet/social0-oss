/**
 * Daily hard caps on the two things that cost money per use: X API writes
 * (pay-per-use) and R2 uploads. Free accounts have their own cap each and a
 * shared one, so a farm of signups cannot drain what paying users need.
 * Fails closed in production (`enforceRateLimit`).
 */
import { isActiveTier } from "@social0/shared";
import {
  enforceRateLimit,
  isRateLimitingEnabled,
  isRateLimitingRequired,
  slidingWindowLimiter,
} from "./ratelimit.js";
import { getSubscriptionForUser } from "./subscription.js";
import { eq } from "drizzle-orm";
import { db } from "../db/index.js";
import { connectedAccounts } from "../db/schema.js";
import { isXByokAccount, takeXByokWrite } from "./x-auth.js";

/** [tokens per 24 h, redis prefix, key: the user or one shared counter] */
type Budget = [number, string, string];

const limiters = new Map<string, ReturnType<typeof slidingWindowLimiter>>();

const fromEnv = (name: string, fallback: number) => {
  const n = Number(process.env[name]);
  return Number.isInteger(n) && n > 0 ? n : fallback;
};

async function spend(
  userId: string,
  amount: number,
  budgets: (free: boolean) => Budget[],
): Promise<boolean> {
  // Local dev and tests without Redis: nothing to count against.
  if (!isRateLimitingEnabled() && !isRateLimitingRequired()) return true;
  const { tier } = await getSubscriptionForUser(userId);
  // In order: a user over their own cap must not use up the shared ones.
  for (const [tokens, prefix, key] of budgets(!isActiveTier(tier))) {
    let limiter = limiters.get(prefix);
    if (limiter === undefined) {
      limiter = slidingWindowLimiter(tokens, "24 h", prefix);
      limiters.set(prefix, limiter);
    }
    const result = await enforceRateLimit(limiter, key, { rate: amount });
    if (!result.allowed) {
      console.warn("[spend-caps] refused", { prefix, userId });
      return false;
    }
  }
  return true;
}

/** One X write (post, thread part, reply, DM, like). Null when allowed. */
export async function takeXWrite(userId: string): Promise<string | null> {
  const ok = await spend(userId, 1, (free) => [
    ...(free
      ? ([
          [20, "rl:spend:x_free_user", userId],
          [fromEnv("X_FREE_DAILY_WRITE_CAP", 100), "rl:spend:x_free_all", "all"],
        ] as Budget[])
      : []),
    [fromEnv("X_DAILY_WRITE_CAP", 500), "rl:spend:x_all", "all"],
  ]);
  return ok ? null : "Daily limit for posting to X reached. Try again tomorrow.";
}

/**
 * `takeXWrite` for a write on one X account: an account on its owner's own X
 * app (BYOK) is billed by X to its owner, so it skips Social0's caps and
 * takes the per-owner BYOK safety cap instead. Null when allowed.
 */
export async function takeXWriteForAccount(
  userId: string,
  accountId: string,
): Promise<string | null> {
  const [row] = await db
    .select({ xAppCredentialId: connectedAccounts.xAppCredentialId })
    .from(connectedAccounts)
    .where(eq(connectedAccounts.id, accountId))
    .limit(1);
  if (row && isXByokAccount(row)) return takeXByokWrite(userId);
  return takeXWrite(userId);
}

/** Storage for a new upload, counted in MB. Paid plans keep the hourly count limit only. */
export async function takeUploadBytes(userId: string, bytes: number): Promise<string | null> {
  const ok = await spend(userId, Math.max(1, Math.ceil(bytes / (1024 * 1024))), (free) =>
    free
      ? [
          [2_000, "rl:spend:upload_free_user", userId],
          [20_000, "rl:spend:upload_free_all", "all"],
        ]
      : [],
  );
  return ok ? null : "Daily upload limit for the free plan reached. Try again tomorrow.";
}
