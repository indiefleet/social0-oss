/**
 * X app credential routes: session cookie only, workspace permission checked,
 * mutations rate-limited, the acting user is the session's, and an unexpected
 * failure never echoes the request body (it holds the keys).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import Fastify from "fastify";

const m = vi.hoisted(() => ({
  userId: vi.fn(),
  rate: vi.fn(),
  perm: vi.fn(),
  calls: [] as { name: string; args: unknown[] }[],
  fail: null as unknown,
}));

vi.mock("../middleware/auth.js", () => ({
  requireSessionUserId: m.userId,
  unauthorized: () => ({ error: "Unauthorized" }),
}));
vi.mock("../lib/ratelimit.js", () => ({ xAppCredentialLimiter: "x-app-limiter", enforceRateLimit: m.rate }));
vi.mock("../lib/workspace/session.js", () => ({ requireWorkspacePermissionForUser: m.perm }));
vi.mock("../services/x-app-credentials.js", async (actual) => {
  const real = await actual<Record<string, unknown>>();
  const stub =
    (name: string) =>
    async (...args: unknown[]) => {
      m.calls.push({ name, args });
      if (m.fail) throw m.fail;
      return { ok: true };
    };
  return {
    XAppError: real.XAppError,
    getXAppState: stub("getXAppState"),
    createXAppCredential: stub("createXAppCredential"),
    updateXAppCredential: stub("updateXAppCredential"),
    retryXAppCredential: stub("retryXAppCredential"),
    deleteXAppCredential: stub("deleteXAppCredential"),
  };
});

import { registerXAppRoutes } from "../routes/api/x-app.js";
import { XAppError } from "../services/x-app-credentials.js";

const CRED = "8a6f2d8e-4f0b-4d8e-9d2b-0f6a1c3b5e7d";
const SECRET = "client-secret-value-0123456789abcdef";
const body = { clientId: "client-id-abcdef0123", clientSecret: SECRET, userId: "victim" };
const routes = [
  { method: "GET", url: "/x-app/credentials", perm: "view_connections", limited: false },
  { method: "POST", url: "/x-app/credentials", perm: "manage_connections", limited: true },
  { method: "PUT", url: `/x-app/credentials/${CRED}`, perm: "manage_connections", limited: true },
  { method: "POST", url: `/x-app/credentials/${CRED}/verify`, perm: "manage_connections", limited: true },
  { method: "DELETE", url: `/x-app/credentials/${CRED}`, perm: "manage_connections", limited: true },
] as const;

async function build() {
  const app = Fastify();
  await registerXAppRoutes(app);
  await app.ready();
  return app;
}
const send = (app: Awaited<ReturnType<typeof build>>, r: (typeof routes)[number], headers: Record<string, string> = {}) =>
  app.inject({ method: r.method, url: r.url, headers, ...(r.method === "GET" || r.method === "DELETE" ? {} : { payload: body }) });

beforeEach(() => {
  m.calls.length = 0;
  m.fail = null;
  m.userId.mockReset().mockResolvedValue("me");
  m.rate.mockReset().mockResolvedValue({ allowed: true });
  m.perm.mockReset().mockResolvedValue({ ok: true, ctx: { resourceUserId: "owner" } });
});

describe("X app routes", () => {
  it("401 on every route without a session, even with an API key", async () => {
    m.userId.mockResolvedValue(null);
    const app = await build();
    for (const r of routes) {
      const res = await send(app, r, { authorization: "Bearer sk_live_example" });
      expect([r.method, r.url, res.statusCode]).toEqual([r.method, r.url, 401]);
    }
    expect(m.calls).toEqual([]);
  });

  it("checks the workspace permission each route needs", async () => {
    m.perm.mockResolvedValue({ ok: false, statusCode: 403, error: "nope" });
    const app = await build();
    for (const r of routes) {
      m.perm.mockClear();
      expect((await send(app, r)).statusCode).toBe(403);
      expect(m.perm).toHaveBeenCalledWith("me", r.perm);
    }
    expect(m.calls).toEqual([]);
  });

  it("rate-limits every change, per session user", async () => {
    m.rate.mockResolvedValue({ allowed: false, status: 429, error: "slow down" });
    const app = await build();
    for (const r of routes) {
      const res = await send(app, r);
      expect([r.method, r.url, res.statusCode]).toEqual([r.method, r.url, r.limited ? 429 : 200]);
    }
    for (const call of m.rate.mock.calls) expect(call).toEqual(["x-app-limiter", "me"]);
  });

  it("acts as the session user on the workspace owner's pool, never the body's user", async () => {
    const app = await build();
    await send(app, routes[1]);
    const [actor, input] = m.calls[0]!.args as [Record<string, unknown>, unknown];
    expect(actor).toMatchObject({ actorUserId: "me", resourceUserId: "owner" });
    expect(input).toEqual(body); // the service's strict schema refuses the extra userId
    await send(app, routes[2]);
    expect(m.calls[1]!.args[1]).toBe(CRED);
  });

  it("maps expected refusals and hides unexpected failures", async () => {
    const app = await build();
    m.fail = new XAppError(403, "agency_required", "Agency plan only.");
    let res = await send(app, routes[1]);
    expect(res.statusCode).toBe(403);
    expect(res.json()).toEqual({ error: "Agency plan only.", code: "agency_required" });

    const logged: string[] = [];
    vi.spyOn(console, "error").mockImplementation((...a: unknown[]) => void logged.push(a.map(String).join(" ")));
    m.fail = new Error(`boom with ${SECRET}`);
    res = await send(app, routes[1]);
    expect(res.statusCode).toBe(500);
    expect(res.body).not.toContain(SECRET);
    expect(logged.join("\n")).not.toContain(SECRET);
  });
});
