import { beforeEach, describe, expect, it, vi } from "vitest";
import { createRecordingDb, type RecordedStatement } from "./helpers/recording-db.js";

type Cred = {
  id: string;
  userId: string;
  status: string;
  encryptedClientId: string;
  encryptedClientSecret: string;
  keyLast4: string;
};

const h = vi.hoisted(() => ({
  creds: [] as Cred[],
  account: null as Record<string, unknown> | null,
  respond: null as unknown as (s: RecordedStatement) => unknown[],
  db: null as unknown,
  log: [] as RecordedStatement[],
}));

vi.mock("@social0/shared/db/instance", () => ({
  get db() {
    return h.db;
  },
}));
vi.mock("@social0/shared/lib/token-refresh-lock", () => ({
  withTokenRefreshLock: async (_id: string, fn: () => Promise<unknown>) => ({
    refreshed: true,
    value: await fn(),
  }),
}));

import { encryptToken, decryptToken } from "@social0/shared";
import {
  XAuthError,
  resolveXAuth,
  type XAuthAccount,
} from "@social0/shared/lib/x-auth";

const OWNER = "user-owner";
const OTHER = "user-other";
const ACCOUNT_ID = "11111111-1111-4111-8111-111111111111";
const CRED_ID = "22222222-2222-4222-8222-222222222222";
const CLIENT_ID = "client-id-abcdefghijklmnop";
const CLIENT_SECRET = "client-secret-abcdefghijklmnopqrstuvwxyz";

function cred(overrides: Partial<Cred> = {}): Cred {
  const id = overrides.id ?? CRED_ID;
  return {
    id,
    userId: OWNER,
    status: "active",
    encryptedClientId: encryptToken(CLIENT_ID, id),
    encryptedClientSecret: encryptToken(CLIENT_SECRET, id),
    keyLast4: "mnop",
    ...overrides,
  };
}

function byokAccount(overrides: Partial<XAuthAccount> = {}): XAuthAccount {
  return {
    id: ACCOUNT_ID,
    userId: OWNER,
    encryptedAccessToken: encryptToken("old-access", ACCOUNT_ID),
    encryptedRefreshToken: encryptToken("old-refresh", ACCOUNT_ID),
    tokenExpiresAt: new Date(Date.now() + 60 * 60 * 1000),
    xAppCredentialId: CRED_ID,
    ...overrides,
  };
}

beforeEach(() => {
  h.creds = [cred()];
  h.account = null;
  const fake = createRecordingDb((stmt) => {
    if (stmt.kind === "select" && stmt.table === "x_app_credentials") {
      // Only a row whose id AND owner both appear in the WHERE is visible:
      // this is what makes the ownership filter observable.
      return h.creds.filter((c) => stmt.params.includes(c.id) && stmt.params.includes(c.userId));
    }
    if (stmt.kind === "select" && stmt.table === "connected_accounts") {
      return h.account ? [h.account] : [];
    }
    if (stmt.kind === "update" && stmt.table === "x_app_credentials" && stmt.returning) {
      return [{ userId: OWNER, keyLast4: "mnop" }];
    }
    return [];
  });
  h.db = fake.db;
  h.log = fake.log;
  vi.unstubAllGlobals();
});

describe("resolveXAuth: Social0's app (OAuth 1.0a)", () => {
  it("returns the stored token + secret and never touches the credential table", async () => {
    const account = byokAccount({
      xAppCredentialId: null,
      encryptedAccessToken: encryptToken("tok", ACCOUNT_ID),
      encryptedRefreshToken: encryptToken("sec", ACCOUNT_ID),
      tokenExpiresAt: null,
    });
    await expect(resolveXAuth(account)).resolves.toEqual({
      mode: "oauth1",
      accessToken: "tok",
      accessSecret: "sec",
    });
    expect(h.log).toHaveLength(0);
  });

  it("keeps the old reconnect message when the secret is missing", async () => {
    const account = byokAccount({ xAppCredentialId: null, encryptedRefreshToken: null });
    await expect(resolveXAuth(account)).rejects.toMatchObject({
      code: "missing_secret",
      message: "Twitter account missing access secret. Please reconnect the account.",
    });
  });
});

