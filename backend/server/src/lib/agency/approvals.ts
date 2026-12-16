import { randomBytes } from "node:crypto";
import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "../../db/index.js";
import {
  mediaUploads,
  postApprovals,
  postPublications,
  posts,
  connectedAccounts,
  userSettings,
} from "../../db/schema.js";
import { ownerHasAgencyTools } from "./gate.js";

export type ApprovalStatus = "pending" | "approved" | "changes_requested";

export type ApprovalState = {
  status: ApprovalStatus;
  comment: string | null;
  reviewerName: string | null;
  decidedAt: string | null;
};

export const MAX_COMMENT = 1000;
export const MAX_NAME = 80;

export function newToken(): string {
  return randomBytes(24).toString("base64url");
}

/** Newest approval per post. A missing table (migration not applied) reads as "none". */
export async function latestApprovals(
  postIds: string[],
): Promise<Map<string, ApprovalState>> {
  const out = new Map<string, ApprovalState>();
  if (postIds.length === 0) return out;
  try {
    const rows = await db
      .select()
      .from(postApprovals)
      .where(inArray(postApprovals.postId, postIds))
      .orderBy(desc(postApprovals.createdAt));
    for (const r of rows) {
      if (out.has(r.postId)) continue;
      out.set(r.postId, {
        status: r.status as ApprovalStatus,
        comment: r.comment,
        reviewerName: r.reviewerName,
        decidedAt: r.decidedAt ? r.decidedAt.toISOString() : null,
      });
    }
  } catch (e) {
    console.warn("[approvals] latestApprovals failed:", e instanceof Error ? e.message : e);
  }
  return out;
}

export type PublicApproval =
  | { ok: false; status: 404 | 410; error: string }
  | {
      ok: true;
      approval: {
        id: string;
        postId: string;
        status: ApprovalStatus;
        comment: string | null;
        reviewerName: string | null;
      };
      post: {
        content: string;
        scheduledAt: string | null;
        platforms: string[];
        media: Array<{ url: string; mimeType: string }>;
      };
      brand: { name: string | null; logoUrl: string | null };
    };

/** Resolve a public approval link. Superseded or plan-lapsed links are dead. */
export async function loadPublicApproval(token: string): Promise<PublicApproval> {
  if (!token || token.length > 100) return { ok: false, status: 404, error: "Not found" };
  const [row] = await db
    .select()
    .from(postApprovals)
    .where(eq(postApprovals.token, token))
    .limit(1);
  if (!row) return { ok: false, status: 404, error: "Not found" };

  const [latest] = await db
    .select({ id: postApprovals.id })
    .from(postApprovals)
    .where(eq(postApprovals.postId, row.postId))
    .orderBy(desc(postApprovals.createdAt))
    .limit(1);
  if (latest?.id !== row.id || !(await ownerHasAgencyTools(row.userId))) {
    return { ok: false, status: 410, error: "This link is no longer active." };
  }

  const [post] = await db
    .select({
      content: posts.finalContent,
      scheduledAt: posts.scheduledAt,
      mediaIds: posts.mediaIds,
    })
    .from(posts)
    .where(eq(posts.id, row.postId))
    .limit(1);
  if (!post) return { ok: false, status: 404, error: "Not found" };

  const mediaIds = (post.mediaIds ?? []).slice(0, 10);
  const [media, accounts, settings] = await Promise.all([
    mediaIds.length
      ? db
          .select({
            id: mediaUploads.id,
            url: mediaUploads.url,
            thumbnailUrl: mediaUploads.thumbnailUrl,
            mimeType: mediaUploads.mimeType,
          })
          .from(mediaUploads)
          .where(
            and(eq(mediaUploads.userId, row.userId), inArray(mediaUploads.id, mediaIds)),
          )
      : Promise.resolve([]),
    db
      .select({ platform: connectedAccounts.platform })
      .from(postPublications)
      .innerJoin(
        connectedAccounts,
        eq(postPublications.connectedAccountId, connectedAccounts.id),
      )
      .where(eq(postPublications.postId, row.postId)),
    db.query.userSettings.findFirst({
      where: eq(userSettings.userId, row.userId),
      columns: { agencyBrandName: true, agencyBrandLogoUrl: true },
    }),
  ]);

  const byId = new Map(media.map((m) => [m.id, m]));
  return {
    ok: true,
    approval: {
      id: row.id,
      postId: row.postId,
      status: row.status as ApprovalStatus,
      comment: row.comment,
      reviewerName: row.reviewerName,
    },
    post: {
      content: post.content,
      scheduledAt: post.scheduledAt ? post.scheduledAt.toISOString() : null,
      platforms: [...new Set(accounts.map((a) => a.platform))],
      media: mediaIds.flatMap((id) => {
        const m = byId.get(id);
        const url = m?.thumbnailUrl ?? m?.url;
        return m && url ? [{ url, mimeType: m.mimeType }] : [];
      }),
    },
    brand: {
      name: settings?.agencyBrandName ?? null,
      logoUrl: settings?.agencyBrandLogoUrl ?? null,
    },
  };
}

export type DecisionResult =
  | { ok: true; status: ApprovalStatus }
  | { ok: false; status: 400 | 404 | 410; error: string };

/**
 * Record the client's decision. Advisory only: it never changes the post's own
 * status, so a decision can't publish, unschedule or delete anything.
 */
export async function recordDecision(
  token: string,
  input: { decision: unknown; reviewerName: unknown; comment: unknown },
): Promise<DecisionResult> {
  const decision = input.decision;
  if (decision !== "approved" && decision !== "changes_requested") {
    return { ok: false, status: 400, error: "Invalid decision" };
  }
  const comment =
    typeof input.comment === "string" ? input.comment.trim().slice(0, MAX_COMMENT) : "";
  const reviewerName =
    typeof input.reviewerName === "string"
      ? input.reviewerName.trim().slice(0, MAX_NAME)
      : "";
  if (decision === "changes_requested" && !comment) {
    return { ok: false, status: 400, error: "Tell us what to change" };
  }
  const loaded = await loadPublicApproval(token);
  if (!loaded.ok) return loaded;
  await db
    .update(postApprovals)
    .set({
      status: decision,
      comment: comment || null,
      reviewerName: reviewerName || null,
      decidedAt: new Date(),
    })
    .where(eq(postApprovals.id, loaded.approval.id));
  return { ok: true, status: decision };
}
