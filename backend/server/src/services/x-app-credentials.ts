/**
 * "Use your own X app" (bring your own key, Agency only): the owner's X
 * developer app credentials (OAuth 2.0 client id + secret).
 *
 * Rules, all enforced here (the routes are a thin HTTP layer):
 * - Agency only, on the workspace resource owner's plan; one app per owner.
 * - Every lookup is scoped to the owner (`user_id`): another user's id is a 404.
 * - The secret is never returned or logged: responses carry `keyLast4` only.
 * - Save / rotate / delete / invalid write `security_events` (no key material).
 * - Behind `X_BYOK_ENABLED` (off by default).
 */
import crypto from "node:crypto";
import { and, count, eq } from "drizzle-orm";
import { z } from "zod";
import { decryptToken, encryptToken } from "@social0/shared";
import { probeXOAuth2Client } from "@social0/shared/lib/x-oauth2";
import { db } from "../db/index.js";
import { connectedAccounts, xAppCredentials } from "../db/schema.js";
import { getConnectCallbackBaseUrl } from "../lib/app-url.js";
import { getSubscriptionForUser } from "../lib/subscription.js";
import { isForeignKeyViolation, isUniqueViolation } from "../lib/pg-errors.js";
import {
  X_APP_STATUS_MESSAGES,
  isXByokEnabled,
  recordXAppSecurityEvent,
  setXAppCredentialStatus,
  type XAppCredentialStatus,
} from "../lib/x-auth.js";

/** Who is acting, for whom (Teams: an Admin may manage the owner's app). */
export type XAppActor = {
  actorUserId: string;
  resourceUserId: string;
  ipAddress?: string | null;
  userAgent?: string | null;
};

export type XAppCredentialDto = {
  id: string;
  label: string;
  status: XAppCredentialStatus;
  /** Last 4 characters of the client ID; nothing else of either key is ever sent. */
  keyLast4: string;
  lastVerifiedAt: string | null;
  /** User-facing reason when not active. */
  statusMessage: string | null;
  createdAt: string;
  updatedAt: string;
  /** X accounts currently connected through this app. */
  accountCount: number;
};

export type XAppStateDto = {
  enabled: boolean;
  /** The owner is on Agency. */
  eligible: boolean;
  /** Add this exact URL as a Callback URI in the X app's OAuth 2.0 settings. */
  callbackUrl: string;
  credential: XAppCredentialDto | null;
  /** With `?accountId=`: which app that X account posts through. */
  account: { id: string; xApp: "own" | "social0" } | null;
};

export class XAppError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "XAppError";
    this.status = status;
    this.code = code;
  }
}

export const X_APP_CALLBACK_PATH = "/api/connect/twitter_x/oauth2/callback";

export function xAppCallbackUrl(): string {
  return `${getConnectCallbackBaseUrl()}${X_APP_CALLBACK_PATH}`;
}

/** Invisible characters pasted along with a key (zero-width, bidi marks). */
const INVISIBLE_CHARS = /[\u200B-\u200D\uFEFF\u202A-\u202E]/g;
const clean = (v: unknown) => (typeof v === "string" ? v.replace(INVISIBLE_CHARS, "").trim() : v);

const clientIdSchema = z.preprocess(
  clean,
  z
    .string({ required_error: "Client ID is required" })
    .min(10, "That doesn't look like an X OAuth 2.0 Client ID")
    .max(200, "That doesn't look like an X OAuth 2.0 Client ID")
    .regex(/^[A-Za-z0-9_\-:.]+$/, "That doesn't look like an X OAuth 2.0 Client ID"),
);
const clientSecretSchema = z.preprocess(
  clean,
  z
    .string({ required_error: "Client Secret is required" })
    .min(20, "That doesn't look like an X OAuth 2.0 Client Secret")
    .max(200, "That doesn't look like an X OAuth 2.0 Client Secret")
    .regex(/^[\x21-\x7E]+$/, "That doesn't look like an X OAuth 2.0 Client Secret"),
);
const labelSchema = z.preprocess(
  clean,
  z.string().min(1).max(60, "Keep the name under 60 characters"),
);

export const saveXAppSchema = z
  .object({
    label: labelSchema.optional(),
    clientId: clientIdSchema,
    clientSecret: clientSecretSchema,
  })
  .strict();

