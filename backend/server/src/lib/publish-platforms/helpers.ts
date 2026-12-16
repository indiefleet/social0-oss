/**
 * Small shared helpers used across platform publishers.
 */

import { INTERRUPTED_PUBLISH_ERROR } from "@social0/shared";

export const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const IDEMPOTENT_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * Errors raised before a connection exists. The request never left this
 * process, so even a create is safe to send again.
 */
const NEVER_SENT_CODES = new Set(["ECONNREFUSED", "ENOTFOUND", "EAI_AGAIN"]);

/** Errors that can happen after the request reached the server. */
const MAYBE_SENT_CODES = new Set([
  "ECONNRESET",
  "EPIPE",
  "ETIMEDOUT",
  "UND_ERR_SOCKET",
  "UND_ERR_HEADERS_TIMEOUT",
  "UND_ERR_BODY_TIMEOUT",
]);

function networkErrorCode(e: unknown): string | undefined {
  const cause = (e as { cause?: { code?: unknown } } | null)?.cause;
  return typeof cause?.code === "string" ? cause.code : undefined;
}

function isNetworkError(e: unknown): boolean {
  const code = networkErrorCode(e);
  if (code && (NEVER_SENT_CODES.has(code) || MAYBE_SENT_CODES.has(code))) return true;
  return e instanceof Error && e.message.includes("fetch failed");
}

/**
 * Retry fetch on network errors. Never retries an HTTP response (4xx/5xx).
 *
 * A non-idempotent request (POST, PUT, PATCH, DELETE) is retried only when the
 * connection was never established. After a reset or timeout the platform may
 * already have created the post and only the response was lost; sending it
 * again would publish a duplicate, so that error is thrown to the caller.
 */
export async function fetchWithRetry(
  url: string,
  options: RequestInit,
  opts: { retries?: number; delayMs?: number; timeoutMs?: number } = {},
): Promise<Response> {
  const retries = opts.retries ?? 2;
  const delayMs = opts.delayMs ?? 1000;
  const idempotent = IDEMPOTENT_METHODS.has((options.method ?? "GET").toUpperCase());
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      // A platform that never answers must not hold the run until the worker
      // is killed (which surfaced as "interrupted"); callers can pass a longer cap.
      return await fetch(url, {
        ...options,
        signal: options.signal ?? AbortSignal.timeout(opts.timeoutMs ?? 300_000),
      });
    } catch (e) {
      lastError = e;
      const code = networkErrorCode(e);
      const retryable = idempotent
        ? isNetworkError(e)
        : code !== undefined && NEVER_SENT_CODES.has(code);
      if (attempt < retries && retryable) {
        await sleep(delayMs);
        continue;
      }
      throw e;
    }
  }
  throw lastError;
}

/** Cap for a call that creates the post; it is also the worker's only bound (the lease heartbeat keeps renewing). */
export const CREATE_TIMEOUT_MS = 120_000;

function isTimeoutError(e: unknown): boolean {
  if (e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError")) return true;
  const code = networkErrorCode(e);
  return code === "ETIMEDOUT" || code === "UND_ERR_HEADERS_TIMEOUT" || code === "UND_ERR_BODY_TIMEOUT";
}

/**
 * fetch for a call that creates the post. A timeout is ambiguous (the platform
 * may have made the post), so it ends as INTERRUPTED_PUBLISH_ERROR, which no
 * automatic claim re-sends, instead of a plain transient failure a Retry would
 * post again. Callers must pass the error message through unchanged.
 */
export async function fetchCreate(
  url: string,
  init: RequestInit,
  timeoutMs = CREATE_TIMEOUT_MS,
): Promise<Response> {
  try {
    return await fetch(url, { ...init, signal: init.signal ?? AbortSignal.timeout(timeoutMs) });
  } catch (e) {
    if (isTimeoutError(e)) throw new Error(INTERRUPTED_PUBLISH_ERROR, { cause: e });
    throw e;
  }
}
