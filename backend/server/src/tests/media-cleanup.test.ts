import { describe, expect, it, vi } from "vitest";

vi.mock("../db/index.js", () => ({ db: {} }));
vi.mock("../lib/r2.js", () => ({
  deleteR2Object: vi.fn(),
  listR2ObjectsPage: vi.fn(),
  getR2KeyFromUrl: (u: string) => u.replace("https://media.test/", ""),
}));

import {
  decideMedia,
  isPayingCustomer,
  purgeUserMedia,
  runMediaCleanup,
  type CleanupDeps,
  type MediaRow,
  type PostRef,
  type StoredObject,
} from "../lib/media-cleanup.js";
import {
  MEDIA_RETENTION_DAYS_PAID as PAID,
  MEDIA_RETENTION_DAYS_UNPAID as UNPAID,
} from "../lib/media-retention.js";

const DAY = 86_400_000;
const NOW = new Date("2026-12-18T06:00:00Z");
const ago = (days: number) => new Date(NOW.getTime() - days * DAY);

const published = (daysAgo: number, over: Partial<PostRef> = {}): PostRef => ({
  status: "published",
  publicationStatuses: ["published", "published"],
  lastActivityAt: ago(daysAgo),
  inQueueOrRecycle: false,
  ...over,
});

describe("decideMedia", () => {
  const row = { createdAt: ago(100), paid: true };
  const free = { createdAt: ago(100), paid: false };

  it("deletes media only used by posts fully published long ago", () => {
    expect(decideMedia(row, [published(PAID + 1)], NOW)).toBe("expired");
    expect(decideMedia(row, [published(500), published(61)], NOW)).toBe("expired");
  });

  it("keeps media published inside the window", () => {
    expect(decideMedia(row, [published(PAID - 1)], NOW)).toBe("keep");
  });

  it("keeps media while any one referencing post is still live", () => {
    expect(decideMedia(row, [published(200), published(5)], NOW)).toBe("keep");
    expect(decideMedia(row, [published(200), { ...published(200), status: "draft" }], NOW)).toBe("keep");
  });

  it.each(["draft", "scheduled", "publishing"])(
    "keeps a paying user's media of a %s post however old",
    (status) => {
      expect(decideMedia(row, [{ ...published(400), status }], NOW)).toBe("keep");
    },
  );

  it.each(["failed", "partial"])("paid: %s post media goes after 60 days, not before", (status) => {
    expect(decideMedia(row, [{ ...published(PAID + 1), status }], NOW)).toBe("expired");
    expect(decideMedia(row, [{ ...published(PAID - 1), status }], NOW)).toBe("keep");
  });

  it("keeps media while any publication is still pending or publishing", () => {
    for (const s of ["pending", "publishing"]) {
      expect(
        decideMedia(row, [published(400, { publicationStatuses: ["published", s] })], NOW),
      ).toBe("keep");
    }
  });

  it("a failed publication does not hold media past the window", () => {
    expect(
      decideMedia(row, [published(PAID + 1, { publicationStatuses: ["published", "failed"] })], NOW),
    ).toBe("expired");
  });

  it.each(["published", "failed", "partial", "draft"])(
    "unpaid: %s post media goes after 5 days, not before",
    (status) => {
      expect(decideMedia(free, [{ ...published(UNPAID + 1), status }], NOW)).toBe("expired");
      expect(decideMedia(free, [{ ...published(UNPAID - 1), status }], NOW)).toBe("keep");
    },
  );

  it("unpaid: still-pending posts keep their media (scheduled, publishing, queued, resurface)", () => {
    for (const ref of [
      { ...published(400), status: "scheduled", publicationStatuses: ["pending"] },
      { ...published(400), status: "publishing" },
      published(400, { inQueueOrRecycle: true }),
    ]) {
      expect(decideMedia(free, [ref], NOW)).toBe("keep");
    }
  });

  it("unpaid: unattached uploads go after 5 days, paid after 7", () => {
    expect(decideMedia({ createdAt: ago(6), paid: false }, [], NOW)).toBe("orphan");
    expect(decideMedia({ createdAt: ago(4), paid: false }, [], NOW)).toBe("keep");
    expect(decideMedia({ createdAt: ago(6), paid: true }, [], NOW)).toBe("keep");
  });

  it("keeps media of a post in the queue or with an active resurface schedule", () => {
    expect(decideMedia(row, [published(400, { inQueueOrRecycle: true })], NOW)).toBe("keep");
  });

  it("keeps media when the publish date is unknown", () => {
    expect(decideMedia(row, [published(400, { lastActivityAt: null })], NOW)).toBe("keep");
  });

  it("deletes never-attached uploads only after 7 days", () => {
    expect(decideMedia({ createdAt: ago(8), paid: true }, [], NOW)).toBe("orphan");
    expect(decideMedia({ createdAt: ago(6), paid: true }, [], NOW)).toBe("keep");
  });
});

