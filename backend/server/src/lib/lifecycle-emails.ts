import {
  CREATOR_MONTHLY_PRICE,
  escapeHtml,
  getPlanLimits,
  isActiveTier,
} from "@social0/shared";
import { and, eq, gte, lte, ne, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { connectedAccounts, postPublications, posts, user, userSettings } from "@/db/schema";
import { sendEmail } from "@/lib/mail";
import { PLATFORMS } from "@/lib/platforms";

/**
 * Founder lifecycle emails (plain notes from Abhishek, replies go to him):
 *   welcome    10 min after signup
 *   noAccount  24 h after signup, no connected account
 *   noPost     3 days after signup, an account but no post yet
 * Each goes once per user (user_settings.lifecycle_emails) and only inside a
 * window after signup, so users who signed up before this shipped get none.
 * "Automation emails" off in Settings stops all three.
 */
export type LifecycleKind = "welcome" | "noAccount" | "noPost";

const MIN = 60_000;
const HOUR = 60 * MIN;
const WINDOWS: Record<LifecycleKind, [number, number]> = {
  welcome: [10 * MIN, 24 * HOUR],
  noAccount: [24 * HOUR, 48 * HOUR],
  noPost: [72 * HOUR, 96 * HOUR],
};

export type LifecycleCandidate = {
  createdAt: Date;
  sent: Record<string, string>;
  automationEmails: boolean;
  accounts: number;
  posts: number;
};

/** Which email (if any) is due for this user right now. */
export function dueLifecycleEmail(
  c: LifecycleCandidate,
  now: Date,
): LifecycleKind | null {
  if (!c.automationEmails) return null;
  const age = now.getTime() - c.createdAt.getTime();
  const inWindow = (k: LifecycleKind) =>
    !c.sent[k] && age >= WINDOWS[k][0] && age < WINDOWS[k][1];
  if (inWindow("noPost") && c.accounts > 0 && c.posts === 0) return "noPost";
  if (inWindow("noAccount") && c.accounts === 0) return "noAccount";
  if (inWindow("welcome")) return "welcome";
  return null;
}

const SETTINGS_URL = "https://social0.app/dashboard/settings";

function wrap(paragraphs: string[], unsubscribe = true): string {
  const body = paragraphs
    .map((p) => `<p style="margin:0 0 14px">${p}</p>`)
    .join("");
  return `<div style="font-family:-apple-system,Segoe UI,sans-serif;font-size:15px;line-height:1.55;color:#151513;max-width:560px">${body}${
    unsubscribe
      ? `<p style="margin:24px 0 0;font-size:12px;color:#8a8880">Don't want these? Turn off Automation emails in <a href="${SETTINGS_URL}" style="color:#8a8880">Settings</a>.</p>`
      : ""
  }</div>`;
}

function link(url: string): string {
  return `<a href="https://${url}">${url}</a>`;
}

export function buildLifecycleEmail(
  kind: LifecycleKind,
  input: { name: string | null; network?: string | null },
): { subject: string; html: string } {
  const first = escapeHtml(input.name?.trim().split(/\s+/)[0] || "there");
  switch (kind) {
    case "welcome":
      return {
        subject: "Quick question",
        html: wrap([
          `Hey ${first},`,
          "I'm Abhishek, I build Social0 on my own. Thanks for signing up.",
          "What made you try it today? Just hit reply, I read every email myself.",
          "If anything breaks while connecting an account, reply with what you saw and I'll fix it with you.",
          "Abhishek",
        ]),
      };
    case "noAccount":
      return {
        subject: "Stuck connecting an account?",
        html: wrap([
          `Hey ${first},`,
          `You signed up yesterday but haven't connected an account yet. X, LinkedIn and Bluesky take about 30 seconds: ${link("social0.app/dashboard/connections")}`,
          "If a network gave you an error, reply with a screenshot and I'll look at it today.",
          "Abhishek",
        ]),
      };
    case "noPost": {
      const network = escapeHtml(input.network || "social");
      return {
        subject: "Your first post",
        html: wrap([
          `Hey ${first},`,
          `Your ${network} account is connected, but nothing has gone out yet. Write one post and schedule it for tomorrow morning: ${link("social0.app/dashboard/composer")}`,
          `Prefer Claude or ChatGPT? Connect Social0 to them and ask it to post for you: ${link("social0.app/mcp")}`,
          "Abhishek",
        ]),
      };
    }
  }
}

