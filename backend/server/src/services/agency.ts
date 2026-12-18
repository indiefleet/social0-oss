/**
 * Agency layer RPC: client approval links, white-label brand, monthly client
 * report + share link. Every entry point is gated on the workspace owner's plan
 * (`allowTeams`: Agency, legacy Pro/Max) and on the caller's workspace role.
 */
import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { db } from "../db/index.js";
import {
  calendarShareLinks,
  clientReportLinks,
  postApprovals,
  posts,
  userSettings,
} from "../db/schema.js";
import { requireWorkspaceSession } from "../lib/workspace/session.js";
import { postScopeCondition } from "../lib/workspace/context.js";
import { ownerHasAgencyTools, AGENCY_ONLY_ERROR } from "../lib/agency/gate.js";
import { latestApprovals, newToken, type ApprovalState } from "../lib/agency/approvals.js";
import { buildMonthlyReport, monthKey, type MonthlyReport } from "../lib/agency/report.js";
import { isValidUUID } from "../lib/validation.js";
import type { WorkspacePermission } from "../lib/workspace/permissions.js";

type Fail = { ok: false; error: string };

async function agencySession(permission: WorkspacePermission) {
  const ws = await requireWorkspaceSession(permission);
  if (!ws.ok) return { ok: false, error: ws.error } as Fail;
  if (!(await ownerHasAgencyTools(ws.ctx.resourceUserId))) {
    return { ok: false, error: AGENCY_ONLY_ERROR } as Fail;
  }
  return ws;
}

/** Draft posts only: scheduled posts are already committed to the queue. */
export async function createApprovalLink(
  postId: string,
): Promise<{ ok: true; token: string } | Fail> {
  const ws = await agencySession("edit_posts");
  if (!ws.ok) return ws;
  if (!isValidUUID(postId)) return { ok: false, error: "Invalid post ID" };
  const [post] = await db
    .select({ id: posts.id, status: posts.status })
    .from(posts)
    .where(and(eq(posts.id, postId), postScopeCondition(ws.ctx)))
    .limit(1);
  if (!post) return { ok: false, error: "Post not found" };
  if (post.status !== "draft") {
    return { ok: false, error: "Send drafts for approval, then schedule once approved." };
  }
  const token = newToken();
  await db.insert(postApprovals).values({
    postId,
    userId: ws.ctx.resourceUserId,
    createdByUserId: ws.ctx.actorUserId,
    token,
  });
  return { ok: true, token };
}

export async function getPostApproval(
  postId: string,
): Promise<{ ok: true; approval: (ApprovalState & { token: string }) | null; enabled: boolean } | Fail> {
  const ws = await requireWorkspaceSession("view_posts");
  if (!ws.ok) return { ok: false, error: ws.error };
  if (!isValidUUID(postId)) return { ok: false, error: "Invalid post ID" };
  const enabled = await ownerHasAgencyTools(ws.ctx.resourceUserId);
  if (!enabled) return { ok: true, approval: null, enabled };
  const [owned] = await db
    .select({ id: posts.id })
    .from(posts)
    .where(and(eq(posts.id, postId), postScopeCondition(ws.ctx)))
    .limit(1);
  if (!owned) return { ok: false, error: "Post not found" };
  const state = (await latestApprovals([postId])).get(postId) ?? null;
  if (!state) return { ok: true, approval: null, enabled };
  const [row] = await db
    .select({ token: postApprovals.token })
    .from(postApprovals)
    .where(eq(postApprovals.postId, postId))
    .orderBy(desc(postApprovals.createdAt))
    .limit(1);
  return { ok: true, approval: { ...state, token: row?.token ?? "" }, enabled };
}

export async function getAgencyBrand(): Promise<
  { ok: true; enabled: boolean; name: string | null; logoUrl: string | null } | Fail
