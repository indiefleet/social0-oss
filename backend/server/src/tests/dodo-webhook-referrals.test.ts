import { beforeEach, describe, expect, it, vi } from "vitest";

/** The Dodo webhook hands payments to the referral ledger and reverses on refund / lost chargeback. */

type SettingsRow = { subscriptionId: string | null; subscriptionTier: string };

const { store, mocks } = vi.hoisted(() => ({
  store: {
    settings: new Map<string, SettingsRow>(),
    live: new Map<string, Record<string, unknown>>(),
    payments: new Map<string, Record<string, unknown>>(),
  },
  mocks: {
    setSubscription: vi.fn(),
    forceCancel: vi.fn(),
    record: vi.fn(),
    reverse: vi.fn(),
  },
}));

vi.mock("../lib/referrals.js", () => ({
  recordReferralCommission: mocks.record,
  reverseReferralCommission: mocks.reverse,
}));
vi.mock("drizzle-orm", async (importOriginal) => {
  const actual = await importOriginal<typeof import("drizzle-orm")>();
  return {
    ...actual,
    eq: (col: { name: string }, val: unknown) => ({ col: col.name, val }),
  };
});
vi.mock("../lib/env.js", () => ({
  env: {
    DODO_PAYMENTS_WEBHOOK_SECRET: "whsec_test",
    DODO_PAYMENTS_API_KEY: "dodo_test",
    DODO_PAYMENTS_ENVIRONMENT: "test_mode",
  },
}));
vi.mock("standardwebhooks", () => ({
  Webhook: class {
    verify(body: string) {
      return JSON.parse(body);
    }
  },
}));
vi.mock("dodopayments", () => ({
  default: class {
    payments = {
      retrieve: async (id: string) => {
        const p = store.payments.get(id);
        if (!p) throw Object.assign(new Error("not found"), { status: 404 });
        return p;
      },
    };
    subscriptions = {
      retrieve: async (id: string) => {
        const sub = store.live.get(id);
        if (!sub) throw Object.assign(new Error("not found"), { status: 404 });
        return sub;
      },
    };
  },
}));
vi.mock("@social0/shared", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@social0/shared")>()),
  getTierFromProductId: (id: string) => (id === "prod_pro" ? "pro" : "free"),
  getProductId: () => null,
  getIntervalFromProductId: () => "monthly",
  PLAN_IDS: {},
  isActiveTier: (t: string | null | undefined) => !!t && t !== "free",
}));
vi.mock("../lib/http/http.js", () => ({
  RouteResponse: {
    json: (body: unknown, init?: { status?: number }) => ({
      body,
      status: init?.status ?? 200,
    }),
  },
}));
vi.mock("../lib/subscription.js", () => ({
  setSubscription: mocks.setSubscription,
}));
vi.mock("../lib/plan-limits.js", () => ({
  syncConnectedAccountsToLimit: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("../lib/webhook-idempotency.js", () => ({
  claimWebhookDelivery: vi.fn().mockResolvedValue(true),
  releaseWebhookDelivery: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("../lib/billing-guards.js", () => ({
  findRecentPaidUpgradePayment: vi.fn(),
  hasTrialBeenClaimed: vi.fn(),
  listOpenDodoSubscriptions: vi.fn().mockResolvedValue([]),
  recordTrialClaim: vi.fn(),
}));
vi.mock("../lib/pending-checkout.js", () => ({
  clearPendingCheckout: vi.fn(),
}));
vi.mock("../lib/billing-refunds.js", () => ({
  refundLatestSubscriptionCharge: vi.fn(),
}));
vi.mock("../lib/billing-after-upgrade.js", () => ({
  getAfterUpgradeMarker: vi.fn().mockResolvedValue(null),
  settleAfterUpgrade: vi.fn(),
}));
vi.mock("../lib/billing-zombie-utils.js", () => ({
  forceCancelDodoSubscription: mocks.forceCancel,
  isStaleZombieSubscription: () => false,
}));

type Where = { col: string; val: unknown };

vi.mock("../db/index.js", () => ({
  db: {
    update: () => ({ set: () => ({ where: async () => undefined }) }),
    query: {
      user: {
        findFirst: vi.fn(async ({ where }: { where: Where }) => {
          if (where.col === "id") return where.val === "user_1" ? { id: "user_1" } : undefined;
          if (where.col === "email") {
            return where.val === "buyer@example.com" ? { id: "user_1" } : undefined;
          }
          return undefined;
        }),
      },
      userSettings: {
        findFirst: vi.fn(async ({ where }: { where: Where }) => {
          for (const [userId, row] of store.settings) {
            if (where.col === "user_id" && where.val === userId) return { userId, ...row };
            if (where.col === "subscription_id" && row.subscriptionId === where.val) {
              return { userId, ...row };
            }
          }
          return undefined;
        }),
      },
    },
  },
}));

import { handleDodoWebhook } from "../handlers/webhooks/dodo.js";

let n = 0;
function deliver(type: string, data: Record<string, unknown>) {
  n += 1;
  return handleDodoWebhook(
    new Request("http://localhost/api/webhooks/dodo", {
      method: "POST",
      headers: { "webhook-id": `wh_ref_${n}`, "webhook-timestamp": "0", "webhook-signature": "v1,sig" },
      body: JSON.stringify({ type, data }),
    }),
  ) as unknown as Promise<{ status: number; body: unknown }>;
}

describe("dodo webhook → referral commissions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.record.mockResolvedValue("recorded");
    mocks.reverse.mockResolvedValue(undefined);
  });

  it("records a commission for a successful payment", async () => {
    const data = { payment_id: "pay_1", status: "succeeded", total_amount: 2900, currency: "USD" };
    const res = await deliver("payment.succeeded", data);
    expect(res.status).toBe(200);
    expect(mocks.record).toHaveBeenCalledWith(expect.objectContaining({ payment_id: "pay_1" }));
  });

  it.each(["refund.succeeded", "dispute.lost", "dispute.accepted", "dispute.expired"])(
    "reverses the commission on %s",
    async (type) => {
      store.payments.set("pay_1", { subscription_id: null });
      const res = await deliver(type, { payment_id: "pay_1", refund_id: "ref_1" });
      expect(res.status).toBe(200);
      expect(mocks.reverse).toHaveBeenCalledWith("pay_1");
      expect(mocks.record).not.toHaveBeenCalled();
    },
  );

  it("leaves commissions alone on a dispute that is only opened", async () => {
    await deliver("dispute.opened", { payment_id: "pay_1" });
    expect(mocks.reverse).not.toHaveBeenCalled();
  });

  it("fails the delivery (so Dodo retries) when the ledger write fails", async () => {
    mocks.record.mockRejectedValueOnce(new Error("db down"));
    const res = await deliver("payment.succeeded", { payment_id: "pay_2", status: "succeeded" });
    expect(res.status).toBe(500);
  });

  describe("plan end on refund / dispute", () => {
    beforeEach(() => {
      store.settings.clear();
      store.payments.clear();
      store.settings.set("user_1", { subscriptionId: "sub_1", subscriptionTier: "pro" });
      // A renewal charge: another billing email, no user id, only the subscription.
      store.payments.set("pay_r", { subscription_id: "sub_1", customer: { email: "other@example.com" } });
      mocks.forceCancel.mockResolvedValue({ ok: true });
    });

    it.each(["refund.succeeded", "dispute.lost", "dispute.accepted", "dispute.expired"])(
      "ends the plan on %s",
      async (type) => {
        const res = await deliver(type, { payment_id: "pay_r", is_partial: false });
        expect(res.status).toBe(200);
        expect(mocks.setSubscription).toHaveBeenCalledWith(
          "user_1",
          expect.objectContaining({ tier: "free", subscriptionId: null }),
        );
        expect(mocks.forceCancel).toHaveBeenCalledWith("sub_1");
      },
    );

    it.each(["dispute.opened", "dispute.won", "dispute.challenged"])(
      "keeps the plan on %s",
      async (type) => {
        await deliver(type, { payment_id: "pay_r" });
        expect(mocks.setSubscription).not.toHaveBeenCalled();
      },
    );

    it("keeps the plan on a partial refund", async () => {
      const res = await deliver("refund.succeeded", { payment_id: "pay_r", is_partial: true });
      expect(res.status).toBe(200);
      expect(mocks.setSubscription).not.toHaveBeenCalled();
    });

    it("returns 5xx for a payment Dodo does not know, so it is retried", async () => {
      const res = await deliver("refund.succeeded", { payment_id: "pay_missing" });
      expect(res.status).toBe(500);
      expect(mocks.setSubscription).not.toHaveBeenCalled();
    });

    it("does not touch the plan when the refunded subscription is not the stored one", async () => {
      store.payments.set("pay_dup", { subscription_id: "sub_dup" });
      const res = await deliver("refund.succeeded", { payment_id: "pay_dup" });
      expect(res.status).toBe(200);
      expect(mocks.setSubscription).not.toHaveBeenCalled();
      expect(mocks.forceCancel).toHaveBeenCalledWith("sub_dup");
    });
  });
});
