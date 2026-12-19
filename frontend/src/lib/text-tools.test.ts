import { describe, expect, it } from "vitest";
import { IG_USERNAME, allFonts, checkHandle, parseTags, suggestTags, tagCost, tagProblems, formatWindow, titleChecks, usernameIdeas, withSpacers, xWeightedLength } from "./text-tools";

describe("text-tools", () => {
  it("styles letters and leaves the rest", () => {
    const f = Object.fromEntries(allFonts("Hi 1!").map((x) => [x.id, x.text]));
    expect(f.bold).toBe("𝗛𝗶 𝟭!");
    expect(f.script).toBe("ℋ𝒾 1!");
    expect(f.flip).toBe("!1 ᴉɥ");
  });
  it("makes valid usernames", () => {
    const u = usernameIdeas("Ana Lee", "travel", 3);
    expect(u.length).toBeGreaterThan(15);
    expect(u.every((x) => IG_USERNAME.test(x))).toBe(true);
    expect(usernameIdeas("", "x")).toEqual([]);
  });
  it("keeps blank lines", () => {
    expect(withSpacers("a\n\nb  ")).toBe("a\n⠀\nb");
  });
  it("converts windows across zones and days", () => {
    expect(formatWindow("America/New_York", "UTC", 0, [14, 16])).toBe("Mon 7:00 PM to 9:00 PM");
    expect(formatWindow("America/New_York", "Asia/Kolkata", 0, [14, 16])).toBe("Tue 12:30 AM to 2:30 AM");
  });
  it("weights X characters", () => {
    expect(xWeightedLength("Hi")).toBe(2);
    expect(xWeightedLength("𝗛𝗶")).toBe(4);
    expect(xWeightedLength("é")).toBe(1);
  });
  it("checks YouTube titles", () => {
    const short = titleChecks("How I grew to 10k");
    expect(short.cutOffAt60).toBe(false);
    expect(short.hasNumber).toBe(true);
    const long = titleChecks("a".repeat(101));
    expect(long.overLimit).toBe(true);
    expect(long.shown.endsWith("...")).toBe(true);
  });
  it("checks handle format", () => {
    expect(checkHandle("@anna.lee_1", "instagram").ok).toBe(true);
    expect(checkHandle("anna lee!", "tiktok").errors[0]).toContain("space");
    expect(checkHandle("a".repeat(25), "tiktok").ok).toBe(false);
    expect(checkHandle("a".repeat(25), "instagram").ok).toBe(true);
    expect(checkHandle("a..b", "instagram").warnings.length).toBe(1);
    expect(checkHandle("", "tiktok").ok).toBe(false);
  });
  it("counts YouTube tags", () => {
    expect(parseTags("a, B\nb, , c d")).toEqual(["a", "B", "c d"]);
    expect(tagCost(["ab", "c d"])).toBe(2 + 3 + 2 + 1);
    const s = suggestTags("How to grow a YouTube channel in 2027");
    expect(s[0]).toBe("how to grow a youtube channel in 2027");
    expect(tagCost(s)).toBeLessThanOrEqual(500);
    expect(tagProblems(["x", "é", "ok"]).single).toEqual(["x", "é"]);
  });
});