> {
  const ws = await requireWorkspaceSession("view_posts");
  if (!ws.ok) return { ok: false, error: ws.error };
  const enabled = await ownerHasAgencyTools(ws.ctx.resourceUserId);
  const row = await db.query.userSettings.findFirst({
    where: eq(userSettings.userId, ws.ctx.resourceUserId),
    columns: { agencyBrandName: true, agencyBrandLogoUrl: true },
  });
  return {
    ok: true,
    enabled,
    name: row?.agencyBrandName ?? null,
    logoUrl: row?.agencyBrandLogoUrl ?? null,
  };
}

/** The logo is a plain https URL the agency already hosts (no upload pipeline yet). */
export async function saveAgencyBrand(input: {
  name?: string | null;
  logoUrl?: string | null;
}): Promise<{ ok: true } | Fail> {
  const ws = await agencySession("manage_workspace_settings");
  if (!ws.ok) return ws;
  const name = typeof input?.name === "string" ? input.name.trim().slice(0, 80) : "";
  const logoRaw = typeof input?.logoUrl === "string" ? input.logoUrl.trim() : "";
  if (logoRaw) {
    let u: URL | null = null;
    try {
      u = new URL(logoRaw);
    } catch {
      /* invalid */
    }
    if (!u || u.protocol !== "https:" || logoRaw.length > 500) {
      return { ok: false, error: "Logo must be an https:// image URL" };
    }
  }
  await db
    .update(userSettings)
    .set({ agencyBrandName: name || null, agencyBrandLogoUrl: logoRaw || null })
    .where(eq(userSettings.userId, ws.ctx.resourceUserId));
  return { ok: true };
}

export async function getMonthlyReport(
  input?: { month?: string | null },
): Promise<{ ok: true; report: MonthlyReport } | Fail> {
  const ws = await agencySession("view_analytics");
  if (!ws.ok) return ws;
  const report = await buildMonthlyReport({
    ownerUserId: ws.ctx.resourceUserId,
    workspaceId: ws.ctx.workspaceId,
    month: typeof input?.month === "string" && input.month ? input.month : monthKey(new Date()),
  });
  if (!report) return { ok: false, error: "Invalid month" };
  return { ok: true, report };
}

function reportScope(ctx: { resourceUserId: string; workspaceId: string | null }) {
  return and(
    eq(clientReportLinks.userId, ctx.resourceUserId),
    ctx.workspaceId
      ? eq(clientReportLinks.workspaceId, ctx.workspaceId)
      : isNull(clientReportLinks.workspaceId),
    isNull(clientReportLinks.revokedAt),
  );
}

/** The workspace's live report link, created on first ask. */
export async function getReportShareLink(): Promise<{ ok: true; token: string } | Fail> {
  const ws = await agencySession("manage_workspace_settings");
  if (!ws.ok) return ws;
  const [existing] = await db
    .select({ token: clientReportLinks.token })
    .from(clientReportLinks)
    .where(reportScope(ws.ctx))
    .limit(1);
  if (existing) return { ok: true, token: existing.token };
  const token = newToken();
  await db.insert(clientReportLinks).values({
    userId: ws.ctx.resourceUserId,
    workspaceId: ws.ctx.workspaceId,
    token,
  });
  return { ok: true, token };
}

export async function revokeReportShareLink(): Promise<{ ok: true } | Fail> {
  const ws = await agencySession("manage_workspace_settings");
  if (!ws.ok) return ws;
  await db
    .update(clientReportLinks)
    .set({ revokedAt: new Date() })
    .where(reportScope(ws.ctx));
  return { ok: true };
}

/**
 * Approval status for the posts on screen (Posts list, Calendar). A separate
 * read so the page loaders stay untouched; non-Agency owners get `{}` without
 * a database query on the approvals table.
 */
