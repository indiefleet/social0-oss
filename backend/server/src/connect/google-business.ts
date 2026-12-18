import crypto from "crypto";
import { and, eq, isNull } from "drizzle-orm";
import { decrypt, encrypt, encryptToken, sanitizeReturnToPath } from "@social0/shared";
import { db } from "../db/index.js";
import { connectedAccounts } from "../db/schema.js";
import { withReconnectedAt } from "../lib/account-reconnect.js";
import { appUrlForPath, getConnectCallbackBaseUrl } from "../lib/app-url.js";
import { queueAgencyExtraAccountsSync } from "../lib/extra-accounts.js";
import {
  GOOGLE_BUSINESS_SCOPE,
  isGoogleBusinessEnabled,
  listGoogleBusinessLocations,
} from "../lib/google-business/client.js";
import { AppRequest, RouteResponse } from "../lib/http/http.js";
import { assertOAuthCallbackSession } from "../lib/oauth-callback-session.js";
import { redirectWithOAuthConnectBinding } from "../lib/oauth-connect-binding.js";
import { checkAccountLimits, syncConnectedAccountsToLimit } from "../lib/plan-limits.js";
import { enforceRateLimit, oauthLimiter } from "../lib/ratelimit.js";
import { safeRedirect, rethrowRouteRedirect } from "../lib/redirect.js";
import { getRouteSession } from "../lib/session.js";

const redirectUri = () => `${getConnectCallbackBaseUrl()}/api/connect/google_business/callback`;
const errorPath = (code: string) =>
  `/dashboard/connections?error=${encodeURIComponent(code)}&platform=google_business`;
const fail = (code: string) => safeRedirect(errorPath(code), "/dashboard/connections");

function credentials() {
  const id = process.env.GOOGLE_BUSINESS_CLIENT_ID;
  const secret = process.env.GOOGLE_BUSINESS_CLIENT_SECRET;
  return isGoogleBusinessEnabled() && id && secret ? { id, secret } : null;
}

export async function googleBusinessStart(req: AppRequest) {
  const bounce = (code: string) => RouteResponse.redirect(appUrlForPath(errorPath(code), req));
  const app = credentials();
  if (!app) return bounce("Google Business Profile isn't available yet.");
  const session = await getRouteSession();
  if (!session) {
    return RouteResponse.redirect(appUrlForPath("/auth?callbackUrl=%2Fdashboard%2Fconnections", req));
  }
  const { requireWorkspacePermissionForUser } = await import("../lib/workspace/session.js");
  const ws = await requireWorkspacePermissionForUser(session.user.id, "manage_connections");
  if (!ws.ok) return bounce(ws.error);
  const rate = await enforceRateLimit(oauthLimiter, session.user.id);
  if (!rate.allowed) return bounce("rate_limited");

  const returnTo = sanitizeReturnToPath(req.parsedUrl.searchParams.get("returnTo"));
  const state = encrypt({
    userId: ws.ctx.resourceUserId,
    // Who started it: only they may finish it (see assertOAuthCallbackSession).
    by: session.user.id,
    workspaceId: ws.ctx.workspaceId,
    platform: "google_business",
    expiresAt: Date.now() + 10 * 60 * 1000,
    ...(returnTo && { returnTo }),
  });
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", app.id);
  url.searchParams.set("redirect_uri", redirectUri());
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", GOOGLE_BUSINESS_SCOPE);
  url.searchParams.set("state", state);
  // offline + consent: Google only returns a refresh token with both.
  url.searchParams.set("access_type", "offline");
  url.searchParams.set("prompt", "consent select_account");
  return redirectWithOAuthConnectBinding(url.toString(), session.user.id, "google_business");
}

export async function googleBusinessCallback(req: AppRequest) {
  const app = credentials();
  const params = new URL(req.url).searchParams;
  const code = params.get("code");
  const rawState = params.get("state");
  if (!app) return fail("oauth_failed");
  if (params.get("error")) return fail("oauth_failed");
  if (!code || !rawState) return fail("invalid_callback");

  try {
    let state: Record<string, unknown>;
    try {
      state = decrypt(rawState);
    } catch {
      return fail("invalid_state");
    }
    const userId = state.userId as string;
    if (state.platform !== "google_business" || !userId) return fail("invalid_state");
    if (!(Number(state.expiresAt) > Date.now())) return fail("verifier_expired");
    const workspaceId = typeof state.workspaceId === "string" ? state.workspaceId : null;
    await assertOAuthCallbackSession(req, userId, "google_business", state.by);

    const res = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        client_id: app.id,
        client_secret: app.secret,
        redirect_uri: redirectUri(),
      }),
      signal: AbortSignal.timeout(10_000),
    });
    const token = (await res.json().catch(() => ({}))) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
      scope?: string;
    };
    if (!res.ok || !token.access_token) return fail("oauth_failed");
    // Google lets people untick the permission on the consent screen.
    if (!token.scope?.split(" ").includes(GOOGLE_BUSINESS_SCOPE) || !token.refresh_token) {
      return fail("Allow Social0 to manage your Business Profile, then connect again.");
    }

    const locations = await listGoogleBusinessLocations(token.access_token);
    if (locations.length === 0) return fail("No Business Profile locations found on this Google account.");

    const scope = workspaceId
      ? eq(connectedAccounts.workspaceId, workspaceId)
      : isNull(connectedAccounts.workspaceId);
    let connected = 0;
    let limitReason: string | null = null;
    // shortcut: every location becomes an account, up to the plan limit; add a picker
    // (like facebook-select) if people with many locations want to choose.
    for (const location of locations) {
      const existing = await db.query.connectedAccounts.findFirst({
        where: and(
          eq(connectedAccounts.userId, userId),
          eq(connectedAccounts.platform, "google_business"),
          eq(connectedAccounts.platformUserId, location.name),
          scope,
        ),
      });
      if (!existing) {
        const limit = await checkAccountLimits(userId, "google_business");
        if (!limit.allowed) {
          limitReason = limit.reason ?? "You need an active plan to connect accounts and post content.";
          continue;
        }
      }
      const id = existing?.id ?? crypto.randomUUID();
      const values = {
        platformUsername: location.title,
        encryptedAccessToken: encryptToken(token.access_token, id),
        encryptedRefreshToken: encryptToken(token.refresh_token, id),
        tokenExpiresAt: new Date(Date.now() + (token.expires_in || 3600) * 1000),
        tokenStatus: "active" as const,
      };
      if (existing) {
        await db
          .update(connectedAccounts)
          .set({
            ...values,
            platformMetadata: withReconnectedAt({ ...(existing.platformMetadata as object) }),
            updatedAt: new Date(),
          })
          .where(eq(connectedAccounts.id, existing.id));
      } else {
        await db.insert(connectedAccounts).values({
          id,
          userId,
          workspaceId,
          platform: "google_business",
          platformUserId: location.name,
          isActive: true,
          ...values,
        });
      }
      connected++;
    }
    if (connected === 0) {
      const path = `/dashboard/connections?error=limit_reached&message=${encodeURIComponent(limitReason!)}`;
      return safeRedirect(path, "/dashboard/connections");
    }
    await syncConnectedAccountsToLimit(userId).catch(() => {});
    queueAgencyExtraAccountsSync(userId, "connect");

    const success =
      sanitizeReturnToPath(state.returnTo as string | undefined) ??
      "/dashboard/connections?connected=google_business";
    return safeRedirect(success, success);
  } catch (err) {
    rethrowRouteRedirect(err);
    console.error("Google Business callback error:", err);
    return fail("oauth_failed");
  }
}
