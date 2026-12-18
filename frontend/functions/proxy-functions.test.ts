import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { onRequestGet as script, onRequestPost as event } from "./s/[f]";
import { onRequestGet as preview } from "./tools-api/link-preview";

const fetchMock = vi.fn();
beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe("analytics proxy", () => {
  const send = (init: RequestInit & { duplex?: string }, token: string | undefined = "tok", f = "events") =>
    event({
      params: { f },
      request: new Request("https://social0.app/s/events", { method: "POST", ...init }),
      env: { DATABULL_TOKEN: token },
    });

  it("serves only its two paths", async () => {
    expect((await script({ params: { f: "admin" } })).status).toBe(404);
    expect((await send({ body: "{}" }, "tok", "admin")).status).toBe(404);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("answers an empty script when the upstream is down", async () => {
    fetchMock.mockRejectedValue(new Error("down"));
    expect((await script({ params: { f: "script.js" } })).status).toBe(204);
  });

  it("forwards without cookies or the referrer's query string", async () => {
    fetchMock.mockResolvedValue(new Response("ok", { status: 201 }));
    const res = await send({
      body: '{"e":1}',
      headers: { cookie: "session=abc", referer: "https://social0.app/approve/secret?t=1#x" },
    });
    expect(res.status).toBe(201);
    const [, init] = fetchMock.mock.calls[0]!;
    expect(init.body).toBe('{"e":1}');
    expect(init.headers.get("cookie")).toBeNull();
    expect(init.headers.get("referer")).toBe("https://social0.app/approve/secret");
    expect(init.headers.get("x-datacheap-proxy")).toBe("tok");
  });

  it("refuses an oversized body, declared or streamed", async () => {
    expect((await send({ body: "x".repeat(9000), headers: { "content-length": "9000" } })).status).toBe(413);
    const stream = new ReadableStream({
      start(c) {
        c.enqueue(new Uint8Array(9000));
        c.close();
      },
    });
    expect((await send({ body: stream, duplex: "half" })).status).toBe(413);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("redirects to the collector when no token is set", async () => {
    const res = await send({ body: "{}" }, "");
    expect(res.status).toBe(307);
  });
});

describe("link preview checker", () => {
  const cache = { match: vi.fn(async () => undefined), put: vi.fn() };
  beforeEach(() => vi.stubGlobal("caches", { default: cache }));
  const get = async (url: string) => {
    const res = await preview({
      request: new Request(`https://social0.app/tools-api/link-preview?url=${encodeURIComponent(url)}`),
    });
    return { status: res.status, body: (await res.json()) as { error?: string; meta?: { htmlTitle?: string } } };
  };

  it.each(["", "http://127.0.0.1/", "http://169.254.169.254/latest", "localhost:80", "file:///etc/passwd"])(
    "never fetches %j",
    async (url) => {
      const res = await get(url);
      expect(res.body.error).toBeTruthy();
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it("re-checks every redirect hop", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 302, headers: { Location: "http://10.0.0.1/" } }));
    expect((await get("https://example.com")).body.error).toContain("Private");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("stops a redirect loop", async () => {
    fetchMock.mockImplementation(
      async () => new Response(null, { status: 302, headers: { Location: "/again" } }),
    );
    expect((await get("https://example.com")).body.error).toBe("Too many redirects.");
    expect(fetchMock).toHaveBeenCalledTimes(5);
  });

  it("reports a non-page and returns a page's tags", async () => {
    fetchMock.mockResolvedValueOnce(new Response("{}", { headers: { "Content-Type": "application/json" } }));
    expect((await get("example.com/a.json")).body.error).toContain("not a web page");
    fetchMock.mockResolvedValueOnce(
      new Response("<html><head><title>Hi</title></head></html>", { headers: { "Content-Type": "text/html" } }),
    );
    expect((await get("example.com")).body.meta?.htmlTitle).toBe("Hi");
    expect(cache.put).toHaveBeenCalledTimes(1);
  });
});
