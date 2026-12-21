/**
 * Tell the owner when their own X app stops working (keys rejected, out of X
 * API credits, suspended / revoked): once per status change.
 *
 * `x_app_credentials.status_notified` holds the status last emailed about. A
 * run claims a row by setting it to the current status in the same UPDATE
 * that checks it differs, so overlapping runs never send twice; a failed send
 * gives the claim back for the next tick. Back to active clears it
 * (`setXAppCredentialStatus`), so the next failure emails again.
 * Rides the 10 minute lifecycle cron tick; not gated by "Automation emails"
 * (posts are failing because of it).
 */
import { and, eq, ne, or, isNull, sql } from "drizzle-orm";
import { db } from "../db/index.js";
import { user, xAppCredentials } from "../db/schema.js";
import { sendEmail } from "./mail.js";
import { wrap } from "./lifecycle-emails.js";
import { X_APP_STATUS_MESSAGES, type XAppCredentialStatus } from "./x-auth.js";

const CONNECTIONS_URL = "https://social0.app/dashboard/connections";
const BATCH = 100;

const SUBJECTS: Record<Exclude<XAppCredentialStatus, "active">, string> = {
  invalid: "X rejected your X app's keys",
  no_credits: "Your X app is out of X API credits",
  revoked: "X suspended or revoked your X app",
};

export function buildXAppStatusEmail(input: {
  status: Exclude<XAppCredentialStatus, "active">;
  keyLast4: string;
}): { subject: string; html: string } {
  const paragraphs = [
    "Hi,",
    `Posts to X through your own X app (Client ID ending ${input.keyLast4}) are paused. ${X_APP_STATUS_MESSAGES[input.status]}`,
    "Until then, scheduled X posts on accounts connected through your app will fail. Posts to other networks are not affected.",
    `Fix it here, then press Retry: <a href="${CONNECTIONS_URL}">${CONNECTIONS_URL}</a>`,
    "Abhishek<br>Founder, Social0",
  ];
  return { subject: SUBJECTS[input.status], html: wrap(paragraphs, false) };
}

export async function runXAppStatusEmails(): Promise<{ sent: number; failed: number }> {
  const due = await db
    .select({
      id: xAppCredentials.id,
      userId: xAppCredentials.userId,
      status: xAppCredentials.status,
      keyLast4: xAppCredentials.keyLast4,
      statusNotified: xAppCredentials.statusNotified,
      updatedAt: xAppCredentials.updatedAt,
    })
    .from(xAppCredentials)
    .where(
      and(
        ne(xAppCredentials.status, "active"),
        or(isNull(xAppCredentials.statusNotified), ne(xAppCredentials.statusNotified, xAppCredentials.status)),
      ),
    )
    .limit(BATCH);

  let sent = 0;
  let failed = 0;
  for (const row of due) {
    const status = row.status;
    if (status === "active") continue;
    try {
      // Claim: only if the status is still what we read and not yet notified.
      const claimed = await db
        .update(xAppCredentials)
        .set({ statusNotified: status })
        .where(
          and(
            eq(xAppCredentials.id, row.id),
            eq(xAppCredentials.status, status),
            sql`${xAppCredentials.statusNotified} is distinct from ${status}`,
          ),
        )
        .returning({ id: xAppCredentials.id });
      if (!claimed.length) continue;
      const [owner] = await db.select({ email: user.email }).from(user).where(eq(user.id, row.userId)).limit(1);
      if (!owner?.email) continue;
      try {
        const { subject, html } = buildXAppStatusEmail({ status, keyLast4: row.keyLast4 });
        await sendEmail({
          to: owner.email,
          subject,
          html,
          // Per change: the status write stamped updated_at.
          idempotencyKey: `x-app-status-${row.id}-${status}-${row.updatedAt.getTime()}`,
        });
        sent++;
      } catch (err) {
        await db
          .update(xAppCredentials)
          .set({ statusNotified: row.statusNotified })
          .where(and(eq(xAppCredentials.id, row.id), eq(xAppCredentials.statusNotified, status)));
        throw err;
      }
    } catch (err) {
      failed++;
      console.error("[x-app-status-email] failed", row.id, String(err));
    }
  }
  return { sent, failed };
}
