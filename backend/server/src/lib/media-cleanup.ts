import { and, asc, eq, gt, inArray, lt, ne, or, arrayOverlaps, sql } from "drizzle-orm";
import { db } from "../db/index.js";
import {
  mediaUploads,
  postPublications,
  posts,
  queuedPosts,
  resurfaceSchedules,
  userSettings,
} from "../db/schema.js";
import { isActiveTier } from "@social0/shared";
import { hasSubscriptionLapsed } from "@social0/shared/lib/subscription";
import {
  MEDIA_RETENTION_DAYS_PAID,
  MEDIA_RETENTION_DAYS_UNPAID,
  ORPHAN_MEDIA_DAYS,
} from "./media-retention.js";
import { collectPostMediaIds } from "./post-media-refs.js";
import { deleteR2Object, getR2KeyFromUrl, listR2ObjectsPage } from "./r2.js";

/**
 * Media retention. Storage cost has to stay flat as usage grows, so an upload
 * is deleted once nothing can need it again. Post text, links, analytics and
 * published URLs are never touched; only the file goes, and the row stays with
 * `status = 'deleted'` so the UI can say so instead of showing a broken image.
 *
 * Who pays decides how long (same tier / expiry source as plan gating, no
 * Dodo calls): a paying customer (paid tier, billing period not lapsed,
 * cancelled-but-still-running included) keeps media MEDIA_RETENTION_DAYS_PAID;
 * free and churned users keep it MEDIA_RETENTION_DAYS_UNPAID.
 *
 * KEEP always: referenced by a post still pending (scheduled, publishing,
 * queued, active resurface schedule, a publication pending or publishing),
 * for any user: they could upgrade, and a pending post must not break.
 * KEEP for paying users: draft posts (however old); finished posts (published,
 * failed, partial) with activity inside the paid window.
 * DELETE: media only used by finished or (unpaid only) draft posts whose last
 * activity is older than the user's window; uploads never attached to any post
 * after ORPHAN_MEDIA_DAYS (paid) or the unpaid window; R2 objects with no row
 * (never confirmed) after STRAY_OBJECT_DAYS; `-tiktok-` processed copies after
 * DERIVED_OBJECT_DAYS.
 *
 * Env: MEDIA_CLEANUP_DISABLED=1 is the kill switch, MEDIA_CLEANUP_DRY_RUN=1
 * only counts and logs.
 */
const STRAY_OBJECT_DAYS = 2;
const DERIVED_OBJECT_DAYS = 7;
const BATCH_SIZE = 200;
// shortcut: kept rows are re-read every run, so more than this many kept rows
// older than 7 days would starve the newest rows; add a checked-at cursor then.
const MAX_ROWS_SCANNED = 20_000;
const MAX_DELETES_PER_RUN = 2_000;
const DAY_MS = 86_400_000;

export type MediaRow = {
  id: string;
  userId: string;
  filename: string;
  sizeBytes: number;
  createdAt: Date;
  urls: string[];
  /** Owner has a current paid plan (see isPayingCustomer). */
  paid: boolean;
};

/** Paid tier whose period has not lapsed; read-only twin of getSubscriptionForUser. */
export function isPayingCustomer(
  s: { tier: string | null; expiresAt: Date | null; cancelAtPeriodEnd: boolean | null } | null,
  now: Date,
): boolean {
  if (!s || !isActiveTier(s.tier)) return false;
  return !(s.expiresAt && hasSubscriptionLapsed(s.expiresAt, !!s.cancelAtPeriodEnd, now));
}

/** What a post says about the media it uses. */
export type PostRef = {
  status: string | null;
  publicationStatuses: (string | null)[];
  /** Latest of publications.publishedAt; falls back to the post's own dates. */
  lastActivityAt: Date | null;
  inQueueOrRecycle: boolean;
};

export type MediaVerdict = "keep" | "orphan" | "expired";

function isPending(ref: PostRef): boolean {
  return (
    ref.inQueueOrRecycle ||
    ref.status === "scheduled" ||
    ref.status === "publishing" ||
    ref.publicationStatuses.some((s) => s === "pending" || s === "publishing")
  );
}

