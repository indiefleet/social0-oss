/**
 * LinkedIn: a `published` write that fails after a 2xx from `ugcPosts` must
 * not end as a retryable `failed` (Retry would post to LinkedIn twice). The
 * row stays `publishing` for the stuck sweep, like the generic path.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { mockDb, mockDecrypt, mockRearm, mockGetToken } = vi.hoisted(() => ({
  mockDb: { select: vi.fn(), update: vi.fn(), insert: vi.fn() },
  mockDecrypt: vi.fn(),
  mockRearm: vi.fn(),
  mockGetToken: vi.fn(),
}));

vi.mock("../db/index.js", () => ({ db: mockDb }));
vi.mock("@social0/shared", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@social0/shared")>()),
  decryptToken: mockDecrypt,
}));
vi.mock("../lib/post-metadata-claim.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/post-metadata-claim.js")>()),
  rearmPublishOutcomeClaims: mockRearm,
}));
vi.mock("../lib/token-refresh.js", () => ({
  REFRESHABLE_PLATFORMS: new Set<string>(),
  getValidToken: mockGetToken,
}));
vi.mock("../lib/linkedin-media.js", () => ({}));
vi.mock("../lib/twitter-media.js", () => ({}));
vi.mock("../lib/twitter-tweet-fetch.js", () => ({}));
vi.mock("../lib/publish-platforms/index.js", () => ({ publishToPlatform: vi.fn() }));
vi.mock("@/lib/validation", () => import("../lib/validation.js"));
vi.mock("@/lib/publish-validation", () => import("../lib/publish-validation.js"));
vi.mock("@/lib/publish-log", () => ({
  publishLog: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

import { executePublish } from "../publish/execute-publish.js";

function chain(result: unknown = []): unknown {
  const promise = Promise.resolve(result);
  const proxy: unknown = new Proxy(promise, {
    get(target, prop) {
      if (prop === "then" || prop === "catch" || prop === "finally") {
        return (target[prop as "then"] as (...a: unknown[]) => unknown).bind(target);
      }
      return () => proxy;
    },
  });
  return proxy;
}

const POST_ID = "55555555-5555-4555-8555-555555555555";
const PUB_ID = "pub-li";

const written: Array<{ status?: string }> = [];

function wire(failPublishedWrite: boolean) {
  mockDb.select.mockImplementation((fields: Record<string, unknown>) => {
    if ("publicationIdle" in fields) {
      return chain([
        {
          publicationId: PUB_ID,
          publicationStatus: "pending",
          platformPostUrl: null,
          connectedAccountId: "acc-1",
          platform: "linkedin",
          platformUserId: "u1",
          platformUsername: "acme",
          platformAccountType: null,
          encryptedAccessToken: "enc",
          encryptedRefreshToken: null,
          tokenExpiresAt: null,
          tokenStatus: "active",
          platformMetadata: null,
          isTwitterPremium: false,
          publicationIdle: false,
        },
      ]);
    }
    if ("finalContent" in fields) {
      return chain([
        { id: POST_ID, userId: "user_1", finalContent: "hello", status: "scheduled", mediaIds: [], metadata: null },
      ]);
    }
    return chain([]);
  });
  mockDb.update.mockImplementation(() => ({
    set: (values: { status?: string }) => ({
      where: () => {
        const run = async () => {
          written.push(values);
          if (failPublishedWrite && values.status === "published") {
            throw new Error("db blip");
          }
        };
        return {
          returning: async () => {
            await run();
            return values.status === "publishing" || values.status === "failed"
              ? [{ id: PUB_ID }]
              : [];
          },
          then: (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) =>
            run().then(res, rej),
        };
      },
    }),
  }));
}

beforeEach(() => {
  vi.resetAllMocks();
  written.length = 0;
  mockDecrypt.mockReturnValue("tok");
  mockRearm.mockResolvedValue(undefined);
  mockGetToken.mockResolvedValue("li-token");
  vi.useFakeTimers();
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({ ok: true, status: 201, json: async () => ({ id: "urn:li:share:1" }) }),
  );
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("LinkedIn published write", () => {
  it("never writes failed when the published write keeps failing after a 2xx", async () => {
    wire(true);
    const p = executePublish(POST_ID, "user_1", PUB_ID);
    await vi.runAllTimersAsync();
    await p;

    expect(fetch).toHaveBeenCalledTimes(1);
    expect(written.filter((w) => w.status === "published")).toHaveLength(3);
    expect(written.some((w) => w.status === "failed")).toBe(false);
  });

  it("still writes published on the happy path", async () => {
    wire(false);
    const p = executePublish(POST_ID, "user_1", PUB_ID);
    await vi.runAllTimersAsync();
    const r = await p;
    expect(r.results[0]?.status).toBe("published");
  });
});
