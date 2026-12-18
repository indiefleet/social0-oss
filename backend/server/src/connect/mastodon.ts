/**
 * Mastodon connect: the user names their instance, Social0 registers an OAuth
 * app on it, and the callback stores the account's (non-expiring) token.
 */
import crypto from "crypto";
import { and, eq, isNull } from "drizzle-orm";
import { decrypt, decryptToken, encrypt, encryptToken, sanitizeReturnToPath } from "@social0/shared";
import { db } from "../db/index.js";
import { connectedAccounts, verification } from "../db/schema.js";
import { withReconnectedAt } from "../lib/account-reconnect.js";
import { appUrlForPath, getConnectCallbackBaseUrl } from "../lib/app-url.js";
import { queueAgencyExtraAccountsSync } from "../lib/extra-accounts.js";
import { AppRequest, RouteResponse } from "../lib/http/http.js";
import {
  fetchInstanceLimits,
  MASTODON_SCOPES,
  mastodonRequest,
  normalizeInstance,
} from "../lib/mastodon/client.js";
import { mirrorProfileImageToR2, resolveProfileImageUrl } from "../lib/mirror-profile-image.js";
import { redirectWithOAuthConnectBinding } from "../lib/oauth-connect-binding.js";
import { assertOAuthCallbackSession } from "../lib/oauth-callback-session.js";
import { checkAccountLimits, syncConnectedAccountsToLimit } from "../lib/plan-limits.js";
import { enforceRateLimit, oauthLimiter } from "../lib/ratelimit.js";
import { safeRedirect, rethrowRouteRedirect } from "../lib/redirect.js";
import { getRouteSession } from "../lib/session.js";

const STATE_TTL_MS = 10 * 60 * 1000;
const STATE_IDENTIFIER = "mastodon_oauth";

const redirectUri = () => `${getConnectCallbackBaseUrl()}/api/connect/mastodon/callback`;

function fail(code: string) {
  const path = `/dashboard/connections?error=${encodeURIComponent(code)}&platform=mastodon`;
  return safeRedirect(path, "/dashboard/connections");
}

export async function mastodonStart(req: AppRequest) {
  // The browser navigates here, so failures redirect into the app.
  const bounce = (code: string) =>
    RouteResponse.redirect(
      appUrlForPath(`/dashboard/connections?error=${encodeURIComponent(code)}&platform=mastodon`, req),
    );
  const session = await getRouteSession();
  if (!session) {
    return RouteResponse.redirect(appUrlForPath("/auth?callbackUrl=%2Fdashboard%2Fconnections", req));
  }
  const { requireWorkspacePermissionForUser } = await import("../lib/workspace/session.js");
  const ws = await requireWorkspacePermissionForUser(session.user.id, "manage_connections");
  if (!ws.ok) return bounce(ws.error);
  const { resourceUserId, workspaceId } = ws.ctx;
  const rate = await enforceRateLimit(oauthLimiter, session.user.id);
  if (!rate.allowed) return bounce("rate_limited");

  const params = req.parsedUrl.searchParams;
  const returnTo = sanitizeReturnToPath(params.get("returnTo"));
  let instance = params.get("instance") ?? "";
  let reauthAccountId: string | undefined;

  const accountId = params.get("accountId");
  if (params.get("reauth") === "1" && accountId) {
    const { connectionScopeCondition } = await import("../lib/workspace/context.js");
    const [account] = await db
      .select({ platformMetadata: connectedAccounts.platformMetadata })
      .from(connectedAccounts)
      .where(
        and(
          eq(connectedAccounts.id, accountId),
          eq(connectedAccounts.platform, "mastodon"),
          connectionScopeCondition({ resourceUserId, workspaceId }),
        ),
      )
      .limit(1);
    const saved = (account?.platformMetadata as { instance?: unknown } | null)?.instance;
    if (typeof saved === "string") {
      instance = saved;
      reauthAccountId = accountId;
    }
  }

  const host = normalizeInstance(instance);
  if (!host) return bounce("Enter your Mastodon server, like mastodon.social.");

  let app: { client_id?: string; client_secret?: string } | null = null;
  try {
    const res = await mastodonRequest(host, "/api/v1/apps", {
      method: "POST",
      json: {
        client_name: "Social0",
        redirect_uris: redirectUri(),
        scopes: MASTODON_SCOPES,
        website: "https://social0.app",
      },
    });
    if (res.status === 200) app = res.data;
  } catch (err) {
    console.warn("[connect] Mastodon app registration failed", host, err);
  }
  if (!app?.client_id || !app.client_secret) {
    return bounce(`Couldn't reach a Mastodon server at ${host}. Check the address and try again.`);
  }

  // The app secret stays server-side; the state only points at it.
  const stateId = crypto.randomBytes(16).toString("hex");
  await db.insert(verification).values({
    id: stateId,
    identifier: STATE_IDENTIFIER,
    value: encryptToken(
      JSON.stringify({ host, clientId: app.client_id, clientSecret: app.client_secret }),
      stateId,
    ),
    expiresAt: new Date(Date.now() + STATE_TTL_MS),
  });
  const state = encrypt({
    userId: resourceUserId,
    // Who started it: only they may finish it (see assertOAuthCallbackSession).
    by: session.user.id,
    workspaceId,
    platform: "mastodon",
    stateId,
    ...(returnTo && { returnTo }),
    ...(reauthAccountId && { reauthAccountId }),
  });

  const url = new URL(`https://${host}/oauth/authorize`);
  url.searchParams.set("client_id", app.client_id);
  url.searchParams.set("redirect_uri", redirectUri());
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", MASTODON_SCOPES);
  url.searchParams.set("state", state);
  // Adding a second account: show the login form, not the signed-in one.
  url.searchParams.set("force_login", "true");
  return redirectWithOAuthConnectBinding(url.toString(), session.user.id, "mastodon");
}

