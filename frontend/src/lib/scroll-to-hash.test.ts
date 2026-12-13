import { afterEach, describe, expect, it, vi } from "vitest";
import { scrollToHash } from "./scroll-to-hash";

afterEach(() => vi.unstubAllGlobals());

describe("scrollToHash", () => {
  it("does not throw on a malformed percent escape", () => {
    vi.stubGlobal("document", { getElementById: () => null });
    expect(scrollToHash("#%")).toBe(false);
    expect(scrollToHash("#faq%E0%A4%A")).toBe(false);
  });

  it("decodes valid escapes before the lookup", () => {
    const getElementById = vi.fn(() => null);
    vi.stubGlobal("document", { getElementById });
    scrollToHash("#a%20b");
    expect(getElementById).toHaveBeenCalledWith("a b");
  });
});