function platformName(id: string | null | undefined): string | null {
  if (!id) return null;
  return PLATFORMS.find((p) => p.id === id)?.name ?? id;
}

/** Cron entry (every 10 min). Returns how many emails went out. */
export async function runLifecycleEmails(now = new Date()): Promise<{
  sent: number;
  failed: number;
}> {
  const oldest = new Date(now.getTime() - WINDOWS.noPost[1]);
  const newest = new Date(now.getTime() - WINDOWS.welcome[0]);

  const rows = await db
    .select({
      id: user.id,
      email: user.email,
      name: user.name,
      createdAt: user.createdAt,
      automationEmails: userSettings.automationEmails,
      sent: userSettings.lifecycleEmails,
      accounts: sql<number>`(select count(*)::int from ${connectedAccounts} where ${connectedAccounts.userId} = ${user.id} and ${connectedAccounts.isActive})`,
      network: sql<string | null>`(select ${connectedAccounts.platform}::text from ${connectedAccounts} where ${connectedAccounts.userId} = ${user.id} and ${connectedAccounts.isActive} limit 1)`,
      posts: sql<number>`(select count(*)::int from ${posts} where ${posts.userId} = ${user.id} and ${posts.status} <> 'draft')`,
    })
    .from(user)
    .leftJoin(userSettings, eq(userSettings.userId, user.id))
    .where(
      and(
        eq(user.emailVerified, true),
        gte(user.createdAt, oldest),
        lte(user.createdAt, newest),
        ne(user.email, ""),
      ),
    );

  let sent = 0;
  let failed = 0;
  for (const r of rows) {
    if (!r.createdAt) continue;
    const kind = dueLifecycleEmail(
      {
        createdAt: r.createdAt,
        sent: r.sent ?? {},
        automationEmails: r.automationEmails ?? true,
        accounts: r.accounts,
        posts: r.posts,
      },
      now,
    );
    if (!kind) continue;
    const { subject, html } = buildLifecycleEmail(kind, {
      name: r.name,
      network: platformName(r.network),
    });
    try {
      // Resend dedupes this key for 24h, so an overlapping run can't double-send.
      await sendEmail({ to: r.email, subject, html, idempotencyKey: `lifecycle-${kind}-${r.id}` });
      const mark = JSON.stringify({ [kind]: now.toISOString() });
      await db
        .insert(userSettings)
        .values({ userId: r.id, lifecycleEmails: { [kind]: now.toISOString() } })
        .onConflictDoUpdate({
          target: userSettings.userId,
          set: { lifecycleEmails: sql`${userSettings.lifecycleEmails} || ${mark}::jsonb` },
        });
      sent++;
    } catch (err) {
      failed++;
      console.error("[lifecycle-emails] send failed", kind, r.id, String(err));
    }
  }
  return { sent, failed };
}

/*
 * Money emails, sent only when LIFECYCLE_EMAILS is exactly "on":
 *   limit     free plan's posts or accounts used up
 *   weekly    Mondays, only after a week with posts
 *   cancel    10 min after cancelling
 *   winback   30 days after the plan ended
 * The sent-log is user_settings.lifecycle_emails: one key per user and email
 * (weekly keys carry the date), claimed before sending.
 */

/** Signups before the pack shipped never get the limit email (no backfill). */
export const PACK_SINCE = new Date("2026-12-14T00:00:00Z");
const DAY = 24 * HOUR;

export type PackCandidate = {
  createdAt: Date;
  sent: Record<string, string>;
  automationEmails: boolean;
  tier: string;
  hasPaid: boolean;
  freePostsUsed: number;
  accounts: number;
  published7d: number;
  scheduled7d: number;
  cancelledAt: Date | null;
  cancelAtPeriodEnd: boolean;
  planEndedAt: Date | null;
};

