/**
 * X/Twitter media upload via fetch.
 * - OAuth 1.0a (Social0's app): v1.1 upload.twitter.com, unchanged.
 * - OAuth 2.0 (the owner's own X app): the v2 endpoints, which take a user
 *   bearer token with the `media.write` scope (docs.x.com x-api/media).
 * CF Workers cannot use twitter-api-v2 uploadMedia (Node https.request / unenv).
 */
import { parseTwitterError } from "./twitter-errors.js";
import { twitterOAuthHeader } from "./twitter-oauth1.js";
import {
  XApiHttpError,
  asXAuth,
  noteXByokApiFailure,
  type XAuth,
  type XAuthOAuth2,
} from "./x-auth.js";

const UPLOAD_URL = "https://upload.twitter.com/1.1/media/upload.json";
const CHUNK_SIZE = 5 * 1024 * 1024;

export function isPublishWorkerRuntime(): boolean {
  return process.env.SOCIAL0_PUBLISH_WORKER === "1";
}

function mediaIdFromResponse(data: Record<string, unknown>): string {
  const id = data.media_id_string ?? data.media_id;
  if (id == null || id === "") {
    throw new Error("Twitter upload response missing media_id");
  }
  return String(id);
}

async function throwTwitterUploadError(
  res: Response,
  data: Record<string, unknown>,
): Promise<never> {
  const msg = parseTwitterError(data, res.status);
  throw new Error(msg);
}

