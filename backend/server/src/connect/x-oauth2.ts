/**
 * Connect (or reconnect) an X account through its owner's own X app: OAuth
 * 2.0 Authorization Code with PKCE, the app's client id + secret.
 *
 *   GET /api/connect/twitter_x/oauth2?credentialId=&accountId=&returnTo=
 *   GET /api/connect/twitter_x/oauth2/callback   (the Callback URI the user adds to their X app)
 *
 * Social0's own X login stays on OAuth 1.0a (`/api/connect/twitter_x`); the
 * OAuth 2.0 pieces in `@social0/shared/lib/x-oauth2` take the client as an
 * argument so that login can move onto them later.
 *
 * The callback writes the tokens and the app pointer in ONE update, on the
 * account's existing row when it has one (same X user), so its scheduled posts
 * stay attached.
 */
import crypto from "node:crypto";
import { and, eq, isNull, like } from "drizzle-orm";
import {
  decryptToken,
  encryptToken,
  logConnectBlocked,
  sanitizeReturnToPath,
} from "@social0/shared";
import {
  XOAuth2Error,
  buildXOAuth2AuthorizeUrl,
  createXPkcePair,
  exchangeXOAuth2Code,
} from "@social0/shared/lib/x-oauth2";
import { db } from "../db/index.js";
import { connectedAccounts, verification } from "../db/schema.js";
import { reconnectedAtPatch } from "../lib/account-reconnect.js";
import { appUrlForPath } from "../lib/app-url.js";
import { syncSubscriptionForUserId } from "../lib/billing-sync.js";
import { queueAgencyExtraAccountsSync } from "../lib/extra-accounts.js";
import { fetchWithTimeout } from "../lib/fetch-with-timeout.js";
import { AppRequest, RouteResponse } from "../lib/http/http.js";
import { mirrorProfileImageToR2, resolveProfileImageUrl } from "../lib/mirror-profile-image.js";
import { assertOAuthCallbackSession } from "../lib/oauth-callback-session.js";
import { redirectWithOAuthConnectBinding } from "../lib/oauth-connect-binding.js";
import { checkAccountLimits, syncConnectedAccountsToLimit } from "../lib/plan-limits.js";
import { enforceRateLimit, oauthLimiter } from "../lib/ratelimit.js";
import {
  checkReauthIdentity,
  reauthIdentityAllowsUpdate,
  reauthRefusedPath,
} from "../lib/reauth-identity.js";
import { rethrowRouteRedirect, safeRedirect } from "../lib/redirect.js";
import { getRouteSession } from "../lib/session.js";
import {
  X_APP_STATUS_MESSAGES,
  XApiHttpError,
  isXByokEnabled,
  loadXAppClient,
  noteXByokApiFailure,
  setXAppCredentialStatus,
} from "../lib/x-auth.js";
import {
  XAppError,
  assertXAppAllowed,
  ownCredentialById,
  xAppCallbackUrl,
} from "../services/x-app-credentials.js";

const CONNECTIONS = "/dashboard/connections";
/** X authorization codes live 30 seconds; the user may still take minutes on X's consent page. */
const STATE_TTL_MS = 10 * 60 * 1000;
const STATE_ID_RE = /^[0-9a-f]{48}$/;
const identifierFor = (userId: string) => `x_oauth2_${userId}`;

type StatePayload = {
  v: 1;
  /** Workspace resource owner (whose account and app this is). */
  userId: string;
  /** Who started it: only they may finish it (assertOAuthCallbackSession). */
  by: string;
  workspaceId: string | null;
  credentialId: string;
  codeVerifier: string;
  reauthAccountId?: string;
  /** Reconnecting an account already on this app: allowed off Agency / off the flag. */
  ownReconnect?: true;
  returnTo?: string;
};

function connectionsWithError(message: string): string {
  return `${CONNECTIONS}?error=${encodeURIComponent(message)}&platform=twitter_x`;
}

function redirectToApp(path: string, req: Request): RouteResponse {
  return RouteResponse.redirect(appUrlForPath(path, req));
}

