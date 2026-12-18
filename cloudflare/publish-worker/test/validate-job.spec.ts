import { describe, expect, it } from "vitest";
import { isValidUuid, parsePublishPlatformJob } from "../src/validate-job";

const base = {
  postId: "11111111-1111-4111-8111-111111111111",
  userId: "user-1",
  publicationId: "22222222-2222-4222-8222-222222222222",
  connectedAccountId: "33333333-3333-4333-8333-333333333333",
  platform: "linkedin",
};

describe("isValidUuid", () => {
  it("accepts v1-v5 uuids in either case and rejects the rest", () => {
    expect(isValidUuid(base.postId)).toBe(true);
    expect(isValidUuid(base.postId.toUpperCase())).toBe(true);
    expect(isValidUuid("not-a-uuid")).toBe(false);
    expect(isValidUuid("")).toBe(false);
    // wrong variant nibble
    expect(isValidUuid("11111111-1111-4111-c111-111111111111")).toBe(false);
    // trailing junk must not slip through the anchored pattern
    expect(isValidUuid(`${base.postId}\n`)).toBe(false);
    expect(isValidUuid(` ${base.postId}`)).toBe(false);
  });
});

describe("parsePublishPlatformJob", () => {
  it("accepts a well-formed job and keeps only known fields", () => {
    const job = parsePublishPlatformJob({ ...base, evil: "x", slotWaits: 99 });
    expect(job).toEqual(base);
  });

  it("carries a valid trackingId through", () => {
    const trackingId = "44444444-4444-4444-8444-444444444444";
    expect(parsePublishPlatformJob({ ...base, trackingId })).toEqual({ ...base, trackingId });
  });

  it("treats a null or missing trackingId as absent", () => {
    expect(parsePublishPlatformJob({ ...base, trackingId: null })).toEqual(base);
    expect(parsePublishPlatformJob({ ...base })).not.toHaveProperty("trackingId");
  });

  it("rejects a malformed trackingId instead of dropping it", () => {
    expect(parsePublishPlatformJob({ ...base, trackingId: "abc" })).toBeNull();
    expect(parsePublishPlatformJob({ ...base, trackingId: 5 })).toBeNull();
  });

  it.each(["postId", "userId", "publicationId", "connectedAccountId", "platform"])(
    "rejects a job missing %s",
    (key) => {
      const raw: Record<string, unknown> = { ...base };
      delete raw[key];
      expect(parsePublishPlatformJob(raw)).toBeNull();
    },
  );

  it("rejects non-string ids, bad uuids and unknown platforms", () => {
    expect(parsePublishPlatformJob({ ...base, postId: 1 })).toBeNull();
    expect(parsePublishPlatformJob({ ...base, publicationId: "x" })).toBeNull();
    expect(parsePublishPlatformJob({ ...base, connectedAccountId: "x" })).toBeNull();
    expect(parsePublishPlatformJob({ ...base, platform: "myspace" })).toBeNull();
  });
});
