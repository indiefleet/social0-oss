import { and, asc, eq, inArray } from "drizzle-orm";
import { db } from "../../db/index.js";
import {
  calendarShareLinks,
  connectedAccounts,
  mediaUploads,
  postPublications,
  posts,
  userSettings,
} from "../../db/schema.js";
import { postScopeCondition } from "../workspace/context.js";
import { getUserTimezone } from "../resolve-scheduled-at.js";
import { calendarWindowCondition, resolveCalendarWindow } from "../../services/dashboard-data.js";
import { ownerHasAgencyTools } from "./gate.js";

/** A month grid is 6 weeks; leave room for the viewer's zone. */
export const SHARED_CALENDAR_MAX_DAYS = 45;
const SHARED_CALENDAR_MAX_POSTS = 500;

/** What a client sees for one post: no ids, no tokens, no account handles. */
export type SharedCalendarPost = {
  snippet: string;
  status: string;
  at: string;
  platforms: string[];
  thumbnailUrl: string | null;
};

export type SharedCalendar = {
  brand: { name: string | null; logoUrl: string | null };
  timezone: string;
  use24HourTimeFormat: boolean;
  posts: SharedCalendarPost[];
};

type ShareLinkRow = typeof calendarShareLinks.$inferSelect;

/** Live = not revoked and not past its expiry. */
export function isShareLinkLive(
  link: Pick<ShareLinkRow, "revokedAt" | "expiresAt">,
  now: Date,
): boolean {
  if (link.revokedAt) return false;
  return !link.expiresAt || link.expiresAt.getTime() > now.getTime();
}

type PostStatus = NonNullable<(typeof posts.$inferSelect)["status"]>;
const PUBLIC_STATUSES: PostStatus[] = ["scheduled", "publishing", "published", "partial"];

/** Post statuses a shared calendar shows. Failed posts stay internal. */
export function sharedStatuses(includeDrafts: boolean): PostStatus[] {
  return includeDrafts ? [...PUBLIC_STATUSES, "draft"] : [...PUBLIC_STATUSES];
}

/** Resolve a public token to its live link, or null (unknown, revoked, expired, plan lapsed). */
export async function resolveCalendarShareLink(
  token: string,
  now = new Date(),
): Promise<ShareLinkRow | null> {
  if (!token || token.length > 100) return null;
  const [link] = await db
    .select()
    .from(calendarShareLinks)
    .where(eq(calendarShareLinks.token, token))
    .limit(1);
  if (!link || !isShareLinkLive(link, now)) return null;
  if (!(await ownerHasAgencyTools(link.userId))) return null;
  return link;
}

/**
 * The shared calendar for a live link, scoped to the link's own workspace.
 * `null` = malformed window.
 */
export async function buildSharedCalendar(
  link: Pick<ShareLinkRow, "userId" | "workspaceId" | "includeDrafts">,
  window: { from: unknown; to: unknown },
): Promise<SharedCalendar | null> {
  const range = resolveCalendarWindow({ from: window.from, to: window.to });
  if (!range) return null;
  if (range.to.getTime() - range.from.getTime() > (SHARED_CALENDAR_MAX_DAYS + 2) * 86_400_000) {
    return null;
  }
  const statuses = sharedStatuses(link.includeDrafts);
  const [rows, settings, timezone] = await Promise.all([
    db
      .select({
        id: posts.id,
        content: posts.originalContent,
        status: posts.status,
        scheduledAt: posts.scheduledAt,
        createdAt: posts.createdAt,
        mediaIds: posts.mediaIds,
      })
      .from(posts)
      .where(
        and(
          postScopeCondition({ resourceUserId: link.userId, workspaceId: link.workspaceId }),
          inArray(posts.status, statuses),
          calendarWindowCondition(range),
        ),
      )
      .orderBy(asc(posts.scheduledAt), asc(posts.id))
      .limit(SHARED_CALENDAR_MAX_POSTS),
    db.query.userSettings.findFirst({
      where: eq(userSettings.userId, link.userId),
      columns: { agencyBrandName: true, agencyBrandLogoUrl: true, use24HourTimeFormat: true },
    }),
    getUserTimezone(link.userId),
  ]);
  // Belt and braces: the status filter above already drops drafts.
  const visible = rows.filter((r) => !!r.status && statuses.includes(r.status));
  const ids = visible.map((r) => r.id);
  const firstMediaIds = visible.flatMap((r) => (r.mediaIds?.[0] ? [r.mediaIds[0]] : []));

  const [pubs, media] = await Promise.all([
    ids.length
      ? db
          .select({
            postId: postPublications.postId,
            platform: connectedAccounts.platform,
            publishedAt: postPublications.publishedAt,
          })
          .from(postPublications)
          .innerJoin(connectedAccounts, eq(postPublications.connectedAccountId, connectedAccounts.id))
          .where(inArray(postPublications.postId, ids))
      : Promise.resolve([]),
    firstMediaIds.length
      ? db
          .select({
            id: mediaUploads.id,
            url: mediaUploads.url,
            thumbnailUrl: mediaUploads.thumbnailUrl,
            mimeType: mediaUploads.mimeType,
          })
          .from(mediaUploads)
          .where(and(eq(mediaUploads.userId, link.userId), inArray(mediaUploads.id, firstMediaIds)))
      : Promise.resolve([]),
  ]);

  const byPost = new Map<string, { platforms: Set<string>; publishedAt: Date | null }>();
  for (const p of pubs) {
    const e = byPost.get(p.postId) ?? { platforms: new Set<string>(), publishedAt: null };
    e.platforms.add(p.platform);
    if (p.publishedAt && (!e.publishedAt || p.publishedAt < e.publishedAt)) e.publishedAt = p.publishedAt;
    byPost.set(p.postId, e);
  }
  const thumbs = new Map(
    media.map((m) => [m.id, m.thumbnailUrl ?? (m.mimeType.startsWith("image/") ? m.url : null)]),
  );

  return {
    brand: {
      name: settings?.agencyBrandName ?? null,
      logoUrl: settings?.agencyBrandLogoUrl ?? null,
    },
    timezone,
    use24HourTimeFormat: settings?.use24HourTimeFormat ?? false,
    posts: visible.map((r) => {
      const e = byPost.get(r.id);
      const planned = r.status === "scheduled" || r.status === "draft" || r.status === "publishing";
      const at = (planned && r.scheduledAt) || e?.publishedAt || r.scheduledAt || r.createdAt || new Date();
      return {
        snippet: Array.from(r.content ?? "").slice(0, 80).join("").trim(),
        // A partly failed post reads as published: delivery problems stay internal.
        status: r.status === "partial" ? "published" : (r.status ?? "scheduled"),
        at: at.toISOString(),
        platforms: [...(e?.platforms ?? [])],
        thumbnailUrl: (r.mediaIds?.[0] && thumbs.get(r.mediaIds[0])) || null,
      };
    }),
  };
}