export const updateXAppSchema = z
  .object({
    label: labelSchema.optional(),
    clientId: clientIdSchema.optional(),
    clientSecret: clientSecretSchema.optional(),
  })
  .strict()
  .refine((v) => (v.clientId === undefined) === (v.clientSecret === undefined), {
    message: "Enter both the Client ID and the Client Secret",
  });

const DEFAULT_LABEL = "My X app";

/** Not on, not Agency: refuse before touching anything. */
export async function assertXAppAllowed(resourceUserId: string): Promise<void> {
  if (!isXByokEnabled()) {
    throw new XAppError(404, "not_enabled", "Using your own X app is not available.");
  }
  const { tier } = await getSubscriptionForUser(resourceUserId);
  if (tier !== "agency") {
    throw new XAppError(
      403,
      "agency_required",
      "Using your own X app is part of the Agency plan.",
    );
  }
}

type CredentialRow = typeof xAppCredentials.$inferSelect;

async function accountCountFor(credentialId: string): Promise<number> {
  const [row] = await db
    .select({ value: count() })
    .from(connectedAccounts)
    .where(eq(connectedAccounts.xAppCredentialId, credentialId));
  return Number(row?.value ?? 0);
}

export function toXAppDto(row: CredentialRow, accountCount: number): XAppCredentialDto {
  return {
    id: row.id,
    label: row.label,
    status: row.status,
    keyLast4: row.keyLast4,
    lastVerifiedAt: row.lastVerifiedAt?.toISOString() ?? null,
    statusMessage: row.status === "active" ? null : X_APP_STATUS_MESSAGES[row.status],
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    accountCount,
  };
}

async function ownCredential(resourceUserId: string): Promise<CredentialRow | null> {
  const [row] = await db
    .select()
    .from(xAppCredentials)
    .where(eq(xAppCredentials.userId, resourceUserId))
    .limit(1);
  return row ?? null;
}

/** The owner's credential by id; another user's id (or a bad uuid) is a 404. */
export async function ownCredentialById(
  resourceUserId: string,
  credentialId: string,
): Promise<CredentialRow> {
  const parsed = z.string().uuid().safeParse(credentialId);
  if (!parsed.success) throw new XAppError(404, "not_found", "X app not found.");
  const [row] = await db
    .select()
    .from(xAppCredentials)
    .where(and(eq(xAppCredentials.id, parsed.data), eq(xAppCredentials.userId, resourceUserId)))
    .limit(1);
  if (!row) throw new XAppError(404, "not_found", "X app not found.");
  return row;
}

export async function getXAppState(
  resourceUserId: string,
  scope: { accountId?: string | null },
): Promise<XAppStateDto> {
  const enabled = isXByokEnabled();
  const base: XAppStateDto = {
    enabled,
    eligible: false,
    callbackUrl: xAppCallbackUrl(),
    credential: null,
    account: null,
  };
  if (!enabled) return base;
  const { tier } = await getSubscriptionForUser(resourceUserId);
  const row = await ownCredential(resourceUserId);
  let account: XAppStateDto["account"] = null;
  if (scope.accountId && z.string().uuid().safeParse(scope.accountId).success) {
    const [acc] = await db
      .select({ id: connectedAccounts.id, xAppCredentialId: connectedAccounts.xAppCredentialId })
      .from(connectedAccounts)
      .where(
        and(
          eq(connectedAccounts.id, scope.accountId),
          eq(connectedAccounts.userId, resourceUserId),
          eq(connectedAccounts.platform, "twitter_x"),
        ),
      )
      .limit(1);
    if (acc) account = { id: acc.id, xApp: acc.xAppCredentialId ? "own" : "social0" };
  }
  return {
    ...base,
    eligible: tier === "agency",
    credential: row ? toXAppDto(row, await accountCountFor(row.id)) : null,
    account,
  };
}

/** X answer to the cheap client check, as an error when it is a no. */
async function probeOrThrow(clientId: string, clientSecret: string): Promise<boolean> {
  const result = await probeXOAuth2Client({
    client: { clientId, clientSecret },
    redirectUri: xAppCallbackUrl(),
  });
  if (result === "invalid") {
    throw new XAppError(
      400,
      "keys_rejected",
      "X rejected this Client ID and Client Secret. Copy both again from the Keys and tokens page of your app at console.x.com (OAuth 2.0 Client ID and Client Secret, not the API Key).",
    );
  }
  return result === "valid";
}

