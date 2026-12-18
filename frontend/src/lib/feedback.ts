/** Request building and validation for the /feedback page. No DOM access here. */

export const FEEDBACK_ENDPOINT =
  "https://feedback-inbox.vako-captions.workers.dev/v1/feedback";
export const FEEDBACK_PRODUCT = "social0";
export const FEEDBACK_PATH = "/feedback";

export const FEEDBACK_MIN_LENGTH = 3;
export const FEEDBACK_MAX_LENGTH = 5000;
export const SCREENSHOT_MAX_BYTES = 2 * 1024 * 1024;
export const SCREENSHOT_MAX_EDGE = 1600;
export const SCREENSHOT_QUALITY = 0.8;
const PLATFORM_MAX_LENGTH = 120;

export type FeedbackKind = "bug" | "idea" | "other";

export const FEEDBACK_KINDS: {
  kind: FeedbackKind;
  chip: string;
  label: string;
  placeholder: string;
}[] = [
  {
    kind: "bug",
    chip: "Bug",
    label: "What went wrong?",
    placeholder: "What did you do, what did you expect, what happened?",
  },
  {
    kind: "idea",
    chip: "Feature idea",
    label: "What should we add or change?",
    placeholder: "What should we add or change?",
  },
  {
    kind: "other",
    chip: "Other",
    label: "What is on your mind?",
    placeholder: "What is on your mind?",
  },
];

export function kindCopy(kind: FeedbackKind) {
  return FEEDBACK_KINDS.find((k) => k.kind === kind) ?? FEEDBACK_KINDS[0];
}

/**
 * Same-origin path of the page the user came from, never a query string or
 * hash. Falls back to /feedback for an empty, invalid or cross-origin referrer.
 */
export function pageFromReferrer(referrer: string, origin: string): string {
  if (!referrer) return FEEDBACK_PATH;
  try {
    const url = new URL(referrer);
    if (url.origin !== origin) return FEEDBACK_PATH;
    return url.pathname || FEEDBACK_PATH;
  } catch {
    return FEEDBACK_PATH;
  }
}

export function trimPlatform(userAgent: string): string {
  return userAgent.trim().slice(0, PLATFORM_MAX_LENGTH);
}

/** Approximate decoded byte size of a base64 data URL. */
export function dataUrlBytes(dataUrl: string): number {
  const comma = dataUrl.indexOf(",");
  const b64 = comma === -1 ? "" : dataUrl.slice(comma + 1);
  const padding = b64.endsWith("==") ? 2 : b64.endsWith("=") ? 1 : 0;
  return Math.floor((b64.length * 3) / 4) - padding;
}

export type FeedbackInput = {
  kind: FeedbackKind;
  message: string;
  email: string;
  page: string;
  version: string;
  platform: string;
  screenshot?: string | null;
  /** Honeypot value. Real users leave it empty. */
  website?: string;
};

export type FeedbackPayload = {
  product: string;
  kind: FeedbackKind;
  message: string;
  email: string;
  page: string;
  version: string;
  platform: string;
  screenshot?: string;
  website: string;
};

export type FeedbackBuild =
  | { ok: true; payload: FeedbackPayload }
  | { ok: false; error: string };

export function buildFeedbackPayload(input: FeedbackInput): FeedbackBuild {
  const message = input.message.trim();
  if (message.length < FEEDBACK_MIN_LENGTH) {
    return {
      ok: false,
      error: `Please write at least ${FEEDBACK_MIN_LENGTH} characters.`,
    };
  }
  if (message.length > FEEDBACK_MAX_LENGTH) {
    return {
      ok: false,
      error: `Please keep it under ${FEEDBACK_MAX_LENGTH} characters.`,
    };
  }
  const screenshot = input.screenshot || undefined;
  if (screenshot) {
    if (!screenshot.startsWith("data:image/jpeg;base64,")) {
      return { ok: false, error: "The screenshot must be an image." };
    }
    if (dataUrlBytes(screenshot) > SCREENSHOT_MAX_BYTES) {
      return { ok: false, error: "The screenshot is too large (2 MB max)." };
    }
  }
  return {
    ok: true,
    payload: {
      product: FEEDBACK_PRODUCT,
      kind: input.kind,
      message,
      email: input.email,
      page: input.page,
      version: input.version,
      platform: trimPlatform(input.platform),
      ...(screenshot ? { screenshot } : {}),
      website: input.website ?? "",
    },
  };
}

/** Only used for the happy path in the UI: the API answers {ok:true} or {error}. */
export function feedbackErrorMessage(status: number, error?: string): string {
  if (status === 429) return "Too many messages. Please try again in a few minutes.";
  if (status === 413) return "That is too large. Try a smaller screenshot.";
  if (status === 403) return "We could not accept that message. Please try again.";
  return error || "Something went wrong. Please try again.";
}

/** Where /feedback sends visitors who are not signed in. */
export type FeedbackGate =
  | { state: "loading" }
  | { state: "redirect"; to: string }
  | { state: "allowed" };

export function feedbackGate(
  session: { isPending: boolean; hasUser: boolean },
  signIn: (callbackPath: string) => string,
): FeedbackGate {
  if (session.isPending) return { state: "loading" };
  if (!session.hasUser) return { state: "redirect", to: signIn(FEEDBACK_PATH) };
  return { state: "allowed" };
}
