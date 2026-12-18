import { describe, expect, it, vi } from "vitest";

vi.mock("../db/index.js", () => ({ db: {} }));

import {
  videoSizeLimitError,
  WORKER_BUFFERED_VIDEO_LIMIT_BYTES,
} from "../lib/platform-video-limits.js";
import { classifyPublicationError } from "../lib/publication-error-kind.js";

const MB = 1024 * 1024;

describe("videoSizeLimitError", () => {
  it("blocks a 100 MB video for platforms that buffer the file", () => {
    for (const p of ["linkedin", "pinterest", "twitter_x"]) {
      expect(videoSizeLimitError([p], [100 * MB])).toMatch(/too large/);
    }
  });
  it("lets the same video through for platforms that pull or stream it", () => {
    expect(videoSizeLimitError(["youtube", "instagram", "tiktok", "facebook", "threads"], [150 * MB])).toBeNull();
  });
  it("allows exactly the limit and ignores no-video posts", () => {
    expect(videoSizeLimitError(["pinterest"], [WORKER_BUFFERED_VIDEO_LIMIT_BYTES])).toBeNull();
    expect(videoSizeLimitError(["pinterest"], [])).toBeNull();
  });
  it("names the platform and is classed as a content error, not a retry", () => {
    const msg = videoSizeLimitError(["bluesky"], [60 * MB])!;
    expect(msg).toMatch(/Bluesky/);
    expect(classifyPublicationError({ error: msg, status: "failed" })).toBe("content");
  });
});
