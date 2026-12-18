import { apiUrl } from "@/lib/env";

/**
 * Affiliate links: `?ref=<code>` on any page sets the `s0_ref` cookie for 60
 * days, and a newer link replaces it (last click wins). The API reads it once,
 * when the account is created, so it never moves an existing account.
 */
const COOKIE = "s0_ref";
const MAX_AGE = 60 * 24 * 60 * 60;
const CODE_RE = /^[a-z0-9][a-z0-9_-]{2,31}$/;

export function captureReferral(): void {
  try {
    const code = new URLSearchParams(location.search).get("ref")?.trim().toLowerCase();
    if (!code || !CODE_RE.test(code)) return;
    // Shared with api.social0.app so sign-up (and the Google callback) sees it.
    const domain = location.hostname.endsWith("social0.app") ? "; Domain=social0.app" : "";
    const secure = location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${COOKIE}=${code}; Max-Age=${MAX_AGE}; Path=/; SameSite=Lax${domain}${secure}`;
    void fetch(apiUrl("/api/referrals/click"), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ code }),
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    // Cookies blocked: the visitor just isn't attributed.
  }
}
