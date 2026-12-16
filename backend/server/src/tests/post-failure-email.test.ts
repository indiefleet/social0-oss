import { expect, it, vi } from "vitest";

vi.mock("@/db", () => ({ db: {} }));
vi.mock("@/lib/mail", () => ({ sendEmail: vi.fn() }));

import { buildPostFailureEmailHtml } from "@/lib/post-failure-email";

const base = { postUrl: "https://social0.app/dashboard/posts/1", connectionsUrl: "https://social0.app/dashboard/connections" };

it("links to Connections when the failure is an expired login", () => {
  const html = buildPostFailureEmailHtml({ ...base, failures: [{ platform: "linkedin", error: "Token expired, please re-authorize" }] });
  expect(html).toContain("/dashboard/connections");
});

it("does not mention reconnecting for a content error", () => {
  const html = buildPostFailureEmailHtml({ ...base, failures: [{ platform: "linkedin", error: "Post is too long (over 3000 characters)" }] });
  expect(html).not.toContain("/dashboard/connections");
});
