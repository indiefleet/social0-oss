/**
 * The one way to get credentials for an X call on a connected account.
 *
 * - `connected_accounts.x_app_credential_id` null: Social0's own X app,
 *   OAuth 1.0a, exactly as before (access token + access secret; the consumer
 *   key/secret are read from env where requests are signed).
 * - set: the owner's own X app ("bring your own key", Agency), OAuth 2.0 user
 *   token, refreshed here under the account's refresh lock.
 *
 * A BYOK account never falls back to Social0's app: a missing, foreign or
 * non-active credential THROWS. Falling back would bill Social0 for an account
 * whose owner chose to pay X directly, and send their posts through an app
 * they did not authorize.
 */
import { and, eq, ne } from "drizzle-orm";
import { db } from "../db/instance.js";
import {
  connectedAccounts,
  securityEvents,
  xAppCredentials,
  type XAppCredentialStatus,
} from "../db/schema.js";
import { decryptToken, encryptToken } from "./encryption.js";
import { withTokenRefreshLock } from "./token-refresh-lock.js";
import {
  XOAuth2Error,
  refreshXOAuth2Token,
  type XOAuth2Client,
} from "./x-oauth2.js";
import {
  enforceRateLimit,
  isRateLimitingEnabled,
  isRateLimitingRequired,
  slidingWindowLimiter,
} from "./ratelimit.js";

export type XAuthOAuth1 = { mode: "oauth1"; accessToken: string; accessSecret: string };
export type XAuthOAuth2 = { mode: "oauth2"; accessToken: string; credentialId: string };
export type XAuth = XAuthOAuth1 | XAuthOAuth2;
export type { XAppCredentialStatus };

export type XAuthErrorCode =
  /** OAuth 1.0a row without its access secret. */
  | "missing_secret"
  /** Stored token could not be decrypted. */
  | "decrypt_failed"
  /** The account points at a credential that does not exist or is not its owner's. */
  | "credential_missing"
  /** The owner's X app is invalid / out of credits / revoked. */
  | "credential_inactive"
  /** The X user must connect again (refresh token refused or missing). */
  | "reconnect_required"
  /** X's token endpoint did not answer and the stored access token has expired. */
  | "refresh_unavailable";

export class XAuthError extends Error {
  readonly code: XAuthErrorCode;
  readonly credentialStatus: XAppCredentialStatus | null;
  constructor(
    code: XAuthErrorCode,
    message: string,
    opts: { credentialStatus?: XAppCredentialStatus | null; cause?: unknown } = {},
  ) {
    super(message, opts.cause === undefined ? undefined : { cause: opts.cause });
    this.name = "XAuthError";
    this.code = code;
    this.credentialStatus = opts.credentialStatus ?? null;
  }
}

export const isXAuthError = (e: unknown): e is XAuthError => e instanceof XAuthError;

/** What the resolver needs from a `connected_accounts` row. */
export type XAuthAccount = {
  id: string;
  userId: string;
  encryptedAccessToken: string;
  encryptedRefreshToken: string | null;
  tokenExpiresAt: Date | null;
  xAppCredentialId: string | null;
};

export const isXByokAccount = (a: { xAppCredentialId?: string | null }): boolean =>
  typeof a.xAppCredentialId === "string" && a.xAppCredentialId.length > 0;

/** Refresh this long before X's 2 hour expiry, so a slow publish never carries a dead token. */
const REFRESH_SKEW_MS = 5 * 60 * 1000;

/** User-facing copy per non-active status (no em dashes: shown in the app and in emails). */
export const X_APP_STATUS_MESSAGES: Record<Exclude<XAppCredentialStatus, "active">, string> = {
  invalid:
    "X rejected your X app's client ID or client secret. Update the keys under Connections, then retry.",
  no_credits:
    "Your X app is out of X API credits. Add credits at console.x.com, then retry under Connections.",
  revoked:
    "X has suspended or revoked your X app. Check it at console.x.com, then retry under Connections.",
};

export const X_RECONNECT_MESSAGE =
  "X needs you to reconnect this account through your X app. Open Connections and choose Reconnect.";

function inactiveError(status: XAppCredentialStatus): XAuthError {
  const message =
    status === "active" ? "Your X app is not available." : X_APP_STATUS_MESSAGES[status];
  return new XAuthError("credential_inactive", message, { credentialStatus: status });
}

