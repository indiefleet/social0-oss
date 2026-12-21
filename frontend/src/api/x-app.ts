/**
 * "Use your own X app" (Agency): the owner's X developer app keys.
 * REST, session cookie only (`backend/server/src/routes/api/x-app.ts`).
 * The server never sends a key back: only its last 4 characters.
 */
import { apiUrl, fetchApi } from "@/lib/fetch-api";

/** Off unless `VITE_X_BYOK_ENABLED` is exactly "true" (the server has its own `X_BYOK_ENABLED`). */
export const X_BYOK_UI_ENABLED = import.meta.env.VITE_X_BYOK_ENABLED === "true";

export type XAppStatus = "active" | "invalid" | "no_credits" | "revoked";

export type XAppCredential = {
  id: string;
  label: string;
  status: XAppStatus;
  keyLast4: string;
  lastVerifiedAt: string | null;
  statusMessage: string | null;
  createdAt: string;
  updatedAt: string;
  accountCount: number;
};

export type XAppState = {
  enabled: boolean;
  eligible: boolean;
  callbackUrl: string;
  credential: XAppCredential | null;
  account: { id: string; xApp: "own" | "social0" } | null;
};

export const xAppQueryKey = (accountId: string | null) =>
  ["connections", "x-app", accountId ?? "none"] as const;

async function readError(res: Response, fallback: string): Promise<string> {
  const body = (await res.json().catch(() => ({}))) as { error?: string };
  return body.error || fallback;
}

export async function getXAppState(accountId: string | null): Promise<XAppState> {
  const qs = accountId ? `?accountId=${encodeURIComponent(accountId)}` : "";
  const res = await fetchApi(`/api/x-app/credentials${qs}`);
  if (!res.ok) throw new Error(await readError(res, "Couldn't load your X app."));
  return (await res.json()) as XAppState;
}

type KeysInput = { label?: string; clientId: string; clientSecret: string };

export async function saveXApp(
  input: KeysInput,
): Promise<{ credential: XAppCredential; verified: boolean }> {
  const res = await fetchApi("/api/x-app/credentials", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!res.ok) throw new Error(await readError(res, "Couldn't save your X app."));
  return (await res.json()) as { credential: XAppCredential; verified: boolean };
}

export async function updateXApp(
  id: string,
  input: Partial<KeysInput>,
): Promise<{ credential: XAppCredential; verified: boolean; accountsToReconnect: number }> {
  const res = await fetchApi(`/api/x-app/credentials/${encodeURIComponent(id)}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!res.ok) throw new Error(await readError(res, "Couldn't update your X app."));
  return (await res.json()) as {
    credential: XAppCredential;
    verified: boolean;
    accountsToReconnect: number;
  };
}

export async function retryXApp(
  id: string,
): Promise<{ credential: XAppCredential; verified: boolean }> {
  const res = await fetchApi(`/api/x-app/credentials/${encodeURIComponent(id)}/verify`, {
    method: "POST",
  });
  if (!res.ok) throw new Error(await readError(res, "Couldn't check your X app."));
  return (await res.json()) as { credential: XAppCredential; verified: boolean };
}

export async function deleteXApp(id: string): Promise<void> {
  const res = await fetchApi(`/api/x-app/credentials/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
  if (!res.ok) throw new Error(await readError(res, "Couldn't remove your X app."));
}

/** Browser navigation target: X sign-in through the owner's own app (OAuth 2.0). */
export function xAppConnectUrl(input: {
  credentialId: string;
  accountId?: string | null;
  returnTo?: string | null;
}): string {
  const params = new URLSearchParams({ credentialId: input.credentialId });
  if (input.accountId) params.set("accountId", input.accountId);
  if (input.returnTo) params.set("returnTo", input.returnTo);
  return apiUrl(`/api/connect/twitter_x/oauth2?${params.toString()}`);
}
