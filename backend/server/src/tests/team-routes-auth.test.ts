/**
 * Team routes are thin: a session, a rate limit, a service call. The checks
 * that must hold on every one of them: no session means no service call, the
 * acting user is the session's (never the body's), and internals don't leak.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import Fastify from "fastify";

const m = vi.hoisted(() => ({
  userId: vi.fn(),
  rate: vi.fn(),
  calls: [] as { name: string; args: unknown[] }[],
  fail: null as unknown,
}));

vi.mock("../middleware/auth.js", () => ({
  requireSessionUserId: m.userId,
  unauthorized: () => ({ error: "Unauthorized" }),
}));
vi.mock("../lib/ratelimit.js", () => ({ rpcLimiter: null, rpcMutationLimiter: null, enforceRateLimit: m.rate }));
vi.mock("../lib/workspace/team-service.js", async (actual) => {
  const real = await actual<Record<string, unknown>>();
  return Object.fromEntries(
    Object.entries(real).map(([name, value]) => [
      name,
      name === "TeamServiceError" || typeof value !== "function"
        ? value
        : async (...args: unknown[]) => {
            m.calls.push({ name, args });
            if (m.fail) throw m.fail;
            return {};
          },
    ]),
  );
});

import { registerTeamRoutes } from "../routes/api/team.js";
import { TeamServiceError } from "../lib/workspace/team-service.js";

type Route = { method: string; url: string };

async function build() {
  const app = Fastify();
  const routes: Route[] = [];
  app.addHook("onRoute", (r) => {
    if (r.method !== "HEAD") routes.push({ method: r.method as string, url: r.url.replace(/:\w+/g, "x1") });
  });
  await registerTeamRoutes(app);
  await app.ready();
  return { app, routes };
}
const payload = { userId: "victim", email: "a@b.co", role: "member", name: "n", token: "t", workspaceId: "w", teamId: "x1" };
const send = (app: Awaited<ReturnType<typeof build>>["app"], r: Route) =>
  app.inject({ method: r.method as "POST", url: r.url, ...(r.method === "GET" ? {} : { payload }) });

beforeEach(() => {
  m.calls.length = 0;
  m.fail = null;
  m.userId.mockResolvedValue("me");
  m.rate.mockResolvedValue({ allowed: true });
});

describe("team routes", () => {
  it("401 every route without a session", async () => {
    m.userId.mockResolvedValue(null);
    const { app, routes } = await build();
    expect(routes.length).toBeGreaterThan(20);
    for (const r of routes) expect([r, (await send(app, r)).statusCode]).toEqual([r, 401]);
    expect(m.calls).toEqual([]);
  });

  it("stops at the rate limit on every route", async () => {
    m.rate.mockResolvedValue({ allowed: false, status: 429, error: "slow" });
    const { app, routes } = await build();
    for (const r of routes) expect([r, (await send(app, r)).statusCode]).toEqual([r, 429]);
    expect(m.calls).toEqual([]);
  });

  it("acts only as the session user", async () => {
    const { app, routes } = await build();
    for (const r of routes) await send(app, r);
    expect(m.calls.length).toBeGreaterThan(20);
    for (const c of m.calls) {
      expect(JSON.stringify(c.args)).toContain('"me"');
      expect(JSON.stringify(c.args)).not.toContain("victim");
    }
  });

  it("passes a service refusal through and hides anything unexpected", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { app } = await build();
    m.fail = new TeamServiceError(403, "Not your team");
    const refused = await app.inject("/team/x1");
    expect([refused.statusCode, refused.json()]).toEqual([403, { error: "Not your team" }]);
    m.fail = new Error("password authentication failed for db");
    const broke = await app.inject("/team/x1");
    expect([broke.statusCode, broke.json()]).toEqual([500, { error: "Internal server error" }]);
  });
});
