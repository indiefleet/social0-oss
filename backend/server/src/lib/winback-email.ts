import { sendEmail } from "./mail.js";
import { unsubscribeHeaders } from "./unsubscribe.js";

export type WinbackEmailInput = {
  userId: string;
  to: string;
  name: string | null | undefined;
  reason: string;
  fix: string;
  code: string;
  checkoutUrl: string | null;
  idempotencyKey?: string;
};

/** Plain text, in the owner's words. Nothing here is generated or personalised beyond the fields. */
export function buildWinbackEmailText(input: {
  name: string | null | undefined;
  reason: string;
  fix: string;
  code: string;
  checkoutUrl: string | null;
}): string {
  const first = input.name?.trim().split(/\s+/)[0] || "there";
  const lines = [
    `Hi ${first},`,
    "",
    `You told me ${input.reason}. That's fixed now: ${input.fix}.`,
    "",
    `If you'd like to give Social0 another go, you're very welcome. Here's 20% off your first month back, a one-time code just for you: ${input.code} (valid 30 days).`,
  ];
  if (input.checkoutUrl) {
    lines.push("", `Use it here: ${input.checkoutUrl}`);
  }
  lines.push("", "Abhishek");
  return lines.join("\n");
}

export async function sendWinbackEmail(input: WinbackEmailInput) {
  return sendEmail({
    to: input.to,
    subject: "Social0 is fixed, and a code for you",
    text: buildWinbackEmailText(input),
    idempotencyKey: input.idempotencyKey,
    headers: unsubscribeHeaders(input.userId),
  });
}
