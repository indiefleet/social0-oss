import { beforeEach, describe, expect, it, vi } from "vitest";
import Fastify from "fastify";

const m = vi.hoisted(() => ({
  create: vi.fn(),
  send: vi.fn(),
  findUser: vi.fn(),
}));

vi.mock("../lib/env.js", () => ({
  env: { ADMIN_API_KEY: "admin-secret" },
  appBaseUrl: () => "https://social0.test",
}));
vi.mock("../lib/ratelimit.js", () => ({
  slidingWindowLimiter: () => ({}),
  enforceRateLimit: async () => ({ allowed: true }),
}));
vi.mock("../db/index.js", () => ({
  db: { query: { user: { findFirst: m.findUser } } },
}));
vi.mock("../lib/winback.js", () => ({ createWinbackCode: m.create }));
vi.mock("../lib/winback-email.js", () => ({ sendWinbackEmail: m.send }));

import { registerAdminWinbackRoutes } from "../routes/api/admin-winback.js";

async function app() {
  const a = Fastify();
  await a.register(registerAdminWinbackRoutes, { prefix: "/api" });
  return a;
}
const body = { userId: "u1", reason: "it was slow", fix: "it is fast" };

describe("POST /api/admin/winback", () => {
  beforeEach(() => {
    m.create.mockReset().mockResolvedValue({
      code: "BACK-ABC234",
      expiresAt: new Date("2027-01-17T00:00:00Z"),
      reused: false,
    });
    m.send.mockReset().mockResolvedValue({ id: "e1" });
    m.findUser.mockReset().mockResolvedValue({ id: "u1", name: "Sam", email: "s@x.test" });
  });

  it("rejects a missing or wrong admin key and sends nothing", async () => {
    const a = await app();
    for (const headers of [{}, { authorization: "Bearer nope" }]) {
      const res = await a.inject({ method: "POST", url: "/api/admin/winback", payload: body, headers });
      expect(res.statusCode).toBe(401);
    }
    expect(m.create).not.toHaveBeenCalled();
    expect(m.send).not.toHaveBeenCalled();
  });

  it("validates the body", async () => {
    const a = await app();
    const res = await a.inject({
      method: "POST",
      url: "/api/admin/winback",
      payload: { userId: "u1" },
      headers: { authorization: "Bearer admin-secret" },
    });
    expect(res.statusCode).toBe(400);
    expect(m.send).not.toHaveBeenCalled();
  });

  it("creates the code and sends one email with the checkout link", async () => {
    const a = await app();
    const res = await a.inject({
      method: "POST",
      url: "/api/admin/winback",
      payload: body,
      headers: { authorization: "Bearer admin-secret" },
    });
    expect(res.statusCode).toBe(200);
    expect(m.create).toHaveBeenCalledWith("u1");
    expect(m.send).toHaveBeenCalledTimes(1);
    expect(m.send.mock.calls[0]![0]).toMatchObject({
      to: "s@x.test",
      code: "BACK-ABC234",
      checkoutUrl: "https://social0.test/dashboard/billing?winback=BACK-ABC234",
    });
  });

  it("404s an unknown user without creating a code", async () => {
    m.findUser.mockResolvedValue(undefined);
    const a = await app();
    const res = await a.inject({
      method: "POST",
      url: "/api/admin/winback",
      payload: body,
      headers: { authorization: "Bearer admin-secret" },
    });
    expect(res.statusCode).toBe(404);
    expect(m.create).not.toHaveBeenCalled();
  });
});
