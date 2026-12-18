/**
 * Work deferred until an "Upgrade now" charge settles: lift the cancellation on
 * success, put the dropped scheduled change back on failure.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type DodoPayments from "dodopayments";

const m = vi.hoisted(() => ({ store: new Map<string, string>(), writes: [] as unknown[] }));

vi.mock("../lib/redis.js", () => ({
  redis: {
    set: async (k: string, v: string) => void m.store.set(k, v),
    get: async (k: string) => m.store.get(k) ?? null,
    del: async (k: string) => void m.store.delete(k),
  },
}));
vi.mock("../db/index.js", () => ({
  db: {
    update: () => ({ set: (v: unknown) => ({ where: async () => void m.writes.push(v) }) }),
  },
}));

import {
  getAfterUpgradeMarker,
  saveAfterUpgradeMarker,
  settleAfterUpgrade,
} from "../lib/billing-after-upgrade.js";

const dodo = { subscriptions: { update: vi.fn(), changePlan: vi.fn() } };
const client = dodo as unknown as DodoPayments;
const addons = [{ addon_id: "adn", quantity: 2 }];
const marker = {
  userId: "u1",
  targetProductId: "prod_agency",
  undoCancel: true,
  scheduledChange: { productId: "prod_creator", quantity: 1, addons },
  createdAt: 1,
};
const onTarget = { status: "active", product_id: "prod_agency" };
const prevented = { status: "active", product_id: "prod_old" };

beforeEach(async () => {
  vi.clearAllMocks();
  m.store.clear();
  m.writes.length = 0;
  await saveAfterUpgradeMarker("sub_1", marker);
});

describe("marker storage", () => {
  it("round-trips", async () => {
    expect(await getAfterUpgradeMarker("sub_1")).toEqual(marker);
  });
  it.each(["not json", JSON.stringify({ userId: 1 }), "null"])("ignores a corrupt value %s", async (v) => {
    m.store.set("billing:after-upgrade:sub_1", v);
    expect(await getAfterUpgradeMarker("sub_1")).toBeNull();
  });
});

describe("settleAfterUpgrade", () => {
  it("on success lifts the cancellation in Dodo and locally, once", async () => {
    await settleAfterUpgrade(client, "sub_1", onTarget, "succeeded");
    await settleAfterUpgrade(client, "sub_1", onTarget, "succeeded");
    expect(dodo.subscriptions.update).toHaveBeenCalledTimes(1);
    expect(m.writes).toEqual([
      { subscriptionCancelAtPeriodEnd: false, pendingPlanTier: null, downgradeReason: null },
    ]);
    expect(await getAfterUpgradeMarker("sub_1")).toBeNull();
  });

  it.each([prevented, { status: "on_hold", product_id: "prod_agency" }])(
    "waits when a succeeded payment is not this upgrade (%o)",
    async (sub) => {
      await settleAfterUpgrade(client, "sub_1", sub, "succeeded");
      expect(dodo.subscriptions.update).not.toHaveBeenCalled();
      expect(await getAfterUpgradeMarker("sub_1")).not.toBeNull();
    },
  );

  it("on a prevented charge re-schedules the change with its add-ons", async () => {
    await settleAfterUpgrade(client, "sub_1", prevented, "failed");
    expect(dodo.subscriptions.changePlan).toHaveBeenCalledWith("sub_1", {
      product_id: "prod_creator",
      quantity: 1,
      addons,
      proration_billing_mode: "do_not_bill",
      effective_at: "next_billing_date",
    });
    expect(dodo.subscriptions.update).not.toHaveBeenCalled();
    expect(await getAfterUpgradeMarker("sub_1")).toBeNull();
  });

  it("ignores a failed payment once the plan has moved", async () => {
    await settleAfterUpgrade(client, "sub_1", onTarget, "failed");
    expect(dodo.subscriptions.changePlan).not.toHaveBeenCalled();
  });

  it("keeps the marker when Dodo errors, so the webhook retry can finish", async () => {
    dodo.subscriptions.changePlan.mockRejectedValueOnce(new Error("503"));
    await expect(settleAfterUpgrade(client, "sub_1", prevented, "failed")).rejects.toThrow("503");
    expect(await getAfterUpgradeMarker("sub_1")).not.toBeNull();
  });
});
