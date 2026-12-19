import { CATALOG_ALTERNATIVES } from "./alternatives-catalog";
import type { AlternativePage, ComparisonRow } from "./alternative-page-types";

export type { AlternativePage, ComparisonRow };

/** Hand-written pages first; a catalog page with the same slug is dropped below. */
const ALL_ALTERNATIVES: AlternativePage[] = [
  {
    slug: "buffer",
    competitorName: "Buffer",
    metaTitle: "Buffer Alternative: 15 Accounts for $29 | Social0",
    metaDescription:
      "15 Buffer channels cost $80/mo on Essentials. Social0 is $29/mo for 15 accounts with unlimited posts and API, MCP and CLI on every plan. Free to start.",
    keywords: [
      "buffer alternative",
      "buffer vs social0",
      "buffer pricing",
      "import from buffer",
      "buffer replacement",
    ],
    heroHeadline: "Buffer alternative: 15 accounts for $29, not $80",
    heroSubheadline:
      "Buffer is great for a few channels and teams that need approvals. Social0 is cheaper once you post to many accounts, and your AI agent can post through it.",
    verdict:
      "Under 5 channels, Buffer is cheaper. At 15 channels Buffer Essentials is $80/month and Team $140; Social0 Creator is $29 with unlimited posts. Stay on Buffer if you need approval workflows or Google Business Profile.",
    checkedOn: "2026-12-19",
    intro:
      "Buffer bills per channel with volume tiers: Essentials is $6 per channel per month for the first 10, then $4 up to 25, and Team is $12 then $4 (monthly billing). The Free plan has 3 channels and 10 scheduled posts per channel, and the API comes with every plan (buffer.com/pricing.md, checked 2026-12-19). Social0 Creator is $29/month for 15 accounts and Agency $59/month for 59 accounts plus $1 per extra, with unlimited posts on paid plans and the REST API, MCP server and CLI on every plan.",
    whySwitch: [
      "15 accounts for $29/month instead of $80 (Essentials) or $140 (Team)",
      "Agency: 59 accounts for $59/month, then $1 per extra account",
      "Unlimited posts on paid plans, no per-channel queue limit",
      "REST API, MCP server and CLI on every plan, including Free",
      "Publish to X, LinkedIn, Instagram, TikTok, YouTube, Facebook, Threads, Bluesky, Pinterest and Mastodon from one composer",
    ],
    pickThemIf: [
      "You manage 1-4 channels: Buffer Essentials is $6 per channel, so 3 channels is $18/month",
      "You need approval workflows or per-channel access levels (Buffer Team)",
      "You post to Google Business Profile, which Social0 doesn't support yet",
      "You rely on Buffer's mobile reminders to finish Instagram, TikTok or YouTube posts by hand",
    ],
    sources: [
      { label: "Buffer pricing", url: "https://buffer.com/pricing.md" },
      { label: "Buffer developer docs", url: "https://developers.buffer.com/" },
      { label: "Buffer notification publishing", url: "https://support.buffer.com/article/658-using-notification-publishing" },
    ],
    comparisonRows: [
      { feature: "How it's priced", social0: "Per plan: $29/mo for 15 accounts", competitor: "Per channel: $6 then $4 (Essentials), $12 then $4 (Team)", source: "https://buffer.com/pricing.md" },
      { feature: "15 accounts, monthly", social0: "$29/mo (Creator)", competitor: "$80/mo Essentials, $140/mo Team", source: "https://buffer.com/pricing.md" },
      { feature: "50 accounts, monthly", social0: "$59/mo (Agency covers 59)", competitor: "$195/mo Essentials, $255/mo Team", source: "https://buffer.com/pricing.md" },
      { feature: "Free plan", social0: "3 accounts, 10 posts", competitor: "3 channels, 10 scheduled posts each", source: "https://buffer.com/pricing.md" },
      { feature: "API and MCP", social0: "REST API, MCP server and CLI on every plan", competitor: "API on every plan; ChatGPT, Claude and Cursor integrations", source: "https://buffer.com/pricing.md" },
      { feature: "Approval workflows", social0: "No", competitor: "Team plan", source: "https://buffer.com/pricing.md" },
      { feature: "Networks", social0: "10 incl. Bluesky, Threads, Mastodon", competitor: "Also Google Business Profile", source: "https://buffer.com/pricing.md" },
    ],
    faq: [
      {
        question: "Can I import my scheduled posts from Buffer?",
        answer:
          "There is no one-click importer yet. The fastest way is an AI agent: in Claude or ChatGPT, connect Buffer's integration and Social0's MCP server (https://mcp.social0.app/mcp), then ask it to read your scheduled Buffer posts and create each one as a Social0 draft on the matching account. Review the drafts, schedule them, then empty your Buffer queue so nothing posts twice. Developers can do the same with Buffer's API and the Social0 REST API or CLI. Step by step: [how to cancel Buffer](/blog/how-to-cancel-buffer).",
      },
      {
        question: "Is Social0 cheaper than Buffer?",
        answer:
          "From about 5 channels up, yes. Buffer Essentials is $30/month for 5 channels and $80 for 15 on monthly billing; Social0 Creator is $29 for up to 15. Below 5 channels Buffer is cheaper (checked 2026-12-19).",
      },
      {
        question: "Does Social0 support the same platforms as Buffer?",
        answer:
          "Social0 supports X, LinkedIn, Instagram, TikTok, YouTube, Facebook, Threads, Bluesky, Pinterest and Mastodon. Buffer also covers Google Business Profile, so check your channels against that list before switching.",
      },
    ],
    relatedFeatureSlugs: [
      "multi-platform-scheduler",
      "social-media-calendar",
      "threads-scheduler",
    ],
  },
  {
    slug: "hootsuite",
    competitorName: "Hootsuite",
    metaTitle: "Hootsuite Alternative From $29/Month | Social0",
    metaDescription:
      "Hootsuite Standard is $149/user/mo for 10 accounts. Social0 is $29/mo for 15 accounts, free to start, with API, MCP and CLI on every plan.",
    keywords: [
      "hootsuite alternative",
      "hootsuite vs social0",
      "social media management tool",
    ],
    heroHeadline: "A Hootsuite alternative without the enterprise overhead",
    heroSubheadline:
      "Schedule and publish across 10 networks from one dashboard, with the API, MCP server and CLI on every plan.",
    intro:
      "Hootsuite Essentials is $99 per user per month ($69 billed yearly) for 5 social accounts, Standard $149 ($99 yearly) for 10, Professional $299 and Advanced $499 monthly. It has a 14-day trial and no free plan listed, and its terms give no refund when you cancel or downgrade (hootsuite.com/plans and legal/terms, checked 2026-12-19). Social0 Creator is $29/month for 15 accounts, Agency $59/month for 59 accounts plus $1 per extra, with the REST API, MCP server and CLI on every plan including Free.",
    whySwitch: [
      "15 accounts for $29/month, with a free plan to start",
      "REST API, MCP server and CLI on every plan",
      "Scheduling calendar and drafts built in",
      "Clear per-platform publish results",
    ],
    checkedOn: "2026-12-19",
    sources: [
      { label: "Hootsuite plans", url: "https://www.hootsuite.com/plans" },
      { label: "Hootsuite terms", url: "https://www.hootsuite.com/legal/terms" },
    ],
    comparisonRows: [
      { feature: "Entry price", social0: "$29/mo for 15 accounts", competitor: "Essentials $99/user/mo for 5 accounts; Standard $149/user/mo for 10 (monthly billing)", source: "https://www.hootsuite.com/plans" },
      { feature: "Free plan", social0: "3 accounts, 10 posts", competitor: "None listed; 14-day trial", source: "https://www.hootsuite.com/plans" },
      { feature: "API, MCP server and CLI", social0: "Every plan", competitor: "MCP connectors listed on all plans; see Hootsuite's developer site for the API", source: "https://www.hootsuite.com/plans" },
      { feature: "Listening, inbox, analytics", social0: "Analytics and inbox (experimental)", competitor: "Analytics on all plans; inbox and listening from Standard", source: "https://www.hootsuite.com/plans" },
    ],
    faq: [
      {
        question: "Who should pick Social0 over Hootsuite?",
        answer:
          "Solo creators, indie founders, and small teams who want scheduling and publishing without an enterprise suite or a long setup path.",
      },
      {
        question: "Does Social0 have team features?",
        answer:
          "Yes. On the Agency plan you can invite teammates as Admin, Member, Community or Analyst. Social0 stays focused on publishing rather than a full social suite.",
      },
    ],
    relatedFeatureSlugs: ["multi-platform-scheduler", "linkedin-scheduler"],
  },
  {
    slug: "later",
    competitorName: "Later",
    metaTitle: "Later Alternatives with a Free Plan, X and Bluesky | Social0",
    metaDescription:
      "Want a free Later alternative? Later has a 14-day trial and no X or Bluesky. Social0 is free for 3 accounts on 10 networks, or $29/mo for 15.",
    keywords: [
      "later alternatives",
      "later alternative",
      "free alternative to later",
      "similar to later",
      "alternatives to later for instagram planning",
      "later vs social0",
      "instagram scheduler",
    ],
    heroHeadline: "Later alternatives: when Social0 fits better, and when it doesn't",
    heroSubheadline:
      "Later's Social Sets cover Instagram, TikTok, Pinterest and more, but not X or Bluesky. Social0 is for people who post the same thing to many networks, including X and Bluesky, and want a free plan to start.",
    intro:
      "Later's plans group profiles into Social Sets of Instagram, Facebook, TikTok, Pinterest, LinkedIn, YouTube, Threads and Snapchat; X (Twitter) and Bluesky aren't in them. It starts with a 14-day trial, and Growth is $37.50/month billed yearly for 16 profiles with up to 180 posts per profile per month (later.com/pricing, checked 2026-12-19). Social0 has a free plan (3 accounts, 10 posts), and Creator is $29/month for 15 accounts with unlimited posts on all 10 networks, plus a REST API, MCP server and CLI.",
    whySwitch: [
      "You post to X or Bluesky as well as Instagram and TikTok",
      "You want a free plan instead of a 14-day trial",
      "You don't want a per-profile post limit",
      "You want ChatGPT, Claude or your own scripts to post for you (API, MCP, CLI on every plan)",
      "You publish one post to many networks at once and want to see which ones failed",
    ],
    checkedOn: "2026-12-19",
    sources: [
      { label: "Later pricing", url: "https://later.com/pricing/" },
      { label: "Later: ending X support", url: "https://help.later.com/hc/en-us/articles/33709975610135-Ending-Support-for-X-formerly-Twitter" },
    ],
    comparisonRows: [
      { feature: "Free plan", social0: "Yes: 3 accounts, 10 posts", competitor: "14-day free trial", source: "https://later.com/pricing/" },
      { feature: "X (Twitter) and Bluesky", social0: "Yes", competitor: "Not listed in Later's Social Sets", source: "https://later.com/pricing/" },
      { feature: "Snapchat", social0: "No", competitor: "Yes", source: "https://later.com/pricing/" },
      { feature: "Mid-tier price", social0: "Creator: $29/mo, 15 accounts", competitor: "Growth: $37.50/mo billed yearly, 16 profiles", source: "https://later.com/pricing/" },
      { feature: "Post limits", social0: "Unlimited posts on paid plans", competitor: "Up to 180 posts per profile per month (Growth)", source: "https://later.com/pricing/" },
      { feature: "API, MCP and CLI for AI agents", social0: "Every plan", competitor: "Not listed on Later's pricing page", source: "https://later.com/pricing/" },
    ],
    faq: [
      {
        question: "Is there a free alternative to Later?",
        answer:
          "Social0 has a free plan with 3 connected accounts and 10 posts, no card needed. Later itself starts with a 14-day trial (checked 2026-12-19).",
      },
      {
        question: "Does Later support X (Twitter) and Bluesky?",
        answer:
          "Later's Social Sets cover Instagram, Facebook, TikTok, Pinterest, LinkedIn, YouTube, Threads and Snapchat; X and Bluesky aren't listed (later.com/pricing, checked 2026-12-19). Social0 supports both.",
      },
      {
        question: "When should I stay on Later?",
        answer:
          "Stay on Later if your work is mostly Instagram visual planning, you rely on its Link in Bio or UGC collection, or you post to Snapchat. Social0 doesn't do Snapchat or link-in-bio pages.",
      },
      {
        question: "Is there a Later alternative for Instagram grid planning?",
        answer:
          "Social0 has a content calendar for every network but no drag-and-drop Instagram grid preview, so if planning how your grid looks is the main job, a dedicated visual planner fits better. To split one image into 3, 6 or 9 grid tiles, Social0's free Instagram grid maker does it in your browser.",
      },
      {
        question: "Is Social0 better than Later for Instagram?",
        answer:
          "Both schedule Instagram posts. Choose Social0 when Instagram is one of several networks you post to and you want one dashboard, unlimited posts and API access for all of them.",
      },
    ],
    relatedFeatureSlugs: ["instagram-scheduler", "tiktok-scheduler"],
  },
  {
    slug: "metricool",
    competitorName: "Metricool",
    metaTitle: "Metricool Alternatives: Free X + LinkedIn, API on Every Plan | Social0",
    metaDescription:
      "Metricool's free plan skips X and LinkedIn and its API starts on Advanced. Social0: free plan with X, LinkedIn, API, MCP and CLI; unlimited posts on paid plans.",
    keywords: ["metricool alternative", "metricool alternatives", "metricool vs social0", "metricool pricing", "metricool free plan"],
    heroHeadline: "Metricool alternatives: when Social0 fits better",
    heroSubheadline:
      "Metricool is an analytics and ads-reporting suite with scheduling. Social0 is for people who mainly need to publish, on X and LinkedIn too, and want an API, MCP server and CLI for their AI agents.",
    intro:
      "Metricool's free plan covers 1 brand and 20 posts a month, but not LinkedIn or X. Paid plans are sold per brand (Starter for 5 or 10 brands, Advanced for 15 to 50), and the Metricool API (Zapier, Make) is listed only on Advanced and Custom. Its MCP is on every plan, and it adds Google Business Profile, Twitch and ads reporting (metricool.com/pricing, checked 2026-12-19). Social0's free plan includes X and LinkedIn plus the REST API, hosted MCP server and CLI, and paid plans have unlimited posts.",
    whySwitch: [
      "You want X and LinkedIn on a free plan",
      "You need an API without moving up to an Advanced plan",
      "Your AI assistant should publish for you through MCP (Claude, ChatGPT, Cursor) or a CLI",
      "You care about posting, not ads reporting",
    ],
    checkedOn: "2026-12-19",
    sources: [
      { label: "Metricool pricing", url: "https://metricool.com/pricing/" },
    ],
    comparisonRows: [
      { feature: "Free plan", social0: "3 accounts, 10 posts, X and LinkedIn included", competitor: "1 brand, 20 posts/month, no X or LinkedIn", source: "https://metricool.com/pricing/" },
      { feature: "Paid pricing", social0: "Per account: Creator $29/mo for 15", competitor: "Per brand: Starter (5-10 brands), Advanced (15-50)", source: "https://metricool.com/pricing/" },
      { feature: "API", social0: "Every plan", competitor: "Advanced and Custom", source: "https://metricool.com/pricing/" },
      { feature: "MCP server", social0: "Every plan, plus a CLI", competitor: "Every plan", source: "https://metricool.com/pricing/" },
      { feature: "Ads reporting, Google Business Profile, Twitch", social0: "No", competitor: "Yes", source: "https://metricool.com/pricing/" },
    ],
    faq: [
      {
        question: "When is Metricool the better choice?",
        answer:
          "If you want analytics, competitor tracking and Facebook, Google and TikTok ads reporting in the same tool as scheduling, or you post to Google Business Profile or Twitch, Metricool covers more. Social0 does not try to replace a full analytics suite.",
      },
      {
        question: "Does Social0 have a free plan like Metricool?",
        answer:
          "Yes. Social0's free plan connects 3 accounts on any of its 10 networks, X and LinkedIn included, with 10 lifetime posts, and it includes the API, MCP server and CLI.",
      },
    ],
    relatedFeatureSlugs: ["multi-platform-scheduler", "twitter-scheduler"],
  },
  {
    slug: "publer",
    competitorName: "Publer",
    metaTitle: "Publer Alternative With API and MCP on Every Plan | Social0",
    metaDescription:
      "Publer bills per account and keeps its API and MCP for Business. Social0 is $29/mo for 15 accounts with API, MCP and CLI on every plan, X included.",
    keywords: [
      "publer alternative",
      "publer vs social0",
      "publer pricing",
      "social media scheduler",
    ],
    heroHeadline: "Publer alternative with the API on every plan",
    heroSubheadline:
      "Publer adds Telegram, WordPress and Google Business and has analytics reports on Business. Social0 is the cheaper pick at 15+ accounts when you want an API or an AI agent to post for you.",
    verdict:
      "If you want Publer's API or MCP you need Business: about $112/month (billed yearly) for 15 accounts. Social0 is $29 for 15 with the API, MCP and CLI on every plan. Stay on Publer for Telegram, WordPress, Google Business, competitor analysis, or a handful of accounts on yearly billing.",
    checkedOn: "2026-12-19",
    intro:
      "Publer charges per social account: Professional is $4 and Business $8 per account per month billed yearly, with every 10th account free; API and MCP access is on Business, X needs a paid plan, the Free plan has 3 accounts with 10 scheduled posts each, and VAT is added on top (publer.com/plans, checked 2026-12-19; the per-account prices are worked out from Publer's help-center plan pages). Social0 Creator is $29/month for 15 accounts and Agency $59/month for 59 accounts plus $1 per extra, with the REST API, MCP server and CLI on every plan including Free.",
    whySwitch: [
      "15 accounts for $29/month instead of about $56 (Professional) or $112 (Business), both billed yearly",
      "API, MCP server and CLI on every plan, not only Business",
      "X (Twitter) on the free plan",
    ],
    pickThemIf: [
      "You post to Telegram, WordPress, Google Business Profile or Facebook Groups",
      "You want analytics reports, best times to post and competitor analysis (Business)",
      "You manage only a few accounts and pay yearly: 5 accounts on Professional is about $20/month",
      "You want unlimited workspaces and RSS automations",
    ],
    sources: [
      { label: "Publer plans", url: "https://publer.com/plans" },
      { label: "Publer plans and pricing help", url: "https://publer.com/help/en/article/what-are-publers-plans-and-pricing-15h4yqh/" },
      { label: "Publer Professional vs Business", url: "https://publer.com/help/en/article/professional-vs-business-vs-enterprise-plans-1sge3f7" },
    ],
    comparisonRows: [
      { feature: "15 accounts", social0: "$29/mo (Creator)", competitor: "About $56/mo Professional or $112/mo Business, billed yearly", source: "https://publer.com/help/en/article/what-are-publers-plans-and-pricing-15h4yqh/" },
      { feature: "API and MCP", social0: "Every plan, including Free", competitor: "Business plan", source: "https://publer.com/help/en/article/professional-vs-business-vs-enterprise-plans-1sge3f7" },
      { feature: "X (Twitter)", social0: "Every plan", competitor: "Paid plans only", source: "https://publer.com/plans" },
      { feature: "Free plan", social0: "3 accounts, 10 posts", competitor: "3 accounts (no X), 10 scheduled posts each", source: "https://publer.com/plans" },
      { feature: "VAT", social0: "See checkout", competitor: "Added on top where it applies", source: "https://publer.com/plans" },
      { feature: "Networks", social0: "10", competitor: "Also Telegram, WordPress, Google Business, Facebook Groups", source: "https://publer.com/plans" },
    ],
    faq: [
      {
        question: "Is Social0 cheaper than Publer?",
        answer:
          "At 15 accounts, yes: Social0 Creator is $29/month, Publer is about $56 on Professional or $112 on Business billed yearly (every 10th account free, checked 2026-12-19). With 5 or fewer accounts Publer Professional costs less.",
      },
      {
        question: "Does Publer have an API?",
        answer:
          "Yes, Publer's API and MCP are on its Business plan. Social0's REST API, MCP server and CLI are on every plan, including Free.",
      },
    ],
    relatedFeatureSlugs: ["multi-platform-scheduler", "threads-scheduler"],
  },
  {
    slug: "sprout-social",
    competitorName: "Sprout Social",
    metaTitle: "Sprout Social Alternative - Social0 | Focused Scheduling",
    metaDescription:
      "Sprout Social alternative: Social0 is $29/mo for 15 accounts on 10 networks, with API, MCP and CLI on every plan. Free to start.",
    keywords: [
      "sprout social alternative",
      "sprout social vs social0",
      "social media scheduler",
    ],
    heroHeadline: "A Sprout Social alternative without enterprise weight",
    heroSubheadline:
      "Social0 is built for getting content published across every platform you use, with a free plan and the API, MCP server and CLI on every plan.",
    intro:
      "Sprout Social lists Essentials at $79 per seat per month billed yearly ($99 monthly) for 5 profiles and Standard at $199 per seat for 5 profiles; Professional and Advanced have unlimited profiles. Premium Analytics and Listening are add-ons from Standard up, and it has a 30-day free trial (sproutsocial.com/pricing, checked 2026-12-19). Social0 focuses on the publish path: scheduling, drafts, calendar and multi-platform posting, from $29/month for 15 accounts.",
    whySwitch: [
      "Publish-first workflow: compose once, pick accounts, schedule",
      "Ten platforms including Bluesky, Threads and Mastodon",
      "Parallel publishing with clear per-platform results",
      "A free plan, then $29/month for 15 accounts with unlimited posts",
      "REST API, MCP server and CLI on every plan",
    ],
    checkedOn: "2026-12-19",
    sources: [
      { label: "Sprout Social pricing", url: "https://sproutsocial.com/pricing/" },
      { label: "Sprout Social features", url: "https://sproutsocial.com/features/" },
    ],
    comparisonRows: [
      { feature: "Entry price", social0: "Free; Creator $29/mo for 15 accounts", competitor: "Essentials $79/seat/mo billed yearly ($99 monthly), 5 profiles", source: "https://sproutsocial.com/pricing/" },
      { feature: "Free plan or trial", social0: "Free plan: 3 accounts, 10 posts", competitor: "30-day free trial", source: "https://sproutsocial.com/pricing/" },
      { feature: "Social listening", social0: "Not included", competitor: "Add-on, Standard plan and up", source: "https://sproutsocial.com/pricing/" },
      { feature: "Publish to many accounts at once", social0: "Yes, all selected accounts in parallel", competitor: "Yes, from one Compose box", source: "https://sproutsocial.com/features/" },
    ],
    faq: [
      {
        question: "Who should choose Social0 over Sprout Social?",
        answer:
          "Creators and small teams who mainly need reliable multi-platform scheduling at a flat price. Sprout Social lists listening and Premium Analytics as paid add-ons, which Social0 doesn't offer.",
      },
    ],
    relatedFeatureSlugs: [
      "multi-platform-scheduler",
      "linkedin-scheduler",
      "social-media-calendar",
    ],
  },

  {
    slug: "ayrshare",
    competitorName: "Ayrshare",
    metaTitle: "Ayrshare Alternative: Social Media API From $0 | Social0",
    metaDescription:
      "Ayrshare starts at $149/mo for one profile. Social0's REST API, MCP server and CLI are on every plan, free to start, then $29/mo for 15 accounts.",
    keywords: [
      "ayrshare alternative",
      "ayrshare alternatives",
      "ayrshare api alternatives",
      "ayrshare pricing",
      "social media posting api",
      "cheaper social media api",
    ],
    heroHeadline: "An Ayrshare alternative that doesn't start at $149",
    heroSubheadline:
      "Ayrshare is a capable posting API priced for businesses. Social0 gives the same publish-to-every-network API, plus an MCP server and CLI, from a free plan up.",
    intro:
      "Ayrshare's plans start at $149/month for 1 profile (Premium), then $299 for up to 10 profiles and $599 for 30; it has no free plan, and its only trial is 28 days on the $299 plan. It covers 14+ networks with a hosted MCP server and no per-post fees (ayrshare.com/pricing, checked 2026-12-19). Social0's REST API, hosted MCP server and CLI are on every plan, including a free plan (3 accounts, 10 posts, no card); Creator is $29/month for 15 accounts and Agency $59/month for 59 accounts plus $1 per extra, with unlimited posts.",
    whySwitch: [
      "You want to build and test against a posting API before paying (Social0's free plan includes the API, MCP and CLI)",
      "You manage a handful of brands, not hundreds: 15 accounts for $29/month vs $149+ to start",
      "You also want a dashboard and calendar for the humans on the team, not only an API",
      "Your agents run in Claude, ChatGPT or Cursor and need an MCP server plus a terminal CLI",
    ],
    checkedOn: "2026-12-19",
    sources: [
      { label: "Ayrshare pricing", url: "https://www.ayrshare.com/pricing/" },
      { label: "Ayrshare MCP docs", url: "https://www.ayrshare.com/docs/mcp/overview" },
      { label: "Ayrshare cancellation docs", url: "https://www.ayrshare.com/docs/help-center/account/how-do-i-change-or-cancel-my-subscription" },
    ],
    comparisonRows: [
      { feature: "Starting price", social0: "Free; Creator $29/mo (15 accounts)", competitor: "Premium $149/mo (1 profile)", source: "https://www.ayrshare.com/pricing/" },
      { feature: "Free plan or trial", social0: "Free plan: 3 accounts, 10 posts, no card", competitor: "No free plan; 28-day trial on the $299 Launch plan", source: "https://www.ayrshare.com/pricing/" },
      { feature: "REST API", social0: "Every plan", competitor: "Every plan", source: "https://www.ayrshare.com/pricing/" },
      { feature: "MCP server", social0: "Hosted (OAuth) + npx package", competitor: "Hosted MCP server", source: "https://www.ayrshare.com/docs/mcp/overview" },
      { feature: "CLI", social0: "Yes (npm social0)", competitor: "Not stated on its pricing or MCP pages", source: "https://www.ayrshare.com/docs/mcp/overview" },
      { feature: "Networks", social0: "10: X, LinkedIn, Instagram, TikTok, YouTube, Facebook Pages, Threads, Bluesky, Pinterest, Mastodon", competitor: "14+", source: "https://www.ayrshare.com/pricing/" },
      { feature: "Post limits", social0: "Unlimited on paid plans", competitor: "Unlimited; no per-post fees", source: "https://www.ayrshare.com/pricing/" },
    ],
    faq: [
      {
        question: "Is there a free alternative to Ayrshare?",
        answer:
          "Social0 has a free plan with the REST API, MCP server and CLI included: 3 connected accounts and 10 posts, no card. Ayrshare has no free plan; its 28-day trial is on the $299/month Launch plan (checked 2026-12-19).",
      },
      {
        question: "When is Ayrshare the better choice?",
        answer:
          "When you run a platform with hundreds of end-user profiles and need networks Social0 doesn't post to, Ayrshare's per-profile Business pricing and 14+ networks fit better.",
      },
      {
        question: "Can I move from Ayrshare to Social0 without rewriting everything?",
        answer:
          "The concepts match (connect accounts, then POST a post with text, media and target platforms), so most integrations port in an afternoon. Export anything you need from Ayrshare first: its docs say posts are removed from Ayrshare and profile data is deleted on cancellation (they stay on the networks).",
      },
    ],
    relatedFeatureSlugs: ["multi-platform-scheduler", "twitter-scheduler"],
  },
  {
    slug: "postiz",
    competitorName: "Postiz",
    metaTitle: "Postiz Alternative: 15 Accounts for $29 | Social0",
    metaDescription:
      "Postiz is $29/mo for 5 channels after a 7-day trial. Social0 is free to start, then $29/mo for 15 accounts, with API, MCP and CLI included.",
    keywords: ["postiz alternative", "postiz alternatives", "postiz pricing", "postiz vs social0", "open source scheduler alternative"],
    heroHeadline: "Postiz alternative: 15 accounts for the price of 5",
    heroSubheadline:
      "Postiz is a strong agent-friendly scheduler with an open-source version and built-in AI. Social0 gives you three times the accounts at $29 and a free plan to start.",
    verdict:
      "Both put the API, MCP server and CLI on every plan. At $29 Postiz gives 5 channels and Social0 gives 15, and Social0 has a free plan instead of a 7-day trial. Stay on Postiz to self-host, for Reddit or Discord, or for built-in AI images, videos and clipping.",
    checkedOn: "2026-12-19",
    intro:
      "Postiz Standard is $29/month for 5 channels, Team $39 for 10, Pro $49 for 30 and Ultimate $99 for 100 ($23, $31, $39 and $79 a month billed yearly). Every plan starts with a 7-day trial and includes the hosted MCP server, CLI, API and webhooks, plus AI videos and video clipping minutes on every plan and AI images from Team up (postiz.com/pricing, checked 2026-12-19). Social0 Creator is $29/month for 15 accounts and Agency $59/month for 59 accounts then $1 each, and its API, MCP server and CLI are on every plan including Free (3 accounts, 10 posts).",
    whySwitch: [
      "15 accounts for $29/month instead of 5",
      "A free plan to test the API, MCP and CLI with real accounts, not a 7-day clock",
      "Agency pricing that grows by $1 per extra account instead of jumping between tiers",
    ],
    pickThemIf: [
      "You want to self-host an open-source scheduler on your own server",
      "You post to Reddit or Discord",
      "You want AI images, AI videos or long-video clipping built into the scheduler",
      "You need unlimited team members on a 10-channel plan (Team, $39)",
    ],
    sources: [
      { label: "Postiz pricing", url: "https://www.postiz.com/pricing" },
      { label: "Postiz on GitHub", url: "https://github.com/gitroomhq/postiz-app" },
      { label: "Postiz docs", url: "https://docs.postiz.com/introduction" },
    ],
    comparisonRows: [
      { feature: "$29 a month gets", social0: "15 accounts (Creator)", competitor: "5 channels (Standard)", source: "https://www.postiz.com/pricing" },
      { feature: "15 accounts", social0: "$29/mo", competitor: "$49/mo (Pro, 30 channels)", source: "https://www.postiz.com/pricing" },
      { feature: "Free plan or trial", social0: "Free plan: 3 accounts, 10 posts", competitor: "7-day trial", source: "https://www.postiz.com/pricing" },
      { feature: "API, MCP, CLI", social0: "Every plan, including Free", competitor: "Every plan", source: "https://www.postiz.com/pricing" },
      { feature: "Self-hosting", social0: "Not offered", competitor: "Open-source version (AGPL-3.0)", source: "https://github.com/gitroomhq/postiz-app" },
      { feature: "Built-in AI media", social0: "No", competitor: "AI videos and clipping on every plan; AI images from Team", source: "https://www.postiz.com/pricing" },
      { feature: "Networks", social0: "10 incl. Bluesky, Threads, Pinterest, Mastodon", competitor: "Also Reddit, Discord, Slack", source: "https://github.com/gitroomhq/postiz-app" },
    ],
    faq: [
      {
        question: "Is Social0 cheaper than Postiz?",
        answer:
          "Per account, yes: $29 for 15 accounts (about $1.93 each) vs $29 for 5 (about $5.80 each). At 100 accounts Postiz Ultimate is $99 and Social0 Agency is $59 for 59 plus $1 per extra, so $100 (checked 2026-12-19).",
      },
      {
        question: "Can I use Postiz for free?",
        answer:
          "The hosted Postiz starts with a 7-day trial; you can also self-host the open-source version. Social0 has a hosted free plan with 3 accounts and 10 posts, no card.",
      },
    ],
    relatedFeatureSlugs: ["multi-platform-scheduler", "social-media-calendar"],
  },
  {
    slug: "postbridge",
    competitorName: "Post Bridge",
    metaTitle: "Post Bridge Alternative With a Free Plan | Social0",
    metaDescription:
      "Post Bridge is $39/mo for 15 accounts. Social0 is $29/mo for the same 15, with a free plan and API, MCP and CLI on every plan.",
    keywords: ["post bridge alternative", "post bridge alternatives", "postbridge alternative", "post bridge pricing", "best post bridge alternatives"],
    heroHeadline: "Post Bridge alternative: same 15 accounts, $10 less",
    heroSubheadline:
      "Post Bridge and Social0 do the same core job: write once, post everywhere, with an API and MCP. Social0 starts free and costs less until about 99 accounts.",
    verdict:
      "For 15 accounts Social0 is $29 and Post Bridge $39. From 16 to 98 accounts Social0 Agency ($59 for 59, then $1 each) is cheaper than Post Bridge Operator ($99 for 99); at 99 they cost the same. Stay on Post Bridge if you post to Google Business Profile or want its founder support.",
    checkedOn: "2026-12-19",
    intro:
      "Post Bridge's Marketer plan is $39/month for 15 accounts and Operator $99/month for 99 accounts, then $1 per account. Both have unlimited posts, the API and MCP, and a 7-day trial; refunds are available within 7 days of a charge (post-bridge.com/pricing, checked 2026-12-19). Social0 Creator is $29/month for 15 accounts and Agency $59/month for 59 accounts then $1 each, with a free plan of 3 accounts and 10 posts.",
    whySwitch: [
      "$29/month for 15 accounts instead of $39",
      "Agency: 59 accounts for $59 instead of a $99 minimum for 99",
      "A free plan you can keep, with the API, MCP and CLI included",
    ],
    pickThemIf: [
      "You post to Google Business Profile",
      "You already run about 99 accounts or more, where both cost the same",
      "You want the founder support listed on its Marketer plan",
    ],
    sources: [
      { label: "Post Bridge pricing", url: "https://post-bridge.com/pricing" },
    ],
    comparisonRows: [
      { feature: "15 accounts", social0: "$29/mo", competitor: "$39/mo (Marketer)", source: "https://post-bridge.com/pricing" },
      { feature: "59 accounts", social0: "$59/mo", competitor: "$99/mo (Operator minimum)", source: "https://post-bridge.com/pricing" },
      { feature: "100 accounts", social0: "$100/mo", competitor: "$100/mo", source: "https://post-bridge.com/pricing" },
      { feature: "Free plan", social0: "3 accounts, 10 posts, no card", competitor: "7-day trial", source: "https://post-bridge.com/pricing" },
      { feature: "API and MCP", social0: "Every plan, including Free", competitor: "Every plan", source: "https://post-bridge.com/pricing" },
      { feature: "Google Business", social0: "No", competitor: "Yes", source: "https://post-bridge.com/pricing" },
    ],
    faq: [
      {
        question: "When is Post Bridge the better choice?",
        answer:
          "If you post to Google Business Profile, or you manage about 99 accounts or more, where Post Bridge Operator and Social0 Agency cost the same.",
      },
      {
        question: "Is Social0 cheaper than Post Bridge?",
        answer:
          "Yes up to 98 accounts: $29 vs $39 for 15, and $59 vs $99 for 59. At 99 accounts and above the price is the same, $1 per extra account on both (checked 2026-12-19).",
      },
    ],
    relatedFeatureSlugs: ["multi-platform-scheduler", "tiktok-scheduler"],
  },
  {
    slug: "feedhive",
    competitorName: "FeedHive",
    metaTitle: "FeedHive Alternative: 15 Accounts for $29 | Social0",
    metaDescription:
      "FeedHive is €29/mo for 10 accounts and €99 for 100. Social0 is $29/mo for 15 accounts with unlimited posts and API, MCP and CLI on every plan.",
    keywords: ["feedhive alternative", "feedhive alternatives", "feedhive pricing", "feedhive vs social0"],
    heroHeadline: "FeedHive alternative without post or scheduling caps",
    heroSubheadline:
      "FeedHive bundles AI writing, automation workflows and white label. Social0 is the simpler, cheaper pick when you mainly need to post to many accounts.",
    verdict:
      "FeedHive's cheaper plans cap accounts, scheduled posts and how far ahead you can schedule: Creator is 4 accounts and 30 scheduled posts, and 15 accounts means Business at €99. Social0 is $29 for 15 accounts with unlimited posts. Stay on FeedHive for AI credits, automation workflows or white label.",
    checkedOn: "2026-12-19",
    intro:
      "FeedHive Creator is €19/month for 4 accounts, 30 scheduled posts and 14 days of future scheduling; Brand is €29 for 10 accounts and 500 scheduled posts; Business €99 for 100 accounts with unlimited posts; Agency €299 for 500 accounts with white label. All start with a 7-day trial and yearly saves up to 30% (feedhive.com/pricing, checked 2026-12-19). Social0 Creator is $29/month for 15 accounts and Agency $59/month for 59 accounts then $1 each, with unlimited posts on paid plans and the API, MCP server and CLI on every plan.",
    whySwitch: [
      "15 accounts for $29/month instead of moving up to €99",
      "No cap on scheduled posts on paid plans",
      "A free plan instead of a 7-day trial",
      "REST API, MCP server and CLI on every plan",
    ],
    pickThemIf: [
      "You want monthly AI credits (2.5K to 100K by plan)",
      "You need automation workflows (limits grow by plan)",
      "You run an agency that needs white label (Agency plan)",
      "You manage 100 accounts: FeedHive Business is €99, Social0 Agency is $100",
    ],
    sources: [
      { label: "FeedHive pricing", url: "https://www.feedhive.com/pricing" },
      { label: "FeedHive MCP docs", url: "https://docs.feedhive.com/mcp" },
      { label: "FeedHive CLI docs", url: "https://docs.feedhive.com/cli" },
    ],
    comparisonRows: [
      { feature: "15 accounts", social0: "$29/mo (Creator)", competitor: "€99/mo (Business)", source: "https://www.feedhive.com/pricing" },
      { feature: "Entry plan", social0: "Free: 3 accounts, 10 posts", competitor: "Creator €19/mo: 4 accounts, 30 scheduled posts", source: "https://www.feedhive.com/pricing" },
      { feature: "Scheduled posts", social0: "Unlimited on paid plans", competitor: "30 (Creator), 500 (Brand), unlimited (Business)", source: "https://www.feedhive.com/pricing" },
      { feature: "AI credits", social0: "None", competitor: "2.5K to 100K per month", source: "https://www.feedhive.com/pricing" },
      { feature: "White label", social0: "No", competitor: "Agency plan", source: "https://www.feedhive.com/pricing" },
      { feature: "API, MCP, CLI", social0: "Every plan", competitor: "REST API, CLI and MCP server offered", source: "https://docs.feedhive.com/mcp" },
    ],
    faq: [
      {
        question: "Is Social0 cheaper than FeedHive?",
        answer:
          "Between 11 and 99 accounts, yes: Social0 is $29 for up to 15 and $59 for up to 59, while FeedHive jumps from €29 for 10 to €99 for 100 (checked 2026-12-19). FeedHive includes AI credits and automations that Social0 doesn't.",
      },
    ],
    relatedFeatureSlugs: ["multi-platform-scheduler", "social-media-calendar"],
  },
  {
    slug: "blotato",
    competitorName: "Blotato",
    metaTitle: "Blotato Alternative With Unlimited Scheduled Posts | Social0",
    metaDescription:
      "Blotato caps queued posts (200 on Solo) and its trial excludes the API and MCP. Social0: free plan with API and MCP, unlimited posts on paid plans.",
    keywords: ["blotato alternative", "blotato alternatives", "blotato free alternative", "blotato pricing", "blotato vs social0"],
    heroHeadline: "A Blotato alternative for publishing, without queue caps",
    heroSubheadline:
      "Blotato is strong at AI content creation. Social0 focuses on publishing: unlimited scheduled posts and an API you can try for free.",
    intro:
      "Blotato Solo is $29/month for 5 accounts with up to 200 queued posts (Team $97 for 50 accounts and 1,000 queued; Agency $197 for 100 and 10,000). Its 7-day trial excludes the API and MCP, and generating an API key ends the trial and starts billing. It lists 13 networks, including Slack, Discord, Telegram and Google Business Profile, and adds AI image and video generation with monthly credits (blotato.com/pricing and help center, checked 2026-12-19). Social0 has no AI generation, but its paid plans have unlimited posts and its free plan includes the API, MCP server and CLI.",
    whySwitch: [
      "No cap on how many posts you can have scheduled",
      "Test the API and MCP on a free plan instead of a trial that excludes them",
      "15 accounts for $29/month instead of 5; 100 accounts cost $100 on Agency vs $197",
    ],
    checkedOn: "2026-12-19",
    sources: [
      { label: "Blotato pricing", url: "https://www.blotato.com/pricing" },
      { label: "Blotato billing help", url: "https://help.blotato.com/settings/billing-and-credits.md" },
      { label: "Blotato API keys help", url: "https://help.blotato.com/settings/api-keys" },
    ],
    comparisonRows: [
      { feature: "Entry plan", social0: "Creator $29/mo, 15 accounts", competitor: "Solo $29/mo, 5 accounts", source: "https://www.blotato.com/pricing" },
      { feature: "Scheduled post cap", social0: "Unlimited on paid plans", competitor: "200 / 1,000 / 10,000 queued by plan", source: "https://www.blotato.com/pricing" },
      { feature: "Trial", social0: "Free plan: 3 accounts, 10 posts", competitor: "7-day trial; API and MCP excluded", source: "https://help.blotato.com/settings/billing-and-credits.md" },
      { feature: "AI image and video generation", social0: "No", competitor: "Yes (monthly credits)", source: "https://www.blotato.com/pricing" },
      { feature: "Networks", social0: "10", competitor: "13, incl. Slack, Discord, Telegram, Google Business Profile", source: "https://www.blotato.com/pricing" },
    ],
    faq: [
      {
        question: "When should I pick Blotato?",
        answer:
          "When you want AI to create the images and videos, not just publish them. Social0 publishes what you or your agents make; it doesn't generate media.",
      },
    ],
    relatedFeatureSlugs: ["multi-platform-scheduler", "instagram-scheduler"],
  },
  {
    slug: "postflow",
    competitorName: "PostFlow",
    metaTitle: "PostFlow Alternatives: Unlimited X Posts + MCP | Social0",
    metaDescription:
      "PostFlow starts at $12/mo but charges credits past 10 X posts a day on Solo. Social0: free plan, API, MCP and CLI, unlimited posts on paid plans.",
    keywords: ["the post flow alternatives", "postflow alternative", "postflow alternatives", "postflow pricing", "postflow.app"],
    heroHeadline: "PostFlow alternatives: when Social0 fits better",
    heroSubheadline:
      "PostFlow (postflow.app) is a low-cost scheduler. Social0 is for people who post a lot to X or want a CLI as well as an MCP server for their AI agents.",
    intro:
      "PostFlow is $12/month for 8 accounts (Brand $27 for 24, Business $57 for 50, Agency $97 for 100) with a 7-day trial and no card. X posts beyond a daily allowance (10 on Solo) use 15 credits each, and posts with a link always use 200 credits. It has API docs and an MCP server on all plans (since September 2026); a CLI isn't mentioned (postflow.app pricing, docs and changelog, checked 2026-12-19). Social0 has unlimited posts on paid plans, including X, and its REST API, hosted MCP server and CLI are on every plan.",
    whySwitch: [
      "You post to X often, or with links, and don't want per-post credits",
      "You want a terminal CLI for your agents or scripts as well as an MCP server",
      "You want a free plan to try it with your own accounts",
    ],
    checkedOn: "2026-12-19",
    sources: [
      { label: "PostFlow pricing", url: "https://postflow.app/pricing" },
      { label: "PostFlow MCP changelog", url: "https://postflow.app/changelog/2026-09-24-postflow-mcp-and-more" },
      { label: "PostFlow docs", url: "https://postflow.app/docs" },
    ],
    comparisonRows: [
      { feature: "Entry price", social0: "Free; Creator $29/mo for 15", competitor: "$12/mo for 8 accounts", source: "https://postflow.app/pricing" },
      { feature: "X posts", social0: "Unlimited on paid plans", competitor: "Daily allowance (10 on Solo), then credits; posts with links always cost credits", source: "https://postflow.app/pricing" },
      { feature: "API", social0: "Every plan", competitor: "API docs exist; plan terms not stated", source: "https://postflow.app/docs" },
      { feature: "MCP server", social0: "Every plan", competitor: "All plans", source: "https://postflow.app/changelog/2026-09-24-postflow-mcp-and-more" },
      { feature: "CLI", social0: "Yes (npm social0)", competitor: "Not stated", source: "https://postflow.app/docs" },
      { feature: "Google Business Profile, Dribbble", social0: "No", competitor: "Yes", source: "https://postflow.app/pricing" },
    ],
    faq: [
      {
        question: "When is PostFlow the better choice?",
        answer:
          "If you post a few times a week to a handful of accounts and want the lowest monthly price, PostFlow's $12 Solo plan is cheaper. It also covers Google Business Profile and Dribbble.",
      },
    ],
    relatedFeatureSlugs: ["twitter-scheduler", "multi-platform-scheduler"],
  },
  {
    slug: "planoly",
    competitorName: "Planoly",
    metaTitle: "Planoly Alternatives: 15 Accounts for $29, API + MCP | Social0",
    metaDescription:
      "Planoly Starter is $24/mo for 1 social set; extra sets are $8-10 on higher plans. Social0: free plan, 15 accounts for $29/mo, API, MCP and CLI.",
    keywords: ["planoly alternative", "planoly alternatives", "planoly vs social0", "planoly pricing", "apps like planoly"],
    heroHeadline: "Planoly alternatives: when Social0 fits better",
    heroSubheadline:
      "Planoly bundles link in bio and digital product sales with scheduling. Social0 is for people who post to many accounts and networks, or want their AI agents to publish for them.",
    intro:
      "Planoly Starter is $24/month for 1 social set and 1 user, Growth $38 for 2 sets and Pro $64 for 6 (monthly billing), with extra sets at $10 (Growth) or $8 (Pro) a month and a 14-day trial; its free plan is mobile-only with 10 uploads a month. It covers Instagram, Facebook, X, Pinterest, LinkedIn, YouTube, Threads and TikTok, with link in bio and digital product sales (planoly.com/pricing, checked 2026-12-19). Social0 adds Bluesky and Mastodon, gives 15 accounts for $29/month with unlimited posts, and includes a REST API, hosted MCP server and CLI on every plan.",
    whySwitch: [
      "You manage more accounts than a few social sets cover",
      "You post to Bluesky or Mastodon as well as the big networks",
      "Your AI assistant should publish for you through MCP (Claude, ChatGPT, Cursor) or a CLI",
      "You want a free plan on the web, not only in a mobile app",
    ],
    checkedOn: "2026-12-19",
    sources: [
      { label: "Planoly pricing", url: "https://www.planoly.com/pricing" },
      { label: "Planoly MCP setup guide", url: "https://www.planoly.com/knowledge/planoly-mcp-setup-guide-getting-started" },
    ],
    comparisonRows: [
      { feature: "Entry price", social0: "Free; Creator $29/mo for 15 accounts", competitor: "Starter $24/mo for 1 social set (monthly billing)", source: "https://www.planoly.com/pricing" },
      { feature: "Growing", social0: "Agency $59/mo for 59 accounts, then $1 each", competitor: "Growth $38 (2 sets), Pro $64 (6 sets); extra sets $10 or $8/mo", source: "https://www.planoly.com/pricing" },
      { feature: "Free plan", social0: "Web and API, 3 accounts, 10 posts", competitor: "Mobile app only, 10 uploads/month", source: "https://www.planoly.com/pricing" },
      { feature: "MCP", social0: "Every plan, plus REST API and CLI", competitor: "Planoly MCP endpoint exists; see its setup guide for plan limits", source: "https://www.planoly.com/knowledge/planoly-mcp-setup-guide-getting-started" },
      { feature: "Link in bio, digital products", social0: "No", competitor: "Yes, on paid plans", source: "https://www.planoly.com/pricing" },
    ],
    faq: [
      {
        question: "When is Planoly the better choice?",
        answer:
          "If you run one brand and want a link-in-bio page and selling digital products in the same tool as scheduling, Planoly's Starter plan ($24/month) fits that well.",
      },
    ],
    relatedFeatureSlugs: ["instagram-scheduler", "multi-platform-scheduler"],
  },
  {
    slug: "upload-post",
    competitorName: "Upload-Post",
    metaTitle: "Upload-Post Alternative: Free API, MCP and CLI | Social0",
    metaDescription:
      "Upload-Post's free plan has 2 profiles and 10 uploads a month, no TikTok. Social0's free plan has 3 accounts with the API, MCP and CLI included.",
    keywords: ["upload-post alternative", "upload-post alternatives", "upload-post pricing", "upload-post vs social0", "social media posting api alternative"],
    heroHeadline: "An Upload-Post alternative with a dashboard for humans too",
    heroSubheadline:
      "Upload-Post is a posting API with a free tier. Social0 also has a free plan with the API, MCP server and CLI, plus a composer and calendar for the people on your team.",
    verdict:
      "Both have a free plan with the REST API and an MCP server. Upload-Post lists more networks (22 on paid plans); Social0 posts to 10 networks and includes TikTok on Free. Stay on Upload-Post if you need Google Business or other networks beyond Social0's ten, or white-label from its $50 plan.",
    checkedOn: "2026-12-19",
    intro:
      "Upload-Post's Free plan is $0 with 2 profiles, 10 uploads a month and no TikTok; Basic is $24/month ($16/month billed yearly) for 5 profiles and unlimited uploads, Professional $50 for 25 profiles with white-label, Advanced $147 for 75 and Business $438 for 225. The REST API, SDKs, n8n and Make integrations, MCP server, scheduling and analytics are on every plan (upload-post.com/pricing, checked 2026-12-19; the page shows both monthly and yearly prices, so confirm in their app). Social0's free plan has 3 accounts and 10 posts with the REST API, hosted MCP server and CLI included; Creator is $29/month for 15 accounts and Agency $59/month for 59 accounts, then $1 each. Upload-Post counts profiles and Social0 counts connected accounts, so compare them against how many brands and channels you actually run.",
    whySwitch: [
      "A free plan that includes TikTok, the API, MCP server and CLI",
      "A composer and calendar for the humans on your team, not only an API",
      "One plan covers the API, MCP server and CLI, so agents and people work from the same accounts",
    ],
    pickThemIf: [
      "You need Google Business or other networks beyond Social0's ten",
      "You want white-label for client-facing use from the $50 Professional plan",
      "You are building a product that posts on behalf of many end users, where profile-based tiers up to 225 fit",
    ],
    sources: [
      { label: "Upload-Post pricing", url: "https://www.upload-post.com/pricing" },
      { label: "Upload-Post CLI docs", url: "https://docs.upload-post.com/guides/cli" },
    ],
    comparisonRows: [
      { feature: "Free plan", social0: "3 accounts, 10 posts, TikTok included, no card", competitor: "2 profiles, 10 uploads/month, no TikTok", source: "https://www.upload-post.com/pricing" },
      { feature: "First paid plan", social0: "Creator $29/mo, 15 accounts", competitor: "Basic $24/mo ($16/mo yearly), 5 profiles", source: "https://www.upload-post.com/pricing" },
      { feature: "REST API", social0: "Every plan", competitor: "Every plan", source: "https://www.upload-post.com/pricing" },
      { feature: "MCP server", social0: "Hosted (OAuth) + npx package, every plan", competitor: "Every plan, including Free", source: "https://www.upload-post.com/pricing" },
      { feature: "CLI", social0: "Yes (npm social0)", competitor: "Yes (@upload-post/cli)", source: "https://docs.upload-post.com/guides/cli" },
      { feature: "Networks", social0: "10: X, LinkedIn, Instagram, TikTok, YouTube, Facebook Pages, Threads, Bluesky, Pinterest, Mastodon", competitor: "22 on paid plans, incl. Google Business", source: "https://www.upload-post.com/pricing" },
      { feature: "White-label", social0: "Not offered", competitor: "From Professional ($50/mo)", source: "https://www.upload-post.com/pricing" },
    ],
    faq: [
      {
        question: "Is there a free alternative to Upload-Post?",
        answer:
          "Social0 has a free plan with the REST API, MCP server and CLI: 3 connected accounts and 10 posts, no card, TikTok included. Upload-Post's free plan has 2 profiles and 10 uploads a month, without TikTok (checked 2026-12-19).",
      },
      {
        question: "When is Upload-Post the better choice?",
        answer:
          "When you need networks Social0 does not post to, such as Google Business, or you resell posting to many end users and want its larger profile tiers and white-label from $50 a month.",
      },
    ],
    relatedFeatureSlugs: ["multi-platform-scheduler", "social-media-calendar"],
  },
  ...CATALOG_ALTERNATIVES,
];

export const ALTERNATIVES: AlternativePage[] = ALL_ALTERNATIVES.filter(
  (page, index) => ALL_ALTERNATIVES.findIndex((other) => other.slug === page.slug) === index,
);

export const ALTERNATIVE_SLUGS = ALTERNATIVES.map((a) => a.slug);

export function getAlternative(slug: string): AlternativePage | undefined {
  return ALTERNATIVES.find((a) => a.slug === slug);
}
