import { beforeEach, describe, expect, it, vi } from "vitest";

const rows = vi.hoisted(() => ({ current: [] as { id: string; status: string }[] }));
vi.mock("../db/index.js", () => ({
  db: { select: () => ({ from: () => ({ where: async () => rows.current }) }) },
}));

import { checkPostMediaOwnership, postMediaCheckError } from "../lib/post-media-refs.js";
import { MEDIA_REMOVED_ERROR } from "../lib/media-retention.js";

const A = "0b3c8a52-4d7e-4f0a-9c1e-2a6f5b7d8e90";
const B = "1b3c8a52-4d7e-4f0a-9c1e-2a6f5b7d8e91";

describe("checkPostMediaOwnership with removed media", () => {
  beforeEach(() => (rows.current = []));

  it("passes live uploads", async () => {
    rows.current = [{ id: A, status: "uploaded" }];
    expect(await checkPostMediaOwnership("u", [A], null)).toEqual({ ok: true });
  });

  it("says removed when every missing upload was removed by retention", async () => {
    rows.current = [{ id: A, status: "deleted" }];
    const res = await checkPostMediaOwnership("u", [A], null);
    expect(res).toEqual({ ok: false, reason: "removed" });
    expect(postMediaCheckError("removed", "x")).toBe(MEDIA_REMOVED_ERROR);
  });

  it("stays not_owned when an id is simply unknown", async () => {
    rows.current = [{ id: A, status: "deleted" }];
    expect(await checkPostMediaOwnership("u", [A, B], null)).toEqual({
      ok: false,
      reason: "not_owned",
    });
  });
});
