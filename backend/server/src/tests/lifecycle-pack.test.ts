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
  paymentFailedAt: null,
  postsTotal: 0,
  hasApiKey: false,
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

  it("asks after a cancel that still stands (churn email off)", () => {
    vi.stubEnv("CHURN_EMAIL", "off");
    const cancelled = { tier: "creator", hasPaid: true, cancelAtPeriodEnd: true, cancelledAt: ago(0.1) };
    expect(due(user(cancelled), monday)).toBe("cancel");
    expect(due(user({ ...cancelled, cancelAtPeriodEnd: false }), monday)).toBeNull();
    expect(due(user({ ...cancelled, cancelledAt: monday }), monday)).toBeNull();
    expect(due(user({ ...cancelled, hasPaid: false }), monday)).toBeNull();
    vi.unstubAllEnvs();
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

describe("due: new emails", () => {
  it("nudges at 7 of 10 free posts, once", () => {
    expect(due(user({ freePostsUsed: 7 }), monday)).toBe("nearLimit");
    expect(due(user({ freePostsUsed: 6 }), monday)).toBeNull();
    expect(due(user({ freePostsUsed: 7, sent: { nearLimit: "x" } }), monday)).toBeNull();
    expect(due(user({ freePostsUsed: 7, tier: "creator" }), monday)).toBeNull();
  });

  it("mentions MCP to activated users without an API key, days 5-7", () => {
    const a = { createdAt: ago(6), postsTotal: 2, accounts: 2 };
    expect(due(user(a), monday)).toBe("mcp");
    expect(due(user({ ...a, hasApiKey: true }), monday)).toBeNull();
    expect(due(user({ ...a, accounts: 1 }), monday)).toBeNull();
    expect(due(user({ ...a, postsTotal: 0 }), monday)).toBeNull();
    expect(due(user({ ...a, createdAt: ago(8) }), monday)).toBeNull();
  });

  it("asks for a new card after a failed payment, once per failure", () => {
    const failedAt = new Date(monday.getTime() - 3_600_000);
    const day = failedAt.toISOString().slice(0, 10);
    expect(due(user({ hasPaid: true, paymentFailedAt: failedAt }), monday)).toBe(`pastDue:${day}`);
    expect(due(user({ hasPaid: true, paymentFailedAt: failedAt, sent: { [`pastDue:${day}`]: "x" } }), monday)).toBeNull();
    expect(due(user({ hasPaid: true, paymentFailedAt: monday }), monday)).toBeNull();
    expect(due(user({ hasPaid: true, paymentFailedAt: failedAt, tier: "creator" }), monday)).toBeNull();
    expect(due(user({ hasPaid: true, paymentFailedAt: failedAt, automationEmails: false }), monday)).toBeNull();
    const { subject, html } = buildPackEmail(`pastDue:${day}`, { name: "A", freePostsUsed: 0, published7d: 0, scheduled7d: 0 });
    expect(subject).toContain("payment");
    expect(html).toContain("/dashboard/settings/billing");
  });

  it("sends at most one pack email per user per day (past due excepted)", () => {
    const recent = { limit: new Date(monday.getTime() - 3_600_000).toISOString() };
    expect(due(user({ published7d: 2, sent: recent }), monday)).toBeNull();
    expect(due(user({ published7d: 2, sent: { limit: ago(2).toISOString() } }), monday)).toBe("weekly:2027-02-01");
  });
});

it("quotes the price on the pricing page", () => {
  const page = readFileSync(new URL("../../../../frontend/src/lib/plan-pricing.ts", import.meta.url), "utf8");
  expect(page).toContain(`creator: ${Number(CREATOR_MONTHLY_PRICE.slice(1))}`);
  const { html } = buildPackEmail("limit", { name: "A B", freePostsUsed: 10, published7d: 0, scheduled7d: 0 });
  expect(html).toContain(CREATOR_MONTHLY_PRICE);
  expect(html).toContain("Don't want these?");
});

it("does nothing unless LIFECYCLE_EMAILS is on", async () => {
  vi.stubEnv("LIFECYCLE_EMAILS", "true");
  // The mocked db has no methods, so touching it would throw.
  await expect(runLifecyclePack(monday)).resolves.toEqual({ sent: 0, failed: 0 });
  vi.unstubAllEnvs();
});
