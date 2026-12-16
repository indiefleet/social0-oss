import { createContext, useContext, useMemo, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, Link2 } from "lucide-react";
import { toast } from "sonner";
import {
  APPROVAL_STATES_KEY,
  createApprovalLink,
  getApprovalStates,
  getPostApproval,
  type ApprovalState,
  type ApprovalStatus,
} from "@/api/agency";
import Link from "@/components/AppLink";
import { useDashboardPath } from "@/components/app";
import { cn } from "@/lib/utils";

const LABEL: Record<ApprovalStatus, string> = {
  pending: "Awaiting client",
  approved: "Client approved",
  changes_requested: "Changes requested",
};

const TONE: Record<ApprovalStatus, string> = {
  pending: "bg-warning-soft text-warning",
  approved: "bg-ok-soft text-ok",
  changes_requested: "bg-danger-soft text-danger",
};

const StatesContext = createContext<Record<string, ApprovalState>>({});

/** One batched read for the posts on screen; Calendar and Posts wrap their lists in it. */
export function ApprovalStatesProvider({
  postIds,
  children,
}: {
  postIds: string[];
  children: ReactNode;
}) {
  const key = useMemo(() => [...postIds].sort().join(","), [postIds]);
  const q = useQuery({
    queryKey: [APPROVAL_STATES_KEY, key],
    queryFn: () => getApprovalStates(postIds),
    enabled: postIds.length > 0,
    staleTime: 30_000,
  });
  const states = q.data && q.data.ok ? q.data.states : {};
  return <StatesContext.Provider value={states}>{children}</StatesContext.Provider>;
}

export function ApprovalBadge({ postId, className }: { postId: string; className?: string }) {
  const state = useContext(StatesContext)[postId];
  if (!state) return null;
  return (
    <span
      className={cn(
        "inline-flex h-5 shrink-0 items-center whitespace-nowrap rounded-md px-1.5 text-xs font-medium leading-none",
        TONE[state.status],
        className,
      )}
      title={state.comment ?? undefined}
    >
      {LABEL[state.status]}
    </span>
  );
}

function approvalUrl(token: string) {
  return `${window.location.origin}/approve/${token}`;
}

/**
 * Post detail card: get a link for the client, see their answer. Draft posts
 * only (scheduled posts are already committed); Agency plan only.
 */
export function ApprovalCard({
  postId,
  isDraft,
  canEdit,
}: {
  postId: string;
  isDraft: boolean;
  canEdit: boolean;
}) {
  const dash = useDashboardPath();
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["post-approval", postId],
    queryFn: () => getPostApproval(postId),
  });
  const create = useMutation({
    mutationFn: () => createApprovalLink(postId),
    onSuccess: async (res) => {
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      await qc.invalidateQueries({ queryKey: ["post-approval", postId] });
      await qc.invalidateQueries({ queryKey: [APPROVAL_STATES_KEY] });
      await copy(approvalUrl(res.token));
    },
    onError: () => toast.error("Couldn't create the link. Try again."),
  });

  if (!q.data || !q.data.ok) return null;
  const { enabled, approval } = q.data;
  if (!enabled) {
    if (!isDraft || !canEdit) return null;
    return (
      <section className="rounded-xl border border-border bg-bg-elevated p-4">
        <h2 className="text-sm font-semibold text-text">Client approval</h2>
        <p className="mt-1 text-xs text-text-muted">
          Send a draft to your client for a yes or a change request, with your branding.
        </p>
        <Link href={dash("billing")} className="mt-2 inline-block text-xs font-medium text-accent hover:underline">
          Available on Agency
        </Link>
      </section>
    );
  }
  if (!approval && !(isDraft && canEdit)) return null;

  return (
    <section className="rounded-xl border border-border bg-bg-elevated p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-text">Client approval</h2>
        {approval ? (
          <span
            className={cn(
              "inline-flex h-5 items-center rounded-md px-1.5 text-xs font-medium",
              TONE[approval.status],
            )}
          >
            {LABEL[approval.status]}
          </span>
        ) : null}
      </div>
      {approval?.status === "approved" ? (
        <p className="mt-2 text-xs text-text-muted">
          {approval.reviewerName ? `${approval.reviewerName} approved this.` : "Your client approved this."}{" "}
          Schedule it when you're ready.
        </p>
      ) : null}
      {approval?.status === "changes_requested" ? (
        <p className="mt-2 whitespace-pre-wrap rounded-lg bg-bg-muted p-2.5 text-[13px] text-text">
          {approval.comment}
          {approval.reviewerName ? (
            <span className="mt-1 block text-xs text-text-muted">{approval.reviewerName}</span>
          ) : null}
        </p>
      ) : null}
      {approval?.status === "pending" ? (
        <p className="mt-2 text-xs text-text-muted">Waiting for your client to open the link.</p>
      ) : null}
      <div className="mt-3 flex flex-wrap gap-2">
        {approval ? (
          <button
            type="button"
            onClick={() => void copy(approvalUrl(approval.token))}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-bg-elevated px-3 text-xs font-medium text-text hover:bg-bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
          >
            <Copy className="size-3.5" aria-hidden /> Copy link
          </button>
        ) : null}
        {isDraft && canEdit ? (
          <button
            type="button"
            disabled={create.isPending}
            onClick={() => create.mutate()}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-accent px-3 text-xs font-medium text-accent-foreground hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 disabled:opacity-60"
          >
            <Link2 className="size-3.5" aria-hidden />
            {approval ? "New link" : "Get approval link"}
          </button>
        ) : null}
      </div>
      {approval && isDraft ? (
        <p className="mt-2 text-[11px] text-text-subtle">
          A new link replaces the old one. Social0 doesn't email your client; send the link yourself.
        </p>
      ) : null}
    </section>
  );
}

async function copy(url: string) {
  try {
    await navigator.clipboard.writeText(url);
    toast.success("Approval link copied. Send it to your client.", { icon: <Check className="size-4" /> });
  } catch {
    toast.info(url);
  }
}
