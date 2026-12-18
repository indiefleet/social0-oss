import { escapeHtml } from "@social0/shared";
import { db } from "@/db";
import { user, userSettings } from "@/db/schema";
import { eq, sql } from "drizzle-orm";
import {
  claimPostMetadataKey,
  FAILURE_EMAIL_SENT_KEY,
  releasePostMetadataKey,
} from "@/lib/post-metadata-claim";
import { env } from "@/lib/env";
import { sendEmail } from "@/lib/mail";
import { PLATFORMS } from "@/lib/platforms";
import { classifyPublicationError } from "@/lib/publication-error-kind";

export type PostFailureEmailItem = {
  platform: string;
  platformUsername?: string | null;
  error?: string | null;
};

/**
 * One failure email per publish attempt (queue retries / parallel finalize
 * safe). A Retry re-arms it: see `rearmPublishOutcomeClaims`.
 */
function claimPostFailureEmail(postId: string): Promise<boolean> {
  return claimPostMetadataKey(postId, FAILURE_EMAIL_SENT_KEY);
}

/** Allow a later retry if the provider send failed after we claimed. */
function releasePostFailureEmailClaim(postId: string): Promise<void> {
  return releasePostMetadataKey(postId, FAILURE_EMAIL_SENT_KEY);
}

function platformDisplayName(platformId: string): string {
  return PLATFORMS.find((p) => p.id === platformId)?.name ?? platformId;
}

function accountLabel(platform: string, platformUsername?: string | null): string {
  const name = platformDisplayName(platform);
  const handle = platformUsername?.trim();
  if (handle) {
    const formatted = handle.startsWith("@") ? handle : `@${handle}`;
    return `${name} (${formatted})`;
  }
  return name;
}

export function buildPostFailureEmailHtml(input: {
  postUrl: string;
  connectionsUrl: string;
  failures: PostFailureEmailItem[];
}): string {
  // A dead login is fixed on the Connections page, not by retrying the post.
  const needsReconnect = input.failures.some(
    (f) => classifyPublicationError({ error: f.error, platform: f.platform }) === "reconnect",
  );
  const rows = input.failures
    .map(
      (f) => `
        <li style="margin:0 0 12px;padding:12px 14px;border:1px solid #e5e7eb;border-radius:10px;background:#fafafa">
          <p style="margin:0 0 4px;font-size:14px;font-weight:600;color:#111827">
            ${escapeHtml(accountLabel(f.platform, f.platformUsername))}
          </p>
          ${
            f.error
              ? `<p style="margin:0;font-size:13px;color:#6b7280">${escapeHtml(f.error)}</p>`
              : ""
          }
        </li>`,
    )
    .join("");

  return `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;max-width:520px;margin:0 auto;color:#111827">
      <h2 style="font-size:20px;font-weight:600;margin:0 0 8px">Your post did not publish everywhere</h2>
      <p style="margin:0 0 16px;font-size:14px;line-height:1.5;color:#4b5563">
        One or more platforms failed when Social0 tried to publish your post. Other platforms may still have succeeded.
      </p>
      <ul style="margin:0 0 20px;padding:0;list-style:none">${rows}</ul>
      <a href="${escapeHtml(input.postUrl)}" style="display:inline-block;background:#10b981;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;padding:12px 18px;border-radius:10px">
        View post details
      </a>${
        needsReconnect
          ? `
      <p style="margin:16px 0 0;font-size:14px;color:#4b5563">
        This looks like an expired login. <a href="${escapeHtml(input.connectionsUrl)}" style="color:#059669;font-weight:600">Reconnect your account</a>, then retry the post.
      </p>`
          : ""
      }
      <p style="margin:20px 0 0;font-size:12px;color:#9ca3af">
        You can turn off these emails in Settings → Email preferences.
      </p>
    </div>
  `;
}

/** Failure emails one user gets per UTC day; after that, one digest, then silence. */
export const FAILURE_EMAILS_PER_DAY = (() => {
  const n = Number(process.env.POST_FAILURE_EMAILS_PER_DAY);
  return Number.isInteger(n) && n > 0 ? n : 5;
})();

/**
 * Count one more failure email for this user today and return the new count
 * (one `pfail` key, "<UTC day>:<n>", in user_settings.lifecycle_emails, so it
 * never grows). A user with no settings row is never capped.
 */
