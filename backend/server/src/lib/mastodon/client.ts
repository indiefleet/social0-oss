/**
 * HTTP to a user-supplied Mastodon instance. Every request goes through
 * publicAddressFetch, so a host that resolves to a private address is refused
 * at connect time. Node only (the publish worker never runs Mastodon jobs), so
 * that module is imported dynamically.
 */
import { isSafeOutboundUrl, splitGraphemes } from "@social0/shared";

const MAX_JSON_BYTES = 1024 * 1024;

export const MASTODON_SCOPES = "read:accounts write:media write:statuses";

/**
 * The instance's host from what a person types: "mastodon.social", a profile
 * URL, or "@user@instance". Null when it is not a public https host.
 */
export function normalizeInstance(input: string): string | null {
  let value = input.trim().toLowerCase();
  const handle = /^@?[^@/\s:]+@([^@/\s]+)$/.exec(value);
  if (handle) value = handle[1]!;
  if (!value) return null;
  try {
    const url = new URL(value.includes("://") ? value : `https://${value}`);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (url.username || url.password || url.port) return null;
    const host = url.hostname.replace(/\.$/, "");
    // A name with a letter TLD: no bare names, no IP literals.
    if (!/^(?:[a-z0-9-]+\.)+[a-z][a-z0-9-]*$/.test(host)) return null;
    return isSafeOutboundUrl(`https://${host}/`, { httpsOnly: true }) ? host : null;
  } catch {
    return null;
  }
}

export async function mastodonRequest(
  host: string,
  path: string,
  init: {
    method?: string;
    token?: string;
    json?: unknown;
    form?: FormData;
    headers?: Record<string, string>;
    timeoutMs?: number;
  } = {},
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- instance JSON varies by server software
): Promise<{ status: number; data: any }> {
  const { publicAddressFetch } = await import("../public-address-fetch.js");
  const headers: Record<string, string> = { accept: "application/json", ...init.headers };
  if (init.token) headers.authorization = `Bearer ${init.token}`;
  let body: string | Uint8Array | undefined;
  if (init.json !== undefined) {
    headers["content-type"] = "application/json";
    body = JSON.stringify(init.json);
  } else if (init.form) {
    const encoded = new Response(init.form);
    headers["content-type"] = encoded.headers.get("content-type")!;
    body = new Uint8Array(await encoded.arrayBuffer());
  }
  const res = await publicAddressFetch(
    `https://${host}${path}`,
    {
      method: init.method ?? "GET",
      headers,
      body: body as BodyInit | undefined,
      signal: AbortSignal.timeout(init.timeoutMs ?? 30_000),
    },
    { maxBodyBytes: MAX_JSON_BYTES },
  );
  const data = await res.json().catch(() => null);
  return { status: res.status, data };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- instance JSON varies by server software
export function mastodonError(res: { status: number; data: any }, fallback: string): string {
  const message = res.data?.error_description ?? res.data?.error;
  return typeof message === "string" && message
    ? `${fallback}: ${message.slice(0, 300)}`
    : `${fallback} (HTTP ${res.status})`;
}

export type MastodonLimits = {
  maxCharacters: number;
  maxMedia: number;
  urlLength: number;
  imageSizeLimit: number | null;
  videoSizeLimit: number | null;
};

const positive = (v: unknown): number | null => (typeof v === "number" && v > 0 ? v : null);

/** The limits the instance itself publishes (v2 API, then v1 for older servers). */
export async function fetchInstanceLimits(host: string): Promise<MastodonLimits> {
  let res = await mastodonRequest(host, "/api/v2/instance");
  if (res.status === 404) res = await mastodonRequest(host, "/api/v1/instance");
  if (res.status !== 200 || !res.data) {
    throw new Error(mastodonError(res, `Could not read ${host}'s limits`));
  }
  const statuses = res.data.configuration?.statuses ?? {};
  const media = res.data.configuration?.media_attachments ?? {};
  return {
    // max_toot_chars is what Pleroma and some forks send instead.
    maxCharacters: positive(statuses.max_characters) ?? positive(res.data.max_toot_chars) ?? 500,
    maxMedia: positive(statuses.max_media_attachments) ?? 4,
    urlLength: positive(statuses.characters_reserved_per_url) ?? 23,
    imageSizeLimit: positive(media.image_size_limit),
    videoSizeLimit: positive(media.video_size_limit),
  };
}

/**
 * Length the way Mastodon counts it: graphemes, every link a fixed width, a
 * remote mention only its local part, and the content warning included.
 */
export function mastodonLength(text: string, contentWarning = "", urlLength = 23): number {
  const counted = text
    .replace(/https?:\/\/[^\s]+/g, "x".repeat(urlLength))
    .replace(/(^|[^/\w])@(\w+)@[\w.-]+\w/g, "$1@$2");
  return splitGraphemes(counted).length + splitGraphemes(contentWarning).length;
}