/** The pack email due for this user right now, as its sent-log key. */
export function due(u: PackCandidate, now: Date): string | null {
  if (!u.automationEmails) return null;
  const free = !isActiveTier(u.tier);
  const within = (at: Date | null, from: number, to: number) => {
    if (!at) return false;
    const age = now.getTime() - at.getTime();
    return age >= from && age < to;
  };
  const unsent = (key: string) => (u.sent[key] ? null : key);

  if (u.hasPaid && (free || u.cancelAtPeriodEnd) && within(u.cancelledAt, 10 * MIN, 3 * DAY)) {
    const key = unsent("cancel");
    if (key) return key;
  }
  if (u.hasPaid && free && within(u.planEndedAt, 30 * DAY, 37 * DAY)) {
    const key = unsent("winback");
    if (key) return key;
  }
  const limits = getPlanLimits("free");
  if (
    free &&
    !u.hasPaid &&
    u.createdAt >= PACK_SINCE &&
    (u.freePostsUsed >= limits.maxFreePosts || u.accounts >= limits.maxConnectedAccounts)
  ) {
    const key = unsent("limit");
    if (key) return key;
  }
  // Monday from 09:00 UTC.
  if (now.getUTCDay() === 1 && now.getUTCHours() >= 9 && u.published7d + u.scheduled7d > 0) {
    return unsent(`weekly:${now.toISOString().slice(0, 10)}`);
  }
  return null;
}

export function buildPackEmail(
  key: string,
  u: Pick<PackCandidate, "freePostsUsed" | "published7d" | "scheduled7d"> & {
    name: string | null;
  },
): { subject: string; html: string } {
  const first = escapeHtml(u.name?.trim().split(/\s+/)[0] || "there");
  const hi = `Hey ${first},`;
  if (key === "limit") {
    const limits = getPlanLimits("free");
    const posts = u.freePostsUsed >= limits.maxFreePosts;
    const unit = posts ? "posts" : "accounts";
    const limit = posts ? limits.maxFreePosts : limits.maxConnectedAccounts;
    return {
      subject: `You've used your free ${unit}`,
      html: wrap(
        [
          hi,
          `You've used all ${limit} free ${unit} on Social0. Nice.`,
          `If it's been useful, the paid plan starts at ${CREATOR_MONTHLY_PRICE}/month: ${link("social0.app/pricing")}`,
          "If it's not worth that to you yet, reply and tell me what's missing.",
          "Abhishek",
        ],
        false,
      ),
    };
  }
  if (key === "cancel") {
    return {
      subject: "Was it the price?",
      html: wrap(
        [
          hi,
          "I saw you cancelled. No hard feelings, but I'd like to fix whatever it was.",
          "Was it the price, something missing, or something broken? One line is enough.",
          "Abhishek",
        ],
        false,
      ),
    };
  }
  if (key === "winback") {
    return {
      subject: "Still here if you need it",
      html: wrap([
        hi,
        "You used Social0 a while back. I've kept working on it since.",
        `If what stopped you was a specific problem, reply and I'll tell you honestly whether it's fixed: ${link("social0.app/dashboard")}`,
        "Abhishek",
      ]),
    };
  }
  const stats = [
    u.published7d ? `${u.published7d} ${u.published7d === 1 ? "post" : "posts"} published` : "",
    u.scheduled7d ? `${u.scheduled7d} ${u.scheduled7d === 1 ? "post" : "posts"} scheduled` : "",
  ]
    .filter(Boolean)
    .join(", ");
  return {
    subject: "Your week on Social0",
    html: wrap([hi, `Last 7 days on Social0: ${stats}.`, link("social0.app/dashboard"), "Abhishek"]),
  };
}

/** Take the (user, email) slot. False when another run already has it. */
async function claim(userId: string, key: string, now: Date): Promise<boolean> {
  const at = now.toISOString();
  const rows = await db
    .insert(userSettings)
    .values({ userId, lifecycleEmails: { [key]: at } })
    .onConflictDoUpdate({
      target: userSettings.userId,
      set: {
        lifecycleEmails: sql`${userSettings.lifecycleEmails} || ${JSON.stringify({ [key]: at })}::jsonb`,
      },
      setWhere: sql`NOT jsonb_exists(${userSettings.lifecycleEmails}, ${key})`,
    })
    .returning({ userId: userSettings.userId });
  return rows.length > 0;
}

