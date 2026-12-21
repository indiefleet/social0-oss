import { db } from "../db/index.js";
import { autoPlugs, connectedAccounts, userSettings } from "../db/schema.js";
import { and, eq, getTableColumns, gt, inArray, lte, sql } from "drizzle-orm";
import { decryptToken } from "@social0/shared";
import { logCronSkipped } from "@social0/shared";
import { getPlanLimits } from "@social0/shared";
import { env } from "../lib/env.js";
import { effectiveTier } from "../lib/effective-tier.js";
import {
  autoPlugClaimKey,
  claimCronWork,
  holdCronWork,
  releaseCronWork,
} from "../lib/claim-cron-work.js";
import { autoPlugDue } from "../lib/autoplug-due.js";
import { retryBookingWrite } from "../lib/retry-booking-write.js";
import { chargeXSpend, refundXSpend } from "@social0/shared/lib/x-spend";
import { hasXLink } from "@social0/shared/lib/x-link";
import { classifyXError, createXUserClient } from "../lib/x-client.js";
import {
  isXAuthError,
  isXByokAccount,
  noteXByokApiFailure,
  resolveXAuth,
  takeXByokWrite,
  type XAuth,
} from "@social0/shared/lib/x-auth";

/**
 * Plugs checked per run. Every watching plug costs one X read per run, so an
 * unbounded scan grows with the number of plugs and holds the scheduler for
 * as long as it takes. Plugs are taken least-recently-checked first and
 * stamped when taken, so a backlog rotates through instead of starving.
 */
export const AUTOPLUG_BATCH_LIMIT = 200;

function logXError(stage: string, plugId: string, platformPostId: string, e: unknown) {
  const errMsg = e instanceof Error ? e.message : String(e);
  const errDetail =
    e && typeof e === "object" && "data" in e
      ? JSON.stringify((e as { data?: unknown }).data)
      : "";
  console.error(
    `[cron/autoplug] Twitter API error (${stage}) for plug`,
    plugId,
    "platformPostId:",
    platformPostId,
    "-",
    errMsg,
    errDetail ? errDetail : "",
  );
}

// Drizzle prints a column without its table in a single-table select, so every
// column here is spelled out: a bare `id` was ambiguous and failed the cron.
export const ACCOUNT_IN_POST_WORKSPACE = sql<boolean>`exists (
  select 1 from posts p
  inner join connected_accounts ca on ca.id = auto_plugs.connected_account_id
  where p.id = auto_plugs.post_id
    and ca.user_id = p.user_id
    and ca.workspace_id is not distinct from p.workspace_id
)`;

