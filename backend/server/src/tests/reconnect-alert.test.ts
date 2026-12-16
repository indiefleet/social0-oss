import { describe, expect, it, vi } from "vitest";

vi.mock("@/db", () => ({ db: {} }));
vi.mock("@/lib/mail", () => ({ sendEmail: vi.fn() }));

import { buildReconnectEmail, reconnectDue, runReconnectAlerts } from "@/lib/reconnect-alert";

const now = new Date("2027-02-01T10:00:00Z");

describe("reconnect alert", () => {
  it("emails at most once a week", () => {
    expect(reconnectDue(undefined, now)).toBe(true);
    expect(reconnectDue(new Date(now.getTime() - 6 * 86_400_000).toISOString(), now)).toBe(false);
    expect(reconnectDue(new Date(now.getTime() - 8 * 86_400_000).toISOString(), now)).toBe(true);
  });

  it("names the accounts and links to Connections", () => {
    const one = buildReconnectEmail({ name: "Sam Lee", accounts: [{ platform: "linkedin", username: "sam" }] });
    expect(one.subject).toContain("LinkedIn");
    expect(one.html).toContain("Hey Sam");
    expect(one.html).toContain("/dashboard/connections");
    expect(one.html).toContain("Don't want these?");
    const many = buildReconnectEmail({ name: null, accounts: Array.from({ length: 7 }, () => ({ platform: "tiktok", username: null })) });
    expect(many.html).toContain("and 2 more");
  });

  it("does nothing unless LIFECYCLE_EMAILS is on", async () => {
    vi.stubEnv("LIFECYCLE_EMAILS", "true");
    await expect(runReconnectAlerts(now)).resolves.toEqual({ sent: 0, failed: 0 });
    vi.unstubAllEnvs();
  });
});