export async function getApprovalStates(
  postIds: string[],
): Promise<{ ok: true; states: Record<string, ApprovalState> } | Fail> {
  const ws = await requireWorkspaceSession("view_posts");
  if (!ws.ok) return { ok: false, error: ws.error };
  if (!(await ownerHasAgencyTools(ws.ctx.resourceUserId))) {
    return { ok: true, states: {} };
  }
  const ids = (Array.isArray(postIds) ? postIds : [])
    .filter((id): id is string => typeof id === "string" && isValidUUID(id))
    .slice(0, 200);
  if (ids.length === 0) return { ok: true, states: {} };
  // Scope: only posts the caller can see.
  const visible = await db
    .select({ id: posts.id })
    .from(posts)
    .where(and(inArray(posts.id, ids), postScopeCondition(ws.ctx)));
  const states = await latestApprovals(visible.map((p) => p.id));
  return { ok: true, states: Object.fromEntries(states) };
}

// ---- Shareable read-only calendar ---------------------------------------

export type CalendarShareLink = {
  token: string;
  includeDrafts: boolean;
  expiresAt: string | null;
};

const SHARE_EXPIRY_DAYS = new Set([7, 30, 90]);

function calendarShareScope(ctx: { resourceUserId: string; workspaceId: string | null }) {
  return and(
    eq(calendarShareLinks.userId, ctx.resourceUserId),
    ctx.workspaceId
      ? eq(calendarShareLinks.workspaceId, ctx.workspaceId)
      : isNull(calendarShareLinks.workspaceId),
    isNull(calendarShareLinks.revokedAt),
  );
}

/** The workspace's current calendar link, or null when there is none (or it expired). */
export async function getCalendarShareLink(): Promise<
  { ok: true; link: CalendarShareLink | null } | Fail
> {
  const ws = await agencySession("manage_workspace_settings");
  if (!ws.ok) return ws;
  const [row] = await db
    .select()
    .from(calendarShareLinks)
    .where(calendarShareScope(ws.ctx))
    .orderBy(desc(calendarShareLinks.createdAt))
    .limit(1);
  if (!row || (row.expiresAt && row.expiresAt.getTime() <= Date.now())) {
    return { ok: true, link: null };
  }
  return {
    ok: true,
    link: {
      token: row.token,
      includeDrafts: row.includeDrafts,
      expiresAt: row.expiresAt ? row.expiresAt.toISOString() : null,
    },
  };
}

/** Create (or regenerate) the link: the old token stops working at once. */
export async function createCalendarShareLink(input?: {
  includeDrafts?: boolean;
  expiresInDays?: number | null;
}): Promise<{ ok: true; link: CalendarShareLink } | Fail> {
  const ws = await agencySession("manage_workspace_settings");
  if (!ws.ok) return ws;
  const days = input?.expiresInDays ?? null;
  if (days !== null && !SHARE_EXPIRY_DAYS.has(days)) {
    return { ok: false, error: "Pick an expiry of 7, 30 or 90 days, or none." };
  }
  const includeDrafts = input?.includeDrafts === true;
  const expiresAt = days ? new Date(Date.now() + days * 86_400_000) : null;
  const token = newToken();
  await db
    .update(calendarShareLinks)
    .set({ revokedAt: new Date() })
    .where(calendarShareScope(ws.ctx));
  await db.insert(calendarShareLinks).values({
    userId: ws.ctx.resourceUserId,
    workspaceId: ws.ctx.workspaceId,
    createdByUserId: ws.ctx.actorUserId,
    token,
    includeDrafts,
    expiresAt,
  });
  return {
    ok: true,
    link: { token, includeDrafts, expiresAt: expiresAt ? expiresAt.toISOString() : null },
  };
}

export async function revokeCalendarShareLink(): Promise<{ ok: true } | Fail> {
  const ws = await agencySession("manage_workspace_settings");
  if (!ws.ok) return ws;
  await db
    .update(calendarShareLinks)
    .set({ revokedAt: new Date() })
    .where(calendarShareScope(ws.ctx));
  return { ok: true };
}