/** Cron entry, beside runLifecycleEmails. */
export async function runLifecyclePack(now = new Date()): Promise<{
  sent: number;
  failed: number;
}> {
  let sent = 0;
  let failed = 0;
  if (process.env.LIFECYCLE_EMAILS !== "on") return { sent, failed };

  const ago = (ms: number) => new Date(now.getTime() - ms);
  const week = ago(7 * DAY).toISOString();
  const published7d = sql<number>`(select count(distinct ${postPublications.postId})::int from ${postPublications} inner join ${posts} on ${posts.id} = ${postPublications.postId} where ${posts.userId} = ${user.id} and ${postPublications.publishedAt} >= ${week}::timestamp)`;
  const scheduled7d = sql<number>`(select count(*)::int from ${posts} where ${posts.userId} = ${user.id} and ${posts.status} = 'scheduled' and ${posts.createdAt} >= ${week}::timestamp)`;
  const accounts = sql<number>`(select count(*)::int from ${connectedAccounts} where ${connectedAccounts.userId} = ${user.id} and ${connectedAccounts.isActive})`;
  const limits = getPlanLimits("free");

  const rows = await db
    .select({
      id: user.id,
      email: user.email,
      name: user.name,
      createdAt: user.createdAt,
      settings: {
        sent: userSettings.lifecycleEmails,
        automationEmails: userSettings.automationEmails,
        tier: userSettings.subscriptionTier,
        hasPaid: userSettings.hasUsedTrial,
        freePostsUsed: userSettings.freePostsUsed,
        cancelledAt: userSettings.cancelledAt,
        cancelAtPeriodEnd: userSettings.subscriptionCancelAtPeriodEnd,
        planEndedAt: userSettings.planEndedAt,
      },
      accounts,
      published7d,
      scheduled7d,
    })
    .from(user)
    .leftJoin(userSettings, eq(userSettings.userId, user.id))
    .where(
      and(
        eq(user.emailVerified, true),
        ne(user.email, ""),
        or(
          and(
            gte(user.createdAt, PACK_SINCE),
            or(gte(userSettings.freePostsUsed, limits.maxFreePosts), sql`${accounts} >= ${limits.maxConnectedAccounts}`),
          ),
          gte(userSettings.cancelledAt, ago(3 * DAY)),
          and(gte(userSettings.planEndedAt, ago(37 * DAY)), lte(userSettings.planEndedAt, ago(30 * DAY))),
          now.getUTCDay() === 1 ? sql`${published7d} + ${scheduled7d} > 0` : undefined,
        ),
      ),
    );

  for (const r of rows) {
    const s = r.settings;
    const candidate: PackCandidate = {
      createdAt: r.createdAt ?? new Date(0),
      sent: s?.sent ?? {},
      automationEmails: s?.automationEmails ?? true,
      tier: s?.tier ?? "free",
      hasPaid: s?.hasPaid ?? false,
      freePostsUsed: s?.freePostsUsed ?? 0,
      accounts: r.accounts,
      published7d: r.published7d,
      scheduled7d: r.scheduled7d,
      cancelledAt: s?.cancelledAt ?? null,
      cancelAtPeriodEnd: s?.cancelAtPeriodEnd ?? false,
      planEndedAt: s?.planEndedAt ?? null,
    };
    const key = due(candidate, now);
    if (!key) continue;
    try {
      if (!(await claim(r.id, key, now))) continue;
      const { subject, html } = buildPackEmail(key, { ...candidate, name: r.name });
      try {
        await sendEmail({ to: r.email, subject, html, idempotencyKey: `lifecycle-${key}-${r.id}` });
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
      console.error("[lifecycle-pack] send failed", key, r.id, String(err));
    }
  }
  return { sent, failed };
}