async function postUrlEncoded(
  params: Record<string, string>,
  accessToken: string,
  accessSecret: string,
): Promise<Record<string, unknown>> {
  const headers = {
    ...twitterOAuthHeader({
      url: UPLOAD_URL,
      method: "POST",
      data: params,
      accessToken,
      accessSecret,
    }),
    "Content-Type": "application/x-www-form-urlencoded",
  };
  const res = await fetch(UPLOAD_URL, {
    method: "POST",
    headers,
    body: new URLSearchParams(params),
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) await throwTwitterUploadError(res, data);
  return data;
}

function copyBytes(chunk: Uint8Array): Uint8Array {
  const bytes = new Uint8Array(chunk.byteLength);
  bytes.set(chunk);
  return bytes;
}

async function postAppendChunk(
  mediaId: string,
  segmentIndex: number,
  chunk: Uint8Array,
  accessToken: string,
  accessSecret: string,
): Promise<void> {
  const bytes = copyBytes(chunk);
  const form = new FormData();
  form.append("command", "APPEND");
  form.append("media_id", mediaId);
  form.append("segment_index", String(segmentIndex));
  // Text fields survive Worker/Node FormData; Blob(Buffer) file parts do not
  // (Twitter then returns "media parameter is missing"). media_data is base64.
  form.append("media_data", Buffer.from(bytes).toString("base64"));

  // Multipart APPEND must sign oauth_* only. Including command/media_id/segment_index
  // in the signature makes Twitter return 401 / code 32 "Could not authenticate you".
  const res = await fetch(UPLOAD_URL, {
    method: "POST",
    headers: twitterOAuthHeader({
      url: UPLOAD_URL,
      method: "POST",
      data: {},
      accessToken,
      accessSecret,
    }),
    body: form,
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    await throwTwitterUploadError(res, data);
  }
}

type ProcessingInfo = {
  state?: string;
  error?: { message?: string };
  check_after_secs?: number;
};

function readProcessingInfo(data: Record<string, unknown>): ProcessingInfo | undefined {
  const pi = data.processing_info;
  if (pi && typeof pi === "object") return pi as ProcessingInfo;
  return undefined;
}

async function waitForVideoProcessing(
  mediaId: string,
  accessToken: string,
  accessSecret: string,
  initial?: ProcessingInfo,
): Promise<void> {
  let info = initial;
  let attempts = 0;
  while (info?.state === "pending" || info?.state === "in_progress") {
    if (attempts >= 60) {
      throw new Error("Video processing timeout - video is still being processed");
    }
    const waitMs = (info.check_after_secs ?? 3) * 1000;
    await new Promise((resolve) => setTimeout(resolve, waitMs));
    const status = await postUrlEncoded(
      { command: "STATUS", media_id: mediaId },
      accessToken,
      accessSecret,
    );
    info = readProcessingInfo(status);
    if (info?.state === "failed") {
      throw new Error(`Video processing failed: ${info.error?.message ?? "Unknown error"}`);
    }
    attempts++;
  }
  if (info?.state === "failed") {
    throw new Error(`Video processing failed: ${info.error?.message ?? "Unknown error"}`);
  }
}

/** Simple upload for images (Worker-safe). */
export async function uploadTwitterImageFetch(
  imageBuffer: Buffer,
  mimeType: string,
  authOrToken: XAuth | string,
  secret?: string,
): Promise<string> {
  const auth = asXAuth(authOrToken, secret);
  if (auth.mode === "oauth2") return uploadImageV2(imageBuffer, mimeType, auth);
  const { accessToken, accessSecret } = auth;
  void mimeType;
  const data = await postUrlEncoded(
    { media_data: imageBuffer.toString("base64") },
    accessToken,
    accessSecret,
  );
  return mediaIdFromResponse(data);
}

/** Chunked upload for videos (Worker-safe). */
export async function uploadTwitterVideoFetch(
  videoBuffer: Buffer,
  mimeType: string,
  authOrToken: XAuth | string,
  secret?: string,
): Promise<string> {
  const auth = asXAuth(authOrToken, secret);
  if (auth.mode === "oauth2") return uploadVideoV2(videoBuffer, mimeType, auth);
  const { accessToken, accessSecret } = auth;
  const init = await postUrlEncoded(
    {
      command: "INIT",
      media_type: mimeType,
      total_bytes: String(videoBuffer.length),
      media_category: "tweet_video",
    },
    accessToken,
    accessSecret,
  );
  const mediaId = mediaIdFromResponse(init);

  let segment = 0;
  for (let offset = 0; offset < videoBuffer.length; offset += CHUNK_SIZE) {
    const chunk = videoBuffer.subarray(offset, offset + CHUNK_SIZE);
    await postAppendChunk(mediaId, segment, chunk, accessToken, accessSecret);
    segment++;
  }

  const finalized = await postUrlEncoded(
    { command: "FINALIZE", media_id: mediaId },
    accessToken,
    accessSecret,
  );
  await waitForVideoProcessing(
    mediaId,
    accessToken,
    accessSecret,
    readProcessingInfo(finalized),
  );
  return mediaId;
}

// ── v2 media upload (OAuth 2.0 user token) ─────────────────────────────────

const V2_UPLOAD_URL = "https://api.x.com/2/media/upload";
/** JSON (base64) APPEND segments are capped at 4 MB of media by X. */
const V2_CHUNK_SIZE = 4 * 1024 * 1024;
/** Bound every call: a hung socket must not hold a publish. */
const V2_TIMEOUT_MS = 60_000;

async function v2Request(
  auth: XAuthOAuth2,
  url: string,
  init: { method: "GET" | "POST"; json?: Record<string, unknown> },
): Promise<Record<string, unknown>> {
  const res = await fetch(url, {
    method: init.method,
    headers: {
      Authorization: `Bearer ${auth.accessToken}`,
      ...(init.json ? { "Content-Type": "application/json" } : {}),
    },
    ...(init.json ? { body: JSON.stringify(init.json) } : {}),
    signal: AbortSignal.timeout(V2_TIMEOUT_MS),
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const byokMessage = await noteXByokApiFailure(auth, new XApiHttpError("", res.status, data));
    throw new Error(byokMessage ?? parseTwitterError(data, res.status));
  }
  return data;
}

function v2Data(body: Record<string, unknown>): Record<string, unknown> {
  const d = body.data;
  return d && typeof d === "object" ? (d as Record<string, unknown>) : {};
}

function v2MediaId(body: Record<string, unknown>): string {
  const id = v2Data(body).id;
  if (typeof id !== "string" || !id) {
    throw new Error("Twitter upload response missing media id");
  }
  return id;
}

async function uploadImageV2(buffer: Buffer, mimeType: string, auth: XAuthOAuth2): Promise<string> {
  const isGif = mimeType.toLowerCase().startsWith("image/gif");
  const body = await v2Request(auth, V2_UPLOAD_URL, {
    method: "POST",
    json: {
      media: buffer.toString("base64"),
      media_category: isGif ? "tweet_gif" : "tweet_image",
    },
  });
  const id = v2MediaId(body);
  // Animated GIFs are processed like video.
  await waitForV2Processing(auth, id, readProcessingInfo(v2Data(body)));
  return id;
}

async function uploadVideoV2(buffer: Buffer, mimeType: string, auth: XAuthOAuth2): Promise<string> {
  const init = await v2Request(auth, `${V2_UPLOAD_URL}/initialize`, {
    method: "POST",
    json: {
      media_type: mimeType,
      total_bytes: buffer.length,
      media_category: "tweet_video",
    },
  });
  // Docs: initialize answers the upload session id (append / finalize take
  // it); finalize answers the media id the post must carry.
  const id = v2MediaId(init);
  let segment = 0;
  for (let offset = 0; offset < buffer.length; offset += V2_CHUNK_SIZE) {
    const chunk = buffer.subarray(offset, offset + V2_CHUNK_SIZE);
    await v2Request(auth, `${V2_UPLOAD_URL}/${encodeURIComponent(id)}/append`, {
      method: "POST",
      json: { media: Buffer.from(chunk).toString("base64"), segment_index: segment },
    });
    segment++;
  }
  const finalized = await v2Request(auth, `${V2_UPLOAD_URL}/${encodeURIComponent(id)}/finalize`, {
    method: "POST",
  });
  const finalId = v2Data(finalized).id;
  const mediaId = typeof finalId === "string" && finalId ? finalId : id;
  await waitForV2Processing(auth, mediaId, readProcessingInfo(v2Data(finalized)));
  return mediaId;
}

async function waitForV2Processing(
  auth: XAuthOAuth2,
  mediaId: string,
  initial?: ProcessingInfo,
): Promise<void> {
  let info = initial;
  let attempts = 0;
  while (info?.state === "pending" || info?.state === "in_progress") {
    if (attempts >= 60) {
      throw new Error("Video processing timeout - video is still being processed");
    }
    const waitMs = (info.check_after_secs ?? 3) * 1000;
    await new Promise((resolve) => setTimeout(resolve, waitMs));
    const status = await v2Request(
      auth,
      `${V2_UPLOAD_URL}?command=STATUS&media_id=${encodeURIComponent(mediaId)}`,
      { method: "GET" },
    );
    info = readProcessingInfo(v2Data(status));
    if (info?.state === "failed") {
      throw new Error(`Video processing failed: ${info.error?.message ?? "Unknown error"}`);
    }
    attempts++;
  }
  if (info?.state === "failed") {
    throw new Error(`Video processing failed: ${info.error?.message ?? "Unknown error"}`);
  }
}
