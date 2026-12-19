import type { AlternativePage } from "./alternative-page-types";

type CompetitorDef = {
  slug: string;
  name: string;
};

const SOCIAL0_PLATFORMS =
  "X, LinkedIn, Instagram, TikTok, YouTube, Facebook, Threads, Bluesky, Pinterest, and Mastodon";

const CORE_WHY = [
  "One composer for text, images, video, threads, and carousels",
  `Publish to ${SOCIAL0_PLATFORMS}`,
  "Parallel publishing - every selected account at once",
  "Per-platform captions when you need a different hook",
  "MCP, REST API, and CLI for AI agents and automation",
];

function comparisonFor(name: string) {
  const see = `See ${name}'s site`;
  return [
    { feature: "Free plan", social0: "3 accounts, 10 posts, no card", competitor: see },
    { feature: "Paid pricing", social0: "Creator $29/mo for 15 accounts; Agency $59/mo for 59, then $1 each", competitor: see },
    { feature: "Networks", social0: "10, including Bluesky, Threads and Mastodon", competitor: see },
    { feature: "REST API, MCP server and CLI", social0: "Every plan, including Free", competitor: see },
  ];
}

function faqFor(name: string) {
  return [
    {
      question: `Is Social0 a good ${name} alternative?`,
      answer: `If you need reliable multi-platform scheduling with one composer, parallel publishing, and optional MCP/API automation, Social0 is a strong ${name} alternative - especially when ${name}'s pricing or workflow does not match how you actually post.`,
    },
    {
      question: `Can I migrate from ${name} to Social0?`,
      answer: `Export or copy your content from ${name}, connect accounts in Social0, and recreate drafts or scheduled posts. There is no automatic importer yet - recreate drafts or scheduled posts in the Social0 composer.`,
    },
    {
      question: `Does Social0 support the same platforms as ${name}?`,
      answer: `Social0 supports ${SOCIAL0_PLATFORMS}. Compare your current ${name} channels against that list before switching.`,
    },
  ];
}

export function buildAlternativePage(def: CompetitorDef): AlternativePage {
  const { slug, name } = def;

  return {
    slug,
    competitorName: name,
    metaTitle: `${name} Alternative - Social0 | Multi-Platform Scheduler`,
    metaDescription: `Looking for a ${name} alternative? Social0 lets you compose once and publish to ${SOCIAL0_PLATFORMS} - with MCP, API, and CLI for AI agents. Start free.`,
    keywords: [
      `${name.toLowerCase()} alternative`,
      `${name.toLowerCase()} vs social0`,
      "social media scheduler",
      `${name.toLowerCase()} replacement`,
    ],
    heroHeadline: `The ${name} alternative for multi-platform scheduling`,
    heroSubheadline: `Compose once and publish to ten networks from one dashboard. Free plan, then $29/month for 15 accounts.`,
    intro: `Looking for a ${name} alternative? Social0 focuses on the publish path: one composer, parallel publishing, drafts, calendar and scheduling. Creator is $29/month for 15 accounts and Agency $59/month for 59 accounts plus $1 per extra, with the REST API, MCP server and CLI on every plan. We haven't verified ${name}'s current plans, so check its own site for pricing and features before you compare.`,
    whySwitch: CORE_WHY,
    comparisonRows: comparisonFor(name),
    faq: faqFor(name),
    relatedFeatureSlugs: [
      "multi-platform-scheduler",
      "social-media-calendar",
      "threads-scheduler",
    ],
  };
}