function isDone(ref: PostRef, paid: boolean, cutoff: Date): boolean {
  if (isPending(ref) || ref.lastActivityAt === null || ref.lastActivityAt >= cutoff) return false;
  // Paying users keep drafts however old; the rest are only for them to finish.
  return !paid || ref.status === "published" || ref.status === "failed" || ref.status === "partial";
}

/** The whole rule, pure so every branch is testable. */
export function decideMedia(
  row: Pick<MediaRow, "createdAt" | "paid">,
  refs: readonly PostRef[],
  now: Date,
): MediaVerdict {
  const days = row.paid ? MEDIA_RETENTION_DAYS_PAID : MEDIA_RETENTION_DAYS_UNPAID;
  if (refs.length === 0) {
    const orphanDays = row.paid ? ORPHAN_MEDIA_DAYS : MEDIA_RETENTION_DAYS_UNPAID;
    return row.createdAt < new Date(now.getTime() - orphanDays * DAY_MS) ? "orphan" : "keep";
  }
  const cutoff = new Date(now.getTime() - days * DAY_MS);
  return refs.every((r) => isDone(r, row.paid, cutoff)) ? "expired" : "keep";
}

export type StoredObject = { key: string; size: number; lastModified: Date };
/** Keyset on id alone: created_at has microseconds, a JS Date does not, so a timestamp cursor re-reads rows. */
type Cursor = { id: string };

export type CleanupDeps = {
  nextRows(
    after: Cursor | null,
    createdBefore: Date,
    limit: number,
    userId?: string,
  ): Promise<MediaRow[]>;
  loadRefs(ids: string[]): Promise<Map<string, PostRef[]>>;
  deleteObject(key: string): Promise<void>;
  markDeleted(ids: string[]): Promise<void>;
  listObjects(
    token?: string,
    prefix?: string,
  ): Promise<{ objects: StoredObject[]; next: string | undefined }>;
  rowsByFilename(
    names: string[],
  ): Promise<Map<string, { userId: string; status: string }>>;
};

type Tally = { n: number; bytes: number };
const tally = (): Tally => ({ n: 0, bytes: 0 });

export type MediaCleanupResult = {
  skipped?: "disabled";
  dryRun: boolean;
  rows: { scanned: number; kept: number; expired: Tally; orphan: Tally; unpaid: Tally };
  objects: { scanned: number; stray: Tally; derived: Tally; leftover: Tally };
  errors: number;
};

export function mediaCleanupFlags(): { disabled: boolean; dryRun: boolean } {
  return {
    disabled: process.env.MEDIA_CLEANUP_DISABLED === "1",
    dryRun: process.env.MEDIA_CLEANUP_DRY_RUN === "1",
  };
}

function rowKeys(row: MediaRow): string[] {
  const keys = new Set([`uploads/${row.userId}/${row.filename}`]);
  for (const url of row.urls) {
    const k = getR2KeyFromUrl(url);
    if (k) keys.add(k);
  }
  return [...keys].filter((k) => k.startsWith("uploads/"));
}

const isDerived = (key: string) =>
  key.startsWith("uploads/tiktok-processed/") ||
  /-tiktok-[^/]*$/.test(key);

