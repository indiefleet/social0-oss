/**
 * Server side of `resolveXAuth` (`@social0/shared/lib/x-auth`): how a resolved
 * `XAuth` turns into request credentials. OAuth 1.0a goes through the same
 * signer as always (`twitter-oauth1.ts`, consumer key from env); OAuth 2.0
 * (the owner's own X app) is a bearer user token.
 */
import { TwitterApi } from "twitter-api-v2";
import type { XAuth, XAuthOAuth1 } from "@social0/shared/lib/x-auth";
import { twitterOAuthHeader } from "./twitter-oauth1.js";

export * from "@social0/shared/lib/x-auth";

/** Bring your own X app. Off unless `X_BYOK_ENABLED` is exactly "true". */
export const isXByokEnabled = (): boolean => process.env.X_BYOK_ENABLED === "true";

/**
 * Callers that still hold a raw OAuth 1.0a pair pass it through unchanged;
 * new callers pass the resolved `XAuth`. Keeps every OAuth 1.0a request
 * identical to what it was.
 */
export function asXAuth(authOrToken: XAuth | string, accessSecret?: string | null): XAuth {
  if (typeof authOrToken !== "string") return authOrToken;
  return { mode: "oauth1", accessToken: authOrToken, accessSecret: accessSecret ?? "" } satisfies XAuthOAuth1;
}

/**
 * Authorization header for one X request. `data` = form fields that take part
 * in an OAuth 1.0a signature (omit for JSON / multipart, as before).
 */
export function xRequestHeaders(
  auth: XAuth,
  req: { url: string; method: string; data?: Record<string, string> },
): Record<string, string> {
  if (auth.mode === "oauth2") return { Authorization: `Bearer ${auth.accessToken}` };
  return twitterOAuthHeader({
    url: req.url,
    method: req.method,
    data: req.data,
    accessToken: auth.accessToken,
    accessSecret: auth.accessSecret,
  });
}

/**
 * twitter-api-v2 client for an account on its owner's own X app (OAuth 2.0
 * bearer user token); null for Social0's app, whose callers keep building
 * their OAuth 1.0a client exactly as before.
 */
export function xOAuth2UserClient(auth: XAuth | null | undefined): TwitterApi | null {
  return auth?.mode === "oauth2" ? new TwitterApi(auth.accessToken) : null;
}