export async function mastodonCallback(req: AppRequest) {
  const params = new URL(req.url).searchParams;
  const code = params.get("code");
  const rawState = params.get("state");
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
    const stateId = state.stateId as string;
    if (state.platform !== "mastodon" || !userId || !stateId) return fail("invalid_state");
    const workspaceId = typeof state.workspaceId === "string" ? state.workspaceId : null;
    await assertOAuthCallbackSession(req, userId, "mastodon", state.by);

    const [stored] = await db
      .delete(verification)
      .where(and(eq(verification.id, stateId), eq(verification.identifier, STATE_IDENTIFIER)))
      .returning();
    if (!stored || stored.expiresAt < new Date()) return fail("verifier_expired");
    const { host, clientId, clientSecret } = JSON.parse(decryptToken(stored.value, stateId));

    const token = await mastodonRequest(host, "/oauth/token", {
      method: "POST",
      json: {
        grant_type: "authorization_code",
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri(),
        scope: MASTODON_SCOPES,
      },
    });
    const accessToken: string | undefined = token.data?.access_token;
    if (token.status !== 200 || !accessToken) return fail("oauth_failed");

    const me = await mastodonRequest(host, "/api/v1/accounts/verify_credentials", {
      token: accessToken,
    });
    if (me.status !== 200 || !me.data?.id || !me.data.username) return fail("oauth_failed");

    const platformUserId = `${host}:${me.data.id}`;
    const username = `${me.data.username}@${host}`;
    // Display only: the publisher reads the limits again for every post.
    const limits = await fetchInstanceLimits(host).catch(() => null);
    const instanceMetadata = {
      instance: host,
      ...(limits && { maxCharacters: limits.maxCharacters, maxMedia: limits.maxMedia }),
    };

    const scope = workspaceId
      ? eq(connectedAccounts.workspaceId, workspaceId)
      : isNull(connectedAccounts.workspaceId);
    const existing = await db.query.connectedAccounts.findFirst({
      where: and(
        eq(connectedAccounts.userId, userId),
        eq(connectedAccounts.platform, "mastodon"),
        eq(connectedAccounts.platformUserId, platformUserId),
        scope,
      ),
    });
    if (state.reauthAccountId && existing?.id !== state.reauthAccountId) {
      return fail("reauth_account_mismatch");
    }

    const accountId = existing?.id ?? crypto.randomUUID();
    const profileImageUrl = resolveProfileImageUrl(
      await mirrorProfileImageToR2(me.data.avatar ?? null, {
        userId,
        accountId,
        platform: "mastodon",
      }),
      existing?.profileImageUrl,
    );
    const values = {
      platformUsername: username,
      profileImageUrl,
      encryptedAccessToken: encryptToken(accessToken, accountId),
      tokenExpiresAt: null,
      tokenStatus: "active" as const,
    };

    if (existing) {
      await db
        .update(connectedAccounts)
        .set({
          ...values,
          platformMetadata: withReconnectedAt({ ...existing.platformMetadata as object, ...instanceMetadata }),
          updatedAt: new Date(),
        })
        .where(eq(connectedAccounts.id, existing.id));
    } else {
      const limit = await checkAccountLimits(userId, "mastodon");
      if (!limit.allowed) {
        const message = limit.reason ?? "You need an active plan to connect accounts and post content.";
        const path = `/dashboard/connections?error=limit_reached&message=${encodeURIComponent(message)}`;
        return safeRedirect(path, "/dashboard/connections");
      }
      await db.insert(connectedAccounts).values({
        id: accountId,
        userId,
        workspaceId,
        platform: "mastodon",
        platformUserId,
        isActive: true,
        platformMetadata: instanceMetadata,
        ...values,
      });
      await syncConnectedAccountsToLimit(userId).catch(() => {});
      queueAgencyExtraAccountsSync(userId, "connect");
    }

    const success =
      sanitizeReturnToPath(state.returnTo as string | undefined) ??
      "/dashboard/connections?connected=mastodon";
    return safeRedirect(success, success);
  } catch (err) {
    rethrowRouteRedirect(err);
    console.error("Mastodon callback error:", err);
    return fail("oauth_failed");
  }
}
