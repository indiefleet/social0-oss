/**
 * OAuth 2.0 helpers for "use your own X app", and the request shape for both
 * X auth modes: an own-app (OAuth 2.0) account sends a Bearer token to the v2
 * endpoints, a Social0-app (OAuth 1.0a) account keeps its signed requests to
 * the same URLs as before.
 */
import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  X_OAUTH2_SCOPES,
  XOAuth2Error,
  buildXOAuth2AuthorizeUrl,
  classifyXTokenError,
  createXPkcePair,
  exchangeXOAuth2Code,
  probeXOAuth2Client,
  refreshXOAuth2Token,
} from "@social0/shared/lib/x-oauth2";
import { createTwitterTweetFetch } from "../lib/twitter-tweet-fetch.js";
import { uploadTwitterImageFetch, uploadTwitterVideoFetch } from "../lib/twitter-media-upload-fetch.js";
import type { XAuth } from "../lib/x-auth.js";

const client = { clientId: "my-client-id-123", clientSecret: "my-client-secret-456" };
const basic = `Basic ${Buffer.from(`${client.clientId}:${client.clientSecret}`).toString("base64")}`;
const oauth2: XAuth = { mode: "oauth2", accessToken: "bearer-token", credentialId: "cred-1" };

type Call = { url: string; init: RequestInit };
let calls: Call[] = [];
function stubFetch(answer: (url: string, init: RequestInit) => Response) {
  calls = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit = {}) => {
      calls.push({ url: String(url), init });
      return answer(String(url), init);
    }),
  );
}
const header = (c: Call, name: string) => new Headers(c.init.headers).get(name);

