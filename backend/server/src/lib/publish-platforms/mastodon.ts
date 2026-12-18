/** Mastodon publish: upload media, then one status. */

import { INTERRUPTED_PUBLISH_ERROR } from "@social0/shared";
import { publishLog } from "@/lib/publish-log";
import {
  fetchInstanceLimits,
  mastodonError,
  mastodonLength,
  mastodonRequest,
  type MastodonLimits,
} from "../mastodon/client";
import { sleep } from "./helpers";
import { fetchMediaBytes, getOrderedMediaWithUrls, prepareImageForPlatform } from "./media";
import type { MastodonAccountOptions, Post, Pub, PublishPlatformResult } from "./types";

const UPLOAD_TIMEOUT_MS = 300_000;
const POLL_INTERVAL_MS = 2_000;
const MAX_POLLS = 90;

type Media = Awaited<ReturnType<typeof getOrderedMediaWithUrls>>[number];

const failed = (message: string): PublishPlatformResult => ({
  status: "failed",
  lastError: message,
  error: message,
});

/** Upload one file and wait until the instance has processed it. Returns its id. */
async function uploadMedia(
  host: string,
  token: string,
  media: Media,
  altText: string,
  limits: MastodonLimits,
): Promise<string> {
  const isImage = media.mimeType.startsWith("image/");
  const max = isImage ? null : limits.videoSizeLimit;
  const tooLarge = `The video is larger than ${host} accepts (${Math.round((max ?? 0) / 1024 / 1024)}MB).`;
  // Checked against the recorded size before the file is pulled into memory.
  if (max && media.sizeBytes && media.sizeBytes > max) throw new Error(tooLarge);

  let bytes = new Uint8Array(await fetchMediaBytes(media.url));
  let type = media.mimeType;
  if (isImage) {
    const image = await prepareImageForPlatform(bytes.buffer as ArrayBuffer, "mastodon", type);
    bytes = new Uint8Array(image.buffer);
    type = image.contentType;
  }
  if (max && bytes.byteLength > max) throw new Error(tooLarge);

  const form = new FormData();
  // The instance tells the file type from the name's extension.
  const name = `upload.${type.split("/")[1]?.replace("quicktime", "mov").replace("jpeg", "jpg") ?? "bin"}`;
  form.append("file", new Blob([bytes], { type }), name);
  if (altText) form.append("description", altText);

  const upload = await mastodonRequest(host, "/api/v2/media", {
    method: "POST",
    token,
    form,
    timeoutMs: UPLOAD_TIMEOUT_MS,
  });
  const id = upload.data?.id;
  if (![200, 202].includes(upload.status) || !id) {
    throw new Error(mastodonError(upload, `${host} rejected the upload`));
  }
  // 202 = still processing; the status call rejects an unprocessed attachment.
  for (let i = 0; upload.status === 202 && i < MAX_POLLS; i++) {
    await sleep(POLL_INTERVAL_MS);
    const check = await mastodonRequest(host, `/api/v1/media/${encodeURIComponent(id)}`, { token });
    if (check.status === 200) return id;
    if (check.status !== 206) throw new Error(mastodonError(check, `${host} could not process the upload`));
  }
  if (upload.status === 202) throw new Error(`${host} took too long to process the upload.`);
  return id;
}

export async function publishToMastodon(
  pub: Pub,
  post: Post,
  accessToken: string,
  options: MastodonAccountOptions = {},
): Promise<PublishPlatformResult> {
  try {
    const host = pub.platformMetadata?.instance;
    if (typeof host !== "string" || !host) {
      return failed("Mastodon instance missing. Reconnect the account.");
    }
    const meta = post.metadata as { contentType?: unknown } | null | undefined;
    if (meta?.contentType === "threads" || meta?.contentType === "collection") {
      return failed("Mastodon supports text, image and video posts.");
    }

    const text = post.finalContent?.trim() ?? "";
    const warning = options.contentWarning?.trim() ?? "";
    const limits = await fetchInstanceLimits(host);
    const length = mastodonLength(text, warning, limits.urlLength);
    if (length > limits.maxCharacters) {
      return failed(`${host} allows ${limits.maxCharacters} characters and this post is ${length}.`);
    }

    const all = post.mediaIds?.length ? await getOrderedMediaWithUrls(post.mediaIds) : [];
    if (post.mediaIds?.length && all.length === 0) {
      return failed("Could not load attached media for Mastodon. Re-upload it and try again.");
    }
    const hasVideo = all.some((m) => m.mimeType.startsWith("video/"));
    if (hasVideo && all.length > 1) {
      return failed("Mastodon takes one video on its own, not mixed with other media.");
    }
    if (!text && all.length === 0) return failed("Add text or media to the post.");

    const mediaIds: string[] = [];
    for (const [i, media] of all.slice(0, limits.maxMedia).entries()) {
      mediaIds.push(await uploadMedia(host, accessToken, media, options.altTexts?.[i] ?? "", limits));
    }

    let res: Awaited<ReturnType<typeof mastodonRequest>>;
    try {
      res = await mastodonRequest(host, "/api/v1/statuses", {
        method: "POST",
        token: accessToken,
        // The instance answers a repeat of this key with the first status.
        headers: { "idempotency-key": pub.publicationId },
        json: {
          status: text,
          ...(mediaIds.length ? { media_ids: mediaIds } : {}),
          ...(warning ? { spoiler_text: warning, sensitive: true } : {}),
          ...(options.visibility ? { visibility: options.visibility } : {}),
        },
        timeoutMs: 120_000,
      });
    } catch (e) {
      // A timeout may have created the status: only a person may resend it.
      const name = (e as Error)?.name;
      if (name === "TimeoutError" || name === "AbortError") return failed(INTERRUPTED_PUBLISH_ERROR);
      throw e;
    }
    if (res.status !== 200 || !res.data?.id) {
      return failed(mastodonError(res, `${host} rejected the post`));
    }
    return {
      status: "published",
      platformPostId: String(res.data.id),
      platformPostUrl: res.data.url ?? res.data.uri ?? null,
      publishedAt: new Date(),
    };
  } catch (error) {
    publishLog.error("Mastodon publish error:", error);
    return failed(error instanceof Error ? error.message : "Mastodon publish failed");
  }
}
