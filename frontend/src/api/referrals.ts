import { rpc } from "@/lib/rpc";

export type AffiliateCommission = {
  createdAt: string;
  netAmountCents: number;
  commissionCents: number;
  currency: string;
  status: "pending" | "paid" | "reversed" | string;
};

export type AffiliateDashboard = {
  code: string;
  clicks: number;
  signups: number;
  payingUsers: number;
  pendingCents: number;
  paidCents: number;
  commissions: AffiliateCommission[];
} | null;

export const AFFILIATE_QUERY_KEY = ["affiliate-dashboard"] as const;

export function getAffiliateDashboard(): Promise<AffiliateDashboard> {
  return rpc<AffiliateDashboard>("referrals.getAffiliateDashboard");
}

export function becomeAffiliate(): Promise<AffiliateDashboard> {
  return rpc<AffiliateDashboard>("referrals.becomeAffiliate");
}
