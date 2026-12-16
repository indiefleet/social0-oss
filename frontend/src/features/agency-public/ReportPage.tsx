import { useQuery } from "@tanstack/react-query";
import { useParams, useSearchParams } from "react-router-dom";
import { fetchPublicReport } from "@/api/agency";
import { SeoHead } from "@/components/seo/SeoHead";
import { ClientReportView, monthLabel, recentMonths } from "@/features/dashboard/agency/ClientReportView";

/** No-login monthly report an agency shares with a client. Print it to save as PDF. */
export default function ReportPage() {
  const { token = "" } = useParams();
  const [params, setParams] = useSearchParams();
  const month = params.get("month") ?? recentMonths(1)[0];
  const q = useQuery({
    queryKey: ["public-report", token, month],
    queryFn: () => fetchPublicReport(token, month),
    retry: false,
  });
  return (
    <main className="min-h-screen bg-background px-4 py-10 text-foreground">
      <SeoHead title="Monthly report" description="Monthly report" path="/report" robots={{ index: false, follow: false }} />
      <div className="mx-auto max-w-3xl">
        <div className="mb-4 flex items-center justify-between gap-3 print:hidden">
          <select
            value={month}
            onChange={(e) => setParams({ month: e.target.value })}
            aria-label="Month"
            className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
          >
            {recentMonths().map((m) => (
              <option key={m} value={m}>
                {monthLabel(m)}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => window.print()}
            className="rounded-lg border border-border px-3 py-2 text-sm font-medium"
          >
            Print or save as PDF
          </button>
        </div>
        {q.isLoading ? <p className="text-sm text-muted-foreground">Loading…</p> : null}
        {q.isError ? (
          <p className="rounded-xl border border-border p-6 text-sm">We couldn't find this report.</p>
        ) : null}
        {q.data ? <ClientReportView report={q.data} /> : null}
      </div>
    </main>
  );
}
