/**
 * X (Twitter) OAuth 2.0 Authorization Code with PKCE, for a confidential
 * client (an app with a client secret).
 *
 * Deliberately knows nothing about where the client id and secret come from:
 * today the caller is "bring your own X app" (the user's own credentials, see
 * `x-auth.ts`); later Social0's own X login moves here too, with its client
 * from env. Every function takes the client explicitly.
 *
 * Sources (checked 2026-12): docs.x.com authentication/oauth-2-0
 * authorization-code + user-access-token. Authorize on x.com, token and revoke
 * on api.x.com, confidential clients authenticate with HTTP Basic
 * (client_id:client_secret), access tokens live 2 hours, a refresh token is
 * only issued with `offline.access`.
 */
import { createHash, randomBytes } from "node:crypto";

export const X_OAUTH2_AUTHORIZE_URL = "https://x.com/i/oauth2/authorize";
export const X_OAUTH2_TOKEN_URL = "https://api.x.com/2/oauth2/token";
export const X_OAUTH2_REVOKE_URL = "https://api.x.com/2/oauth2/revoke";

/**
 * Scopes for an account connected through the user's own app: everything
 * Social0 does with an X account (post + media, read metrics and replies,
 * like / hide replies from the inbox, DMs) plus `offline.access` for a
 * refresh token. `media.write` is the media upload scope.
 */
export const X_OAUTH2_SCOPES = [
  "tweet.read",
  "tweet.write",
  "users.read",
  "offline.access",
  "media.write",
  "like.write",
  "dm.read",
  "dm.write",
] as const;

/** Per-request ceiling: a hung token endpoint must not stall a publish or outlive the refresh lock. */
const X_OAUTH2_TIMEOUT_MS = 10_000;

export type XOAuth2Client = { clientId: string; clientSecret: string };

export type XOAuth2Tokens = {
  accessToken: string;
  /** Absent when `offline.access` was not granted. */
  refreshToken: string | null;
  /** Seconds the access token is valid for (X: 7200). */
  expiresIn: number;
  scope: string | null;
};

/**
 * - `invalid_client`: X rejected the client id / secret (wrong, rotated, app deleted).
 * - `invalid_grant`: the code / refresh token is no good (used, expired, access revoked by the X user).
 * - `transient`: 429, 5xx, network or timeout; nothing is known about the credentials.
 */
export type XOAuth2ErrorKind = "invalid_client" | "invalid_grant" | "transient";

export class XOAuth2Error extends Error {
  readonly kind: XOAuth2ErrorKind;
  readonly status: number | null;
  constructor(kind: XOAuth2ErrorKind, message: string, status: number | null) {
    super(message);
    this.name = "XOAuth2Error";
    this.kind = kind;
    this.status = status;
  }
}

export function xOAuth2BasicAuth(client: XOAuth2Client): string {
  return `Basic ${Buffer.from(`${client.clientId}:${client.clientSecret}`, "utf8").toString("base64")}`;
}

/** RFC 7636 S256 pair. The verifier is 43 url-safe characters. */
export function createXPkcePair(): { verifier: string; challenge: string } {
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  return { verifier, challenge };
}

export function buildXOAuth2AuthorizeUrl(input: {
  clientId: string;
  redirectUri: string;
  /** X caps state at 500 characters: keep it an opaque id, not a payload. */
  state: string;
  codeChallenge: string;
  scopes?: readonly string[];
}): string {
  if (input.state.length > 500) {
    throw new Error("X OAuth 2.0 state must be at most 500 characters");
  }
  const url = new URL(X_OAUTH2_AUTHORIZE_URL);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", input.clientId);
  url.searchParams.set("redirect_uri", input.redirectUri);
  url.searchParams.set("scope", (input.scopes ?? X_OAUTH2_SCOPES).join(" "));
  url.searchParams.set("state", input.state);
  url.searchParams.set("code_challenge", input.codeChallenge);
  url.searchParams.set("code_challenge_method", "S256");
  return url.toString();
}

type TokenErrorBody = { error?: unknown; error_description?: unknown };

/**
 * Map a failed token-endpoint answer. RFC 6749 §5.2: a client that fails to
 * authenticate gets 401 (or 400 `invalid_client`); a bad code or refresh
 * token gets 400 `invalid_grant` / `invalid_request`.
 */
export function classifyXTokenError(status: number, body: TokenErrorBody): XOAuth2ErrorKind {
  const code = typeof body.error === "string" ? body.error : "";
  if (code === "invalid_client" || code === "unauthorized_client" || status === 401) {
    return "invalid_client";
  }
  if (status === 429 || status >= 500) return "transient";
  if (status === 400 || status === 403) return "invalid_grant";
  return "transient";
}

/** Never include the raw body: X echoes request fields back, and a log line must carry no token. */
function tokenErrorMessage(kind: XOAuth2ErrorKind, status: number | null, body: TokenErrorBody): string {
  const code = typeof body.error === "string" ? body.error.slice(0, 60) : null;
  const what =
    kind === "invalid_client"
      ? "X rejected the app's client ID or client secret"
      : kind === "invalid_grant"
        ? "X refused the authorization (expired or revoked)"
        : "X did not answer the token request";
  return `${what}${status ? ` (HTTP ${status}${code ? `, ${code}` : ""})` : ""}`;
}

