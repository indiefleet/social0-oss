import { INTERRUPTED_PUBLISH_ERROR } from "@social0/shared";
import { publishLog } from "@/lib/publish-log";
import { GOOGLE_BUSINESS_POSTS_API } from "../google-business/client.js";
import { localPostFields } from "../google-business/options.js";
import { getOrderedMediaWithUrls } from "./media.js";
import type { GoogleBusinessAccountOptions, Post, Pub, PublishPlatformResult } from "./types.js";

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

/** One local post on one location. The photo is fetched by Google from our media URL. */
export async function publishToGoogleBusiness(
  pub: Pub,
  post: Post,
  accessToken: string,
  options?: GoogleBusinessAccountOptions,
): Promise<PublishPlatformResult> {
  const failed = (lastError: string): PublishPlatformResult => ({ status: "failed", lastError });
  try {
    const location = pub.platformUserId;
    if (!location?.startsWith("accounts/")) return failed("Reconnect this Google Business location.");
    const contentType = (post.metadata as { contentType?: string } | null)?.contentType;
    if (contentType === "threads" || contentType === "collection") {
      return failed("Google Business posts are a single post with an optional photo.");
    }
    const summary = post.finalContent?.trim() ?? "";
    const fields = localPostFields(options);

    const media = post.mediaIds?.length ? await getOrderedMediaWithUrls(post.mediaIds) : [];
    const photo = media[0];
    if (photo) {
      // shortcut: JPG/PNG up to 5 MB only; convert on upload if users hit it.
      if (!/^image\/(jpeg|png)$/.test(photo.mimeType)) {
        return failed("Google Business posts take a JPG or PNG photo, not video or other formats.");
      }
      if (photo.sizeBytes && photo.sizeBytes > MAX_PHOTO_BYTES) {
        return failed("Google Business photos must be 5 MB or smaller.");
      }
    }
    if (!summary && !photo) return failed("Add text or a photo.");

    let res: Response;
    try {
      res = await fetch(`${GOOGLE_BUSINESS_POSTS_API}/${location}/localPosts`, {
        method: "POST",
        headers: { authorization: `Bearer ${accessToken}`, "content-type": "application/json" },
        body: JSON.stringify({
          ...fields,
          summary,
          ...(photo && { media: [{ mediaFormat: "PHOTO", sourceUrl: photo.url }] }),
        }),
        signal: AbortSignal.timeout(30_000),
      });
    } catch (err) {
      // No idempotency key on this API: a lost response must not be re-sent.
      publishLog.error("[publishToGoogleBusiness] create did not answer:", err);
      return failed(INTERRUPTED_PUBLISH_ERROR);
    }
    const data = (await res.json().catch(() => ({}))) as {
      name?: string;
      searchUrl?: string;
      state?: string;
      error?: { message?: string };
    };
    if (res.status >= 500) return failed(INTERRUPTED_PUBLISH_ERROR);
    if (!res.ok || !data.name) {
      return failed(data.error?.message ?? `Google Business returned ${res.status}`);
    }
    if (data.state === "REJECTED") {
      return failed("Google rejected this post. Check it against the Business Profile content policy.");
    }
    return { status: "published", platformPostId: data.name, platformPostUrl: data.searchUrl };
  } catch (err) {
    publishLog.error("[publishToGoogleBusiness] failed:", err);
    return failed(err instanceof Error ? err.message : "Google Business publish failed");
  }
}
