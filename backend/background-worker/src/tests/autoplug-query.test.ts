/**
 * The plug scan failed every run from 2026-12-08 with Postgres
 * `column reference "id" is ambiguous`: Drizzle prints columns inside a
 * select-list expression without their table, so the workspace `exists (...)`
 * subquery (posts joined to connected_accounts, both with `id`, `user_id`,
 * `workspace_id`) was ambiguous. The scan is mocked in autoplug-run.test.ts, so
 * this renders the real select and checks no column is left bare.
 */
import { describe, expect, it } from "vitest";
import { getTableColumns } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { ACCOUNT_IN_POST_WORKSPACE } from "../cron/autoplug-run.js";
import { autoPlugs } from "../db/schema.js";

describe("auto-plug scan query", () => {
  it("qualifies every column inside the workspace subquery", () => {
    const { sql } = drizzle
      .mock()
      .select({ ...getTableColumns(autoPlugs), accountInPostWorkspace: ACCOUNT_IN_POST_WORKSPACE })
      .from(autoPlugs)
      .toSQL();

    const sub = sql.slice(sql.indexOf("exists ("));
    expect(sub).toContain("ca.id = auto_plugs.connected_account_id");
    // Any id / user_id / workspace_id / post_id token must be `alias.column`.
    expect(sub).not.toMatch(/(?<![.\w])"?(id|user_id|workspace_id|post_id)"?(?![\w.])/);
  });
});
