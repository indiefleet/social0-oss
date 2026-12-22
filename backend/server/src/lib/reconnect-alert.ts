import { escapeHtml, NEVER_EXPIRES_PLATFORMS } from "@social0/shared";
import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { connectedAccounts, user, userSettings } from "@/db/schema";
import { sendEmail } from "@/lib/mail";
import { unsubscribeHeaders } from "@/lib/unsubscribe";
import { PLATFORMS } from "@/lib/platforms";

/**
 * "Reconnect your account" email. The token health sweep marks an account
 * token_status = 'expired'; until now the user only saw it in the app. One
 * email per user per 7 days lists every expired account, with a link to the
 * Connections page (where each row has Reconnect). Sent only when
 * LIFECYCLE_EMAILS is exactly "on" and Automation emails are on; runs in the
 * lifecycle cron. Sent-log key: user_settings.lifecycle_emails.reconnect.
 */
export const RECONNECT_KEY = "reconnect";
export const RECONNECT_COOLDOWN_MS = 7 * 24 * 3_600_000;
export const MAX_RECONNECT_SENDS_PER_RUN = 40;
const CONNECTIONS_URL = "https://social0.app/dashboard/connections";
const SETTINGS_URL = "https://social0.app/dashboard/settings";

export function reconnectDue(sentAt: string | undefined, now: Date): boolean {
  const last = sentAt ? Date.parse(sentAt) : NaN;
  return !Number.isFinite(last) || now.getTime() - last >= RECONNECT_COOLDOWN_MS;
}

export function buildReconnectEmail(input: {
  name: string | null;
  accounts: { platform: string; username: string | null }[];
}): { subject: string; html: string } {
  const first = escapeHtml(input.name?.trim().split(/\s+/)[0] || "there");
  const label = (a: { platform: string; username: string | null }) => {
    const net = PLATFORMS.find((p) => p.id === a.platform)?.name ?? a.platform;
    return escapeHtml(a.username ? `${net} (@${a.username.replace(/^@/, "")})` : net);
  };
  const list = input.accounts.slice(0, 5).map((a) => `<li>${label(a)}</li>`).join("");
  const more = input.accounts.length > 5 ? `<p style="margin:0 0 14px">and ${input.accounts.length - 5} more</p>` : "";
  const one = input.accounts.length === 1;
  return {
    subject: one ? `Reconnect ${label(input.accounts[0])} to keep posting` : "Reconnect your accounts to keep posting",
    html: `<div style="font-family:-apple-system,Segoe UI,sans-serif;font-size:15px;line-height:1.55;color:#151513;max-width:560px"><p style="margin:0 0 14px">Hey ${first},</p><p style="margin:0 0 14px">${one ? "This account's login has expired" : "These accounts' logins have expired"}, so Social0 can't publish to ${one ? "it" : "them"} until you reconnect (about 30 seconds):</p><ul style="margin:0 0 14px;padding-left:20px">${list}</ul>${more}<p style="margin:0 0 14px"><a href="${CONNECTIONS_URL}">Reconnect on social0.app/dashboard/connections</a></p><p style="margin:0 0 14px">Posts scheduled for these accounts will fail until then.</p><p style="margin:0 0 14px">Abhishek</p><p style="margin:24px 0 0;font-size:12px;color:#8a8880">Don't want these? Turn off Automation emails in <a href="${SETTINGS_URL}" style="color:#8a8880">Settings</a>.</p></div>`,
  };
}

/** Cron entry, beside runLifecyclePack. */
export async function runReconnectAlerts(now = new Date()): Promise<{ sent: number; failed: number }> {
  let sent = 0;
  let failed = 0;
  if (process.env.LIFECYCLE_EMAILS !== "on") return { sent, failed };

  const expired = await db
    .select({
      userId: connectedAccounts.userId,
      platform: connectedAccounts.platform,
      username: connectedAccounts.platformUsername,
    })
    .from(connectedAccounts)
    .where(and(eq(connectedAccounts.isActive, true), eq(connectedAccounts.tokenStatus, "expired")));
  const byUser = new Map<string, { platform: string; username: string | null }[]>();
  for (const a of expired) {
    if (NEVER_EXPIRES_PLATFORMS.has(a.platform)) continue;
    byUser.set(a.userId, [...(byUser.get(a.userId) ?? []), { platform: a.platform, username: a.username }]);
  }
  if (byUser.size === 0) return { sent, failed };

  const users = await db
    .select({
      id: user.id,
      email: user.email,
      name: user.name,
      automationEmails: userSettings.automationEmails,
      sent: userSettings.lifecycleEmails,
    })
    .from(user)
    .leftJoin(userSettings, eq(userSettings.userId, user.id))
    .where(and(inArray(user.id, [...byUser.keys()]), eq(user.emailVerified, true)));

  for (const u of users) {
    if (sent >= MAX_RECONNECT_SENDS_PER_RUN) break;
    if (!u.email || !(u.automationEmails ?? true)) continue;
    if (!reconnectDue(u.sent?.[RECONNECT_KEY], now)) continue;
    const { subject, html } = buildReconnectEmail({ name: u.name, accounts: byUser.get(u.id) ?? [] });
    try {
      // Mark first, undo on failure: an overlapping run then skips this user.
      const at = now.toISOString();
      const mark = JSON.stringify({ [RECONNECT_KEY]: at });
      const rows = await db
        .insert(userSettings)
        .values({ userId: u.id, lifecycleEmails: { [RECONNECT_KEY]: at } })
        .onConflictDoUpdate({
          target: userSettings.userId,
          set: { lifecycleEmails: sql`${userSettings.lifecycleEmails} || ${mark}::jsonb` },
          setWhere: sql`coalesce((${userSettings.lifecycleEmails} ->> ${RECONNECT_KEY}::text)::timestamptz < ${at}::timestamptz - interval '7 days', true)`,
        })
        .returning({ userId: userSettings.userId });
      if (rows.length === 0) continue;
      try {
        await sendEmail({ to: u.email, subject, html, idempotencyKey: `reconnect-${u.id}-${at.slice(0, 10)}`, headers: unsubscribeHeaders(u.id) });
        sent++;
      } catch (err) {
        await db
          .update(userSettings)
          .set({ lifecycleEmails: sql`${userSettings.lifecycleEmails} - ${RECONNECT_KEY}::text` })
          .where(eq(userSettings.userId, u.id));
        throw err;
      }
    } catch (err) {
      failed++;
      console.error("[reconnect-alert] send failed", u.id, String(err));
    }
  }
  return { sent, failed };
}
