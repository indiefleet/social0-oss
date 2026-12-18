/**
 * Public approval link: the token is the only credential. Superseded links,
 * plan-lapsed owners and unknown tokens are dead; a decision never touches the
 * post itself. The db is a queue of canned results; writes are captured.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const results: unknown[][] = [];
const updates: Array<Record<string, unknown>> = [];
function chain(onSet?: (v: Record<string, unknown>) => void): unknown {
  const b: unknown = new Proxy(
    {},
    {
      get(_t, key) {
        if (key === "then") {
          const value = results.shift() ?? [];
          return (resolve: (v: unknown) => void) => resolve(value);
        }
        if (key === "set") return (v: Record<string, unknown>) => (onSet?.(v), b);
        return () => b;
      },
    },
  );
  return b;
}

vi.mock("../db/index.js", () => ({
  db: {
    select: vi.fn(() => chain()),
    update: vi.fn(() => chain((v) => updates.push(v))),
    query: {
      userSettings: {
        findFirst: vi.fn(async () => ({ agencyBrandName: "Acme", agencyBrandLogoUrl: "https://x/logo.png" })),
      },
    },
  },
}));
vi.mock("../lib/agency/gate.js", () => ({
  ownerHasAgencyTools: vi.fn(async () => true),
}));

import { db } from "../db/index.js";
import { ownerHasAgencyTools } from "../lib/agency/gate.js";
import { loadPublicApproval, recordDecision } from "../lib/agency/approvals.js";

const row = (over: Record<string, unknown> = {}) => ({
  id: "ap-2",
  postId: "post-1",
  userId: "owner",
  status: "pending",
  comment: null,
  reviewerName: null,
  ...over,
});

/** Results consumed by loadPublicApproval for a live link, in query order. */
function liveLink(extra: { media?: unknown[]; platforms?: unknown[] } = {}) {
  results.push(
    [row()],
    [{ id: "ap-2" }],
    [{ content: "Hello", scheduledAt: new Date("2026-12-20T09:00:00Z"), mediaIds: ["m1", "m2"] }],
    extra.media ?? [
      { id: "m1", url: "https://cdn/full.jpg", thumbnailUrl: "https://cdn/thumb.jpg", mimeType: "image/jpeg" },
    ],
    extra.platforms ?? [{ platform: "instagram" }, { platform: "instagram" }, { platform: "threads" }],
  );
}

beforeEach(() => {
  results.length = 0;
  updates.length = 0;
  vi.clearAllMocks();
  vi.mocked(ownerHasAgencyTools).mockResolvedValue(true);
});

describe("loadPublicApproval", () => {
  it("404s empty and oversized tokens without a query", async () => {
    expect(await loadPublicApproval("")).toEqual({ ok: false, status: 404, error: "Not found" });
    expect(await loadPublicApproval("x".repeat(101))).toMatchObject({ ok: false, status: 404 });
    expect(db.select).not.toHaveBeenCalled();
  });

  it("404s an unknown token", async () => {
    results.push([]);
    expect(await loadPublicApproval("nope")).toMatchObject({ ok: false, status: 404 });
  });

  it("410s a link that a newer approval request superseded", async () => {
    results.push([row({ id: "ap-1" })], [{ id: "ap-2" }]);
    expect(await loadPublicApproval("old")).toMatchObject({ ok: false, status: 410 });
  });

  it("410s a link whose owner left the Agency plan", async () => {
    vi.mocked(ownerHasAgencyTools).mockResolvedValue(false);
    results.push([row()], [{ id: "ap-2" }]);
    expect(await loadPublicApproval("tok")).toMatchObject({ ok: false, status: 410 });
  });

  it("404s when the post was deleted", async () => {
    results.push([row()], [{ id: "ap-2" }], []);
    expect(await loadPublicApproval("tok")).toMatchObject({ ok: false, status: 404 });
  });

  it("returns the post for the client: thumbnail first, deduped platforms, no ids that leak", async () => {
    liveLink();
    const res = await loadPublicApproval("tok");
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.post.content).toBe("Hello");
    expect(res.post.scheduledAt).toBe("2026-12-20T09:00:00.000Z");
    expect(res.post.platforms).toEqual(["instagram", "threads"]);
    // m2 isn't in the owner's uploads, so it is silently dropped.
    expect(res.post.media).toEqual([{ url: "https://cdn/thumb.jpg", mimeType: "image/jpeg" }]);
    expect(res.brand).toEqual({ name: "Acme", logoUrl: "https://x/logo.png" });
    expect(JSON.stringify(res.post)).not.toContain("owner");
  });
});

describe("recordDecision", () => {
  it("stores an approval, trimming and capping name and comment", async () => {
    liveLink();
    const res = await recordDecision("tok", {
      decision: "approved",
      reviewerName: `  ${"n".repeat(200)}  `,
      comment: "  looks good  ",
    });
    expect(res).toEqual({ ok: true, status: "approved" });
    expect(updates).toHaveLength(1);
    expect(updates[0]).toMatchObject({ status: "approved", comment: "looks good" });
    expect((updates[0].reviewerName as string).length).toBe(80);
    expect(updates[0].decidedAt).toBeInstanceOf(Date);
  });

  it("caps a long comment at 1000 characters", async () => {
    liveLink();
    await recordDecision("tok", { decision: "changes_requested", reviewerName: "", comment: "c".repeat(5000) });
    expect((updates[0].comment as string).length).toBe(1000);
    expect(updates[0].reviewerName).toBeNull();
  });

  it("stores null rather than empty strings for an approval without comment or name", async () => {
    liveLink();
    await recordDecision("tok", { decision: "approved", reviewerName: undefined, comment: 42 });
    expect(updates[0]).toMatchObject({ comment: null, reviewerName: null });
  });

  it("treats a whitespace-only change request as missing its comment", async () => {
    const res = await recordDecision("tok", { decision: "changes_requested", reviewerName: "a", comment: "   " });
    expect(res).toMatchObject({ ok: false, status: 400 });
    expect(db.select).not.toHaveBeenCalled();
  });

  it("cannot decide on a superseded link", async () => {
    results.push([row({ id: "ap-1" })], [{ id: "ap-2" }]);
    const res = await recordDecision("old", { decision: "approved", reviewerName: "", comment: "" });
    expect(res).toMatchObject({ ok: false, status: 410 });
    expect(updates).toHaveLength(0);
  });

  it("writes only the approval row, never the post", async () => {
    liveLink();
    await recordDecision("tok", { decision: "approved", reviewerName: "", comment: "" });
    expect(Object.keys(updates[0]).sort()).toEqual(["comment", "decidedAt", "reviewerName", "status"]);
  });
});
