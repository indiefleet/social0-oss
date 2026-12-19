import type { BlogPost } from "../blog-types";

const DR =
  "https://datareportal.com/reports/digital-2026-global-overview-report";
const PEW = "https://www.pewresearch.org/internet/fact-sheet/social-media/";
const SPROUT =
  "https://sproutsocial.com/insights/best-times-to-post-on-social-media/";
const BUFFER = "https://buffer.com/resources/best-time-to-post-social-media/";
const METRICOOL = "https://metricool.com/impact-of-ai-social-media/";
const IG_API =
  "https://developers.facebook.com/docs/instagram-platform/content-publishing/";
const THREADS_API = "https://developers.facebook.com/docs/threads/posts/";
const X_API = "https://docs.x.com/x-api/fundamentals/rate-limits";
const MASTODON_DOCS = "https://docs.joinmastodon.org/user/posting/";
const YT_API = "https://developers.google.com/youtube/v3/determine_quota_cost";

export const socialMediaStatistics: BlogPost = {
  slug: "social-media-statistics",
  category: "Strategy",
  metaTitle: "Social Media Statistics 2026: Usage, Posting Times, API Limits",
  metaDescription:
    "Sourced social media statistics for 2026: global users, US platform use, best posting times, API posting limits, character limits, and AI adoption, plus the Social0 Index.",
  keywords: [
    "social media statistics",
    "social media statistics 2026",
    "social media usage statistics",
    "social media platform limits",
    "best time to post statistics",
    "ai social media statistics",
    "social media api limits",
  ],
  title: "Social media statistics 2026: usage, posting times, API limits and AI",
  excerpt:
    "Every number on this page links to the page it came from, with the year. Headline stats first, then scheduling, platform posting limits, creator and agency AI usage, and the Social0 Index of the limits we enforce across ten networks.",
  datePublished: "2026-12-16",
  dateModified: "2026-12-20",
  readingMinutes: 8,
  body: [
    {
      type: "callout",
      title: "Last updated 20 December 2026",
      text: "Each stat names its source and year and links to the page we read. Where a source page did not state a number, we left it out rather than estimate it. See the methodology at the end.",
    },
    {
      type: "heading",
      text: "Headline social media statistics for 2026",
    },
    {
      type: "list",
      items: [
        `**5.66 billion** social media user identities worldwide, 68.7% of the global population. ([DataReportal and Kepios, 2025](${DR}))`,
        `**6.75** social platforms used per month by the average user. ([GWI Q2 2025, via DataReportal](${DR}))`,
        `**Well over 2.5 hours a day** on social media including video platforms such as YouTube and TikTok. ([DataReportal, 2025](${DR}))`,
        `**84%** of US adults use YouTube, the most used platform. ([Pew Research Center, 2026](${PEW}))`,
        `**70%** of US adults use Facebook and **51%** use Instagram. ([Pew Research Center, 2026](${PEW}))`,
        `**37%** of US adults use TikTok, **31%** LinkedIn and **18%** X. ([Pew Research Center, 2026](${PEW}))`,
        `**Tuesday and Wednesday** are the best days to post across Facebook, Instagram, LinkedIn, Pinterest, TikTok and X. ([Sprout Social, 2026](${SPROUT}))`,
        `**9 a.m. Thursday** is Buffer's best slot for Instagram, Facebook and Threads. ([Buffer, 2026](${BUFFER}))`,
        `**250** published posts per rolling 24 hours is the Threads API cap. ([Meta, 2026](${THREADS_API}))`,
        `**100** API-published posts per 24 hours is the Instagram cap. ([Meta, 2026](${IG_API}))`,
        `**95%** of social media professionals use AI in their work and **74%** use it every day. ([Metricool 2026 AI Report](${METRICOOL}))`,
        `**225.7x** is the gap between the tightest and loosest caption limits across ten networks (280 to 63,206 characters). ([Social0 Index 2026](#the-social0-index-2026))`,
      ],
    },
    {
      type: "heading",
      text: "How many people use social media",
    },
    {
      type: "table",
      caption: "Global reach, from DataReportal's Digital 2026 global overview.",
      columns: ["Statistic", "Figure", "Source"],
      rows: [
        [
          "Social media user identities",
          "5.66 billion (68.7% of population)",
          `[DataReportal and Kepios, 2025](${DR})`,
        ],
        [
          "Internet users",
          "6.04 billion (73.2% penetration)",
          `[DataReportal, 2025](${DR})`,
        ],
        [
          "Platforms used per month",
          "6.75",
          `[GWI Q2 2025, via DataReportal](${DR})`,
        ],
        [
          "Daily time, video platforms included",
          "Well over 2.5 hours",
          `[DataReportal, 2025](${DR})`,
        ],
        [
          "Daily time, networks like Facebook and X",
          "More than 1 hour",
          `[DataReportal, 2025](${DR})`,
        ],
      ],
    },
    {
      type: "paragraph",
      text: "DataReportal notes that a user identity may not be a unique person, so read the 5.66 billion as accounts-in-use, not as people.",
    },
    {
      type: "heading",
      text: "Platform usage among US adults",
    },
    {
      type: "table",
      caption:
        "Share of US adults who say they use each platform. Survey fielded 30 January to 18 June 2026, 5,511 adults, margin of error plus or minus 1.8 points.",
      columns: ["Platform", "US adults", "Source"],
      rows: [
        ["YouTube", "84%", `[Pew Research Center, 2026](${PEW})`],
        ["Facebook", "70%", `[Pew Research Center, 2026](${PEW})`],
        ["Instagram", "51%", `[Pew Research Center, 2026](${PEW})`],
        ["TikTok", "37%", `[Pew Research Center, 2026](${PEW})`],
        ["WhatsApp", "33%", `[Pew Research Center, 2026](${PEW})`],
        ["LinkedIn", "31%", `[Pew Research Center, 2026](${PEW})`],
        ["Snapchat", "26%", `[Pew Research Center, 2026](${PEW})`],
        ["Reddit", "25%", `[Pew Research Center, 2026](${PEW})`],
        ["X", "18%", `[Pew Research Center, 2026](${PEW})`],
        ["Threads", "8% (2025 survey)", `[Pew Research Center, 2025](${PEW})`],
        ["Bluesky", "4% (2025 survey)", `[Pew Research Center, 2025](${PEW})`],
      ],
    },
    {
      type: "heading",
      text: "Scheduling and best times to post",
    },
    {
      type: "list",
      items: [
        `**Nearly 2 billion engagements** across about 307,000 profiles were analysed for the Sprout study. ([Sprout Social, 2026](${SPROUT}))`,
        `**Weekends and early mornings** are the weakest windows on every network Sprout tested. ([Sprout Social, 2026](${SPROUT}))`,
        `**Tuesday to Thursday, 11 a.m. to 5 p.m.** is LinkedIn's best window. ([Sprout Social, 2026](${SPROUT}))`,
        `**Tuesday to Friday, 2 to 6 p.m.** is TikTok's best window. ([Sprout Social, 2026](${SPROUT}))`,
        `**Tuesday to Thursday, 12 to 6 p.m.** is X's best window. ([Sprout Social, 2026](${SPROUT}))`,
        `**Over 52 million posts** were analysed for Buffer's engagement report. ([Buffer, 2026](${BUFFER}))`,
        `**Friday 4 p.m.** is Buffer's best slot for YouTube Shorts. ([Buffer, 2026](${BUFFER}))`,
        `**Tuesday 9 a.m.** is Buffer's best slot for X. ([Buffer, 2026](${BUFFER}))`,
      ],
    },
    {
      type: "table",
      caption:
        "The two big studies disagree on exact hours, which is why you should test your own audience. Sprout uses each user's local time.",
      columns: ["Platform", "Sprout Social 2026", "Buffer 2026"],
      rows: [
        ["Instagram", "Tue 1 to 7 p.m.; Wed 12 to 9 p.m.", "Thursday 9 a.m."],
        ["Facebook", "Tue and Wed 12 to 8 p.m.", "Thursday 9 a.m."],
        ["LinkedIn", "Tue to Thu 11 a.m. to 5 p.m.", "Wed 4 p.m.; Fri 4 p.m."],
        ["TikTok", "Tue to Fri 2 to 6 p.m.", "Sunday 9 a.m."],
        ["X", "Tue to Thu 12 to 6 p.m.", "Tuesday 9 a.m."],
      ],
    },
    {
      type: "paragraph",
      text:
        "Sources: [Sprout Social, 2026](" +
        SPROUT +
        ") and [Buffer, 2026](" +
        BUFFER +
        "). For how to turn this into a plan, read [the best time to post guide](/blog/best-time-to-post-on-social-media).",
    },
    {
      type: "heading",
      text: "Platform API limits and posting rules",
    },
    {
      type: "table",
      caption:
        "Limits that decide how much a scheduler or AI agent can publish through official APIs.",
      columns: ["Platform", "Limit", "Source"],
      rows: [
        [
          "Instagram",
          "100 API-published posts per 24-hour moving period; carousels count as one post; up to 20 items per carousel",
          `[Meta, 2026](${IG_API})`,
        ],
        [
          "Threads",
          "250 published posts per rolling 24 hours; 500 characters; 5 unique links per post; 20 carousel items; video up to 300 seconds and 1 GB",
          `[Meta, 2026](${THREADS_API})`,
        ],
        [
          "X API",
          "Create post: 100 requests per 15 minutes per user, 10,000 per 24 hours per app",
          `[X, 2026](${X_API})`,
        ],
        [
          "YouTube Data API",
          "10,000 quota units per day by default",
          `[Google, 2026](${YT_API})`,
        ],
      ],
    },
    {
      type: "paragraph",
      text: "Meta's Instagram page also states a 50-post figure in its carousel section, so confirm the live number with `GET /<IG_ID>/content_publishing_limit` before you rely on either. More in [the Instagram API rate limits guide](/blog/instagram-api-rate-limits).",
    },
    {
      type: "heading",
      text: "Character and media limits per platform",
    },
    {
      type: "paragraph",
      text: "These come from the limits Social0's composer enforces before a post goes out. Full detail, including how each network counts links and emoji, is in [the character limits guide](/blog/social-media-character-limits) and [the video specs guide](/blog/social-media-video-specs).",
    },
    {
      type: "table",
      caption: "Source: Social0 composer platform limits, December 2026.",
      columns: ["Platform", "Caption limit (characters)", "Max video length"],
      rows: [
        ["X", "280 (25,000 with Premium)", "2 min 20 s (10 min with Premium)"],
        ["Bluesky", "300", "3 min"],
        ["Threads", "500", "5 min"],
        ["Pinterest", "500", "15 min"],
        ["Mastodon", "500 (server default)", "No set cap (99 MB file limit)"],
        ["Instagram", "2,200", "20 min"],
        ["LinkedIn", "3,000", "10 min"],
        ["TikTok", "4,000 (photo posts)", "10 min"],
        ["YouTube", "5,000", "5 min"],
        ["Facebook", "63,206", "10 min"],
      ],
    },
    {
      type: "paragraph",
      text:
        "Mastodon's 500 characters is the default in [Mastodon's posting docs](" +
        MASTODON_DOCS +
        "), read on 20 December 2026. Each server can set its own limit, and Social0 uses the limit of the server you connect. The docs state a 99 MB video file limit and no video length cap.",
    },
    {
      type: "heading",
      text: "The Social0 Index 2026",
    },
    {
      type: "paragraph",
      text: "This is the one set of numbers on the page you will not find elsewhere. It is computed from the limits table above, which is the exact configuration Social0 uses to block or warn on a post. It is a measure of how fragmented publishing rules are, not of user behaviour.",
    },
    {
      type: "table",
      caption:
        "Social0 Index 2026. Source: Social0 platform limits, December 2026.",
      columns: ["Measure", "Value", "How it is computed"],
      rows: [
        ["Networks covered", "10", "Count of platforms in the composer config"],
        [
          "Caption ceiling spread",
          "225.7x",
          "63,206 (Facebook) divided by 280 (X, free)",
        ],
        [
          "Networks capped at 500 characters or fewer",
          "5 of 10",
          "X, Bluesky, Threads, Pinterest, Mastodon",
        ],
        [
          "Median caption limit",
          "1,350 characters",
          "Average of the 5th and 6th of the ten limits (500 and 2,200)",
        ],
        [
          "Longest video ceiling versus shortest",
          "8.6x",
          "20 min (Instagram) divided by 2 min 20 s (X, free); Mastodon has no set duration cap, so it is left out",
        ],
        [
          "Networks capped at 5 minutes of video or less",
          "4 of 10",
          "X, Bluesky, Threads, YouTube (Mastodon states no cap)",
        ],
      ],
    },
    {
      type: "paragraph",
      text: "In practice: a single caption has to be 280 characters or fewer to publish unchanged to all ten networks. Anything longer needs per-network text, which is the trade-off covered in [cross-posting vs repurposing](/blog/cross-posting-vs-repurposing).",
    },
    {
      type: "heading",
      text: "Creators, agencies and AI adoption",
    },
    {
      type: "table",
      caption:
        "Metricool 2026 AI Report, more than 700 social media professionals.",
      columns: ["Statistic", "2026", "Source"],
      rows: [
        ["Use AI in their work", "95%", `[Metricool, 2026](${METRICOOL})`],
        ["Use AI every day", "74%", `[Metricool, 2026](${METRICOOL})`],
        [
          "Agency employees using AI daily",
          "88%",
          `[Metricool, 2026](${METRICOOL})`,
        ],
        ["Use AI to write posts", "86%", `[Metricool, 2026](${METRICOOL})`],
        [
          "Use AI to automate repetitive tasks",
          "43% (20% in 2025)",
          `[Metricool, 2026](${METRICOOL})`,
        ],
        [
          "Work under a clear written AI policy",
          "16%",
          `[Metricool, 2026](${METRICOOL})`,
        ],
        [
          "Publish AI output nearly as-is",
          "17%",
          `[Metricool, 2026](${METRICOOL})`,
        ],
      ],
    },
    {
      type: "heading",
      text: "AI agents posting to social media",
    },
    {
      type: "paragraph",
      text:
        "No public survey we could verify counts AI agents publishing posts. The nearest measure is automation: 43% of professionals now use AI for repetitive tasks, more than double the 2025 figure ([Metricool, 2026](" +
        METRICOOL +
        ")). The limits in the API table are what an agent hits first. To connect one, see [posting with AI agents](/blog/post-to-social-media-with-ai-agents) and [the MCP server](/mcp).",
    },
    {
      type: "heading",
      text: "Methodology and sources",
    },
    {
      type: "list",
      items: [
        "Every third-party figure was read on the linked source page on 16 December 2026 (Mastodon on 20 December 2026). Years in brackets are the survey or publication year the source states.",
        "Primary sources are used where they exist: platform developer documentation for limits, Pew Research Center for US usage, DataReportal for global reach.",
        "Sprout Social and Buffer measure engagement differently and in different time zone conventions, so their hours are shown side by side, not merged.",
        "The Social0 Index uses only Social0's own configured platform limits, no user data. Platform limits change without notice; treat a live API error as the truth.",
        "Figures a source did not state (for example Pinterest and LinkedIn API quotas, and 2026 Threads and Bluesky usage from Pew) are not included.",
      ],
    },
  ],
  faq: [
    {
      question: "How many people use social media in 2026?",
      answer:
        "DataReportal and Kepios count 5.66 billion social media user identities, 68.7% of the world's population, in their Digital 2026 global overview. A user identity may not be a unique person.",
    },
    {
      question: "What is the most used social platform in the US?",
      answer:
        "YouTube. Pew Research Center's 2026 survey found 84% of US adults use it, ahead of Facebook at 70% and Instagram at 51%.",
    },
    {
      question: "What is the best day to post on social media?",
      answer:
        "Sprout Social's 2026 analysis of nearly 2 billion engagements found Tuesday and Wednesday strongest overall, with weekends the weakest. Buffer's 2026 data points to Thursday 9 a.m. for Instagram, Facebook and Threads.",
    },
    {
      question:
        "How many posts can you publish through the Instagram API per day?",
      answer:
        "Meta documents 100 API-published posts per account in a 24-hour moving period, with a carousel counting as one post. Check the live number with the content_publishing_limit endpoint.",
    },
    {
      question: "What is the Social0 Index?",
      answer:
        "A set of figures computed from the platform limits Social0 enforces across ten networks, such as the 225.7x gap between the tightest caption limit (280) and the loosest (63,206).",
    },
  ],
  relatedPaths: [
    { href: "/mcp", label: "MCP server for AI agents" },
    { href: "/developers", label: "API, CLI and MCP" },
    { href: "/features/social-media-calendar", label: "Content calendar" },
  ],
  relatedSlugs: [
    "best-time-to-post-on-social-media",
    "social-media-character-limits",
    "instagram-api-rate-limits",
  ],
};
