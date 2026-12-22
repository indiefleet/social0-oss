import { LEGAL_ENTITY, isActiveTier } from "@social0/shared";
import { and, eq, gte, lte, ne, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { postPublications, posts, user, userSettings } from "@/db/schema";
import { claim, MAX_SENDS_PER_RUN } from "@/lib/lifecycle-emails";
import { sendEmail } from "@/lib/mail";
import { unsubscribeHeaders } from "@/lib/unsubscribe";

/**
 * "Why did you leave?" note to a customer who paid and then stopped.
 * Churn events (all read from user_settings, which the Dodo webhook writes):
 *   cancelled  cancelled_at   (cancel at period end, or cancelled outright)
 *   ended      plan_ended_at  (subscription cancelled, expired or failed)
 *   onHold     payment_failed_at, still unpaid 7 days on (after the card email)
 *   inactive   still paying, no sign-in and no post for 21 days
 * Only events after CHURN_EMAIL_START count, so the people already emailed by
 * hand on 2026-12-18 never get it. One note per churn, kept in
 * user_settings.lifecycle_emails as `churn:<event date>`; a customer who
 * returns and churns again is asked again after 90 days. Off with
 * CHURN_EMAIL=off. "Automation emails" off in Settings stops it.
 */

/** Default start: churn before this was handled by hand. Override with CHURN_EMAIL_START. */
export const CHURN_DEFAULT_START = new Date("2026-12-19T00:00:00Z");
export const INACTIVE_DAYS = 21;
export const REASK_DAYS = 90;
const MIN = 60_000;
const DAY = 24 * 60 * MIN;
const ON_HOLD_WAIT = 7 * DAY;

export function churnEmailEnabled(): boolean {
  return (process.env.CHURN_EMAIL ?? "on").trim().toLowerCase() !== "off";
}

export function churnStart(): Date {
  const raw = process.env.CHURN_EMAIL_START?.trim();
  const d = raw ? new Date(raw) : null;
  return d && Number.isFinite(d.getTime()) ? d : CHURN_DEFAULT_START;
}

export type ChurnCandidate = {
  sent: Record<string, string>;
  automationEmails: boolean;
  tier: string;
  hasPaid: boolean;
  cancelAtPeriodEnd: boolean;
  cancelledAt: Date | null;
  planEndedAt: Date | null;
  paymentFailedAt: Date | null;
  /** Latest sign-in or post (null when there is no trace of either). */
  lastActiveAt: Date | null;
};

/** The sent-log key (`churn:<event date>`) when a churn note is due now, else null. */
export function dueChurn(c: ChurnCandidate, now: Date, start: Date): string | null {
  if (!c.hasPaid || !c.automationEmails) return null;
  // Once per churn: any earlier churn (or the old cancel note) in the last 90 days blocks it.
  for (const [k, at] of Object.entries(c.sent)) {
    if (k !== "cancel" && !k.startsWith("churn:")) continue;
    const t = Date.parse(at);
    if (!Number.isFinite(t) || now.getTime() - t < REASK_DAYS * DAY) return null;
  }
  // A churn that began before the start date was handled by hand on 2026-12-18
  // (cancel at period end, then the plan ends later; card failed, then ends).
  // Its follow-up events must not mail the same person a second time.
  if ([c.cancelledAt, c.planEndedAt, c.paymentFailedAt].some((at) => at && at < start)) return null;
  const paying = isActiveTier(c.tier);
  const events: Date[] = [];
  const settled = (at: Date | null, wait: number) =>
    at && at >= start && now.getTime() - at.getTime() >= wait ? at : null;

  const cancelled = settled(c.cancelledAt, 10 * MIN);
  if (cancelled && (!paying || c.cancelAtPeriodEnd)) events.push(cancelled);
  const ended = settled(c.planEndedAt, 10 * MIN);
  if (ended && !paying) events.push(ended);
  const held = settled(c.paymentFailedAt, ON_HOLD_WAIT);
  if (held && !paying) events.push(held);
  if (paying && c.lastActiveAt) {
    // The 21-day mark must fall after the start date, or this is backlog.
    const crossed = new Date(c.lastActiveAt.getTime() + INACTIVE_DAYS * DAY);
    if (crossed >= start && crossed <= now) events.push(crossed);
  }
  if (!events.length) return null;
  const first = events.reduce((a, b) => (a < b ? a : b));
  return `churn:${first.toISOString().slice(0, 10)}`;
}

export function buildChurnEmail(name: string | null): { subject: string; text: string } {
  const first = name?.trim().split(/\s+/)[0] || "there";
  return {
    subject: "Quick question about Social0",
    text: [
      `Hi ${first},`,
      "",
      "I'm Abhishek, I built Social0. I saw you stopped using it, and I'd really like to know why. Was something missing, broken, too pricey, or did your needs change?",
      "",
      "Even one line helps me fix it. I read every reply.",
      "",
      "Abhishek",
    ].join("\n"),
  };
}

function excluded(email: string): boolean {
  const list = (process.env.CHURN_EMAIL_EXCLUDE ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return list.includes(email.toLowerCase());
}

/** Cron entry (every 10 min, beside the lifecycle pack). */
export async function runChurnEmails(now = new Date()): Promise<{ sent: number; failed: number }> {
  let sent = 0;
  let failed = 0;
  if (!churnEmailEnabled()) return { sent, failed };

  const start = churnStart();
  const idleBefore = new Date(now.getTime() - INACTIVE_DAYS * DAY);
  // Latest sign-in (session refresh) or post; accounts created that long ago count as seen then.
  const lastActiveAt = sql<Date | null>`greatest(
    (select max(coalesce(s.updated_at, s.created_at)) from session s where s.user_id = ${user.id}),
    (select max(${posts.createdAt}) from ${posts} where ${posts.userId} = ${user.id} and ${posts.status} <> 'draft'),
    (select max(${postPublications.publishedAt}) from ${postPublications} inner join ${posts} on ${posts.id} = ${postPublications.postId} where ${posts.userId} = ${user.id}),
    ${user.createdAt}
  )`;

  const rows = await db
    .select({
      id: user.id,
      email: user.email,
      name: user.name,
      sent: userSettings.lifecycleEmails,
      automationEmails: userSettings.automationEmails,
      tier: userSettings.subscriptionTier,
      cancelAtPeriodEnd: userSettings.subscriptionCancelAtPeriodEnd,
      cancelledAt: userSettings.cancelledAt,
      planEndedAt: userSettings.planEndedAt,
      paymentFailedAt: userSettings.paymentFailedAt,
      lastActiveAt,
    })
    .from(user)
    .innerJoin(userSettings, eq(userSettings.userId, user.id))
    .where(
      and(
        eq(user.emailVerified, true),
        ne(user.email, ""),
        eq(userSettings.hasUsedTrial, true),
        ne(userSettings.automationEmails, false),
        or(
          gte(userSettings.cancelledAt, start),
          gte(userSettings.planEndedAt, start),
          gte(userSettings.paymentFailedAt, start),
          and(
            ne(userSettings.subscriptionTier, "free"),
            lte(lastActiveAt, idleBefore),
            gte(lastActiveAt, new Date(start.getTime() - INACTIVE_DAYS * DAY)),
          ),
        ),
      ),
    );

  for (const r of rows) {
    if (sent >= MAX_SENDS_PER_RUN) break;
    if (excluded(r.email)) continue;
    const key = dueChurn(
      {
        sent: r.sent ?? {},
        automationEmails: r.automationEmails ?? true,
        tier: r.tier ?? "free",
        hasPaid: true,
        cancelAtPeriodEnd: r.cancelAtPeriodEnd ?? false,
        cancelledAt: r.cancelledAt,
        planEndedAt: r.planEndedAt,
        paymentFailedAt: r.paymentFailedAt,
        lastActiveAt: r.lastActiveAt ? new Date(r.lastActiveAt) : null,
      },
      now,
      start,
    );
    if (!key) continue;
    try {
      if (!(await claim(r.id, key, now))) continue;
      const { subject, text } = buildChurnEmail(r.name);
      try {
        // Awaited: on Workers the isolate dies with the request.
        await sendEmail({
          to: r.email,
          subject,
          text,
          replyTo: process.env.CHURN_EMAIL_REPLY_TO?.trim() || LEGAL_ENTITY.supportEmail,
          idempotencyKey: `lifecycle-${key}-${r.id}`,
          headers: unsubscribeHeaders(r.id),
        });
        sent++;
      } catch (err) {
        await db
          .update(userSettings)
          .set({ lifecycleEmails: sql`${userSettings.lifecycleEmails} - ${key}::text` })
          .where(eq(userSettings.userId, r.id));
        throw err;
      }
    } catch (err) {
      failed++;
      console.error("[churn-email] send failed", key, r.id, String(err));
    }
  }
  return { sent, failed };
}