describe("resolveXAuth: the owner's own X app (OAuth 2.0)", () => {
  it("uses the stored bearer token while it is fresh", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    await expect(resolveXAuth(byokAccount())).resolves.toEqual({
      mode: "oauth2",
      accessToken: "old-access",
      credentialId: CRED_ID,
    });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("looks the credential up by id AND the account owner", async () => {
    await resolveXAuth(byokAccount());
    const q = h.log.find((s) => s.table === "x_app_credentials");
    expect(q?.where).toMatch(/"x_app_credentials"\."id" = \$\d+ and "x_app_credentials"\."user_id" = \$\d+/);
    expect(q?.params).toEqual([CRED_ID, OWNER]);
  });

  it("throws, and never falls back to Social0's app, when the credential is missing", async () => {
    h.creds = [];
    const err = await resolveXAuth(byokAccount()).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(XAuthError);
    expect((err as XAuthError).code).toBe("credential_missing");
  });

  it("treats another user's credential as missing (no cross-account use)", async () => {
    h.creds = [cred({ userId: OTHER })];
    await expect(resolveXAuth(byokAccount())).rejects.toMatchObject({ code: "credential_missing" });
  });

  it.each(["invalid", "no_credits", "revoked"])(
    "throws for a %s app instead of posting through anything else",
    async (status) => {
      h.creds = [cred({ status })];
      await expect(resolveXAuth(byokAccount())).rejects.toMatchObject({
        code: "credential_inactive",
        credentialStatus: status,
      });
    },
  );

  it("refreshes an expiring token with Basic client auth and stores the rotated pair", async () => {
    h.account = byokAccount({ tokenExpiresAt: new Date(Date.now() + 60_000) }) as unknown as Record<string, unknown>;
    const fetchSpy = vi.fn(async () =>
      new Response(
        JSON.stringify({ access_token: "new-access", refresh_token: "new-refresh", expires_in: 7200 }),
        { status: 200 },
      ),
    );
    vi.stubGlobal("fetch", fetchSpy);

    const auth = await resolveXAuth(byokAccount({ tokenExpiresAt: new Date(Date.now() + 60_000) }));
    expect(auth).toEqual({ mode: "oauth2", accessToken: "new-access", credentialId: CRED_ID });

    const [url, init] = fetchSpy.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.x.com/2/oauth2/token");
    const headers = init.headers as Record<string, string>;
    expect(headers.Authorization).toBe(
      `Basic ${Buffer.from(`${CLIENT_ID}:${CLIENT_SECRET}`).toString("base64")}`,
    );
    const body = new URLSearchParams(String(init.body));
    expect(body.get("grant_type")).toBe("refresh_token");
    expect(body.get("refresh_token")).toBe("old-refresh");

    const write = h.log.find((s) => s.kind === "update" && s.table === "connected_accounts");
    expect(write).toBeTruthy();
    expect(decryptToken(String(write!.data!.encryptedAccessToken), ACCOUNT_ID)).toBe("new-access");
    expect(decryptToken(String(write!.data!.encryptedRefreshToken), ACCOUNT_ID)).toBe("new-refresh");
    // Only while still pointing at this app.
    expect(write!.params).toEqual([ACCOUNT_ID, CRED_ID]);
  });

  it("marks the app invalid when X rejects the client on refresh", async () => {
    h.account = byokAccount({ tokenExpiresAt: new Date(Date.now() - 1000) }) as unknown as Record<string, unknown>;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ error: "invalid_client" }), { status: 401 })),
    );
    await expect(
      resolveXAuth(byokAccount({ tokenExpiresAt: new Date(Date.now() - 1000) })),
    ).rejects.toMatchObject({ code: "credential_inactive", credentialStatus: "invalid" });
    const statusWrite = h.log.find((s) => s.kind === "update" && s.table === "x_app_credentials");
    expect(statusWrite?.data?.status).toBe("invalid");
    // A security event for the change, with no key material in it.
    const event = h.log.find((s) => s.kind === "insert" && s.table === "security_events");
    expect(event?.data?.eventType).toBe("x_app_credential.invalid");
    expect(JSON.stringify(event?.data)).not.toContain(CLIENT_SECRET);
    expect(JSON.stringify(event?.data)).not.toContain(CLIENT_ID);
  });

  it("asks for a reconnect (account only) when X refuses the refresh token", async () => {
    h.account = byokAccount({ tokenExpiresAt: new Date(Date.now() - 1000) }) as unknown as Record<string, unknown>;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ error: "invalid_request" }), { status: 400 })),
    );
    await expect(
      resolveXAuth(byokAccount({ tokenExpiresAt: new Date(Date.now() - 1000) })),
    ).rejects.toMatchObject({ code: "reconnect_required" });
    const expired = h.log.find((s) => s.kind === "update" && s.table === "connected_accounts");
    expect(expired?.data?.tokenStatus).toBe("expired");
    expect(h.log.some((s) => s.kind === "update" && s.table === "x_app_credentials")).toBe(false);
  });

  it("keeps using a still-valid token when X's token endpoint is down", async () => {
    const soon = new Date(Date.now() + 2 * 60_000);
    h.account = byokAccount({ tokenExpiresAt: soon }) as unknown as Record<string, unknown>;
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 503 })));
    await expect(resolveXAuth(byokAccount({ tokenExpiresAt: soon }))).resolves.toMatchObject({
      mode: "oauth2",
      accessToken: "old-access",
    });
  });
});

