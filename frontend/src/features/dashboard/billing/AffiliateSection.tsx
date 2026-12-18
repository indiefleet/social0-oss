import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  AFFILIATE_QUERY_KEY,
  becomeAffiliate,
  getAffiliateDashboard,
  type AffiliateCommission,
} from "@/api/referrals";
import { SettingsCard, SettingsRow, settingsInputClass } from "../settings/settings-ui";

const money = (cents: number) =>
  (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });

function downloadCsv(rows: AffiliateCommission[]) {
  const lines = [
    "date,payment_net,commission,currency,status",
    ...rows.map((r) =>
      [r.createdAt.slice(0, 10), (r.netAmountCents / 100).toFixed(2), (r.commissionCents / 100).toFixed(2), r.currency, r.status].join(","),
    ),
  ];
  const url = URL.createObjectURL(new Blob([lines.join("\n") + "\n"], { type: "text/csv" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "social0-commissions.csv";
  a.click();
  URL.revokeObjectURL(url);
}

/** Referral program: join, share the link, see what it earned. */
export function AffiliateSection() {
  const qc = useQueryClient();
  const query = useQuery({ queryKey: AFFILIATE_QUERY_KEY, queryFn: getAffiliateDashboard });
  const join = useMutation({
    mutationFn: becomeAffiliate,
    onSuccess: (data) => qc.setQueryData(AFFILIATE_QUERY_KEY, data),
    onError: () => toast.error("Couldn't set up your referral link. Try again."),
  });

  const aff = query.data;
  const description = (
    <>
      Earn 30% of every payment from people who sign up through your link, for as long as they
      pay. <a href="/affiliates" className="text-accent hover:underline">Program terms</a>
    </>
  );

  if (query.isLoading || query.isError) {
    return <SettingsCard title="Refer and earn" description={description} />;
  }

  if (!aff) {
    return (
      <SettingsCard title="Refer and earn" description={description}>
        <SettingsRow label="Get your referral link" description="Free, and you keep your plan as it is.">
          <Button size="sm" onClick={() => join.mutate()} disabled={join.isPending}>
            {join.isPending ? "Setting up…" : "Become an affiliate"}
          </Button>
        </SettingsRow>
      </SettingsCard>
    );
  }

  const link = `${window.location.origin}/?ref=${aff.code}`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      toast.success("Referral link copied");
    } catch {
      toast.info(link);
    }
  };
  const stats: Array<[string, string]> = [
    ["Clicks", String(aff.clicks)],
    ["Signups", String(aff.signups)],
    ["Paying users", String(aff.payingUsers)],
    ["Commission pending", money(aff.pendingCents)],
    ["Commission paid", money(aff.paidCents)],
  ];

  return (
    <SettingsCard title="Refer and earn" description={description}>
      <SettingsRow label="Your referral link" description="Any social0.app page works with ?ref= added. Credit lasts 60 days from the last click." stack>
        <div className="flex gap-2">
          <input readOnly value={link} aria-label="Your referral link" className={settingsInputClass} onFocus={(e) => e.currentTarget.select()} />
          <Button size="sm" variant="outline" onClick={() => void copy()}>
            Copy
          </Button>
        </div>
      </SettingsRow>
      <dl className="grid grid-cols-2 gap-4 sm:grid-cols-5">
        {stats.map(([label, value]) => (
          <div key={label}>
            <dt className="text-[13px] text-text-muted">{label}</dt>
            <dd className="mt-0.5 text-sm font-semibold text-text tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <SettingsRow
        label="Payouts"
        description="Paid by hand each month through PayPal or Wise once your pending balance is over $50. Email support@social0.app with your PayPal or Wise address. Refunded or charged-back payments are taken back."
      >
        <Button size="sm" variant="outline" onClick={() => downloadCsv(aff.commissions)} disabled={aff.commissions.length === 0}>
          Export CSV
        </Button>
      </SettingsRow>
    </SettingsCard>
  );
}