export async function runAutoplugCron() {
  const now = new Date();

  let checked = 0;
  let triggered = 0;

  // Expire in SQL, so the batch below is spent on plugs that can still fire.
  const expiredRows = await db
    .update(autoPlugs)
    .set({ status: "expired", updatedAt: now })
    .where(and(eq(autoPlugs.status, "watching"), lte(autoPlugs.expiresAt, now)))
    .returning({ id: autoPlugs.id });
  const expired = expiredRows.length;

  // Only plugs due for a read (see `autoPlugDue`: 15 min on Agency, 30 on the
  // rest) are taken, so most runs read nothing. `last_checked_at` is when a run
  // last took the plug (stamped just below), so ordering on it cycles the due
  // plugs through when there are more than fit.
  const nonExpiredPlugs = await db
    .select({
      ...getTableColumns(autoPlugs),
      // A Teams move leaves the post in its old workspace; a plug must not
      // keep replying as an account moved out of it.
      accountInPostWorkspace: ACCOUNT_IN_POST_WORKSPACE,
    })
    .from(autoPlugs)
    .where(
      and(
        eq(autoPlugs.status, "watching"),
        gt(autoPlugs.expiresAt, now),
        autoPlugDue(now),
      ),
    )
    .orderBy(sql`${autoPlugs.lastCheckedAt} asc nulls first`, autoPlugs.createdAt)
    .limit(AUTOPLUG_BATCH_LIMIT);

  if (nonExpiredPlugs.length === 0) {
    return { checked, triggered, expired };
  }

  const appKey = env.TWITTER_CONSUMER_KEY;
  const appSecret = env.TWITTER_CONSUMER_SECRET;

  // Operator misconfiguration, not the users' plugs: hold every plug where it
  // is until the app credentials are back. (Plugs on an owner's own X app
  // are held too: the check stays exactly as it was for everyone else.) Failing them here failed every
  // watching plug within a few runs, and restoring the keys brought none back
  // (only `watching` plugs are scanned). Checked before the stamp below, so
  // the plugs also keep their place in the rotation.
  if (!appKey || !appSecret) {
    console.error(
      "[cron/autoplug] TWITTER_CONSUMER_KEY/SECRET not set; plugs are on hold",
    );
    return { checked, triggered, expired };
  }

  // Stamp the batch up front, whatever happens to each plug below: a plug this
  // run skips (plan, rate limit, X down) must not hold its place at the head.
  await db
    .update(autoPlugs)
    .set({ lastCheckedAt: now })
    .where(
      and(
        inArray(
          autoPlugs.id,
          nonExpiredPlugs.map((p) => p.id),
        ),
        eq(autoPlugs.status, "watching"),
      ),
    );

  const plugAccountIds = nonExpiredPlugs.map((p) => p.connectedAccountId);

  const accountRows = await db
    .select({
      id: connectedAccounts.id,
      userId: connectedAccounts.userId,
      encryptedAccessToken: connectedAccounts.encryptedAccessToken,
      encryptedRefreshToken: connectedAccounts.encryptedRefreshToken,
      tokenExpiresAt: connectedAccounts.tokenExpiresAt,
      xAppCredentialId: connectedAccounts.xAppCredentialId,
      platformUserId: connectedAccounts.platformUserId,
      isActive: connectedAccounts.isActive,
    })
    .from(connectedAccounts)
    .where(inArray(connectedAccounts.id, plugAccountIds));

  const accountMap = new Map(accountRows.map((a) => [a.id, a]));

  // Batch-check plan limits - 1 query for all unique user IDs
  const uniqueUserIds = [...new Set(accountRows.map((a) => a.userId))];
  const subRows =
    uniqueUserIds.length > 0
      ? await db
          .select({
            userId: userSettings.userId,
            subscriptionTier: userSettings.subscriptionTier,
            subscriptionExpiresAt: userSettings.subscriptionExpiresAt,
            subscriptionCancelAtPeriodEnd:
              userSettings.subscriptionCancelAtPeriodEnd,
          })
          .from(userSettings)
          .where(inArray(userSettings.userId, uniqueUserIds))
      : [];

  // Same plan rule as the API (`getSubscriptionForUser`), so a plug the API
  // let the user set up is not skipped here between the billing date and the
  // renewal webhook.
  const allowedUserIds = new Set<string>();
  const tierByUser = new Map<string, string>();
  for (const s of subRows) {
    tierByUser.set(s.userId, effectiveTier(s, now));
    if (getPlanLimits(effectiveTier(s, now)).allowAutoPlug) {
      allowedUserIds.add(s.userId);
    }
  }
  // ──────────────────────────────────────────────────────────────────────────

  /** Accounts X rate-limited this run; their remaining plugs wait. */
  const rateLimitedAccounts = new Set<string>();

  for (const plug of nonExpiredPlugs) {
    if (rateLimitedAccounts.has(plug.connectedAccountId)) continue;
    checked++;

    const account = accountMap.get(plug.connectedAccountId);

    if (!account?.userId || !allowedUserIds.has(account.userId)) {
      if (account?.userId) {
        logCronSkipped("autoplug", account.userId, plug.id);
      }
      continue;
    }

    // Over the plan's account cap (a downgrade switched it off), or moved to
    // another workspace than the post's: publishing skips this account, so
    // the plug must too. Held, not failed, so it resumes if that is undone.
    if (!account.isActive || plug.accountInPostWorkspace === false) {
      logCronSkipped("autoplug", account.userId, plug.id);
      continue;
    }

    if (!account?.encryptedAccessToken) {
      await db
        .update(autoPlugs)
        .set({ status: "failed", updatedAt: now })
        .where(eq(autoPlugs.id, plug.id));
      continue;
    }

    // The owner's own X app (OAuth 2.0): never Social0's app, never its
    // budget. An app that is out of credits / invalid, or X not answering the
    // refresh, holds the plug; an account that must reconnect fails it.
    let xAuth: XAuth | null = null;
    if (isXByokAccount(account)) {
      try {
        xAuth = await resolveXAuth(account);
      } catch (e) {
        const hold =
          isXAuthError(e) &&
          (e.code === "credential_inactive" || e.code === "refresh_unavailable");
        console.warn(
          "[cron/autoplug] own X app unavailable for plug",
          plug.id,
          isXAuthError(e) ? e.code : "error",
        );
        if (!hold) {
          await db
            .update(autoPlugs)
            .set({ status: "failed", updatedAt: now })
            .where(eq(autoPlugs.id, plug.id));
        }
        continue;
      }
    }

    // Social0's app (OAuth 1.0a): token + secret, exactly as before.
    let accessToken = "";
    let accessSecret: string | null = null;
    if (!xAuth) {
      try {
        accessToken = decryptToken(
          account.encryptedAccessToken,
          plug.connectedAccountId,
        );
        if (account.encryptedRefreshToken) {
          accessSecret = decryptToken(
            account.encryptedRefreshToken,
            plug.connectedAccountId,
          );
        }
      } catch (e) {
        console.error("[cron/autoplug] Decrypt token failed:", e);
        await db
          .update(autoPlugs)
          .set({ status: "failed", updatedAt: now })
          .where(eq(autoPlugs.id, plug.id));
        continue;
      }

      if (!accessSecret) {
        await db
          .update(autoPlugs)
          .set({ status: "failed", updatedAt: now })
          .where(eq(autoPlugs.id, plug.id));
        continue;
      }
    }

    const client = xAuth
      ? createXUserClient(xAuth.accessToken)
      : createXUserClient({
          appKey,
          appSecret,
          accessToken,
          accessSecret: accessSecret!,
        });

    // Read the tweet. A failed read changed nothing on X, so anything X or the
    // network might recover from leaves the plug watching for the next run;
    // only an answer that will not change (bad token, tweet gone) fails it.
    let count: number;
    try {
      const tweet = await client.v2.singleTweet(plug.platformPostId, {
        "tweet.fields": ["public_metrics"],
      });

      if (!tweet.data) {
        console.error(
          "[cron/autoplug] No tweet data for plug",
          plug.id,
          "platformPostId:",
          plug.platformPostId,
        );
        await db
          .update(autoPlugs)
          .set({ status: "failed", updatedAt: now })
          .where(eq(autoPlugs.id, plug.id));
        continue;
      }

      const metrics = tweet.data.public_metrics;
      const likeCount = metrics?.like_count ?? 0;
      const retweetCount = metrics?.retweet_count ?? 0;
      count = plug.metricType === "retweets" ? retweetCount : likeCount;
    } catch (e) {
      logXError("read", plug.id, plug.platformPostId, e);
      await noteXByokApiFailure(xAuth, e);
      const kind = classifyXError(e);
      if (kind === "rate_limited") {
        // The limit is per user token: the account's other plugs would only
        // 429 too, so leave them for a later run.
        rateLimitedAccounts.add(plug.connectedAccountId);
        continue;
      }
      if (kind === "server_error" || kind === "no_response") continue;
      await db
        .update(autoPlugs)
        .set({ status: "failed", updatedAt: now })
        .where(eq(autoPlugs.id, plug.id));
      continue;
    }

    if (count < plug.metricThreshold) {
      continue;
    }

    // The threshold is met and the reply is about to go out — the one step in
    // this loop that cannot be repeated. Claim it so two overlapping runs
    // cannot both post the plug comment.
    const claimKey = autoPlugClaimKey(plug.id);
    if (!(await claimCronWork(claimKey))) {
      console.info(
        "[cron/autoplug] plug already claimed by another run",
        plug.id,
      );
      continue;
    }

    // The reply is an X post (a link makes it 13x dearer): book it on the
    // owner's hidden X budget. Over budget = hold the plug, retry next run.
    // On the owner's own X app X bills them: only the BYOK safety cap.
    const spendKind = hasXLink(plug.plugComment) ? "linkPost" : "post";
    if (xAuth) {
      const capped = await takeXByokWrite(account.userId);
      if (capped) {
        console.warn("[cron/autoplug] own X app daily write cap refused the plug reply", plug.id);
        await releaseCronWork(claimKey);
        continue;
      }
    } else {
      const spend = await chargeXSpend({
        userId: account.userId,
        tier: tierByUser.get(account.userId),
        kind: spendKind,
      });
      if (!spend.ok) {
        console.warn("[cron/autoplug] X budget refused the plug reply", plug.id, spend.reason);
        await releaseCronWork(claimKey);
        continue;
      }
    }

    let plugTweetId: string | null;
    try {
      const replyRes = await client.v2.reply(
        plug.plugComment,
        plug.platformPostId,
      );
      plugTweetId = replyRes.data?.id ?? null;
    } catch (e) {
      logXError("reply", plug.id, plug.platformPostId, e);
      await noteXByokApiFailure(xAuth, e);
      const kind = classifyXError(e);
      // Only a clean 429 is known not to have posted; anything else may have.
      if (kind === "rate_limited" && !xAuth) {
        await refundXSpend({ userId: account.userId, kind: spendKind });
      }
      // X refused with a 429: no reply was created, so retry on a later run
      // and hand the claim back for it. A 5xx/408 can come after X made the
      // reply, and a request with no answer may have posted it too: retrying
      // either could post it twice, so fail it, as for any other refusal.
      if (kind === "rate_limited") {
        rateLimitedAccounts.add(plug.connectedAccountId);
        await releaseCronWork(claimKey);
        continue;
      }
      await db
        .update(autoPlugs)
        .set({ status: "failed", updatedAt: now })
        .where(eq(autoPlugs.id, plug.id));
      continue;
    }

    triggered++;
    try {
      await retryBookingWrite(() =>
        db
          .update(autoPlugs)
          .set({
            status: "triggered",
            plugTweetId,
            updatedAt: now,
          })
          .where(eq(autoPlugs.id, plug.id)),
      );
    } catch (e) {
      // The reply is out but the plug still reads watching. Hold the claim so
      // a later run (every 5 minutes) does not post it again once the normal
      // lease lapses. Keep going for the other plugs.
      console.error("[cron/autoplug] could not mark plug triggered", plug.id, e);
      await holdCronWork(claimKey);
    }
  }

  return { checked, triggered, expired };
}
