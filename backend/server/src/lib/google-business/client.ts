/**
 * Google Business Profile API. Google approves each Cloud project before any of
 * these calls work, so the whole platform stays off unless the flag is set.
 */

export const GOOGLE_BUSINESS_SCOPE = "https://www.googleapis.com/auth/business.manage";
export const GOOGLE_BUSINESS_ACCOUNTS_API = "https://mybusinessaccountmanagement.googleapis.com/v1";
export const GOOGLE_BUSINESS_INFO_API = "https://mybusinessbusinessinformation.googleapis.com/v1";
export const GOOGLE_BUSINESS_POSTS_API = "https://mybusiness.googleapis.com/v4";

export const isGoogleBusinessEnabled = () => process.env.GOOGLE_BUSINESS_ENABLED === "true";

export type GoogleBusinessLocation = {
  /** `accounts/{a}/locations/{l}`: what local posts are created under. */
  name: string;
  title: string;
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Google API JSON
async function getJson(url: string, token: string): Promise<Record<string, any>> {
  const res = await fetch(url, {
    headers: { authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(15_000),
  });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Google API JSON
  const data = (await res.json().catch(() => ({}))) as Record<string, any>;
  if (!res.ok) throw new Error(data.error?.message ?? `Google returned ${res.status}`);
  return data;
}

async function listAll<T>(url: string, key: string, token: string): Promise<T[]> {
  const out: T[] = [];
  let pageToken = "";
  // shortcut: first 10 pages (200 accounts / 1000 locations), raise if an agency hits it.
  for (let page = 0; page < 10; page++) {
    const next = new URL(url);
    if (pageToken) next.searchParams.set("pageToken", pageToken);
    const data = await getJson(next.toString(), token);
    out.push(...((data[key] as T[] | undefined) ?? []));
    pageToken = data.nextPageToken ?? "";
    if (!pageToken) break;
  }
  return out;
}

export async function listGoogleBusinessLocations(token: string): Promise<GoogleBusinessLocation[]> {
  const accounts = await listAll<{ name: string }>(
    `${GOOGLE_BUSINESS_ACCOUNTS_API}/accounts?pageSize=20`,
    "accounts",
    token,
  );
  const found = new Map<string, GoogleBusinessLocation>();
  for (const account of accounts) {
    const locations = await listAll<{ name: string; title?: string }>(
      `${GOOGLE_BUSINESS_INFO_API}/${account.name}/locations?readMask=name,title&pageSize=100`,
      "locations",
      token,
    );
    for (const l of locations) {
      // One location can be listed under two accounts (owner and group): keep one.
      if (!found.has(l.name)) {
        found.set(l.name, { name: `${account.name}/${l.name}`, title: l.title ?? "Business location" });
      }
    }
  }
  return [...found.values()];
}