function fakeDeps(init: {
  rows: MediaRow[];
  refs?: Record<string, PostRef[]>;
  objects?: StoredObject[];
  failKeys?: string[];
}) {
  const status = new Map(init.rows.map((r) => [r.id, "uploaded"]));
  const deleted: string[] = [];
  const objects = [...(init.objects ?? [])];
  const deps: CleanupDeps = {
    async nextRows(after, createdBefore, limit) {
      return init.rows
        .filter((r) => status.get(r.id) !== "deleted" && r.createdAt < createdBefore)
        .sort((a, b) => a.id.localeCompare(b.id))
        .filter((r) => !after || r.id > after.id)
        .slice(0, limit);
    },
    async loadRefs(ids) {
      return new Map(ids.map((id) => [id, init.refs?.[id] ?? []]));
    },
    async deleteObject(key) {
      if (init.failKeys?.includes(key)) throw new Error("r2 down");
      deleted.push(key);
    },
    async markDeleted(ids) {
      for (const id of ids) status.set(id, "deleted");
    },
    async listObjects() {
      return { objects, next: undefined };
    },
    async rowsByFilename(names) {
      return new Map(
        init.rows
          .filter((r) => names.includes(r.filename))
          .map((r) => [r.filename, { userId: r.userId, status: status.get(r.id)! }]),
      );
    },
  };
  return { deps, deleted, status };
}

const mk = (id: string, createdDaysAgo: number, size = 1000): MediaRow => ({
  id,
  userId: "u1",
  filename: `${id}.mp4`,
  sizeBytes: size,
  createdAt: ago(createdDaysAgo),
  urls: [`https://media.test/uploads/u1/${id}.mp4`],
  paid: true,
});

describe("isPayingCustomer", () => {
  const sub = (tier: string, expiresAt: Date | null, cancel = false) => ({
    tier,
    expiresAt,
    cancelAtPeriodEnd: cancel,
  });
  it("free, no settings and lapsed plans are unpaid", () => {
    expect(isPayingCustomer(null, NOW)).toBe(false);
    expect(isPayingCustomer(sub("free", null), NOW)).toBe(false);
    expect(isPayingCustomer(sub("creator", ago(10), true), NOW)).toBe(false);
    expect(isPayingCustomer(sub("creator", ago(10), false), NOW)).toBe(false); // renewal overdue past grace
  });
  it("a cancelled plan with the period still running is paid", () => {
    expect(isPayingCustomer(sub("creator", new Date(NOW.getTime() + 5 * DAY), true), NOW)).toBe(true);
  });
  it("an active plan, or one inside the renewal grace, is paid", () => {
    expect(isPayingCustomer(sub("agency", new Date(NOW.getTime() + 20 * DAY)), NOW)).toBe(true);
    expect(isPayingCustomer(sub("creator", ago(1)), NOW)).toBe(true);
  });
});

