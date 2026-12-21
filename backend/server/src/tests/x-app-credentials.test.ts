import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRecordingDb, type RecordedStatement } from "./helpers/recording-db.js";

type Row = Record<string, unknown>;

const h = vi.hoisted(() => ({
  tier: "agency",
  creds: [] as Row[],
  accountsUsingCred: 0,
  db: null as unknown,
  log: [] as RecordedStatement[],
}));

vi.mock("../db/index.js", () => ({
  get db() {
    return h.db;
  },
}));
vi.mock("@social0/shared/db/instance", () => ({
  get db() {
    return h.db;
  },
}));
vi.mock("../lib/subscription.js", () => ({
  getSubscriptionForUser: vi.fn(async () => ({ tier: h.tier })),
}));
vi.mock("../lib/app-url.js", () => ({
  getConnectCallbackBaseUrl: () => "https://api.example.test",
}));

import { decryptToken } from "@social0/shared";
import {
  XAppError,
  createXAppCredential,
  deleteXAppCredential,
  getXAppState,
  retryXAppCredential,
  updateXAppCredential,
  xAppCallbackUrl,
} from "../services/x-app-credentials.js";

const OWNER = "owner-user";
const ATTACKER = "attacker-user";
const CLIENT_ID = "T0xBdXRoMkNsaWVudElkMTIzNDU2Nzg5";
const CLIENT_SECRET = "s3cr3t-Value-That-Must-Never-Leak-0123456789";
const actor = { actorUserId: OWNER, resourceUserId: OWNER, ipAddress: "203.0.113.9", userAgent: "ua" };

function stubProbe(status: number, body: unknown = { error: "invalid_request" }) {
  const spy = vi.fn(async () => new Response(JSON.stringify(body), { status }));
  vi.stubGlobal("fetch", spy);
  return spy;
}

let logs: string[] = [];

