import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useParams } from "react-router-dom";
import { fetchPublicApproval, submitPublicDecision } from "@/api/agency";
import { SeoHead } from "@/components/seo/SeoHead";
import { PLATFORM_LABEL } from "@/lib/platforms";

/** No-login page a client opens to approve a post or ask for changes. Agency branding only. */
export default function ApprovePage() {
  const { token = "" } = useParams();
  const q = useQuery({
    queryKey: ["public-approval", token],
    queryFn: () => fetchPublicApproval(token),
    retry: false,
  });
  const [name, setName] = useState("");
  const [comment, setComment] = useState("");
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(decision: "approved" | "changes_requested") {
    setBusy(true);
    setError(null);
    const res = await submitPublicDecision(token, { decision, reviewerName: name, comment });
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    await q.refetch();
  }

  const d = q.data;
  return (
    <main className="min-h-screen bg-background px-4 py-10 text-foreground">
      <SeoHead title="Review post" description="Review a post" path="/approve" robots={{ index: false, follow: false }} />
      <div className="mx-auto max-w-xl">
        {q.isLoading ? <p className="text-sm text-muted-foreground">Loading…</p> : null}
        {q.isError ? (
          <p className="rounded-xl border border-border p-6 text-sm">
            {q.error instanceof Error && q.error.message === "inactive"
              ? "This link is no longer active. Ask for a new one."
              : "We couldn't find this page."}
          </p>
        ) : null}
        {d ? (
          <div className="rounded-2xl border border-border bg-card p-6 shadow-sm">
            <header className="mb-4 flex items-center gap-3">
              {d.brand.logoUrl ? (
                <img src={d.brand.logoUrl} alt="" className="h-9 max-w-[140px] object-contain" />
              ) : null}
              <div>
                {d.brand.name ? <p className="text-sm font-medium">{d.brand.name}</p> : null}
                <h1 className="text-lg font-semibold">Please review this post</h1>
              </div>
            </header>
            {d.post.media.length > 0 ? (
              <div className="mb-3 grid grid-cols-2 gap-2">
                {d.post.media.map((m, i) =>
                  m.mimeType.startsWith("video/") ? (
                    <video key={i} src={m.url} controls className="w-full rounded-lg" />
                  ) : (
                    <img key={i} src={m.url} alt="" className="w-full rounded-lg object-cover" />
                  ),
                )}
              </div>
            ) : null}
            <p className="whitespace-pre-wrap break-words rounded-lg bg-muted p-3 text-sm">{d.post.content}</p>
            <p className="mt-2 text-xs text-muted-foreground">
              {d.post.platforms.length > 0 ? `Going to ${d.post.platforms.map((p) => PLATFORM_LABEL[p] ?? p).join(", ")}. ` : ""}
              {d.post.scheduledAt
                ? `Planned for ${new Date(d.post.scheduledAt + "Z").toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}.`
                : ""}
            </p>

            {d.status !== "pending" ? (
              <div className="mt-5 rounded-lg border border-border p-3 text-sm" role="status">
                {d.status === "approved" ? "Approved. Thank you." : "Changes requested. Thank you, we'll update it."}
                {d.comment ? <p className="mt-1 whitespace-pre-wrap text-muted-foreground">{d.comment}</p> : null}
              </div>
            ) : (
              <div className="mt-5 space-y-3">
                <label className="block text-sm">
                  <span className="text-muted-foreground">Your name (optional)</span>
                  <input
                    value={name}
                    maxLength={80}
                    onChange={(e) => setName(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                  />
                </label>
                {asking ? (
                  <label className="block text-sm">
                    <span className="text-muted-foreground">What should we change?</span>
                    <textarea
                      value={comment}
                      maxLength={1000}
                      rows={4}
                      onChange={(e) => setComment(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                    />
                  </label>
                ) : null}
                {error ? <p className="text-sm text-red-600" role="alert">{error}</p> : null}
                <div className="flex flex-wrap gap-2">
                  {asking ? (
                    <button
                      type="button"
                      disabled={busy || comment.trim().length === 0}
                      onClick={() => void send("changes_requested")}
                      className="rounded-lg bg-foreground px-4 py-2 text-sm font-medium text-background disabled:opacity-50"
                    >
                      Send changes
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void send("approved")}
                        className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setAsking(true)}
                        className="rounded-lg border border-border px-4 py-2 text-sm font-medium"
                      >
                        Request changes
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        ) : null}
      </div>
    </main>
  );
}