beforeEach(() => {
  process.env.TWITTER_CONSUMER_KEY = "test-key";
  process.env.TWITTER_CONSUMER_SECRET = "test-secret";
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("authorize URL and PKCE", () => {
  it("uses S256, the documented scopes, and an opaque state", () => {
    const { verifier, challenge } = createXPkcePair();
    expect(verifier.length).toBeGreaterThanOrEqual(43);
    expect(challenge).toBe(createHash("sha256").update(verifier).digest("base64url"));
    const url = new URL(
      buildXOAuth2AuthorizeUrl({
        clientId: client.clientId,
        redirectUri: "https://api.example.test/api/connect/twitter_x/oauth2/callback",
        state: "abc",
        codeChallenge: challenge,
      }),
    );
    expect(url.origin + url.pathname).toBe("https://x.com/i/oauth2/authorize");
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
    expect(url.searchParams.get("response_type")).toBe("code");
    const scopes = url.searchParams.get("scope")!.split(" ");
    for (const s of ["tweet.read", "tweet.write", "users.read", "offline.access", "media.write"]) {
      expect(scopes).toContain(s);
    }
    expect(scopes).toEqual([...X_OAUTH2_SCOPES]);
    expect(url.toString()).not.toContain(client.clientSecret);
  });

  it("refuses a state X would reject", () => {
    expect(() =>
      buildXOAuth2AuthorizeUrl({ clientId: "c", redirectUri: "https://r", state: "x".repeat(501), codeChallenge: "c" }),
    ).toThrow(/500/);
  });
});

describe("token endpoint", () => {
  it.each([
    [401, {}, "invalid_client"],
    [400, { error: "invalid_client" }, "invalid_client"],
    [400, { error: "unauthorized_client" }, "invalid_client"],
    [400, { error: "invalid_grant" }, "invalid_grant"],
    [400, { error: "invalid_request" }, "invalid_grant"],
    [429, {}, "transient"],
    [503, {}, "transient"],
  ] as const)("classifies %s %j as %s", (status, body, kind) => {
    expect(classifyXTokenError(status, body)).toBe(kind);
  });

  it("exchanges a code with Basic client auth and the PKCE verifier", async () => {
    stubFetch(() =>
      Response.json({ access_token: "at", refresh_token: "rt", expires_in: 7200, scope: "tweet.read tweet.write" }),
    );
    const tokens = await exchangeXOAuth2Code({ client, code: "c0de", codeVerifier: "v3rifier", redirectUri: "https://r" });
    expect(tokens).toMatchObject({ accessToken: "at", refreshToken: "rt" });
    expect(calls[0]!.url).toBe("https://api.x.com/2/oauth2/token");
    expect(header(calls[0]!, "authorization")).toBe(basic);
    const form = new URLSearchParams(String(calls[0]!.init.body));
    expect(Object.fromEntries(form)).toMatchObject({
      grant_type: "authorization_code",
      code: "c0de",
      code_verifier: "v3rifier",
      redirect_uri: "https://r",
    });
    expect(String(calls[0]!.init.body)).not.toContain(client.clientSecret);
  });

  it("refresh errors never carry the response body or secrets", async () => {
    stubFetch(() => Response.json({ error: "invalid_grant", error_description: "leaky detail rt-123" }, { status: 400 }));
    const err = await refreshXOAuth2Token({ client, refreshToken: "rt-123" }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(XOAuth2Error);
    expect((err as XOAuth2Error).kind).toBe("invalid_grant");
    expect(String((err as Error).message)).not.toMatch(/rt-123|leaky|my-client-secret/);
  });

  it.each([
    [401, { error: "invalid_client" }, "invalid"],
    [400, { error: "invalid_request" }, "valid"],
    [503, {}, "unknown"],
  ] as const)("the free key check reads %s as %s", async (status, body, result) => {
    stubFetch(() => Response.json(body, { status }));
    await expect(probeXOAuth2Client({ client, redirectUri: "https://r" })).resolves.toBe(result);
  });

  it("the key check never reaches X's paid endpoints", async () => {
    stubFetch(() => Response.json({}, { status: 400 }));
    await probeXOAuth2Client({ client, redirectUri: "https://r" });
    expect(calls.map((c) => c.url)).toEqual(["https://api.x.com/2/oauth2/token"]);
  });
});

describe("create tweet", () => {
  it("own X app: Bearer token, same endpoint and body", async () => {
    stubFetch(() => Response.json({ data: { id: "t1" } }, { status: 201 }));
    await createTwitterTweetFetch({ text: "hi", made_with_ai: true }, oauth2);
    expect(calls[0]!.url).toBe("https://api.twitter.com/2/tweets");
    expect(header(calls[0]!, "authorization")).toBe("Bearer bearer-token");
    expect(JSON.parse(String(calls[0]!.init.body))).toEqual({ text: "hi", made_with_ai: true });
  });

  it("Social0's app: OAuth 1.0a signature, unchanged", async () => {
    stubFetch(() => Response.json({ data: { id: "t1" } }, { status: 201 }));
    await createTwitterTweetFetch({ text: "hi" }, "tok", "sec");
    const auth = header(calls[0]!, "authorization")!;
    expect(auth.startsWith("OAuth ")).toBe(true);
    expect(auth).toContain('oauth_consumer_key="test-key"');
    expect(auth).toContain('oauth_token="tok"');
    expect(auth).not.toContain("Bearer");
  });
});

describe("media upload", () => {
  it("own X app images go to v2 /2/media/upload with a Bearer token", async () => {
    stubFetch(() => Response.json({ data: { id: "m1" } }));
    const id = await uploadTwitterImageFetch(Buffer.from("img"), "image/png", oauth2);
    expect(id).toBe("m1");
    expect(calls[0]!.url).toBe("https://api.x.com/2/media/upload");
    expect(header(calls[0]!, "authorization")).toBe("Bearer bearer-token");
    expect(JSON.parse(String(calls[0]!.init.body))).toEqual({
      media: Buffer.from("img").toString("base64"),
      media_category: "tweet_image",
    });
  });

  it("own X app videos use initialize / append / finalize", async () => {
    stubFetch((url) => {
      if (url.endsWith("/finalize")) return Response.json({ data: { id: "v1", processing_info: { state: "succeeded" } } });
      if (url.endsWith("/append")) return new Response(null, { status: 204 });
      return Response.json({ data: { id: "v1" } });
    });
    const id = await uploadTwitterVideoFetch(Buffer.from("video"), "video/mp4", oauth2);
    expect(id).toBe("v1");
    expect(calls.map((c) => c.url)).toEqual([
      "https://api.x.com/2/media/upload/initialize",
      "https://api.x.com/2/media/upload/v1/append",
      "https://api.x.com/2/media/upload/v1/finalize",
    ]);
    for (const c of calls) expect(header(c, "authorization")).toBe("Bearer bearer-token");
    expect(JSON.parse(String(calls[1]!.init.body))).toEqual({
      media: Buffer.from("video").toString("base64"),
      segment_index: 0,
    });
  });

  it("own X app videos post the media id finalize returns, not the upload session id", async () => {
    stubFetch((url) => {
      if (url.endsWith("/finalize")) return Response.json({ data: { id: "media-9", processing_info: { state: "succeeded" } } });
      if (url.endsWith("/append")) return new Response(null, { status: 204 });
      return Response.json({ data: { id: "session-1" } });
    });
    const id = await uploadTwitterVideoFetch(Buffer.from("video"), "video/mp4", oauth2);
    expect(id).toBe("media-9");
    expect(calls[1]!.url).toBe("https://api.x.com/2/media/upload/session-1/append");
  });

  it("Social0's app images still use v1.1 upload with OAuth 1.0a", async () => {
    stubFetch(() => Response.json({ media_id_string: "m9" }));
    await uploadTwitterImageFetch(Buffer.from("img"), "image/png", "tok", "sec");
    expect(calls[0]!.url).toBe("https://upload.twitter.com/1.1/media/upload.json");
    expect(header(calls[0]!, "authorization")!.startsWith("OAuth ")).toBe(true);
  });
});
