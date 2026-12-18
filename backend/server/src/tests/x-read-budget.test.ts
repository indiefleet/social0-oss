import { beforeEach, describe, expect, it, vi } from "vitest";

const { charge } = vi.hoisted(() => ({ charge: vi.fn() }));
vi.mock("@social0/shared/lib/x-spend", () => ({
  chargeXSpend: (...a: unknown[]) => charge(...a),
  refundXSpend: async () => undefined,
}));
vi.mock("../db/index.js", () => ({
  db: { select: () => ({ from: () => ({ where: () => ({ limit: async () => [{ userId: "owner" }] }) }) }) },
}));
vi.mock("../lib/subscription.js", () => ({ getSubscriptionForUser: async () => ({ tier: "creator" }) }));
vi.mock("../lib/redis.js", () => ({ redis: null }));
vi.mock("../lib/ratelimit.js", () => ({
  slidingWindowLimiter: () => ({}),
  enforceRateLimit: async () => ({ allowed: true }),
}));

const { withPlatformReadCache, PlatformApiCooldownError } = await import("../lib/platform-api-cache.js");

beforeEach(() => charge.mockReset());

describe("X reads are booked on the owner's X budget", () => {
  it("charges one read to the account owner before calling X", async () => {
    charge.mockResolvedValue({ ok: true, microUsd: 5000 });
    const fetch = vi.fn(async () => ({ n: 1 }));
    await withPlatformReadCache({ platform: "twitter_x", accountId: "acct-budget-1", kind: "analytics", suffix: "a", fetch });
    expect(charge).toHaveBeenCalledWith({ userId: "owner", tier: "creator", kind: "read" });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("does not call X when the budget refuses, and serves the stale copy when there is one", async () => {
    charge.mockResolvedValueOnce({ ok: true, microUsd: 5000 });
    await withPlatformReadCache({ platform: "twitter_x", accountId: "acct-budget-2", kind: "analytics", suffix: "a", fetch: async () => ({ n: 1 }) });

    charge.mockResolvedValue({ ok: false, reason: "user_budget", message: "no" });
    const fetch = vi.fn(async () => ({ n: 2 }));
    const stale = await withPlatformReadCache({
      platform: "twitter_x", accountId: "acct-budget-2", kind: "analytics", suffix: "a", fetch,
      fresh: true, softFreshMinAgeMs: 0,
    });
    expect(fetch).not.toHaveBeenCalled();
    expect(stale).toMatchObject({ data: { n: 1 }, rateLimited: true });

    await expect(
      withPlatformReadCache({ platform: "twitter_x", accountId: "acct-budget-3", kind: "analytics", suffix: "a", fetch }),
    ).rejects.toBeInstanceOf(PlatformApiCooldownError);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("does not charge other platforms", async () => {
    await withPlatformReadCache({ platform: "bluesky", accountId: "acct-bsky", kind: "analytics", suffix: "a", fetch: async () => ({ n: 1 }) });
    expect(charge).not.toHaveBeenCalled();
  });
});
