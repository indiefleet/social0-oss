import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "../../db/index.js";
import { clientReportLinks } from "../../db/schema.js";
import { enforceRateLimit, publicClientLinkLimiter } from "../../lib/ratelimit.js";
import { loadPublicApproval, recordDecision } from "../../lib/agency/approvals.js";
import { ownerHasAgencyTools } from "../../lib/agency/gate.js";
import { buildMonthlyReport, monthKey } from "../../lib/agency/report.js";
import { buildSharedCalendar, resolveCalendarShareLink } from "../../lib/agency/calendar-share.js";

/** No-login pages an agency shares with its client. Token in the URL is the credential. */
async function limited(request: FastifyRequest, reply: FastifyReply): Promise<boolean> {
  const rate = await enforceRateLimit(publicClientLinkLimiter, `client_link:${request.ip}`);
  if (rate.allowed) return false;
  await reply.status(rate.status).send({ error: rate.error });
  return true;
}

export async function registerAgencyPublicRoutes(app: FastifyInstance) {
  app.get("/approvals/public/:token", async (request, reply) => {
    if (await limited(request, reply)) return;
    const { token } = request.params as { token: string };
    const res = await loadPublicApproval(token);
    reply.header("Cache-Control", "no-store");
    if (!res.ok) return reply.status(res.status).send({ error: res.error });
    const { approval, post, brand } = res;
    return {
      status: approval.status,
      comment: approval.comment,
      reviewerName: approval.reviewerName,
      post,
      brand,
    };
  });

  app.post("/approvals/public/:token", async (request, reply) => {
    if (await limited(request, reply)) return;
    const { token } = request.params as { token: string };
    const body = (request.body && typeof request.body === "object" ? request.body : {}) as Record<string, unknown>;
    const res = await recordDecision(token, {
      decision: body.decision,
      reviewerName: body.reviewerName,
      comment: body.comment,
    });
    if (!res.ok) return reply.status(res.status).send({ error: res.error });
    return { success: true, status: res.status };
  });

  app.get("/reports/public/:token", async (request, reply) => {
    if (await limited(request, reply)) return;
    const { token } = request.params as { token: string };
    const { month } = request.query as { month?: string };
    reply.header("Cache-Control", "no-store");
    const [link] = await db
      .select()
      .from(clientReportLinks)
      .where(and(eq(clientReportLinks.token, token), isNull(clientReportLinks.revokedAt)))
      .limit(1);
    if (!link || !(await ownerHasAgencyTools(link.userId))) {
      return reply.status(404).send({ error: "Not found" });
    }
    const report = await buildMonthlyReport({
      ownerUserId: link.userId,
      workspaceId: link.workspaceId,
      month: month || monthKey(new Date()),
    });
    if (!report) return reply.status(400).send({ error: "Invalid month" });
    return report;
  });

  app.get("/calendars/public/:token", async (request, reply) => {
    if (await limited(request, reply)) return;
    const { token } = request.params as { token: string };
    const { from, to } = request.query as { from?: string; to?: string };
    reply.header("Cache-Control", "no-store");
    const link = await resolveCalendarShareLink(token);
    if (!link) return reply.status(404).send({ error: "Not found" });
    const calendar = await buildSharedCalendar(link, { from, to });
    if (!calendar) return reply.status(400).send({ error: "Invalid range" });
    return calendar;
  });
}