export async function runMediaCleanup(
  opts: { now?: Date; dryRun?: boolean; disabled?: boolean; deps?: CleanupDeps } = {},
): Promise<MediaCleanupResult> {
  const flags = mediaCleanupFlags();
  const dryRun = opts.dryRun ?? flags.dryRun;
  const now = opts.now ?? new Date();
  const result: MediaCleanupResult = {
    dryRun,
    rows: { scanned: 0, kept: 0, expired: tally(), orphan: tally(), unpaid: tally() },
    objects: { scanned: 0, stray: tally(), derived: tally(), leftover: tally() },
    errors: 0,
  };
  if (opts.disabled ?? flags.disabled) {
    console.log("[media-cleanup] disabled by MEDIA_CLEANUP_DISABLED");
    return { ...result, skipped: "disabled" };
  }
  const deps = opts.deps ?? dbDeps();

  // 1. Rows: decide per upload, delete the object, then mark the row.
  let cursor: Cursor | null = null;
  let deletes = 0;
  const createdBefore = new Date(
    now.getTime() - Math.min(ORPHAN_MEDIA_DAYS, MEDIA_RETENTION_DAYS_UNPAID) * DAY_MS,
  );
  while (result.rows.scanned < MAX_ROWS_SCANNED && deletes < MAX_DELETES_PER_RUN) {
    const rows = await deps.nextRows(cursor, createdBefore, BATCH_SIZE);
    if (rows.length === 0) break;
    const last = rows[rows.length - 1]!;
    cursor = { id: last.id };
    result.rows.scanned += rows.length;

    const refs = await deps.loadRefs(rows.map((r) => r.id));
    const doomed = rows.filter((r) => decideMedia(r, refs.get(r.id) ?? [], now) !== "keep");
    result.rows.kept += rows.length - doomed.length;
    if (doomed.length === 0) continue;

    // Look again right before deleting: a "post again" or a new draft may have
    // picked the upload up since the first read.
    const fresh = await deps.loadRefs(doomed.map((r) => r.id));
    const gone: string[] = [];
    for (const row of doomed.slice(0, MAX_DELETES_PER_RUN - deletes)) {
      const verdict = decideMedia(row, fresh.get(row.id) ?? [], now);
      if (verdict === "keep") {
        result.rows.kept++;
        continue;
      }
      const t = verdict === "orphan" ? result.rows.orphan : result.rows.expired;
      t.n++;
      t.bytes += row.sizeBytes;
      if (!row.paid) {
        result.rows.unpaid.n++;
        result.rows.unpaid.bytes += row.sizeBytes;
      }
      deletes++;
      if (dryRun) continue;
      try {
        for (const key of rowKeys(row)) await deps.deleteObject(key);
        gone.push(row.id);
      } catch (err) {
        result.errors++;
        console.error("[media-cleanup] delete failed", { id: row.id, err: String(err) });
      }
    }
    if (gone.length > 0) await deps.markDeleted(gone);
  }

  // 2. Objects: files in R2 that no live row owns.
  let token: string | undefined;
  do {
    const page = await deps.listObjects(token);
    token = page.next;
    const objs = page.objects.filter((o) => o.key.startsWith("uploads/"));
    result.objects.scanned += objs.length;
    const owners = await deps.rowsByFilename(
      objs.filter((o) => !isDerived(o.key)).map((o) => o.key.split("/").pop()!),
    );
    for (const o of objs) {
      const ageDays = (now.getTime() - o.lastModified.getTime()) / DAY_MS;
      let bucket: Tally | null = null;
      if (isDerived(o.key)) {
        if (ageDays >= DERIVED_OBJECT_DAYS) bucket = result.objects.derived;
      } else {
        const owner = owners.get(o.key.split("/").pop()!);
        if (!owner) {
          if (ageDays >= STRAY_OBJECT_DAYS) bucket = result.objects.stray;
        } else if (
          owner.status === "deleted" &&
          o.key === `uploads/${owner.userId}/${o.key.split("/").pop()}`
        ) {
          bucket = result.objects.leftover;
        }
      }
      if (!bucket) continue;
      bucket.n++;
      bucket.bytes += o.size;
      if (dryRun) continue;
      try {
        await deps.deleteObject(o.key);
      } catch (err) {
        result.errors++;
        console.error("[media-cleanup] object delete failed", { key: o.key, err: String(err) });
      }
    }
  } while (token);

  console.log("[media-cleanup]", JSON.stringify(result));
  return result;
}

async function listAll(deps: CleanupDeps, prefix: string): Promise<StoredObject[]> {
  const all: StoredObject[] = [];
  let token: string | undefined;
  do {
    const page = await deps.listObjects(token, prefix);
    all.push(...page.objects);
    token = page.next;
  } while (token);
  return all;
}

export type UserPurgeResult = {
  dryRun: boolean;
  before: { objects: number; bytes: number };
  after: { objects: number; bytes: number } | null;
  rowsMarked: number;
  errors: number;
};

/**
 * One-off, operator-approved: delete every file a user has under
 * `uploads/<userId>/` and mark their media rows deleted (same shape as the
 * daily cleanup, so their posts show the placeholder). Ignores all retention
 * rules; posts, accounts and avatars are not touched.
 */
