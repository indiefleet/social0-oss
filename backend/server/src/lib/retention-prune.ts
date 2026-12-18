import { sql } from "drizzle-orm";
import { db } from "../db/index.js";

/**
 * Daily row retention for tables that only grow (about 10 rows per
 * multi-platform post). Removes old rows in batches so one statement never
 * holds a lock for long, and never touches posts or publications.
 * shortcut: no created_at indexes, so each batch scans; fine into the millions
 * of rows, add an index on the column when a table passes that.
 */
const DAY_MS = 86_400_000;
export const PRUNE_BATCH = 5_000;
/** Safety stop per table per run; the next day continues. */
export const PRUNE_MAX_BATCHES = 40;

export const RETENTION: ReadonlyArray<{
  table: string;
  key: string;
  col: string;
  days: number;
}> = [
  { table: "publish_job_events", key: "id", col: "created_at", days: 90 },
  { table: "publish_attempts", key: "id", col: "created_at", days: 180 },
  { table: "publish_failures", key: "id", col: "created_at", days: 180 },
  { table: "security_events", key: "id", col: "created_at", days: 365 },
  // Better Auth leaves expired rows behind; a day's grace is plenty.
  { table: "session", key: "id", col: "expires_at", days: 1 },
  { table: "verification", key: "id", col: "expires_at", days: 1 },
  // X spend ledger: last year's months and days are never read.
  { table: "x_spend", key: "scope", col: "updated_at", days: 400 },
];

export async function runRetentionPrune(
  now = new Date(),
): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  for (const { table, key, col, days } of RETENTION) {
    const cutoff = new Date(now.getTime() - days * DAY_MS);
    let total = 0;
    try {
      for (let i = 0; i < PRUNE_MAX_BATCHES; i++) {
        // Identifiers come from the constant above, never from input.
        const t = sql.identifier(table);
        const k = sql.identifier(key);
        const res = await db.execute(
          sql`DELETE FROM ${t} WHERE ${k} IN (
            SELECT ${k} FROM ${t} WHERE ${sql.identifier(col)} < ${cutoff} LIMIT ${PRUNE_BATCH})`,
        );
        const n = (res as unknown as { rowCount?: number | null }).rowCount ?? 0;
        total += n;
        if (n < PRUNE_BATCH) break;
      }
    } catch (err) {
      console.error("[retention-prune] failed on", table, String(err));
    }
    out[table] = total;
  }
  return out;
}
