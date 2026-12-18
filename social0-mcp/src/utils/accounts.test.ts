import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getRequestApiKey, getRequestMcpClient, runWithApiKeyAsync } from "../request-context.js";
import type { ConnectedAccount } from "../types/index.js";
import { normalizePlatform, resolveAccountIds } from "./accounts.js";
import { inferPostForm, validatePlatformsForForm } from "./post-form.js";

const acct = (n: number, platform: string, is_active = true) =>
  ({ id: `${n}1111111-1111-4111-8111-111111111111`, platform, is_active, username: `u${n}` }) as ConnectedAccount;

describe("account resolution", () => {
  const accounts = [acct(1, "twitter_x"), acct(2, "linkedin"), acct(3, "linkedin"), acct(4, "mastodon", false)];

  it("maps aliases, including the new platforms", () => {
    assert.equal(normalizePlatform(" X "), "twitter_x");
    assert.equal(normalizePlatform("masto"), "mastodon");
    assert.equal(normalizePlatform("GBP"), "google_business");
    assert.equal(normalizePlatform("myspace"), null);
  });

  it("never guesses between two accounts, or posts to an inactive one", () => {
    const res = resolveAccountIds(["x", "linkedin", "mastodon", acct(4, "mastodon").id, "nope"], accounts);
    assert.deepEqual(res.accountIds, [accounts[0]!.id]);
    assert.equal(res.errors.length, 4);
    assert.match(res.errors[0]!, /Multiple linkedin accounts/);
  });

  it("deduplicates an account named twice", () => {
    assert.deepEqual(resolveAccountIds(["x", accounts[0]!.id], accounts).accountIds, [accounts[0]!.id]);
  });
});

describe("post form", () => {
  it("infers from the media actually attached", () => {
    assert.equal(inferPostForm({}), "text");
    assert.equal(inferPostForm({ mimeTypes: ["video/mp4"] }), "video");
    assert.equal(inferPostForm({ mimeTypes: ["image/png", "image/png"] }), "image");
    assert.equal(inferPostForm({ mimeTypes: ["image/png", "video/mp4"] }), "collection");
  });

  it("refuses a text post to a video-only network", () => {
    const errors = validatePlatformsForForm("text", [acct(5, "youtube").id], [acct(5, "youtube")]);
    assert.equal(errors.length, 1);
  });
});

describe("request context", () => {
  it("keeps concurrent callers' API keys apart", async () => {
    const run = (key: string, delay: number, mcpClient?: string) =>
      runWithApiKeyAsync(
        key,
        async () => {
          await new Promise((r) => setTimeout(r, delay));
          return [getRequestApiKey(), getRequestMcpClient()];
        },
        { mcpClient },
      );
    assert.deepEqual(await Promise.all([run("a", 10, "Claude"), run("b", 1)]), [
      ["a", "Claude"],
      ["b", undefined],
    ]);
  });
});
