import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/db", () => ({ db: {} }));
vi.mock("@/lib/mail", () => ({ sendEmail: vi.fn() }));

import {
  buildChurnEmail,
  CHURN_DEFAULT_START,
  dueChurn,
  runChurnEmails,
  type ChurnCandidate,
} from "@/lib/churn-email";
import { due, type PackCandidate } from "@/lib/lifecycle-emails";

const start = new Date("2026-12-19T00:00:00Z");
const now = new Date("2027-01-20T12:00:00Z");
const ago = (days: number) => new Date(now.getTime() - days * 86_400_000);
const c = (over: Partial<ChurnCandidate> = {}): ChurnCandidate => ({
  sent: {},
  automationEmails: true,
  tier: "free",
  hasPaid: true,
  cancelAtPeriodEnd: false,
  cancelledAt: null,
  planEndedAt: null,
  paymentFailedAt: null,
  lastActiveAt: null,
  ...over,
});

afterEach(() => vi.unstubAllEnvs());

describe("dueChurn", () => {
  it("fires when the plan ends (cancelled, expired or failed)", () => {
    expect(dueChurn(c({ planEndedAt: ago(1) }), now, start)).toBe("churn:2027-01-19");
    expect(dueChurn(c({ planEndedAt: new Date(now.getTime() - 60_000) }), now, start)).toBeNull();
  });

  it("fires on a cancel that is still running out its period", () => {
    const paying = c({ tier: "creator", cancelAtPeriodEnd: true, cancelledAt: ago(1) });
    expect(dueChurn(paying, now, start)).toBe("churn:2027-01-19");
    expect(dueChurn({ ...paying, cancelAtPeriodEnd: false }, now, start)).toBeNull();
  });

  it("fires on_hold only after the card email's week", () => {
    expect(dueChurn(c({ paymentFailedAt: ago(3) }), now, start)).toBeNull();
    expect(dueChurn(c({ paymentFailedAt: ago(8) }), now, start)).toBe("churn:2027-01-12");
  });

  it("fires for a paying customer after 21 days idle, not before", () => {
    const paying = { tier: "creator", lastActiveAt: ago(22) };
    expect(dueChurn(c(paying), now, start)).toBe("churn:2027-01-19");
    expect(dueChurn(c({ ...paying, lastActiveAt: ago(20) }), now, start)).toBeNull();
    expect(dueChurn(c({ ...paying, lastActiveAt: null }), now, start)).toBeNull();
  });

  it("ignores churn from before the start date", () => {
    expect(dueChurn(c({ planEndedAt: new Date("2026-12-10T00:00:00Z") }), now, start)).toBeNull();
    expect(dueChurn(c({ cancelledAt: new Date("2026-12-18T10:00:00Z") }), now, start)).toBeNull();
    // Last seen Nov 20: the 21-day mark (Dec 11) was crossed before the start.
    expect(dueChurn(c({ tier: "creator", lastActiveAt: new Date("2026-11-20T00:00:00Z") }), now, start)).toBeNull();
  });

  it("does not mail the later end of a churn that began before the start", () => {
    const early = new Date("2026-12-10T00:00:00Z");
    expect(dueChurn(c({ cancelledAt: early, planEndedAt: ago(1) }), now, start)).toBeNull();
    expect(dueChurn(c({ paymentFailedAt: early, tier: "creator", cancelAtPeriodEnd: true, cancelledAt: ago(1) }), now, start)).toBeNull();
  });

  it("never emails someone who never paid or opted out", () => {
    expect(dueChurn(c({ hasPaid: false, planEndedAt: ago(1) }), now, start)).toBeNull();
    expect(dueChurn(c({ hasPaid: false, tier: "creator", lastActiveAt: ago(22) }), now, start)).toBeNull();
    expect(dueChurn(c({ automationEmails: false, planEndedAt: ago(1) }), now, start)).toBeNull();
  });

  it("sends once per churn and again only after 90 days", () => {
    const base = c({ planEndedAt: ago(1) });
    expect(dueChurn({ ...base, sent: { "churn:2027-01-19": ago(0).toISOString() } }, now, start)).toBeNull();
    expect(dueChurn({ ...base, sent: { "churn:2026-12-20": ago(30).toISOString() } }, now, start)).toBeNull();
    expect(dueChurn({ ...base, sent: { "churn:2026-10-01": ago(91).toISOString() } }, now, start)).toBe("churn:2027-01-19");
    expect(dueChurn({ ...base, sent: { cancel: ago(5).toISOString() } }, now, start)).toBeNull();
  });
});

describe("email", () => {
  it("is the plain note, addressed by first name", () => {
    const { subject, text } = buildChurnEmail("Ada Lovelace");
    expect(subject).toBe("Quick question about Social0");
    expect(text.startsWith("Hi Ada,\n\nI'm Abhishek, I built Social0.")).toBe(true);
    expect(text.endsWith("I read every reply.\n\nAbhishek")).toBe(true);
    expect(buildChurnEmail(null).text.startsWith("Hi there,")).toBe(true);
    expect(text).not.toContain("\u2014");
  });
});

describe("run", () => {
  it("does nothing when CHURN_EMAIL is off", async () => {
    vi.stubEnv("CHURN_EMAIL", "off");
    await expect(runChurnEmails(now)).resolves.toEqual({ sent: 0, failed: 0 });
  });

  it("defaults the start after the manual send of 2026-12-18", () => {
    expect(CHURN_DEFAULT_START.getTime()).toBeGreaterThan(Date.parse("2026-12-18T23:59:59Z"));
  });

  it("replaces the old cancel note while on", () => {
    const u: PackCandidate = {
      createdAt: ago(90), sent: {}, automationEmails: true, tier: "creator", hasPaid: true,
      freePostsUsed: 0, accounts: 1, published7d: 0, scheduled7d: 0, cancelledAt: ago(0.1),
      cancelAtPeriodEnd: true, planEndedAt: null, paymentFailedAt: null, postsTotal: 0, hasApiKey: false,
    };
    expect(due(u, now)).toBeNull();
    vi.stubEnv("CHURN_EMAIL", "off");
    expect(due(u, now)).toBe("cancel");
  });
});
