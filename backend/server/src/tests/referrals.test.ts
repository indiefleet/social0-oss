import { beforeEach, describe, expect, it, vi } from "vitest";

/** Referral attribution, commission recording and refund reversal (lib/referrals.ts). */

type Cond = { op: string; col?: string; val?: unknown; xs?: Cond[] };

const { store } = vi.hoisted(() => ({
  store: {
    selects: [] as unknown[][],
    updates: [] as Array<{ set: Record<string, unknown>; where: Cond }>,
    inserts: [] as Array<{ values: Record<string, unknown>; opts: unknown }>,
  },
}));

vi.mock("drizzle-orm", async (importOriginal) => {
  const actual = await importOriginal<typeof import("drizzle-orm")>();
  return {
    ...actual,
    eq: (col: { name: string }, val: unknown) => ({ op: "eq", col: col.name, val }),
    ne: (col: { name: string }, val: unknown) => ({ op: "ne", col: col.name, val }),
    isNull: (col: { name: string }) => ({ op: "isNull", col: col.name }),
    and: (...xs: Cond[]) => ({ op: "and", xs }),
  };
});

vi.mock("@/db", () => {
  const chain = (result: unknown[]) => {
    const c: Record<string, unknown> = {};
    for (const m of ["from", "innerJoin", "where", "orderBy"]) c[m] = () => c;
    c.limit = async () => result;
    return c;
  };
  return {
    db: {
      select: () => chain(store.selects.shift() ?? []),
      update: () => ({
        set: (set: Record<string, unknown>) => ({
          where: async (where: Cond) => {
            store.updates.push({ set, where });
          },
        }),
      }),
      insert: () => ({
        values: (values: Record<string, unknown>) => ({
          onConflictDoNothing: async (opts: unknown) => {
            store.inserts.push({ values, opts });
          },
        }),
      }),
    },
  };
});

const {
  attributeNewUser,
  checkReferral,
  commissionForPayment,
  normalizeRefCode,
  recordReferralCommission,
  refCodeFromCookieHeader,
  reverseReferralCommission,
} = await import("../lib/referrals.js");

beforeEach(() => {
  store.selects = [];
  store.updates = [];
  store.inserts = [];
});

describe("ref codes", () => {
  it("normalizes a code and rejects junk", () => {
    expect(normalizeRefCode(" Jane-Doe ")).toBe("jane-doe");
    expect(normalizeRefCode("a")).toBeNull();
    expect(normalizeRefCode("x'; drop")).toBeNull();
    expect(normalizeRefCode(42)).toBeNull();
  });

  it("reads the s0_ref cookie among others", () => {
    expect(refCodeFromCookieHeader("a=1; s0_ref=jane; b=2")).toBe("jane");
    expect(refCodeFromCookieHeader("xs0_ref=jane")).toBeNull();
    expect(refCodeFromCookieHeader(null)).toBeNull();
  });
});

describe("checkReferral", () => {
  const aff = { userId: "aff", email: "jane@acme.io" };

  it("blocks the same account and the same mailbox", () => {
    expect(checkReferral(aff, { userId: "aff", email: "x@y.com" })).toEqual({ allowed: false });
    expect(checkReferral(aff, { userId: "u2", email: "Jane+alt@acme.io" })).toEqual({ allowed: false });
  });

  it("flags a shared private domain but not a public mail provider", () => {
    expect(checkReferral(aff, { userId: "u2", email: "bob@acme.io" })).toEqual({
      allowed: true,
      flag: "same_email_domain",
    });
    expect(
      checkReferral({ userId: "aff", email: "jane@gmail.com" }, { userId: "u2", email: "bob@gmail.com" }),
    ).toEqual({ allowed: true, flag: null });
  });
});

describe("commissionForPayment", () => {
  it("is 30% of the settled amount net of tax", () => {
    expect(
      commissionForPayment({
        total_amount: 3500,
        tax: 600,
        currency: "EUR",
        settlement_amount: 3200,
        settlement_tax: 300,
        settlement_currency: "USD",
      }),
    ).toEqual({ netCents: 2900, commissionCents: 870, currency: "USD" });
  });

  it("falls back to the charged amount and rounds the commission down", () => {
    expect(commissionForPayment({ total_amount: 2901, tax: 0, currency: "USD" })).toEqual({
      netCents: 2901,
      commissionCents: 870,
      currency: "USD",
    });
  });

  it("pays nothing on a zero (trial) payment", () => {
    expect(commissionForPayment({ total_amount: 0, currency: "USD" })).toBeNull();
  });
});

