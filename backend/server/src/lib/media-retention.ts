/** Media retention numbers and the one user-facing sentence (see lib/media-cleanup.ts). */
/** Paying customers: media of finished (published, failed, partial) posts. */
export const MEDIA_RETENTION_DAYS_PAID = 60;
/** Free and churned users: media of any post that is not still pending. */
export const MEDIA_RETENTION_DAYS_UNPAID = 5;
/** Paying customers: uploads never attached to a post. */
export const ORPHAN_MEDIA_DAYS = 7;

/** Shown when a post's media is gone and the post is copied or posted again. */
export const MEDIA_REMOVED_ERROR =
  "The media on this post was removed to save space. Upload it again to reuse this post.";
