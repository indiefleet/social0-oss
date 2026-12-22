import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../lib/env.js", () => ({
  env: {
    RESEND_API_KEY: "re_test",
    RESEND_FROM_EMAIL: "abhishek from social0 <abhishek@social0.app>",
    CF_EMAIL_API_TOKEN: "cf_test",
    CF_EMAIL_ACCOUNT_ID: "acct123",
  },
}));

const { sendEmail, parseFrom, SendEmailError } = await import("../lib/mail.js");

function mockFetch(status: number, body: unknown) {
  const f = vi.fn(async () => new Response(JSON.stringify(body), { status }));
  vi.stubGlobal("fetch", f);
  return f;
}

afterEach(() => vi.unstubAllGlobals());

describe("parseFrom", () => {
  it("splits name and address", () => {
    expect(parseFrom("abhishek from social0 <abhishek@social0.app>")).toEqual({ address: "abhishek@social0.app", name: "abhishek from social0" });
    expect(parseFrom("a@b.co")).toEqual({ address: "a@b.co" });
  });
});

describe("sendEmail via Cloudflare", () => {
  it("posts the REST shape and returns the message id", async () => {
    const f = mockFetch(200, { success: true, errors: [], result: { message_id: "m1", permanent_bounces: [], suppressed_recipients: [] } });
    const r = await sendEmail({ to: "u@x.com", subject: "Hi", html: "<p>x</p>", replyTo: "abhishek@social0.app" });
    expect(r.id).toBe("m1");
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.cloudflare.com/client/v4/accounts/acct123/email/sending/send");
    expect(JSON.parse(init.body as string)).toMatchObject({ from: { address: "abhishek@social0.app", name: "abhishek from social0" }, to: "u@x.com", reply_to: "abhishek@social0.app" });
  });

  it("passes extra headers through (List-Unsubscribe)", async () => {
    const f = mockFetch(200, { success: true, result: { message_id: "m3" } });
    const headers = { "List-Unsubscribe": "<https://api.x/u>", "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" };
    await sendEmail({ to: "u@x.com", subject: "Hi", text: "x", headers });
    const [, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(init.body as string).headers).toEqual(headers);
  });

  it("maps 429 to the throttle code callers already handle", async () => {
    mockFetch(429, { success: false, errors: [{ code: 10004, message: "email.sending.error.throttled" }] });
    await expect(sendEmail({ to: "u@x.com", subject: "Hi", text: "x" })).rejects.toMatchObject({ statusCode: 429, code: "rate_limit_exceeded" });
  });

  it("treats a suppressed recipient as a failure", async () => {
    mockFetch(200, { success: true, result: { message_id: "m2", suppressed_recipients: ["u@x.com"] } });
    await expect(sendEmail({ to: "u@x.com", subject: "Hi", text: "x" })).rejects.toBeInstanceOf(SendEmailError);
  });
});
