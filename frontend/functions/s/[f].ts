/**
 * First-party proxy for the DataBull script and its event endpoint.
 * DATABULL_TOKEN (Pages secret) is the site's proxy token; without it events
 * are redirected to DataBull so the visitor's own IP/UA still reach it.
 */
const UP = "https://statbuddy.abhishekbr.com";
const MAX_BODY = 8000;

type Context = {
  request: Request & { cf?: Record<string, unknown> };
  env: { DATABULL_TOKEN?: string };
  params: { f: string };
};

export async function onRequestGet({ params }: Pick<Context, "params">): Promise<Response> {
  if (params.f !== "script.js") return new Response("Not found", { status: 404 });
  const r = await fetch(`${UP}/js/script.js`, {
    cf: { cacheTtl: 86400, cacheEverything: true },
  } as RequestInit).catch(() => null);
  if (!r?.ok) return new Response(null, { status: 204 });
  return new Response(r.body, {
    headers: {
      "content-type": "application/javascript; charset=utf-8",
      "cache-control": "public, max-age=86400",
    },
  });
}

export async function onRequestPost({ params, request, env }: Context): Promise<Response> {
  if (params.f !== "events") return new Response("Not found", { status: 404 });
  if (!env.DATABULL_TOKEN) return Response.redirect(`${UP}/api/events`, 307);
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY) return new Response(null, { status: 413 });
  // A chunked body has no content-length: read with a hard byte limit.
  let body = "";
  if (request.body) {
    const reader = request.body.getReader();
    const decoder = new TextDecoder();
    let size = 0;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > MAX_BODY) {
          await reader.cancel().catch(() => null);
          return new Response(null, { status: 413 });
        }
        body += decoder.decode(value, { stream: true });
      }
      body += decoder.decode();
    } catch {
      return new Response(null, { status: 400 });
    }
  }
  // DataBull's proxy contract: token header + the visitor's ip/ua/geo. Cookies are not forwarded.
  const headers = new Headers({ "x-datacheap-proxy": env.DATABULL_TOKEN });
  for (const k of ["content-type", "user-agent"]) {
    const v = request.headers.get(k);
    if (v) headers.set(k, v);
  }
  const referer = request.headers.get("referer");
  if (referer) headers.set("referer", referer.split(/[?#]/)[0]!); // never forward query strings
  const cf = request.cf ?? {};
  headers.set("x-dc-ip", request.headers.get("cf-connecting-ip") ?? "");
  headers.set("x-dc-ua", request.headers.get("user-agent") ?? "");
  const geo = ["country", "region", "city", "continent", "latitude", "longitude", "asn"];
  headers.set("x-dc-geo", JSON.stringify(Object.fromEntries(geo.map((k) => [k, cf[k]]))));
  const r = await fetch(`${UP}/api/events`, { method: "POST", headers, body }).catch(() => null);
  return new Response(r?.body ?? null, {
    status: r?.status ?? 202,
    headers: { "content-type": r?.headers.get("content-type") ?? "text/plain" },
  });
}
