/**
 * Agency client links: who can create them, when a public link dies, what a
 * client sees, and how the monthly report adds up. The db is a queue of canned
 * results, one per awaited query.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import Fastify from "fastify";

const m = vi.hoisted(() => ({
  results: [] as unknown[],
  sets: [] as Record<string, unknown>[],
  values: [] as Record<string, unknown>[],
  settings: vi.fn(),
  owner: vi.fn(),
  session: vi.fn(),
  rate: vi.fn(),
}));

vi.mock("../db/index.js", () => {
  const chain = (): unknown => {
    const b: unknown = new Proxy(
      {},
      {
        get(_t, key) {
          if (key === "then") {
            return (ok: (v: unknown) => void, fail: (e: unknown) => void) => {
              const r = m.results.shift() ?? [];
              return r instanceof Error ? fail(r) : ok(r);
            };
          }
          if (key === "set") return (v: Record<string, unknown>) => (m.sets.push(v), b);
          if (key === "values") return (v: Record<string, unknown>) => (m.values.push(v), b);
          return () => b;
        },
      },
    );
    return b;
  };
  return {
    db: {
      select: vi.fn(chain),
      insert: vi.fn(chain),
      update: vi.fn(chain),
      query: {
        userSettings: { findFirst: m.settings },
        workspaces: { findFirst: vi.fn(async () => ({ name: "Client A" })) },
      },
    },
  };
});
vi.mock("../lib/agency/gate.js", () => ({
  ownerHasAgencyTools: m.owner,
  AGENCY_ONLY_ERROR: "agency only",
}));
vi.mock("../lib/workspace/context.js", () => ({ postScopeCondition: vi.fn(() => undefined) }));
vi.mock("../lib/workspace/session.js", () => ({ requireWorkspaceSession: m.session }));
vi.mock("../lib/ratelimit.js", () => ({ publicClientLinkLimiter: null, enforceRateLimit: m.rate }));
vi.mock("../lib/agency/calendar-share.js", () => ({
  resolveCalendarShareLink: vi.fn(async () => null),
  buildSharedCalendar: vi.fn(),
}));

import { db } from "../db/index.js";
import { latestApprovals, loadPublicApproval, recordDecision } from "../lib/agency/approvals.js";
import { buildMonthlyReport } from "../lib/agency/report.js";
import * as agency from "../services/agency.js";
import { registerAgencyPublicRoutes } from "../routes/api/agency-public.js";

const POST_ID = "11111111-1111-4111-8111-111111111111";
const row = {
  id: "appr_2",
  postId: POST_ID,
  userId: "owner",
  token: "tok",
  status: "pending",
  comment: null,
  reviewerName: null,
  decidedAt: null,
};
/** Queue for a live approval link: the row, the newest id, the post, media, accounts. */
const liveLink = () => [
  [row],
  [{ id: "appr_2" }],
  [{ content: "hello", scheduledAt: null, mediaIds: ["m2", "m1", "gone"] }],
  [
    { id: "m1", url: "https://cdn/1.jpg", thumbnailUrl: null, mimeType: "image/jpeg" },
    { id: "m2", url: "https://cdn/2.mp4", thumbnailUrl: "https://cdn/2t.jpg", mimeType: "video/mp4" },
  ],
  [{ platform: "x" }, { platform: "x" }, { platform: "linkedin" }],
];

beforeEach(() => {
  vi.clearAllMocks();
  m.results.length = 0;
  m.sets.length = 0;
  m.values.length = 0;
  m.owner.mockResolvedValue(true);
  m.rate.mockResolvedValue({ allowed: true });
  m.settings.mockResolvedValue({ agencyBrandName: "Acme", agencyBrandLogoUrl: null });
  m.session.mockResolvedValue({
    ok: true,
    ctx: { resourceUserId: "owner", actorUserId: "member", workspaceId: "ws" },
  });
});

