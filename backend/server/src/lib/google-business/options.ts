import type { GoogleBusinessAccountOptions } from "../publish-platforms/types.js";

export const GOOGLE_BUSINESS_TOPIC_TYPES = ["STANDARD", "EVENT", "OFFER"] as const;
export const GOOGLE_BUSINESS_ACTION_TYPES = ["BOOK", "ORDER", "SHOP", "LEARN_MORE", "SIGN_UP", "CALL"] as const;

const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : undefined);

/** Accepts /v1 (snake_case) and composer (camelCase) spellings; drops unknown values. */
export function parseGoogleBusinessOptions(raw: unknown): GoogleBusinessAccountOptions | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  const oneOf = <T extends string>(list: readonly T[], v: unknown) =>
    list.find((x) => x === str(v)?.toUpperCase());
  const out: GoogleBusinessAccountOptions = {
    topicType: oneOf(GOOGLE_BUSINESS_TOPIC_TYPES, r.topicType ?? r.topic_type),
    actionType: oneOf(GOOGLE_BUSINESS_ACTION_TYPES, r.actionType ?? r.action_type),
    url: str(r.url),
    title: str(r.title),
    startDate: str(r.startDate ?? r.start_date),
    endDate: str(r.endDate ?? r.end_date),
    startTime: str(r.startTime ?? r.start_time),
    endTime: str(r.endTime ?? r.end_time),
    couponCode: str(r.couponCode ?? r.coupon_code),
    redeemUrl: str(r.redeemUrl ?? r.redeem_url),
    terms: str(r.terms),
  };
  const set = Object.fromEntries(Object.entries(out).filter(([, v]) => v !== undefined));
  return Object.keys(set).length > 0 ? (set as GoogleBusinessAccountOptions) : undefined;
}

const date = (v: string | undefined) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v ?? "");
  return m ? { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) } : null;
};
const time = (v: string | undefined, fallback: string) => {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(v ?? fallback);
  return m ? { hours: Number(m[1]), minutes: Number(m[2]) } : null;
};
const isHttpUrl = (v: string) => /^https?:\/\/\S+\.\S+$/i.test(v);

/** The type-specific part of a LocalPost. Throws a message the user can act on. */
export function localPostFields(o: GoogleBusinessAccountOptions = {}): Record<string, unknown> {
  const topicType = o.topicType ?? "STANDARD";
  const out: Record<string, unknown> = { topicType };

  if (topicType !== "STANDARD") {
    const kind = topicType === "EVENT" ? "event" : "offer";
    if (!o.title) throw new Error(`Add a title for the Google Business ${kind}.`);
    const startDate = date(o.startDate);
    const endDate = date(o.endDate);
    const startTime = time(o.startTime, "00:00");
    const endTime = time(o.endTime, "23:59");
    if (!startDate || !endDate || !startTime || !endTime) {
      throw new Error(`Add a start and end date for the Google Business ${kind}.`);
    }
    if (`${o.endDate}T${o.endTime ?? "23:59"}` < `${o.startDate}T${o.startTime ?? "00:00"}`) {
      throw new Error(`The Google Business ${kind} ends before it starts.`);
    }
    out.event = { title: o.title, schedule: { startDate, startTime, endDate, endTime } };
  }

  for (const link of [o.url, o.redeemUrl]) {
    if (link && !isHttpUrl(link)) throw new Error(`"${link}" is not a web address. Use a full https:// link.`);
  }

  if (topicType === "OFFER") {
    // Google ignores the button on offers.
    out.offer = {
      ...(o.couponCode && { couponCode: o.couponCode }),
      ...(o.redeemUrl && { redeemOnlineUrl: o.redeemUrl }),
      ...(o.terms && { termsConditions: o.terms }),
    };
  } else if (o.actionType === "CALL") {
    out.callToAction = { actionType: "CALL" };
  } else if (o.actionType) {
    if (!o.url) throw new Error("Add the link for the Google Business button.");
    out.callToAction = { actionType: o.actionType, url: o.url };
  }
  return out;
}
