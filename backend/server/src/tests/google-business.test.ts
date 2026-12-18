import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** Google Business Profile: post building, publishing and the connect token handling. */

const h = vi.hoisted(() => ({
  getOrderedMediaWithUrls: vi.fn(),
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Google API JSON
  inserted: [] as Array<Record<string, any>>,
  allowed: 10,
}));

vi.mock("@/lib/publish-log", () => ({
  publishLog: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));
vi.mock("../lib/publish-platforms/media.js", () => ({ getOrderedMediaWithUrls: h.getOrderedMediaWithUrls }));
vi.mock("../db/index.js", () => ({
  db: {
    insert: () => ({ values: async (v: Record<string, unknown>) => void h.inserted.push(v) }),
    query: { connectedAccounts: { findFirst: async () => undefined } },
  },
}));
vi.mock("../lib/session.js", () => ({ getRouteSession: async () => ({ user: { id: "user-1" } }) }));
vi.mock("../lib/workspace/session.js", () => ({
  requireWorkspacePermissionForUser: async () => ({
    ok: true,
    ctx: { resourceUserId: "user-1", workspaceId: null },
  }),
}));
vi.mock("../lib/ratelimit.js", () => ({
  oauthLimiter: {},
  enforceRateLimit: async () => ({ allowed: true }),
}));
vi.mock("../lib/oauth-callback-session.js", () => ({ assertOAuthCallbackSession: vi.fn() }));
vi.mock("../lib/oauth-connect-binding.js", () => ({
  redirectWithOAuthConnectBinding: (url: string) => ({ url }),
}));
vi.mock("../lib/redirect.js", () => ({
  safeRedirect: (url: string) => ({ url }),
  rethrowRouteRedirect: () => {},
}));
vi.mock("../lib/app-url.js", () => ({
  appUrlForPath: (p: string) => `http://app.test${p}`,
  getConnectCallbackBaseUrl: () => "http://api.test",
}));
vi.mock("../lib/plan-limits.js", () => ({
  checkAccountLimits: async () => ({ allowed: h.inserted.length < h.allowed }),
  syncConnectedAccountsToLimit: async () => {},
}));
vi.mock("../lib/extra-accounts.js", () => ({ queueAgencyExtraAccountsSync: vi.fn() }));

import { decryptToken, INTERRUPTED_PUBLISH_ERROR } from "@social0/shared";
import { runWithRequestContext } from "../lib/request-context.js";
import { googleBusinessCallback, googleBusinessStart } from "../connect/google-business.js";
import { localPostFields, parseGoogleBusinessOptions } from "../lib/google-business/options.js";
import { publishToGoogleBusiness } from "../lib/publish-platforms/google-business.js";
import type { Post, Pub } from "../lib/publish-platforms/types.js";

const fetchMock = vi.fn();
const bodies = () => fetchMock.mock.calls.map(([, init]) => JSON.parse(init.body as string));

beforeEach(() => {
  h.inserted.length = 0;
  h.allowed = 10;
  h.getOrderedMediaWithUrls.mockReset().mockResolvedValue([]);
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const pub: Pub = {
  publicationId: "pub-1",
  connectedAccountId: "acct-1",
  platform: "google_business",
  platformUserId: "accounts/1/locations/2",
  platformUsername: "My shop",
  platformMetadata: null,
};
const post = (p: Partial<Post> = {}): Post => ({ id: "p1", finalContent: "Open late", mediaIds: null, ...p });
const event = { topicType: "EVENT" as const, title: "Sale", startDate: "2027-01-02", endDate: "2027-01-03" };

describe("local post fields", () => {
  it("is a standard post by default, with the chosen button", () => {
    expect(localPostFields()).toEqual({ topicType: "STANDARD" });
    expect(localPostFields({ actionType: "BOOK", url: "https://a.example/x" }).callToAction).toEqual({
      actionType: "BOOK",
      url: "https://a.example/x",
    });
    expect(localPostFields({ actionType: "CALL", url: "https://a.example" }).callToAction).toEqual({ actionType: "CALL" });
  });

  it("fills in all-day times for events and puts coupon details on offers", () => {
    expect(localPostFields(event).event).toEqual({
      title: "Sale",
      schedule: {
        startDate: { year: 2027, month: 1, day: 2 },
        startTime: { hours: 0, minutes: 0 },
        endDate: { year: 2027, month: 1, day: 3 },
        endTime: { hours: 23, minutes: 59 },
      },
    });
    const offer = localPostFields({ ...event, topicType: "OFFER", couponCode: "TEN", actionType: "SHOP" });
    expect(offer.offer).toEqual({ couponCode: "TEN" });
    expect(offer.callToAction).toBeUndefined();
  });

  it("says what is missing or wrong", () => {
    expect(() => localPostFields({ topicType: "EVENT" })).toThrow("title");
    expect(() => localPostFields({ ...event, endDate: undefined })).toThrow("start and end date");
    expect(() => localPostFields({ ...event, endDate: "2027-01-01" })).toThrow("ends before");
    expect(() => localPostFields({ actionType: "SHOP" })).toThrow("link");
    expect(() => localPostFields({ actionType: "SHOP", url: "javascript:alert(1)" })).toThrow("web address");
  });

  it("reads /v1 spellings and drops unknown values", () => {
    expect(parseGoogleBusinessOptions({ topic_type: "event", action_type: "learn_more", start_date: "2027-01-02" }))
      .toEqual({ topicType: "EVENT", actionType: "LEARN_MORE", startDate: "2027-01-02" });
    expect(parseGoogleBusinessOptions({ topicType: "ALERT" })).toBeUndefined();
  });
});

describe("publishToGoogleBusiness", () => {
  const ok = () => Response.json({ name: "accounts/1/locations/2/localPosts/3", searchUrl: "https://g.co/p", state: "PROCESSING" });

  it("creates a post on the location with the photo by URL", async () => {
    h.getOrderedMediaWithUrls.mockResolvedValue([{ id: "i", url: "https://media.test/a.jpg", mimeType: "image/jpeg" }]);
    fetchMock.mockImplementation(async () => ok());
    const result = await publishToGoogleBusiness(pub, post({ mediaIds: ["i"] }), "tok");
    expect(result).toMatchObject({ status: "published", platformPostUrl: "https://g.co/p" });
    expect(fetchMock.mock.calls[0]![0]).toBe("https://mybusiness.googleapis.com/v4/accounts/1/locations/2/localPosts");
    expect(bodies()[0]).toEqual({
      topicType: "STANDARD",
      summary: "Open late",
      media: [{ mediaFormat: "PHOTO", sourceUrl: "https://media.test/a.jpg" }],
    });
  });

  it("refuses video without calling Google", async () => {
    h.getOrderedMediaWithUrls.mockResolvedValue([{ id: "v", url: "https://media.test/a.mp4", mimeType: "video/mp4" }]);
    const result = await publishToGoogleBusiness(pub, post({ mediaIds: ["v"] }), "tok");
    expect(result.status).toBe("failed");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("never re-sends when the answer is lost", async () => {
    fetchMock.mockRejectedValueOnce(new Error("socket hang up"));
    expect((await publishToGoogleBusiness(pub, post(), "tok")).lastError).toBe(INTERRUPTED_PUBLISH_ERROR);
    fetchMock.mockResolvedValueOnce(new Response("", { status: 503 }));
    expect((await publishToGoogleBusiness(pub, post(), "tok")).lastError).toBe(INTERRUPTED_PUBLISH_ERROR);
  });

  it("passes Google's own error and rejections through", async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ error: { message: "Location is not verified" } }, { status: 403 }));
    expect((await publishToGoogleBusiness(pub, post(), "tok")).lastError).toBe("Location is not verified");
    fetchMock.mockResolvedValueOnce(Response.json({ name: "n", state: "REJECTED" }));
    expect((await publishToGoogleBusiness(pub, post(), "tok")).status).toBe("failed");
  });
});

describe("connect", () => {
  const start = () =>
    runWithRequestContext({ req: {}, reply: {} } as never, async () =>
      googleBusinessStart({ parsedUrl: new URL("http://api.test/api/connect/google_business") } as never),
    ) as Promise<{ url?: string }>;
  const enable = () => {
    vi.stubEnv("GOOGLE_BUSINESS_ENABLED", "true");
    vi.stubEnv("GOOGLE_BUSINESS_CLIENT_ID", "cid");
    vi.stubEnv("GOOGLE_BUSINESS_CLIENT_SECRET", "secret");
  };
  const google = (url: string) => {
    if (url.includes("oauth2.googleapis.com/token")) {
      return Response.json({
        access_token: "access",
        refresh_token: "refresh",
        expires_in: 3600,
        scope: "https://www.googleapis.com/auth/business.manage",
      });
    }
    if (url.includes("accountmanagement")) return Response.json({ accounts: [{ name: "accounts/1" }] });
    return Response.json({ locations: [{ name: "locations/2", title: "North" }, { name: "locations/3", title: "South" }] });
  };

  it("is off unless the flag is set", async () => {
    await start();
    const done = await googleBusinessCallback({ url: "http://api.test/cb?code=c&state=s" } as never);
    expect((done as { url: string }).url).toContain("error=oauth_failed");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("connects each location with encrypted tokens, up to the plan limit", async () => {
    enable();
    h.allowed = 1;
    const authorize = new URL((await start()).url!);
    expect(authorize.searchParams.get("access_type")).toBe("offline");
    fetchMock.mockImplementation(async (url: string) => google(url));
    const state = encodeURIComponent(authorize.searchParams.get("state")!);
    const done = await googleBusinessCallback({ url: `http://api.test/cb?code=c&state=${state}` } as never);
    expect((done as { url: string }).url).toBe("/dashboard/connections?connected=google_business");
    expect(h.inserted).toHaveLength(1);
    const row = h.inserted[0]!;
    expect(row).toMatchObject({ platformUserId: "accounts/1/locations/2", platformUsername: "North" });
    expect(row.encryptedAccessToken).not.toContain("access");
    expect(decryptToken(row.encryptedAccessToken, row.id)).toBe("access");
    expect(decryptToken(row.encryptedRefreshToken, row.id)).toBe("refresh");
  });

  const finish = async (overrides: Record<string, () => Response> = {}) => {
    enable();
    const state = new URL((await start()).url!).searchParams.get("state")!;
    fetchMock.mockImplementation(async (url: string) => {
      const hit = Object.entries(overrides).find(([part]) => url.includes(part));
      return hit ? hit[1]() : google(url);
    });
    const done = await googleBusinessCallback({
      url: `http://api.test/cb?code=c&state=${encodeURIComponent(state)}`,
    } as never);
    return decodeURIComponent((done as { url: string }).url);
  };

  it("refuses when the business permission was unticked or no refresh token came back", async () => {
    for (const token of [
      { access_token: "a", refresh_token: "r", scope: "email" },
      { access_token: "a", scope: "https://www.googleapis.com/auth/business.manage" },
    ]) {
      expect(await finish({ "/token": () => Response.json(token) })).toContain("Allow Social0");
    }
    expect(h.inserted).toHaveLength(0);
  });

  it("says when the account has no locations, or the plan has no room", async () => {
    expect(await finish({ accountmanagement: () => Response.json({}) })).toContain("No Business Profile locations");
    h.allowed = 0;
    expect(await finish()).toContain("error=limit_reached");
    expect(h.inserted).toHaveLength(0);
  });

  it("saves nothing when Google's API is not approved yet", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const url = await finish({
      accountmanagement: () => Response.json({ error: { message: "quota 0" } }, { status: 429 }),
    });
    expect(url).toContain("error=oauth_failed");
    expect(h.inserted).toHaveLength(0);
  });

  it("rejects an expired state", async () => {
    enable();
    const state = new URL((await start()).url!).searchParams.get("state")!;
    vi.useFakeTimers({ now: Date.now() + 11 * 60_000 });
    const done = await googleBusinessCallback({
      url: `http://api.test/cb?code=c&state=${encodeURIComponent(state)}`,
    } as never);
    vi.useRealTimers();
    expect((done as { url: string }).url).toContain("error=verifier_expired");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
