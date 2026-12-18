import { beforeEach, describe, expect, it, vi } from "vitest";

const { execute, sendEmail } = vi.hoisted(() => ({ execute: vi.fn(), sendEmail: vi.fn() }));
vi.mock("@/db", () => ({
  db: {
    execute,
    query: {
      userSettings: { findFirst: vi.fn().mockResolvedValue({ automationEmails: true, emailOnPostFailed: true }) },
      user: { findFirst: vi.fn().mockResolvedValue({ email: "u@example.com", name: "U" }) },
    },
  },
}));
vi.mock("@/lib/mail", () => ({ sendEmail }));
vi.mock("@/lib/env", () => ({ env: { NEXT_PUBLIC_APP_URL: "https://social0.app" } }));
vi.mock("@/lib/post-metadata-claim", () => ({
  claimPostMetadataKey: vi.fn().mockResolvedValue(true),
  releasePostMetadataKey: vi.fn(),
  FAILURE_EMAIL_SENT_KEY: "k",
}));

import { FAILURE_EMAILS_PER_DAY, countFailureEmailToday, maybeSendPostFailureEmail } from "@/lib/post-failure-email";

const failures = [{ platform: "linkedin", error: "Token expired" }];
const today = (n: number) => execute.mockResolvedValueOnce({ rows: [{ n }] });

beforeEach(() => {
  execute.mockReset();
  sendEmail.mockReset().mockResolvedValue({ id: "x" });
});

describe("failure email daily cap", () => {
  it("sends the normal email up to the daily limit", async () => {
    today(1);
    await maybeSendPostFailureEmail({ userId: "u", postId: "p1", failures });
    today(FAILURE_EMAILS_PER_DAY);
    await maybeSendPostFailureEmail({ userId: "u", postId: "p2", failures });
    expect(sendEmail).toHaveBeenCalledTimes(2);
    expect(sendEmail.mock.calls[0][0].subject).toMatch(/^Post failed on/);
  });

  it("sends one digest on the next failure, then nothing", async () => {
    today(FAILURE_EMAILS_PER_DAY + 1);
    await maybeSendPostFailureEmail({ userId: "u", postId: "p", failures });
    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(sendEmail.mock.calls[0][0].subject).toBe("Several of your posts did not publish today");
    for (let n = FAILURE_EMAILS_PER_DAY + 2; n < FAILURE_EMAILS_PER_DAY + 500; n += 100) {
      today(n);
      await maybeSendPostFailureEmail({ userId: "u", postId: `p${n}`, failures });
    }
    expect(sendEmail).toHaveBeenCalledTimes(1);
  });

  it("counts through one statement and reads the new count back", async () => {
    today(3);
    await expect(countFailureEmailToday("u", new Date("2027-01-05T10:00:00Z"))).resolves.toBe(3);
    expect(execute).toHaveBeenCalledTimes(1);
    execute.mockResolvedValueOnce({ rows: [] });
    await expect(countFailureEmailToday("no-settings-row")).resolves.toBe(0);
  });
});
