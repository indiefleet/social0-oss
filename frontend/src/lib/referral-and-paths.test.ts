import { afterEach, describe, expect, it, vi } from "vitest";
import { captureReferral } from "./referral";
import { dashboardPathFor, getTeamIdFromPathname, mapPathToBase } from "./dashboard-base-path";

vi.mock("@/lib/env", () => ({ apiUrl: (p: string) => `https://api.test${p}` }));

describe("captureReferral", () => {
  afterEach(() => vi.unstubAllGlobals());

  function visit(href: string) {
    const url = new URL(href);
    const doc = { cookie: "" };
    const fetch = vi.fn(async () => new Response(null));
    vi.stubGlobal("location", url);
    vi.stubGlobal("document", doc);
    vi.stubGlobal("fetch", fetch);
    captureReferral();
    return { doc, fetch };
  }

  it("sets a 60 day cookie shared with the API and counts the landing", () => {
    const { doc, fetch } = visit("https://www.social0.app/pricing?ref=%20Jane_1%20");
    expect(doc.cookie).toBe("s0_ref=jane_1; Max-Age=5184000; Path=/; SameSite=Lax; Domain=social0.app; Secure");
    expect(fetch).toHaveBeenCalledWith(
      "https://api.test/api/referrals/click",
      expect.objectContaining({ body: '{"code":"jane_1"}' }),
    );
  });

  it("omits the shared domain off social0.app", () => {
    expect(visit("http://localhost:5173/?ref=jane").doc.cookie).not.toContain("Domain");
  });

  it.each(["", "?ref=", "?ref=a", "?ref=x;Domain=evil.com", "?ref=" + "a".repeat(40)])(
    "ignores %j",
    (query) => {
      const { doc, fetch } = visit(`https://social0.app/${query}`);
      expect(doc.cookie).toBe("");
      expect(fetch).not.toHaveBeenCalled();
    },
  );
});

describe("dashboard paths", () => {
  const team = "/dashboard/teams/t1";
  it("keeps account pages personal and everything else in the team", () => {
    expect(dashboardPathFor(team, "/posts?tab=1")).toBe(`${team}/posts?tab=1`);
    expect(dashboardPathFor(team, "/dashboard/billing")).toBe("/dashboard/billing");
    expect(dashboardPathFor(team)).toBe(`${team}/home`);
  });
  it("does not read /teams/create as a team", () => {
    expect(getTeamIdFromPathname("/dashboard/teams/create")).toBeNull();
  });
  it("remaps the current page when switching teams", () => {
    expect(mapPathToBase(`${team}/settings/members`, "/dashboard/teams/t2")).toBe("/dashboard/teams/t2/settings");
    expect(mapPathToBase(`${team}/settings`, "/dashboard")).toBe("/dashboard/home");
    expect(mapPathToBase(`${team}/calendar`, "/dashboard")).toBe("/dashboard/calendar");
  });
});