export async function countFailureEmailToday(userId: string, now = new Date()): Promise<number> {
  const day = now.toISOString().slice(0, 10);
  const res = await db.execute(sql`
    UPDATE user_settings SET lifecycle_emails = coalesce(lifecycle_emails, '{}'::jsonb) || jsonb_build_object('pfail',
      ${day}::text || ':' || (CASE WHEN split_part(coalesce(lifecycle_emails ->> 'pfail', ''), ':', 1) = ${day}::text
        THEN split_part(lifecycle_emails ->> 'pfail', ':', 2)::int + 1 ELSE 1 END)::text)
    WHERE user_id = ${userId}
    RETURNING split_part(lifecycle_emails ->> 'pfail', ':', 2)::int AS n`);
  const row = (res as unknown as { rows: Array<{ n: number }> }).rows[0];
  return row?.n ?? 0;
}

export function buildPostFailureDigestHtml(input: { postsUrl: string; connectionsUrl: string }): string {
  return `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;max-width:520px;margin:0 auto;color:#111827">
      <h2 style="font-size:20px;font-weight:600;margin:0 0 8px">Several of your posts did not publish today</h2>
      <p style="margin:0 0 16px;font-size:14px;line-height:1.5;color:#4b5563">
        To keep your inbox quiet, this is the only failure email you will get for the rest of today. Open your posts to see what failed.
        If it is an expired login, <a href="${escapeHtml(input.connectionsUrl)}" style="color:#059669;font-weight:600">reconnect your account</a> and retry.
      </p>
      <a href="${escapeHtml(input.postsUrl)}" style="display:inline-block;background:#10b981;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;padding:12px 18px;border-radius:10px">
        View your posts
      </a>
      <p style="margin:20px 0 0;font-size:12px;color:#9ca3af">
        You can turn off these emails in Settings → Email preferences.
      </p>
    </div>
  `;
}

/** Send a post-failure email when automation + this preference are enabled. Never throws. */
export async function maybeSendPostFailureEmail(input: {
  userId: string;
  postId: string;
  failures: PostFailureEmailItem[];
}): Promise<void> {
  if (input.failures.length === 0) return;

  try {
    const [settingsRow, userRow] = await Promise.all([
      db.query.userSettings.findFirst({
        where: eq(userSettings.userId, input.userId),
        columns: { automationEmails: true, emailOnPostFailed: true },
      }),
      db.query.user.findFirst({
        where: eq(user.id, input.userId),
        columns: { email: true, name: true },
      }),
    ]);

    const automationOn = settingsRow?.automationEmails ?? true;
    const postFailureOn = settingsRow?.emailOnPostFailed ?? true;
    if (!automationOn || !postFailureOn) {
      console.info(
        "[post-failure-email] skipped: preference off",
        input.postId,
        { automationOn, postFailureOn },
      );
      return;
    }

    const email = userRow?.email?.trim();
    if (!email) {
      console.warn("[post-failure-email] skipped: user has no email", input.postId);
      return;
    }

    if (!(await claimPostFailureEmail(input.postId))) {
      console.info(
        "[post-failure-email] skipped: already claimed",
        input.postId,
      );
      return;
    }

    const postUrl = `${env.NEXT_PUBLIC_APP_URL.replace(/\/$/, "")}/dashboard/posts/${input.postId}`;
    const connectionsUrl = `${env.NEXT_PUBLIC_APP_URL.replace(/\/$/, "")}/dashboard/connections`;

    // Over the daily limit (a dead token with hundreds of scheduled posts):
    // one digest, then nothing until tomorrow. The claim above stays, so a
    // retry of the same post does not count twice.
    const nToday = await countFailureEmailToday(input.userId);
    if (nToday > FAILURE_EMAILS_PER_DAY + 1) {
      console.info("[post-failure-email] skipped: daily limit", input.postId);
      return;
    }
    if (nToday === FAILURE_EMAILS_PER_DAY + 1) {
      await sendEmail({
        to: email,
        subject: "Several of your posts did not publish today",
        html: buildPostFailureDigestHtml({
          postsUrl: `${env.NEXT_PUBLIC_APP_URL.replace(/\/$/, "")}/dashboard/posts`,
          connectionsUrl,
        }),
      });
      return;
    }
    const subject =
      input.failures.length === 1
        ? `Post failed on ${accountLabel(
            input.failures[0].platform,
            input.failures[0].platformUsername,
          )}`
        : `${input.failures.length} platforms failed to publish your post`;

    try {
      const sent = await sendEmail({
        to: email,
        subject,
        html: buildPostFailureEmailHtml({ postUrl, connectionsUrl, failures: input.failures }),
      });
      console.info("[post-failure-email] sent", {
        postId: input.postId,
        to: email,
        resendId: sent.id ?? null,
        failures: input.failures.length,
      });
    } catch (sendErr) {
      await releasePostFailureEmailClaim(input.postId).catch((releaseErr) =>
        console.error(
          "[post-failure-email] failed to release claim after send error:",
          releaseErr,
        ),
      );
      throw sendErr;
    }
  } catch (err) {
    console.error("[post-failure-email] Failed to send:", err);
  }
}