describe("forced refresh after X refused the token", () => {
  const refreshOk = () =>
    vi.fn(async () =>
      new Response(
        JSON.stringify({ access_token: "new-access", refresh_token: "new-refresh", expires_in: 7200 }),
        { status: 200 },
      ),
    );

  it("refreshes even when the caller's row predates the refresh it triggered", async () => {
    // Publish read the row (token about to expire), resolveXAuth refreshed it
    // to "old-access" (fresh in the DB), X then refused that token with a 401
    // and publish forces a refresh with its original, stale row.
    h.account = byokAccount({
      tokenExpiresAt: new Date(Date.now() + 90 * 60_000),
    }) as unknown as Record<string, unknown>;
    const fetchSpy = refreshOk();
    vi.stubGlobal("fetch", fetchSpy);

    const stale = byokAccount({ tokenExpiresAt: new Date(Date.now() + 60_000) });
    const auth = await resolveXAuth(stale, { forceRefresh: true });

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(auth).toMatchObject({ mode: "oauth2", accessToken: "new-access" });
  });
});

describe("token health: an account on its owner's own X app", () => {
  it("an account marked expired is only made active again by a refresh X accepts", async () => {
    const { runTokenHealthCheck } = await import("@social0/shared/lib/token-health");
    // Marked expired (X refused the token) while its stored expiry still looks fresh.
    const row = {
      ...byokAccount({ tokenExpiresAt: new Date(Date.now() + 90 * 60_000) }),
      platform: "twitter_x",
      platformUserId: "x-user",
      lastSyncedAt: null,
      tokenStatus: "expired",
      platformMetadata: null,
    };
    h.account = row as unknown as Record<string, unknown>;
    const fetchSpy = vi.fn(async () =>
      new Response(JSON.stringify({ error: "invalid_request" }), { status: 400 }),
    );
    vi.stubGlobal("fetch", fetchSpy);

    await runTokenHealthCheck([row], { now: new Date(), tryRefresh: true });

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const writes = h.log.filter((s) => s.kind === "update" && s.table === "connected_accounts");
    expect(writes.some((w) => w.data?.tokenStatus === "active")).toBe(false);
    expect(writes.some((w) => w.data?.tokenStatus === "expired")).toBe(true);
  });

  it("a healthy account with a fresh token costs no call to X", async () => {
    const { runTokenHealthCheck } = await import("@social0/shared/lib/token-health");
    const row = {
      ...byokAccount(),
      platform: "twitter_x",
      platformUserId: "x-user",
      lastSyncedAt: null,
      tokenStatus: "active",
      platformMetadata: null,
    };
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    await runTokenHealthCheck([row], { now: new Date(), tryRefresh: true });
    expect(fetchSpy).not.toHaveBeenCalled();
    const writes = h.log.filter((s) => s.kind === "update" && s.table === "connected_accounts");
    expect(writes.some((w) => w.data?.tokenStatus === "active")).toBe(true);
  });
});
