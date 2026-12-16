import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  getAgencyBrand,
  getMonthlyReport,
  getReportShareLink,
  revokeReportShareLink,
  saveAgencyBrand,
} from "@/api/agency";
import { EmptyState, ErrorState, PageContainer, PageHeader, Skeleton, useDashboardPath } from "@/components/app";
import { ClientReportView, monthLabel, recentMonths } from "./ClientReportView";

const inputCls =
  "mt-1 w-full rounded-lg border border-border bg-bg-elevated px-3 py-2 text-sm text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40";

function BrandForm({ name, logoUrl }: { name: string | null; logoUrl: string | null }) {
  const qc = useQueryClient();
  const [n, setN] = useState(name ?? "");
  const [l, setL] = useState(logoUrl ?? "");
  const save = useMutation({
    mutationFn: () => saveAgencyBrand({ name: n, logoUrl: l }),
    onSuccess: async (res) => {
      if (!res.ok) return toast.error(res.error);
      toast.success("Branding saved");
      await qc.invalidateQueries({ queryKey: ["agency-brand"] });
      await qc.invalidateQueries({ queryKey: ["agency-report"] });
    },
    onError: () => toast.error("Couldn't save. Try again."),
  });
  return (
    <section className="rounded-xl border border-border bg-bg-elevated p-4 print:hidden">
      <h2 className="text-sm font-semibold text-text">Your branding</h2>
      <p className="mt-1 text-xs text-text-muted">
        Shown on client reports and approval pages instead of Social0.
      </p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="text-xs text-text-muted">
          Agency name
          <input className={inputCls} value={n} maxLength={80} onChange={(e) => setN(e.target.value)} />
        </label>
        <label className="text-xs text-text-muted">
          Logo URL (https)
          <input className={inputCls} value={l} maxLength={500} placeholder="https://" onChange={(e) => setL(e.target.value)} />
        </label>
      </div>
      <button
        type="button"
        disabled={save.isPending}
        onClick={() => save.mutate()}
        className="mt-3 inline-flex h-8 items-center rounded-lg bg-accent px-3 text-xs font-medium text-accent-foreground hover:bg-accent-hover disabled:opacity-60"
      >
        Save branding
      </button>
    </section>
  );
}

export function ReportsPage() {
  const dash = useDashboardPath();
  const qc = useQueryClient();
  const [month, setMonth] = useState(recentMonths(1)[0]);
  const brand = useQuery({ queryKey: ["agency-brand"], queryFn: getAgencyBrand });
  const enabled = brand.data?.ok ? brand.data.enabled : null;
  const report = useQuery({
    queryKey: ["agency-report", month],
    queryFn: () => getMonthlyReport(month),
    enabled: enabled === true,
  });
  const share = useMutation({
    mutationFn: getReportShareLink,
    onSuccess: async (res) => {
      if (!res.ok) return toast.error(res.error);
      const url = `${window.location.origin}/report/${res.token}`;
      try {
        await navigator.clipboard.writeText(url);
        toast.success("Report link copied. It always shows the latest numbers.");
      } catch {
        toast.info(url);
      }
    },
  });
  const revoke = useMutation({
    mutationFn: revokeReportShareLink,
    onSuccess: (res) => {
      if (!res.ok) return toast.error(res.error);
      toast.success("Link turned off");
      void qc.invalidateQueries({ queryKey: ["agency-report"] });
    },
  });

  if (brand.isLoading) {
    return (
      <PageContainer>
        <PageHeader title="Client report" />
        <Skeleton className="h-40 w-full" />
      </PageContainer>
    );
  }
  if (enabled === false) {
    return (
      <PageContainer>
        <PageHeader title="Client report" />
        <EmptyState
          title="White-label client reports are on Agency"
          description="A monthly report per client workspace with your name and logo, as a share link or PDF. No Social0 branding."
          primaryAction={{ label: "See Agency", href: dash("billing") }}
        />
      </PageContainer>
    );
  }
  if (!brand.data || !brand.data.ok) {
    return (
      <PageContainer>
        <PageHeader title="Client report" />
        <ErrorState message="Couldn't load reports." onRetry={() => void brand.refetch()} retrying={brand.isFetching} />
      </PageContainer>
    );
  }
  const data = report.data && report.data.ok ? report.data.report : null;

  return (
    <PageContainer stack>
      <PageHeader
        title="Client report"
        subtitle="Per workspace. Switch workspace in the sidebar to report on another client."
        actions={
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <select
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              aria-label="Month"
              className="h-9 rounded-lg border border-border bg-bg-elevated px-3 text-sm text-text"
            >
              {recentMonths().map((m) => (
                <option key={m} value={m}>{monthLabel(m)}</option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => window.print()}
              className="h-9 rounded-lg border border-border bg-bg-elevated px-3 text-sm font-medium text-text hover:bg-bg-muted"
            >
              Print or save PDF
            </button>
            <button
              type="button"
              disabled={share.isPending}
              onClick={() => share.mutate()}
              className="h-9 rounded-lg bg-accent px-3 text-sm font-medium text-accent-foreground hover:bg-accent-hover disabled:opacity-60"
            >
              Copy share link
            </button>
            <button
              type="button"
              disabled={revoke.isPending}
              onClick={() => revoke.mutate()}
              className="h-9 rounded-lg px-2 text-xs text-text-muted hover:text-text"
              title="Stops the current share link from working"
            >
              Turn link off
            </button>
          </div>
        }
      />
      {report.isLoading ? <Skeleton className="h-64 w-full" /> : null}
      {report.data && !report.data.ok ? (
        <ErrorState message={report.data.error} onRetry={() => void report.refetch()} retrying={report.isFetching} />
      ) : null}
      {data ? <ClientReportView report={data} /> : null}
      <BrandForm name={brand.data.name} logoUrl={brand.data.logoUrl} />
    </PageContainer>
  );
}
