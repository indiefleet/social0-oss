import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  returning: vi.fn(),
  set: vi.fn(),
}));

vi.mock("../lib/env.js", () => ({ env: {} }));
vi.mock("../db/index.js", () => ({
  db: {
    update: () => ({
      set: (v: unknown) => {
        m.set(v);
        return { where: () => ({ returning: m.returning }) };
      },
    }),
  },
}));

import { markWinbackCodeUsedFromPayment } from "../lib/winback.js";

describe("markWinbackCodeUsedFromPayment", () => {
  beforeEach(() => {
    m.returning.mockReset().mockResolvedValue([{ id: "r1" }]);
    m.set.mockReset();
  });

  it("stamps used_at when the payment carries a discount", async () => {
    const n = await markWinbackCodeUsedFromPayment({
      status: "succeeded",
      discounts: [{ discount_id: "dsc_1", code: "back-abc234" }],
    });
    expect(n).toBe(1);
    expect(m.set.mock.calls[0]![0].usedAt).toBeInstanceOf(Date);
  });

  it("does nothing for a payment with no discount", async () => {
    expect(await markWinbackCodeUsedFromPayment({ status: "succeeded" })).toBe(0);
    expect(m.set).not.toHaveBeenCalled();
  });

  it("does nothing for a payment that did not succeed", async () => {
    expect(
      await markWinbackCodeUsedFromPayment({ status: "failed", discount_id: "dsc_1" }),
    ).toBe(0);
    expect(m.set).not.toHaveBeenCalled();
  });

  it("is harmless on redelivery (no unused row left to update)", async () => {
    m.returning.mockResolvedValue([]);
    expect(await markWinbackCodeUsedFromPayment({ discount_id: "dsc_1" })).toBe(0);
  });
});
