import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/publish-log", () => ({
  publishLog: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

const { instagramVideoError } = await import("../lib/publish-platforms/instagram.js");

describe("instagramVideoError", () => {
  it("shows Meta's status reason and the export fix", () => {
    const msg = instagramVideoError({
      status: "Error: Media upload has failed with error code 2207026",
    });
    expect(msg).toContain("2207026");
    expect(msg).toContain("MP4 (H.264");
  });

  it("prefers error.message, and still gives the fix with no reason", () => {
    expect(instagramVideoError({ error: { message: "bad codec" }, status: "x" })).toContain("(bad codec)");
    expect(instagramVideoError({})).toBe(
      "Instagram couldn't process this video. Export it as MP4 (H.264 video, AAC audio, standard 8-bit, not HDR) and try again.",
    );
  });
});