export async function purgeUserMedia(
  userId: string,
  opts: { dryRun?: boolean; deps?: CleanupDeps } = {},
): Promise<UserPurgeResult> {
  const dryRun = opts.dryRun ?? true;
  const deps = opts.deps ?? dbDeps();
  const prefix = `uploads/${userId}/`;
  const sum = (o: StoredObject[]) => ({
    objects: o.length,
    bytes: o.reduce((n, x) => n + x.size, 0),
  });
  const objects = await listAll(deps, prefix);
  const res: UserPurgeResult = {
    dryRun,
    before: sum(objects),
    after: null,
    rowsMarked: 0,
    errors: 0,
  };
  if (dryRun) return res;
  for (const o of objects) {
    try {
      await deps.deleteObject(o.key);
    } catch (err) {
      res.errors++;
      console.error("[media-purge] delete failed", { key: o.key, err: String(err) });
    }
  }
  res.after = sum(await listAll(deps, prefix));
  // Mark rows only once their files are gone, so a failed run can be repeated.
  if (res.after.objects === 0) {
    let cursor: Cursor | null = null;
    for (;;) {
      const rows = await deps.nextRows(cursor, new Date(Date.now() + DAY_MS), BATCH_SIZE, userId);
      if (rows.length === 0) break;
      cursor = { id: rows[rows.length - 1]!.id };
      await deps.markDeleted(rows.map((r) => r.id));
      res.rowsMarked += rows.length;
    }
  }
  return res;
}

