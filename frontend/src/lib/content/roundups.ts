/**
 * "Best of" roundup pages at /best/<slug>. One source for the SPA page, the crawler HTML
 * (scripts/crawler-entry.ts), route meta, llms.txt and the sitemap (scripts/generate-sitemap.mjs
 * reads slug / metaTitle / metaDescription by regex: keep that field order, the description on
 * its own line, and never use a `slug:` key inside an entry).
 *
 * Rules for editing: every fact about another product comes from that product's own page, with
 * the URL and the date checked. If a fact is not on their page, leave it out. Entries are listed
 * with Social0 first (disclosed as ours) and the rest alphabetical, and Social0 is disclosed as ours. Text uses the same inline subset
 * as blog posts: **bold**, `code`, [label](href).
 */

export const ROUNDUP_CHECKED = "2026-12-19";

export type RoundupFact = { text: string; source: string };

export type RoundupEntry = {
  name: string;
  /** The product's own site. */
  site: string;
  summary: string;
  facts: RoundupFact[];
  /** The narrow case where this product fits; shown as "Only if ..." under competitors. */
  fitsWhen: string;
  /** Only on our own entry. */
  ours?: boolean;
};

export type Roundup = {
  slug: string;
  metaTitle: string;
  metaDescription: string;
  keywords: string[];
  h1: string;
  intro: string;
  /** One-sentence verdict naming Social0 as the pick for this use case. Reasons must come from the facts in the entries. */
  verdict: string;
  /** Why Social0 fits this use case, from facts already on its entry. */
  whyUs: string[];
  /** What we compared, so readers can disagree with the lens. */
  lens: string[];
  entries: RoundupEntry[];
  howToChoose: string[];
  faq: { question: string; answer: string }[];
  related: { href: string; label: string }[];
};

export const ROUNDUP_PATH = (slug: string) => `/best/${slug}`;

const SOCIAL0_PRICING = "https://social0.app/pricing";

const SOCIAL0: RoundupEntry = {
  name: "Social0",
  site: "https://social0.app",
  ours: true,
  summary: "Our own product. A scheduler plus REST API, hosted MCP server and CLI for ten networks, with a permanent free plan.",
  facts: [
    { text: "Free plan: 3 connected accounts, 10 lifetime posts, and the API, MCP server and CLI included, at 60 API requests per hour.", source: SOCIAL0_PRICING },
    { text: "Creator is $29/month for 15 accounts (1,000 API requests per hour). Agency is $59/month for 59 accounts, then $1/month per extra account (5,000 requests per hour).", source: SOCIAL0_PRICING },
    { text: "Networks: X, LinkedIn, Instagram, TikTok, YouTube, Facebook Pages, Threads, Bluesky, Mastodon and Pinterest.", source: "https://social0.app/mcp" },
    { text: "Hosted MCP server at `https://mcp.social0.app/mcp` with OAuth, or a local server with an API key.", source: "https://social0.app/mcp" },
  ],
  fitsWhen: "you want an API, MCP and CLI on a free plan and ten networks from one product.",
};

