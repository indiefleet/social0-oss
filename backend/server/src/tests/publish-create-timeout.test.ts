/**
 * A timeout on a call that creates the post is ambiguous (the platform may
 * have made it), so it must end as INTERRUPTED_PUBLISH_ERROR (no automatic
 * claim re-sends it) and not as a plain transient failure a Retry would send
 * again.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { INTERRUPTED_PUBLISH_ERROR } from "@social0/shared";

const { mockDb, mockDecrypt, mockRearm, mockGetToken, mockMedia } = vi.hoisted(() => ({
  mockDb: { select: vi.fn(), update: vi.fn(), insert: vi.fn() },
  mockDecrypt: vi.fn(),
  mockRearm: vi.fn(),
  mockGetToken: vi.fn(),
  mockMedia: vi.fn(),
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
vi.mock("../lib/twitter-oauth1.js", () => ({ twitterOAuthHeader: () => ({}) }));
vi.mock("../lib/publish-platforms/index.js", () => ({ publishToPlatform: vi.fn() }));
vi.mock("../lib/publish-platforms/media.js", () => ({
  getMediaWithUrlsAndThumbnail: mockMedia,
  fetchMediaBytes: vi.fn(),
  getMediaByteSize: vi.fn(),
  bufferedMediaTooLargeError: vi.fn(),
}));
vi.mock("@/lib/validation", () => import("../lib/validation.js"));
vi.mock("@/lib/publish-validation", () => import("../lib/publish-validation.js"));
vi.mock("@/lib/publish-log", () => ({
  publishLog: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

import { executePublish } from "../publish/execute-publish.js";
import { fetchCreate } from "../lib/publish-platforms/helpers.js";
import { publishToPinterest } from "../lib/publish-platforms/pinterest.js";
import { partialThreadError } from "../lib/publish-platforms/thread-progress.js";
import { createTwitterTweetFetch } from "../lib/twitter-tweet-fetch.js";
import { classifyPublicationError } from "../lib/publication-error-kind.js";

const timeout = () => new DOMException("The operation timed out.", "TimeoutError");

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

afterEach(() => vi.unstubAllGlobals());

describe("fetchCreate", () => {
  it("turns a timeout into the interrupted marker", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(timeout()));
    await expect(fetchCreate("https://x.test", { method: "POST" })).rejects.toThrow(
      INTERRUPTED_PUBLISH_ERROR,
    );
  });

  it("aborts a hung call after the timeout", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        (_u: string, init: RequestInit) =>
          new Promise((_res, rej) =>
            init.signal!.addEventListener("abort", () => rej(init.signal!.reason)),
          ),
      ),
    );
    await expect(fetchCreate("https://x.test", { method: "POST" }, 10)).rejects.toThrow(
      INTERRUPTED_PUBLISH_ERROR,
    );
  });

  it("leaves other errors and responses alone", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("boom")));
    await expect(fetchCreate("https://x.test", {})).rejects.toThrow("boom");
    const res = { ok: true };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(res));
    await expect(fetchCreate("https://x.test", {})).resolves.toBe(res);
  });
});

describe("create calls end as interrupted", () => {
  it("X: createTwitterTweetFetch", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(timeout()));
    await expect(
      createTwitterTweetFetch({ text: "hi" }, "t", "s"),
    ).rejects.toThrow(INTERRUPTED_PUBLISH_ERROR);
  });

  it("Pinterest: POST /pins", async () => {
    mockMedia.mockResolvedValue([
      { url: "https://media.test/a.jpg", mimeType: "image/jpeg", thumbnailUrl: null },
    ]);
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(timeout()));
    await expect(
      publishToPinterest(
        {
          publicationId: "p",
          connectedAccountId: "a",
          platform: "pinterest",
          platformUserId: "u",
          platformUsername: "n",
          platformMetadata: { boardId: "b1" },
        },
        { id: "post", finalContent: "hello", mediaIds: ["m1"], metadata: null } as never,
        "tok",
      ),
    ).rejects.toThrow(INTERRUPTED_PUBLISH_ERROR);
  });

  it("a thread keeps the marker exact, with no 'Retry continues' suffix", () => {
    expect(partialThreadError(INTERRUPTED_PUBLISH_ERROR, 2, 3)).toBe(INTERRUPTED_PUBLISH_ERROR);
    expect(classifyPublicationError({ error: partialThreadError(INTERRUPTED_PUBLISH_ERROR, 2, 3) })).toBe(
      "interrupted",
    );
  });
});

describe("LinkedIn ugcPosts timeout through executePublish", () => {
  const POST_ID = "66666666-6666-4666-8666-666666666666";
  const PUB_ID = "pub-li";
  const written: Array<{ status?: string; lastError?: string }> = [];

  beforeEach(() => {
    vi.resetAllMocks();
    written.length = 0;
    mockDecrypt.mockReturnValue("tok");
    mockRearm.mockResolvedValue(undefined);
    mockGetToken.mockResolvedValue("li-token");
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
      set: (values: { status?: string; lastError?: string }) => ({
        where: () => ({
          returning: async () => {
            written.push(values);
            return values.status === "publishing" || values.status === "failed"
              ? [{ id: PUB_ID }]
              : [];
          },
          then: (res: (v: unknown) => unknown) => {
            written.push(values);
            return res(undefined);
          },
        }),
      }),
    }));
  });

  it("writes the interrupted marker, never a plain failure", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(timeout()));
    await executePublish(POST_ID, "user_1", PUB_ID);

    const failed = written.filter((w) => w.status === "failed");
    expect(failed.length).toBeGreaterThan(0);
    expect(failed.every((w) => w.lastError === INTERRUPTED_PUBLISH_ERROR)).toBe(true);
  });
});