/** Production wiring: Postgres for rows and references, R2 for objects. */
export function dbDeps(): CleanupDeps {
  // Posts that keep media ids in metadata (thread parts, per-account media).
  // Read once per run: there are few of them and they cannot be filtered by id.
  let metadataRefs: Map<string, Set<string>> | null = null;
  const loadMetadataRefs = async () => {
    if (metadataRefs) return metadataRefs;
    const map = new Map<string, Set<string>>();
    const rows = await db
      .select({ id: posts.id, mediaIds: posts.mediaIds, metadata: posts.metadata })
      .from(posts)
      .where(
        or(
          sql`${posts.metadata} -> 'twitterThread' -> 'parts' is not null`,
          sql`${posts.metadata} -> 'accountMedia' is not null`,
        ),
      );
    for (const row of rows) {
      for (const id of collectPostMediaIds(row.mediaIds, row.metadata)) {
        const key = id.toLowerCase();
        (map.get(key) ?? map.set(key, new Set()).get(key)!).add(row.id);
      }
    }
    return (metadataRefs = map);
  };

  return {
    async nextRows(after, createdBefore, limit, userId) {
      const rows = await db
        .select({
          id: mediaUploads.id,
          userId: mediaUploads.userId,
          filename: mediaUploads.filename,
          sizeBytes: mediaUploads.sizeBytes,
          createdAt: mediaUploads.createdAt,
          url: mediaUploads.url,
          cdnUrl: mediaUploads.cdnUrl,
          thumbnailUrl: mediaUploads.thumbnailUrl,
          processedUrl: mediaUploads.processedUrl,
          tier: userSettings.subscriptionTier,
          expiresAt: userSettings.subscriptionExpiresAt,
          cancelAtPeriodEnd: userSettings.subscriptionCancelAtPeriodEnd,
        })
        .from(mediaUploads)
        .leftJoin(userSettings, eq(userSettings.userId, mediaUploads.userId))
        .where(
          and(
            ne(mediaUploads.status, "deleted"),
            lt(mediaUploads.createdAt, createdBefore),
            userId ? eq(mediaUploads.userId, userId) : undefined,
            after ? gt(mediaUploads.id, after.id) : undefined,
          ),
        )
        .orderBy(asc(mediaUploads.id))
        .limit(limit);
      return rows.map((r) => ({
        id: r.id,
        userId: r.userId,
        filename: r.filename,
        sizeBytes: r.sizeBytes,
        createdAt: r.createdAt!,
        urls: [r.url, r.cdnUrl, r.thumbnailUrl, r.processedUrl].filter(
          (u): u is string => !!u,
        ),
        paid: isPayingCustomer(r, new Date()),
      }));
    },

    async loadRefs(ids) {
      const byMedia = new Map<string, Set<string>>();
      const add = (mediaId: string, postId: string) =>
        (byMedia.get(mediaId) ?? byMedia.set(mediaId, new Set()).get(mediaId)!).add(postId);
      const overlap = await db
        .select({ id: posts.id, mediaIds: posts.mediaIds })
        .from(posts)
        .where(arrayOverlaps(posts.mediaIds, ids));
      const wanted = new Set(ids);
      for (const p of overlap) {
        for (const m of p.mediaIds ?? []) if (wanted.has(m)) add(m, p.id);
      }
      const meta = await loadMetadataRefs();
      for (const id of ids) for (const postId of meta.get(id.toLowerCase()) ?? []) add(id, postId);

      const postIds = [...new Set([...byMedia.values()].flatMap((s) => [...s]))];
      const out = new Map<string, PostRef[]>();
      if (postIds.length === 0) return out;

      const [postRows, pubRows, queued, recycling] = await Promise.all([
        db
          .select({
            id: posts.id,
            status: posts.status,
            updatedAt: posts.updatedAt,
            createdAt: posts.createdAt,
          })
          .from(posts)
          .where(inArray(posts.id, postIds)),
        db
          .select({
            postId: postPublications.postId,
            status: postPublications.status,
            publishedAt: postPublications.publishedAt,
          })
          .from(postPublications)
          .where(inArray(postPublications.postId, postIds)),
        db
          .select({ postId: queuedPosts.postId })
          .from(queuedPosts)
          .where(
            and(
              inArray(queuedPosts.postId, postIds),
              inArray(queuedPosts.status, ["pending", "processing"]),
            ),
          ),
        db
          .select({ postId: resurfaceSchedules.postId })
          .from(resurfaceSchedules)
          .where(
            and(
              inArray(resurfaceSchedules.postId, postIds),
              eq(resurfaceSchedules.isActive, true),
            ),
          ),
      ]);

      const refByPost = new Map<string, PostRef>();
      for (const p of postRows) {
        refByPost.set(p.id, {
          status: p.status,
          publicationStatuses: [],
          lastActivityAt: p.updatedAt ?? p.createdAt ?? null,
          inQueueOrRecycle: false,
        });
      }
      const publishedAt = new Map<string, Date>();
      for (const pub of pubRows) {
        refByPost.get(pub.postId)?.publicationStatuses.push(pub.status);
        if (pub.publishedAt && pub.publishedAt > (publishedAt.get(pub.postId) ?? new Date(0))) {
          publishedAt.set(pub.postId, pub.publishedAt);
        }
      }
      for (const [postId, at] of publishedAt) {
        const ref = refByPost.get(postId)!;
        // A failed or partial post is as recent as its newest edit or publish.
        ref.lastActivityAt =
          ref.status === "published" || !ref.lastActivityAt || at > ref.lastActivityAt
            ? at
            : ref.lastActivityAt;
      }
      for (const q of [...queued, ...recycling]) {
        const ref = refByPost.get(q.postId);
        if (ref) ref.inQueueOrRecycle = true;
      }
      for (const [mediaId, postIdSet] of byMedia) {
        out.set(
          mediaId,
          [...postIdSet].flatMap((pid) => {
            const ref = refByPost.get(pid);
            return ref ? [ref] : [];
          }),
        );
      }
      return out;
    },

    deleteObject: deleteR2Object,

    async markDeleted(ids) {
      await db
        .update(mediaUploads)
        .set({
          status: "deleted",
          url: null,
          cdnUrl: null,
          thumbnailUrl: null,
          processedUrl: null,
        })
        .where(inArray(mediaUploads.id, ids));
    },

    listObjects: (token, prefix = "uploads/") => listR2ObjectsPage(prefix, token).then((p) => ({
      objects: p.objects.map((o) => ({ key: o.key, size: o.size, lastModified: o.lastModified })),
      next: p.next,
    })),

    async rowsByFilename(names) {
      if (names.length === 0) return new Map();
      const rows = await db
        .select({
          filename: mediaUploads.filename,
          userId: mediaUploads.userId,
          status: mediaUploads.status,
        })
        .from(mediaUploads)
        .where(inArray(mediaUploads.filename, names));
      return new Map(rows.map((r) => [r.filename, { userId: r.userId, status: r.status }]));
    },
  };
}
