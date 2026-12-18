import { describe, expect, it, vi } from "vitest";

vi.mock("../lib/env.js", () => ({
  env: { DODO_PAYMENTS_API_KEY: "k", DODO_PAYMENTS_ENVIRONMENT: "test_mode" },
  appBaseUrl: () => "https://social0.test",
}));
vi.mock("../db/index.js", () => ({ db: {} }));

import {
  buildWinbackDiscountParams,
  createWinbackCode,
  generateWinbackCode,
  isWinbackCodeActive,
  type WinbackCodeRow,
  type WinbackDeps,
} from "../lib/winback.js";
import { buildWinbackEmailText } from "../lib/winback-email.js";

const NOW = new Date("2026-12-18T12:00:00Z");
const DAY = 24 * 60 * 60 * 1000;

function makeDeps(rows: WinbackCodeRow[] = []) {
  let n = 0;
  const createDodoDiscount = vi.fn(async (p: { code: string }) => ({
    discount_id: `dsc_${++n}`,
    code: p.code,
  }));
  const deps: WinbackDeps = {
    now: () => NOW,
    productIds: () => ["prod_creator", "prod_agency"],
    withUserLock: (_u, fn) => fn(),
    findLatest: async (userId) =>
      [...rows].reverse().find((r) => r.userId === userId) ?? null,
    createDodoDiscount,
    insert: async (row) => {
      rows.push(row);
    },
  };
  return { deps, rows, createDodoDiscount };
}

describe("win-back code format", () => {
  it("is BACK- plus 6 unambiguous characters", () => {
    for (let i = 0; i < 200; i += 1) {
      expect(generateWinbackCode()).toMatch(/^BACK-[A-HJKMNP-Z2-9]{6}$/);
    }
  });
});

describe("Dodo call shape", () => {
  it("creates a 20% (2000 bp), single-use, one-cycle, 30 day, product-restricted discount", async () => {
    const { deps, createDodoDiscount } = makeDeps();
    const res = await createWinbackCode("u1", deps);
    expect(createDodoDiscount).toHaveBeenCalledTimes(1);
    const params = createDodoDiscount.mock.calls[0]![0] as Record<string, unknown>;
    expect(params).toEqual({
      type: "percentage",
      amount: 2000,
      code: res.code,
      usage_limit: 1,
      subscription_cycles: 1,
      expires_at: new Date(NOW.getTime() + 30 * DAY).toISOString(),
      restricted_to: ["prod_creator", "prod_agency"],
      name: "Social0 win-back",
    });
    expect(res.code).toMatch(/^BACK-/);
    expect(res.reused).toBe(false);
  });

  it("refuses to create an unrestricted discount when no product ids are configured", async () => {
    const { deps, createDodoDiscount } = makeDeps();
    deps.productIds = () => [];
    await expect(createWinbackCode("u1", deps)).rejects.toThrow();
    expect(createDodoDiscount).not.toHaveBeenCalled();
  });

  it("buildWinbackDiscountParams uses the given expiry", () => {
    const p = buildWinbackDiscountParams("BACK-AAAAAA", NOW, ["p"]);
    expect(p.expires_at).toBe(NOW.toISOString());
  });
});

describe("one active code per user", () => {
  it("returns the existing unused unexpired code without a second Dodo call", async () => {
    const { deps, rows, createDodoDiscount } = makeDeps();
    const first = await createWinbackCode("u1", deps);
    const second = await createWinbackCode("u1", deps);
    expect(second.code).toBe(first.code);
    expect(second.reused).toBe(true);
    expect(createDodoDiscount).toHaveBeenCalledTimes(1);
    expect(rows).toHaveLength(1);
  });

  it("gives different users different codes", async () => {
    const { deps, createDodoDiscount } = makeDeps();
    await createWinbackCode("u1", deps);
    await createWinbackCode("u2", deps);
    expect(createDodoDiscount).toHaveBeenCalledTimes(2);
  });
});

describe("expiry", () => {
  it("an expired unused code is not active and a fresh one is issued", async () => {
    const expired: WinbackCodeRow = {
      userId: "u1",
      code: "BACK-OLDOLD",
      dodoDiscountId: "dsc_old",
      createdAt: new Date(NOW.getTime() - 40 * DAY),
      expiresAt: new Date(NOW.getTime() - 10 * DAY),
      usedAt: null,
    };
    expect(isWinbackCodeActive(expired, NOW)).toBe(false);
    const { deps, createDodoDiscount } = makeDeps([expired]);
    const res = await createWinbackCode("u1", deps);
    expect(res.reused).toBe(false);
    expect(res.code).not.toBe("BACK-OLDOLD");
    expect(createDodoDiscount).toHaveBeenCalledTimes(1);
  });

  it("is active until the exact expiry instant", () => {
    const row: WinbackCodeRow = {
      userId: "u1",
      code: "BACK-AAAAAA",
      dodoDiscountId: "d",
      createdAt: NOW,
      expiresAt: new Date(NOW.getTime() + 1),
      usedAt: null,
    };
    expect(isWinbackCodeActive(row, NOW)).toBe(true);
    expect(isWinbackCodeActive(row, new Date(NOW.getTime() + 1))).toBe(false);
  });
});

describe("single use", () => {
  it("a used code is inactive and the next create issues a new discount", async () => {
    const used: WinbackCodeRow = {
      userId: "u1",
      code: "BACK-USEDXX",
      dodoDiscountId: "dsc_used",
      createdAt: NOW,
      expiresAt: new Date(NOW.getTime() + 20 * DAY),
      usedAt: new Date(NOW.getTime() + DAY),
    };
    expect(isWinbackCodeActive(used, NOW)).toBe(false);
    const { deps, createDodoDiscount } = makeDeps([used]);
    const res = await createWinbackCode("u1", deps);
    expect(res.reused).toBe(false);
    expect(createDodoDiscount.mock.calls[0]![0]).toMatchObject({ usage_limit: 1 });
  });
});

describe("email text", () => {
  it("matches the owner's wording and appends the checkout link", () => {
    const body = buildWinbackEmailText({
      name: "Sam Rivera",
      reason: "scheduling was unreliable",
      fix: "scheduled posts now publish on time",
      code: "BACK-ABC234",
      checkoutUrl: "https://social0.test/dashboard/billing?winback=BACK-ABC234",
    });
    expect(body).toBe(
      [
        "Hi Sam,",
        "",
        "You told me scheduling was unreliable. That's fixed now: scheduled posts now publish on time.",
        "",
        "If you'd like to give Social0 another go, you're very welcome. Here's 20% off your first month back, a one-time code just for you: BACK-ABC234 (valid 30 days).",
        "",
        "Use it here: https://social0.test/dashboard/billing?winback=BACK-ABC234",
        "",
        "Abhishek",
      ].join("\n"),
    );
  });
});
