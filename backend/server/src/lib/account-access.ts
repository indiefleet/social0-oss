import { decryptToken } from "@social0/shared";
import { getValidToken, REFRESHABLE_PLATFORMS } from "./token-refresh.js";
import { readXAuthAccount, resolveXAuth, type XAuth } from "./x-auth.js";

export type ResolvedAccountAccess = {
  accessToken: string;
  accessSecret: string | null;
  /**
   * X only: how to authenticate (`resolveXAuth`). OAuth 2.0 = the owner's own
   * X app (`accessSecret` is then null); OAuth 1.0a = Social0's app.
   */
  xAuth?: XAuth;
};

/** Decrypt / refresh the tokens we need to call a connected account's platform API. */
export async function resolveAccountAccess(account: {
  id: string;
  platform: string;
  encryptedAccessToken: string;
  encryptedRefreshToken: string | null;
}): Promise<ResolvedAccountAccess> {
  // An X account on its owner's own app goes through the resolver, which
  // refreshes its OAuth 2.0 token and throws (never falls back to Social0's
  // app) when that app is missing or not active.
  if (account.platform === "twitter_x") {
    const row = await readXAuthAccount(account.id);
    if (row?.xAppCredentialId) {
      const xAuth = await resolveXAuth(row);
      return { accessToken: xAuth.accessToken, accessSecret: null, xAuth };
    }
  }

  const accessToken = REFRESHABLE_PLATFORMS.has(account.platform)
    ? await getValidToken(account.id, account.platform)
    : decryptToken(account.encryptedAccessToken, account.id);

  let accessSecret: string | null = null;
  if (
    (account.platform === "twitter_x" || account.platform === "bluesky") &&
    account.encryptedRefreshToken
  ) {
    accessSecret = decryptToken(account.encryptedRefreshToken, account.id);
  }
  if (account.platform === "twitter_x" && accessSecret) {
    return { accessToken, accessSecret, xAuth: { mode: "oauth1", accessToken, accessSecret } };
  }
  return { accessToken, accessSecret };
}
