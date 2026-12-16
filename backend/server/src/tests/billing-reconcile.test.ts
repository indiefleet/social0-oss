import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Renewal webhooks that never arrive: the daily reconcile re-reads Dodo, and a
 * plan that already lapsed to free comes back when the renewal was charged.
 */

const DAY = 86_400_000;
const { state, mocks } = vi.hoisted(() => ({
  state: { row: {} as Record<string, unknown> },
  mocks: { write: vi.fn(), paid: vi.fn() },
}));

vi.mock("../lib/env.js", () => ({
  env: { DODO_PAYMENTS_API_KEY: "dodo_test", DODO_PAYMENTS_ENVIRONMENT: "test_mode" },
}));
vi.mock("dodopayments", () => ({
  default: class {
    subscriptions = {
      retrieve: async () => ({
        subscription_id: "sub_A",
        product_id: "prod_creator",
        status: "active",
        next_billing_date: new Date(Date.now() + 26 * DAY).toISOString(),
        metadata: { userId: "user_1" },
        customer: { customer_id: "cus_1", email: "" },
      }),
    };
  },
}));
vi.mock("@social0/shared", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@social0/shared")>()),
  getTierFromProductId: () => "creator",
}));
vi.mock("../db/index.js", () => ({
  db: {
    query: {
      user: { findFirst: async () => ({ id: "user_1" }) },
      userSettings: {
        findMany: async () => [{ ...state.row }],
        findFirst: async () => ({ ...state.row }),
      },
    },
  },
}));
vi.mock("../lib/subscription.js", () => ({
  setSubscription: vi.fn(),
  setSubscriptionIfCanonical: mocks.write,
}));
vi.mock("../lib/billing-guards.js", () => ({
  findRecentPaidUpgradePayment: mocks.paid,
  hasTrialBeenClaimed: vi.fn(),
  listOpenDodoSubscriptions: vi.fn().mockResolvedValue([]),
  recordTrialClaim: vi.fn(),
}));
vi.mock("../lib/plan-limits.js", () => ({
  syncConnectedAccountsToLimit: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("../lib/pending-checkout.js", () => ({
  clearPendingCheckout: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("../lib/billing-refunds.js", () => ({ refundLatestSubscriptionCharge: vi.fn() }));

const { reconcileLapsedSubscriptions } = await import("../handlers/webhooks/dodo.js");

describe("billing reconcile", () => {
  const missedBillingDate = new Date(Date.now() - 4 * DAY);

  beforeEach(() => {
    vi.clearAllMocks();
    state.row = {
      userId: "user_1",
      subscriptionId: "sub_A",
      subscriptionTier: "free", // lapsed lazily, webhook never came
      subscriptionExpiresAt: missedBillingDate,
      subscriptionUpdatedAt: new Date(Date.now() - DAY),
    };
    mocks.write.mockImplementation(async (_u, _e, data) => {
      state.row = { ...state.row, subscriptionTier: data.tier, subscriptionExpiresAt: data.expiresAt };
      return true;
    });
  });

  it("restores the plan, proving payment from the missed billing date", async () => {
    mocks.paid.mockResolvedValue({ payment_id: "pay_1", status: "succeeded" });
    expect(await reconcileLapsedSubscriptions()).toEqual({ checked: 1, changed: 1, failed: 0 });
    expect(mocks.paid).toHaveBeenCalledWith("sub_A", missedBillingDate);
    expect(state.row.subscriptionTier).toBe("creator");
  });

  it("grants nothing when the renewal was never charged", async () => {
    mocks.paid.mockResolvedValue(null);
    expect(await reconcileLapsedSubscriptions()).toEqual({ checked: 1, changed: 0, failed: 0 });
    expect(mocks.write).not.toHaveBeenCalled();
  });
});
