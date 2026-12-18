import type { ConnectedAccount, AccountAlias } from "../types/index.js";

let cachedAccounts: ConnectedAccount[] = [];

export function setAccountCache(accounts: ConnectedAccount[]): void {
  cachedAccounts = accounts;
}

export function getAccountCache(): ConnectedAccount[] {
  return cachedAccounts;
}

export function buildAliases(accounts: ConnectedAccount[]): AccountAlias[] {
  // Stable ordering so numeric IDs don't reshuffle between runs
  const sorted = [...accounts].sort((a, b) => {
    const ac = a.created_at ?? "";
    const bc = b.created_at ?? "";
    if (ac !== bc) return ac < bc ? -1 : 1;
    return a.id.localeCompare(b.id);
  });
  return sorted.map((account, i) => ({ alias: i + 1, account }));
}

export function formatPlatformName(platform: string): string {
  if (platform === "twitter_x") return "twitter";
  return platform.replace(/_/g, " ");
}

export function formatAccountLabel(alias: AccountAlias): string {
  const platform = formatPlatformName(alias.account.platform);
  const name = alias.account.username ?? "Unknown";
  const status =
    alias.account.token_status === "expired"
      ? " (expired)"
      : !alias.account.is_active
        ? " (inactive)"
        : "";
  return `${alias.alias}. ${platform} (${name})${status}`;
}

export function resolveAliasToId(alias: number, accounts?: ConnectedAccount[]): string | null {
  const list = accounts ?? cachedAccounts;
  const index = alias - 1;
  if (index < 0 || index >= list.length) return null;
  return list[index].id;
}

export function resolveAliasesToIds(aliases: number[], accounts?: ConnectedAccount[]): string[] {
  const list = accounts ?? cachedAccounts;
  return aliases
    .map((a) => resolveAliasToId(a, list))
    .filter((id): id is string => id !== null);
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function normalizePlatformRef(platform: string): string {
  return platform
    .toLowerCase()
    .replace(/^twitter$/, "twitter_x")
    .replace(/^x$/, "twitter_x")
    .replace(/^ig$/, "instagram")
    .replace(/^fb$/, "facebook")
    .replace(/^yt$/, "youtube")
    .replace(/^li$/, "linkedin")
    .replace(/^bsky$/, "bluesky")
    .replace(/^masto$/, "mastodon")
    .replace(/^(gbp|gmb)$/, "google_business")
    .replace(/^pin$/, "pinterest");
}

/**
 * The one account a platform name stands for. Active accounts win over ones
 * the plan switched off. With two accounts on the platform (a personal and a
 * company LinkedIn) the name is ambiguous: this throws and lists their
 * numbers instead of picking the oldest, which used to post to the wrong
 * account without a word.
 */
export function resolvePlatformToIds(
  platforms: string[],
  accounts?: ConnectedAccount[],
): string[] {
  const list = accounts ?? cachedAccounts;
  const ids: string[] = [];
  for (const platform of platforms) {
    const normalized = normalizePlatformRef(platform);
    const candidates = list.filter(
      (a) =>
        a.platform === normalized ||
        formatPlatformName(a.platform) === platform.toLowerCase(),
    );
    const active = candidates.filter((a) => a.is_active);
    const pool = active.length > 0 ? active : candidates;
    if (pool.length > 1) {
      const options = pool
        .map((a) => {
          const alias = list.indexOf(a) + 1;
          return `${alias} (${a.username ?? a.id})`;
        })
        .join(", ");
      throw new Error(
        `More than one ${formatPlatformName(normalized)} account is connected: ${options}. Pass the account number from \`social0 accounts\` instead of "${platform}".`,
      );
    }
    const match = pool[0];
    if (match && !ids.includes(match.id)) ids.push(match.id);
  }
  return ids;
}

/**
 * Account refs as the CLI takes them: the number from `social0 accounts`, a
 * platform name (when only one account is on it), or an account UUID (what
 * `/v1` and the MCP take).
 */
export function resolveAccountRefs(
  refs: string[],
  accounts?: ConnectedAccount[],
): string[] {
  const list = accounts ?? cachedAccounts;
  const ids: string[] = [];
  const unmatched: string[] = [];
  for (const ref of refs) {
    const trimmed = ref.trim();
    const num = Number(trimmed);
    if (trimmed !== "" && Number.isInteger(num) && String(num) === trimmed) {
      const id = resolveAliasToId(num, list);
      if (id) ids.push(id);
      else unmatched.push(ref);
    } else if (UUID_RE.test(trimmed)) {
      const match = list.find((a) => a.id.toLowerCase() === trimmed.toLowerCase());
      if (match) ids.push(match.id);
      else unmatched.push(ref);
    } else {
      const platformIds = resolvePlatformToIds([trimmed], list);
      if (platformIds.length === 0) unmatched.push(ref);
      else ids.push(...platformIds);
    }
  }
  if (unmatched.length > 0) {
    throw new Error(
      `No matching accounts for: ${unmatched.join(", ")}. Run \`social0 accounts\` to see available IDs/platforms.`,
    );
  }
  return [...new Set(ids)];
}

export function findAliasById(id: string, accounts?: ConnectedAccount[]): number | null {
  const list = accounts ?? cachedAccounts;
  const index = list.findIndex((a) => a.id === id);
  return index >= 0 ? index + 1 : null;
}