describe("attributeNewUser", () => {
  it("credits a new account to the affiliate in its cookie, only if not yet attributed", async () => {
    store.selects.push([{ userId: "aff", email: "jane@acme.io" }]);
    await attributeNewUser({ id: "new", email: "bob@gmail.com" }, "s0_ref=JANE");
    expect(store.updates).toHaveLength(1);
    expect(store.updates[0].set).toEqual({ referredBy: "aff" });
    // The write is guarded: an account that already has a referrer keeps it.
    expect(store.updates[0].where.xs).toContainEqual({ op: "isNull", col: "referred_by" });
    expect(store.updates[0].where.xs).toContainEqual({ op: "eq", col: "id", val: "new" });
  });

  it("does nothing without a cookie or for an unknown code", async () => {
    await attributeNewUser({ id: "new", email: "bob@gmail.com" }, "other=1");
    store.selects.push([]);
    await attributeNewUser({ id: "new", email: "bob@gmail.com" }, "s0_ref=nobody");
    expect(store.updates).toHaveLength(0);
  });

  it("refuses a self-referral", async () => {
    store.selects.push([{ userId: "aff", email: "jane@acme.io" }]);
    await attributeNewUser({ id: "new", email: "jane+2@acme.io" }, "s0_ref=jane");
    expect(store.updates).toHaveLength(0);
  });
});

describe("recordReferralCommission", () => {
  const payment = {
    payment_id: "pay_1",
    status: "succeeded",
    total_amount: 2900,
    tax: 0,
    currency: "USD",
    metadata: { userId: "buyer" },
  };

  function referredBuyer(email = "bob@gmail.com") {
    store.selects.push(
      [{ id: "buyer" }], // payer from metadata.userId
      [{ id: "buyer", email, referredBy: "aff" }],
      [{ userId: "aff", email: "jane@acme.io" }],
    );
  }

  it("records 30% for a referred payer, idempotent on payment id", async () => {
    referredBuyer();
    await expect(recordReferralCommission(payment)).resolves.toBe("recorded");
    expect(store.inserts).toHaveLength(1);
    expect(store.inserts[0].values).toMatchObject({
      affiliateUserId: "aff",
      referredUserId: "buyer",
      paymentId: "pay_1",
      netAmountCents: 2900,
      commissionCents: 870,
      currency: "USD",
      flag: null,
    });
    expect(store.inserts[0].opts).toBeTruthy();
  });

  it("carries the same-domain soft flag onto the row", async () => {
    referredBuyer("bob@acme.io");
    await recordReferralCommission(payment);
    expect(store.inserts[0].values.flag).toBe("same_email_domain");
  });

  it("records nothing for a payer nobody referred", async () => {
    store.selects.push([{ id: "buyer" }], [{ id: "buyer", email: "b@x.com", referredBy: null }]);
    await expect(recordReferralCommission(payment)).resolves.toBe("skipped");
    expect(store.inserts).toHaveLength(0);
  });

  it("ignores a payment that did not succeed", async () => {
    await expect(recordReferralCommission({ ...payment, status: "failed" })).resolves.toBe("skipped");
    expect(store.inserts).toHaveLength(0);
  });
});

describe("reverseReferralCommission", () => {
  it("marks the payment's commission reversed", async () => {
    await reverseReferralCommission("pay_1");
    expect(store.updates).toHaveLength(1);
    expect(store.updates[0].set).toMatchObject({ status: "reversed" });
    expect(store.updates[0].set.reversedAt).toBeInstanceOf(Date);
    expect(store.updates[0].where.xs).toEqual([
      { op: "eq", col: "payment_id", val: "pay_1" },
      { op: "ne", col: "status", val: "reversed" },
    ]);
  });

  it("ignores an event without a payment id", async () => {
    await reverseReferralCommission(undefined);
    expect(store.updates).toHaveLength(0);
  });
});