/** Competitor list sourced from industry sitemap / SEO research. */
export const COMPETITOR_CATALOG: CompetitorDef[] = [
  {
    slug: "agorapulse",
    name: "Agorapulse",
  },
  {
    slug: "coschedule",
    name: "CoSchedule",
  },
  {
    slug: "eclincher",
    name: "eClincher",
  },
  {
    slug: "heyorca",
    name: "HeyOrca",
  },
  {
    slug: "hopper-hq",
    name: "Hopper HQ",
  },
  {
    slug: "iconosquare",
    name: "Iconosquare",
  },
  {
    slug: "kontentino",
    name: "Kontentino",
  },
  {
    slug: "loomly",
    name: "Loomly",
  },
  {
    slug: "meetedgar",
    name: "MeetEdgar",
  },
  {
    slug: "napoleoncat",
    name: "NapoleonCat",
  },
  {
    slug: "pallyy",
    name: "Pallyy",
  },
  {
    slug: "planable",
    name: "Planable",
  },
  {
    slug: "planoly",
    name: "Planoly",
  },
  {
    slug: "postbridge",
    name: "Post Bridge",
  },
  {
    slug: "postiz",
    name: "Postiz",
  },
  {
    slug: "post-planner",
    name: "Post Planner",
  },
  {
    slug: "recurpost",
    name: "RecurPost",
  },
  {
    slug: "sendible",
    name: "Sendible",
  },
  {
    slug: "sked-social",
    name: "Sked Social",
  },
  {
    slug: "socialbee",
    name: "SocialBee",
  },
  {
    slug: "socialpilot",
    name: "SocialPilot",
  },
  {
    slug: "sprinklr",
    name: "Sprinklr",
  },
  {
    slug: "statusbrew",
    name: "Statusbrew",
  },
  {
    slug: "tailwind",
    name: "Tailwind",
  },
  {
    slug: "vista-social",
    name: "Vista Social",
  },
  {
    slug: "zoho-social",
    name: "Zoho Social",
  },
  {
    slug: "ayrshare",
    name: "Ayrshare",
  },
  {
    slug: "bardeen",
    name: "Bardeen",
  },
  {
    slug: "blotato",
    name: "Blotato",
  },
  {
    slug: "brandwatch",
    name: "Brandwatch",
  },
  {
    slug: "contentstudio",
    name: "ContentStudio",
  },
  {
    slug: "creasquare",
    name: "Creasquare",
  },
  {
    slug: "dlvr-it",
    name: "dlvr.it",
  },
  {
    slug: "fedica",
    name: "Fedica",
  },
  {
    slug: "feedhive",
    name: "FeedHive",
  },
  {
    slug: "followr",
    name: "Followr",
  },
  {
    slug: "hookle",
    name: "Hookle",
  },
  {
    slug: "missinglettr",
    name: "Missinglettr",
  },
  {
    slug: "mixpost",
    name: "Mixpost",
  },
  {
    slug: "nuelink",
    name: "Nuelink",
  },
  {
    slug: "oktopost",
    name: "Oktopost",
  },
  {
    slug: "oneup",
    name: "OneUp",
  },
  {
    slug: "planly",
    name: "Planly",
  },
  {
    slug: "postcron",
    name: "Postcron",
  },
  {
    slug: "postflow",
    name: "PostFlow",
  },
  {
    slug: "postsyncer",
    name: "PostSyncer",
  },
  {
    slug: "promorepublic",
    name: "PromoRepublic",
  },
  {
    slug: "radaar",
    name: "Radaar",
  },
  {
    slug: "semrush",
    name: "Semrush",
  },
  {
    slug: "social-champ",
    name: "Social Champ",
  },
  {
    slug: "sociality",
    name: "Sociality.io",
  },
  {
    slug: "socialkiwi",
    name: "SocialKiwi",
  },
  {
    slug: "socialpika",
    name: "SocialPika",
  },
  {
    slug: "storefries",
    name: "Storefries",
  },
  {
    slug: "taplio",
    name: "Taplio",
  },
  {
    slug: "the-social-poster",
    name: "The Social Poster",
  },
  {
    slug: "tweet-hunter",
    name: "Tweet Hunter",
  },
  {
    slug: "typefully",
    name: "Typefully",
  },
  {
    slug: "unboxsocial",
    name: "Unbox Social",
  },
  {
    slug: "upload-post",
    name: "Upload-Post",
  },
];

export const CATALOG_ALTERNATIVES: AlternativePage[] =
  COMPETITOR_CATALOG.map(buildAlternativePage);
