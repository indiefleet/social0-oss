import { beforeEach, describe, expect, it, vi } from "vitest";

// Every awaited db chain resolves to the next queued result.
const { queue, chain, sendEmail, sub } = vi.hoisted(() => {
  const queue: unknown[][] = [];
  const chain: unknown = new Proxy(() => chain, {
    get: (_t, prop) =>
      prop === "then"
        ? (resolve: (v: unknown) => void) => resolve(queue.shift() ?? [])
        : chain,
    apply: () => chain,
  });
  return { queue, chain, sendEmail: vi.fn(), sub: vi.fn() };
});
vi.mock("../db/index.js", () => ({ db: chain }));
vi.mock("../lib/mail.js", () => ({ sendEmail: (a: unknown) => sendEmail(a) }));
vi.mock("../lib/subscription.js", () => ({
  getSubscriptionForUser: (id: string) => sub(id),
}));

import {
  X_LINK_POST_LIMITS,
  hasXLink,
  utcMonthKey,
  utcMonthRange,
  xLinkCapError,
  xLinkCapMessage,
  xLinkLimitFor,
  xPostHasLink,
  getXLinkUsage,
} from "../lib/x-link-cap.js";
import { buildXLinkCapEmail, runXLinkCapEmails } from "../lib/x-link-cap-email.js";

beforeEach(() => {
  queue.length = 0;
  sendEmail.mockReset();
  sub.mockReset();
});

const links = (n: number) =>
  Array.from({ length: n }, () => ({ content: "see https://a.com", metadata: null, accountId: "a1" }));

describe("hasXLink", () => {
  it("matches what X wraps in t.co", () => {
    for (const t of [
      "read https://example.com/x",
      "http://foo.bar/baz",
      "example.com/x",
      "go to www.example.com now",
      "see blog.example.io.",
      "(social0.app)",
      "EXAMPLE.COM",
    ])
      expect(hasXLink(t), t).toBe(true);
  });
  it("ignores text X leaves alone", () => {
    for (const t of [
      "hello world",
      "email me@example.com",
      "@user.com is a handle",
      "#hash.com",
      "version 1.2.3",
      "e.g. this",
      "index.html and app.js",
      "end.Next sentence",
      "",
    ])
      expect(hasXLink(t), t).toBe(false);
  });
  it("looks at per-account captions and every thread part", () => {
    const md = {
      accountCaptions: { a1: "only a1: example.com" },
      twitterThread: { parts: [{ text: "one" }, { text: "two https://t.example.org" }] },
    };
    expect(xPostHasLink("plain", md, "a2")).toBe(true); // thread part
    expect(xPostHasLink("plain", { accountCaptions: { a1: "x.com" } }, "a1")).toBe(true);
    expect(xPostHasLink("x.com", { accountCaptions: { a1: "plain" } }, "a1")).toBe(false);
    expect(xPostHasLink("plain", null, "a1")).toBe(false);
  });
});

describe("limits and month", () => {
  it("is 50 for everyone but Agency, which gets 150", () => {
    for (const t of ["free", "creator", "starter", "growth", "pro", "max"])
      expect(xLinkLimitFor(t)).toBe(50);
    expect(xLinkLimitFor("agency")).toBe(150);
    expect(X_LINK_POST_LIMITS).toEqual({ agency: 150, other: 50 });
  });
  it("uses the UTC calendar month", () => {
    const at = new Date("2027-01-31T23:59:59Z");
    expect(utcMonthRange(at).start.toISOString()).toBe("2027-01-01T00:00:00.000Z");
    expect(utcMonthRange(at).end.toISOString()).toBe("2027-02-01T00:00:00.000Z");
    expect(utcMonthKey(new Date("2027-02-01T00:00:00Z"))).toBe("2027-02");
  });
  it("words the error per plan", () => {
    expect(xLinkCapMessage("creator")).toBe(
      "X link post limit reached for this month (50). Remove the link or upgrade to Agency.",
    );
    expect(xLinkCapMessage("agency")).toBe(
      "X link post limit reached for this month (150). Remove the link.",
    );
  });
});

