/**
 * "Use your own X app" credential routes. Session cookie only: an API key
 * (CLI / MCP / `/v1`) can never read or set X app keys. See
 * services/x-app-credentials.ts for the rules.
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { ZodError } from "zod";
import { requireSessionUserId, unauthorized } from "../../middleware/auth.js";
import { requireWorkspacePermissionForUser } from "../../lib/workspace/session.js";
import type { WorkspacePermission } from "../../lib/workspace/permissions.js";
import { enforceRateLimit, xAppCredentialLimiter } from "../../lib/ratelimit.js";
import {
  XAppError,
  createXAppCredential,
  deleteXAppCredential,
  getXAppState,
  retryXAppCredential,
  updateXAppCredential,
  type XAppActor,
} from "../../services/x-app-credentials.js";

type Resolved =
  | { ok: true; actor: XAppActor }
  | { ok: false };

async function resolveActor(
  request: FastifyRequest,
  reply: FastifyReply,
  permission: WorkspacePermission,
  opts: { rateLimit: boolean },
): Promise<Resolved> {
  const userId = await requireSessionUserId(request);
  if (!userId) {
    await reply.status(401).send(unauthorized());
    return { ok: false };
  }
  const ws = await requireWorkspacePermissionForUser(userId, permission);
  if (!ws.ok) {
    await reply.status(ws.statusCode).send({ error: ws.error });
    return { ok: false };
  }
  if (opts.rateLimit) {
    const rate = await enforceRateLimit(xAppCredentialLimiter, userId);
    if (!rate.allowed) {
      await reply.status(rate.status).send({ error: rate.error });
      return { ok: false };
    }
  }
  return {
    ok: true,
    actor: {
      actorUserId: userId,
      resourceUserId: ws.ctx.resourceUserId,
      ipAddress: request.ip ?? null,
      userAgent: typeof request.headers["user-agent"] === "string" ? request.headers["user-agent"] : null,
    },
  };
}

/** Expected refusals as JSON; anything else is logged without the body (it may hold keys). */
async function sendError(reply: FastifyReply, err: unknown, where: string): Promise<void> {
  if (err instanceof XAppError) {
    await reply.status(err.status).send({ error: err.message, code: err.code });
    return;
  }
  if (err instanceof ZodError) {
    const message = err.errors[0]?.message ?? "Check the Client ID and Client Secret.";
    await reply.status(400).send({ error: message, code: "invalid_input" });
    return;
  }
  console.error(`[x-app] ${where} failed:`, err instanceof Error ? err.name : "error");
  await reply.status(500).send({ error: "Something went wrong saving your X app. Try again." });
}

export async function registerXAppRoutes(app: FastifyInstance) {
  app.get("/x-app/credentials", async (request, reply) => {
    const r = await resolveActor(request, reply, "view_connections", { rateLimit: false });
    if (!r.ok) return;
    const { accountId } = (request.query ?? {}) as { accountId?: string };
    try {
      return await getXAppState(r.actor.resourceUserId, {
        accountId: typeof accountId === "string" ? accountId : null,
      });
    } catch (e) {
      return sendError(reply, e, "get");
    }
  });

  app.post("/x-app/credentials", async (request, reply) => {
    const r = await resolveActor(request, reply, "manage_connections", { rateLimit: true });
    if (!r.ok) return;
    try {
      const result = await createXAppCredential(r.actor, request.body);
      return reply.status(201).send(result);
    } catch (e) {
      return sendError(reply, e, "save");
    }
  });

  app.put("/x-app/credentials/:id", async (request, reply) => {
    const r = await resolveActor(request, reply, "manage_connections", { rateLimit: true });
    if (!r.ok) return;
    const { id } = request.params as { id: string };
    try {
      return await updateXAppCredential(r.actor, id, request.body);
    } catch (e) {
      return sendError(reply, e, "update");
    }
  });

  app.post("/x-app/credentials/:id/verify", async (request, reply) => {
    const r = await resolveActor(request, reply, "manage_connections", { rateLimit: true });
    if (!r.ok) return;
    const { id } = request.params as { id: string };
    try {
      return await retryXAppCredential(r.actor, id);
    } catch (e) {
      return sendError(reply, e, "retry");
    }
  });

  app.delete("/x-app/credentials/:id", async (request, reply) => {
    const r = await resolveActor(request, reply, "manage_connections", { rateLimit: true });
    if (!r.ok) return;
    const { id } = request.params as { id: string };
    try {
      await deleteXAppCredential(r.actor, id);
      return reply.status(204).send();
    } catch (e) {
      return sendError(reply, e, "delete");
    }
  });
}
