import { and, eq, inArray, isNull, like, ne, or, sql, type SQL } from "drizzle-orm";
import { db } from "../db/index.js";
import { connectedAccounts, postPublications, posts } from "../db/schema.js";
import { getSubscriptionForUser } from "./subscription.js";

/**
 * Hidden monthly cap on X posts that contain a link. X bills Social0 about
 * $0.20 per API post with a URL (vs $0.015 without), so links are metered.
 * Never shown publicly (pricing, docs, FAQ, llms.txt, MCP docs).
 *
 * Unit: publications to an X account, per workspace owner (`posts.user_id`),
 * per UTC calendar month. A post counts once per X account whose text (caption,
 * per-account caption, any thread part) holds a URL. Counted when published,
 * and, at submit time, also while scheduled for that month.
 *
 * X accounts on their owner's own X app (`x_app_credential_id` set) are not
 * counted or capped: X bills that app, not Social0. Counting follows the
 * account's current app, so a post sent through the owner's app and the
 * account later switched back to Social0's app counts from then on.
 */
export const X_LINK_POST_LIMITS = { agency: 150, other: 50 } as const;
/** In-app notice starts here (not before). */
export const X_LINK_NOTICE_FROM = 30;
/** The Agency email goes at this many of its 150. */
export const X_LINK_AGENCY_EMAIL_FROM = 120;

export const xLinkLimitFor = (tier: string | null | undefined): number =>
  tier === "agency" ? X_LINK_POST_LIMITS.agency : X_LINK_POST_LIMITS.other;

export function xLinkCapMessage(tier: string | null | undefined): string {
  const limit = xLinkLimitFor(tier);
  return tier === "agency"
    ? `X link post limit reached for this month (${limit}). Remove the link.`
    : `X link post limit reached for this month (${limit}). Remove the link or upgrade to Agency.`;
}

import { hasXLink } from "@social0/shared/lib/x-link";
export { hasXLink };

const rec = (v: unknown): Record<string, unknown> | null =>
  v && typeof v === "object" && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : null;

/** Every text one X account's publication of this post sends. */
export function xPostTexts(
  content: string | null | undefined,
  metadata: unknown,
  accountId: string | null | undefined,
): string[] {
  const md = rec(metadata);
  const captions = rec(md?.accountCaptions);
  const own = accountId ? captions?.[accountId] : undefined;
  const texts = [typeof own === "string" ? own : (content ?? "")];
  const parts = rec(md?.twitterThread)?.parts;
  if (Array.isArray(parts)) {
    for (const p of parts) {
      const t = rec(p)?.text;
      if (typeof t === "string") texts.push(t);
    }
  }
  return texts;
}

export const xPostHasLink = (
  content: string | null | undefined,
  metadata: unknown,
  accountId?: string | null,
): boolean => xPostTexts(content, metadata, accountId).some(hasXLink);

/** [start, end) of the UTC calendar month holding `at`. */
export function utcMonthRange(at: Date): { start: Date; end: Date } {
  const y = at.getUTCFullYear();
  const m = at.getUTCMonth();
  return { start: new Date(Date.UTC(y, m, 1)), end: new Date(Date.UTC(y, m + 1, 1)) };
}

/** "2027-02", the dedupe key of the monthly email. */
export const utcMonthKey = (at: Date): string => at.toISOString().slice(0, 7);

/** The publications that count in a month, as a SQL condition. */
function inMonth(
  start: Date,
  end: Date,
  publishedOnly: boolean,
): SQL | undefined {
  const published = and(
    eq(postPublications.status, "published"),
    sql`${postPublications.publishedAt} >= ${start}`,
    sql`${postPublications.publishedAt} < ${end}`,
  );
  if (publishedOnly) return published;
  return or(
    published,
    and(
      inArray(postPublications.status, ["pending", "publishing"]),
      inArray(posts.status, ["scheduled", "publishing"]),
      sql`${posts.scheduledAt} >= ${start}`,
      sql`${posts.scheduledAt} < ${end}`,
    ),
  );
}

