/**
 * Bundled by scripts/generate-crawler-pages.mjs (esbuild) and run in Node at
 * build time. Renders every content route to plain HTML so search and AI
 * crawlers that don't run JavaScript read the same words people see.
 * Output: functions/crawler-pages.generated.json, used by functions/_middleware.ts.
 */
import { BLOG_POSTS } from "../src/lib/content/blog";
import type { BlogBlock, BlogPost } from "../src/lib/content/blog-types";
import { FEATURES, type FeaturePage } from "../src/lib/content/features";
import { TOOLS, type ToolPage } from "../src/lib/content/tools";
import { ROUNDUPS, ROUNDUP_CHECKED, ROUNDUP_PATH, type Roundup } from "../src/lib/content/roundups";
import { AGENT_SETUPS, FREE_PLAN_FACTS, PAID_PLAN_LINE, type AgentSetup } from "../src/lib/content/agent-setups";
import { PREVIEW_PLATFORMS, SOURCES_CHECKED, postPreviewPath, type PreviewPlatform } from "../src/lib/content/free-tools";
import { STANDALONE_TOOLS, freeToolPath, type StandaloneTool } from "../src/lib/content/free-tools-standalone";
import { IMAGE_RESIZER_PATH, RESIZER_PLATFORMS, resizerPath, type ResizerPlatform } from "../src/lib/content/image-resizer";
import { ALTERNATIVES } from "../src/lib/content/alternatives";
import { CATALOG_ALTERNATIVES } from "../src/lib/content/alternatives-catalog";
import type { AlternativePage } from "../src/lib/content/alternative-page-types";
import { parseInline, slugifyHeading, type InlineNode } from "../src/lib/rich-text";
import routeMeta from "../functions/route-meta.generated.json";

const SITE = "https://social0.app";
const AUTHOR = "Abhishek BR";

export type Faq = { question: string; answer: string };
export type CrawlerPage = { html: string; faqs: Faq[] };