type LoadedCredential = {
  id: string;
  userId: string;
  status: XAppCredentialStatus;
  client: XOAuth2Client;
};

/**
 * The owner's credential behind an account pointer. Scoped to the account's
 * owner: a pointer at someone else's credential is treated as missing.
 */
export async function loadXAppClient(
  credentialId: string,
  ownerUserId: string,
): Promise<LoadedCredential | null> {
  const [row] = await db
    .select({
      id: xAppCredentials.id,
      userId: xAppCredentials.userId,
      status: xAppCredentials.status,
      encryptedClientId: xAppCredentials.encryptedClientId,
      encryptedClientSecret: xAppCredentials.encryptedClientSecret,
    })
    .from(xAppCredentials)
    .where(and(eq(xAppCredentials.id, credentialId), eq(xAppCredentials.userId, ownerUserId)))
    .limit(1);
  if (!row) return null;
  try {
    return {
      id: row.id,
      userId: row.userId,
      status: row.status,
      client: {
        clientId: decryptToken(row.encryptedClientId, row.id),
        clientSecret: decryptToken(row.encryptedClientSecret, row.id),
      },
    };
  } catch (e) {
    throw new XAuthError("decrypt_failed", "Could not read your X app's keys. Save them again under Connections.", {
      cause: e,
    });
  }
}

/** The resolver's view of one account (fresh read). */
export async function readXAuthAccount(accountId: string): Promise<XAuthAccount | null> {
  const [row] = await db
    .select({
      id: connectedAccounts.id,
      userId: connectedAccounts.userId,
      encryptedAccessToken: connectedAccounts.encryptedAccessToken,
      encryptedRefreshToken: connectedAccounts.encryptedRefreshToken,
      tokenExpiresAt: connectedAccounts.tokenExpiresAt,
      xAppCredentialId: connectedAccounts.xAppCredentialId,
    })
    .from(connectedAccounts)
    .where(eq(connectedAccounts.id, accountId))
    .limit(1);
  return row ?? null;
}

function decryptOr(encrypted: string, aad: string, what: string): string {
  try {
    return decryptToken(encrypted, aad);
  } catch (e) {
    throw new XAuthError("decrypt_failed", `Failed to decrypt X ${what}. Reconnect the account.`, { cause: e });
  }
}

function resolveOAuth1(account: XAuthAccount): XAuthOAuth1 {
  if (!account.encryptedRefreshToken) {
    throw new XAuthError(
      "missing_secret",
      "Twitter account missing access secret. Please reconnect the account.",
    );
  }
  return {
    mode: "oauth1",
    accessToken: decryptOr(account.encryptedAccessToken, account.id, "access token"),
    accessSecret: decryptOr(account.encryptedRefreshToken, account.id, "access secret"),
  };
}

async function markAccountNeedsReconnect(accountId: string, credentialId: string): Promise<void> {
  await db
    .update(connectedAccounts)
    .set({ tokenStatus: "expired", updatedAt: new Date() })
    .where(
      and(eq(connectedAccounts.id, accountId), eq(connectedAccounts.xAppCredentialId, credentialId)),
    );
}

