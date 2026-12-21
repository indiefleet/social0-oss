/**
 * The own-X-app connect callback: a Reconnect whose account disappeared while
 * the user was on X must not turn into a brand-new connect. A reconnect of an
 * account already on the app (`ownReconnect`) skips the Agency / flag gate,
 * so falling through to the insert would hand a non-Agency owner a new
 * own-app account.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { encryptToken } from "@social0/shared";

const h = vi.hoisted(() => ({
  stateRow: null as Record<string, unknown> | null,
  existing: undefined as Record<string, unknown> | undefined,
  inserts: [] as unknown[],
  assertAllowed: vi.fn(),
}));

vi.mock("../db/index.js", () => ({
  db: {
    delete: () => ({
      where: () => ({ returning: async () => (h.stateRow ? [h.stateRow] : []) }),
    }),
    query: { connectedAccounts: { findFirst: async () => h.existing } },
    insert: () => ({
      values: async (v: unknown) => {
        h.inserts.push(v);
      },
    }),
    update: () => ({ set: () => ({ where: async () => [] }) }),
  },
}));
vi.mock("../lib/oauth-callback-session.js", () => ({ assertOAuthCallbackSession: async () => {} }));
vi.mock("../lib/x-auth.js", async (actual) => ({
  ...(await actual<Record<string, unknown>>()),
  isXByokEnabled: () => false,
  loadXAppClient: async () => ({
    id: "cred-1",
    userId: "owner",
    status: "active",
    client: { clientId: "cid", clientSecret: "secret" },
  }),
  setXAppCredentialStatus: async () => {},
}));
vi.mock("../services/x-app-credentials.js", () => ({
  XAppError: class extends Error {},
  assertXAppAllowed: h.assertAllowed,
  ownCredentialById: async () => ({ id: "cred-1" }),
  xAppCallbackUrl: () => "https://api.example.test/api/connect/twitter_x/oauth2/callback",
}));
vi.mock("@social0/shared/lib/x-oauth2", async (actual) => ({
  ...(await actual<Record<string, unknown>>()),
  exchangeXOAuth2Code: async () => ({
    accessToken: "access",
    refreshToken: "refresh",
    expiresIn: 7200,
    scope: "tweet.write",
  }),
}));
vi.mock("../lib/fetch-with-timeout.js", () => ({
  fetchWithTimeout: async () => Response.json({ data: { id: "x-user-1", username: "someone" } }),
}));
vi.mock("../lib/mirror-profile-image.js", () => ({
  mirrorProfileImageToR2: async () => null,
  resolveProfileImageUrl: () => null,
}));
vi.mock("../lib/plan-limits.js", () => ({
  checkAccountLimits: async () => ({ allowed: true }),
  syncConnectedAccountsToLimit: async () => {},
}));
vi.mock("../lib/extra-accounts.js", () => ({ queueAgencyExtraAccountsSync: () => {} }));
vi.mock("../lib/redirect.js", () => {
  class Redirect extends Error {
    constructor(readonly location: string) {
      super("ROUTE_REDIRECT");
    }
  }
  return {
    safeRedirect: (url: string) => {
      throw new Redirect(url);
    },
    rethrowRouteRedirect: (e: unknown) => {
      if (e instanceof Redirect) throw e;
    },
  };
});
vi.mock("../lib/billing-sync.js", () => ({ syncSubscriptionForUserId: async () => {} }));

import { xOAuth2Callback } from "../connect/x-oauth2.js";

const STATE_ID = "a".repeat(48);

function stateFor(payload: Record<string, unknown>) {
  h.stateRow = {
    id: STATE_ID,
    identifier: "x_oauth2_owner",
    value: encryptToken(JSON.stringify({ v: 1, userId: "owner", by: "owner", workspaceId: null, credentialId: "cred-1", codeVerifier: "v", ...payload }), STATE_ID),
    expiresAt: new Date(Date.now() + 60_000),
  };
}

async function redirectOf(): Promise<string> {
  const req = { url: `https://api.example.test/api/connect/twitter_x/oauth2/callback?state=${STATE_ID}&code=c` };
  const err = await xOAuth2Callback(req as never).then(
    () => null,
    (e: unknown) => e,
  );
  return String((err as { location?: string } | null)?.location ?? "");
}

beforeEach(() => {
  h.inserts = [];
  h.existing = undefined;
  h.assertAllowed.mockReset();
});

describe("own X app callback", () => {
  it("a reconnect of an account that is gone connects nothing, even with the gate skipped", async () => {
    stateFor({ reauthAccountId: "acc-gone", ownReconnect: true });
    const location = await redirectOf();
    expect(h.inserts).toHaveLength(0);
    expect(h.assertAllowed).not.toHaveBeenCalled();
    expect(location).toContain("no%20longer%20connected");
  });
});
