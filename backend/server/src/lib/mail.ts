import { Resend } from "resend";
import { env } from "./env.js";

type SendEmailInput = {
  to: string;
  subject: string;
  html?: string;
  /** Plain-text body; send it alone (no html) for a note that should look hand-typed. */
  text?: string;
  replyTo?: string;
  /**
   * Resend dedupes sends that share this key for 24h, so a retry after a
   * timeout (the first request may have gone through) does not mail twice.
   */
  idempotencyKey?: string;
  /** Extra headers, e.g. List-Unsubscribe from `unsubscribeHeaders()`. */
  headers?: Record<string, string>;
};

/**
 * Resend rejected or failed the send. `statusCode` / `code` come from Resend's
 * error body (e.g. 429 / `rate_limit_exceeded`) so callers can tell a
 * throttle from a permanent failure; `retryAfterSec` is the `retry-after`
 * header when Resend sent one.
 */
export class SendEmailError extends Error {
  readonly statusCode: number | null;
  readonly code: string | null;
  readonly retryAfterSec: number | null;

  constructor(
    message: string,
    details: {
      statusCode?: number | null;
      code?: string | null;
      retryAfterSec?: number | null;
    } = {},
  ) {
    super(message);
    this.name = "SendEmailError";
    this.statusCode = details.statusCode ?? null;
    this.code = details.code ?? null;
    this.retryAfterSec = details.retryAfterSec ?? null;
  }
}

function parseRetryAfterSec(
  headers: Record<string, string> | null | undefined,
): number | null {
  const raw = headers?.["retry-after"];
  if (!raw) return null;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

type SendEmailResult = {
  id?: string;
};

/**
 * Send transactional email via Cloudflare Email Sending when CF_EMAIL_* is set, else Resend.
 * Throws on API/transport failure so callers can retry (do not treat as success).
 */
export async function sendEmail({
  to,
  subject,
  html,
  text,
  replyTo,
  idempotencyKey,
  headers,
}: SendEmailInput): Promise<SendEmailResult> {
  if (env.CF_EMAIL_API_TOKEN && env.CF_EMAIL_ACCOUNT_ID) {
    return sendViaCloudflare({ to, subject, html, text, replyTo, headers });
  }
  // Lazy client so CF Workers bootstrap can inject RESEND_* before first send.
  const resend = new Resend(env.RESEND_API_KEY);
  const result = await resend.emails.send(
    {
      from: env.RESEND_FROM_EMAIL,
      to,
      subject,
      ...(html !== undefined ? { html } : {}),
      ...(text !== undefined ? { text } : {}),
      ...(replyTo ? { replyTo } : {}),
      ...(headers ? { headers } : {}),
    } as Parameters<typeof resend.emails.send>[0],
    idempotencyKey ? { idempotencyKey } : undefined,
  );

  if (result.error) {
    const msg =
      typeof result.error === "object" &&
      result.error &&
      "message" in result.error &&
      typeof (result.error as { message?: unknown }).message === "string"
        ? (result.error as { message: string }).message
        : "Resend email send failed";
    const err = result.error as { statusCode?: unknown; name?: unknown };
    throw new SendEmailError(msg, {
      statusCode: typeof err.statusCode === "number" ? err.statusCode : null,
      code: typeof err.name === "string" ? err.name : null,
      retryAfterSec: parseRetryAfterSec(result.headers),
    });
  }

  const id =
    result.data &&
    typeof result.data === "object" &&
    "id" in result.data &&
    typeof (result.data as { id?: unknown }).id === "string"
      ? (result.data as { id: string }).id
      : undefined;

  return { id };
}

/** "Name <a@b.c>" or "a@b.c" -> { address, name? } (Cloudflare's REST shape). */
export function parseFrom(from: string): { address: string; name?: string } {
  const m = from.match(/^\s*(.*?)\s*<([^>]+)>\s*$/);
  if (!m) return { address: from.trim() };
  return m[1] ? { address: m[2].trim(), name: m[1].replace(/^"|"$/g, "") } : { address: m[2].trim() };
}

/**
 * Cloudflare Email Sending (REST). No idempotency key support, so a retry after
 * a timeout can mail twice; callers already dedupe sends via their own claims.
 */
async function sendViaCloudflare({
  to,
  subject,
  html,
  text,
  replyTo,
  headers,
}: Omit<SendEmailInput, "idempotencyKey">): Promise<SendEmailResult> {
  const res = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${env.CF_EMAIL_ACCOUNT_ID}/email/sending/send`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.CF_EMAIL_API_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: parseFrom(env.RESEND_FROM_EMAIL),
        to,
        subject,
        ...(html !== undefined ? { html } : {}),
        ...(text !== undefined ? { text } : {}),
        ...(replyTo ? { reply_to: replyTo } : {}),
        ...(headers ? { headers } : {}),
      }),
    },
  );
  const body = (await res.json().catch(() => null)) as {
    success?: boolean;
    errors?: { code?: number; message?: string }[];
    result?: { message_id?: string; permanent_bounces?: string[]; suppressed_recipients?: string[] } | null;
  } | null;
  if (!res.ok || !body?.success) {
    const e = body?.errors?.[0];
    throw new SendEmailError(e?.message ?? `Cloudflare email send failed (${res.status})`, {
      statusCode: res.status,
      // 429 maps to the same code callers already treat as a throttle.
      code: res.status === 429 ? "rate_limit_exceeded" : e?.message ?? null,
      retryAfterSec: parseRetryAfterSec({ "retry-after": res.headers.get("retry-after") ?? "" }),
    });
  }
  const r = body.result;
  if (r && ((r.permanent_bounces?.length ?? 0) > 0 || (r.suppressed_recipients?.length ?? 0) > 0)) {
    throw new SendEmailError("Recipient bounced or is suppressed", { statusCode: 422, code: "recipient_rejected" });
  }
  return { id: r?.message_id };
}
