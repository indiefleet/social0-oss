import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ tier: "free", full: new Set<string>(), seen: [] as string[] }));

vi.mock("../lib/subscription.js", () => ({
  getSubscriptionForUser: vi.fn(async () => ({ tier: h.tier })),
}));
vi.mock("../lib/ratelimit.js", () => ({
  isRateLimitingEnabled: () => true,
  isRateLimitingRequired: () => true,
  slidingWindowLimiter: (_tokens: number, _window: string, prefix: string) => prefix,
  enforceRateLimit: vi.fn(async (prefix: string) => {
    h.seen.push(prefix);
    return { allowed: !h.full.has(prefix) };
  }),
}));

import { takeUploadBytes, takeXWrite } from "../lib/spend-caps.js";

beforeEach(() => {
  h.tier = "free";
  h.full.clear();
  h.seen.length = 0;
});

describe("spend caps", () => {
  it("stops a free user at their own cap without using the shared ones", async () => {
    h.full.add("rl:spend:x_free_user");
    expect(await takeXWrite("u")).toMatch(/Daily limit/);
    expect(h.seen).toEqual(["rl:spend:x_free_user"]);
  });

  it("holds everyone to the global cap", async () => {
    h.tier = "agency";
    expect(await takeXWrite("u")).toBeNull();
    h.full.add("rl:spend:x_all");
    expect(await takeXWrite("u")).toMatch(/Daily limit/);
  });

  it("caps upload storage for free plans only", async () => {
    h.full.add("rl:spend:upload_free_all");
    expect(await takeUploadBytes("u", 5_000_000)).toMatch(/free plan/);
    h.tier = "creator";
    expect(await takeUploadBytes("u", 5_000_000)).toBeNull();
  });
});
