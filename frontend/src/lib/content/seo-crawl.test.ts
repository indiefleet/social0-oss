import { describe, expect, it } from "vitest";
import { buildCrawlerPages } from "../../../scripts/crawler-entry";
import routeMeta from "../../../functions/route-meta.generated.json";
import { BLOG_POSTS } from "./blog";
import { FEATURES } from "./features";
import { TOOLS } from "./tools";

const pages = buildCrawlerPages();
const hrefs = (path: string) =>
  new Set(
    [...pages[path].html.matchAll(/href="https:\/\/social0\.app([^"#?]*)"/g)].map((m) => m[1]),
  );

describe("hub pages list what they link to for crawlers without JavaScript", () => {
  it("/blog links every post", () => {
    const links = hrefs("/blog");
    for (const post of BLOG_POSTS) expect(links.has(`/blog/${post.slug}`)).toBe(true);
  });

  it("/features and /tools link every page", () => {
    const features = hrefs("/features");
    for (const f of FEATURES) expect(features.has(`/features/${f.slug}`)).toBe(true);
    const tools = hrefs("/tools");
    for (const t of TOOLS) expect(tools.has(`/tools/${t.slug}`)).toBe(true);
  });

  it("/alternatives links every indexable comparison and no noindex one", () => {
    const links = hrefs("/alternatives");
    for (const [slug, meta] of Object.entries(routeMeta.alternatives) as [string, { noindex?: boolean }][]) {
      expect(links.has(`/alternatives/${slug}`), slug).toBe(!meta.noindex);
    }
  });
});

describe("route meta", () => {
  type Entry = { title: string; description: string };
  const entries: [string, Entry][] = [
    ...Object.entries(routeMeta.static as Record<string, Entry>),
    ...Object.entries(routeMeta.features as Record<string, Entry>).map(([k, v]) => [`/features/${k}`, v] as [string, Entry]),
    ...Object.entries(routeMeta.alternatives as Record<string, Entry>).map(([k, v]) => [`/alternatives/${k}`, v] as [string, Entry]),
    ...Object.entries(routeMeta.tools as Record<string, Entry>).map(([k, v]) => [`/tools/${k}`, v] as [string, Entry]),
    ...Object.entries(routeMeta.blog as Record<string, Entry>).map(([k, v]) => [`/blog/${k}`, v] as [string, Entry]),
  ].filter(([route]) => route !== "/llms.txt");

  it("has no description under 110 characters", () => {
    const short = entries.filter(([, m]) => m.description.length < 110).map(([r]) => r);
    expect(short).toEqual([]);
  });

  it("has no title or description shared by two routes", () => {
    for (const field of ["title", "description"] as const) {
      const seen = new Map<string, string>();
      for (const [route, meta] of entries) {
        expect(seen.get(meta[field]), `${field} of ${route}`).toBeUndefined();
        seen.set(meta[field], route);
      }
    }
  });
});