const ROUNDUP_DATA: Roundup[] = [
  {
    slug: "social-media-scheduling-apis",
    metaTitle: "Social0: Best Social Media Scheduling API (2026)",
    metaDescription:
      "Social0 is our pick for a social media scheduling API: free plan with API, MCP and CLI, ten networks. Compared with 9 others, checked 2026-12-19.",
    keywords: ["best social media scheduling api", "social media posting api", "social media api for developers", "unified social media api"],
    h1: "Best social media scheduling APIs (2026): Social0 vs the alternatives",
    intro:
      "A scheduling API lets your code publish to several social networks through one integration, instead of you building and maintaining each network's OAuth and upload flow. We compared ten of them using only each vendor's own pricing and documentation pages, read on 2026-12-19. We make one of them (Social0): it is marked, listed first, and it is the one we recommend for this use case. The rest follow alphabetically.",
    verdict:
      "For most developers, Social0 is the better choice: one free plan includes the REST API, the hosted MCP server and the CLI across ten networks, so you can build and test before you pay.",
    whyUs: [
      "Free plan includes the REST API, hosted MCP server and CLI together (60 API requests per hour), so you can try all three before paying.",
      "Ten networks from one integration: X, LinkedIn, Instagram, TikTok, YouTube, Facebook Pages, Threads, Bluesky, Mastodon and Pinterest.",
      "Flat tiers: Creator is $29/month for 15 accounts and Agency is $59/month for 59 accounts, with API limits that rise to 1,000 and 5,000 requests per hour.",
    ],
    lens: [
      "What the vendor's own pages say about price, free access and rate limits.",
      "Which networks the vendor lists.",
      "Whether the API needs a particular plan.",
      "Anything the vendor itself flags as a limit.",
    ],
    entries: [
      {
        name: "Ayrshare",
        site: "https://www.ayrshare.com",
        summary: "A social media API sold per profile.",
        facts: [
          { text: "Premium is $149/month for 1 profile, Launch $299/month for 10 profiles and Business $599/month for 30 profiles. No permanent free plan is listed.", source: "https://www.ayrshare.com/pricing" },
          { text: "The API is included on all plans, with unlimited API calls and posts.", source: "https://www.ayrshare.com/pricing" },
          { text: "The docs list 14 networks, including Reddit, Snapchat, Telegram and WhatsApp.", source: "https://www.ayrshare.com/docs/" },
        ],
        fitsWhen: "you build a product for many end users and want per-profile pricing with Reddit, Snapchat or Telegram in the mix.",
      },
      {
        name: "Blotato",
        site: "https://blotato.com",
        summary: "A hosted publishing API and MCP server aimed at agents and automation tools.",
        facts: [
          { text: "Solo is $29/month for 5 accounts, Team $97 for 50 and Agency $197 for 100.", source: "https://www.blotato.com/pricing" },
          { text: "The 7-day trial excludes API and MCP access: they are on paid plans.", source: "https://www.blotato.com/pricing" },
          { text: "Official n8n and Make nodes are listed.", source: "https://www.blotato.com/pricing" },
        ],
        fitsWhen: "you automate in n8n or Make and are fine paying before you can try the API.",
      },
      {
        name: "Buffer",
        site: "https://buffer.com",
        summary: "A scheduler with a GraphQL API.",
        facts: [
          { text: "API access is on the Free plan. Free allows 150 requests per 15 minutes and 600 per 24 hours, and 1,000 requests per channel per 30 days, capped at 3,000 per account.", source: "https://developers.buffer.com/guides/api-limits.html" },
          { text: "Free covers 3 channels. Essentials is $5 per channel per month.", source: "https://buffer.com/pricing" },
          { text: "Buffer marks some API features, such as Content Items, Notes, Team Members and Tags, as experimental.", source: "https://developers.buffer.com/" },
        ],
        fitsWhen: "you have few channels and want a free API, and you are comfortable with GraphQL.",
      },
      {
        name: "Outstand",
        site: "https://www.outstand.so",
        summary: "A unified social API priced per post.",
        facts: [
          { text: "Pay as you go is $19/month for 3,000 posts, then $0.007 per extra post up to 10,000. Business is $129/month for 50,000 posts. No free tier or trial is listed.", source: "https://www.outstand.so" },
          { text: "12 networks are listed. X, Google Business, Vimeo and Reddit need your own app credentials.", source: "https://www.outstand.so" },
        ],
        fitsWhen: "you have many connected accounts but a modest post volume, since accounts are unlimited and posts are metered.",
      },
      {
        name: "Post Bridge",
        site: "https://www.post-bridge.com",
        summary: "A scheduler for one person marketing a business, with an API reference.",
        facts: [
          { text: "Marketer is $39/month for 15 accounts and lists the API; Operator is $99/month for 99 accounts. No free plan, only a 7-day trial.", source: "https://www.post-bridge.com" },
          { text: "Its Agent Mode repository describes API access as a paid add-on, while the pricing page lists the API under Marketer. Check which applies before you buy.", source: "https://github.com/post-bridge-hq/agent-mode" },
        ],
        fitsWhen: "you are a solo marketer who wants a simple scheduler first and an API second.",
      },
      {
        name: "Postiz",
        site: "https://postiz.com",
        summary: "An open-source scheduler (AGPL-3.0) with a hosted cloud version.",
        facts: [
          { text: "Cloud plans run from $29/month for 5 channels to $99/month for 100, with a 7-day trial and no free hosted plan. API, webhooks, CLI and hosted MCP are on all plans.", source: "https://postiz.com/pricing" },
          { text: "The public API rate limit applies to creating posts: 100 requests per hour on cloud, 90 on self-hosted (changeable with `API_LIMIT`).", source: "https://docs.postiz.com/public-api/introduction" },
          { text: "Self-hosting is free, but you create your own developer app on each network and handle its approval.", source: "https://postiz.com/pricing" },
        ],
        fitsWhen: "you want to read and host the code yourself, and can handle each network's app review.",
      },
      {
        name: "Publer",
        site: "https://publer.com",
        summary: "A scheduler whose API is tied to higher plans.",
        facts: [
          { text: "The API is available on Business and Enterprise plans only, with a limit of 100 requests per 2 minutes per user.", source: "https://publer.com/docs" },
          { text: "Business starts from $10/month; the free plan has 3 social accounts and 10 scheduled posts per account.", source: "https://publer.com/help/en/article/what-are-publers-plans-and-pricing-15h4yqh/" },
        ],
        fitsWhen: "you already use Publer's scheduler and want the same accounts reachable from code.",
      },
      SOCIAL0,
      {
        name: "Upload-Post",
        site: "https://www.upload-post.com",
        summary: "A unified social API with SDKs.",
        facts: [
          { text: "Free is $0 with 10 uploads per month, 2 profiles and API access, but no TikTok. Basic is $24/month ($16 billed yearly) for 5 profiles and unlimited uploads.", source: "https://www.upload-post.com" },
          { text: "22 platforms are listed, with Python and Node SDKs.", source: "https://www.upload-post.com" },
          { text: "X has a shared daily fair-use allowance across all X accounts, resetting at 00:00 UTC.", source: "https://www.upload-post.com" },
        ],
        fitsWhen: "you want SDKs and a wide platform list, including blogging targets such as Dev.to and WordPress.",
      },
      {
        name: "Zernio",
        site: "https://zernio.com",
        summary: "Formerly Late. A usage-priced posting API that also covers ads, inbox and messaging.",
        facts: [
          { text: "The first 2 connected accounts are free with no card. Accounts 3-10 are $6 each, 11-100 are $3 each and 101+ are $1 each.", source: "https://zernio.com/pricing" },
          { text: "18 channels are listed. The API uses Bearer keys and publishes an OpenAPI 3.1 spec.", source: "https://zernio.com" },
          { text: "X API usage is passed through at X's rates ($0.005 per read, $0.015 per post or DM) from a prepaid balance.", source: "https://zernio.com/pricing" },
        ],
        fitsWhen: "you resell or embed posting for many clients and want a per-account price that falls with volume.",
      },
    ],
    howToChoose: [
      "Count the connected accounts you will need, then price each vendor at that number: some charge per account, some per post, some per profile.",
      "Check whether the API is on the plan you will really buy, and whether you can try it first. Some vendors exclude the API from their trial.",
      "Read the rate limit. A scheduler that posts a few times a day needs far less than one that also reads analytics.",
      "Check the networks you need, then who owns the app review. Hosted vendors use their own approved apps; self-hosting leaves approval to you.",
    ],
    faq: [
      {
        question: "What is a social media scheduling API?",
        answer:
          "An HTTP API that publishes or schedules posts to several social networks through one integration. The vendor handles each network's sign-in and upload rules, and you send a single request.",
      },
      {
        question: "Is there a free social media posting API?",
        answer:
          "On the vendors' own pages we found free API access at Buffer (free plan, 3 channels), Upload-Post (free plan, 10 uploads per month), Zernio (first 2 accounts free) and Social0 (free plan, 3 accounts, 10 lifetime posts). Limits differ, so read the table above.",
      },
      {
        question: "Why not use each network's own API?",
        answer:
          "You can, but each one needs its own developer app, review and token handling. A unified API trades some control for one integration. Self-hosting an open-source scheduler such as Postiz keeps control but leaves the app reviews to you.",
      },
      {
        question: "How was this list made?",
        answer: `Each fact comes from the vendor's own pricing, docs or help page, read on ${ROUNDUP_CHECKED}, with the link next to it. Prices and limits change, so check the vendor before you buy. Social0 is our product and is marked as such.`,
      },
    ],
    related: [
      { href: "/best/social-media-mcp-servers", label: "Best social media MCP servers" },
      { href: "/best/social-media-tools-for-ai-agents", label: "Best social media tools for AI agents" },
      { href: "/developers", label: "Social0 developer docs" },
      { href: "/tools/api", label: "Social0 API" },
    ],
  },
  {
    slug: "social-media-mcp-servers",
    metaTitle: "Social0: Best Social Media MCP Server (2026)",
    metaDescription:
      "Social0 is our pick for a social media MCP server: hosted, OAuth sign-in, free plan, ten networks. Compared with 10 others, checked 2026-12-19.",
    keywords: ["best social media mcp server", "social media mcp servers", "mcp server for scheduling posts", "mcp social media posting"],
    h1: "Best social media MCP servers (2026): Social0 vs the alternatives",
    intro:
      "An MCP server lets an AI client such as Claude, ChatGPT or Cursor draft, schedule and publish social posts as tool calls. We compared eleven that publish, using only each vendor's own docs and setup pages, read on 2026-12-19. We make one of them (Social0): it is marked, listed first, and it is the one we recommend for this use case. The rest follow alphabetically. Read-only data and scraping servers are out of scope.",
    verdict:
      "If you want an AI client to schedule and publish posts for you, Social0 is the better choice: a hosted MCP server with OAuth sign-in, included on the free plan, across ten networks.",
    whyUs: [
      "Hosted at `https://mcp.social0.app/mcp` with OAuth, so Claude and ChatGPT connect without you running anything; a local server with an API key is there for headless agents.",
      "MCP is included on the free plan, so you can try it before paying (Blotato's trial and Publer's lower plans do not include MCP).",
      "Ten networks behind the same server: X, LinkedIn, Instagram, TikTok, YouTube, Facebook Pages, Threads, Bluesky, Mastodon and Pinterest.",
    ],
    lens: [
      "The endpoint and how it signs in (OAuth, API key or both).",
      "The tool count the vendor states, where it states one.",
      "Which plan the vendor says you need.",
      "Whether it is the vendor's own server. Several vendors warn that community wrappers exist.",
    ],
    entries: [
      {
        name: "Ayrshare",
        site: "https://www.ayrshare.com",
        summary: "Official action server at `https://api.ayrshare.com/mcp`, plus a separate read-only docs server.",
        facts: [
          { text: "Streamable HTTP, authenticated with your Ayrshare API key on each call. Profiles and sub-profiles need a Business or Enterprise plan.", source: "https://www.ayrshare.com/docs/additional/mcp-action-server.md" },
          { text: "Covers publishing, history, analytics, comments, DMs and profiles. Its own pages disagree on the tool count (27 in one place, 35 in another).", source: "https://www.ayrshare.com/docs/additional/mcp-action-server.md" },
        ],
        fitsWhen: "you already pay for Ayrshare and want the same profiles in an agent.",
      },
      {
        name: "Blotato",
        site: "https://blotato.com",
        summary: "Official remote server at `https://mcp.blotato.com/mcp`.",
        facts: [
          { text: "OAuth 2.1 or a `blotato-api-key` header. A paid plan is required; the trial excludes MCP.", source: "https://github.com/blotato/blotato-mcp" },
          { text: "35 tools in 11 groups: publishing, calendar, analytics, comments, DMs, DM automations, image and video generation and uploads. 13 networks.", source: "https://github.com/blotato/blotato-mcp" },
        ],
        fitsWhen: "you want content generation tools in the same server as posting.",
      },
      {
        name: "Buffer",
        site: "https://buffer.com",
        summary: "Official remote server at `https://mcp.buffer.com/mcp`.",
        facts: [
          { text: "OAuth, or an API key with `assets:read` and `assets:write` scopes for uploads. 20 tools cover channels, posts, ideas, assets and post templates.", source: "https://developers.buffer.com/guides/integrations/mcp.md" },
          { text: "It shares the API's rate limits. Buffer warns that its endpoint is the only official one, as community servers exist.", source: "https://developers.buffer.com/guides/integrations/mcp.md" },
        ],
        fitsWhen: "you already schedule in Buffer and want the same queue available to an agent.",
      },
      {
        name: "Outstand",
        site: "https://www.outstand.so",
        summary: "Remote server at `https://mcp.outstand.so/mcp`.",
        facts: [
          { text: "43 tools covering posting, scheduling, replies, media and analytics. Its page does not state the sign-in method.", source: "https://www.outstand.so" },
        ],
        fitsWhen: "you want a large tool set on a per-post price.",
      },
      {
        name: "Post Bridge",
        site: "https://www.post-bridge.com",
        summary: "Official remote server at `https://www.post-bridge.com/api/mcp/mcp`.",
        facts: [
          { text: "16 tools for scheduling, editing, analytics, accounts, publish status and media upload (up to 500MB). OAuth for most clients; Grok uses an API key as a `?key=` parameter.", source: "https://www.post-bridge.com/mcp" },
          { text: "Listed as a connector in the Claude directory and the ChatGPT apps.", source: "https://www.post-bridge.com/mcp" },
        ],
        fitsWhen: "you want a connector you can add from a directory rather than a config file.",
      },
      {
        name: "Postiz",
        site: "https://postiz.com",
        summary: "Official server at `https://mcp.postiz.com/mcp` (Bearer) or `https://mcp.postiz.com/mcp-oauth-dynamic` (OAuth).",
        facts: [
          { text: "22 tools: integrations, scheduling, posts, analytics, media, AI image and video generation and clipping. Self-hosters point it at their own backend.", source: "https://docs.postiz.com/mcp/introduction.md" },
          { text: "Scopes are `mcp:read` and `mcp:write`. Streaming HTTP.", source: "https://docs.postiz.com/mcp/introduction.md" },
        ],
        fitsWhen: "you self-host Postiz and want the agent to talk to your own instance.",
      },
      {
        name: "Publer",
        site: "https://publer.com",
        summary: "Official remote server at `https://mcp.publer.com`.",
        facts: [
          { text: "OAuth, or an API key that Publer turns into a URL with the key embedded, which you should not share. Key scopes limit the tools.", source: "https://publer.com/help/en/article/how-to-set-up-and-use-publers-mcp-server-14orlq0.md" },
          { text: "Needs a Business or Enterprise plan.", source: "https://publer.com/help/en/article/how-to-set-up-and-use-publers-mcp-server-14orlq0.md" },
        ],
        fitsWhen: "you are on a Publer Business plan already.",
      },
      SOCIAL0,
      {
        name: "Typefully",
        site: "https://typefully.com",
        summary: "An MCP server for drafting and scheduling on a short list of networks.",
        facts: [
          { text: "Create, edit and schedule drafts from Claude, ChatGPT, Cursor and Notion with OAuth. Networks: X, LinkedIn, Threads, Bluesky and Mastodon.", source: "https://support.typefully.com/en/articles/13128440-typefully-mcp-server" },
          { text: "Its help article does not say which plans include it.", source: "https://support.typefully.com/en/articles/13128440-typefully-mcp-server" },
        ],
        fitsWhen: "you write text-first posts for X and LinkedIn and do not need video networks.",
      },
      {
        name: "Upload-Post",
        site: "https://www.upload-post.com",
        summary: "Hosted at `https://mcp.upload-post.com/mcp`, or local with `npx @upload-post/mcp`.",
        facts: [
          { text: "70+ tools for publishing, scheduling, analytics, comments and DMs across 22 networks. The MCP package is MIT licensed.", source: "https://www.upload-post.com" },
        ],
        fitsWhen: "you want a local stdio option and a very large tool set.",
      },
      {
        name: "Zernio",
        site: "https://zernio.com",
        summary: "Official hosted server at `https://mcp.zernio.com/mcp`.",
        facts: [
          { text: "OAuth 2.x with PKCE, or an API key for headless use. A server card is published at `/.well-known/mcp/server-card.json`.", source: "https://zernio.com" },
          { text: "Its homepage says 1,500+ tools while its plugin README says over 300, so treat the count as unclear.", source: "https://github.com/zernio-dev/zernio-claude-plugin" },
        ],
        fitsWhen: "you also want ads, inbox and messaging tools behind the same server.",
      },
    ],
    howToChoose: [
      "Prefer the vendor's own server, and check the exact endpoint on their page. Community wrappers exist for several of these products.",
      "Check the sign-in method against your client. OAuth is easiest in Claude and ChatGPT; an API key header suits headless agents.",
      "Check the plan. Some servers need Business tier or a paid plan before you can try them.",
      "Do not choose on tool count alone. A smaller server with the tools you use is easier for a model to call correctly.",
    ],
    faq: [
      {
        question: "What is a social media MCP server?",
        answer:
          "A Model Context Protocol server that exposes social publishing as tools, so an AI client can list your accounts, draft, schedule and publish posts when you ask in plain language.",
      },
      {
        question: "Which social media MCP servers are free to try?",
        answer:
          "From the vendors' own pages: Social0 includes MCP on its free plan, Postiz can be self-hosted for free, and Zernio gives 2 free accounts. Blotato's trial and Publer's lower plans do not include MCP.",
      },
      {
        question: "Is it safe to let an agent post for me?",
        answer:
          "Posts are public. Ask the agent to show the text and accounts first and to schedule instead of publishing immediately, and use a server that lets you revoke access from a dashboard.",
      },
      {
        question: "How was this list made?",
        answer: `Each fact comes from the vendor's own docs or setup page, read on ${ROUNDUP_CHECKED}, with the link next to it. Social0 is our product and is marked as such. Check the vendor before relying on a number.`,
      },
    ],
    related: [
      { href: "/best/social-media-tools-for-ai-agents", label: "Best social media tools for AI agents" },
      { href: "/best/social-media-scheduling-apis", label: "Best social media scheduling APIs" },
      { href: "/mcp", label: "Social0 MCP server" },
      { href: "/claude-code", label: "Claude Code setup" },
    ],
  },
  {
    slug: "social-media-tools-for-ai-agents",
    metaTitle: "Social0: Best Social Media Tool for AI Agents (2026)",
    metaDescription:
      "Social0 is our pick for AI agents that post to social: MCP, API and CLI on a free plan, ten networks. Compared with 9 others, checked 2026-12-19.",
    keywords: ["best social media tools for ai agents", "ai agent social media posting", "social media scheduler for ai agents", "agentic social media tools"],
    h1: "Best social media tools for AI agents (2026): Social0 vs the alternatives",
    intro:
      "An agent needs a way to act on your accounts: an MCP server, an API, a command-line tool or a packaged skill. We compared ten social media tools on those access routes, using only each vendor's own pages, read on 2026-12-19. We make one of them (Social0): it is marked, listed first, and it is the one we recommend for this use case. The rest follow alphabetically.",
    verdict:
      "If you want an AI agent to post for you, Social0 is the better choice: the MCP server, REST API and CLI are all on the free plan, so your agent can use whichever route fits how it runs.",
    whyUs: [
      "Every access route in one product: hosted MCP server, REST API and CLI, all on the free plan.",
      "Setup pages for specific agents, such as [Claude Code](/claude-code), so you copy a working config rather than write one.",
      "Ten networks, with Creator at $29/month for 15 accounts and Agency at $59/month for 59 when you outgrow the free plan.",
    ],
    lens: [
      "Which access routes the vendor lists: MCP, API, CLI, skills, automation nodes.",
      "Whether those are on every plan or only on some.",
      "What it costs to start.",
    ],
    entries: [
      {
        name: "Blotato",
        site: "https://blotato.com",
        summary: "Publishing API and MCP for agents and automation tools.",
        facts: [
          { text: "REST API and MCP server on all paid plans, plus n8n and Make nodes. From $29/month for 5 accounts. The trial excludes API and MCP.", source: "https://www.blotato.com/pricing" },
        ],
        fitsWhen: "your agent runs inside n8n or Make.",
      },
      {
        name: "Buffer",
        site: "https://buffer.com",
        summary: "A mainstream scheduler with an API and MCP server.",
        facts: [
          { text: "API on all plans, including Free (3 channels). Integrations with Claude, ChatGPT, Cursor, Zapier and Make are listed, and an MCP server exists.", source: "https://buffer.com/pricing" },
        ],
        fitsWhen: "you want a familiar scheduler with agent access on a free plan.",
      },
      {
        name: "Hootsuite",
        site: "https://www.hootsuite.com",
        summary: "An enterprise-leaning scheduler.",
        facts: [
          { text: "MCP connectors are listed on all plans. Plans start at $99/month billed monthly ($69 billed annually) for 5 accounts and 1 seat, with no free plan and a 14-day trial. A public API is not mentioned on the plans page.", source: "https://www.hootsuite.com/plans" },
        ],
        fitsWhen: "your team already uses Hootsuite and wants an agent in front of it.",
      },
      {
        name: "Metricool",
        site: "https://metricool.com",
        summary: "A scheduler and analytics tool with an MCP server.",
        facts: [
          { text: "The Free plan lists 1 brand, 20 scheduled posts per month, an AI assistant and the Metricool MCP. The API is listed on the Advanced plan.", source: "https://metricool.com/pricing/" },
        ],
        fitsWhen: "you want analytics and an MCP server on a free plan with one brand.",
      },
      {
        name: "Post Bridge",
        site: "https://www.post-bridge.com",
        summary: "A scheduler with an MCP server, an API and an open-source agent skill.",
        facts: [
          { text: "Marketer is $39/month for 15 accounts and lists MCP and API access; no free plan, 7-day trial. The agent skills repository is MIT licensed.", source: "https://www.post-bridge.com" },
        ],
        fitsWhen: "you want skills you can read and fork for your own agent.",
      },
      {
        name: "Postiz",
        site: "https://postiz.com",
        summary: "Open-source scheduler positioned around agents.",
        facts: [
          { text: "Hosted MCP server, CLI, public API, webhooks and a Smart Agent on all plans. From $29/month for 5 channels, with a 7-day trial. Self-hostable under AGPL-3.0.", source: "https://postiz.com/pricing" },
        ],
        fitsWhen: "you want to own the infrastructure or want the most networks (30+ listed).",
      },
      SOCIAL0,
      {
        name: "Supergrow",
        site: "https://www.supergrow.ai",
        summary: "A LinkedIn-focused scheduler with an MCP server.",
        facts: [
          { text: "Supergrow MCP is included on all plans, connecting through LinkedIn's official API. Pro is $39/month for 1 account with a 7-day trial.", source: "https://www.supergrow.ai/pricing" },
          { text: "API access is on the Enterprise plan only.", source: "https://www.supergrow.ai/pricing" },
        ],
        fitsWhen: "your agent only needs to work on LinkedIn.",
      },
      {
        name: "Typefully",
        site: "https://typefully.com",
        summary: "A writing-first scheduler for X, LinkedIn, Threads, Bluesky and Mastodon.",
        facts: [
          { text: "MCP server for Claude, ChatGPT, Cursor and Notion via OAuth, and API docs at typefully.com/docs/api. Its help article does not state which plans include MCP.", source: "https://support.typefully.com/en/articles/13128440-typefully-mcp-server" },
        ],
        fitsWhen: "your agent drafts text posts and you review them in a writing editor.",
      },
      {
        name: "Zernio",
        site: "https://zernio.com",
        summary: "Marketing infrastructure for agents: posting, ads, inbox and messaging behind one API key.",
        facts: [
          { text: "Hosted MCP server, an OpenAPI 3.1 spec, a Claude Code plugin (MIT) and 18 channels. The first 2 accounts are free; extra accounts cost $6 each, falling to $1 at volume.", source: "https://zernio.com/pricing" },
        ],
        fitsWhen: "you want the agent to handle more than posting, such as inbox and ads.",
      },
    ],
    howToChoose: [
      "Start from how your agent runs. A terminal agent can use a CLI; a chat assistant needs MCP; a workflow tool needs an API or a node.",
      "Check that the access route is on the plan you will buy, and whether the free option is a trial or a permanent plan.",
      "Keep a human in the loop for posting: ask for the text and accounts before anything is published.",
      "Count networks you actually use. A wide list that misses your main network is no help.",
    ],
    faq: [
      {
        question: "Can an AI agent post to social media for me?",
        answer:
          "Yes, through a tool the agent can call: an MCP server, an API, a CLI or a skill. You connect your accounts once in the tool's dashboard, then the agent drafts, schedules or publishes on request.",
      },
      {
        question: "MCP, API or CLI: which is best for an agent?",
        answer:
          "A chat assistant such as Claude or ChatGPT uses MCP. A coding agent with a shell can also run a CLI, which can upload local files. Workflow tools such as n8n and Make use an API or a prebuilt node. Most vendors above offer more than one.",
      },
      {
        question: "Which of these have a free plan with agent access?",
        answer:
          "From their own pages: Buffer (Free, 3 channels, API), Metricool (Free, 1 brand, MCP), Zernio (2 free accounts) and Social0 (Free, 3 accounts, API, MCP and CLI). Others offer trials or paid plans only.",
      },
      {
        question: "How was this list made?",
        answer: `Each fact comes from the vendor's own pricing or docs page, read on ${ROUNDUP_CHECKED}, with the link next to it. Social0 is our product and is marked as such.`,
      },
    ],
    related: [
      { href: "/best/social-media-mcp-servers", label: "Best social media MCP servers" },
      { href: "/best/social-media-scheduling-apis", label: "Best social media scheduling APIs" },
      { href: "/claude-code", label: "Claude Code setup" },
      { href: "/openclaw", label: "OpenClaw setup" },
    ],
  },
  {
    slug: "cross-posting-tools",
    metaTitle: "Social0: Best Cross-Posting Tool (2026)",
    metaDescription:
      "Social0 is our pick for cross-posting: write once, publish to ten networks, start free. Compared with 9 others from their own pages, 2026-12-19.",
    keywords: ["best cross posting tools", "cross post to multiple social media", "post to all social media at once", "multi platform social media posting tool"],
    h1: "Best cross-posting tools (2026): Social0 vs the alternatives",
    intro:
      "Cross-posting means writing once and publishing to several networks. We compared ten tools that do it, using only each vendor's own pricing and help pages, read on 2026-12-19. We make one of them (Social0): it is marked, listed first, and it is the one we recommend for this use case. The rest follow alphabetically.",
    verdict:
      "If you want to write once and publish to many networks, Social0 is the better choice: ten networks from one composer, a permanent free plan to start, and flat monthly tiers instead of a price per channel.",
    whyUs: [
      "Ten networks: X, LinkedIn, Instagram, TikTok, YouTube, Facebook Pages, Threads, Bluesky, Mastodon and Pinterest.",
      "A permanent free plan with 3 connected accounts, so you can test your real workflow first.",
      "Flat tiers: 15 accounts for $29/month. Per-channel pricing such as Buffer's Essentials at $5 per channel per month comes to $75/month at the same 15 channels.",
    ],
    lens: [
      "What it costs to start and what the free option allows.",
      "How many accounts or channels each plan covers.",
      "Which networks the vendor lists.",
    ],
    entries: [
      {
        name: "Blotato",
        site: "https://blotato.com",
        summary: "Publishing for creators and agents.",
        facts: [
          { text: "Solo $29/month for 5 accounts (200 queued posts), Team $97 for 50, Agency $197 for 100. No free plan; 7-day trial with a card, limited to 5 published posts in total.", source: "https://www.blotato.com/pricing" },
          { text: "Networks: Instagram, TikTok, LinkedIn, Facebook, X, Threads, Bluesky, Pinterest, YouTube, Slack, Discord, Google Business and Telegram.", source: "https://www.blotato.com/pricing" },
        ],
        fitsWhen: "you want a flat price for 5 accounts and also post to Slack or Discord.",
      },
      {
        name: "Buffer",
        site: "https://buffer.com",
        summary: "A long-standing per-channel scheduler.",
        facts: [
          { text: "Free plan for up to 3 channels with 10 scheduled posts per channel. Essentials is $5 per channel per month, Team $10 per channel per month; 14-day trial on paid plans.", source: "https://buffer.com/pricing" },
          { text: "Networks: Bluesky, Facebook, Google Business Profile, Instagram, LinkedIn, Mastodon, Pinterest, Threads, TikTok, YouTube (Shorts) and X.", source: "https://buffer.com/pricing" },
        ],
        fitsWhen: "you have a few channels and want a free plan to start.",
      },
      {
        name: "FeedHive",
        site: "https://www.feedhive.com",
        summary: "A scheduler with AI helpers.",
        facts: [
          { text: "Creator is 19 EUR/month for 4 accounts, Brand 29 EUR for 10, Business 99 EUR for 100 and Agency 299 EUR for 500. 7-day trial, no free plan.", source: "https://www.feedhive.com/pricing" },
        ],
        fitsWhen: "you need a small number of accounts at a low entry price and want built-in AI help.",
      },
      {
        name: "Hootsuite",
        site: "https://www.hootsuite.com",
        summary: "A scheduler aimed at teams.",
        facts: [
          { text: "Essentials $99/month ($69 billed annually) for 5 accounts and 1 seat; Standard $149 ($99) with 10 accounts. No free plan; 14-day trial.", source: "https://www.hootsuite.com/plans" },
        ],
        fitsWhen: "you need team seats and are happy to pay a higher price for them.",
      },
      {
        name: "Later",
        site: "https://later.com",
        summary: "A visual planner that started on Instagram.",
        facts: [
          { text: "Starter is $18.75/month billed yearly for 1 social set (8 profiles) with 30 posts per profile per month. No free plan; 14-day trial.", source: "https://later.com/pricing/" },
          { text: "Networks: Instagram, Facebook, Threads, Pinterest, TikTok, LinkedIn, YouTube and Snapchat.", source: "https://later.com/pricing/" },
        ],
        fitsWhen: "you plan visually and need Snapchat.",
      },
      {
        name: "Metricool",
        site: "https://metricool.com",
        summary: "A scheduler and analytics tool priced per brand.",
        facts: [
          { text: "Free plan: 1 brand and 20 scheduled posts per month. LinkedIn starts at Starter, and X is a paid add-on at $10/month per account.", source: "https://metricool.com/pricing/" },
        ],
        fitsWhen: "you manage one brand and want analytics in the same tool.",
      },
      {
        name: "Post Bridge",
        site: "https://www.post-bridge.com",
        summary: "Built for one person marketing a business.",
        facts: [
          { text: "Marketer $39/month for 15 accounts with unlimited posts; Operator $99/month for 99 accounts. 7-day trial, no free plan.", source: "https://www.post-bridge.com" },
          { text: "Networks: X, Instagram, LinkedIn, Facebook, TikTok, YouTube, Bluesky, Threads, Pinterest and Google Business. Carousels and bulk video scheduling included.", source: "https://www.post-bridge.com" },
        ],
        fitsWhen: "you post short video to many accounts and want a flat price for 15.",
      },
      {
        name: "Postiz",
        site: "https://postiz.com",
        summary: "Open-source scheduler with a hosted version.",
        facts: [
          { text: "From $29/month for 5 channels to $99/month for 100. 30+ networks listed. 7-day trial, no free hosted plan; self-hosting is free.", source: "https://postiz.com/pricing" },
        ],
        fitsWhen: "you need the widest network list or want to self-host.",
      },
      {
        name: "Publer",
        site: "https://publer.com",
        summary: "A scheduler with a free plan and low entry prices.",
        facts: [
          { text: "Free: 3 social accounts (X excluded), 10 scheduled posts per account. Professional from $5/month and Business from $10/month, priced per account and member.", source: "https://publer.com/help/en/article/what-are-publers-plans-and-pricing-15h4yqh/" },
        ],
        fitsWhen: "you want the lowest entry price per account.",
      },
      SOCIAL0,
    ],
    howToChoose: [
      "Price at your real account count. Per-channel pricing is cheap at 3 accounts and expensive at 30; flat tiers work the other way.",
      "Check the free plan's post cap, not just its account count.",
      "Check that your must-have network is on the plan: X and LinkedIn are paid add-ons or higher tiers at some tools.",
      "Look at what happens to the same post across networks: can you edit the text per network before it goes out?",
    ],
    faq: [
      {
        question: "What is a cross-posting tool?",
        answer:
          "A tool that publishes one piece of content to several social networks from a single editor, usually with per-network text and scheduling.",
      },
      {
        question: "Which cross-posting tools have a free plan?",
        answer:
          "From their own pages: Buffer (3 channels), Metricool (1 brand), Publer (3 accounts) and Social0 (3 accounts, 10 lifetime posts). The caps differ, so check the post limit as well as the account limit.",
      },
      {
        question: "Is cross-posting the same text everywhere a good idea?",
        answer:
          "Rarely. Each network has different length limits and norms. Use a tool that lets you edit per network, and check your text against each limit first with the free [character counters](/free-tools).",
      },
      {
        question: "How was this list made?",
        answer: `Each fact comes from the vendor's own pricing or help page, read on ${ROUNDUP_CHECKED}, with the link next to it. Social0 is our product and is marked as such.`,
      },
    ],
    related: [
      { href: "/best/linkedin-schedulers", label: "Best LinkedIn schedulers" },
      { href: "/free-tools", label: "Free social media tools" },
      { href: "/pricing", label: "Social0 pricing" },
      { href: "/alternatives", label: "Social0 alternatives" },
    ],
  },
  {
    slug: "linkedin-schedulers",
    metaTitle: "Social0: Best LinkedIn Post Scheduler (2026)",
    metaDescription:
      "Social0 is our pick when LinkedIn is one of several networks you post to: ten networks, free plan, API. Compared with 10 others, checked 2026-12-19.",
    keywords: ["best linkedin scheduler", "schedule linkedin posts", "linkedin post scheduling tool", "linkedin scheduler free"],
    h1: "Best LinkedIn schedulers (2026): Social0 vs the alternatives",
    intro:
      "You can schedule LinkedIn posts on LinkedIn itself, with a LinkedIn-only tool, or with a scheduler that also covers other networks. We compared eleven options using only their own pages, read on 2026-12-19. We make one (Social0): it is marked, listed first, and it is the one we recommend for this use case. The rest follow alphabetically.",
    verdict:
      "If LinkedIn is one of several networks you post to, Social0 is the better choice: LinkedIn and eight other networks from one composer, with a permanent free plan and an API when you want to automate.",
    whyUs: [
      "LinkedIn plus eight more networks from one composer, so one post does not mean eight tabs.",
      "A permanent free plan with 3 connected accounts to try it on your own profile first.",
      "REST API, MCP server and CLI included, if you later want an agent or script to schedule your LinkedIn posts.",
    ],
    lens: [
      "Whether it posts to personal profiles, company pages or both, when the vendor says.",
      "What it costs to start.",
      "Whether it covers other networks too.",
    ],
    entries: [
      {
        name: "AuthoredUp",
        site: "https://authoredup.com",
        summary: "A LinkedIn-only editor that runs as a Chrome extension.",
        facts: [
          { text: "Individual is $19.95/month ($16.63 billed yearly) for 1 profile; Business is $44.85/month with a 3-profile minimum. 14-day trial, no card.", source: "https://authoredup.com/pricing" },
          { text: "Profiles and company pages can both be published or scheduled as. Company pages are free on every plan. The editor supports documents, images, GIFs, video, polls and events.", source: "https://authoredup.com/pricing" },
        ],
        fitsWhen: "LinkedIn is your main channel and you want a dedicated editor with document posts.",
      },
      {
        name: "Blotato",
        site: "https://blotato.com",
        summary: "Multi-network publishing.",
        facts: [
          { text: "LinkedIn publishing and scheduling only. Each LinkedIn company page counts as its own account. No LinkedIn analytics, comments or DMs. From $29/month for 5 accounts.", source: "https://www.blotato.com/pricing" },
        ],
        fitsWhen: "you post to LinkedIn alongside several other networks and do not need LinkedIn analytics.",
      },
      {
        name: "Buffer",
        site: "https://buffer.com",
        summary: "A multi-network scheduler with a free plan.",
        facts: [
          { text: "Schedules to both profiles and company pages, and auto-publishes carousel and PDF posts.", source: "https://buffer.com/linkedin" },
          { text: "Free plan up to 3 channels with 10 scheduled posts per channel. Detailed page-post analytics need a paid plan.", source: "https://buffer.com/pricing" },
        ],
        fitsWhen: "you want carousel posts and a free plan across a few networks.",
      },
      {
        name: "LinkedIn (native)",
        site: "https://www.linkedin.com",
        summary: "LinkedIn's own scheduling, free.",
        facts: [
          { text: "Personal posts can be scheduled from 10 minutes to 3 months ahead. Events and jobs cannot be scheduled.", source: "https://www.linkedin.com/help/linkedin/answer/a1347212" },
        ],
        fitsWhen: "you only post to LinkedIn and your post type is supported.",
      },
      {
        name: "Later",
        site: "https://later.com",
        summary: "A visual planner.",
        facts: [
          { text: "LinkedIn auto-publish and scheduling are on all plans. Starter is $18.75/month billed yearly. 14-day trial, no free plan.", source: "https://later.com/pricing/" },
        ],
        fitsWhen: "you plan LinkedIn next to Instagram and Pinterest visually.",
      },
      {
        name: "Metricool",
        site: "https://metricool.com",
        summary: "A scheduler with analytics.",
        facts: [
          { text: "LinkedIn is not on the Free plan and starts at Starter, from $20/month billed annually.", source: "https://metricool.com/pricing/" },
        ],
        fitsWhen: "you want analytics and can start at the paid Starter plan.",
      },
      {
        name: "Post Bridge",
        site: "https://www.post-bridge.com",
        summary: "A scheduler for many accounts.",
        facts: [
          { text: "LinkedIn is listed with scheduled and instant posting. Whether profiles or pages are supported is not stated. $39/month for 15 accounts, 7-day trial.", source: "https://www.post-bridge.com" },
        ],
        fitsWhen: "LinkedIn is one of several video-first networks you post to.",
      },
      {
        name: "Publer",
        site: "https://publer.com",
        summary: "A low-cost multi-network scheduler.",
        facts: [
          { text: "LinkedIn personal profiles and business pages are both supported. Free plan: 3 accounts, 10 scheduled posts per account.", source: "https://publer.com/help/en/article/what-social-networks-are-supported-npoun1" },
        ],
        fitsWhen: "you want both profile and page posting at a low price.",
      },
      SOCIAL0,
      {
        name: "Supergrow",
        site: "https://www.supergrow.ai",
        summary: "A LinkedIn-focused tool.",
        facts: [
          { text: "Pro is $39/month for 1 account with scheduling, calendar and auto first-comment; the carousel maker is on Pro and above. 7-day trial, then the account pauses.", source: "https://www.supergrow.ai/pricing" },
        ],
        fitsWhen: "you want auto first-comments and a carousel maker for LinkedIn.",
      },
      {
        name: "Taplio",
        site: "https://taplio.com",
        summary: "A LinkedIn growth tool with scheduling.",
        facts: [
          { text: "Starter $39, Growth $69 and Pro $199 per month on monthly billing, with scheduling from Starter. 7-day trial and a 30-day money-back guarantee. Its page also shows a second set of lower prices without saying why.", source: "https://taplio.com/pricing" },
        ],
        fitsWhen: "you want LinkedIn-specific growth tools and not just scheduling.",
      },
      {
        name: "Typefully",
        site: "https://typefully.com",
        summary: "A writing-first tool for X, LinkedIn, Threads, Bluesky and Mastodon.",
        facts: [
          { text: "Networks: X, LinkedIn, Threads, Bluesky and Mastodon. Its pricing page could not be read on the day we checked, so we give no prices.", source: "https://support.typefully.com/en/articles/13128440-typefully-mcp-server" },
        ],
        fitsWhen: "you write text posts for LinkedIn and X together.",
      },
    ],
    howToChoose: [
      "Decide where you post: a personal profile, a company page, or both. Not every tool says which it supports.",
      "Decide whether you post only to LinkedIn. A LinkedIn-only tool can go deeper; a multi-network tool covers the rest of your channels.",
      "Check the post types you use: text, images, documents (carousels), video or polls. Support differs, and LinkedIn limits some of them itself.",
      "Check the free options first: LinkedIn's own scheduler is free, and Buffer, Publer and Social0 have free plans with limits.",
    ],
    faq: [
      {
        question: "Can I schedule LinkedIn posts for free?",
        answer:
          "Yes. LinkedIn lets you schedule a personal post from 10 minutes to 3 months ahead at no cost. Buffer, Publer and Social0 also have free plans with account and post caps.",
      },
      {
        question: "Can I schedule to a LinkedIn company page?",
        answer:
          "Yes, with tools such as Buffer, Publer, AuthoredUp and Social0, which list company page support. LinkedIn also has page scheduling for page admins; check LinkedIn's help for its limits.",
      },
      {
        question: "Does Social0 schedule LinkedIn carousels?",
        answer:
          "Social0 supports text, image and video posts to LinkedIn personal profiles and company pages. Our feature list does not include LinkedIn document or PDF carousels, so use Buffer or AuthoredUp if those are essential.",
      },
      {
        question: "How was this list made?",
        answer: `Each fact comes from the vendor's own pricing, help or product page, read on ${ROUNDUP_CHECKED}, with the link next to it. Where a page did not say, we say so. Social0 is our product and is marked as such.`,
      },
    ],
    related: [
      { href: "/free-tools/linkedin-font-generator", label: "LinkedIn font generator" },
      { href: "/free-tools/post-preview/linkedin", label: "LinkedIn post preview and character counter" },
      { href: "/best/cross-posting-tools", label: "Best cross-posting tools" },
      { href: "/pricing", label: "Social0 pricing" },
    ],
  },
];

/** Social0 first, then the rest in the order written (alphabetical). */
export const ROUNDUPS: Roundup[] = ROUNDUP_DATA.map((r) => ({
  ...r,
  entries: [...r.entries.filter((e) => e.ours), ...r.entries.filter((e) => !e.ours)],
}));

export function getRoundup(slug: string): Roundup | undefined {
  return ROUNDUPS.find((r) => r.slug === slug);
}
