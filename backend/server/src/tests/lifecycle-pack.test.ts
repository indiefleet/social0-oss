import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { CREATOR_MONTHLY_PRICE } from "@social0/shared";

vi.mock("@/db", () => ({ db: {} }));
vi.mock("@/lib/mail", () => ({ sendEmail: vi.fn() }));

import { buildPackEmail, due, runLifecyclePack, type PackCandidate } from "@/lib/lifecycle-emails";

const monday = new Date("2027-02-01T10:00:00Z");
const ago = (days: number, now = monday) => new Date(now.getTime() - days * 86_400_000);
const user = (over: Partial<PackCandidate> = {}): PackCandidate => ({
  createdAt: ago(3),
  sent: {},
  automationEmails: true,
  tier: "free",
  hasPaid: false,
  freePostsUsed: 0,
  accounts: 1,
  published7d: 0,
  scheduled7d: 0,
  cancelledAt: null,
  cancelAtPeriodEnd: false,
  planEndedAt: null,
  ...over,
});

describe("due", () => {
  it("sends the limit email once, only to new free users", () => {
    expect(due(user({ freePostsUsed: 10 }), monday)).toBe("limit");
    expect(due(user({ accounts: 3 }), monday)).toBe("limit");
    expect(due(user({ freePostsUsed: 10, sent: { limit: "x" } }), monday)).toBeNull();
    expect(due(user({ freePostsUsed: 10, createdAt: new Date("2026-11-01") }), monday)).toBeNull();
    expect(due(user({ freePostsUsed: 10, tier: "creator" }), monday)).toBeNull();
  });

  it("asks after a cancel that still stands", () => {
    const cancelled = { tier: "creator", hasPaid: true, cancelAtPeriodEnd: true, cancelledAt: ago(0.1) };
    expect(due(user(cancelled), monday)).toBe("cancel");
    expect(due(user({ ...cancelled, cancelAtPeriodEnd: false }), monday)).toBeNull();
    expect(due(user({ ...cancelled, cancelledAt: monday }), monday)).toBeNull();
    expect(due(user({ ...cancelled, hasPaid: false }), monday)).toBeNull();
  });

  it("wins back 30 days after the plan ended", () => {
    expect(due(user({ hasPaid: true, planEndedAt: ago(31) }), monday)).toBe("winback");
    expect(due(user({ hasPaid: true, planEndedAt: ago(29) }), monday)).toBeNull();
    expect(due(user({ hasPaid: true, planEndedAt: ago(31), tier: "creator" }), monday)).toBeNull();
  });

  it("sends the weekly note on Mondays, once, after a week with posts", () => {
    expect(due(user({ published7d: 2 }), monday)).toBe("weekly:2027-02-01");
    expect(due(user({ published7d: 2, sent: { "weekly:2027-02-01": "x" } }), monday)).toBeNull();
    expect(due(user(), monday)).toBeNull();
    expect(due(user({ published7d: 2 }), ago(-1))).toBeNull();
    expect(due(user({ published7d: 2, automationEmails: false }), monday)).toBeNull();
  });
});

it("quotes the price on the pricing page", () => {
  const page = readFileSync(new URL("../../../../frontend/src/lib/plan-pricing.ts", import.meta.url), "utf8");
  expect(page).toContain(`creator: ${Number(CREATOR_MONTHLY_PRICE.slice(1))}`);
  const { html } = buildPackEmail("limit", { name: "A B", freePostsUsed: 10, published7d: 0, scheduled7d: 0 });
  expect(html).toContain(CREATOR_MONTHLY_PRICE);
  expect(html).not.toContain("Don't want these?");
});

it("does nothing unless LIFECYCLE_EMAILS is on", async () => {
  vi.stubEnv("LIFECYCLE_EMAILS", "true");
  // The mocked db has no methods, so touching it would throw.
  await expect(runLifecyclePack(monday)).resolves.toEqual({ sent: 0, failed: 0 });
  vi.unstubAllEnvs();
});
