import type { FastifyInstance } from "fastify";
import { eq } from "drizzle-orm";
import { db } from "../../db/index.js";
import { user } from "../../db/schema.js";
import { verifyAdminRequest } from "../../lib/admin-auth.js";
import { appBaseUrl } from "../../lib/env.js";
import { enforceRateLimit, slidingWindowLimiter } from "../../lib/ratelimit.js";
import { createWinbackCode } from "../../lib/winback.js";
import { sendWinbackEmail } from "../../lib/winback-email.js";

const adminWinbackLimiter = slidingWindowLimiter(30, "1 m", "rl:admin_winback");
const MAX_TEXT = 500;

function text(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 && trimmed.length <= MAX_TEXT ? trimmed : null;
}

/**
 * Owner-approved win-back mail. Nothing here runs on its own: each call is one
 * person the owner chose, with the reason they gave and what was fixed.
 */
export async function registerAdminWinbackRoutes(app: FastifyInstance) {
  app.post("/admin/winback", async (request, reply) => {
    if (!verifyAdminRequest(request)) {
      return reply.status(401).send({ error: "Unauthorized" });
    }
    const rate = await enforceRateLimit(adminWinbackLimiter, "admin_winback");
    if (!rate.allowed) {
      return reply.status(rate.status).send({ error: rate.error });
    }

    const body = (request.body && typeof request.body === "object"
      ? request.body
      : {}) as Record<string, unknown>;
    const userId = text(body.userId);
    const reason = text(body.reason);
    const fix = text(body.fix);
    if (!userId || !reason || !fix) {
      return reply.status(400).send({
        error: `userId, reason and fix are required strings (max ${MAX_TEXT} chars).`,
      });
    }

    const target = await db.query.user.findFirst({
      where: eq(user.id, userId),
      columns: { id: true, name: true, email: true },
    });
    if (!target?.email) {
      return reply.status(404).send({ error: "User not found." });
    }

    const { code, expiresAt, reused } = await createWinbackCode(target.id);
    const checkoutUrl = `${appBaseUrl()}/dashboard/billing?winback=${encodeURIComponent(code)}`;
    await sendWinbackEmail({
      userId: target.id,
      to: target.email,
      name: target.name,
      reason,
      fix,
      code,
      checkoutUrl,
      // A retried request with the same code never mails twice.
      idempotencyKey: `winback-${target.id}-${code}`,
    });
    return { ok: true, code, expiresAt: expiresAt.toISOString(), reused };
  });
}
