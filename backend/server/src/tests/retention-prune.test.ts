import { describe, expect, it, vi } from "vitest";

const { execute } = vi.hoisted(() => ({ execute: vi.fn() }));
vi.mock("../db/index.js", () => ({ db: { execute } }));

import { PRUNE_BATCH, RETENTION, runRetentionPrune } from "../lib/retention-prune.js";

describe("retention prune", () => {
  it("covers the growing tables and never posts or publications", () => {
    const tables = RETENTION.map((r) => r.table);
    expect(tables).toEqual(
      expect.arrayContaining(["publish_job_events", "publish_attempts", "publish_failures", "security_events", "session", "verification"]),
    );
    expect(tables.some((t) => /^posts?$|post_publications/.test(t))).toBe(false);
  });

  it("deletes in batches until a short batch, per table", async () => {
    execute.mockReset();
    // first table: two full batches then a short one; every other table: nothing
    execute
      .mockResolvedValueOnce({ rowCount: PRUNE_BATCH })
      .mockResolvedValueOnce({ rowCount: PRUNE_BATCH })
      .mockResolvedValueOnce({ rowCount: 7 })
      .mockResolvedValue({ rowCount: 0 });
    const out = await runRetentionPrune(new Date("2027-03-01T00:00:00Z"));
    expect(out.publish_job_events).toBe(PRUNE_BATCH * 2 + 7);
    expect(out.session).toBe(0);
    expect(execute).toHaveBeenCalledTimes(3 + (RETENTION.length - 1));
  });

  it("one failing table does not stop the rest", async () => {
    execute.mockReset();
    execute.mockRejectedValueOnce(new Error("lock timeout")).mockResolvedValue({ rowCount: 3 });
    const out = await runRetentionPrune();
    expect(out.publish_job_events).toBe(0);
    expect(out.security_events).toBe(3);
  });

  it("keeps the cutoffs: events 90 days, attempts and failures 180, security 365", () => {
    const days = Object.fromEntries(RETENTION.map((r) => [r.table, r.days]));
    expect(days).toMatchObject({ publish_job_events: 90, publish_attempts: 180, publish_failures: 180, security_events: 365 });
  });
});