export function parseXTokenResponse(raw: unknown): XOAuth2Tokens | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.access_token !== "string" || !r.access_token) return null;
  const expiresIn = Number(r.expires_in);
  return {
    accessToken: r.access_token,
    refreshToken: typeof r.refresh_token === "string" && r.refresh_token ? r.refresh_token : null,
    expiresIn: Number.isFinite(expiresIn) && expiresIn > 0 ? expiresIn : 7200,
    scope: typeof r.scope === "string" ? r.scope : null,
  };
}

async function postTokenEndpoint(
  url: string,
  client: XOAuth2Client,
  form: Record<string, string>,
  fetchImpl: typeof fetch,
): Promise<{ status: number; body: unknown }> {
  let res: Response;
  try {
    res = await fetchImpl(url, {
      method: "POST",
      headers: {
        Authorization: xOAuth2BasicAuth(client),
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body: new URLSearchParams(form).toString(),
      signal: AbortSignal.timeout(X_OAUTH2_TIMEOUT_MS),
    });
  } catch {
    throw new XOAuth2Error("transient", "X did not answer the token request (network or timeout)", null);
  }
  const body = await res.json().catch(() => ({}));
  return { status: res.status, body };
}

async function tokenGrant(
  client: XOAuth2Client,
  form: Record<string, string>,
  fetchImpl: typeof fetch,
): Promise<XOAuth2Tokens> {
  const { status, body } = await postTokenEndpoint(X_OAUTH2_TOKEN_URL, client, form, fetchImpl);
  const parsed = status >= 200 && status < 300 ? parseXTokenResponse(body) : null;
  if (parsed) return parsed;
  const errBody = (body && typeof body === "object" ? body : {}) as TokenErrorBody;
  const kind = status >= 200 && status < 300 ? "transient" : classifyXTokenError(status, errBody);
  throw new XOAuth2Error(kind, tokenErrorMessage(kind, status, errBody), status);
}

export function exchangeXOAuth2Code(input: {
  client: XOAuth2Client;
  code: string;
  redirectUri: string;
  codeVerifier: string;
  fetchImpl?: typeof fetch;
}): Promise<XOAuth2Tokens> {
  return tokenGrant(
    input.client,
    {
      grant_type: "authorization_code",
      code: input.code,
      redirect_uri: input.redirectUri,
      code_verifier: input.codeVerifier,
    },
    input.fetchImpl ?? fetch,
  );
}

/**
 * Callers must hold the account's refresh lock (`withTokenRefreshLock`): X
 * hands back a new refresh token, and presenting the old one twice can fail
 * the second caller.
 */
export function refreshXOAuth2Token(input: {
  client: XOAuth2Client;
  refreshToken: string;
  fetchImpl?: typeof fetch;
}): Promise<XOAuth2Tokens> {
  return tokenGrant(
    input.client,
    { grant_type: "refresh_token", refresh_token: input.refreshToken },
    input.fetchImpl ?? fetch,
  );
}

export type XOAuth2ProbeResult = "valid" | "invalid" | "unknown";

/**
 * Check a client id / secret without a billed call and without a user: an
 * authorization_code grant with a code that cannot exist. The client is
 * authenticated before the code is looked at (RFC 6749 §3.2.1), so a
 * rejected client answers 401 / `invalid_client` and an accepted one 400
 * (bad code). Anything else (5xx, 429, no answer) says nothing either way.
 *
 * X does not document this behaviour, so `valid` is a strong hint, not proof:
 * the real proof is the token exchange when the user connects through the app.
 */
export async function probeXOAuth2Client(input: {
  client: XOAuth2Client;
  redirectUri: string;
  fetchImpl?: typeof fetch;
}): Promise<XOAuth2ProbeResult> {
  try {
    const { status, body } = await postTokenEndpoint(
      X_OAUTH2_TOKEN_URL,
      input.client,
      {
        grant_type: "authorization_code",
        code: `social0-probe-${randomBytes(12).toString("hex")}`,
        redirect_uri: input.redirectUri,
        code_verifier: randomBytes(32).toString("base64url"),
      },
      input.fetchImpl ?? fetch,
    );
    const errBody = (body && typeof body === "object" ? body : {}) as TokenErrorBody;
    if (status >= 200 && status < 300) return "valid";
    const kind = classifyXTokenError(status, errBody);
    if (kind === "invalid_client") return "invalid";
    // Only a plain 400 is "client accepted, code refused"; a 403 can be a
    // suspended app or a policy answer and proves nothing.
    if (status === 400) return "valid";
    return "unknown";
  } catch {
    return "unknown";
  }
}

/** Best effort: revoke a user token issued to this client. Never throws. */
export async function revokeXOAuth2Token(input: {
  client: XOAuth2Client;
  token: string;
  tokenTypeHint?: "access_token" | "refresh_token";
  fetchImpl?: typeof fetch;
}): Promise<boolean> {
  try {
    const { status } = await postTokenEndpoint(
      X_OAUTH2_REVOKE_URL,
      input.client,
      {
        token: input.token,
        ...(input.tokenTypeHint ? { token_type_hint: input.tokenTypeHint } : {}),
      },
      input.fetchImpl ?? fetch,
    );
    return status >= 200 && status < 300;
  } catch {
    return false;
  }
}