export async function xOAuth2Start(req: AppRequest) {
  const session = await getRouteSession();
  if (!session) {
    return redirectToApp("/auth?callbackUrl=%2Fdashboard%2Fconnections", req);
  }
  const { requireWorkspacePermissionForUser } = await import("../lib/workspace/session.js");
  const ws = await requireWorkspacePermissionForUser(session.user.id, "manage_connections");
  if (!ws.ok) return redirectToApp(connectionsWithError(ws.error), req);
  const resourceUserId = ws.ctx.resourceUserId;
  const workspaceId = ws.ctx.workspaceId;

  const rate = await enforceRateLimit(oauthLimiter, session.user.id);
  if (!rate.allowed) return redirectToApp(`${CONNECTIONS}?error=rate_limited`, req);

  const params = req.parsedUrl.searchParams;
  const returnTo = sanitizeReturnToPath(params.get("returnTo")) ?? undefined;

  let credentialId: string;
  try {
    credentialId = (await ownCredentialById(resourceUserId, params.get("credentialId") ?? "")).id;
  } catch (e) {
    const message = e instanceof XAppError ? e.message : "Your X app could not be loaded.";
    return redirectToApp(connectionsWithError(message), req);
  }

  // Reconnect: only an X account in this owner's current workspace.
  let reauthAccountId: string | undefined;
  let ownReconnect = false;
  const accountIdParam = params.get("accountId");
  if (accountIdParam) {
    const { connectionScopeCondition } = await import("../lib/workspace/context.js");
    const [account] = await db
      .select({ id: connectedAccounts.id, xAppCredentialId: connectedAccounts.xAppCredentialId })
      .from(connectedAccounts)
      .where(
        and(
          eq(connectedAccounts.id, accountIdParam),
          eq(connectedAccounts.platform, "twitter_x"),
          connectionScopeCondition({ resourceUserId, workspaceId }),
        ),
      )
      .limit(1)
      .catch(() => []);
    if (!account) return redirectToApp(connectionsWithError("X account not found."), req);
    reauthAccountId = account.id;
    ownReconnect = account.xAppCredentialId === credentialId;
  }

  // New connects need the flag and Agency. Reconnecting an account that is
  // already on this app does not: after a downgrade it is its only way back.
  if (!ownReconnect) {
    if (!isXByokEnabled()) {
      return redirectToApp(connectionsWithError("Using your own X app is not available."), req);
    }
    try {
      await assertXAppAllowed(resourceUserId);
    } catch (e) {
      const message = e instanceof XAppError ? e.message : "Your X app could not be loaded.";
      return redirectToApp(connectionsWithError(message), req);
    }
  }

  const credential = await loadXAppClient(credentialId, resourceUserId).catch(() => null);
  if (!credential) {
    return redirectToApp(connectionsWithError("Your X app's keys could not be read. Update them."), req);
  }

  const pkce = createXPkcePair();
  const stateId = crypto.randomBytes(24).toString("hex");
  const payload: StatePayload = {
    v: 1,
    userId: resourceUserId,
    by: session.user.id,
    workspaceId,
    credentialId,
    codeVerifier: pkce.verifier,
    ...(reauthAccountId ? { reauthAccountId } : {}),
    ...(ownReconnect ? { ownReconnect: true as const } : {}),
    ...(returnTo ? { returnTo } : {}),
  };
  // X caps `state` at 500 characters: it carries only this id; everything
  // else waits here, encrypted, for one use.
  await db.insert(verification).values({
    id: stateId,
    identifier: identifierFor(resourceUserId),
    value: encryptToken(JSON.stringify(payload), stateId),
    expiresAt: new Date(Date.now() + STATE_TTL_MS),
  });

  const authorizeUrl = buildXOAuth2AuthorizeUrl({
    clientId: credential.client.clientId,
    redirectUri: xAppCallbackUrl(),
    state: stateId,
    codeChallenge: pkce.challenge,
  });
  return redirectWithOAuthConnectBinding(authorizeUrl, session.user.id, "twitter_x");
}

/** Take the state row (single use) and read it. Null when missing, expired or tampered with. */
async function consumeState(stateId: string): Promise<StatePayload | null> {
  if (!STATE_ID_RE.test(stateId)) return null;
  const rows = await db
    .delete(verification)
    .where(and(eq(verification.id, stateId), like(verification.identifier, "x_oauth2_%")))
    .returning();
  const row = rows[0];
  if (!row || new Date(row.expiresAt).getTime() < Date.now()) return null;
  try {
    const payload = JSON.parse(decryptToken(row.value, stateId)) as StatePayload;
    if (payload?.v !== 1 || row.identifier !== identifierFor(payload.userId)) return null;
    return payload;
  } catch {
    return null;
  }
}

type XUser = { id: string; username: string | null; profileImageUrl: string | null; premium: boolean | null };

