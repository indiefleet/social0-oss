/**
 * A stored 202 whose publish job later failed is replayed with a note (#125).
 * It is never re-run: the accounts that succeeded would be posted to twice.
 */

import Fastify, { type FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { store, mockPublish, mockSnapshot, auth } = vi.hoisted(() => ({
  store: new Map<string, string>(),
  mockPublish: vi.fn(),
  mockSnapshot: vi.fn(),
  auth: { userId: "user-1" },
}));

vi.mock("../lib/redis.js", () => ({
  redis: {
    get: async (key: string) => {
      const raw = store.get(key);
      return raw === undefined ? null : JSON.parse(raw);
    },
    set: async (key: string, value: string, opts?: { nx?: boolean }) => {
      if (opts?.nx && store.has(key)) return null;
      store.set(key, value);
      return "OK";
    },
    del: async (key: string) => (store.delete(key) ? 1 : 0),
  },
}));
vi.mock("../lib/ratelimit.js", () => ({
  slidingWindowLimiter: () => ({}),
  enforceRateLimit: vi.fn(async () => ({ allowed: true })),
  publishLimiter: {},
}));
vi.mock("../middleware/api-auth.js", () => ({
  requireV1ApiKey: vi.fn(async (request: { v1Auth?: unknown; v1Workspace?: unknown }) => {
    request.v1Auth = { userId: auth.userId };
    request.v1Workspace = { resourceUserId: auth.userId, workspaceId: null, actorUserId: auth.userId };
  }),
  v1UserId: (request: { v1Auth?: { userId: string } }) => request.v1Auth!.userId,
}));
vi.mock("../lib/resolve-job-snapshot.js", () => ({ resolveJobSnapshot: mockSnapshot }));
vi.mock("../lib/resolve-scheduled-at.js", () => ({ resolveScheduledAt: vi.fn() }));
vi.mock("../lib/publish-timeline.js", () => ({ loadPublishTimelineForOwnedPost: vi.fn() }));
vi.mock("../lib/post-source.js", () => ({ resolveV1PostSource: vi.fn(async () => null) }));
vi.mock("../services/v1-posts.js", () => ({
  v1CreateAndPublish: mockPublish,
  v1CreateAndSchedule: vi.fn(),
  v1CreateDraft: vi.fn(),
  v1DeletePost: vi.fn(),
  v1GetPost: vi.fn(),
  v1ListPosts: vi.fn(),
  v1PublishPost: vi.fn(),
  v1SchedulePost: vi.fn(),
  v1UpdateDraft: vi.fn(),
}));

import { registerPostsRoutes } from "../routes/v1/posts.js";

const BODY = { content: "hello", accounts: ["66666666-6666-4666-8666-666666666666"] };
const job = (over: Record<string, unknown> = {}) => ({
  userId: "user-1",
  status: "completed",
  total: 2,
  completed: 2,
  failed: 0,
  ...over,
});

let app: FastifyInstance;

beforeEach(async () => {
  vi.clearAllMocks();
  store.clear();
  auth.userId = "user-1";
  mockPublish.mockResolvedValue({ ok: true, post_id: "p1", tracking_id: "t1", stream_url: "/s" });
  app = Fastify();
  await app.register(registerPostsRoutes, { prefix: "/v1" });
  await app.ready();
});

afterEach(async () => {
  await app.close();
});

const publish = () =>
  app.inject({
    method: "POST",
    url: "/v1/posts/publish",
    payload: BODY,
    headers: { "idempotency-key": "k-1" },
  });

describe("replayed 202 after the publish job", () => {
  it.each([
    ["failed", { status: "failed", completed: 0, failed: 2 }],
    ["partial", { completed: 1, failed: 1 }],
  ])("%s: says so and does not publish again", async (expected, over) => {
    const first = await publish();
    mockSnapshot.mockResolvedValue(job(over));
    const retry = await publish();

    expect(mockPublish).toHaveBeenCalledTimes(1);
    expect(retry.statusCode).toBe(202);
    expect(retry.headers.location).toBe("/v1/jobs/t1");
    expect(retry.json()).toMatchObject({ ...first.json(), job_status: expected });
    expect(retry.json().message).toContain("nothing was sent again");
    expect(first.json().job_status).toBeUndefined();
  });

  it.each([
    ["succeeded", () => mockSnapshot.mockResolvedValue(job())],
    ["is gone", () => mockSnapshot.mockResolvedValue(null)],
    ["belongs to someone else", () => mockSnapshot.mockResolvedValue(job({ userId: "user-2", status: "failed" }))],
    ["cannot be looked up", () => mockSnapshot.mockRejectedValue(new Error("db down"))],
  ])("replays unchanged when the job %s", async (_name, arrange) => {
    const first = await publish();
    arrange();
    const retry = await publish();

    expect(retry.statusCode).toBe(202);
    expect(retry.json()).toEqual(first.json());
  });

  it("never replays another user's response for the same key", async () => {
    await publish();
    auth.userId = "user-2";
    await publish();

    expect(mockPublish).toHaveBeenCalledTimes(2);
  });
});