/** Refresh with the lock held. Re-reads the row: another caller may have just rotated it. */
async function refreshOAuth2Unlocked(
  accountId: string,
  credential: LoadedCredential,
  force: boolean,
  seenExpiry: number | null,
): Promise<XAuthOAuth2> {
  const row = await readXAuthAccount(accountId);
  if (!row || row.xAppCredentialId !== credential.id) {
    throw new XAuthError(
      "credential_missing",
      "This X account is no longer connected through your X app. Reconnect it under Connections.",
    );
  }
  const now = Date.now();
  const exp = row.tokenExpiresAt ? new Date(row.tokenExpiresAt).getTime() : null;
  const fresh = exp != null && exp > now + REFRESH_SKEW_MS;
  // Someone refreshed between our read and the lock (the lock fails open).
  // Under force, only a token other than the one that was just rejected counts.
  if (fresh && (!force || exp !== seenExpiry)) {
    return {
      mode: "oauth2",
      accessToken: decryptOr(row.encryptedAccessToken, row.id, "access token"),
      credentialId: credential.id,
    };
  }
  const stillValid = exp != null && exp > now;
  if (!row.encryptedRefreshToken) {
    if (stillValid && !force) {
      return {
        mode: "oauth2",
        accessToken: decryptOr(row.encryptedAccessToken, row.id, "access token"),
        credentialId: credential.id,
      };
    }
    await markAccountNeedsReconnect(row.id, credential.id);
    throw new XAuthError("reconnect_required", X_RECONNECT_MESSAGE);
  }

  const refreshToken = decryptOr(row.encryptedRefreshToken, row.id, "refresh token");
  let tokens;
  try {
    tokens = await refreshXOAuth2Token({ client: credential.client, refreshToken });
  } catch (e) {
    if (e instanceof XOAuth2Error) {
      if (e.kind === "invalid_client") {
        await setXAppCredentialStatus(credential.id, "invalid", e.message);
        throw inactiveError("invalid");
      }
      if (e.kind === "invalid_grant") {
        await markAccountNeedsReconnect(row.id, credential.id);
        throw new XAuthError("reconnect_required", X_RECONNECT_MESSAGE, { cause: e });
      }
    }
    // Transient: the token we hold may still have minutes left.
    if (stillValid && !force) {
      return {
        mode: "oauth2",
        accessToken: decryptOr(row.encryptedAccessToken, row.id, "access token"),
        credentialId: credential.id,
      };
    }
    throw new XAuthError(
      "refresh_unavailable",
      "X did not answer while renewing this account's access. Try again in a few minutes.",
      { cause: e },
    );
  }

  await db
    .update(connectedAccounts)
    .set({
      encryptedAccessToken: encryptToken(tokens.accessToken, row.id),
      // X rotates the refresh token; keep the old one only if it sent none.
      encryptedRefreshToken: tokens.refreshToken
        ? encryptToken(tokens.refreshToken, row.id)
        : row.encryptedRefreshToken,
      tokenExpiresAt: new Date(Date.now() + tokens.expiresIn * 1000),
      tokenStatus: "active",
      updatedAt: new Date(),
    })
    // Only while still on this app: a switch mid-refresh must not be undone.
    .where(and(eq(connectedAccounts.id, row.id), eq(connectedAccounts.xAppCredentialId, credential.id)));

  return { mode: "oauth2", accessToken: tokens.accessToken, credentialId: credential.id };
}

async function resolveOAuth2(
  account: XAuthAccount & { xAppCredentialId: string },
  opts: { forceRefresh?: boolean },
): Promise<XAuthOAuth2> {
  const credential = await loadXAppClient(account.xAppCredentialId, account.userId);
  if (!credential) {
    throw new XAuthError(
      "credential_missing",
      "The X app this account was connected through is gone. Reconnect the account under Connections.",
    );
  }
  if (credential.status !== "active") throw inactiveError(credential.status);

  const force = opts.forceRefresh === true;
  // Under force, "the token X just refused" is the one stored now: the
  // caller's row may predate a refresh this same caller triggered (publish
  // resolves, refreshes, then retries a 401 with its original snapshot), and
  // judging by that stale expiry would hand back the refused token.
  const current = force ? await readXAuthAccount(account.id) : account;
  const expiresAt = current?.tokenExpiresAt ?? null;
  const exp = expiresAt ? new Date(expiresAt).getTime() : null;
  if (!force && exp != null && exp > Date.now() + REFRESH_SKEW_MS) {
    return {
      mode: "oauth2",
      accessToken: decryptOr(account.encryptedAccessToken, account.id, "access token"),
      credentialId: credential.id,
    };
  }

  const outcome = await withTokenRefreshLock(account.id, () =>
    refreshOAuth2Unlocked(account.id, credential, force, exp),
  );
  if (outcome.refreshed) return outcome.value;
  // Another caller refreshed while we waited: use what it stored.
  const row = await readXAuthAccount(account.id);
  if (!row || row.xAppCredentialId !== credential.id) {
    throw new XAuthError(
      "credential_missing",
      "This X account is no longer connected through your X app. Reconnect it under Connections.",
    );
  }
  return {
    mode: "oauth2",
    accessToken: decryptOr(row.encryptedAccessToken, row.id, "access token"),
    credentialId: credential.id,
  };
}