/**
 * X link posts the owner has in the UTC month of `at`: published, plus (unless
 * `publishedOnly`) scheduled for that month. `excludePostId` leaves out the
 * post being (re)submitted.
 */
export async function countXLinkPosts(
  userId: string,
  at: Date,
  opts: { excludePostId?: string; publishedOnly?: boolean } = {},
): Promise<number> {
  const { start, end } = utcMonthRange(at);
  const rows = await db
    .select({
      content: posts.finalContent,
      metadata: posts.metadata,
      accountId: postPublications.connectedAccountId,
    })
    .from(postPublications)
    .innerJoin(posts, eq(posts.id, postPublications.postId))
    .leftJoin(
      connectedAccounts,
      eq(connectedAccounts.id, postPublications.connectedAccountId),
    )
    .where(
      and(
        eq(posts.userId, userId),
        opts.excludePostId ? ne(posts.id, opts.excludePostId) : undefined,
        // A disconnected account leaves a null platform; its posts keep a twitter URL.
        or(
          eq(connectedAccounts.platform, "twitter_x"),
          like(postPublications.platformPostUrl, "%twitter.com/%"),
        ),
        // Accounts on their owner's own X app never count (left join: a
        // disconnected account reads null and still counts, as before).
        isNull(connectedAccounts.xAppCredentialId),
        inMonth(start, end, !!opts.publishedOnly),
        // Cheap pre-filter; the exact URL check runs below.
        or(
          sql`${posts.finalContent} like '%.%'`,
          sql`${posts.metadata}::text like '%.%'`,
        ),
      ),
    );
  return rows.filter((r) => xPostHasLink(r.content, r.metadata, r.accountId)).length;
}

/**
 * Submit-time gate (create, edit, schedule, publish now, post again, /v1, MCP,
 * CLI all land here). Null = allowed; otherwise the error to return.
 * `accountIds` null means the post's own publications (needs `postId`).
 * Text with no link returns before any query.
 */
export async function xLinkCapError(input: {
  userId: string;
  content: string | null | undefined;
  metadata: unknown;
  accountIds: string[] | null;
  postId?: string;
  /** When it goes out; null = now. */
  at?: Date | null;
}): Promise<string | null> {
  const anyLink = [
    input.content,
    ...xPostTexts(input.content, input.metadata, null),
    ...Object.values(rec(rec(input.metadata)?.accountCaptions) ?? {}).map(String),
  ].some(hasXLink);
  if (!anyLink) return null;

  let ids = input.accountIds;
  if (ids === null && input.postId) {
    const pubs = await db
      .select({ id: postPublications.connectedAccountId })
      .from(postPublications)
      .where(eq(postPublications.postId, input.postId));
    ids = pubs.flatMap((p) => (p.id ? [p.id] : []));
  }
  if (!ids?.length) return null;
  const xAccounts = await db
    .select({ id: connectedAccounts.id })
    .from(connectedAccounts)
    .where(
      and(
        inArray(connectedAccounts.id, ids),
        eq(connectedAccounts.platform, "twitter_x"),
        // On their owner's own X app: no link cap.
        isNull(connectedAccounts.xAppCredentialId),
      ),
    );
  const newLinkPosts = xAccounts.filter((a) =>
    xPostHasLink(input.content, input.metadata, a.id),
  ).length;
  if (newLinkPosts === 0) return null;

  const { tier } = await getSubscriptionForUser(input.userId);
  const used = await countXLinkPosts(input.userId, input.at ?? new Date(), {
    excludePostId: input.postId,
  });
  return used + newLinkPosts > xLinkLimitFor(tier) ? xLinkCapMessage(tier) : null;
}

/**
 * Composer notice data. Null below the notice threshold: nothing about the
 * cap may reach a user before then.
 */
export async function getXLinkUsage(userId: string, now = new Date()) {
  const { tier } = await getSubscriptionForUser(userId);
  const used = await countXLinkPosts(userId, now);
  if (used < X_LINK_NOTICE_FROM) return null;
  return { used, limit: xLinkLimitFor(tier), isAgency: tier === "agency" };
}
