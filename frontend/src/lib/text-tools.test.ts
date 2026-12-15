import { describe, expect, it } from "vitest";
import { IG_USERNAME, allFonts, formatWindow, usernameIdeas, withSpacers } from "./text-tools";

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
});
