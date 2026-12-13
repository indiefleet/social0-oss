import { afterEach, describe, expect, it, vi } from "vitest";
import { onRequestPost } from "../../functions/s/[f]";
import { databullCheckoutOpen, databullCheckoutReturn, databullCoreAction } from "./databull";

function memory() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
}

afterEach(() => vi.unstubAllGlobals());

describe("databull events", () => {
  it("activates once and returns from checkout once", () => {
    const datacheap = vi.fn();
    vi.stubGlobal("window", { datacheap, localStorage: memory(), sessionStorage: memory() });
    databullCoreAction("publish");
    databullCoreAction("schedule");
    databullCheckoutReturn(); // no checkout opened
    databullCheckoutOpen("creator", "monthly");
    databullCheckoutReturn();
    databullCheckoutReturn();
    expect(datacheap.mock.calls.map((c) => c[0])).toEqual([
      "core_action",
      "activate",
      "core_action",
      "checkout_open",
      "checkout_return",
    ]);
  });
});

describe("analytics proxy without DATABULL_TOKEN", () => {
  it("redirects events to DataBull, keeping method and body", async () => {
    const res = await onRequestPost({
      request: new Request("https://social0.app/s/events", { method: "POST", body: "{}" }),
      env: {},
      params: { f: "events" },
    });
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("https://statbuddy.abhishekbr.com/api/events");
  });
});
