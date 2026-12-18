/** Mastodon post options. No Node imports: the publish worker bundle loads this. */
import type { MastodonAccountOptions, MastodonVisibility } from "../publish-platforms/types.js";

const VISIBILITIES: readonly string[] = ["public", "unlisted", "private", "direct"];
export const MAX_ALT_TEXT = 1500;

export function isMastodonVisibility(value: unknown): value is MastodonVisibility {
  return typeof value === "string" && VISIBILITIES.includes(value);
}

/** Accepts snake_case (/v1) or camelCase (composer). Unknown values are dropped. */
export function parseMastodonAccountOptions(raw: unknown): MastodonAccountOptions | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const o = raw as Record<string, unknown>;
  const visibility = typeof o.visibility === "string" ? o.visibility.toLowerCase() : undefined;
  const warning = o.content_warning ?? o.contentWarning ?? o.spoiler_text;
  const contentWarning = typeof warning === "string" ? warning.trim() : "";
  const alts = o.alt_texts ?? o.altTexts ?? (typeof o.alt_text === "string" ? [o.alt_text] : undefined);
  const altTexts = Array.isArray(alts)
    ? alts.map((a) => (typeof a === "string" ? a.trim().slice(0, MAX_ALT_TEXT) : ""))
    : [];
  const out: MastodonAccountOptions = {
    ...(isMastodonVisibility(visibility) ? { visibility } : {}),
    ...(contentWarning ? { contentWarning } : {}),
    ...(altTexts.some(Boolean) ? { altTexts } : {}),
  };
  return Object.keys(out).length ? out : undefined;
}
