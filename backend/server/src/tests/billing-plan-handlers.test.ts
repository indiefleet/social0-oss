/**
 * The billing handlers that change what a paying customer is charged: change
 * plan, preview, cancel and cancel-pending-change. Each test checks what Dodo is
 * told and what is written locally.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => {
  process.env.DODO_PAYMENTS_API_KEY = "key";
  process.env.DODO_PAYMENTS_STARTER_PRODUCT_ID = "prod_starter";
  process.env.DODO_PAYMENTS_CREATOR_PRODUCT_ID = "prod_creator";
  process.env.DODO_PAYMENTS_CREATOR_YEARLY_PRODUCT_ID = "prod_creator_year";
  process.env.DODO_PAYMENTS_AGENCY_PRODUCT_ID = "prod_agency";
  process.env.DODO_PAYMENTS_AGENCY_EXTRA_ACCOUNT_ADDON_ID = "adn_extra";
  delete process.env.DODO_PAYMENTS_AGENCY_EXTRA_ACCOUNT_YEARLY_ADDON_ID;
  return {
    session: vi.fn(),
    rate: vi.fn(),
    row: vi.fn(),
    writes: [] as Record<string, unknown>[],
    inserts: [] as Record<string, unknown>[],
    openSubs: vi.fn(),
    forceCancel: vi.fn(),
    setSubscription: vi.fn(),
    saveMarker: vi.fn(),
    clearMarker: vi.fn(),
    reschedule: vi.fn(),
    extras: vi.fn(),
    dodo: {
      retrieve: vi.fn(),
      update: vi.fn(),
      changePlan: vi.fn(),
      cancelChangePlan: vi.fn(),
      previewChangePlan: vi.fn(),
    },
  };
});

vi.mock("dodopayments", () => ({
  default: class {
    subscriptions = m.dodo;
  },
}));
vi.mock("../lib/auth.js", () => ({ auth: { api: { getSession: m.session } } }));
vi.mock("../lib/http/request-cookies.js", () => ({ headers: async () => new Headers() }));
vi.mock("../lib/http/http.js", () => ({
  RouteResponse: {
    json: (body: unknown, init?: { status?: number }) => ({ body, status: init?.status ?? 200 }),
  },
}));
vi.mock("../lib/env.js", () => ({
  env: { DODO_PAYMENTS_API_KEY: "key", DODO_PAYMENTS_ENVIRONMENT: "test_mode" },
}));
vi.mock("../lib/ratelimit.js", () => ({ checkoutLimiter: null, enforceRateLimit: m.rate }));
vi.mock("../db/index.js", () => ({
  db: {
    query: { userSettings: { findFirst: m.row } },
    update: () => ({
      set: (v: Record<string, unknown>) => ({ where: async () => void m.writes.push(v) }),
    }),
    insert: () => ({ values: async (v: Record<string, unknown>) => void m.inserts.push(v) }),
  },
}));
vi.mock("../lib/billing-guards.js", () => ({ listOpenDodoSubscriptions: m.openSubs }));
vi.mock("../lib/billing-zombie-utils.js", () => ({ forceCancelDodoSubscription: m.forceCancel }));
vi.mock("../lib/subscription.js", () => ({ setSubscription: m.setSubscription }));
vi.mock("../lib/billing-after-upgrade.js", () => ({
  saveAfterUpgradeMarker: m.saveMarker,
  clearAfterUpgradeMarker: m.clearMarker,
  rescheduleDroppedChange: m.reschedule,
}));
vi.mock("../lib/extra-accounts.js", () => ({
  agencyExtraAccountsForUser: m.extras,
  extraAccountAddons: (plan: string, n: number) =>
    plan === "agency" && n > 0 ? [{ addon_id: "adn_extra", quantity: n }] : [],
}));

import { changePlan } from "../handlers/billing/change-plan.js";
import { previewPlanChange } from "../handlers/billing/preview-plan-change.js";
import { cancelSubscription } from "../handlers/billing/cancel.js";
import { cancelDowngrade } from "../handlers/billing/cancel-downgrade.js";

type Res = { status: number; body: Record<string, unknown> };
const req = (body: unknown) =>
  new Request("http://x.test", { method: "POST", body: JSON.stringify(body) });
const change = async (body: unknown) => (await changePlan(req(body))) as unknown as Res;
const preview = async (body: unknown) => (await previewPlanChange(req(body))) as unknown as Res;
const cancel = async (body: unknown) => (await cancelSubscription(req(body))) as unknown as Res;
const dropPending = async () => (await cancelDowngrade()) as unknown as Res;

const settings = (over: Record<string, unknown> = {}) => ({
  subscriptionId: "sub_1",
  customerId: "cus_1",
  subscriptionTier: "creator",
  subscriptionCancelAtPeriodEnd: false,
  ...over,
});
const active = (over: Record<string, unknown> = {}) => ({
  status: "active",
  product_id: "prod_creator",
  previous_billing_date: "2026-11-01",
  ...over,
});

beforeEach(() => {
  vi.clearAllMocks();
  m.writes.length = 0;
  m.inserts.length = 0;
  m.session.mockResolvedValue({ user: { id: "u1", email: "a@example.com" } });
  m.rate.mockResolvedValue({ allowed: true });
  m.row.mockResolvedValue(settings());
  m.openSubs.mockResolvedValue([]);
  m.forceCancel.mockResolvedValue({ ok: true });
  m.extras.mockResolvedValue(0);
  m.clearMarker.mockResolvedValue(undefined);
  m.saveMarker.mockResolvedValue(undefined);
  m.reschedule.mockResolvedValue(undefined);
  m.dodo.retrieve.mockResolvedValue(active());
  m.dodo.changePlan.mockResolvedValue({});
  m.dodo.update.mockResolvedValue({});
  m.dodo.cancelChangePlan.mockResolvedValue({});
});

describe("every billing handler", () => {
  const all = [
    () => change({ plan: "agency" }),
    () => preview({ plan: "agency" }),
    () => cancel({ reason: "x" }),
    () => dropPending(),
  ];

  it("refuses a signed-out caller", async () => {
    m.session.mockResolvedValue(null);
    for (const call of all) expect((await call()).status).toBe(401);
    expect(m.row).not.toHaveBeenCalled();
  });

  it("stops at the rate limit before touching Dodo", async () => {
    m.rate.mockResolvedValue({ allowed: false, status: 429, error: "slow down" });
    for (const call of all) expect((await call()).status).toBe(429);
    for (const fn of Object.values(m.dodo)) expect(fn).not.toHaveBeenCalled();
  });
});

describe("changePlan", () => {
  it("upgrades now with prevent_change and does not unlock the plan itself", async () => {
    const res = await change({ plan: "agency" });
    expect(res.body).toMatchObject({ success: true, applied: false, pending: true });
    expect(m.dodo.changePlan).toHaveBeenCalledWith("sub_1", {
      product_id: "prod_agency",
      quantity: 1,
      addons: [],
      proration_billing_mode: "prorated_immediately",
      effective_at: "immediately",
      on_payment_failure: "prevent_change",
    });
    expect(m.writes.every((w) => !("subscriptionTier" in w))).toBe(true);
    expect(m.saveMarker).not.toHaveBeenCalled();
  });

  it("bills the extra accounts counted on the server, not a number from the client", async () => {
    m.extras.mockResolvedValue(3);
    await change({ plan: "agency", extraAccounts: 0 });
    expect(m.dodo.changePlan.mock.calls[0]![1].addons).toEqual([
      { addon_id: "adn_extra", quantity: 3 },
    ]);
  });

  it("refuses extra accounts on an interval with no add-on configured", async () => {
    m.extras.mockResolvedValue(3);
    process.env.DODO_PAYMENTS_AGENCY_YEARLY_PRODUCT_ID = "prod_agency_year";
    const res = await change({ plan: "agency", interval: "yearly" });
    delete process.env.DODO_PAYMENTS_AGENCY_YEARLY_PRODUCT_ID;
    expect(res.status).toBe(503);
    expect(m.dodo.changePlan).not.toHaveBeenCalled();
  });

  it("will not sell a retired plan", async () => {
    const res = await change({ plan: "starter" });
    expect(res.body.code).toBe("plan_not_offered");
    expect(m.dodo.changePlan).not.toHaveBeenCalled();
  });

  it("will not downgrade immediately", async () => {
    m.row.mockResolvedValue(settings({ subscriptionTier: "agency" }));
    const res = await change({ plan: "creator" });
    expect(res.status).toBe(400);
    expect(m.dodo.changePlan).not.toHaveBeenCalled();
  });

  it("schedules a downgrade for renewal without charging, keeping the reason", async () => {
    m.row.mockResolvedValue(
      settings({ subscriptionTier: "agency", subscriptionCancelAtPeriodEnd: true }),
    );
    m.dodo.retrieve.mockResolvedValue(active({ product_id: "prod_agency" }));
    const res = await change({ plan: "creator", scheduleAtPeriodEnd: true, reason: " too big " });
    expect(res.body).toMatchObject({ scheduled: true, direction: "downgrade" });
    expect(m.dodo.update).toHaveBeenCalledWith("sub_1", { cancel_at_next_billing_date: false });
    expect(m.dodo.changePlan.mock.calls[0]![1]).toMatchObject({
      product_id: "prod_creator",
      proration_billing_mode: "do_not_bill",
      effective_at: "next_billing_date",
    });
    expect(m.writes).toContainEqual({
      pendingPlanTier: "creator",
      subscriptionCancelAtPeriodEnd: false,
      downgradeReason: "too big",
    });
  });

  it("sends a trial user to checkout instead of upgrading", async () => {
    m.dodo.retrieve.mockResolvedValue(active({ previous_billing_date: null }));
    const res = await change({ plan: "agency" });
    expect(res.status).toBe(402);
    expect(res.body.requireCheckout).toBe(true);
    expect(m.dodo.changePlan).not.toHaveBeenCalled();
  });

  it.each([
    ["on_hold", 409],
    ["cancelled", 404],
  ])("refuses a %s subscription", async (status, code) => {
    m.dodo.retrieve.mockResolvedValue(active({ status }));
    expect((await change({ plan: "agency" })).status).toBe(code);
    expect(m.dodo.changePlan).not.toHaveBeenCalled();
  });

  it("says so when already on that product", async () => {
    m.row.mockResolvedValue(settings({ subscriptionTier: "agency" }));
    m.dodo.retrieve.mockResolvedValue(active({ product_id: "prod_agency" }));
    const res = await change({ plan: "agency" });
    expect(res.body.code).toBe("use_extra_accounts");
    expect(m.dodo.changePlan).not.toHaveBeenCalled();
  });

  it("cancels rival subscriptions but never the current one", async () => {
    m.openSubs.mockResolvedValue([
      { subscriptionId: "sub_1", status: "active" },
      { subscriptionId: "sub_stuck", status: "on_hold" },
    ]);
    await change({ plan: "agency" });
    expect(m.forceCancel.mock.calls).toEqual([["sub_stuck"]]);
  });

  it("refuses a second subscription when the row has none", async () => {
    m.row.mockResolvedValue(settings({ subscriptionId: null }));
    m.openSubs.mockResolvedValue([{ subscriptionId: "s", status: "on_hold" }]);
    const res = await change({ plan: "agency" });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe("use_portal");
  });

  it("remembers a pending cancellation before charging, and lifts nothing yet", async () => {
    m.row.mockResolvedValue(settings({ subscriptionCancelAtPeriodEnd: true }));
    await change({ plan: "agency" });
    expect(m.saveMarker).toHaveBeenCalledWith(
      "sub_1",
      expect.objectContaining({ undoCancel: true, targetProductId: "prod_agency" }),
    );
    expect(m.saveMarker.mock.invocationCallOrder[0]).toBeLessThan(
      m.dodo.changePlan.mock.invocationCallOrder[0]!,
    );
    expect(m.dodo.update).not.toHaveBeenCalled();
  });

  it("does not charge when that memory cannot be saved", async () => {
    m.row.mockResolvedValue(settings({ subscriptionCancelAtPeriodEnd: true }));
    m.saveMarker.mockRejectedValue(new Error("redis down"));
    expect((await change({ plan: "agency" })).status).toBe(503);
    expect(m.dodo.changePlan).not.toHaveBeenCalled();
    expect(m.dodo.cancelChangePlan).not.toHaveBeenCalled();
  });

  it("puts the scheduled change back when the card is declined", async () => {
    m.dodo.retrieve.mockResolvedValue(
      active({ scheduled_change: { product_id: "prod_starter", quantity: 1 } }),
    );
    m.dodo.changePlan.mockRejectedValue(new Error("payment_declined"));
    const res = await change({ plan: "agency" });
    expect(res.status).toBe(402);
    expect(m.reschedule).toHaveBeenCalledWith(expect.anything(), "sub_1", {
      productId: "prod_starter",
      quantity: 1,
    });
    expect(m.clearMarker).toHaveBeenCalledWith("sub_1");
    // The database still holds the pending plan.
    expect(m.writes.some((w) => "pendingPlanTier" in w)).toBe(false);
  });

  it.each([
    ["409 PendingPlanChangeExists", 409],
    ["socket hang up at 10.0.0.1", 500],
  ])("maps the Dodo error %s without leaking it", async (message, code) => {
    m.dodo.changePlan.mockRejectedValue(new Error(message));
    const res = await change({ plan: "agency" });
    expect(res.status).toBe(code);
    expect(String(res.body.error)).not.toContain("10.0.0.1");
  });
});

describe("previewPlanChange", () => {
  it("quotes the target product with the counted extra accounts", async () => {
    m.extras.mockResolvedValue(2);
    m.dodo.previewChangePlan.mockResolvedValue({ immediate_charge: { a: 1 }, new_plan: { b: 2 } });
    const res = await preview({ plan: "agency" });
    expect(res.body).toEqual({ immediateCharge: { a: 1 }, newPlan: { b: 2 } });
    expect(m.dodo.previewChangePlan.mock.calls[0]![1]).toMatchObject({
      product_id: "prod_agency",
      addons: [{ addon_id: "adn_extra", quantity: 2 }],
    });
  });

  it("sends a free user to checkout and hides Dodo's error text", async () => {
    m.row.mockResolvedValueOnce(settings({ subscriptionId: null }));
    expect((await preview({ plan: "agency" })).status).toBe(404);
    m.dodo.previewChangePlan.mockRejectedValue(new Error("secret internals"));
    const res = await preview({ plan: "agency" });
    expect(res.status).toBe(502);
    expect(String(res.body.error)).not.toContain("secret");
  });
});

describe("cancelSubscription", () => {
  it("needs a reason", async () => {
    expect((await cancel({ reason: "  " })).status).toBe(400);
    expect(m.dodo.update).not.toHaveBeenCalled();
  });

  it("cancels at period end, keeping access, and records why", async () => {
    const res = await cancel({ reason: "price", saveOffer: "switch_creator" });
    expect(res.body).toEqual({ success: true, scheduled: true });
    expect(m.inserts).toContainEqual({
      userId: "u1",
      subscriptionId: "sub_1",
      reason: "price",
      saveOffer: "switch_creator",
    });
    expect(m.dodo.update).toHaveBeenCalledWith("sub_1", { cancel_at_next_billing_date: true });
    expect(m.writes[0]).toMatchObject({ subscriptionCancelAtPeriodEnd: true, pendingPlanTier: null });
    expect(m.setSubscription).not.toHaveBeenCalled();
    expect(m.clearMarker).toHaveBeenCalledWith("sub_1");
  });

  it("drops a junk save-offer value", async () => {
    await cancel({ reason: "price", saveOffer: "<script>" });
    expect(m.inserts[0]!.saveOffer).toBeNull();
  });

  it("ends a never-billed trial at once", async () => {
    m.dodo.retrieve.mockResolvedValue({ trial_period_days: 7, previous_billing_date: null });
    const res = await cancel({ reason: "no" });
    expect(res.body.immediate).toBe(true);
    expect(m.dodo.update).toHaveBeenCalledWith("sub_1", { status: "cancelled" });
    expect(m.setSubscription).toHaveBeenCalledWith("u1", expect.objectContaining({ tier: "free" }));
  });

  it("reports failure, and writes no local cancellation, when Dodo refuses", async () => {
    m.dodo.update.mockRejectedValue(new Error("boom"));
    expect((await cancel({ reason: "no" })).status).toBe(502);
    expect(m.writes).toEqual([]);
  });

  it("404s with no subscription", async () => {
    m.row.mockResolvedValue(settings({ subscriptionId: null }));
    expect((await cancel({ reason: "no" })).status).toBe(404);
  });
});

describe("cancelDowngrade", () => {
  it("drops the pending change and rival subscriptions only", async () => {
    m.openSubs.mockResolvedValue([{ subscriptionId: "sub_1" }, { subscriptionId: "sub_2" }]);
    const res = await dropPending();
    expect(res.body).toMatchObject({ cancelledPendingChange: true, cancelledRivals: 1 });
    expect(m.forceCancel.mock.calls).toEqual([["sub_2"]]);
    expect(m.writes).toEqual([{ pendingPlanTier: null, downgradeReason: null }]);
    expect(m.dodo.update).not.toHaveBeenCalled();
  });

  it("still clears locally when Dodo has nothing pending", async () => {
    m.dodo.cancelChangePlan.mockRejectedValue(new Error("404 not found"));
    m.forceCancel.mockResolvedValue({ ok: false });
    m.openSubs.mockResolvedValue([{ subscriptionId: "sub_2" }]);
    const res = await dropPending();
    expect(res.body).toMatchObject({ cancelledPendingChange: false, cancelledRivals: 0 });
    expect(m.writes).toHaveLength(1);
  });
});
