import { describe, expect, it } from "vitest";
import { X_BYOK_UI_ENABLED, xAppConnectUrl } from "./x-app";

describe("own X app client", () => {
  it("is off unless VITE_X_BYOK_ENABLED is set to true", () => {
    expect(import.meta.env.VITE_X_BYOK_ENABLED === "true").toBe(X_BYOK_UI_ENABLED);
    if (import.meta.env.VITE_X_BYOK_ENABLED === undefined) expect(X_BYOK_UI_ENABLED).toBe(false);
  });

  it("builds the OAuth 2.0 connect link with only ids and a return path", () => {
    const url = new URL(
      xAppConnectUrl({
        credentialId: "cred 1",
        accountId: "acc&2",
        returnTo: "/dashboard/connections?account=acc&2",
      }),
      "https://social0.test",
    );
    expect(url.pathname).toBe("/api/connect/twitter_x/oauth2");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      credentialId: "cred 1",
      accountId: "acc&2",
      returnTo: "/dashboard/connections?account=acc&2",
    });
  });

  it("leaves out the account for a new connection", () => {
    const url = new URL(xAppConnectUrl({ credentialId: "c" }), "https://social0.test");
    expect([...url.searchParams.keys()]).toEqual(["credentialId"]);
  });
});
