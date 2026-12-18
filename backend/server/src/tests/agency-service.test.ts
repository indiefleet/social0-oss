/**
 * Agency RPC entry points: the plan gate and role gate run before any write,
 * approval links only mint for drafts the caller can see, and the brand logo
 * must be an https URL. The db is a queue of canned results; writes are kept.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const results: unknown[][] = [];
const inserts: Array<Record<string, unknown>> = [];
const updates: Array<Record<string, unknown>> = [];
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
    insert: vi.fn(() => ({
      values: (v: Record<string, unknown>) => (inserts.push(v), chain()),
    })),
    update: vi.fn(() => ({
      set: (v: Record<string, unknown>) => (updates.push(v), chain()),
    })),
    query: { userSettings: { findFirst: vi.fn(async () => null) } },
  },
}));
vi.mock("../lib/workspace/session.js", () => ({ requireWorkspaceSession: vi.fn() }));
vi.mock("../lib/workspace/context.js", () => ({ postScopeCondition: vi.fn(() => undefined) }));
vi.mock("../lib/agency/gate.js", () => ({
  ownerHasAgencyTools: vi.fn(async () => true),
  AGENCY_ONLY_ERROR: "agency only",
}));
vi.mock("../lib/agency/approvals.js", () => ({
  latestApprovals: vi.fn(async () => new Map()),
  newToken: vi.fn(() => "fresh-token"),
}));
vi.mock("../lib/agency/report.js", () => ({
  buildMonthlyReport: vi.fn(),
  monthKey: () => "2026-12",
}));

import { db } from "../db/index.js";
import { requireWorkspaceSession } from "../lib/workspace/session.js";
import { ownerHasAgencyTools } from "../lib/agency/gate.js";
import { buildMonthlyReport } from "../lib/agency/report.js";
import { latestApprovals } from "../lib/agency/approvals.js";
import {
  createApprovalLink,
  getApprovalStates,
  getMonthlyReport,
  getReportShareLink,
  revokeReportShareLink,
  saveAgencyBrand,
} from "../services/agency.js";

const POST = "11111111-1111-4111-8111-111111111111";
const ctx = { resourceUserId: "owner", actorUserId: "actor", workspaceId: "ws-1" };

beforeEach(() => {
  results.length = 0;
  inserts.length = 0;
  updates.length = 0;
  vi.clearAllMocks();
  vi.mocked(requireWorkspaceSession).mockResolvedValue({ ok: true, ctx } as never);
  vi.mocked(ownerHasAgencyTools).mockResolvedValue(true);
});

describe("plan and role gates", () => {
  it("a role without the permission is refused before any plan lookup or write", async () => {
    vi.mocked(requireWorkspaceSession).mockResolvedValue({ ok: false, error: "Forbidden" } as never);
    for (const call of [
      () => createApprovalLink(POST),
      () => saveAgencyBrand({ name: "x" }),
      () => getReportShareLink(),
      () => revokeReportShareLink(),
      () => getMonthlyReport(),
    ]) {
      expect(await call()).toEqual({ ok: false, error: "Forbidden" });
    }
    expect(ownerHasAgencyTools).not.toHaveBeenCalled();
    expect(inserts).toHaveLength(0);
    expect(updates).toHaveLength(0);
  });

  it("asks for the right permission per action", async () => {
    results.push([{ id: POST, status: "draft" }]);
    await createApprovalLink(POST);
    await saveAgencyBrand({ name: "x" });
    await getReportShareLink();
    await getMonthlyReport();
    expect(vi.mocked(requireWorkspaceSession).mock.calls.map((c) => c[0])).toEqual([
      "edit_posts",
      "manage_workspace_settings",
      "manage_workspace_settings",
      "view_analytics",
    ]);
  });

  it("an owner off the Agency plan gets the upgrade message and no write", async () => {
    vi.mocked(ownerHasAgencyTools).mockResolvedValue(false);
    expect(await createApprovalLink(POST)).toEqual({ ok: false, error: "agency only" });
    expect(await saveAgencyBrand({ name: "x" })).toEqual({ ok: false, error: "agency only" });
    expect(await getReportShareLink()).toEqual({ ok: false, error: "agency only" });
    expect(await getMonthlyReport()).toEqual({ ok: false, error: "agency only" });
    expect(inserts).toHaveLength(0);
    expect(updates).toHaveLength(0);
  });
});

describe("createApprovalLink", () => {
  it("rejects a malformed post id without a query", async () => {
    expect(await createApprovalLink("../etc")).toEqual({ ok: false, error: "Invalid post ID" });
    expect(db.select).not.toHaveBeenCalled();
  });

  it("says not found for a post outside the caller's workspace", async () => {
    results.push([]);
    expect(await createApprovalLink(POST)).toEqual({ ok: false, error: "Post not found" });
    expect(inserts).toHaveLength(0);
  });

  it.each(["scheduled", "published", "publishing", "failed"])(
    "refuses to mint a link for a %s post",
    async (status) => {
      results.push([{ id: POST, status }]);
      const res = await createApprovalLink(POST);
      expect(res.ok).toBe(false);
      expect(inserts).toHaveLength(0);
    },
  );

  it("mints a link for a draft, owned by the resource owner and created by the actor", async () => {
    results.push([{ id: POST, status: "draft" }]);
    expect(await createApprovalLink(POST)).toEqual({ ok: true, token: "fresh-token" });
    expect(inserts).toEqual([
      { postId: POST, userId: "owner", createdByUserId: "actor", token: "fresh-token" },
    ]);
  });
});

describe("saveAgencyBrand", () => {
  it.each([
    "http://cdn.example.com/logo.png",
    "javascript:alert(1)",
    "data:image/png;base64,AAAA",
    "//cdn.example.com/logo.png",
    "not a url",
    `https://cdn.example.com/${"a".repeat(500)}.png`,
  ])("rejects logo %s", async (logoUrl) => {
    expect(await saveAgencyBrand({ name: "Acme", logoUrl })).toEqual({
      ok: false,
      error: "Logo must be an https:// image URL",
    });
    expect(updates).toHaveLength(0);
  });

  it("trims and caps the name, and stores nulls for blanks", async () => {
    await saveAgencyBrand({ name: `  ${"n".repeat(120)}  `, logoUrl: " https://cdn.example.com/l.png " });
    expect(updates[0]).toEqual({
      agencyBrandName: "n".repeat(80),
      agencyBrandLogoUrl: "https://cdn.example.com/l.png",
    });
    await saveAgencyBrand({ name: "   ", logoUrl: "" });
    expect(updates[1]).toEqual({ agencyBrandName: null, agencyBrandLogoUrl: null });
  });
});

describe("report share link", () => {
  it("reuses the live link instead of minting a second one", async () => {
    results.push([{ token: "existing" }]);
    expect(await getReportShareLink()).toEqual({ ok: true, token: "existing" });
    expect(inserts).toHaveLength(0);
  });

  it("mints one scoped to the workspace on first ask", async () => {
    results.push([]);
    expect(await getReportShareLink()).toEqual({ ok: true, token: "fresh-token" });
    expect(inserts).toEqual([{ userId: "owner", workspaceId: "ws-1", token: "fresh-token" }]);
  });

  it("revoking stamps revokedAt", async () => {
    await revokeReportShareLink();
    expect(updates[0].revokedAt).toBeInstanceOf(Date);
  });
});

describe("getMonthlyReport", () => {
  it("defaults a blank month to the current one and reports an invalid month", async () => {
    vi.mocked(buildMonthlyReport).mockResolvedValue(null);
    expect(await getMonthlyReport({ month: "" })).toEqual({ ok: false, error: "Invalid month" });
    expect(buildMonthlyReport).toHaveBeenCalledWith({ ownerUserId: "owner", workspaceId: "ws-1", month: "2026-12" });
  });
});

describe("getApprovalStates", () => {
  it("returns {} for a non-Agency owner without reading approvals", async () => {
    vi.mocked(ownerHasAgencyTools).mockResolvedValue(false);
    expect(await getApprovalStates([POST])).toEqual({ ok: true, states: {} });
    expect(latestApprovals).not.toHaveBeenCalled();
  });

  it("drops non-uuid ids and returns {} when nothing valid is left", async () => {
    expect(await getApprovalStates(["x", 5 as never, "' or 1=1"])).toEqual({ ok: true, states: {} });
    expect(latestApprovals).not.toHaveBeenCalled();
  });

  it("does not throw on a non-array", async () => {
    expect(await getApprovalStates(undefined as never)).toEqual({ ok: true, states: {} });
  });
});