describe("public approval link", () => {
  it("shows the caption, ordered media and networks, and no account or owner ids", async () => {
    m.results.push(...liveLink());
    const res = await loadPublicApproval("tok");
    if (!res.ok) throw new Error("expected a live link");
    expect(res.post.media.map((x) => x.url)).toEqual(["https://cdn/2t.jpg", "https://cdn/1.jpg"]);
    expect(res.post.platforms).toEqual(["x", "linkedin"]);
    expect(res.brand.name).toBe("Acme");
    expect(JSON.stringify(res)).not.toContain("owner");
  });

  it("is dead once a newer link exists", async () => {
    m.results.push([row], [{ id: "appr_3" }]);
    expect(await loadPublicApproval("tok")).toMatchObject({ ok: false, status: 410 });
  });

  it("is dead once the owner leaves the Agency plan", async () => {
    m.owner.mockResolvedValue(false);
    m.results.push([row], [{ id: "appr_2" }]);
    expect(await loadPublicApproval("tok")).toMatchObject({ ok: false, status: 410 });
  });

  it("404s an unknown, oversized or orphaned token", async () => {
    expect(await loadPublicApproval("x".repeat(101))).toMatchObject({ status: 404 });
    expect(db.select).not.toHaveBeenCalled();
    m.results.push([]);
    expect(await loadPublicApproval("nope")).toMatchObject({ status: 404 });
    m.results.push([row], [{ id: "appr_2" }], []);
    expect(await loadPublicApproval("tok")).toMatchObject({ status: 404 });
  });

  it("records the decision, trimmed and capped, without touching the post", async () => {
    m.results.push(...liveLink());
    const res = await recordDecision("tok", {
      decision: "changes_requested",
      reviewerName: `  ${"n".repeat(200)}`,
      comment: `  ${"c".repeat(2000)}  `,
    });
    expect(res).toEqual({ ok: true, status: "changes_requested" });
    expect(m.sets).toHaveLength(1);
    expect(Object.keys(m.sets[0]!).sort()).toEqual(["comment", "decidedAt", "reviewerName", "status"]);
    expect((m.sets[0]!.comment as string).length).toBe(1000);
    expect((m.sets[0]!.reviewerName as string).length).toBe(80);
  });

  it("writes nothing through a superseded link", async () => {
    m.results.push([row], [{ id: "appr_3" }]);
    const res = await recordDecision("tok", { decision: "approved", reviewerName: 5, comment: null });
    expect(res).toMatchObject({ ok: false, status: 410 });
    expect(db.update).not.toHaveBeenCalled();
  });

  it("keeps the newest state per post, and reads a missing table as none", async () => {
    m.results.push([
      { postId: "a", status: "approved", decidedAt: new Date(0), comment: null, reviewerName: null },
      { postId: "a", status: "changes_requested", decidedAt: null, comment: "old", reviewerName: null },
    ]);
    expect((await latestApprovals(["a"])).get("a")?.status).toBe("approved");
    vi.spyOn(console, "warn").mockImplementation(() => {});
    m.results.push(new Error('relation "post_approvals" does not exist'));
    expect((await latestApprovals(["a"])).size).toBe(0);
  });
});

describe("agency RPC gate", () => {
  const writes: Array<[string, () => Promise<{ ok: boolean }>, string]> = [
    ["createApprovalLink", () => agency.createApprovalLink(POST_ID), "edit_posts"],
    ["saveAgencyBrand", () => agency.saveAgencyBrand({ name: "n" }), "manage_workspace_settings"],
    ["getMonthlyReport", () => agency.getMonthlyReport(), "view_analytics"],
    ["getReportShareLink", () => agency.getReportShareLink(), "manage_workspace_settings"],
    ["revokeReportShareLink", () => agency.revokeReportShareLink(), "manage_workspace_settings"],
    ["getCalendarShareLink", () => agency.getCalendarShareLink(), "manage_workspace_settings"],
  ];

  it.each(writes)("%s needs its role and the Agency plan", async (_n, call, permission) => {
    m.session.mockResolvedValueOnce({ ok: false, error: "no role" });
    expect(await call()).toEqual({ ok: false, error: "no role" });
    expect(m.session).toHaveBeenLastCalledWith(permission);
    m.owner.mockResolvedValueOnce(false);
    expect(await call()).toEqual({ ok: false, error: "agency only" });
    expect(db.select).not.toHaveBeenCalled();
    expect(db.insert).not.toHaveBeenCalled();
    expect(db.update).not.toHaveBeenCalled();
  });

  it("links a draft in scope to the workspace owner and the member who asked", async () => {
    m.results.push([{ id: POST_ID, status: "draft" }]);
    const res = await agency.createApprovalLink(POST_ID);
    expect(res.ok && res.token).toBeTruthy();
    expect(m.values[0]).toMatchObject({ postId: POST_ID, userId: "owner", createdByUserId: "member" });
  });

  it.each([
    ["a post outside the workspace", [], POST_ID],
    ["a scheduled post", [{ id: POST_ID, status: "scheduled" }], POST_ID],
    ["a malformed id", [], "1 or 1=1"],
  ])("makes no link for %s", async (_n, result, id) => {
    m.results.push(result);
    expect((await agency.createApprovalLink(id)).ok).toBe(false);
    expect(db.insert).not.toHaveBeenCalled();
  });

  it("never hands a token for another workspace's post", async () => {
    m.results.push([]);
    expect(await agency.getPostApproval(POST_ID)).toEqual({ ok: false, error: "Post not found" });
  });

  it("returns no approval states to a non-Agency owner", async () => {
    m.owner.mockResolvedValue(false);
    expect(await agency.getApprovalStates([POST_ID])).toEqual({ ok: true, states: {} });
    expect(db.select).not.toHaveBeenCalled();
  });

  it.each(["http://x.test/l.png", "javascript:alert(1)", "not a url", `https://x.test/${"a".repeat(500)}`])(
    "refuses the logo %s",
    async (logoUrl) => {
      expect((await agency.saveAgencyBrand({ logoUrl })).ok).toBe(false);
      expect(db.update).not.toHaveBeenCalled();
    },
  );

  it("saves a trimmed brand", async () => {
    await agency.saveAgencyBrand({ name: "  Acme  ", logoUrl: " https://x.test/l.png " });
    expect(m.sets[0]).toEqual({ agencyBrandName: "Acme", agencyBrandLogoUrl: "https://x.test/l.png" });
  });

  it("reuses the live report link instead of minting another", async () => {
    m.results.push([{ token: "existing" }]);
    expect(await agency.getReportShareLink()).toEqual({ ok: true, token: "existing" });
    expect(db.insert).not.toHaveBeenCalled();
  });
});

