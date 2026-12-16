import { getPlanLimits } from "@social0/shared";
import { getSubscriptionForUser } from "../subscription.js";

export const AGENCY_ONLY_ERROR =
  "Client approvals and white-label reports are on the Agency plan.";

/** The Agency feature gate: same flag as Teams (Agency, legacy Pro/Max). */
export async function ownerHasAgencyTools(ownerUserId: string): Promise<boolean> {
  const sub = await getSubscriptionForUser(ownerUserId);
  return getPlanLimits(sub.tier).allowTeams;
}