/** First save. A second app for the same owner is refused (update it instead). */
export async function createXAppCredential(
  actor: XAppActor,
  rawInput: unknown,
): Promise<{ credential: XAppCredentialDto; verified: boolean }> {
  await assertXAppAllowed(actor.resourceUserId);
  const input = saveXAppSchema.parse(rawInput);
  if (await ownCredential(actor.resourceUserId)) {
    throw new XAppError(409, "already_exists", "You already saved an X app. Update its keys instead.");
  }
  const verified = await probeOrThrow(input.clientId, input.clientSecret);
  const id = crypto.randomUUID();
  const now = new Date();
  let row: CredentialRow | undefined;
  try {
    [row] = await db
      .insert(xAppCredentials)
      .values({
        id,
        userId: actor.resourceUserId,
        label: input.label ?? DEFAULT_LABEL,
        authMode: "oauth2",
        encryptedClientId: encryptToken(input.clientId, id),
        encryptedClientSecret: encryptToken(input.clientSecret, id),
        keyLast4: input.clientId.slice(-4),
        status: "active",
        lastVerifiedAt: verified ? now : null,
        createdAt: now,
        updatedAt: now,
      })
      .returning();
  } catch (e) {
    if (isUniqueViolation(e)) {
      throw new XAppError(409, "already_exists", "You already saved an X app. Update its keys instead.");
    }
    throw e;
  }
  if (!row) throw new Error("x_app_credentials insert returned no row");
  await recordXAppSecurityEvent({
    userId: actor.resourceUserId,
    actorUserId: actor.actorUserId,
    eventType: "x_app_credential.save",
    credentialId: row.id,
    keyLast4: row.keyLast4,
    ipAddress: actor.ipAddress,
    userAgent: actor.userAgent,
  });
  return { credential: toXAppDto(row, 0), verified };
}

/**
 * Rename and/or rotate the keys. New keys are checked with X first and put
 * the app back to active. A new Client ID means tokens issued to the old one
 * cannot be refreshed: those accounts are marked to reconnect.
 */
export async function updateXAppCredential(
  actor: XAppActor,
  credentialId: string,
  rawInput: unknown,
): Promise<{ credential: XAppCredentialDto; verified: boolean; accountsToReconnect: number }> {
  await assertXAppAllowed(actor.resourceUserId);
  const input = updateXAppSchema.parse(rawInput);
  const current = await ownCredentialById(actor.resourceUserId, credentialId);
  const now = new Date();

  if (input.clientId === undefined || input.clientSecret === undefined) {
    const [row] = await db
      .update(xAppCredentials)
      .set({ label: input.label ?? current.label, updatedAt: now })
      .where(and(eq(xAppCredentials.id, current.id), eq(xAppCredentials.userId, actor.resourceUserId)))
      .returning();
    return {
      credential: toXAppDto(row ?? current, await accountCountFor(current.id)),
      verified: false,
      accountsToReconnect: 0,
    };
  }

  const verified = await probeOrThrow(input.clientId, input.clientSecret);
  const [row] = await db
    .update(xAppCredentials)
    .set({
      label: input.label ?? current.label,
      encryptedClientId: encryptToken(input.clientId, current.id),
      encryptedClientSecret: encryptToken(input.clientSecret, current.id),
      keyLast4: input.clientId.slice(-4),
      status: "active",
      lastError: null,
      statusNotified: null,
      lastVerifiedAt: verified ? now : null,
      updatedAt: now,
    })
    .where(and(eq(xAppCredentials.id, current.id), eq(xAppCredentials.userId, actor.resourceUserId)))
    .returning();
  if (!row) throw new XAppError(404, "not_found", "X app not found.");

  // Same client id = a rotated secret: tokens stay valid. A different app
  // cannot refresh the old app's tokens, so those accounts must reconnect.
  // An unreadable old client id counts as a different app.
  let sameClient: boolean;
  try {
    sameClient = decryptToken(current.encryptedClientId, current.id) === input.clientId;
  } catch {
    sameClient = false;
  }
  let accountsToReconnect = 0;
  if (!sameClient) {
    const marked = await db
      .update(connectedAccounts)
      // Drop the old app's grant too: its access token stays valid at X for
      // up to 2 hours, and the resolver would keep posting (and billing)
      // through the app the owner just replaced. No refresh token + past
      // expiry = reconnect, with no call to X.
      .set({ tokenStatus: "expired", tokenExpiresAt: new Date(0), encryptedRefreshToken: null, updatedAt: now })
      .where(eq(connectedAccounts.xAppCredentialId, current.id))
      .returning({ id: connectedAccounts.id });
    accountsToReconnect = marked.length;
  }

  await recordXAppSecurityEvent({
    userId: actor.resourceUserId,
    actorUserId: actor.actorUserId,
    eventType: "x_app_credential.rotate",
    credentialId: row.id,
    keyLast4: row.keyLast4,
    ipAddress: actor.ipAddress,
    userAgent: actor.userAgent,
  });
  return {
    credential: toXAppDto(row, await accountCountFor(row.id)),
    verified,
    accountsToReconnect,
  };
}

