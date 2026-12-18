import { and, eq, inArray } from "drizzle-orm";
import { db } from "../db/index.js";
import { connectedAccounts, mediaUploads } from "../db/schema.js";

/**
 * Largest video a publisher may read whole into memory on the 128 MB publish
 * worker (see `bufferedMediaTooLargeError`). Platforms that take the file in
 * one request body (LinkedIn, Pinterest, X) cannot go above it; YouTube reads
 * ranges, and Instagram / Facebook / Threads / TikTok pull from a URL.
 */
export const WORKER_BUFFERED_VIDEO_LIMIT_BYTES = 40 * 1024 * 1024;

/** Keep in step with `VIDEO_LIMITS` in frontend/src/lib/media-limits.ts. */
const VIDEO_SIZE_LIMIT_BYTES: Record<string, number> = {
  linkedin: WORKER_BUFFERED_VIDEO_LIMIT_BYTES,
  pinterest: WORKER_BUFFERED_VIDEO_LIMIT_BYTES,
  twitter_x: WORKER_BUFFERED_VIDEO_LIMIT_BYTES,
  bluesky: 50 * 1024 * 1024, // platform cap
};

const NAMES: Record<string, string> = {
  linkedin: "LinkedIn",
  pinterest: "Pinterest",
  twitter_x: "X",
  bluesky: "Bluesky",
};

/** Error for the first selected platform a video is too big for, else null. */
export function videoSizeLimitError(
  platforms: readonly string[],
  videoSizesBytes: readonly number[],
): string | null {
  const biggest = Math.max(0, ...videoSizesBytes);
  for (const platform of platforms) {
    const limit = VIDEO_SIZE_LIMIT_BYTES[platform];
    if (limit != null && biggest > limit) {
      const name = NAMES[platform] ?? platform;
      return `This video is ${(biggest / 1048576).toFixed(0)} MB, too large for ${name} (max ${limit / 1048576} MB). Compress it or remove ${name} from this post.`;
    }
  }
  return null;
}

/**
 * Save-time check, so an oversized video fails when the post is saved or
 * scheduled instead of at publish time. Looks at the post's top-level media
 * only (per-account media lists are checked when they publish).
 */
export async function checkVideoSizeForAccounts(
  userId: string,
  accountIds: readonly string[],
  mediaIds: readonly string[],
): Promise<string | null> {
  if (accountIds.length === 0 || mediaIds.length === 0) return null;
  const [accounts, media] = await Promise.all([
    db
      .select({ platform: connectedAccounts.platform })
      .from(connectedAccounts)
      .where(inArray(connectedAccounts.id, [...accountIds])),
    db
      .select({ size: mediaUploads.sizeBytes, mimeType: mediaUploads.mimeType })
      .from(mediaUploads)
      .where(
        and(eq(mediaUploads.userId, userId), inArray(mediaUploads.id, [...mediaIds])),
      ),
  ]);
  return videoSizeLimitError(
    accounts.map((a) => a.platform),
    media
      .filter((m) => m.mimeType?.startsWith("video/"))
      .map((m) => m.size ?? 0),
  );
}
