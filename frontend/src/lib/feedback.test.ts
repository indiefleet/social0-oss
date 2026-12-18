import { describe, expect, it } from "vitest";
import {
  FEEDBACK_KINDS,
  FEEDBACK_MAX_LENGTH,
  SCREENSHOT_MAX_BYTES,
  buildFeedbackPayload,
  feedbackGate,
  kindCopy,
  pageFromReferrer,
  trimPlatform,
} from "./feedback";
import { signInUrl } from "./sign-in-url";

const base = {
  kind: "bug" as const,
  message: "It broke",
  email: "a@b.co",
  page: "/dashboard",
  version: "abc",
  platform: "UA",
};

describe("kind labels", () => {
  it("has bug, idea and other with their copy", () => {
    expect(FEEDBACK_KINDS.map((k) => k.kind)).toEqual(["bug", "idea", "other"]);
    expect(kindCopy("bug").label).toBe("What went wrong?");
    expect(kindCopy("bug").placeholder).toBe(
      "What did you do, what did you expect, what happened?",
    );
    expect(kindCopy("idea").label).toBe("What should we add or change?");
    expect(kindCopy("other").label).toBe("What is on your mind?");
  });
});

describe("buildFeedbackPayload", () => {
  it("builds the payload with product and an empty honeypot", () => {
    const r = buildFeedbackPayload(base);
    expect(r.ok && r.payload).toMatchObject({
      product: "social0",
      kind: "bug",
      website: "",
    });
  });

  it("passes a filled honeypot through unchanged", () => {
    const r = buildFeedbackPayload({ ...base, website: "http://spam" });
    expect(r.ok && r.payload.website).toBe("http://spam");
  });

  it("enforces message bounds after trimming", () => {
    expect(buildFeedbackPayload({ ...base, message: "  ab  " }).ok).toBe(false);
    expect(buildFeedbackPayload({ ...base, message: "abc" }).ok).toBe(true);
    expect(
      buildFeedbackPayload({ ...base, message: "a".repeat(FEEDBACK_MAX_LENGTH) }).ok,
    ).toBe(true);
    expect(
      buildFeedbackPayload({ ...base, message: "a".repeat(FEEDBACK_MAX_LENGTH + 1) }).ok,
    ).toBe(false);
  });

  it("caps the screenshot at 2 MB", () => {
    const prefix = "data:image/jpeg;base64,";
    const small = prefix + "A".repeat(1000);
    const big = prefix + "A".repeat(Math.ceil((SCREENSHOT_MAX_BYTES * 4) / 3) + 8);
    expect(buildFeedbackPayload({ ...base, screenshot: small }).ok).toBe(true);
    expect(buildFeedbackPayload({ ...base, screenshot: big }).ok).toBe(false);
    expect(buildFeedbackPayload({ ...base, screenshot: "data:text/plain;base64,AA" }).ok).toBe(false);
  });

  it("omits the screenshot key when there is none", () => {
    const r = buildFeedbackPayload({ ...base, screenshot: null });
    expect(r.ok && "screenshot" in r.payload).toBe(false);
  });

  it("trims the platform to 120 chars", () => {
    expect(trimPlatform("x".repeat(300))).toHaveLength(120);
  });
});

describe("pageFromReferrer", () => {
  const origin = "https://social0.app";
  it("keeps the path and drops query and hash", () => {
    expect(pageFromReferrer("https://social0.app/dashboard/posts?tab=drafts#x", origin)).toBe(
      "/dashboard/posts",
    );
  });
  it("falls back for other origins, empty and invalid referrers", () => {
    expect(pageFromReferrer("https://evil.com/a", origin)).toBe("/feedback");
    expect(pageFromReferrer("", origin)).toBe("/feedback");
    expect(pageFromReferrer("not a url", origin)).toBe("/feedback");
  });
});

describe("feedbackGate", () => {
  it("redirects a signed-out visitor to sign-in, returning to /feedback", () => {
    const g = feedbackGate({ isPending: false, hasUser: false }, signInUrl);
    expect(g).toEqual({ state: "redirect", to: signInUrl("/feedback") });
    if (g.state !== "redirect") throw new Error("expected redirect");
    expect(g.to.startsWith("/auth?callbackUrl=")).toBe(true);
    expect(decodeURIComponent(decodeURIComponent(g.to))).toContain("returnTo=/feedback");
  });
  it("waits while the session loads and allows signed-in users", () => {
    expect(feedbackGate({ isPending: true, hasUser: false }, signInUrl).state).toBe("loading");
    expect(feedbackGate({ isPending: false, hasUser: true }, signInUrl).state).toBe("allowed");
  });
});
