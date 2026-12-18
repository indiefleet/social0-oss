import { beforeEach, describe, expect, it, vi } from "vitest";

/** Mastodon: instance input, limits, publishing and the connect token handling. */

const h = vi.hoisted(() => ({
  publicAddressFetch: vi.fn(),
  getOrderedMediaWithUrls: vi.fn(),
  fetchMediaBytes: vi.fn(),
  prepareImageForPlatform: vi.fn(),
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- instance JSON varies by server software
  rows: { inserted: [] as Array<Record<string, unknown>>, verification: null as any },
}));

vi.mock("../lib/public-address-fetch.js", () => ({ publicAddressFetch: h.publicAddressFetch }));
vi.mock("@/lib/publish-log", () => ({
  publishLog: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));
vi.mock("../lib/publish-platforms/media.js", () => ({
  fetchMediaBytes: h.fetchMediaBytes,
  getOrderedMediaWithUrls: h.getOrderedMediaWithUrls,
  prepareImageForPlatform: h.prepareImageForPlatform,
}));
vi.mock("../db/index.js", () => ({
  db: {
    insert: () => ({
      values: async (v: Record<string, unknown>) => {
        if (v.identifier) h.rows.verification = v;
        else h.rows.inserted.push(v);
      },
    }),
    delete: () => ({
      where: () => ({
        returning: async () => {
          const row = h.rows.verification;
          h.rows.verification = null;
          return row ? [row] : [];
        },
      }),
    }),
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
  checkAccountLimits: async () => ({ allowed: true }),
  syncConnectedAccountsToLimit: async () => {},
}));
vi.mock("../lib/extra-accounts.js", () => ({ queueAgencyExtraAccountsSync: vi.fn() }));
vi.mock("../lib/mirror-profile-image.js", () => ({
  mirrorProfileImageToR2: async (u: string | null) => u,
  resolveProfileImageUrl: (u: string | null) => u,
}));

import { decryptToken, INTERRUPTED_PUBLISH_ERROR, truncateCaptionForPlatform } from "@social0/shared";
import { runWithRequestContext } from "../lib/request-context.js";
import { mastodonCallback, mastodonStart } from "../connect/mastodon.js";
import { fetchInstanceLimits, mastodonLength, normalizeInstance } from "../lib/mastodon/client.js";
import { parseMastodonAccountOptions } from "../lib/mastodon/options.js";
import { publishToMastodon } from "../lib/publish-platforms/mastodon.js";
import type { Post, Pub } from "../lib/publish-platforms/types.js";

type Call = { url: string; method: string; headers: Record<string, string>; body?: unknown };
let calls: Call[];
let routes: Record<string, () => Response | Promise<Response>>;

beforeEach(() => {
  calls = [];
  h.rows.inserted = [];
  h.rows.verification = null;
  routes = {
    "/api/v2/instance": () =>
      Response.json({ configuration: { statuses: { max_characters: 20, max_media_attachments: 4 } } }),
    "/api/v2/media": () => Response.json({ id: "m1" }),
    "/api/v1/statuses": () => Response.json({ id: "s1", url: "https://fosstodon.org/@me/s1" }),
  };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- instance JSON varies by server software
  h.publicAddressFetch.mockReset().mockImplementation(async (url: string, init: any) => {
    calls.push({ url, method: init.method, headers: init.headers, body: init.body });
    const route = routes[new URL(url).pathname];
    return route ? route() : new Response("{}", { status: 404 });
  });
  h.getOrderedMediaWithUrls.mockReset().mockResolvedValue([]);
  h.fetchMediaBytes.mockReset().mockResolvedValue(new ArrayBuffer(4));
  h.prepareImageForPlatform
    .mockReset()
    .mockResolvedValue({ buffer: Buffer.from("img"), contentType: "image/jpeg" });
});

const pub: Pub = {
  publicationId: "pub-1",
  connectedAccountId: "acct-1",
  platform: "mastodon",
  platformUserId: "fosstodon.org:1",
  platformUsername: "me@fosstodon.org",
  platformMetadata: { instance: "fosstodon.org" },
};
const post = (p: Partial<Post> = {}): Post => ({ id: "p1", finalContent: "hello", mediaIds: null, ...p });
const statusBody = () => JSON.parse(calls.find((c) => c.url.endsWith("/api/v1/statuses"))!.body as string);
const image = { id: "i", url: "https://media.test/a.jpg", mimeType: "image/jpeg" };
const video = { id: "v", url: "https://media.test/a.mp4", mimeType: "video/mp4" };

describe("instance input", () => {
  it("accepts a host, a profile URL or a full handle", () => {
    for (const v of ["mastodon.social", "https://Mastodon.Social/@a", "@a@mastodon.social"]) {
      expect(normalizeInstance(v)).toBe("mastodon.social");
    }
  });

  it("refuses private, bare and ported hosts", () => {
    for (const v of ["localhost", "127.0.0.1", "10.0.0.5", "[::1]", "intranet", "a.example:8080", "u:p@a.social", "ftp://a.social", ""]) {
      expect(normalizeInstance(v)).toBeNull();
    }
  });
});

describe("limits and options", () => {
  it("counts links as 23, mentions without their domain, plus the warning", () => {
    expect(mastodonLength("a https://example.com/a/very/long/path")).toBe(25);
    expect(mastodonLength("@bob@example.social hi")).toBe("@bob hi".length);
    expect(mastodonLength("hi", "cw")).toBe(4);
  });

  it("reads /v1 and composer spellings and drops unknown values", () => {
    expect(parseMastodonAccountOptions({ visibility: "Unlisted", content_warning: " spoilers ", alt_texts: ["a"] }))
      .toEqual({ visibility: "unlisted", contentWarning: "spoilers", altTexts: ["a"] });
    expect(parseMastodonAccountOptions({ visibility: "everyone" })).toBeUndefined();
  });

  it("is never trimmed before the publisher checks the instance limit", () => {
    const long = "x".repeat(70_000);
    expect(truncateCaptionForPlatform(long, "mastodon")).toBe(long);
  });
});

describe("publishToMastodon", () => {
  it("posts text with visibility, warning and an idempotency key", async () => {
    const result = await publishToMastodon(pub, post(), "tok", { visibility: "private", contentWarning: "cw" });
    expect(result).toMatchObject({ status: "published", platformPostId: "s1" });
    expect(statusBody()).toEqual({ status: "hello", spoiler_text: "cw", sensitive: true, visibility: "private" });
    const create = calls.find((c) => c.url.endsWith("/api/v1/statuses"))!;
    expect(create.headers).toMatchObject({ "idempotency-key": "pub-1", authorization: "Bearer tok" });
  });

  it("enforces the instance's own character limit before uploading", async () => {
    const result = await publishToMastodon(pub, post({ finalContent: "x".repeat(21), mediaIds: ["i"] }), "tok");
    expect(result.status).toBe("failed");
    expect(result.lastError).toContain("allows 20 characters");
    expect(calls).toHaveLength(1);
  });

  it("uploads images with their alt text and waits for processing", async () => {
    h.getOrderedMediaWithUrls.mockResolvedValue([image]);
    let polls = 0;
    routes["/api/v2/media"] = () => Response.json({ id: "m1" }, { status: 202 });
    routes["/api/v1/media/m1"] = () => new Response("{}", { status: ++polls > 0 ? 200 : 206 });
    const result = await publishToMastodon(pub, post({ mediaIds: ["i"] }), "tok", { altTexts: ["a cat"] });
    expect(result.status).toBe("published");
    const upload = calls.find((c) => c.url.endsWith("/api/v2/media"))!;
    expect(Buffer.from(upload.body as Uint8Array).toString()).toContain("a cat");
    expect(statusBody().media_ids).toEqual(["m1"]);
  });

  it("fails instead of posting without media the instance rejected", async () => {
    h.getOrderedMediaWithUrls.mockResolvedValue([image]);
    routes["/api/v2/media"] = () => Response.json({ error: "File type not supported" }, { status: 422 });
    const result = await publishToMastodon(pub, post({ mediaIds: ["i"] }), "tok");
    expect(result.lastError).toContain("File type not supported");
    expect(calls.some((c) => c.url.endsWith("/api/v1/statuses"))).toBe(false);
  });

  it("refuses a video mixed with images, and threads", async () => {
    h.getOrderedMediaWithUrls.mockResolvedValue([image, video]);
    expect((await publishToMastodon(pub, post({ mediaIds: ["i", "v"] }), "tok")).status).toBe("failed");
    expect((await publishToMastodon(pub, post({ metadata: { contentType: "threads" } }), "tok")).status).toBe("failed");
  });

  it("marks a timed-out create as interrupted so nothing re-sends it", async () => {
    routes["/api/v1/statuses"] = () => {
      throw Object.assign(new Error("aborted"), { name: "AbortError" });
    };
    const result = await publishToMastodon(pub, post(), "tok");
    expect(result.lastError).toBe(INTERRUPTED_PUBLISH_ERROR);
  });
});

describe("connect", () => {
  it("keeps the app secret server-side and stores the token encrypted", async () => {
    routes["/api/v1/apps"] = () => Response.json({ client_id: "cid", client_secret: "app-secret" });
    const started = (await mastodonStart({
      parsedUrl: new URL("http://api.test/api/connect/mastodon?instance=fosstodon.org"),
    } as never)) as unknown as { url: string };
    const authorize = new URL(started.url);
    expect(authorize.origin).toBe("https://fosstodon.org");
    expect(started.url).not.toContain("app-secret");
    expect(String(h.rows.verification.value)).not.toContain("app-secret");

    routes["/oauth/token"] = () => Response.json({ access_token: "user-token" });
    routes["/api/v1/accounts/verify_credentials"] = () => Response.json({ id: "7", username: "me" });
    const state = encodeURIComponent(authorize.searchParams.get("state")!);
    const done = (await mastodonCallback({
      url: `http://api.test/api/connect/mastodon/callback?code=abc&state=${state}`,
    } as never)) as unknown as { url: string };

    expect(done.url).toBe("/dashboard/connections?connected=mastodon");
    const row = h.rows.inserted[0]!;
    expect(row).toMatchObject({
      platform: "mastodon",
      platformUserId: "fosstodon.org:7",
      platformUsername: "me@fosstodon.org",
      platformMetadata: { instance: "fosstodon.org", maxCharacters: 20 },
    });
    expect(row.encryptedAccessToken).not.toContain("user-token");
    expect(decryptToken(row.encryptedAccessToken as string, row.id as string)).toBe("user-token");
  });

  it("refuses a private instance without calling it", async () => {
    await runWithRequestContext({ req: {}, reply: {} } as never, async () =>
      mastodonStart({ parsedUrl: new URL("http://api.test/api/connect/mastodon?instance=127.0.0.1") } as never),
    );
    expect(calls).toHaveLength(0);
    expect(h.rows.verification).toBeNull();
  });
});

describe("connect refusals", () => {
  const start = async () => {
    routes["/api/v1/apps"] = () => Response.json({ client_id: "cid", client_secret: "app-secret" });
    const started = (await mastodonStart({
      parsedUrl: new URL("http://api.test/api/connect/mastodon?instance=fosstodon.org"),
    } as never)) as unknown as { url: string };
    routes["/oauth/token"] = () => Response.json({ access_token: "user-token" });
    routes["/api/v1/accounts/verify_credentials"] = () => Response.json({ id: "7", username: "me" });
    return new URL(started.url).searchParams.get("state")!;
  };
  const callback = async (query: string) =>
    (
      (await mastodonCallback({ url: `http://api.test/cb?${query}` } as never)) as unknown as { url: string }
    ).url;

  it("rejects a denied, incomplete or tampered callback without a token exchange", async () => {
    const state = await start();
    const bad = `x${state.slice(1)}`;
    expect(await callback("error=access_denied")).toContain("error=oauth_failed");
    expect(await callback("code=abc")).toContain("error=invalid_callback");
    expect(await callback(`code=abc&state=${encodeURIComponent(bad)}`)).toContain("error=invalid_state");
    expect(calls.some((c) => c.url.includes("/oauth/token"))).toBe(false);
    expect(h.rows.inserted).toHaveLength(0);
  });

  it("uses a state only once", async () => {
    const query = `code=abc&state=${encodeURIComponent(await start())}`;
    await callback(query);
    expect(await callback(query)).toContain("error=verifier_expired");
    expect(h.rows.inserted).toHaveLength(1);
  });

  it("saves nothing when the instance refuses the code", async () => {
    const state = await start();
    routes["/oauth/token"] = () => Response.json({ error: "invalid_grant" }, { status: 400 });
    expect(await callback(`code=abc&state=${encodeURIComponent(state)}`)).toContain("error=oauth_failed");
    expect(h.rows.inserted).toHaveLength(0);
  });
});

describe("fetchInstanceLimits", () => {
  it("falls back to the v1 API and fork field names", async () => {
    delete routes["/api/v2/instance"];
    routes["/api/v1/instance"] = () => Response.json({ max_toot_chars: 5000 });
    expect(await fetchInstanceLimits("pleroma.test")).toMatchObject({
      maxCharacters: 5000,
      maxMedia: 4,
      urlLength: 23,
      videoSizeLimit: null,
    });
  });

  it("fails rather than guess when the instance is down", async () => {
    routes["/api/v2/instance"] = () => Response.json({ error: "maintenance" }, { status: 503 });
    await expect(fetchInstanceLimits("fosstodon.org")).rejects.toThrow("maintenance");
  });
});
