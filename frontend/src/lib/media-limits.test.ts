import { describe, expect, it } from "vitest";
import { getAccountsExceededByAttachments } from "./media-limits";

describe("getAccountsExceededByAttachments", () => {
  it("blocks a 100MB video for platforms our worker buffers, not for YouTube", () => {
    const f = new File([new Uint8Array(1)], "v.mp4", { type: "video/mp4" });
    Object.defineProperty(f, "size", { value: 100 * 1024 * 1024 });
    const accounts = [
      { id: "li", platform: "linkedin" },
      { id: "pin", platform: "pinterest" },
      { id: "x", platform: "twitter_x" },
      { id: "yt", platform: "youtube" },
    ];
    const { accountIds } = getAccountsExceededByAttachments(accounts, [{ file: f }]);
    expect([...accountIds].sort()).toEqual(["li", "pin", "x"]);
  });
});
