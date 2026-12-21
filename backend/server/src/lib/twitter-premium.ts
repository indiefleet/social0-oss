import { db } from "../db/index.js";
import { connectedAccounts } from "../db/schema.js";
import { eq } from "drizzle-orm";
import crypto from "crypto";
import OAuth from "oauth-1.0a";
import { decryptToken } from "@social0/shared";
import { isXByokAccount, noteXByokApiFailure, resolveXAuth, XApiHttpError } from "./x-auth.js";

function getOAuth() {
  const consumerKey = process.env.TWITTER_CONSUMER_KEY;
  const consumerSecret = process.env.TWITTER_CONSUMER_SECRET;
  if (!consumerKey || !consumerSecret) return null;
  return {
    oauth: new OAuth({
      consumer: { key: consumerKey, secret: consumerSecret },
      signature_method: "HMAC-SHA1",
      hash_function(base: string, key: string) {
        return crypto.createHmac("sha1", key).update(base).digest("base64");
      },
    }),
    consumerKey,
    consumerSecret,
  };
}

export type RefreshTwitterPremiumResult =
  | { ok: true; premium: boolean }
  | { ok: false; freeTierBlocked?: boolean };

/**
 * Check X Premium status for a single Twitter account and update DB.
 * Reused by: cron (daily), OAuth callback (on connect), and refresh-premium API.
 */
export async function refreshTwitterPremiumStatus(
  accountId: string,
): Promise<RefreshTwitterPremiumResult | null> {
  const [account] = await db
    .select({
      id: connectedAccounts.id,
      userId: connectedAccounts.userId,
      platform: connectedAccounts.platform,
      encryptedAccessToken: connectedAccounts.encryptedAccessToken,
      encryptedRefreshToken: connectedAccounts.encryptedRefreshToken,
      tokenExpiresAt: connectedAccounts.tokenExpiresAt,
      xAppCredentialId: connectedAccounts.xAppCredentialId,
    })
    .from(connectedAccounts)
    .where(eq(connectedAccounts.id, accountId))
    .limit(1);

  if (!account || account.platform !== "twitter_x") return null;

  // Own X app (OAuth 2.0): same lookup with its bearer token, billed to them.
  if (isXByokAccount(account)) {
    return refreshPremiumWithOwnApp(account);
  }

  const auth = getOAuth();
  if (!auth) return null;

  let accessToken: string;
  let accessSecret: string | null = null;
  try {
    accessToken = decryptToken(account.encryptedAccessToken, account.id);
    if (account.encryptedRefreshToken) {
      accessSecret = decryptToken(account.encryptedRefreshToken, account.id);
    }
  } catch {
    return null;
  }
  if (!accessSecret) return null;

  const url =
    "https://api.twitter.com/2/users/me?user.fields=subscription_type";
  const authHeader = auth.oauth.toHeader(
    auth.oauth.authorize({ url, method: "GET" }, {
      key: accessToken,
      secret: accessSecret,
    }),
  );

  const res = await fetch(url, {
    headers: authHeader as unknown as Record<string, string>,
  });
  return applyPremiumAnswer(accountId, res);
}

type UsersMeAnswer = {
  data?: { subscription_type?: string };
  errors?: Array<{ message?: string; code?: number }>;
};

async function refreshPremiumWithOwnApp(
  account: Parameters<typeof resolveXAuth>[0],
): Promise<RefreshTwitterPremiumResult | null> {
  let auth;
  try {
    auth = await resolveXAuth(account);
  } catch {
    // App not usable or the account needs reconnecting: nothing to learn.
    return null;
  }
  const res = await fetch(
    "https://api.x.com/2/users/me?user.fields=subscription_type",
    {
      headers: { Authorization: `Bearer ${auth.accessToken}` },
      signal: AbortSignal.timeout(10_000),
    },
  ).catch(() => null);
  if (!res) return null;
  if (!res.ok) {
    const body = await res.clone().json().catch(() => ({}));
    await noteXByokApiFailure(auth, new XApiHttpError("", res.status, body));
  }
  return applyPremiumAnswer(account.id, res);
}

async function applyPremiumAnswer(
  accountId: string,
  res: Response,
): Promise<RefreshTwitterPremiumResult | null> {
  const data = (await res.json().catch(() => ({}))) as UsersMeAnswer;

  if (!res.ok || data.errors?.length) {
    const errMsg = data.errors?.[0]?.message ?? "";
    const errCode = data.errors?.[0]?.code;
    const isFreeTier =
      res.status === 403 &&
      (errCode === 453 ||
        /subset of Twitter API|limited.*endpoints|free tier/i.test(errMsg));
    if (isFreeTier) {
      return { ok: false, freeTierBlocked: true };
    }
    return null;
  }

  const subType = data?.data?.subscription_type;
  const premium = subType === "Premium" || subType === "PremiumPlus";

  await db
    .update(connectedAccounts)
    .set({ isTwitterPremium: premium, updatedAt: new Date() })
    .where(eq(connectedAccounts.id, accountId));

  return { ok: true, premium };
}
