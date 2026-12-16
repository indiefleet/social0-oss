import type { MonthlyReport } from "@/api/agency";
import { PLATFORM_LABEL } from "@/lib/platforms";

const label = (p: string) => PLATFORM_LABEL[p] ?? p;

export function monthLabel(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleString(undefined, {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** Last `n` month keys, newest first (UTC). */
export function recentMonths(n = 12): string[] {
  const now = new Date();
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  });
}

/**
 * The client-facing report. Used by the dashboard preview and the public share
 * page. Shows only the agency's own brand: no Social0 name, logo or link.
 */
export function ClientReportView({ report }: { report: MonthlyReport }) {
  const { brand, totals } = report;
  return (
    <article className="rounded-xl border border-border bg-bg-elevated p-6 text-text print:border-0 print:p-0">
      <header className="flex items-center gap-3 border-b border-border pb-4">
        {brand.logoUrl ? (
          <img src={brand.logoUrl} alt="" className="h-10 max-w-[160px] object-contain" />
        ) : null}
        <div className="min-w-0">
          {brand.name ? <p className="text-sm font-medium text-text-muted">{brand.name}</p> : null}
          <h2 className="text-xl font-semibold">
            {report.workspaceName ? `${report.workspaceName}: ` : ""}
            Social media report
          </h2>
          <p className="text-sm text-text-muted">{monthLabel(report.month)}</p>
        </div>
      </header>

      <dl className="mt-5 grid grid-cols-3 gap-3">
        {[
          ["Posts published", totals.posts],
          ["Deliveries to networks", totals.published],
          ["Failed deliveries", totals.failed],
        ].map(([k, v]) => (
          <div key={String(k)} className="rounded-lg bg-bg-muted p-3">
            <dt className="text-xs text-text-muted">{k}</dt>
            <dd className="mt-1 text-2xl font-semibold tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>

      {report.byPlatform.length > 0 ? (
        <section className="mt-6">
          <h3 className="text-sm font-semibold">By network</h3>
          <table className="mt-2 w-full text-sm">
            <thead className="text-left text-xs text-text-muted">
              <tr>
                <th className="py-1 font-medium">Network</th>
                <th className="py-1 text-right font-medium">Published</th>
                <th className="py-1 text-right font-medium">Failed</th>
              </tr>
            </thead>
            <tbody>
              {report.byPlatform.map((r) => (
                <tr key={r.platform} className="border-t border-border">
                  <td className="py-1.5">{label(r.platform)}</td>
                  <td className="py-1.5 text-right tabular-nums">{r.published}</td>
                  <td className="py-1.5 text-right tabular-nums">{r.failed}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : null}

      {report.byAccount.length > 0 ? (
        <section className="mt-6">
          <h3 className="text-sm font-semibold">By account</h3>
          <ul className="mt-2 divide-y divide-border text-sm">
            {report.byAccount.map((a) => (
              <li key={`${a.platform}:${a.username}`} className="flex justify-between py-1.5">
                <span>
                  {label(a.platform)}
                  {a.username ? <span className="text-text-muted"> @{a.username}</span> : null}
                </span>
                <span className="tabular-nums">{a.published}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="mt-6">
        <h3 className="text-sm font-semibold">Posts</h3>
        {report.posts.length === 0 ? (
          <p className="mt-2 text-sm text-text-muted">Nothing was published this month.</p>
        ) : (
          <ul className="mt-2 divide-y divide-border">
            {report.posts.map((p, i) => (
              <li key={i} className="py-2 text-sm">
                <p className="whitespace-pre-wrap break-words">{p.content}</p>
                <p className="mt-1 text-xs text-text-muted">
                  {new Date(p.publishedAt).toLocaleDateString(undefined, { dateStyle: "medium" })}
                  {" · "}
                  {p.platforms.map(label).join(", ")}
                  {p.links.map((l) => (
                    <span key={l.url}>
                      {" · "}
                      <a href={l.url} target="_blank" rel="noopener noreferrer" className="underline">
                        View on {label(l.platform)}
                      </a>
                    </span>
                  ))}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
      <p className="mt-6 text-[11px] text-text-subtle">
        Counts come from posts published through the scheduler. Months are in UTC.
      </p>
    </article>
  );
}
