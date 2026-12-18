import { afterEach, describe, expect, it, vi } from "vitest";
import {
  X_COST_USD,
  X_MONTHLY_BUDGET_USD,
  chargeXSpend,
  refundXSpend,
  type XSpendKind,
  type XSpendStore,
} from "@social0/shared/lib/x-spend";

/** In-memory twin of the database store: same cap rule, same scopes. */
function memStore(over: { throws?: boolean } = {}) {
  const m = new Map<string, number>();
  const trips: string[] = [];
  const store: XSpendStore = {
    async bump(scope, add, cap) {
      if (over.throws) throw new Error("db down");
      if (add > cap) return false;
      const next = (m.get(scope) ?? 0) + add;
      if (m.has(scope) && next > cap) return false;
      m.set(scope, next);
      return true;
    },
    async unbump(scope, sub) {
      m.set(scope, Math.max((m.get(scope) ?? 0) - sub, 0));
    },
    async trip(day) {
      trips.push(day);
    },
  };
  return { store, m, trips };
}

const run = async (tier: string, kind: XSpendKind, n: number, store: XSpendStore, userId = "u1") => {
  let ok = 0;
  for (let i = 0; i < n; i++) {
    if ((await chargeXSpend({ userId, tier, kind, store })).ok) ok++;
  }
  return ok;
};

afterEach(() => vi.unstubAllEnvs());

describe("X budgets", () => {
  it("keeps every plan's budget under what it pays (yearly counted at price / 12)", () => {
    const pays = { free: 0, creator: 290 / 12, agency: 590 / 12, starter: 99 / 12, growth: 199 / 12, pro: 349 / 12, max: 599 / 12 };
    for (const [tier, paid] of Object.entries(pays)) {
      const budget = X_MONTHLY_BUDGET_USD[tier as keyof typeof X_MONTHLY_BUDGET_USD];
      expect(budget, tier).toBeLessThanOrEqual(Math.max(paid * 0.75, tier === "free" ? 1 : 0));
    }
  });

  it("leaves room for the whole link cap (50 / 150 link posts) on Creator and Agency", () => {
    expect(50 * X_COST_USD.linkPost).toBeLessThan(X_MONTHLY_BUDGET_USD.creator);
    expect(150 * X_COST_USD.linkPost).toBeLessThan(X_MONTHLY_BUDGET_USD.agency);
  });

  it("stops a script posting plain X posts at the plan budget", async () => {
    vi.stubEnv("X_DAILY_BUDGET_USD", "0"); // the global ceiling has its own tests below
    const { store } = memStore();
    expect(await run("free", "post", 1000, store, "free-user")).toBe(66); // $1 / $0.015
    expect(await run("starter", "post", 1000, store, "starter-user")).toBe(333);
    expect(await run("creator", "post", 1001, store, "creator-user")).toBe(1000);
  });

  it("counts link posts, plain posts and reads on one budget", async () => {
    const { store } = memStore();
    expect(await run("creator", "linkPost", 50, store)).toBe(50); // $10
    expect(await run("creator", "read", 1000, store)).toBe(1000); // $5 more = $15
    expect((await chargeXSpend({ userId: "u1", tier: "creator", kind: "post", store })).ok).toBe(false);
  });

  it("budgets are per user and per month", async () => {
    const { store } = memStore();
    await run("free", "linkPost", 5, store, "a");
    expect((await chargeXSpend({ userId: "a", tier: "free", kind: "linkPost", store })).ok).toBe(false);
    expect((await chargeXSpend({ userId: "b", tier: "free", kind: "linkPost", store })).ok).toBe(true);
    const nextMonth = new Date(Date.now() + 40 * 86_400_000);
    expect((await chargeXSpend({ userId: "a", tier: "free", kind: "post", store, now: nextMonth })).ok).toBe(true);
  });

  it("refuses with a message that names no dollars", async () => {
    const { store } = memStore();
    await run("free", "linkPost", 5, store);
    const r = await chargeXSpend({ userId: "u1", tier: "free", kind: "linkPost", store });
    expect(r).toMatchObject({ ok: false, reason: "user_budget" });
    expect(r.ok ? "" : r.message).not.toMatch(/\$|\d/);
  });

  it("gives a failed call back", async () => {
    const { store } = memStore();
    await run("free", "linkPost", 5, store);
    await refundXSpend({ userId: "u1", kind: "linkPost", store });
    expect((await chargeXSpend({ userId: "u1", tier: "free", kind: "linkPost", store })).ok).toBe(true);
  });
});

describe("global daily X ceiling", () => {
  it("refuses everyone past the ceiling, marks the day once and charges no user for it", async () => {
    vi.stubEnv("X_DAILY_BUDGET_USD", "0.5");
    const { store, m, trips } = memStore();
    expect(await run("agency", "linkPost", 2, store, "a")).toBe(2); // $0.40
    const r = await chargeXSpend({ userId: "b", tier: "agency", kind: "linkPost", store });
    expect(r).toMatchObject({ ok: false, reason: "daily_ceiling" });
    expect(trips).toHaveLength(1);
    expect([...m.entries()].find(([k]) => k.startsWith("u:b:"))?.[1]).toBe(0);
    // a plain post still fits under $0.50
    expect((await chargeXSpend({ userId: "b", tier: "agency", kind: "post", store })).ok).toBe(true);
  });

  it("0 switches the ceiling off", async () => {
    vi.stubEnv("X_DAILY_BUDGET_USD", "0");
    const { store } = memStore();
    expect(await run("agency", "linkPost", 100, store)).toBe(100);
  });

  it("fails closed when the ledger errors", async () => {
    const { store } = memStore({ throws: true });
    const r = await chargeXSpend({ userId: "u1", tier: "creator", kind: "read", store });
    expect(r).toMatchObject({ ok: false, reason: "error" });
  });
});