describe("xLinkCapError", () => {
  const base = { userId: "u1", content: "buy https://a.com", metadata: null, accountIds: ["a1"] };

  it("never touches the db for text without a link", async () => {
    expect(await xLinkCapError({ ...base, content: "no link" })).toBeNull();
  });

  it("ignores a link when no selected account is on X", async () => {
    queue.push([]); // X accounts among the selection
    expect(await xLinkCapError(base)).toBeNull();
  });

  it("allows up to the limit and blocks the post after it", async () => {
    sub.mockResolvedValue({ tier: "creator" });
    queue.push([{ id: "a1" }], links(49));
    expect(await xLinkCapError(base)).toBeNull(); // 49 + 1 = 50
    queue.push([{ id: "a1" }], links(50));
    expect(await xLinkCapError(base)).toBe(xLinkCapMessage("creator")); // would be 51
  });

  it("counts one per X account that gets the link", async () => {
    sub.mockResolvedValue({ tier: "free" });
    queue.push([{ id: "a1" }, { id: "a2" }], links(49));
    expect(await xLinkCapError({ ...base, accountIds: ["a1", "a2"] })).toBe(xLinkCapMessage("free"));
  });

  it("gives Agency 150", async () => {
    sub.mockResolvedValue({ tier: "agency" });
    queue.push([{ id: "a1" }], links(100));
    expect(await xLinkCapError(base)).toBeNull();
    queue.push([{ id: "a1" }], links(150));
    expect(await xLinkCapError(base)).toBe(xLinkCapMessage("agency"));
  });
});

describe("usage notice", () => {
  it("returns nothing under 30, then the numbers", async () => {
    sub.mockResolvedValue({ tier: "creator" });
    queue.push(links(29));
    expect(await getXLinkUsage("u1")).toBeNull();
    queue.push(links(30));
    expect(await getXLinkUsage("u1")).toEqual({ used: 30, limit: 50, isAgency: false });
  });
});

describe("monthly email", () => {
  const feb = new Date("2027-02-10T10:00:00Z");

  it("has the founder copy, and no upgrade line for Agency", () => {
    const m = buildXLinkCapEmail({ count: 34, tier: "creator" });
    expect(m.subject).toBe("Your X link posts this month");
    expect(m.html).toContain("You've posted 34 X posts with links this month");
    expect(m.html).toContain("up to 50 a month");
    expect(m.html).toContain("Agency plan covers 150");
    expect(m.html).not.toContain("—");
    const a = buildXLinkCapEmail({ count: 121, tier: "agency" });
    expect(a.html).toContain("up to 150 a month");
    expect(a.html).not.toContain("Agency plan covers");
  });

  const run = (tier: string, count: number, claimed = true) => {
    sub.mockResolvedValue({ tier });
    queue.length = 0;
    queue.push([{ userId: "u1" }], links(count), [{ email: "p@x.com" }], claimed ? [{ userId: "u1" }] : []);
    return runXLinkCapEmails(feb);
  };

  it("sends at 30 once the month's claim is free", async () => {
    expect(await run("creator", 30)).toEqual({ sent: 1, failed: 0 });
    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(sendEmail.mock.calls[0]![0]).toMatchObject({
      to: "p@x.com",
      subject: "Your X link posts this month",
      idempotencyKey: "x-link-cap-2027-02-u1",
    });
  });

  it("does not send below 30, and not twice in the month", async () => {
    expect(await run("creator", 29)).toEqual({ sent: 0, failed: 0 });
    expect(await run("creator", 40, false)).toEqual({ sent: 0, failed: 0 }); // claim already taken
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("holds Agency until 120", async () => {
    expect(await run("agency", 119)).toEqual({ sent: 0, failed: 0 });
    expect(await run("agency", 120)).toEqual({ sent: 1, failed: 0 });
    expect(sendEmail.mock.calls[0]![0].html).not.toContain("Agency plan covers");
  });

  it("releases the claim when the send fails, so the next tick retries", async () => {
    sendEmail.mockRejectedValueOnce(new Error("resend down"));
    sub.mockResolvedValue({ tier: "creator" });
    queue.push([{ userId: "u1" }], links(30), [{ email: "p@x.com" }], [{ userId: "u1" }], []);
    expect(await runXLinkCapEmails(feb)).toEqual({ sent: 0, failed: 1 });
  });
});
