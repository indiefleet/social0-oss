import type { FastifyInstance } from "fastify";
import { enforceRateLimit, publicClientLinkLimiter } from "../../lib/ratelimit.js";
import { countReferralClick } from "../../lib/referrals.js";

/** Public, no login: the SPA reports one landing on a ?ref link. */
export async function registerReferralRoutes(app: FastifyInstance) {
  app.post("/referrals/click", async (request, reply) => {
    const rate = await enforceRateLimit(publicClientLinkLimiter, `ref_click:${request.ip}`);
    if (!rate.allowed) return reply.status(204).send();
    const body = (request.body && typeof request.body === "object" ? request.body : {}) as {
      code?: unknown;
    };
    await countReferralClick(body.code);
    return reply.status(204).send();
  });
}
