/**
 * Agency layer: month windows for the client report, and the public approval
 * decision's input rules (rejected before any database read).
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("../db/index.js", () => ({
  db: { select: vi.fn(), query: {} },
}));
vi.mock("../lib/subscription.js", () => ({ getSubscriptionForUser: vi.fn() }));

import { monthKey, monthRange } from "../lib/agency/report.js";
import { newToken, recordDecision } from "../lib/agency/approvals.js";
import { db } from "../db/index.js";

describe("monthRange", () => {
  it("covers one UTC month, half open", () => {
    const r = monthRange("2026-12");
    expect(r?.start.toISOString()).toBe("2026-12-01T00:00:00.000Z");
    expect(r?.end.toISOString()).toBe("2027-01-01T00:00:00.000Z");
  });
  it("rejects malformed months", () => {
    for (const bad of ["2026-13", "2026-00", "26-12", "2026-1", "", "2026-12-01"]) {
      expect(monthRange(bad)).toBeNull();
    }
  });
  it("monthKey round-trips", () => {
    expect(monthKey(new Date(Date.UTC(2027, 0, 5)))).toBe("2027-01");
  });
});

describe("recordDecision input", () => {
  it("rejects an unknown decision without touching the db", async () => {
    const res = await recordDecision("tok", { decision: "maybe", reviewerName: "", comment: "" });
    expect(res).toMatchObject({ ok: false, status: 400 });
    expect(db.select).not.toHaveBeenCalled();
  });
  it("requires a comment when asking for changes", async () => {
    const res = await recordDecision("tok", {
      decision: "changes_requested",
      reviewerName: "Sam",
      comment: "   ",
    });
    expect(res).toMatchObject({ ok: false, status: 400 });
    expect(db.select).not.toHaveBeenCalled();
  });
});

describe("newToken", () => {
  it("is url-safe and unguessable length", () => {
    const t = newToken();
    expect(t).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(newToken()).not.toBe(t);
  });
});
