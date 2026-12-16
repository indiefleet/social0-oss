import { and, eq, gte, lt, or } from "drizzle-orm";
import { db } from "../../db/index.js";
import {
  connectedAccounts,
  postPublications,
  posts,
  userSettings,
  workspaces,
} from "../../db/schema.js";
import { postScopeCondition } from "../workspace/context.js";

const MONTH_RE = /^(\d{4})-(0[1-9]|1[0-2])$/;
const MAX_LISTED_POSTS = 40;

export type MonthlyReport = {
  month: string;
  workspaceName: string | null;
  brand: { name: string | null; logoUrl: string | null };
  totals: { published: number; failed: number; posts: number };
  byPlatform: Array<{ platform: string; published: number; failed: number }>;
  byAccount: Array<{ platform: string; username: string | null; published: number }>;
  posts: Array<{
    content: string;
    publishedAt: string;
    platforms: string[];
    links: Array<{ platform: string; url: string }>;
  }>;
};

/** `YYYY-MM` for a date, UTC. */
export function monthKey(d: Date): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** Month window [start, end) in UTC, or null for a malformed key. */
export function monthRange(month: string): { start: Date; end: Date } | null {
  const m = MONTH_RE.exec(month);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]) - 1;
  return { start: new Date(Date.UTC(y, mo, 1)), end: new Date(Date.UTC(y, mo + 1, 1)) };
}

/**
 * Per-workspace monthly report from our own publish records (no platform API
 * calls, so it costs no platform quota). Reach/impressions are not included.
 * shortcut: month boundaries are UTC, not the client's timezone; add a tz arg if agencies ask.
 */
export async function buildMonthlyReport(input: {
  ownerUserId: string;
  workspaceId: string | null;
  month: string;
}): Promise<MonthlyReport | null> {
  const range = monthRange(input.month);
  if (!range) return null;
  const scope = postScopeCondition({
    resourceUserId: input.ownerUserId,
    workspaceId: input.workspaceId,
  });

  const [rows, settings, ws] = await Promise.all([
    db
      .select({
        postId: posts.id,
        content: posts.originalContent,
        pubStatus: postPublications.status,
        publishedAt: postPublications.publishedAt,
        updatedAt: postPublications.updatedAt,
        url: postPublications.platformPostUrl,
        platform: connectedAccounts.platform,
        username: connectedAccounts.platformUsername,
      })
      .from(postPublications)
      .innerJoin(posts, eq(postPublications.postId, posts.id))
      .leftJoin(
        connectedAccounts,
        eq(postPublications.connectedAccountId, connectedAccounts.id),
      )
      .where(
        and(
          scope,
          or(
            and(
              eq(postPublications.status, "published"),
              gte(postPublications.publishedAt, range.start),
              lt(postPublications.publishedAt, range.end),
            ),
            and(
              eq(postPublications.status, "failed"),
              gte(postPublications.updatedAt, range.start),
              lt(postPublications.updatedAt, range.end),
            ),
          ),
        ),
      ),
    db.query.userSettings.findFirst({
      where: eq(userSettings.userId, input.ownerUserId),
      columns: { agencyBrandName: true, agencyBrandLogoUrl: true },
    }),
    input.workspaceId
      ? db.query.workspaces.findFirst({
          where: eq(workspaces.id, input.workspaceId),
          columns: { name: true },
        })
      : Promise.resolve(undefined),
  ]);

  const platforms = new Map<string, { published: number; failed: number }>();
  const accounts = new Map<string, { platform: string; username: string | null; published: number }>();
  const perPost = new Map<string, MonthlyReport["posts"][number]>();
  let published = 0;
  let failed = 0;

  for (const r of rows) {
    const platform = r.platform ?? "unknown";
    const p = platforms.get(platform) ?? { published: 0, failed: 0 };
    if (r.pubStatus === "published") {
      published += 1;
      p.published += 1;
      const key = `${platform}:${r.username ?? ""}`;
      const a = accounts.get(key) ?? { platform, username: r.username ?? null, published: 0 };
      a.published += 1;
      accounts.set(key, a);
      const entry = perPost.get(r.postId) ?? {
        content: r.content.length > 160 ? `${r.content.slice(0, 157)}...` : r.content,
        publishedAt: (r.publishedAt ?? range.start).toISOString(),
        platforms: [],
        links: [],
      };
      if (!entry.platforms.includes(platform)) entry.platforms.push(platform);
      if (r.url) entry.links.push({ platform, url: r.url });
      perPost.set(r.postId, entry);
    } else {
      failed += 1;
      p.failed += 1;
    }
    platforms.set(platform, p);
  }

  const listed = [...perPost.values()]
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
    .slice(0, MAX_LISTED_POSTS);

  return {
    month: input.month,
    workspaceName: ws?.name ?? null,
    brand: {
      name: settings?.agencyBrandName ?? null,
      logoUrl: settings?.agencyBrandLogoUrl ?? null,
    },
    totals: { published, failed, posts: perPost.size },
    byPlatform: [...platforms.entries()]
      .map(([platform, v]) => ({ platform, ...v }))
      .sort((a, b) => b.published - a.published),
    byAccount: [...accounts.values()].sort((a, b) => b.published - a.published),
    posts: listed,
  };
}

