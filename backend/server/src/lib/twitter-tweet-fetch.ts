/**
 * X/Twitter v2 create tweet via fetch + OAuth 1.0a.
 * CF Workers cannot use twitter-api-v2 (Node https.request / unenv).
 */
import { fetchCreate } from "./publish-platforms/helpers.js";
import { parseTwitterError } from "./twitter-errors.js";
import {
  XApiHttpError,
  asXAuth,
  noteXByokApiFailure,
  xRequestHeaders,
  type XAuth,
} from "./x-auth.js";

const TWEETS_URL = "https://api.twitter.com/2/tweets";

export type CreateTwitterTweetPayload = {
  text: string;
  media?: { media_ids: string[] };
  reply?: { in_reply_to_tweet_id: string };
  made_with_ai?: boolean;
  paid_partnership?: boolean;
  reply_settings?: "following" | "mentionedUsers";
};

/**
 * `id` is missing when X answered 2xx but the body could not be read: the
 * tweet is live all the same, so this is not an error (callers that need the
 * id to go on, such as a thread, decide what to do).
 */
export type CreateTwitterTweetResult = {
  data: { id?: string; text?: string };
};

/**
 * Create a tweet (or reply) as the user: OAuth 1.0a (Social0's app; a raw
 * token + secret pair still works) or the OAuth 2.0 token of the owner's own
 * X app (`resolveXAuth`).
 * Worker-safe: uses fetch, not Node https.request.
 */
export async function createTwitterTweetFetch(
  payload: CreateTwitterTweetPayload,
  authOrToken: XAuth | string,
  accessSecret?: string,
): Promise<CreateTwitterTweetResult> {
  const auth = asXAuth(authOrToken, accessSecret);
  const authHeader = xRequestHeaders(auth, { url: TWEETS_URL, method: "POST" });

  const res = await fetchCreate(TWEETS_URL, {
    method: "POST",
    headers: {
      ...authHeader,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    // Own X app only: out of credits / app suspended says so, and stops the app.
    const byokMessage =
      auth.mode === "oauth2"
        ? await noteXByokApiFailure(auth, new XApiHttpError("", res.status, data))
        : null;
    // Own X app: status kept so the caller can tell a refused token (401) apart.
    throw Object.assign(
      new Error(byokMessage ?? parseTwitterError(data, res.status)),
      auth.mode === "oauth2" ? { status: res.status } : {},
    );
  }

  // A 2xx means the tweet exists. Never throw from here on: the caller would
  // record a live tweet as failed, and a Retry would post it a second time.
  const tweet =
    data.data && typeof data.data === "object"
      ? (data.data as Record<string, unknown>)
      : {};
  const id = typeof tweet.id === "string" && tweet.id ? tweet.id : undefined;
  return {
    data: {
      id,
      text: typeof tweet.text === "string" ? tweet.text : undefined,
    },
  };
}
