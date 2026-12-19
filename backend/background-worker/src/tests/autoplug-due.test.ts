/**
 * Auto-plug reads X once per plan interval per plug. The scan is mocked in
 * autoplug-run.test.ts, so this renders the real due filter and checks the
 * interval each plan gets and that nothing is left bare in the select list.
 */
import { describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { AUTOPLUG_CHECK_MINUTES, autoPlugCheckMinutes } from "@social0/shared";
import { autoPlugDue, AUTOPLUG_DUE_SLACK_MINUTES } from "../lib/autoplug-due.js";
import { autoPlugs } from "../db/schema.js";

describe("auto-plug check interval", () => {
  it.each([
    ["agency", 15],
    ["max", 15],
    ["creator", 30],
    ["growth", 30],
    ["pro", 30],
    ["starter", 30],
    ["free", 30],
  ] as const)("%s is checked every %i minutes", (tier, minutes) => {
    expect(autoPlugCheckMinutes(tier)).toBe(minutes);
  });

  it("falls back to 30 for a missing tier", () => {
    expect(autoPlugCheckMinutes(null)).toBe(30);
    expect(autoPlugCheckMinutes(undefined)).toBe(30);
  });
});

describe("auto-plug due filter", () => {
  const now = new Date("2026-12-19T10:00:00.000Z");
  const { sql, params } = drizzle
    .mock()
    .select({ id: autoPlugs.id })
    .from(autoPlugs)
    .where(and(eq(autoPlugs.status, "watching"), autoPlugDue(now)))
    .toSQL();

  it("takes never-checked plugs, and plugs last checked a plan interval ago", () => {
    expect(sql).toContain("auto_plugs.last_checked_at is null");
    expect(sql).toContain("auto_plugs.last_checked_at <=");
    expect(sql).toContain("interval '1 minute'");
    expect(params).toContain(now.toISOString());
  });

  it("maps every tier to its interval, with the slack", () => {
    for (const [tier, minutes] of Object.entries(AUTOPLUG_CHECK_MINUTES)) {
      expect(params).toContain(tier);
      expect(params).toContain(minutes);
    }
    expect(params).toContain(AUTOPLUG_DUE_SLACK_MINUTES);
  });

  it("qualifies every column of the owner-plan subquery", () => {
    const sub = sql.slice(sql.indexOf("(select case"));
    expect(sub).toContain("ca.id = auto_plugs.connected_account_id");
    expect(sub).not.toMatch(/(?<![.\w])"?(id|user_id|connected_account_id)"?(?![\w.])/);
  });
});
