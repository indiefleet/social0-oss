/** `social0 publish 76fd5d64`: a short id must never publish the wrong post. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ listPosts: vi.fn(), getPost: vi.fn() }));
vi.mock("../src/api/posts.js", () => api);

import { resolvePostId } from "../src/utils/ids.js";

const A = "76fd5d64-0000-4000-8000-000000000001";
const B = "76fd5d64-0000-4000-8000-000000000002";

beforeEach(() => {
  vi.clearAllMocks();
  api.getPost.mockRejectedValue(new Error("404"));
  api.listPosts.mockResolvedValue({ data: [{ id: A }] });
});

describe("resolvePostId", () => {
  it("takes a full UUID as is, without listing", async () => {
    expect(await resolvePostId(` ${B} `)).toBe(B);
    expect(api.listPosts).not.toHaveBeenCalled();
  });
  it("resolves a unique prefix, counting a post once across the status lists", async () => {
    expect(await resolvePostId("76FD5D64")).toBe(A);
  });
  it("refuses an ambiguous prefix", async () => {
    api.listPosts.mockResolvedValue({ data: [{ id: A }, { id: B }] });
    await expect(resolvePostId("76fd")).rejects.toThrow("Ambiguous");
  });
  it("finds a draft the unfiltered list leaves out", async () => {
    api.listPosts.mockImplementation(async ({ status }) => ({ data: status === "draft" ? [{ id: B }] : [] }));
    expect(await resolvePostId("76fd")).toBe(B);
  });
  it.each(["", "  ", "ffff"])("rejects %j", async (ref) => {
    await expect(resolvePostId(ref)).rejects.toThrow();
  });
});