/**
 * Credentials for one X call on this account. See the file comment; throws
 * `XAuthError` and never falls back from a BYOK account to Social0's app.
 * `forceRefresh` (BYOK only): X just refused the access token.
 */
export async function resolveXAuth(
  account: XAuthAccount,
  opts: { forceRefresh?: boolean } = {},
): Promise<XAuth> {
  const credentialId = account.xAppCredentialId;
  if (typeof credentialId === "string" && credentialId.length > 0) {
    return resolveOAuth2({ ...account, xAppCredentialId: credentialId }, opts);
  }
  return resolveOAuth1(account);
}

/** `resolveXAuth` for callers that only hold the account id. */
export async function resolveXAuthForAccountId(
  accountId: string,
  opts: { forceRefresh?: boolean } = {},
): Promise<XAuth> {
  const account = await readXAuthAccount(accountId);
  if (!account) throw new XAuthError("credential_missing", "Account not found");
  return resolveXAuth(account, opts);
}

/** twitter-api-v2 constructor argument: a bearer string (OAuth 2.0 user token) or the OAuth 1.0a token set. */
export function xUserClientTokens(
  auth: XAuth,
  app: { appKey: string; appSecret: string },
): string | { appKey: string; appSecret: string; accessToken: string; accessSecret: string } {
  if (auth.mode === "oauth2") return auth.accessToken;
  return { appKey: app.appKey, appSecret: app.appSecret, accessToken: auth.accessToken, accessSecret: auth.accessSecret };
}

// ── Credential status ───────────────────────────────────────────────────────

/** An X API failure carrying its HTTP status and JSON body (fetch-based X calls throw this). */
export class XApiHttpError extends Error {
  readonly status: number;
  readonly body: unknown;
  constructor(message: string, status: number, body: unknown) {
    super(message);
    this.name = "XApiHttpError";
    this.status = status;
    this.body = body;
  }
}

/** HTTP status + body of an X error from fetch (`XApiHttpError`) or twitter-api-v2 (`ApiResponseError`). */
export function xErrorStatusAndBody(err: unknown): { status: number; body: unknown } | null {
  if (err instanceof XApiHttpError) return { status: err.status, body: err.body };
  if (err && typeof err === "object") {
    const e = err as { type?: unknown; code?: unknown; data?: unknown; status?: unknown; body?: unknown };
    if (e.type === "response" && typeof e.code === "number") return { status: e.code, body: e.data };
    if (typeof e.status === "number" && "body" in e) return { status: e.status, body: e.body };
  }
  return null;
}

/**
 * The credential status an X API answer proves, if any. Only definite answers
 * count; a 5xx or a timeout never takes an app out of service.
 * - 402 / `problems/credits-depleted`: the app's pay-per-use credits ran out.
 * - 403 `problems/client-forbidden` (app suspended / detached from its project).
 */
export function classifyXByokApiFailure(status: number, body: unknown): XAppCredentialStatus | null {
  const type =
    body && typeof body === "object" && typeof (body as { type?: unknown }).type === "string"
      ? ((body as { type: string }).type)
      : "";
  const title =
    body && typeof body === "object" && typeof (body as { title?: unknown }).title === "string"
      ? ((body as { title: string }).title)
      : "";
  if (status === 402 || /credits-depleted/i.test(type) || /credits\s*depleted/i.test(title)) {
    return "no_credits";
  }
  if (status === 403 && (/client-forbidden/i.test(type) || /client forbidden/i.test(title))) {
    return "revoked";
  }
  return null;
}

/**
 * After a failed X call: when the account is BYOK and the answer proves the
 * app itself is unusable, record that on the credential (which stops further
 * calls and queues the owner's email). Returns the user-facing message to
 * show instead of X's, or null. Never throws.
 */
export async function noteXByokApiFailure(auth: XAuth | null | undefined, err: unknown): Promise<string | null> {
  if (!auth || auth.mode !== "oauth2") return null;
  const http = xErrorStatusAndBody(err);
  if (!http) return null;
  const status = classifyXByokApiFailure(http.status, http.body);
  if (!status || status === "active") return null;
  try {
    await setXAppCredentialStatus(auth.credentialId, status, `X answered HTTP ${http.status}`);
  } catch (e) {
    console.error("[x-auth] could not record X app status", auth.credentialId, String(e));
  }
  return X_APP_STATUS_MESSAGES[status];
}

