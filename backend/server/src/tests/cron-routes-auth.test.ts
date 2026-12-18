/**
 * Every /cron route is public on the internet and guarded only by CRON_SECRET.
 * This enumerates what is registered, so a new route without the check fails.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Fastify from "fastify";
import { registerCronRoutes } from "../routes/api/cron.js";

async function build() {
  const app = Fastify();
  const paths: string[] = [];
  app.addHook("onRoute", (r) => void paths.push(r.url));
  const add = vi.fn();
  app.decorate("queues", { token: { add } } as never);
  await registerCronRoutes(app);
  await app.ready();
  return { app, paths, add };
}

beforeEach(() => vi.stubEnv("CRON_SECRET", "s3cret"));
afterEach(() => vi.unstubAllEnvs());

describe("cron route auth", () => {
  it.each([
    ["no header", {}],
    ["a wrong secret", { authorization: "Bearer nope" }],
    ["a prefix of the secret", { authorization: "Bearer s3cre" }],
    ["the secret without Bearer", { authorization: "s3cret" }],
  ])("401s every route with %s", async (_n, headers: Record<string, string>) => {
    const { app, paths, add } = await build();
    expect(paths.length).toBeGreaterThan(10);
    for (const url of paths) {
      const res = await app.inject({ method: "POST", url, headers, payload: {} });
      expect([url, res.statusCode]).toEqual([url, 401]);
    }
    expect(add).not.toHaveBeenCalled();
  });

  it("locks every route when no secret is configured", async () => {
    vi.stubEnv("CRON_SECRET", "  ");
    const { app, paths } = await build();
    for (const url of paths) {
      const res = await app.inject({ method: "POST", url, headers: { authorization: "Bearer " } });
      expect(res.statusCode).toBe(401);
    }
  });

  it("validates the body once authenticated", async () => {
    const { app } = await build();
    const headers = { authorization: "Bearer s3cret" };
    for (const [url, payload] of [
      ["/cron/publish-platform", { postId: "p" }],
      ["/cron/finalize-post", { postId: "not-a-uuid", userId: "u" }],
    ] as const) {
      expect((await app.inject({ method: "POST", url, headers, payload })).statusCode).toBe(400);
    }
  });
});
