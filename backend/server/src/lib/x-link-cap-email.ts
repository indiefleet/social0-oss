import { and, eq, isNull, sql } from "drizzle-orm";
import { db } from "../db/index.js";
import {
  connectedAccounts,
  postPublications,
  posts,
  user,
  userSettings,
} from "../db/schema.js";
import { sendEmail } from "./mail.js";
import { claim, wrap } from "./lifecycle-emails.js";
import { getSubscriptionForUser } from "./subscription.js";
import {
  X_LINK_AGENCY_EMAIL_FROM,
  X_LINK_NOTICE_FROM,
  X_LINK_POST_LIMITS,
  countXLinkPosts,
  utcMonthKey,
  utcMonthRange,
  xLinkLimitFor,
} from "./x-link-cap.js";

const UPGRADE_URL = "https://social0.app/dashboard/settings/billing";

/** Count at which this plan's email goes: 30 of 50, or 120 of 150 on Agency. */
export const xLinkEmailFrom = (tier: string): number =>
  tier === "agency" ? X_LINK_AGENCY_EMAIL_FROM : X_LINK_NOTICE_FROM;

export function buildXLinkCapEmail(input: { count: number; tier: string }): {
  subject: string;
  html: string;
} {
  const agency = input.tier === "agency";
  const cap = xLinkLimitFor(input.tier);
  const paragraphs = [
    "Hi,",
    "Thanks for using Social0, great to see your X account so active.",
    `A heads-up: X charges us for every post published through its API, and a post with a link costs us about 13 times more than one without. You've posted ${input.count} X posts with links this month. Your plan includes up to ${cap} a month, and after that new X posts with links are paused until next month. Posts without links stay unlimited, and links on other platforms don't count.`,
    ...(agency
      ? []
      : [
          `If you need more, the Agency plan covers ${X_LINK_POST_LIMITS.agency} X link posts a month: <a href="${UPGRADE_URL}">${UPGRADE_URL}</a>`,
        ]),
    "Happy to answer any questions, just reply here.",
    "Abhishek<br>Founder, Social0",
  ];
  return {
    subject: "Your X link posts this month",
    html: wrap(paragraphs, false),
  };
}

/**
 * Cron (rides the 10 minute lifecycle tick): once per user per UTC month, when
 * their X link posts reach the plan's trigger. The sent-log key
 * `xLinkCap:YYYY-MM` in user_settings.lifecycle_emails is claimed before
 * sending, so overlapping runs and later ticks never send twice. Not gated by
 * "Automation emails": it explains a limit.
 */
export async function runXLinkCapEmails(now = new Date()): Promise<{
  sent: number;
  failed: number;
}> {
  const { start, end } = utcMonthRange(now);
  const key = `xLinkCap:${utcMonthKey(now)}`;
  // Users with enough X posts this month to possibly reach the lowest trigger.
  const candidates = await db
    .select({ userId: posts.userId })
    .from(postPublications)
    .innerJoin(posts, eq(posts.id, postPublications.postId))
    .innerJoin(
      connectedAccounts,
      eq(connectedAccounts.id, postPublications.connectedAccountId),
    )
    .where(
      and(
        eq(connectedAccounts.platform, "twitter_x"),
        // Own X app accounts are not capped, so they never trigger this email.
        isNull(connectedAccounts.xAppCredentialId),
        sql`(
          (${postPublications.status} = 'published' and ${postPublications.publishedAt} >= ${start} and ${postPublications.publishedAt} < ${end})
          or (${postPublications.status} in ('pending','publishing') and ${posts.status} in ('scheduled','publishing') and ${posts.scheduledAt} >= ${start} and ${posts.scheduledAt} < ${end})
        )`,
      ),
    )
    .groupBy(posts.userId)
    .having(sql`count(*) >= ${X_LINK_NOTICE_FROM}`);

  let sent = 0;
  let failed = 0;
  for (const c of candidates) {
    try {
      const { tier } = await getSubscriptionForUser(c.userId);
      const count = await countXLinkPosts(c.userId, now);
      if (count < xLinkEmailFrom(tier)) continue;
      const [u] = await db
        .select({ email: user.email })
        .from(user)
        .where(eq(user.id, c.userId))
        .limit(1);
      if (!u?.email) continue;
      if (!(await claim(c.userId, key, now))) continue;
      try {
        const { subject, html } = buildXLinkCapEmail({ count, tier });
        await sendEmail({
          to: u.email,
          subject,
          html,
          idempotencyKey: `x-link-cap-${utcMonthKey(now)}-${c.userId}`,
        });
        sent++;
      } catch (err) {
        // Give the slot back so the next tick retries.
        await db
          .update(userSettings)
          .set({ lifecycleEmails: sql`${userSettings.lifecycleEmails} - ${key}` })
          .where(eq(userSettings.userId, c.userId));
        throw err;
      }
    } catch (err) {
      failed++;
      console.error("[x-link-cap-email] failed", c.userId, String(err));
    }
  }
  return { sent, failed };
}