/**
 * Move a credential to `status`. A change to a non-active status records a
 * security event once; the owner's email goes from the server cron, once per
 * change (`status_notified`). Back to active clears both.
 */
export async function setXAppCredentialStatus(
  credentialId: string,
  status: XAppCredentialStatus,
  lastError: string | null,
  opts: { verified?: boolean } = {},
): Promise<void> {
  const now = new Date();
  if (status === "active") {
    await db
      .update(xAppCredentials)
      .set({
        status,
        lastError: null,
        statusNotified: null,
        updatedAt: now,
        ...(opts.verified ? { lastVerifiedAt: now } : {}),
      })
      .where(eq(xAppCredentials.id, credentialId));
    return;
  }
  // Only a change counts: the event (and the owner's email) is once per change.
  const changed = await db
    .update(xAppCredentials)
    .set({ status, lastError: lastError?.slice(0, 300) ?? null, updatedAt: now })
    .where(and(eq(xAppCredentials.id, credentialId), ne(xAppCredentials.status, status)))
    .returning({ userId: xAppCredentials.userId, keyLast4: xAppCredentials.keyLast4 });
  const row = changed[0];
  if (row && status === "invalid") {
    await recordXAppSecurityEvent({
      userId: row.userId,
      eventType: "x_app_credential.invalid",
      credentialId,
      keyLast4: row.keyLast4,
    }).catch((e: unknown) => console.error("[x-auth] security event failed", String(e)));
  }
}

/** `security_events` row for X app key activity. Metadata never carries a key, only its last 4. */
export async function recordXAppSecurityEvent(input: {
  userId: string;
  eventType:
    | "x_app_credential.save"
    | "x_app_credential.rotate"
    | "x_app_credential.delete"
    | "x_app_credential.invalid";
  credentialId: string;
  keyLast4: string;
  ipAddress?: string | null;
  userAgent?: string | null;
  actorUserId?: string | null;
}): Promise<void> {
  await db.insert(securityEvents).values({
    userId: input.userId,
    eventType: input.eventType,
    ipAddress: input.ipAddress ?? null,
    userAgent: input.userAgent?.slice(0, 300) ?? null,
    metadata: {
      credentialId: input.credentialId,
      keyLast4: input.keyLast4,
      ...(input.actorUserId && input.actorUserId !== input.userId ? { actorUserId: input.actorUserId } : {}),
    },
  });
}

// ── Safety cap for BYOK writes ──────────────────────────────────────────────

/** X writes per user per 24 h on accounts that use their own X app. Env X_BYOK_DAILY_WRITE_CAP. */
export const X_BYOK_DAILY_WRITE_CAP_DEFAULT = 300;

export const xByokDailyWriteCap = (): number => {
  const n = Number(process.env.X_BYOK_DAILY_WRITE_CAP);
  return Number.isInteger(n) && n > 0 ? n : X_BYOK_DAILY_WRITE_CAP_DEFAULT;
};

export const X_BYOK_WRITE_CAP_MESSAGE =
  "Daily limit for posting to X through your own X app reached. Try again tomorrow.";

let byokLimiter: ReturnType<typeof slidingWindowLimiter> | undefined;

/**
 * One X write (post, thread part, reply, DM, like, repost) on a BYOK account.
 * Replaces, for those accounts only, Social0's own X caps: X bills the owner,
 * so this is a runaway guard, not a cost control. Own key prefix, per owner.
 * Null when allowed. Fails closed in production like the other spend caps.
 */
export async function takeXByokWrite(userId: string): Promise<string | null> {
  if (!isRateLimitingEnabled() && !isRateLimitingRequired()) return null;
  if (byokLimiter === undefined) {
    byokLimiter = slidingWindowLimiter(xByokDailyWriteCap(), "24 h", "rl:spend:x_byok_user");
  }
  const result = await enforceRateLimit(byokLimiter, userId);
  if (!result.allowed) {
    console.warn("[x-auth] BYOK daily X write cap refused", { userId });
    return X_BYOK_WRITE_CAP_MESSAGE;
  }
  return null;
}
