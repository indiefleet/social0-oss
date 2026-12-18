import { LEGAL_ENTITY } from "@social0/shared";
import { xDailyCeilingUsd } from "@social0/shared/lib/x-spend";
import { and, eq, like } from "drizzle-orm";
import { db } from "../db/index.js";
import { xSpend } from "../db/schema.js";
import { sendEmail } from "./mail.js";

/**
 * Tell the owner once per UTC day that the global X ceiling was hit
 * (lib/x-spend.ts writes a `trip:<day>` row with micro_usd 0; 1 = told).
 * Rides the 10 minute lifecycle tick. X_ALERT_EMAIL, else the support inbox.
 */
export async function runXSpendAlerts(): Promise<{ alerted: number }> {
  const claimed = await db
    .update(xSpend)
    .set({ microUsd: 1 })
    .where(and(like(xSpend.scope, "trip:%"), eq(xSpend.microUsd, 0)))
    .returning({ scope: xSpend.scope });
  let alerted = 0;
  for (const { scope } of claimed) {
    try {
      await sendEmail({
        to: process.env.X_ALERT_EMAIL?.trim() || LEGAL_ENTITY.supportEmail,
        subject: `Social0: X is paused for ${scope.slice(5)} (daily X budget hit)`,
        text: [
          `Everyone's X API spend reached the daily ceiling ($${xDailyCeilingUsd()}) on ${scope.slice(5)} UTC.`,
          "X posts and live X reads are refused until the next UTC day, with a clear message to the user. Other platforms are unaffected.",
          "Check who is spending (x_spend rows with scope u:<user>:<month>), then raise X_DAILY_BUDGET_USD on the API server if it is real growth.",
        ].join("\n\n"),
        idempotencyKey: `x-ceiling-${scope}`,
      });
      alerted++;
    } catch (err) {
      await db.update(xSpend).set({ microUsd: 0 }).where(eq(xSpend.scope, scope));
      console.error("[x-spend-alert] send failed", scope, String(err));
    }
  }
  return { alerted };
}
