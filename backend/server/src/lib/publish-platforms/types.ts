/**
 * Shared types for platform publish implementations.
 */

export type PublishPlatformResult = {
  status: "published" | "failed";
  platformPostUrl?: string | null;
  platformPostId?: string | null;
  publishedAt?: Date | null;
  lastError?: string | null;
  error?: string;
};

export type Pub = {
  publicationId: string;
  connectedAccountId: string;
  platform: string;
  platformUserId: string;
  platformUsername: string | null;
  platformMetadata: Record<string, unknown> | null;
};

export type Post = {
  id: string;
  finalContent: string | null;
  mediaIds: string[] | null;
  metadata?: Record<string, unknown> | null;
};

export type TikTokPlatformOptions = {
  autoAddMusic?: boolean;
};

/** Runtime options per platform (not persisted). */
export type PlatformPublishOptions = {
  google_business?: GoogleBusinessAccountOptions;
  mastodon?: MastodonAccountOptions;
  instagram?: {
    coverImageUrl?: string;
    isTrialReel: boolean;
    collaborators?: string[];
    firstComment?: string;
    /** Post as a story (one image or video, no caption). */
    isStory?: boolean;
  };
  tiktok?: TikTokPlatformOptions;
};

export type MastodonVisibility = "public" | "unlisted" | "private" | "direct";

/** Per-account options, saved on `posts.metadata.mastodon[accountId]`. */
export type MastodonAccountOptions = {
  visibility?: MastodonVisibility;
  /** Content warning shown before the post (Mastodon's spoiler_text). */
  contentWarning?: string;
  /** Alt text per media item, in the post's media order. */
  altTexts?: string[];
};

/** Per-account options, saved on `posts.metadata.google_business[accountId]`. */
export type GoogleBusinessAccountOptions = {
  topicType?: "STANDARD" | "EVENT" | "OFFER";
  actionType?: "BOOK" | "ORDER" | "SHOP" | "LEARN_MORE" | "SIGN_UP" | "CALL";
  url?: string;
  /** Event and offer headline. */
  title?: string;
  /** YYYY-MM-DD / HH:MM, both required by Google for events and offers. */
  startDate?: string;
  endDate?: string;
  startTime?: string;
  endTime?: string;
  couponCode?: string;
  redeemUrl?: string;
  terms?: string;
};

export type ThreadPart = { text: string; mediaIds: string[] };