describe("runMediaCleanup", () => {
  const rows = [mk("old-published", 200, 500), mk("orphan", 30, 300), mk("draft", 200), mk("fresh", 2), mk("recent-pub", 90)];
  const refs = {
    "old-published": [published(100)],
    draft: [{ ...published(100), status: "draft" }],
    "recent-pub": [published(10)],
  };

  it("deletes object and marks row for each delete rule, keeps the rest", async () => {
    const { deps, deleted, status } = fakeDeps({ rows, refs });
    const res = await runMediaCleanup({ now: NOW, deps, dryRun: false });
    expect(deleted.sort()).toEqual([
      "uploads/u1/old-published.mp4",
      "uploads/u1/orphan.mp4",
    ]);
    expect(status.get("old-published")).toBe("deleted");
    expect(status.get("orphan")).toBe("deleted");
    expect(status.get("draft")).toBe("uploaded");
    expect(status.get("recent-pub")).toBe("uploaded");
    expect(res.rows.expired).toEqual({ n: 1, bytes: 500 });
    expect(res.rows.orphan).toEqual({ n: 1, bytes: 300 });
  });

  it("is idempotent: a second run deletes nothing", async () => {
    const { deps, deleted } = fakeDeps({ rows, refs });
    await runMediaCleanup({ now: NOW, deps, dryRun: false });
    const before = deleted.length;
    const again = await runMediaCleanup({ now: NOW, deps, dryRun: false });
    expect(deleted.length).toBe(before);
    expect(again.rows.expired.n + again.rows.orphan.n).toBe(0);
  });

  it("dry run counts but deletes and marks nothing", async () => {
    const { deps, deleted, status } = fakeDeps({ rows, refs });
    const res = await runMediaCleanup({ now: NOW, deps, dryRun: true });
    expect(deleted).toEqual([]);
    expect(status.get("old-published")).toBe("uploaded");
    expect(res.rows.expired.n).toBe(1);
  });

  it("kill switch does nothing", async () => {
    const { deps, deleted } = fakeDeps({ rows, refs });
    const res = await runMediaCleanup({ now: NOW, deps, disabled: true, dryRun: false });
    expect(res.skipped).toBe("disabled");
    expect(deleted).toEqual([]);
  });

  it("leaves the row alone when the object delete fails, so the next run retries", async () => {
    const { deps, status } = fakeDeps({
      rows,
      refs,
      failKeys: ["uploads/u1/old-published.mp4"],
    });
    const res = await runMediaCleanup({ now: NOW, deps, dryRun: false });
    expect(res.errors).toBe(1);
    expect(status.get("old-published")).toBe("uploaded");
    expect(status.get("orphan")).toBe("deleted");
  });

  it("sweeps stray, derived and leftover objects but never live ones", async () => {
    const live = mk("live", 30);
    const gone = mk("gone", 100);
    const { deps, deleted, status } = fakeDeps({
      rows: [live, gone],
      refs: { live: [{ ...published(1), status: "draft" }] },
      objects: [
        { key: "uploads/u1/live.mp4", size: 10, lastModified: ago(30) },
        { key: "uploads/u1/gone.mp4", size: 20, lastModified: ago(100) },
        { key: "uploads/u1/never-confirmed.mp4", size: 30, lastModified: ago(3) },
        { key: "uploads/u1/in-flight.mp4", size: 40, lastModified: ago(0.5) },
        { key: "uploads/u1/live-tiktok-abc.jpeg", size: 50, lastModified: ago(8) },
        { key: "uploads/u1/live-tiktok-new.jpeg", size: 60, lastModified: ago(1) },
        { key: "avatars/u1/a.jpg", size: 70, lastModified: ago(400) },
      ],
    });
    // "gone" has no refs and is 100 days old: the row pass deletes it, the sweep
    // then finds nothing extra for it.
    const res = await runMediaCleanup({ now: NOW, deps, dryRun: false });
    expect(status.get("gone")).toBe("deleted");
    expect(deleted).toContain("uploads/u1/never-confirmed.mp4");
    expect(deleted).toContain("uploads/u1/live-tiktok-abc.jpeg");
    expect(deleted).not.toContain("uploads/u1/live.mp4");
    expect(deleted).not.toContain("uploads/u1/in-flight.mp4");
    expect(deleted).not.toContain("uploads/u1/live-tiktok-new.jpeg");
    expect(deleted.some((k) => k.startsWith("avatars/"))).toBe(false);
    expect(res.objects.stray.n).toBe(1);
    expect(res.objects.derived.n).toBe(1);
  });
});

describe("runMediaCleanup by plan", () => {
  it("deletes an unpaid user's 6-day-old published media but not a paying user's", async () => {
    const free = { ...mk("free-pub", 30), paid: false };
    const paid = mk("paid-pub", 30);
    const { deps, deleted } = fakeDeps({
      rows: [free, paid],
      refs: { "free-pub": [published(6)], "paid-pub": [published(6)] },
    });
    const res = await runMediaCleanup({ now: NOW, deps, dryRun: false });
    expect(deleted).toEqual(["uploads/u1/free-pub.mp4"]);
    expect(res.rows.unpaid.n).toBe(1);
  });
});

describe("purgeUserMedia", () => {
  const setup = () => {
    const rows = [mk("a", 3), mk("b", 40)];
    const f = fakeDeps({ rows, objects: [] });
    let live: StoredObject[] = [
      { key: "uploads/u1/a.mp4", size: 100, lastModified: ago(3) },
      { key: "uploads/u1/b.mp4", size: 200, lastModified: ago(40) },
      { key: "uploads/u1/stray.mp4", size: 5, lastModified: ago(1) },
    ];
    f.deps.listObjects = async (_t, prefix = "") => ({
      objects: live.filter((o) => o.key.startsWith(prefix)),
      next: undefined,
    });
    f.deps.deleteObject = async (k) => {
      live = live.filter((o) => o.key !== k);
    };
    return { ...f, left: () => live.length };
  };

  it("dry run only counts", async () => {
    const { deps, left } = setup();
    const r = await purgeUserMedia("u1", { deps, dryRun: true });
    expect(r.before).toEqual({ objects: 3, bytes: 305 });
    expect(left()).toBe(3);
  });

  it("deletes every object under the prefix and marks every row, regardless of age", async () => {
    const { deps, left, status } = setup();
    const r = await purgeUserMedia("u1", { deps, dryRun: false });
    expect(r.after).toEqual({ objects: 0, bytes: 0 });
    expect(r.rowsMarked).toBe(2);
    expect(left()).toBe(0);
    expect(status.get("a")).toBe("deleted");
  });
});
