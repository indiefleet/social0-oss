/**
 * `/v1` posts can create a Pinterest board on the fly
 * (`platform_options.pinterest.create_board`). Pinterest v5 only knows
 * PUBLIC / PROTECTED / SECRET: "private" used to be sent as PRIVATE (Pinterest
 * rejects it, so the post failed) and "secret" fell through to PUBLIC (the
 * board the user asked to hide was created public).
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { mockGetValidToken } = vi.hoisted(() => ({ mockGetValidToken: vi.fn() }));

vi.mock("../db/index.js", () => ({ db: {} }));
vi.mock("../lib/plan-limits.js", () => ({}));
vi.mock("../lib/posts-list/posts-list-data.js", () => ({}));
vi.mock("../lib/token-refresh.js", () => ({ getValidToken: mockGetValidToken }));
vi.mock("../lib/post-lifecycle-webhooks.js", () => ({}));
vi.mock("../lib/post-account-refs.js", () => ({}));
vi.mock("../lib/post-media-refs.js", () => ({}));
vi.mock("../services/enqueue.js", () => ({}));
vi.mock("../services/publish-enqueue.js", () => ({
  PostClaimLostError: class PostClaimLostError extends Error {},
}));

import {
  createPinterestBoard,
  pinterestBoardPrivacy,
} from "../services/v1-posts.js";

describe("pinterestBoardPrivacy", () => {
  it("maps private and secret onto Pinterest's SECRET, whatever the case", () => {
    expect(pinterestBoardPrivacy("private")).toBe("SECRET");
    expect(pinterestBoardPrivacy("PRIVATE")).toBe("SECRET");
    expect(pinterestBoardPrivacy("secret")).toBe("SECRET");
    expect(pinterestBoardPrivacy(" Secret ")).toBe("SECRET");
  });

  it("keeps public and protected, and defaults to public when absent", () => {
    expect(pinterestBoardPrivacy("public")).toBe("PUBLIC");
    expect(pinterestBoardPrivacy("protected")).toBe("PROTECTED");
    expect(pinterestBoardPrivacy(undefined)).toBe("PUBLIC");
  });

  it("refuses an unknown value instead of making the board public", () => {
    expect(pinterestBoardPrivacy("hidden")).toBeNull();
    expect(pinterestBoardPrivacy("privat")).toBeNull();
  });
});

describe("createPinterestBoard", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("fetch", fetchMock);
    mockGetValidToken.mockResolvedValue("tok");
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("sends Pinterest the SECRET privacy for a private board", async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ id: "board_1" }), { status: 201 }),
    );

    const result = await createPinterestBoard({
      accountId: "acc_1",
      name: "Drafts",
      privacy: pinterestBoardPrivacy("private")!,
    });

    expect(result).toEqual({ ok: true, id: "board_1" });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.pinterest.com/v5/boards");
    expect(JSON.parse(String(init.body))).toEqual({
      name: "Drafts",
      privacy: "SECRET",
    });
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it("returns the reconnect error instead of throwing on a dead token", async () => {
    mockGetValidToken.mockRejectedValue(
      new Error("Pinterest token expired. Please reconnect your account."),
    );

    const result = await createPinterestBoard({
      accountId: "acc_1",
      name: "Drafts",
      privacy: "PUBLIC",
    });

    expect(result.ok).toBe(false);
    expect(!result.ok && result.error).toMatch(/reconnect your account/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns an error instead of throwing when Pinterest cannot be reached", async () => {
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));

    const result = await createPinterestBoard({
      accountId: "acc_1",
      name: "Drafts",
      privacy: "PUBLIC",
    });

    expect(result).toEqual({
      ok: false,
      error: "Pinterest board creation failed: fetch failed",
    });
  });

  it("passes Pinterest's own message through on a rejected create", async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ message: "Board name already in use" }), {
        status: 409,
      }),
    );

    const result = await createPinterestBoard({
      accountId: "acc_1",
      name: "Drafts",
      privacy: "PUBLIC",
    });

    expect(result).toEqual({ ok: false, error: "Board name already in use" });
  });
});
