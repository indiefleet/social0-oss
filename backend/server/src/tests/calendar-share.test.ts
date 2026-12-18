/**
 * Shareable read-only calendar: token scoping, revocation, expiry, draft
 * hiding and the role / plan gate. The db is a queue of canned results.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const results: unknown[][] = [];
function chain(): unknown {
  const b: unknown = new Proxy(
    {},
    {
      get(_t, key) {
        if (key === "then") {
          const value = results.shift() ?? [];
          return (resolve: (v: unknown) => void) => resolve(value);
        }
        return () => b;
      },
    },
  );
  return b;
}

vi.mock("../db/index.js", () => ({
  db: {
    select: vi.fn(() => chain()),
    update: vi.fn(() => chain()),
    insert: vi.fn(() => chain()),
    query: { userSettings: { findFirst: vi.fn(async () => ({ agencyBrandName: "Acme", agencyBrandLogoUrl: null, use24HourTimeFormat: false })) } },
  },
}));
vi.mock("../lib/agency/gate.js", () => ({
  ownerHasAgencyTools: vi.fn(async () => true),
  AGENCY_ONLY_ERROR: "agency only",
}));
vi.mock("../lib/workspace/context.js", () => ({ postScopeCondition: vi.fn(() => undefined) }));
vi.mock("../lib/workspace/session.js", () => ({ requireWorkspaceSession: vi.fn() }));
vi.mock("../lib/resolve-scheduled-at.js", () => ({ getUserTimezone: vi.fn(async () => "UTC") }));
vi.mock("../services/dashboard-data.js", () => ({
  resolveCalendarWindow: (w: { from: string; to: string }) =>
    w.from && w.to ? { from: new Date(w.from), to: new Date(w.to) } : null,
  calendarWindowCondition: () => undefined,
}));

import { db } from "../db/index.js";
import { ownerHasAgencyTools } from "../lib/agency/gate.js";
import { postScopeCondition } from "../lib/workspace/context.js";
import { requireWorkspaceSession } from "../lib/workspace/session.js";
import {
  buildSharedCalendar,
  isShareLinkLive,
  resolveCalendarShareLink,
  sharedStatuses,
} from "../lib/agency/calendar-share.js";
import { createCalendarShareLink, revokeCalendarShareLink } from "../services/agency.js";

const NOW = new Date("2026-12-17T12:00:00Z");
const WINDOW = { from: "2026-12-01T00:00:00Z", to: "2027-01-01T00:00:00Z" };

function link(over: Partial<Record<string, unknown>> = {}) {
  return {
    id: "link-id",
    userId: "owner-b",
    workspaceId: "ws-b",
    createdByUserId: "owner-b",
    token: "tok-b",
    includeDrafts: false,
    expiresAt: null,
    revokedAt: null,
    createdAt: NOW,
    ...over,
  };
}

const post = (id: string, status: string) => ({
  id,
  content: `caption ${id}`,
  status,
  scheduledAt: new Date("2026-12-20T09:00:00Z"),
  createdAt: NOW,
  mediaIds: [],
});

beforeEach(() => {
  results.length = 0;
  vi.clearAllMocks();
});

describe("token scoping", () => {
  it("reads only the link's own workspace, whoever opens it", async () => {
    results.push([link()]);
    const l = await resolveCalendarShareLink("tok-b", NOW);
    expect(l).not.toBeNull();
    results.push([post("p1", "scheduled")], [{ postId: "p1", platform: "instagram", publishedAt: null }]);
    await buildSharedCalendar(l!, WINDOW);
    expect(postScopeCondition).toHaveBeenCalledTimes(1);
    expect(postScopeCondition).toHaveBeenCalledWith({ resourceUserId: "owner-b", workspaceId: "ws-b" });
  });

  it("a Main-pool link stays out of team workspaces", async () => {
    await buildSharedCalendar({ userId: "owner-a", workspaceId: null, includeDrafts: false }, WINDOW);
    expect(postScopeCondition).toHaveBeenCalledWith({ resourceUserId: "owner-a", workspaceId: null });
  });

  it("unknown or oversized tokens resolve to nothing", async () => {
    results.push([]);
    expect(await resolveCalendarShareLink("nope", NOW)).toBeNull();
    expect(await resolveCalendarShareLink("x".repeat(101), NOW)).toBeNull();
  });

  it("returns no ids or tokens", async () => {
    results.push([post("p1", "scheduled")], [{ postId: "p1", platform: "instagram", publishedAt: null }]);
    const cal = await buildSharedCalendar(link(), WINDOW);
    expect(cal?.posts).toEqual([
      { snippet: "caption p1", status: "scheduled", at: "2026-12-20T09:00:00.000Z", platforms: ["instagram"], thumbnailUrl: null },
    ]);
    expect(JSON.stringify(cal)).not.toMatch(/"p1"|tok-b|owner-b|ws-b/);
  });

  it("rejects a window wider than six weeks", async () => {
    expect(await buildSharedCalendar(link(), { from: "2026-01-01T00:00:00Z", to: "2026-06-01T00:00:00Z" })).toBeNull();
  });
});

describe("revocation", () => {
  it("a revoked link is dead", async () => {
    results.push([link({ revokedAt: new Date("2026-12-10T00:00:00Z") })]);
    expect(await resolveCalendarShareLink("tok-b", NOW)).toBeNull();
  });

  it("a link whose owner left the Agency plan is dead", async () => {
    vi.mocked(ownerHasAgencyTools).mockResolvedValueOnce(false);
    results.push([link()]);
    expect(await resolveCalendarShareLink("tok-b", NOW)).toBeNull();
  });
});

describe("expiry", () => {
  it("dies at its expiry time", () => {
    expect(isShareLinkLive({ revokedAt: null, expiresAt: null }, NOW)).toBe(true);
    expect(isShareLinkLive({ revokedAt: null, expiresAt: new Date(NOW.getTime() + 1000) }, NOW)).toBe(true);
    expect(isShareLinkLive({ revokedAt: null, expiresAt: NOW }, NOW)).toBe(false);
  });

  it("an expired link resolves to nothing", async () => {
    results.push([link({ expiresAt: new Date("2026-12-16T00:00:00Z") })]);
    expect(await resolveCalendarShareLink("tok-b", NOW)).toBeNull();
  });
});

describe("draft hiding", () => {
  it("leaves drafts and failed posts out by default", () => {
    expect(sharedStatuses(false)).not.toContain("draft");
    expect(sharedStatuses(true)).toContain("draft");
    expect(sharedStatuses(true)).not.toContain("failed");
  });

  it("drops a draft row unless the link includes drafts", async () => {
    results.push([post("p1", "scheduled"), post("p2", "draft")]);
    const off = await buildSharedCalendar(link(), WINDOW);
    expect(off?.posts.map((p) => p.status)).toEqual(["scheduled"]);

    results.push([post("p1", "scheduled"), post("p2", "draft")]);
    const on = await buildSharedCalendar(link({ includeDrafts: true }), WINDOW);
    expect(on?.posts.map((p) => p.status)).toEqual(["scheduled", "draft"]);
  });
});

describe("role and plan check", () => {
  it("needs manage_workspace_settings to create or revoke", async () => {
    vi.mocked(requireWorkspaceSession).mockResolvedValue({ ok: false, error: "Forbidden", statusCode: 403 } as never);
    expect(await createCalendarShareLink({})).toEqual({ ok: false, error: "Forbidden" });
    expect(await revokeCalendarShareLink()).toEqual({ ok: false, error: "Forbidden" });
    expect(requireWorkspaceSession).toHaveBeenCalledWith("manage_workspace_settings");
    expect(db.insert).not.toHaveBeenCalled();
    expect(db.update).not.toHaveBeenCalled();
  });

  it("needs a plan with teams", async () => {
    vi.mocked(requireWorkspaceSession).mockResolvedValue({
      ok: true,
      ctx: { resourceUserId: "owner-b", actorUserId: "owner-b", workspaceId: "ws-b" },
    } as never);
    vi.mocked(ownerHasAgencyTools).mockResolvedValueOnce(false);
    expect(await createCalendarShareLink({})).toEqual({ ok: false, error: "agency only" });
    expect(db.insert).not.toHaveBeenCalled();
  });

  it("regenerating revokes the old link before inserting the new one", async () => {
    vi.mocked(requireWorkspaceSession).mockResolvedValue({
      ok: true,
      ctx: { resourceUserId: "owner-b", actorUserId: "owner-b", workspaceId: "ws-b" },
    } as never);
    const res = await createCalendarShareLink({ includeDrafts: true, expiresInDays: 7 });
    expect(res.ok).toBe(true);
    expect(db.update).toHaveBeenCalledTimes(1);
    expect(db.insert).toHaveBeenCalledTimes(1);
    expect(vi.mocked(db.update).mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(db.insert).mock.invocationCallOrder[0],
    );
    if (res.ok) {
      expect(res.link.includeDrafts).toBe(true);
      expect(res.link.expiresAt).not.toBeNull();
    }
  });

  it("rejects an expiry outside the offered choices", async () => {
    vi.mocked(requireWorkspaceSession).mockResolvedValue({
      ok: true,
      ctx: { resourceUserId: "owner-b", actorUserId: "owner-b", workspaceId: "ws-b" },
    } as never);
    expect((await createCalendarShareLink({ expiresInDays: 3650 })).ok).toBe(false);
    expect(db.insert).not.toHaveBeenCalled();
  });
});
