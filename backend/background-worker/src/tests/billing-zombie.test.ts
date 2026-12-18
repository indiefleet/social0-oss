/**
 * The daily sweep that cancels unpaid Dodo subscriptions, the grace rule that
 * decides which are old enough, and the plan / lease rules other crons rely on.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isStaleZombieSubscription, zombieGraceDays } from "@social0/shared/lib/billing-zombie";

const m = vi.hoisted(() => ({ list: vi.fn(), cancel: vi.fn(), client: true }));

vi.mock("@social0/shared/lib/billing-zombie", async (actual) => ({
  ...(await actual<typeof import("@social0/shared/lib/billing-zombie")>()),
  dodoClient: () => (m.client ? { subscriptions: { list: m.list } } : null),
  forceCancelDodoSubscription: m.cancel,
}));
vi.mock("../lib/redis.js", () => ({ redis: null }));

import { sweepStaleZombieSubscriptions } from "../lib/billing-zombie-cleanup.js";
import { effectiveTier } from "../lib/effective-tier.js";
import { claimCronWork } from "../lib/claim-cron-work.js";

const DAY = 86_400_000;
const ago = (days: number) => new Date(Date.now() - days * DAY).toISOString();
const sub = (over: Record<string, unknown>) => ({
  subscription_id: "s",
  status: "on_hold",
  created_at: ago(100),
  previous_billing_date: ago(40),
  next_billing_date: ago(1),
  ...over,
});
/** Dodo returns the same subs for every query of their status. */
function dodoHas(...subs: ReturnType<typeof sub>[]) {
  m.list.mockImplementation(async function* (q: { status: string }) {
    yield* subs.filter((s) => s.status === q.status);
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  m.client = true;
  m.cancel.mockResolvedValue({ ok: true });
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  delete process.env.DODO_ZOMBIE_SUBSCRIPTION_GRACE_DAYS;
});

describe("grace period", () => {
  it("counts a payer's grace from the missed renewal, not from signup", () => {
    expect(isStaleZombieSubscription(sub({ next_billing_date: ago(14) }))).toBe(false);
    expect(isStaleZombieSubscription(sub({ next_billing_date: ago(16) }))).toBe(true);
  });
  it("counts from creation for a sub that never paid", () => {
    expect(isStaleZombieSubscription(sub({ previous_billing_date: null, next_billing_date: null }))).toBe(true);
    expect(
      isStaleZombieSubscription(sub({ status: "pending", created_at: ago(2) })),
    ).toBe(false);
  });
  it("never touches a healthy or undated subscription", () => {
    expect(isStaleZombieSubscription(sub({ status: "active", next_billing_date: ago(99) }))).toBe(false);
    expect(isStaleZombieSubscription(sub({ status: "failed", created_at: "nonsense" }))).toBe(false);
  });
  it.each(["0", "-1", "abc"])("ignores a bad grace override %s", (v) => {
    process.env.DODO_ZOMBIE_SUBSCRIPTION_GRACE_DAYS = v;
    expect(zombieGraceDays()).toBe(15);
  });
});

describe("sweep", () => {
  it("cancels only stale unpaid subs, each once", async () => {
    dodoHas(
      sub({ subscription_id: "old", next_billing_date: ago(30) }),
      sub({ subscription_id: "fresh" }),
    );
    const res = await sweepStaleZombieSubscriptions();
    expect(m.cancel.mock.calls).toEqual([["old"]]);
    expect(res).toMatchObject({ ok: true, scanned: 1, cancelled: 1, errors: 0 });
  });
  it("force skips the grace period but not the status rule", async () => {
    dodoHas(sub({ subscription_id: "fresh" }), sub({ subscription_id: "a", status: "active" }));
    await sweepStaleZombieSubscriptions({ force: true });
    expect(m.cancel.mock.calls).toEqual([["fresh"]]);
  });
  it("retries once, then reports what still failed", async () => {
    dodoHas(sub({ subscription_id: "a" }), sub({ subscription_id: "b" }));
    m.cancel.mockImplementation(async (id: string) =>
      id === "a" ? { ok: false, message: "nope" } : { ok: true, terminal: true },
    );
    const res = await sweepStaleZombieSubscriptions({ force: true });
    expect(m.cancel.mock.calls.filter(([id]) => id === "a")).toHaveLength(2);
    expect(res).toMatchObject({ cancelled: 0, clearedTerminal: 1, cancelErrors: 1 });
    expect(res.failed).toEqual([{ subscriptionId: "a", status: "on_hold", message: "nope" }]);
  });
  it("counts list failures and does not call them success-free", async () => {
    m.list.mockImplementation(() => {
      throw new Error("Dodo down");
    });
    const res = await sweepStaleZombieSubscriptions();
    expect(res.listErrors).toBeGreaterThan(0);
    expect(m.cancel).not.toHaveBeenCalled();
  });
  it("does nothing without an API key", async () => {
    m.client = false;
    expect(await sweepStaleZombieSubscriptions()).toMatchObject({ ok: false, scanned: 0 });
  });
});

describe("effectiveTier", () => {
  const row = (tier: string | null, days: number | null, cancel = false) => ({
    subscriptionTier: tier,
    subscriptionExpiresAt: days === null ? null : new Date(Date.now() + days * DAY),
    subscriptionCancelAtPeriodEnd: cancel,
  });
  it("is free for no or unknown plan", () => {
    expect(effectiveTier(row(null, null))).toBe("free");
    expect(effectiveTier(row("platinum", 5))).toBe("free");
  });
  it("keeps a renewing plan on its billing date but ends a cancelled one", () => {
    expect(effectiveTier(row("creator", -0.1))).toBe("creator");
    expect(effectiveTier(row("creator", -0.1, true))).toBe("free");
    expect(effectiveTier(row("creator", -90))).toBe("free");
  });
});

describe("claimCronWork", () => {
  it("fails open without Redis so the cron still runs", async () => {
    expect(await claimCronWork("k")).toBe(true);
  });
});
