/**
 * No-login client routes (approvals, reports, shared calendars): the token is
 * the only credential, so every failure mode must look the same to a guesser
 * and the rate limit must stop enumeration before any lookup.
 */
import Fastify from "fastify";
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  linkRows: [] as unknown[],
  limit: { allowed: true } as { allowed: boolean; status?: number; error?: string },
  ownerOk: true,
  build: vi.fn(),
  load: vi.fn(),
  decide: vi.fn(),
  resolveCal: vi.fn(),
  buildCal: vi.fn(),
}));

vi.mock("../db/index.js", () => ({
  db: {
    select: () => {
      const b: Record<string, unknown> = {};
      for (const k of ["from", "where", "limit"]) b[k] = () => b;
      b.then = (r: (v: unknown) => void) => r(m.linkRows);
      return b;
    },
  },
}));
vi.mock("../lib/ratelimit.js", () => ({
  publicClientLinkLimiter: {},
  enforceRateLimit: vi.fn(async () => m.limit),
}));
vi.mock("../lib/agency/approvals.js", () => ({
  loadPublicApproval: m.load,
  recordDecision: m.decide,
}));
vi.mock("../lib/agency/gate.js", () => ({ ownerHasAgencyTools: vi.fn(async () => m.ownerOk) }));
vi.mock("../lib/agency/report.js", () => ({
  buildMonthlyReport: m.build,
  monthKey: () => "2026-12",
}));
vi.mock("../lib/agency/calendar-share.js", () => ({
  resolveCalendarShareLink: m.resolveCal,
  buildSharedCalendar: m.buildCal,
}));

import { registerAgencyPublicRoutes } from "../routes/api/agency-public.js";

async function app() {
  const a = Fastify();
  await registerAgencyPublicRoutes(a);
  return a;
}

beforeEach(() => {
  vi.clearAllMocks();
  m.linkRows = [];
  m.limit = { allowed: true };
  m.ownerOk = true;
});

describe("rate limit", () => {
  it("answers 429 on every public route before touching any token", async () => {
    m.limit = { allowed: false, status: 429, error: "Too many requests" };
    const a = await app();
    for (const [method, url] of [
      ["GET", "/approvals/public/t"],
      ["POST", "/approvals/public/t"],
      ["GET", "/reports/public/t"],
      ["GET", "/calendars/public/t"],
    ] as const) {
      const res = await a.inject({ method, url, payload: method === "POST" ? {} : undefined });
      expect(res.statusCode, url).toBe(429);
    }
    expect(m.load).not.toHaveBeenCalled();
    expect(m.decide).not.toHaveBeenCalled();
    expect(m.resolveCal).not.toHaveBeenCalled();
    expect(m.build).not.toHaveBeenCalled();
  });
});

describe("approvals", () => {
  it("passes the dead-link status through and never caches", async () => {
    m.load.mockResolvedValue({ ok: false, status: 410, error: "This link is no longer active." });
    const res = await (await app()).inject({ method: "GET", url: "/approvals/public/t" });
    expect(res.statusCode).toBe(410);
    expect(res.headers["cache-control"]).toBe("no-store");
  });

  it("exposes only status, comment, reviewer, post and brand", async () => {
    m.load.mockResolvedValue({
      ok: true,
      approval: { id: "ap", postId: "p", status: "pending", comment: null, reviewerName: null },
      post: { content: "hi", scheduledAt: null, platforms: [], media: [] },
      brand: { name: "Acme", logoUrl: null },
    });
    const res = await (await app()).inject({ method: "GET", url: "/approvals/public/t" });
    expect(Object.keys(res.json()).sort()).toEqual(["brand", "comment", "post", "reviewerName", "status"]);
  });

  it("a POST with no body is an invalid decision, not a crash", async () => {
    m.decide.mockResolvedValue({ ok: false, status: 400, error: "Invalid decision" });
    const res = await (await app()).inject({ method: "POST", url: "/approvals/public/t" });
    expect(res.statusCode).toBe(400);
    expect(m.decide).toHaveBeenCalledWith("t", { decision: undefined, reviewerName: undefined, comment: undefined });
  });

  it("returns the recorded status on success", async () => {
    m.decide.mockResolvedValue({ ok: true, status: "approved" });
    const res = await (await app()).inject({
      method: "POST",
      url: "/approvals/public/t",
      payload: { decision: "approved" },
    });
    expect(res.json()).toEqual({ success: true, status: "approved" });
  });
});

describe("reports", () => {
  it("404s an unknown or revoked token without building anything", async () => {
    const res = await (await app()).inject({ method: "GET", url: "/reports/public/t" });
    expect(res.statusCode).toBe(404);
    expect(m.build).not.toHaveBeenCalled();
  });

  it("404s (not 403) when the owner left the Agency plan, matching an unknown token", async () => {
    m.linkRows = [{ userId: "o", workspaceId: "w" }];
    m.ownerOk = false;
    const res = await (await app()).inject({ method: "GET", url: "/reports/public/t" });
    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual({ error: "Not found" });
    expect(m.build).not.toHaveBeenCalled();
  });

  it("builds the report from the link's own owner and workspace, never the query", async () => {
    m.linkRows = [{ userId: "owner-1", workspaceId: "ws-1" }];
    m.build.mockResolvedValue({ month: "2026-11" });
    const res = await (await app()).inject({
      method: "GET",
      url: "/reports/public/t?month=2026-11&userId=evil&workspaceId=other",
    });
    expect(res.statusCode).toBe(200);
    expect(m.build).toHaveBeenCalledWith({ ownerUserId: "owner-1", workspaceId: "ws-1", month: "2026-11" });
  });

  it("defaults to the current month and 400s a month the builder rejects", async () => {
    m.linkRows = [{ userId: "o", workspaceId: null }];
    m.build.mockResolvedValueOnce({ month: "2026-12" }).mockResolvedValueOnce(null);
    const a = await app();
    await a.inject({ method: "GET", url: "/reports/public/t" });
    expect(m.build).toHaveBeenLastCalledWith({ ownerUserId: "o", workspaceId: null, month: "2026-12" });
    const bad = await a.inject({ method: "GET", url: "/reports/public/t?month=2026-13" });
    expect(bad.statusCode).toBe(400);
  });
});

describe("calendars", () => {
  it("404s a dead link and 400s a bad window", async () => {
    const a = await app();
    m.resolveCal.mockResolvedValueOnce(null);
    expect((await a.inject({ method: "GET", url: "/calendars/public/t" })).statusCode).toBe(404);
    expect(m.buildCal).not.toHaveBeenCalled();
    m.resolveCal.mockResolvedValueOnce({ id: "l" });
    m.buildCal.mockResolvedValueOnce(null);
    const bad = await a.inject({ method: "GET", url: "/calendars/public/t?from=x&to=y" });
    expect(bad.statusCode).toBe(400);
    expect(bad.headers["cache-control"]).toBe("no-store");
  });
});
