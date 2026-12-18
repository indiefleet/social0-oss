/** Commission maths and ref-code parsing at the edges money bugs hide in. */
import { describe, expect, it, vi } from "vitest";

vi.mock("@/db", () => ({ db: {} }));
vi.mock("../db/index.js", () => ({ db: {} }));

import {
  checkReferral,
  commissionForPayment,
  normalizeRefCode,
  refCodeFromCookieHeader,
} from "../lib/referrals.js";

describe("commissionForPayment edges", () => {
  it("pays nothing when tax swallows the payment or the amount is negative", () => {
    expect(commissionForPayment({ total_amount: 500, tax: 500 })).toBeNull();
    expect(commissionForPayment({ total_amount: 500, tax: 900 })).toBeNull();
    expect(commissionForPayment({ total_amount: -2900 })).toBeNull();
  });

  it("pays nothing for NaN, missing or non-finite amounts", () => {
    expect(commissionForPayment({})).toBeNull();
    expect(commissionForPayment({ total_amount: Number.NaN })).toBeNull();
    expect(commissionForPayment({ total_amount: Number.POSITIVE_INFINITY })).toBeNull();
  });

  it("defaults the currency to USD and treats missing tax as zero", () => {
    expect(commissionForPayment({ total_amount: 1000 })).toEqual({
      netCents: 1000,
      commissionCents: 300,
      currency: "USD",
    });
  });

  it("never rounds a commission up past 30% of the net", () => {
    for (const net of [1, 3, 7, 99, 101, 2999, 4999]) {
      const r = commissionForPayment({ total_amount: net })!;
      expect(r.commissionCents).toBeLessThanOrEqual(net * 0.3);
      expect(r.commissionCents).toBe(Math.floor(net * 0.3));
    }
  });

  it("uses the settlement currency for both amount and tax, ignoring charged-currency tax", () => {
    // Charged 100.00 EUR with 20.00 tax; Dodo settled 90.00 USD with 9.00 tax.
    const r = commissionForPayment({
      total_amount: 10000,
      tax: 2000,
      currency: "EUR",
      settlement_amount: 9000,
      settlement_tax: 900,
      settlement_currency: "USD",
    });
    expect(r).toEqual({ netCents: 8100, commissionCents: 2430, currency: "USD" });
  });

  it("rounds a fractional net to whole cents", () => {
    expect(commissionForPayment({ total_amount: 1000.6 })!.netCents).toBe(1001);
  });
});

describe("ref code parsing edges", () => {
  it("rejects codes outside 3-32 chars of [a-z0-9_-] starting alphanumeric", () => {
    expect(normalizeRefCode("ab")).toBeNull();
    expect(normalizeRefCode("a".repeat(33))).toBeNull();
    expect(normalizeRefCode("-abc")).toBeNull();
    expect(normalizeRefCode("a b c")).toBeNull();
    expect(normalizeRefCode("a'; drop table--")).toBeNull();
    expect(normalizeRefCode(" ABC-1 ")).toBe("abc-1");
    expect(normalizeRefCode(["abc"])).toBeNull();
    expect(normalizeRefCode(null)).toBeNull();
  });

  it("survives a malformed percent-encoded cookie and a missing header", () => {
    expect(refCodeFromCookieHeader("s0_ref=%E0%A4%A")).toBeNull();
    expect(refCodeFromCookieHeader(undefined)).toBeNull();
    expect(refCodeFromCookieHeader("")).toBeNull();
  });

  it("does not match a cookie whose name merely ends in s0_ref", () => {
    expect(refCodeFromCookieHeader("not_s0_ref=abc")).toBeNull();
    expect(refCodeFromCookieHeader("a=1; s0_ref=Partner-9; b=2")).toBe("partner-9");
  });
});

describe("checkReferral edges", () => {
  it("blocks a plus-tag alias of the affiliate's own mailbox, case-insensitively", () => {
    expect(
      checkReferral({ userId: "a", email: "Owner@Acme.io" }, { userId: "b", email: "owner+x@acme.IO" }),
    ).toEqual({ allowed: false });
  });

  it("does not treat different mailboxes on one private domain as self-referral", () => {
    expect(
      checkReferral({ userId: "a", email: "ann@acme.io" }, { userId: "b", email: "bob@acme.io" }),
    ).toEqual({ allowed: true, flag: "same_email_domain" });
  });
});
