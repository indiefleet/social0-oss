import { beforeEach, describe, expect, it, vi } from "vitest";
import Fastify from "fastify";

const m = vi.hoisted(() => ({ setAutomation: vi.fn() }));

vi.mock("../lib/env.js", () => ({
  env: { BETTER_AUTH_SECRET: "s".repeat(32) },
  getAuthApiBaseUrl: () => "https://api.social0.test",
}));
vi.mock("../services/settings.js", () => ({ setAutomationEmailsForUser: m.setAutomation }));

import { unsubscribeHeaders, unsubscribeToken, verifyUnsubscribeToken } from "../lib/unsubscribe.js";
import { registerEmailUnsubscribeRoutes } from "../routes/api/email-unsubscribe.js";

async function app() {
  const a = Fastify();
  await a.register(registerEmailUnsubscribeRoutes, { prefix: "/api" });
  return a;
}
const url = (u: string, t: string) => `/api/email/unsubscribe?${new URLSearchParams({ u, t })}`;

describe("unsubscribe token + headers", () => {
  it("verifies only the token made for that user", () => {
    const t = unsubscribeToken("u1");
    expect(verifyUnsubscribeToken("u1", t)).toBe(true);
    expect(verifyUnsubscribeToken("u2", t)).toBe(false);
    expect(verifyUnsubscribeToken("u1", t.slice(1))).toBe(false);
    expect(verifyUnsubscribeToken("u1", "")).toBe(false);
  });

  it("builds RFC 8058 headers with mailto and https", () => {
    const h = unsubscribeHeaders("u1");
    expect(h["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");
    expect(h["List-Unsubscribe"]).toMatch(/^<mailto:support@social0\.app\?subject=unsubscribe>, <https:\/\/api\.social0\.test\/api\/email\/unsubscribe\?u=u1&t=[\w-]+>$/);
  });
});

describe("/api/email/unsubscribe", () => {
  beforeEach(() => m.setAutomation.mockReset().mockResolvedValue(undefined));

  it("one-click POST (form body) turns automation emails off", async () => {
    const a = await app();
    const res = await a.inject({
      method: "POST",
      url: url("u1", unsubscribeToken("u1")),
      payload: "List-Unsubscribe=One-Click",
      headers: { "content-type": "application/x-www-form-urlencoded" },
    });
    expect(res.statusCode).toBe(200);
    expect(m.setAutomation).toHaveBeenCalledWith("u1", false);
  });

  it("GET only shows a button and changes nothing", async () => {
    const a = await app();
    const res = await a.inject({ method: "GET", url: url("u1", unsubscribeToken("u1")) });
    expect(res.statusCode).toBe(200);
    expect(res.body).toContain('method="post"');
    expect(m.setAutomation).not.toHaveBeenCalled();
  });

  it("rejects a bad or missing token", async () => {
    const a = await app();
    for (const u of [url("u2", unsubscribeToken("u1")), "/api/email/unsubscribe?u=u1"]) {
      const res = await a.inject({ method: "POST", url: u });
      expect(res.statusCode).toBe(400);
    }
    expect(m.setAutomation).not.toHaveBeenCalled();
  });
});
