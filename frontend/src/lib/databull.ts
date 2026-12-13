/**
 * DataBull visitor/session ids, read from the cookies its script sets on
 * social0.app. Server-created Dodo checkouts need these in metadata so the
 * sale is attributed to the visitor; the API runs on another subdomain and
 * never sees these host-only cookies, so the SPA forwards them in the body.
 */
function readCookie(name: string): string | undefined {
  if (typeof document === "undefined") return undefined;
  const match = document.cookie.match(
    new RegExp("(?:^|; )" + name + "=([^;]+)"),
  );
  if (!match) return undefined;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

export function databullAttribution(): {
  databullVisitorId?: string;
  databullSessionId?: string;
} {
  return {
    databullVisitorId: readCookie("datacheap_visitor_id"),
    databullSessionId: readCookie("datacheap_session_id"),
  };
}

type GoalFn = ((name: string, props?: Record<string, string>) => void) & {
  q?: unknown[][];
};

/**
 * Record a DataBull goal (shown under Goal/Funnel). The script is deferred, so
 * before it loads calls go into `datacheap.q`, which it replays on load.
 */
export function databullGoal(name: string, props?: Record<string, string>): void {
  if (typeof window === "undefined") return;
  const w = window as unknown as { datacheap?: GoalFn };
  try {
    if (!w.datacheap) {
      const stub: GoalFn = (...args) => {
        (stub.q ??= []).push(args);
      };
      w.datacheap = stub;
    }
    w.datacheap(name, props);
  } catch {
    // Analytics must never break the app.
  }
}

function store(kind: "localStorage" | "sessionStorage"): Storage | null {
  try {
    return window[kind];
  } catch {
    return null;
  }
}

/** Main "start" button on a marketing page. */
export function ctaClick(cta: string): void {
  databullGoal("cta_click", { cta, page: window.location.pathname });
}

/** A real output (publish / schedule): `core_action` each time, `activate` once per browser. */
export function databullCoreAction(kind: string): void {
  databullGoal("core_action", { kind });
  try {
    const local = store("localStorage");
    if (local?.getItem("s0_activated")) return;
    local?.setItem("s0_activated", "1");
  } catch {
    // Storage blocked: a repeat is better than none.
  }
  databullGoal("activate", { kind });
}

const CHECKOUT_PLAN_KEY = "s0_checkout_plan";

export function databullCheckoutOpen(plan: string, interval: string): void {
  try {
    store("sessionStorage")?.setItem(CHECKOUT_PLAN_KEY, plan);
  } catch {
    // Only the return event needs it.
  }
  databullGoal("checkout_open", { plan, interval });
}

/** Back from the payment page. Fires once per `databullCheckoutOpen` in this tab. */
export function databullCheckoutReturn(): void {
  let plan: string | null;
  try {
    plan = store("sessionStorage")?.getItem(CHECKOUT_PLAN_KEY) ?? null;
    store("sessionStorage")?.removeItem(CHECKOUT_PLAN_KEY);
  } catch {
    return;
  }
  if (plan) databullGoal("checkout_return", { plan });
}

export const AUTH_METHOD_KEY = "s0_auth_method";
const SIGNUP_WINDOW_MS = 15 * 60 * 1000;

/** Fire the `signup` goal once for an account created in the last 15 minutes. */
export function trackSignupOnce(user: { id: string; createdAt?: Date | string | null }): void {
  if (!user.createdAt) return;
  const created = new Date(user.createdAt).getTime();
  if (!Number.isFinite(created) || Date.now() - created > SIGNUP_WINDOW_MS) return;
  const key = `s0_signup_goal_${user.id}`;
  let method = "unknown";
  try {
    if (localStorage.getItem(key)) return;
    localStorage.setItem(key, "1");
    method = localStorage.getItem(AUTH_METHOD_KEY) ?? method;
  } catch {
    // Storage blocked: still record it; a repeat is better than none.
  }
  databullGoal("signup", { method });
}
