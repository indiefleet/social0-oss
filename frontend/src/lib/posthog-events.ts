import type { PostHog } from "posthog-js";
import { databullCoreAction } from "@/lib/databull";

export type PostContentType =
  | "text"
  | "image"
  | "video"
  | "threads"
  | "collection";

export type PostLifecycleEvent =
  | "post_published"
  | "post_scheduled"
  | "post_drafted";

export function capturePostLifecycle(
  posthog: PostHog | null | undefined,
  event: PostLifecycleEvent,
  contentType: PostContentType,
  platformCount: number,
) {
  // Publish-now is counted in run-submit, once a delivery actually went out.
  if (event === "post_scheduled") databullCoreAction("schedule");
  posthog?.capture(event, {
    content_type: contentType,
    platform_count: platformCount,
  });
}

export function captureBulkPostsScheduled(
  posthog: PostHog | null | undefined,
  contentType: "image" | "video",
  postCount: number,
  platformCount: number,
) {
  databullCoreAction("bulk_schedule");
  posthog?.capture("bulk_posts_scheduled", {
    content_type: contentType,
    post_count: postCount,
    platform_count: platformCount,
  });
}

export function capturePostAction(
  posthog: PostHog | null | undefined,
  event: string,
  properties: Record<string, string | number | boolean | undefined>,
) {
  if (event === "post_published") databullCoreAction("publish");
  if (event === "post_scheduled" || event === "agent_draft_approved") databullCoreAction("schedule");
  posthog?.capture(event, properties);
}
