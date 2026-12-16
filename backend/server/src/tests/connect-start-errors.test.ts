import { beforeEach, describe, expect, it, vi } from "vitest";

const { getRouteSession, generateAuthLink } = vi.hoisted(() => ({
  getRouteSession: vi.fn(),
  generateAuthLink: vi.fn(),
}));

vi.mock("../lib/session.js", () => ({ getRouteSession }));
vi.mock("../lib/http/http.js", () => ({
  RouteResponse: { redirect: (url: string) => Response.redirect(url), json: Response.json },
}));
vi.mock("../db/index.js", () => ({ db: {} }));
vi.mock("../lib/env.js", () => ({
  env: { TWITTER_CONSUMER_KEY: "k", TWITTER_CONSUMER_SECRET: "s" },
}));
vi.mock("../lib/app-url.js", () => ({
  appUrlForPath: (path: string) => `https://social0.test${path}`,
  getConnectCallbackBaseUrl: () => "https://api.social0.test",
}));
vi.mock("../lib/ratelimit.js", () => ({
  oauthLimiter: {},
  enforceRateLimit: vi.fn(async () => ({ allowed: true })),
}));
vi.mock("../lib/workspace/session.js", () => ({
  requireWorkspacePermissionForUser: vi.fn(async () => ({
    ok: true,
    ctx: { resourceUserId: "u1", workspaceId: "w1" },
  })),
}));
vi.mock("twitter-api-v2", () => ({
  TwitterApi: class {
    generateAuthLink = generateAuthLink;
  },
}));

import { platformStart } from "../connect/platform-start.js";

const start = () =>
  platformStart(
    { parsedUrl: new URL("https://api.social0.test/api/connect/twitter_x") } as never,
    { params: Promise.resolve({ platform: "twitter_x" }) },
  ) as Promise<Response>;

describe("connect start is a browser navigation, so failures redirect to the app", () => {
  beforeEach(() => vi.clearAllMocks());

  it("sends a signed-out visitor to sign in", async () => {
    getRouteSession.mockResolvedValue(null);
    const res = await start();
    expect(res.headers.get("location")).toBe(
      "https://social0.test/auth?callbackUrl=%2Fdashboard%2Fconnections",
    );
  });

  it("returns to Accounts with a message when X refuses the request token", async () => {
    getRouteSession.mockResolvedValue({ user: { id: "u1" } });
    generateAuthLink.mockRejectedValue(new Error("Request failed with code 503"));
    const res = await start();
    const location = new URL(res.headers.get("location")!);
    expect(location.pathname).toBe("/dashboard/connections");
    expect(location.searchParams.get("error")).toMatch(/X did not start sign-in/);
  });
});