describe("monthly report", () => {
  const pub = (over: Record<string, unknown>) => ({
    postId: "p1",
    content: "short",
    pubStatus: "published",
    publishedAt: new Date("2026-12-02T00:00:00Z"),
    url: "https://x.com/1",
    platform: "x",
    username: "acme",
    ...over,
  });

  it("counts publications and posts, newest first", async () => {
    m.results.push([
      pub({}),
      pub({ platform: "linkedin", url: null }),
      pub({ postId: "p2", content: "y".repeat(300), publishedAt: new Date("2026-12-09T00:00:00Z") }),
      pub({ postId: "p3", pubStatus: "failed", platform: "tiktok" }),
      pub({ postId: "p4", pubStatus: "failed", platform: null, username: null }),
    ]);
    const r = (await buildMonthlyReport({ ownerUserId: "owner", workspaceId: "ws", month: "2026-12" }))!;
    expect(r.totals).toEqual({ published: 3, failed: 2, posts: 2 });
    expect(r.workspaceName).toBe("Client A");
    expect(r.byPlatform[0]).toEqual({ platform: "x", published: 2, failed: 0 });
    expect(r.byPlatform).toContainEqual({ platform: "unknown", published: 0, failed: 1 });
    expect(r.byAccount[0]).toEqual({ platform: "x", username: "acme", published: 2 });
    expect(r.posts[0]!.content).toHaveLength(160);
    expect(r.posts[1]).toMatchObject({
      platforms: ["x", "linkedin"],
      links: [{ platform: "x", url: "https://x.com/1" }],
    });
  });

  it("lists at most 40 posts while the totals keep counting", async () => {
    m.results.push(Array.from({ length: 45 }, (_, i) => pub({ postId: `p${i}` })));
    const r = (await buildMonthlyReport({ ownerUserId: "owner", workspaceId: null, month: "2026-12" }))!;
    expect(r.posts).toHaveLength(40);
    expect(r.totals.posts).toBe(45);
    expect(r.workspaceName).toBeNull();
  });
});

describe("public routes", () => {
  async function app() {
    const f = Fastify();
    await registerAgencyPublicRoutes(f);
    return f;
  }

  it("rate limits every no-login route before reading anything", async () => {
    m.rate.mockResolvedValue({ allowed: false, status: 429, error: "slow down" });
    const f = await app();
    for (const url of ["/approvals/public/t", "/reports/public/t", "/calendars/public/t"]) {
      expect((await f.inject(url)).statusCode).toBe(429);
    }
    expect(
      (await f.inject({ method: "POST", url: "/approvals/public/t", payload: { decision: "approved" } }))
        .statusCode,
    ).toBe(429);
    expect(db.select).not.toHaveBeenCalled();
  });

  it("404s a revoked report link and a lapsed owner", async () => {
    const f = await app();
    m.results.push([]);
    expect((await f.inject("/reports/public/t")).statusCode).toBe(404);
    m.results.push([{ userId: "owner", workspaceId: null }]);
    m.owner.mockResolvedValue(false);
    expect((await f.inject("/reports/public/t")).statusCode).toBe(404);
  });

  it("serves a report uncached and rejects a bad month", async () => {
    const f = await app();
    m.results.push([{ userId: "owner", workspaceId: null }], []);
    const ok = await f.inject("/reports/public/t?month=2026-12");
    expect(ok.statusCode).toBe(200);
    expect(ok.headers["cache-control"]).toBe("no-store");
    m.results.push([{ userId: "owner", workspaceId: null }]);
    expect((await f.inject("/reports/public/t?month=2026-99")).statusCode).toBe(400);
  });

  it("answers a bodyless decision with 400 and a dead calendar with 404", async () => {
    const f = await app();
    expect((await f.inject({ method: "POST", url: "/approvals/public/t" })).statusCode).toBe(400);
    expect((await f.inject("/calendars/public/t")).statusCode).toBe(404);
  });
});
