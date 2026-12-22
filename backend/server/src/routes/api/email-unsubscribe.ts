import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { verifyUnsubscribeToken } from "../../lib/unsubscribe.js";
import { setAutomationEmailsForUser } from "../../services/settings.js";

function page(reply: FastifyReply, status: number, body: string) {
  return reply
    .status(status)
    .type("text/html; charset=utf-8")
    .send(
      `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex"><title>Social0 emails</title><body style="font-family:-apple-system,Segoe UI,sans-serif;max-width:480px;margin:64px auto;padding:0 16px;color:#151513">${body}</body>`,
    );
}

function params(request: FastifyRequest): { u: string; t: string } | null {
  const q = request.query as Record<string, unknown>;
  return typeof q.u === "string" && typeof q.t === "string" && verifyUnsubscribeToken(q.u, q.t)
    ? { u: q.u, t: q.t }
    : null;
}

/**
 * List-Unsubscribe target. POST is the RFC 8058 one-click (mail clients send
 * `List-Unsubscribe=One-Click` as a form body). GET only shows a button, so
 * link scanners that prefetch URLs never unsubscribe anyone.
 */
export async function registerEmailUnsubscribeRoutes(app: FastifyInstance) {
  app.addContentTypeParser(
    "application/x-www-form-urlencoded",
    { parseAs: "string" },
    (_request, body, done) => done(null, Object.fromEntries(new URLSearchParams(body as string))),
  );

  app.get("/email/unsubscribe", async (request, reply) => {
    const p = params(request);
    if (!p) return page(reply, 400, "<p>This unsubscribe link is not valid.</p>");
    const action = `?${new URLSearchParams(p)}`;
    return page(
      reply,
      200,
      `<p>Stop Social0's automation emails (tips, reminders and notes from the founder)? Sign-in and billing emails still arrive.</p><form method="post" action="${action}"><input type="hidden" name="List-Unsubscribe" value="One-Click"><button type="submit" style="padding:8px 16px;font-size:15px">Unsubscribe</button></form>`,
    );
  });

  app.post("/email/unsubscribe", async (request, reply) => {
    const p = params(request);
    if (!p) return page(reply, 400, "<p>This unsubscribe link is not valid.</p>");
    await setAutomationEmailsForUser(p.u, false);
    return page(
      reply,
      200,
      `<p>Done. You won't get automation emails any more. You can turn them back on in Settings.</p>`,
    );
  });
}