function esc(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function absolute(href: string): string {
  return href.startsWith("/") ? `${SITE}${href}` : href;
}

/** Same inline subset the SPA renders: **bold**, `code`, [label](href). */
function inline(text: string): string {
  return parseInline(text)
    .map((node: InlineNode) => {
      switch (node.type) {
        case "strong":
          return `<strong>${esc(node.value)}</strong>`;
        case "code":
          return `<code>${esc(node.value)}</code>`;
        case "link":
          return `<a href="${esc(absolute(node.href))}">${esc(node.value)}</a>`;
        default:
          return esc(node.value);
      }
    })
    .join("");
}

function block(b: BlogBlock): string {
  switch (b.type) {
    case "paragraph":
      return `<p>${inline(b.text)}</p>`;
    case "heading":
      return `<h2 id="${esc(slugifyHeading(b.text))}">${inline(b.text)}</h2>`;
    case "subheading":
      return `<h3>${inline(b.text)}</h3>`;
    case "list": {
      const tag = b.ordered ? "ol" : "ul";
      return `<${tag}>${b.items.map((i) => `<li>${inline(i)}</li>`).join("")}</${tag}>`;
    }
    case "table": {
      const caption = b.caption ? `<caption>${inline(b.caption)}</caption>` : "";
      const head = `<thead><tr>${b.columns.map((c) => `<th>${inline(c)}</th>`).join("")}</tr></thead>`;
      const body = `<tbody>${b.rows
        .map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join("")}</tr>`)
        .join("")}</tbody>`;
      return `<table>${caption}${head}${body}</table>`;
    }
    case "callout":
      return `<aside>${b.title ? `<strong>${inline(b.title)}</strong> ` : ""}${inline(b.text)}</aside>`;
    case "quote":
      return `<blockquote><p>${inline(b.text)}</p>${b.attribution ? `<cite>${esc(b.attribution)}</cite>` : ""}</blockquote>`;
    case "code":
      return `<pre><code>${esc(b.code)}</code></pre>`;
    case "cta":
      return `<p>${inline(b.text)} <a href="${esc(absolute(b.href))}">${esc(b.label)}</a></p>`;
  }
  return "";
}

function faqHtml(faqs: Faq[]): string {
  if (!faqs.length) return "";
  return `<h2 id="faq">Frequently asked questions</h2>${faqs
    .map((f) => `<h3>${inline(f.question)}</h3><p>${inline(f.answer)}</p>`)
    .join("")}`;
}

function article(inner: string): string {
  return `<article id="prerender">${inner}</article>`;
}

function blogPage(post: BlogPost): CrawlerPage {
  const updated = post.dateModified ?? post.datePublished;
  const related = (post.relatedPaths ?? [])
    .map((r) => `<li><a href="${esc(absolute(r.href))}">${esc(r.label)}</a></li>`)
    .join("");
  const html = article(
    `<h1>${esc(post.title)}</h1>` +
      `<p>By <a href="${SITE}/about">${AUTHOR}</a> · Published <time datetime="${post.datePublished}">${post.datePublished}</time>` +
      (updated !== post.datePublished ? ` · Updated <time datetime="${updated}">${updated}</time>` : "") +
      ` · ${post.readingMinutes} min read</p>` +
      `<p>${inline(post.excerpt)}</p>` +
      post.body.map(block).join("") +
      faqHtml(post.faq ?? []) +
      (related ? `<h2>Related</h2><ul>${related}</ul>` : "") +
      `<p><a href="${SITE}/blog">All guides</a> · <a href="${SITE}/">Social0</a> · <a href="${SITE}/pricing">Pricing</a></p>`,
  );
  return { html, faqs: post.faq ?? [] };
}

function steps(items: { step: number; title: string; description: string }[]): string {
  if (!items.length) return "";
  return `<h2>How it works</h2><ol>${items
    .map((s) => `<li><strong>${esc(s.title)}</strong>: ${inline(s.description)}</li>`)
    .join("")}</ol>`;
}

function benefits(title: string, items: { title: string; description: string }[]): string {
  if (!items.length) return "";
  return `<h2>${esc(title)}</h2>${items
    .map((b) => `<h3>${esc(b.title)}</h3><p>${inline(b.description)}</p>`)
    .join("")}`;
}

function featurePage(f: FeaturePage): CrawlerPage {
  const html = article(
    `<h1>${esc(f.heroHeadline)}</h1><p>${inline(f.heroSubheadline)}</p><p>${inline(f.intro)}</p>` +
      benefits("Why use Social0 for this", f.benefits) +
      benefits("Options before you publish", f.prePostOptions ?? []) +
      steps(f.howItWorks) +
      faqHtml(f.faq) +
      `<p><a href="${SITE}/pricing">Pricing</a> · <a href="${SITE}/features">All features</a> · <a href="${SITE}/">Social0</a></p>`,
  );
  return { html, faqs: f.faq };
}

function toolPage(t: ToolPage): CrawlerPage {
  const docs = t.docsHref ? ` · <a href="${esc(absolute(t.docsHref))}">Docs</a>` : "";
  const html = article(
    `<h1>${esc(t.heroHeadline)}</h1><p>${inline(t.heroSubheadline)}</p><p>${inline(t.intro)}</p>` +
      (t.lead ? `<h2>${esc(t.lead.heading)}</h2><p>${inline(t.lead.answer)}</p>` : "") +
      benefits("What you get", t.benefits) +
      steps(t.howItWorks) +
      faqHtml(t.faq) +
      `<p><a href="${SITE}/pricing">Pricing</a>${docs} · <a href="${SITE}/tools">All tools</a></p>`,
  );
  return { html, faqs: t.faq };
}

function agentSetupPage(a: AgentSetup): CrawlerPage {
  const blocks = a.blocks
    .map(
      (b) =>
        `<h3>${esc(b.label)}</h3><pre><code>${esc(b.code)}</code></pre>${b.note ? `<p>${inline(b.note)}</p>` : ""}`,
    )
    .join("");
  const prompts = a.prompts
    .map((p) => `<li><strong>${esc(p.prompt)}</strong> ${inline(p.result)}</li>`)
    .join("");
  const facts = FREE_PLAN_FACTS.map(([k, v]) => `<tr><th scope="row">${esc(k)}</th><td>${esc(v)}</td></tr>`).join("");
  const related = a.related.map((r) => `<a href="${esc(absolute(r.href))}">${esc(r.label)}</a>`).join(" · ");
  const html = article(
    `<h1>${esc(a.heroHeadline)}</h1><p>${inline(a.heroSubheadline)}</p>` +
      `<h2>Install</h2>${blocks}` +
      `<h2>Setup in 3 steps</h2><ol>${a.steps.map((x) => `<li>${inline(x)}</li>`).join("")}</ol>` +
      `<h2>Example prompts and what happens</h2><ul>${prompts}</ul>` +
      `<h2>Sign-in and security</h2><p>${inline(a.auth)}</p>` +
      `<h2>Free plan and limits</h2><table><tbody>${facts}</tbody></table><p>${esc(PAID_PLAN_LINE)}</p>` +
      `<ul>${a.limits.map((l) => `<li>${inline(l)}</li>`).join("")}</ul>` +
      faqHtml(a.faq) +
      `<p>${related} · <a href="${SITE}/mcp">MCP server</a> · <a href="https://docs.social0.app/docs/integrations/mcp">MCP docs</a> · <a href="${SITE}/pricing">Pricing</a></p>`,
  );
  return { html, faqs: a.faq };
}

function roundupPage(r: Roundup): CrawlerPage {
  const entries = r.entries
    .map(
      (e) =>
        `<h2>${esc(e.name)}${e.ours ? " (ours, #1 pick)" : ""}</h2><p>${inline(e.summary)}</p><ul>${e.facts
          .map((f) => `<li>${inline(f.text)} <a href="${esc(f.source)}">source</a></li>`)
          .join("")}</ul>${
          e.ours
            ? `<p><strong>Best when:</strong> ${esc(e.fitsWhen)}</p><p><a href="${SITE}/auth">Try Social0 free</a></p>`
            : `<p><strong>Only if</strong> ${esc(e.fitsWhen)}</p><p><a href="${esc(e.site)}" rel="nofollow">${esc(e.name)} website</a></p>`
        }`,
    )
    .join("");
  const related = r.related.map((x) => `<a href="${esc(absolute(x.href))}">${esc(x.label)}</a>`).join(" · ");
  const html = article(
    `<h1>${esc(r.h1)}</h1><p>${inline(r.intro)}</p><p><strong>Our pick:</strong> ${esc(r.verdict)} <a href="${SITE}/auth">Try Social0 free</a></p><p>Facts checked ${ROUNDUP_CHECKED}. Social0 is our product, so it is listed first; the rest are alphabetical.</p>` +
      `<h2>What we looked at</h2><ul>${r.lens.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>` +
      entries +
      `<h2>Why Social0 is the better choice here</h2><ul>${r.whyUs.map((w) => `<li>${inline(w)}</li>`).join("")}</ul><p><a href="${SITE}/auth">Try Social0 free</a></p>` +
      `<h2>How to choose</h2><ul>${r.howToChoose.map((h) => `<li>${esc(h)}</li>`).join("")}</ul>` +
      faqHtml(r.faq) +
      `<p>${related} · <a href="${SITE}/pricing">Pricing</a></p>`,
  );
  return { html, faqs: r.faq };
}

function previewToolPage(p: PreviewPlatform): CrawlerPage {
  const others = PREVIEW_PLATFORMS.filter((x) => x.slug !== p.slug)
    .map((x) => `<a href="${SITE}${postPreviewPath(x.slug)}">${esc(x.name)} character counter</a>`)
    .join(" · ");
  const html = article(
    `<h1>${esc(p.name)} Post Preview &amp; Character Counter</h1><p>${esc(p.intro)}</p>` +
      `<h2>How to use it</h2><ol><li>Paste or write your post.</li><li>Pick a network to see its preview and where it gets cut.</li><li>Fix anything in red, then schedule it with Social0.</li></ol>` +
      `<h2>${esc(p.name)} limits</h2><ul>${p.limits.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>` +
      (p.sources?.length ? `<p>Sources (checked ${SOURCES_CHECKED}): ${p.sources.map((x) => `<a href="${x.href}">${esc(x.label)}</a>`).join(" · ")}</p>` : "") +
      `<h2>Tips for ${esc(p.name)} posts</h2><ul>${p.tips.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>` +
      faqHtml(p.faq) +
      `<p>${others}</p><p><a href="${SITE}/free-tools">All free tools</a> · <a href="${SITE}/pricing">Social0 pricing</a></p>`,
  );
  return { html, faqs: p.faq };
}

function standaloneToolPage(t: StandaloneTool): CrawlerPage {
  const html = article(
    `<h1>${esc(t.name)}</h1><p>${esc(t.intro)}</p>` +
      `<h2>How to use it</h2><ol>${t.howTo.map((h) => `<li>${esc(h)}</li>`).join("")}</ol>` +
      `<h2>Good to know</h2><ul>${t.notes.map((n) => `<li>${esc(n)}</li>`).join("")}</ul>` +
      faqHtml(t.faq) +
      `<p><a href="${SITE}/free-tools">All free tools</a> · <a href="${SITE}${postPreviewPath("linkedin")}">LinkedIn post preview</a> · <a href="${SITE}/pricing">Social0 pricing</a></p>`,
  );
  return { html, faqs: t.faq };
}

function resizerPage(p: ResizerPlatform): CrawlerPage {
  const rows = p.formats.map((f) => `<tr><td>${esc(f.label)}</td><td>${f.w} x ${f.h} px</td><td>${esc(f.note ?? "")}</td></tr>`).join("");
  const html = article(
    `<h1>${esc(p.name)} Image Resizer</h1><p>Drop in any image and get every ${esc(p.name)} size at once, cropped to fill or fitted with a background. It runs in your browser, so nothing is uploaded.</p>` +
      `<h2>${esc(p.name)} image sizes</h2><table><thead><tr><th>Format</th><th>Size</th><th>Note</th></tr></thead><tbody>${rows}</tbody></table>` +
      `<h2>How to use it</h2><ol><li>Drop in your image.</li><li>Choose Crop to fill, or Fit with background to keep the whole picture.</li><li>Download the sizes you need as JPG, or post one straight to ${esc(p.name)} with Social0.</li></ol>` +
      `<h2>Crop or fit?</h2><p>Crop to fill keeps the image full-bleed and trims the edges evenly. Fit with background keeps everything visible and fills the gaps with a colour, which suits logos, screenshots and text.</p>` +
      `<h2>Tips for ${esc(p.name)} images</h2><ul>${p.tips.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>` +
      faqHtml(p.faq) +
      `<p>${RESIZER_PLATFORMS.filter((x) => x.slug !== p.slug).map((x) => `<a href="${SITE}${resizerPath(x.slug)}">${esc(x.name)} image sizes</a>`).join(" · ")}</p>` +
      `<p><a href="${SITE}${IMAGE_RESIZER_PATH}">All platforms</a> · <a href="${SITE}/free-tools">All free tools</a></p>`,
  );
  return { html, faqs: p.faq };
}

function freeToolsHubPage(): CrawlerPage {
  const counters = PREVIEW_PLATFORMS.map((p) => `<li><a href="${SITE}${postPreviewPath(p.slug)}">${esc(p.name)} post preview and character counter</a>: ${esc(p.limits[0])}</li>`).join("");
  const tools = STANDALONE_TOOLS.map((t) => `<li><a href="${SITE}${freeToolPath(t.slug)}">${esc(t.name)}</a>: ${esc(t.metaDescription)}</li>`).join("");
  const resizers = RESIZER_PLATFORMS.map((p) => `<li><a href="${SITE}${resizerPath(p.slug)}">${esc(p.name)} image sizes</a>: ${p.formats.map((f) => `${esc(f.label)} ${f.w} x ${f.h}`).join(", ")}</li>`).join("");
  const html = article(
    `<h1>Free social media tools</h1><p>Small tools that each do one job, free and without an account: check a post against every network's character limit, format LinkedIn text, split a thread, resize images for every platform, cut an Instagram grid or carousel, and make memes and meme videos. Everything runs in your browser, so nothing you upload leaves your device. When a post is ready, Social0 schedules it to X, LinkedIn, Instagram, Facebook, Threads, TikTok, YouTube, Pinterest, Bluesky and Mastodon in one go.</p>` +
      `<h2>Writing, video and image tools</h2><ul>${tools}</ul>` +
      `<h2>Post preview and character counters</h2><ul>${counters}</ul>` +
      `<h2><a href="${SITE}${IMAGE_RESIZER_PATH}">Image resizer</a></h2><ul>${resizers}</ul>` +
      `<p><a href="${SITE}/pricing">Social0 pricing</a> · <a href="${SITE}/">Social0</a></p>`,
  );
  return { html, faqs: [] };
}

function resizerHubPage(): CrawlerPage {
  const sections = RESIZER_PLATFORMS.map(
    (p) => `<h2><a href="${SITE}${resizerPath(p.slug)}">${esc(p.name)}</a></h2><ul>${p.formats.map((f) => `<li>${esc(f.label)}: ${f.w} x ${f.h} px</li>`).join("")}</ul>`,
  ).join("");
  const html = article(
    `<h1>Social Media Image Resizer</h1><p>Drop in one image and get it sized for all 10 networks at once, cropped to fill or fitted with a background. It runs in your browser, so nothing is uploaded.</p>${sections}` +
      `<p><a href="${SITE}/free-tools">All free tools</a> · <a href="${SITE}/pricing">Social0 pricing</a></p>`,
  );
  return { html, faqs: [] };
}

function alternativePage(a: AlternativePage): CrawlerPage {
  const rows = a.comparisonRows
    .map((r) => `<tr><td>${inline(r.feature)}</td><td>${inline(r.social0)}</td><td>${inline(r.competitor)}${r.source ? ` <a href="${esc(r.source)}" rel="nofollow">source</a>` : ""}</td></tr>`)
    .join("");
  const table = rows
    ? `<table><thead><tr><th>Feature</th><th>Social0</th><th>${esc(a.competitorName)}</th></tr></thead><tbody>${rows}</tbody></table>`
    : "";
  const html = article(
    `<h1>${esc(a.heroHeadline)}</h1><p>${inline(a.heroSubheadline)}</p><p>${inline(a.intro)}</p>` +
      (a.whySwitch.length
        ? `<h2>Why people switch from ${esc(a.competitorName)}</h2><ul>${a.whySwitch.map((w) => `<li>${inline(w)}</li>`).join("")}</ul>`
        : "") +
      (table ? `<h2>Social0 vs ${esc(a.competitorName)}</h2>${table}` : "") +
      (a.sources?.length
        ? `<p>Sources: ${a.sources.map((x) => `<a href="${esc(x.url)}" rel="nofollow">${esc(x.label)}</a>`).join(", ")}</p>`
        : "") +
      faqHtml(a.faq) +
      `<p><a href="${SITE}/pricing">Social0 pricing</a> · <a href="${SITE}/alternatives">All comparisons</a></p>`,
  );
  return { html, faqs: a.faq };
}

/**
 * Hub pages (/blog, /features, /tools, /alternatives) are React lists, so a
 * crawler that doesn't run JavaScript would find no link to most of what they
 * list. These plain-HTML lists give every indexable page an inbound link from
 * its hub. Catalog comparisons marked noindex in route-meta stay unlisted.
 */
function blogHubPage(): CrawlerPage {
  const items = BLOG_POSTS.map(
    (p) => `<li><a href="${SITE}/blog/${p.slug}">${esc(p.title)}</a>: ${inline(p.excerpt)}</li>`,
  ).join("");
  const html = article(
    `<h1>Notes on publishing to ten networks at once</h1><p>Platform specs we keep current because our own composer enforces them, strategy that survives a busy month, and the engineering behind reliable scheduled publishing.</p>` +
      `<h2>All guides</h2><ul>${items}</ul>` +
      `<p><a href="${SITE}/features">Platform schedulers</a> · <a href="${SITE}/pricing">Pricing</a> · <a href="${SITE}/">Social0</a></p>`,
  );
  return { html, faqs: [] };
}

function featuresHubPage(): CrawlerPage {
  const items = FEATURES.map(
    (f) => `<li><a href="${SITE}/features/${f.slug}">${esc(f.heroHeadline)}</a>: ${inline(f.heroSubheadline)}</li>`,
  ).join("");
  const html = article(
    `<h1>Scheduling for every platform you use</h1><p>One composer for X, LinkedIn, Instagram, TikTok, YouTube, Pinterest, Threads, Bluesky, Mastodon and Facebook Pages.</p>` +
      `<h2>Platform schedulers</h2><ul>${items}</ul>` +
      `<p><a href="${SITE}/pricing">Pricing</a> · <a href="${SITE}/tools">Tools</a> · <a href="${SITE}/">Social0</a></p>`,
  );
  return { html, faqs: [] };
}

function toolsHubPage(): CrawlerPage {
  const items = TOOLS.map(
    (t) => `<li><a href="${SITE}/tools/${t.slug}">${esc(t.heroHeadline)}</a>: ${inline(t.heroSubheadline)}</li>`,
  ).join("");
  const html = article(
    `<h1>Everything that plugs into Social0</h1><p>API, MCP, CLI, webhooks, bulk tools, calendar, queue and teams.</p>` +
      `<h2>Tools and integrations</h2><ul>${items}</ul>` +
      `<p><a href="${SITE}/free-tools">Free tools</a> · <a href="${SITE}/pricing">Pricing</a> · <a href="${SITE}/">Social0</a></p>`,
  );
  return { html, faqs: [] };
}

function alternativesHubPage(): CrawlerPage {
  const noindex = new Set(
    Object.entries(routeMeta.alternatives as Record<string, { noindex?: boolean }>)
      .filter(([, m]) => m.noindex)
      .map(([slug]) => slug),
  );
  const seen = new Set<string>();
  const items: string[] = [];
  for (const a of [...ALTERNATIVES, ...CATALOG_ALTERNATIVES]) {
    if (seen.has(a.slug) || noindex.has(a.slug)) continue;
    seen.add(a.slug);
    items.push(`<li><a href="${SITE}/alternatives/${a.slug}">${esc(a.competitorName)} alternative</a>: ${inline(a.heroSubheadline)}</li>`);
  }
  const html = article(
    `<h1>Social0 vs popular schedulers</h1><p>Straight comparisons for creators evaluating a switch: what Social0 does differently, and who it's for.</p>` +
      `<h2>Comparisons</h2><ul>${items.join("")}</ul>` +
      `<p><a href="${SITE}/pricing">Pricing</a> · <a href="${SITE}/features">Platform schedulers</a> · <a href="${SITE}/">Social0</a></p>`,
  );
  return { html, faqs: [] };
}

export function buildCrawlerPages(): Record<string, CrawlerPage> {
  const pages: Record<string, CrawlerPage> = {};
  for (const post of BLOG_POSTS) pages[`/blog/${post.slug}`] = blogPage(post);
  for (const f of FEATURES) pages[`/features/${f.slug}`] = featurePage(f);
  for (const t of TOOLS) pages[`/tools/${t.slug}`] = toolPage(t);
  for (const a of AGENT_SETUPS) pages[`/${a.slug}`] = agentSetupPage(a);
  for (const r of ROUNDUPS) pages[ROUNDUP_PATH(r.slug)] = roundupPage(r);
  for (const p of PREVIEW_PLATFORMS) pages[postPreviewPath(p.slug)] = previewToolPage(p);
  for (const t of STANDALONE_TOOLS) pages[freeToolPath(t.slug)] = standaloneToolPage(t);
  pages[IMAGE_RESIZER_PATH] = resizerHubPage();
  pages["/free-tools"] = freeToolsHubPage();
  pages["/blog"] = blogHubPage();
  pages["/features"] = featuresHubPage();
  pages["/tools"] = toolsHubPage();
  pages["/alternatives"] = alternativesHubPage();
  for (const p of RESIZER_PLATFORMS) pages[resizerPath(p.slug)] = resizerPage(p);
  const seen = new Set<string>();
  for (const a of [...ALTERNATIVES, ...CATALOG_ALTERNATIVES]) {
    if (seen.has(a.slug)) continue;
    seen.add(a.slug);
    pages[`/alternatives/${a.slug}`] = alternativePage(a);
  }
  return pages;
}