/**
 * Retry after invalid / out of credits / revoked: check the stored keys with
 * X again and put the app back in service. Credits cannot be read without a
 * billed call, so "out of credits" is retried by the next real X call.
 */
export async function retryXAppCredential(
  actor: XAppActor,
  credentialId: string,
): Promise<{ credential: XAppCredentialDto; verified: boolean }> {
  await assertXAppAllowed(actor.resourceUserId);
  const current = await ownCredentialById(actor.resourceUserId, credentialId);
  let clientId: string;
  let clientSecret: string;
  try {
    clientId = decryptToken(current.encryptedClientId, current.id);
    clientSecret = decryptToken(current.encryptedClientSecret, current.id);
  } catch {
    throw new XAppError(409, "keys_unreadable", "Your X app's keys could not be read. Update them.");
  }
  let verified: boolean;
  try {
    verified = await probeOrThrow(clientId, clientSecret);
  } catch (e) {
    if (e instanceof XAppError && e.code === "keys_rejected") {
      await setXAppCredentialStatus(current.id, "invalid", "X rejected the keys on retry");
    }
    throw e;
  }
  await setXAppCredentialStatus(current.id, "active", null, { verified });
  const row = await ownCredentialById(actor.resourceUserId, credentialId);
  return { credential: toXAppDto(row, await accountCountFor(row.id)), verified };
}

/**
 * Remove the app. Refused while X accounts still post through it: they would
 * have no way to post (and must never silently move to Social0's app).
 */
export async function deleteXAppCredential(actor: XAppActor, credentialId: string): Promise<void> {
  // Removing keys is always allowed, even off the flag or off Agency.
  const current = await ownCredentialById(actor.resourceUserId, credentialId);
  const attached = await accountCountFor(current.id);
  if (attached > 0) {
    throw new XAppError(
      409,
      "in_use",
      `${attached} X account${attached === 1 ? " still posts" : "s still post"} through this app. Switch ${attached === 1 ? "it" : "them"} back to Social0's X app or disconnect ${attached === 1 ? "it" : "them"} first.`,
    );
  }
  let deleted: Array<{ id: string }>;
  try {
    deleted = await db
      .delete(xAppCredentials)
      .where(and(eq(xAppCredentials.id, current.id), eq(xAppCredentials.userId, actor.resourceUserId)))
      .returning({ id: xAppCredentials.id });
  } catch (e) {
    // An account connected through it in the meantime (the FK is RESTRICT).
    if (isForeignKeyViolation(e)) {
      throw new XAppError(409, "in_use", "An X account was just connected through this app. Switch it back first.");
    }
    throw e;
  }
  if (!deleted.length) throw new XAppError(404, "not_found", "X app not found.");
  await recordXAppSecurityEvent({
    userId: actor.resourceUserId,
    actorUserId: actor.actorUserId,
    eventType: "x_app_credential.delete",
    credentialId: current.id,
    keyLast4: current.keyLast4,
    ipAddress: actor.ipAddress,
    userAgent: actor.userAgent,
  });
}
