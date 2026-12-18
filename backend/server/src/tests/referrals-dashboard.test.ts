/** The affiliate dashboard, joining the program, and the public click counter. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import Fastify from "fastify";

const m = vi.hoisted(() => ({
  results: [] as unknown[],
  insert: vi.fn(),
  click: vi.fn(),
  rate: vi.fn(),
  userId: vi.fn(async () => "u1"),
}));

vi.mock("@/db", () => {
  const chain = (): unknown => {
    const b: unknown = new Proxy(
      {},
      {
        get(_t, key) {
          if (key === "then") return (ok: (v: unknown) => void) => ok(m.results.shift() ?? []);
          return () => b;
        },
      },
    );
    return b;
  };
  return {
    db: {
      select: chain,
      insert: () => ({ values: (v: unknown) => ({ onConflictDoNothing: async () => m.insert(v) }) }),
    },
  };
});
vi.mock("@/lib/require-session-user", () => ({ requireSessionUserId: m.userId }));
vi.mock("../lib/ratelimit.js", () => ({ publicClientLinkLimiter: null, enforceRateLimit: m.rate }));
vi.mock("../lib/referrals.js", async (actual) => ({
  ...(await actual<typeof import("../lib/referrals.js")>()),
  countReferralClick: m.click,
}));

import { becomeAffiliate, loadAffiliateDashboard } from "../services/referrals.js";
import { registerReferralRoutes } from "../routes/api/referrals.js";

const aff = { userId: "u1", code: "abc123", clicks: 7 };
const dashboard = () => [
  [aff],
  [{ n: 3 }],
  [{ payingUsers: 1, pendingCents: 570, paidCents: 0 }],
  [{ createdAt: new Date(0), netAmountCents: 1900, commissionCents: 570, currency: "USD", status: "pending" }],
];

beforeEach(() => {
  vi.clearAllMocks();
  m.results.length = 0;
  m.rate.mockResolvedValue({ allowed: true });
});

describe("affiliate dashboard", () => {
  it("is null for someone who never joined", async () => {
    m.results.push([]);
    expect(await loadAffiliateDashboard("u1")).toBeNull();
  });

  it("shows counts and commission rows without referred users' identities", async () => {
    m.results.push(...dashboard());
    const d = (await loadAffiliateDashboard("u1"))!;
    expect(d).toMatchObject({ code: "abc123", clicks: 7, signups: 3, payingUsers: 1, pendingCents: 570 });
    expect(d.commissions[0]).toEqual({
      createdAt: "1970-01-01T00:00:00.000Z",
      netAmountCents: 1900,
      commissionCents: 570,
      currency: "USD",
      status: "pending",
    });
  });
});

describe("joining", () => {
  const collision = Object.assign(new Error("dup"), { code: "23505" });

  it("draws a new code when the first one collides", async () => {
    m.insert.mockImplementationOnce(() => {
      throw collision;
    });
    m.results.push(...dashboard());
    expect((await becomeAffiliate())?.code).toBe("abc123");
    expect(m.insert).toHaveBeenCalledTimes(2);
    expect(m.insert.mock.calls[0]![0].code).not.toBe(m.insert.mock.calls[1]![0].code);
  });

  it("gives up after three collisions", async () => {
    m.insert.mockImplementation(() => {
      throw collision;
    });
    await expect(becomeAffiliate()).rejects.toThrow("dup");
    expect(m.insert).toHaveBeenCalledTimes(3);
  });

  it("does not retry any other error", async () => {
    m.insert.mockImplementation(() => {
      throw new Error("db down");
    });
    await expect(becomeAffiliate()).rejects.toThrow("db down");
    expect(m.insert).toHaveBeenCalledTimes(1);
  });
});

describe("POST /referrals/click", () => {
  async function post(payload?: object) {
    const app = Fastify();
    await registerReferralRoutes(app);
    return app.inject({ method: "POST", url: "/referrals/click", payload });
  }

  it("counts one landing and reveals nothing", async () => {
    const res = await post({ code: "abc123" });
    expect(res.statusCode).toBe(204);
    expect(res.body).toBe("");
    expect(m.click).toHaveBeenCalledWith("abc123");
  });

  it("silently drops clicks over the limit", async () => {
    m.rate.mockResolvedValue({ allowed: false, status: 429 });
    expect((await post({ code: "abc123" })).statusCode).toBe(204);
    expect(m.click).not.toHaveBeenCalled();
  });
});