async function fetchXUser(
  accessToken: string,
  credentialId: string,
): Promise<{ ok: true; user: XUser } | { ok: false; message: string }> {
  let res: Response;
  try {
    res = await fetchWithTimeout(
      "https://api.x.com/2/users/me?user.fields=profile_image_url,subscription_type",
      { headers: { Authorization: `Bearer ${accessToken}` } },
    );
  } catch {
    return { ok: false, message: "X did not answer. Try connecting again." };
  }
  const body = (await res.json().catch(() => ({}))) as {
    data?: { id?: string; username?: string; profile_image_url?: string; subscription_type?: string };
  };
  if (!res.ok || !body.data?.id) {
    const byok = await noteXByokApiFailure(
      { mode: "oauth2", accessToken, credentialId },
      new XApiHttpError("", res.status, body),
    );
    return { ok: false, message: byok ?? `X did not return your account (HTTP ${res.status}). Try again.` };
  }
  let profileImageUrl =
    typeof body.data.profile_image_url === "string" ? body.data.profile_image_url : null;
  if (profileImageUrl) {
    profileImageUrl = profileImageUrl.replace(/_normal(\.[a-z]+)?$/i, "_400x400$1");
    if (!/^https:\/\//.test(profileImageUrl)) profileImageUrl = null;
  }
  const sub = body.data.subscription_type;
  return {
    ok: true,
    user: {
      id: body.data.id,
      username: body.data.username ?? null,
      profileImageUrl,
      premium: typeof sub === "string" ? sub === "Premium" || sub === "PremiumPlus" : null,
    },
  };
}

export async function xOAuth2Callback(req: AppRequest) {
  const params = new URL(req.url).searchParams;
  const stateId = params.get("state") ?? "";
  const code = params.get("code");
  const oauthError = params.get("error");

  try {
    const state = await consumeState(stateId);
    if (!state) {
      return safeRedirect(
        connectionsWithError("That X sign-in link expired. Start again from Connections."),
        CONNECTIONS,
      );
    }
    await assertOAuthCallbackSession(req, state.userId, "twitter_x", state.by);

    if (oauthError) {
      const message =
        oauthError === "access_denied"
          ? "X sign-in was cancelled."
          : "X refused the sign-in. Check the Callback URI and app type in your X app, then try again.";
      return safeRedirect(connectionsWithError(message), CONNECTIONS);
    }
    if (!code) {
      return safeRedirect(connectionsWithError("X did not send a sign-in code. Try again."), CONNECTIONS);
    }
    // Same gate as the start: a reconnect of an account already on this app skips it.
    if (!state.ownReconnect) {
      if (!isXByokEnabled()) {
        return safeRedirect(connectionsWithError("Using your own X app is not available."), CONNECTIONS);
      }
      try {
        await assertXAppAllowed(state.userId);
      } catch (e) {
        return safeRedirect(
          connectionsWithError(e instanceof XAppError ? e.message : "Your X app is not available."),
          CONNECTIONS,
        );
      }
    }

    const credential = await loadXAppClient(state.credentialId, state.userId).catch(() => null);
    if (!credential) {
      return safeRedirect(connectionsWithError("Your X app was removed. Save it again first."), CONNECTIONS);
    }

    let tokens;
    try {
      tokens = await exchangeXOAuth2Code({
        client: credential.client,
        code,
        redirectUri: xAppCallbackUrl(),
        codeVerifier: state.codeVerifier,
      });
    } catch (e) {
      if (e instanceof XOAuth2Error && e.kind === "invalid_client") {
        await setXAppCredentialStatus(credential.id, "invalid", e.message);
        return safeRedirect(connectionsWithError(X_APP_STATUS_MESSAGES.invalid), CONNECTIONS);
      }
      console.error("[connect/x-oauth2] token exchange failed:", e instanceof XOAuth2Error ? e.message : "error");
      return safeRedirect(
        connectionsWithError("X did not finish the sign-in. Try connecting again."),
        CONNECTIONS,
      );
    }
    // The client authenticated: the keys are good.
    await setXAppCredentialStatus(credential.id, "active", null, { verified: true });

    if (!tokens.refreshToken) {
      return safeRedirect(
        connectionsWithError("X did not grant offline access, so the account would stop working in 2 hours. Try again and allow access."),
        CONNECTIONS,
      );
    }

    const me = await fetchXUser(tokens.accessToken, credential.id);
    if (!me.ok) return safeRedirect(connectionsWithError(me.message), CONNECTIONS);
    const xUser = me.user;

    const existing = state.reauthAccountId
      ? await db.query.connectedAccounts.findFirst({
          where: and(
            eq(connectedAccounts.id, state.reauthAccountId),
            eq(connectedAccounts.userId, state.userId),
            eq(connectedAccounts.platform, "twitter_x"),
          ),
        })
      : await db.query.connectedAccounts.findFirst({
          where: and(
            eq(connectedAccounts.userId, state.userId),
            eq(connectedAccounts.platform, "twitter_x"),
            eq(connectedAccounts.platformUserId, xUser.id),
            state.workspaceId
              ? eq(connectedAccounts.workspaceId, state.workspaceId)
              : isNull(connectedAccounts.workspaceId),
          ),
        });

    // A reconnect whose account is gone (disconnected while the user was on
    // X) must not become a new connect: an `ownReconnect` state skipped the
    // Agency / flag gate above.
    if (state.reauthAccountId && !existing) {
      return safeRedirect(
        connectionsWithError("That X account is no longer connected. Connect it again from Connections."),
        CONNECTIONS,
      );
    }

    // Reconnect must not move another X account's tokens onto this row.
    if (existing && state.reauthAccountId) {
      const verdict = checkReauthIdentity({
        platform: "twitter_x",
        storedPlatformUserId: existing.platformUserId,
        returnedPlatformUserId: xUser.id,
      });
      if (!reauthIdentityAllowsUpdate(verdict)) {
        console.warn("[connect/x-oauth2] reconnect refused: identity check failed", {
          accountId: existing.id,
          verdict,
        });
        return safeRedirect(reauthRefusedPath("twitter_x", verdict), CONNECTIONS);
      }
    }

    const accountId = existing?.id ?? crypto.randomUUID();
    const profileImageUrl = resolveProfileImageUrl(
      await mirrorProfileImageToR2(xUser.profileImageUrl, {
        userId: state.userId,
        accountId,
        platform: "twitter_x",
      }),
      existing?.profileImageUrl,
    );
    const tokenFields = {
      encryptedAccessToken: encryptToken(tokens.accessToken, accountId),
      encryptedRefreshToken: encryptToken(tokens.refreshToken, accountId),
      tokenExpiresAt: new Date(Date.now() + tokens.expiresIn * 1000),
      tokenStatus: "active" as const,
      scopes: tokens.scope,
      xAppCredentialId: credential.id,
    };

    if (existing) {
      // Tokens + pointer together: no moment where the row holds OAuth 2.0
      // tokens without its app, or OAuth 1.0a tokens with one.
      await db
        .update(connectedAccounts)
        .set({
          ...tokenFields,
          platformUserId: xUser.id,
          platformUsername: xUser.username,
          profileImageUrl,
          ...(xUser.premium === null ? {} : { isTwitterPremium: xUser.premium }),
          // isActive stays as stored: the plan cap owns it.
          platformMetadata: reconnectedAtPatch(),
          updatedAt: new Date(),
        })
        .where(and(eq(connectedAccounts.id, existing.id), eq(connectedAccounts.userId, state.userId)));
    } else {
      let limitCheck = await checkAccountLimits(state.userId, "twitter_x");
      if (!limitCheck.allowed && limitCheck.limitTotal === 0) {
        await syncSubscriptionForUserId(state.userId);
        limitCheck = await checkAccountLimits(state.userId, "twitter_x");
      }
      if (!limitCheck.allowed) {
        const reason =
          limitCheck.reason ?? "You need an active plan to connect accounts and post content.";
        logConnectBlocked(state.userId, "twitter_x", reason, limitCheck.currentTotal, limitCheck.limitTotal);
        return safeRedirect(
          `${CONNECTIONS}?error=limit_reached&message=${encodeURIComponent(reason)}`,
          CONNECTIONS,
        );
      }
      await db.insert(connectedAccounts).values({
        id: accountId,
        userId: state.userId,
        workspaceId: state.workspaceId,
        platform: "twitter_x",
        platformUserId: xUser.id,
        platformUsername: xUser.username,
        profileImageUrl,
        ...tokenFields,
        isTwitterPremium: xUser.premium ?? false,
        isActive: true,
      });
      await syncConnectedAccountsToLimit(state.userId).catch(() => {});
      queueAgencyExtraAccountsSync(state.userId, "connect");
    }

    let target = state.returnTo ?? `${CONNECTIONS}?connected=twitter_x`;
    if (state.reauthAccountId) {
      target = target.includes("?") ? `${target}&reauth=success` : `${target}?reauth=success`;
    }
    return safeRedirect(target, CONNECTIONS);
  } catch (err) {
    rethrowRouteRedirect(err);
    // Name and Postgres code only: a failed query's message lists its params.
    const code =
      err && typeof err === "object" && "code" in err && typeof err.code === "string" ? err.code : null;
    console.error("[connect/x-oauth2] callback error:", err instanceof Error ? err.name : "error", code);
    return safeRedirect(
      connectionsWithError("Connecting through your X app failed. Try again."),
      CONNECTIONS,
    );
  }
}
