import { sql } from "drizzle-orm";
import { AUTOPLUG_CHECK_MINUTES } from "@social0/shared";

/**
 * The cron runs every 5 minutes with a little jitter, so a plug checked at
 * :00.050 would miss the :15.020 run by milliseconds and wait a whole extra
 * run. A plug is due this much early, so it is read on the run it belongs to.
 */
export const AUTOPLUG_DUE_SLACK_MINUTES = 1;

/**
 * Plugs due for an X read: never checked, or last checked at least the owner's
 * plan interval ago (`AUTOPLUG_CHECK_MINUTES`). Done in SQL so plugs that are
 * not due never take a place in the batch LIMIT from ones that are. The plan
 * is the stored tier; lapsed subscriptions are skipped later by the cron.
 * Columns are spelled with their table: this sits in a select list, where
 * Drizzle would print them bare.
 */
export function autoPlugDue(now: Date) {
  const minutes = sql.join(
    Object.entries(AUTOPLUG_CHECK_MINUTES).map(
      ([tier, m]) => sql`when ${tier} then ${m}::int`,
    ),
    sql` `,
  );
  const fallback = AUTOPLUG_CHECK_MINUTES.free;
  return sql`(auto_plugs.last_checked_at is null or auto_plugs.last_checked_at <= ${now.toISOString()}::timestamp - (
    (select case us.subscription_tier ${minutes} else ${fallback}::int end
       from connected_accounts ca
       inner join user_settings us on us.user_id = ca.user_id
      where ca.id = auto_plugs.connected_account_id)
    - ${AUTOPLUG_DUE_SLACK_MINUTES}::int
  ) * interval '1 minute')`;
}
