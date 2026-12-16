import { rpc } from "@/lib/rpc";
import { fetchApi } from "@/lib/fetch-api";

export type ApprovalStatus = "pending" | "approved" | "changes_requested";

export type ApprovalState = {
  status: ApprovalStatus;
  comment: string | null;
  reviewerName: string | null;
  decidedAt: string | null;
};

type Fail = { ok: false; error: string };

export type MonthlyReport = {
  month: string;
  workspaceName: string | null;
  brand: { name: string | null; logoUrl: string | null };
  totals: { published: number; failed: number; posts: number };
  byPlatform: Array<{ platform: string; published: number; failed: number }>;
  byAccount: Array<{ platform: string; username: string | null; published: number }>;
  posts: Array<{
    content: string;
    publishedAt: string;
    platforms: string[];
    links: Array<{ platform: string; url: string }>;
  }>;
};

export type PublicApproval = {
  status: ApprovalStatus;
  comment: string | null;
  reviewerName: string | null;
  post: {
    content: string;
    scheduledAt: string | null;
    platforms: string[];
    media: Array<{ url: string; mimeType: string }>;
  };
  brand: { name: string | null; logoUrl: string | null };
};

export const APPROVAL_STATES_KEY = "approval-states";

export const createApprovalLink = (postId: string) =>
  rpc<{ ok: true; token: string } | Fail>("agency.createApprovalLink", postId);

export const getPostApproval = (postId: string) =>
  rpc<
    | { ok: true; enabled: boolean; approval: (ApprovalState & { token: string }) | null }
    | Fail
  >("agency.getPostApproval", postId);

export const getApprovalStates = (postIds: string[]) =>
  rpc<{ ok: true; states: Record<string, ApprovalState> } | Fail>(
    "agency.getApprovalStates",
    postIds,
  );

export const getAgencyBrand = () =>
  rpc<{ ok: true; enabled: boolean; name: string | null; logoUrl: string | null } | Fail>(
    "agency.getAgencyBrand",
  );

export const saveAgencyBrand = (input: { name: string; logoUrl: string }) =>
  rpc<{ ok: true } | Fail>("agency.saveAgencyBrand", input);

export const getMonthlyReport = (month: string) =>
  rpc<{ ok: true; report: MonthlyReport } | Fail>("agency.getMonthlyReport", { month });

export const getReportShareLink = () =>
  rpc<{ ok: true; token: string } | Fail>("agency.getReportShareLink");

export const revokeReportShareLink = () =>
  rpc<{ ok: true } | Fail>("agency.revokeReportShareLink");

/** Public (no login) pages: the token in the URL is the credential. */
export async function fetchPublicApproval(token: string): Promise<PublicApproval> {
  const res = await fetchApi(`/api/approvals/public/${encodeURIComponent(token)}`);
  if (!res.ok) throw new Error(res.status === 410 ? "inactive" : "notfound");
  return res.json();
}

export async function submitPublicDecision(
  token: string,
  body: { decision: "approved" | "changes_requested"; reviewerName: string; comment: string },
): Promise<{ ok: true } | { ok: false; error: string }> {
  const res = await fetchApi(`/api/approvals/public/${encodeURIComponent(token)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (res.ok) return { ok: true };
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  return { ok: false, error: data.error ?? "Couldn't save your answer. Try again." };
}

export async function fetchPublicReport(token: string, month: string): Promise<MonthlyReport> {
  const res = await fetchApi(
    `/api/reports/public/${encodeURIComponent(token)}?month=${encodeURIComponent(month)}`,
  );
  if (!res.ok) throw new Error("notfound");
  return res.json();
}
