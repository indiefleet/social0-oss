import { beforeEach, describe, expect, it, vi } from "vitest";
import { createRecordingDb, type RecordedStatement } from "./helpers/recording-db.js";

const h = vi.hoisted(() => ({
  tier: "agency",
  full: new Set<string>(),
  seen: [] as Array<{ prefix: string; key: string; tokens: number }>,
  pointer: null as string | null,
  respond: (() => []) as (s: RecordedStatement) => unknown[],
  db: null as unknown,
  log: [] as RecordedStatement[],
}));

const limiterMock = vi.hoisted(() => ({
  isRateLimitingEnabled: () => true,
  isRateLimitingRequired: () => true,
  slidingWindowLimiter: (tokens: number, _window: string, prefix: string) => ({ prefix, tokens }),
  enforceRateLimit: async (limiter: { prefix: string; tokens: number }, key: string) => {
    h.seen.push({ prefix: limiter.prefix, key, tokens: limiter.tokens });
    return { allowed: !h.full.has(limiter.prefix) };
  },
}));
vi.mock("../lib/ratelimit.js", () => limiterMock);
vi.mock("@social0/shared/lib/ratelimit", () => limiterMock);
vi.mock("../lib/subscription.js", () => ({
  getSubscriptionForUser: vi.fn(async () => ({ tier: h.tier })),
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

import { takeXWrite, takeXWriteForAccount } from "../lib/spend-caps.js";
import {
  X_BYOK_DAILY_WRITE_CAP_DEFAULT,
  classifyXByokApiFailure,
  noteXByokApiFailure,
  takeXByokWrite,
  XApiHttpError,
} from "../lib/x-auth.js";
import { countXLinkPosts, xLinkCapError } from "../lib/x-link-cap.js";
import { runXLinkCapEmails } from "../lib/x-link-cap-email.js";

beforeEach(() => {
  h.tier = "agency";
  h.full.clear();
  h.seen.length = 0;
  h.pointer = null;
  const fake = createRecordingDb((stmt) => h.respond(stmt));
  h.db = fake.db;
  h.log = fake.log;
  h.respond = (stmt) =>
    stmt.kind === "select" && stmt.table === "connected_accounts"
      ? [{ xAppCredentialId: h.pointer }]
      : [];
});

describe("X write caps", () => {
  it("an account on Social0's app goes through Social0's caps exactly as before", async () => {
    expect(await takeXWriteForAccount("owner", "acc-1")).toBeNull();
    expect(h.seen.map((s) => s.prefix)).toEqual(["rl:spend:x_all"]);
  });

  it("an account on its owner's own app skips Social0's caps and takes the BYOK cap", async () => {
    h.pointer = "cred-1";
    h.full.add("rl:spend:x_all"); // Social0's global cap is full...
    expect(await takeXWriteForAccount("owner", "acc-1")).toBeNull(); // ...and does not apply.
    expect(h.seen).toEqual([
      { prefix: "rl:spend:x_byok_user", key: "owner", tokens: X_BYOK_DAILY_WRITE_CAP_DEFAULT },
    ]);
  });

  it("the BYOK cap is 300 writes a day per owner, on its own key", async () => {
    expect(X_BYOK_DAILY_WRITE_CAP_DEFAULT).toBe(300);
    h.full.add("rl:spend:x_byok_user");
    expect(await takeXByokWrite("owner")).toMatch(/your own X app/);
    // Social0's cap is untouched by it.
    h.full.clear();
    h.seen.length = 0;
    expect(await takeXWrite("owner")).toBeNull();
    expect(h.seen.map((s) => s.prefix)).toEqual(["rl:spend:x_all"]);
  });
});

describe("credential status from X answers", () => {
  it("maps only definite answers", () => {
    expect(classifyXByokApiFailure(402, {})).toBe("no_credits");
    expect(
      classifyXByokApiFailure(429, { type: "https://api.x.com/2/problems/credits-depleted" }),
    ).toBe("no_credits");
    expect(
      classifyXByokApiFailure(403, { type: "https://api.x.com/2/problems/client-forbidden" }),
    ).toBe("revoked");
    expect(classifyXByokApiFailure(403, { title: "Forbidden" })).toBeNull();
    expect(classifyXByokApiFailure(401, {})).toBeNull();
    expect(classifyXByokApiFailure(500, {})).toBeNull();
    expect(classifyXByokApiFailure(429, {})).toBeNull();
  });

  it("never touches anything for Social0's app (OAuth 1.0a)", async () => {
    const msg = await noteXByokApiFailure(
      { mode: "oauth1", accessToken: "t", accessSecret: "s" },
      new XApiHttpError("", 402, {}),
    );
    expect(msg).toBeNull();
    expect(h.log).toHaveLength(0);
  });

  it("records out-of-credits on the owner's app and returns the user-facing reason", async () => {
    const msg = await noteXByokApiFailure(
      { mode: "oauth2", accessToken: "t", credentialId: "cred-1" },
      { type: "response", code: 402, data: { type: "https://api.x.com/2/problems/credits-depleted" } },
    );
    expect(msg).toMatch(/out of X API credits/);
    const write = h.log.find((s) => s.kind === "update" && s.table === "x_app_credentials");
    expect(write?.data?.status).toBe("no_credits");
    // Only a change counts (once per status change).
    expect(write?.where).toMatch(/"status" <> \$\d+/);
  });
});

describe("X link cap ignores accounts on their owner's own app", () => {
  it("countXLinkPosts excludes them in SQL", async () => {
    await countXLinkPosts("owner", new Date("2027-01-15T00:00:00Z"));
    const q = h.log.find((s) => s.kind === "select");
    expect(q?.where).toMatch(/"connected_accounts"\."x_app_credential_id" is null/);
  });

  it("xLinkCapError only counts new link posts to Social0-app accounts", async () => {
    h.respond = (stmt) => {
      // The X accounts lookup: none on Social0's app.
      if (stmt.kind === "select" && stmt.where.includes('"platform" = ')) return [];
      return [];
    };
    const err = await xLinkCapError({
      userId: "owner",
      content: "read https://example.com",
      metadata: null,
      accountIds: ["acc-byok"],
    });
    expect(err).toBeNull();
    const lookup = h.log.find((s) => s.kind === "select");
    expect(lookup?.where).toMatch(/"x_app_credential_id" is null/);
    // No monthly count was even needed.
    expect(h.log.filter((s) => s.kind === "select")).toHaveLength(1);
  });

  it("the link-cap email never picks up accounts on their own app", async () => {
    await runXLinkCapEmails(new Date("2027-01-15T00:00:00Z"));
    const q = h.log.find((s) => s.kind === "select");
    expect(q?.where).toMatch(/"x_app_credential_id" is null/);
  });
});