beforeEach(() => {
  vi.stubEnv("X_BYOK_ENABLED", "true");
  h.tier = "agency";
  h.creds = [];
  h.accountsUsingCred = 0;
  logs = [];
  for (const level of ["log", "info", "warn", "error"] as const) {
    vi.spyOn(console, level).mockImplementation((...args: unknown[]) => {
      logs.push(args.map((a) => (typeof a === "string" ? a : JSON.stringify(a))).join(" "));
    });
  }
  const fake = createRecordingDb((stmt) => {
    if (stmt.table === "x_app_credentials") {
      // Rows are only visible when their owner is in the WHERE: the IDOR guard.
      const visible = h.creds.filter((c) => stmt.params.includes(c.userId));
      const byId = visible.filter((c) => !stmt.params.some((p) => typeof p === "string" && /^[0-9a-f-]{36}$/.test(p)) || stmt.params.includes(c.id));
      if (stmt.kind === "select") return byId.map((c) => ({ ...c }));
      if (stmt.kind === "insert") {
        const row = { lastVerifiedAt: null, lastError: null, statusNotified: null, ...stmt.data } as Row;
        h.creds.push(row);
        return [row];
      }
      if (stmt.kind === "update") {
        for (const c of byId) Object.assign(c, stmt.data);
        return byId.map((c) => ({ ...c }));
      }
      if (stmt.kind === "delete") {
        h.creds = h.creds.filter((c) => !byId.includes(c));
        return byId.map((c) => ({ id: c.id }));
      }
    }
    if (stmt.kind === "select" && stmt.table === "connected_accounts") {
      return [{ value: h.accountsUsingCred }];
    }
    return [];
  });
  h.db = fake.db;
  h.log = fake.log;
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function expectNoSecretAnywhere(value: unknown) {
  const text = JSON.stringify(value);
  expect(text).not.toContain(CLIENT_SECRET);
  expect(text).not.toContain(CLIENT_ID);
  for (const line of logs) {
    expect(line).not.toContain(CLIENT_SECRET);
    expect(line).not.toContain(CLIENT_ID);
  }
}

describe("Agency-only, behind the flag", () => {
  it("is off unless X_BYOK_ENABLED is exactly true", async () => {
    vi.stubEnv("X_BYOK_ENABLED", "1");
    await expect(createXAppCredential(actor, { clientId: CLIENT_ID, clientSecret: CLIENT_SECRET })).rejects.toMatchObject({
      status: 404,
      code: "not_enabled",
    });
    const state = await getXAppState(OWNER, {});
    expect(state.enabled).toBe(false);
    expect(state.credential).toBeNull();
  });

  it.each(["free", "creator", "starter", "max"])("refuses the %s plan on the server", async (tier) => {
    h.tier = tier;
    const fetchSpy = stubProbe(400);
    await expect(createXAppCredential(actor, { clientId: CLIENT_ID, clientSecret: CLIENT_SECRET })).rejects.toMatchObject({
      status: 403,
      code: "agency_required",
    });
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(h.creds).toHaveLength(0);
    expect((await getXAppState(OWNER, {})).eligible).toBe(false);
  });
});

describe("saving keys", () => {
  it("checks the client with X at no cost, stores both keys encrypted, returns only the last 4", async () => {
    const fetchSpy = stubProbe(400);
    const result = await createXAppCredential(actor, {
      label: "Client A",
      clientId: ` ${CLIENT_ID}\u200B`,
      clientSecret: CLIENT_SECRET,
    });

    // The free probe: an authorization_code grant with a code that cannot exist.
    const [url, init] = fetchSpy.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.x.com/2/oauth2/token");
    expect(new URLSearchParams(String(init.body)).get("grant_type")).toBe("authorization_code");
    expect(new URLSearchParams(String(init.body)).get("redirect_uri")).toBe(xAppCallbackUrl());

    expect(result.verified).toBe(true);
    expect(result.credential).toMatchObject({ label: "Client A", status: "active", keyLast4: CLIENT_ID.slice(-4) });
    expectNoSecretAnywhere(result);

    const stored = h.creds[0]!;
    expect(stored.encryptedClientSecret).not.toContain(CLIENT_SECRET);
    expect(decryptToken(String(stored.encryptedClientSecret), String(stored.id))).toBe(CLIENT_SECRET);
    expect(decryptToken(String(stored.encryptedClientId), String(stored.id))).toBe(CLIENT_ID);

    const event = h.log.find((s) => s.kind === "insert" && s.table === "security_events");
    expect(event?.data).toMatchObject({ userId: OWNER, eventType: "x_app_credential.save" });
    expectNoSecretAnywhere(event?.data);
  });

  it("refuses keys X rejects, and stores nothing", async () => {
    stubProbe(401, { error: "invalid_client" });
    await expect(createXAppCredential(actor, { clientId: CLIENT_ID, clientSecret: CLIENT_SECRET })).rejects.toMatchObject({
      status: 400,
      code: "keys_rejected",
    });
    expect(h.creds).toHaveLength(0);
    expectNoSecretAnywhere(null);
  });

  it("saves (unverified) when X cannot be reached, to be proven at connect", async () => {
    stubProbe(503, {});
    const result = await createXAppCredential(actor, { clientId: CLIENT_ID, clientSecret: CLIENT_SECRET });
    expect(result.verified).toBe(false);
    expect(result.credential.lastVerifiedAt).toBeNull();
  });

  it("rejects unexpected fields (no smuggling a user id) and malformed keys", async () => {
    stubProbe(400);
    await expect(
      createXAppCredential(actor, { clientId: CLIENT_ID, clientSecret: CLIENT_SECRET, userId: ATTACKER }),
    ).rejects.toThrow();
    await expect(createXAppCredential(actor, { clientId: "short", clientSecret: CLIENT_SECRET })).rejects.toThrow(
      /Client ID/,
    );
    await expect(
      createXAppCredential(actor, { clientId: CLIENT_ID, clientSecret: "has spaces in it which are invalid" }),
    ).rejects.toThrow(/Client Secret/);
    expect(h.creds).toHaveLength(0);
  });

  it("allows one app per owner", async () => {
    stubProbe(400);
    await createXAppCredential(actor, { clientId: CLIENT_ID, clientSecret: CLIENT_SECRET });
    await expect(createXAppCredential(actor, { clientId: CLIENT_ID, clientSecret: CLIENT_SECRET })).rejects.toMatchObject({
      status: 409,
    });
  });
});

describe("credential ids are owner-scoped (IDOR)", () => {
  let credId: string;
  beforeEach(async () => {
    stubProbe(400);
    credId = (await createXAppCredential(actor, { clientId: CLIENT_ID, clientSecret: CLIENT_SECRET })).credential.id;
  });
  const attacker = { actorUserId: ATTACKER, resourceUserId: ATTACKER };

  it("another user cannot rotate, retry or delete it", async () => {
    // The attacker is on Agency too, so only ownership stands in the way.
    await expect(
      updateXAppCredential(attacker, credId, { clientId: CLIENT_ID, clientSecret: CLIENT_SECRET }),
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      updateXAppCredential(attacker, credId, { label: "pwned" }),
    ).rejects.toMatchObject({ status: 404 });
    await expect(retryXAppCredential(attacker, credId)).rejects.toMatchObject({ status: 404 });
    await expect(deleteXAppCredential(attacker, credId)).rejects.toMatchObject({ status: 404 });
    expect(h.creds).toHaveLength(1);
    expect(h.creds[0]!.label).toBe("My X app");
  });

  it("a malformed id is a 404, not a database error", async () => {
    await expect(deleteXAppCredential(actor, "1 or 1=1")).rejects.toBeInstanceOf(XAppError);
  });

  it("the owner can delete it, unless an X account still posts through it", async () => {
    h.accountsUsingCred = 2;
    await expect(deleteXAppCredential(actor, credId)).rejects.toMatchObject({ status: 409, code: "in_use" });
    h.accountsUsingCred = 0;
    await deleteXAppCredential(actor, credId);
    expect(h.creds).toHaveLength(0);
    const event = h.log.find((s) => s.kind === "insert" && s.data?.eventType === "x_app_credential.delete");
    expect(event).toBeTruthy();
  });

  it("rotating with a new client id marks its accounts to reconnect and records a rotate event", async () => {
    stubProbe(400);
    const newId = "TmV3Q2xpZW50SWRGb3JSb3RhdGlvbjEyMw";
    const r = await updateXAppCredential(actor, credId, { clientId: newId, clientSecret: CLIENT_SECRET + "x" });
    expect(r.credential.keyLast4).toBe(newId.slice(-4));
    const expire = h.log.find((s) => s.kind === "update" && s.table === "connected_accounts");
    expect(expire?.data?.tokenStatus).toBe("expired");
    // The old app's tokens are dropped: its access token would otherwise keep
    // posting through the replaced app for up to 2 hours.
    expect(expire?.data?.encryptedRefreshToken).toBeNull();
    expect((expire?.data?.tokenExpiresAt as Date).getTime()).toBe(0);
    expect(h.log.some((s) => s.kind === "insert" && s.data?.eventType === "x_app_credential.rotate")).toBe(true);
    expectNoSecretAnywhere(r);
  });

  it("rotating only the secret keeps connected accounts working", async () => {
    stubProbe(400);
    await updateXAppCredential(actor, credId, { clientId: CLIENT_ID, clientSecret: CLIENT_SECRET + "y" });
    expect(h.log.some((s) => s.kind === "update" && s.table === "connected_accounts")).toBe(false);
  });
});
