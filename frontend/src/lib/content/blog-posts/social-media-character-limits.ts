import type { BlogPost } from "../blog-types";

export const socialMediaCharacterLimits: BlogPost = {
  slug: "social-media-character-limits",
  category: "Platform specs",
  metaTitle: "Social Media Character Limits 2026: X 280, Instagram 2,200",
  metaDescription:
    "2026 character limits for X, Instagram, TikTok, LinkedIn, Facebook, Threads, Bluesky, Mastodon, Pinterest and YouTube, plus how each network counts links and emoji.",
  keywords: [
    "social media character limits",
    "social media caption length",
    "x character limit",
    "linkedin character limit",
    "instagram caption limit",
    "threads character limit",
    "bluesky character limit",
    "tiktok caption limit",
    "tiktok character limit",
    "real time social media character limits",
  ],
  title: "Social media character limits 2026: X 280, Instagram 2,200, LinkedIn 3,000 and 7 more",
  excerpt:
    "X allows 280 characters, Instagram 2,200, LinkedIn 3,000 and Bluesky 300. Here is the full 2026 table for all ten networks, how each one counts a character, and how to write one caption that fits them all.",
  datePublished: "2026-08-05",
  dateModified: "2026-12-12",
  readingMinutes: 9,
  body: [
    {
      type: "paragraph",
      text: "**Quick answer:** social media character limits in 2026 are X 280 characters (25,000 with Premium), Bluesky 300, Threads 500, Pinterest 500, Instagram 2,200, LinkedIn 3,000, TikTok 2,200 for video captions sent through its API (4,000 for photo descriptions), YouTube 5,000, Facebook 63,206. The full table and the counting rules are below.",
    },
    {
      type: "callout",
      title: "Last checked 12 December 2026",
      text: "This table was checked on 12 December 2026 against the limits Social0's composer enforces when it publishes. Networks change limits without much notice, so if a publish fails with a length error, trust the error over this page.",
    },
    {
      type: "paragraph",
      text: "Every cross-posting workflow eventually hits the same wall: you write one good caption, send it to five networks, and two of them truncate it. The fix is not writing shorter — it is knowing exactly where each ceiling sits, and which ceiling binds first.",
    },
    {
      type: "callout",
      title: "Check a caption live",
      text: "Paste your text into a free counter that counts the way each network does (X's 23-character links, emoji, Premium's 25,000) and shows where \"more\" cuts it: [X](/free-tools/post-preview/x), [LinkedIn](/free-tools/post-preview/linkedin), [Instagram](/free-tools/post-preview/instagram), [TikTok](/free-tools/post-preview/tiktok), [Threads](/free-tools/post-preview/threads), [Bluesky](/free-tools/post-preview/bluesky).",
    },
    {
      type: "paragraph",
      text: "The table below is the set of limits **Social0 enforces in its own composer** before a post is allowed out. They are the practical ceilings for API publishing, which is not always the same as what the native app will let you paste in.",
    },
    {
      type: "heading",
      text: "The 2026 character limit table",
    },
    {
      type: "table",
      caption:
        "Caption ceilings enforced at publish time. Where a network exposes several fields, the binding one is noted.",
      columns: ["Platform", "Character limit", "Notes"],
      rows: [
        [
          "X (Twitter)",
          "280 — 25,000 with Premium",
          "The Premium ceiling only applies once the connected account is actually verified.",
        ],
        [
          "Bluesky",
          "300",
          "Graphemes, not bytes. Links count in full — there is no shortener.",
        ],
        ["Threads", "500", "Per post. A thread multiplies the budget."],
        [
          "Pinterest",
          "500",
          "Pin description. The title field is separate and much shorter.",
        ],
        [
          "Instagram",
          "2,200",
          "Caption including hashtags, and no more than 5 hashtags. Roughly 125 characters show before “more”.",
        ],
        [
          "LinkedIn",
          "3,000",
          "Around 140–210 characters show before “see more”, depending on surface.",
        ],
        [
          "TikTok",
          "4,000 photo description / 2,200 video caption",
          "Video captions go to 4,000 in the TikTok app, but posts sent through TikTok's API (what schedulers use) cap at 2,200. Photo titles cap at 90.",
        ],
        ["YouTube", "5,000", "Video description. Titles cap at 100."],
        [
          "Facebook",
          "63,206",
          "Effectively unlimited. Reach falls off long before the limit does.",
        ],
      ],
    },
    {
      type: "callout",
      title: "The number that actually matters",
      text: "If you publish the same caption to X and Bluesky, your real budget is **280 characters**, not 300 — the most restrictive network in the selection sets the ceiling for the whole post. Social0 shows that number live in the composer as you pick accounts.",
    },
    {
      type: "heading",
      text: "What counts as one character",
    },
    {
      type: "paragraph",
      text: "This is where identical text passes on one network and fails on another. The limits above are not measured the same way.",
    },
    {
      type: "subheading",
      text: "Links",
    },
    {
      type: "paragraph",
      text: "X runs every URL through its `t.co` shortener and charges a flat 23 characters no matter how long the real link is. Bluesky, Threads, and Mastodon do not shorten at all — a 90-character UTM-tagged URL costs you 90 of your 300. If you are writing one caption for both, budget for the honest length and let X give you the slack back.",
    },
    {
      type: "subheading",
      text: "Emoji and non-Latin scripts",
    },
    {
      type: "paragraph",
      text: "A single emoji is rarely a single character. Skin-tone and family emoji are built from several code points joined by zero-width joiners, so one 👨‍👩‍👧‍👦 can cost seven or more against a byte- or code-point-based counter. Networks that count **graphemes** (what a human sees as one symbol) charge you 1. Networks that count UTF-16 code units charge you more.",
    },
    {
      type: "paragraph",
      text: "The same split hits CJK text, Devanagari, and Arabic. If your audience writes in any of these, test against the real counter rather than a word processor's.",
    },
    {
      type: "subheading",
      text: "Hashtags and mentions",
    },
    {
      type: "paragraph",
      text: "They are ordinary characters everywhere, and they count against the caption limit. The bigger change is that **Instagram now caps posts and Reels at five hashtags**, down from thirty — announced in December 2025 and enforced at publish time, whether the tags sit in the caption or a first comment. The old thirty-tag dump is no longer a strategy you can execute even if you want to.",
    },
    {
      type: "heading",
      text: "Truncation points matter more than limits",
    },
    {
      type: "paragraph",
      text: "Almost nobody writes to the ceiling. The number that changes performance is the **fold** — the point where the feed cuts your caption and adds a “more” link. Past the fold, your copy is behind a tap.",
    },
    {
      type: "table",
      caption: "Approximate visible characters before the feed truncates.",
      columns: ["Platform", "Visible before the fold", "Practical implication"],
      rows: [
        [
          "Instagram",
          "~125",
          "Put the hook and any CTA in the first sentence; hashtags last.",
        ],
        [
          "LinkedIn",
          "~140–210",
          "The first two lines decide whether the post gets expanded at all.",
        ],
        [
          "Facebook",
          "~250–280",
          "Longer than most people assume, but the first line still carries it.",
        ],
        [
          "TikTok / Instagram Reels",
          "~70–100",
          "Overlaid on video and competing with UI. Keep it very short.",
        ],
        [
          "X",
          "Full post to 280",
          "Nothing folds under the standard limit; long Premium posts do.",
        ],
      ],
    },
    {
      type: "callout",
      title: "Rule of thumb",
      text: "Write the first 125 characters as if they are the entire post. Everything after that is for the readers you already convinced.",
    },
    {
      type: "heading",
      text: "Writing one caption for ten networks",
    },
    {
      type: "paragraph",
      text: "There are three workable strategies, in increasing order of effort and payoff.",
    },
    {
      type: "list",
      ordered: true,
      items: [
        "**Write to the floor.** Draft at the most restrictive limit in your selection — usually X's 280 or Bluesky's 300 — and ship the same text everywhere. Fast, safe, and leaves LinkedIn's 3,000 characters unused.",
        "**Write long, override short.** Draft the full LinkedIn-length version, then override the caption just for the short-form networks. This is what per-platform captions exist for.",
        "**Write a thread.** On X, Threads, and Bluesky a multi-post thread turns a hard ceiling into a soft one. One idea per post, and the first post still has to earn the tap.",
      ],
    },
    {
      type: "paragraph",
      text: "Social0 supports all three: one base caption, per-account overrides where a network needs different copy, and native thread composition for X, Threads, and Bluesky. The composer shows the binding limit for the accounts you have selected and blocks the publish rather than letting a network silently truncate you.",
    },
    {
      type: "cta",
      text: "Write one caption, see the binding limit as you pick accounts, and schedule to all ten networks. Free for 3 accounts; Creator is $29/mo.",
      href: "/pricing",
      label: "Start free with Social0",
    },
    {
      type: "heading",
      text: "Limits that are not character counts",
    },
    {
      type: "paragraph",
      text: "Captions are the limit people remember. These are the ones that actually break a publish:",
    },
    {
      type: "list",
      items: [
        "**Media counts.** Instagram carousels cap at 20 items; X allows 4 images per post; Bluesky allows 4.",
        "**Hashtag counts.** Instagram caps at 5 per post or Reel since December 2025. Others have no hard cap but heavily discount them.",
        "**Alt text.** X and Bluesky cap alt text around 1,000 and 2,000 characters respectively — generous, but it is a separate field with its own ceiling.",
        "**Video duration and file size.** The most common cause of a failed cross-post, and a much bigger spread than captions. We broke these out in [the video specs guide](/blog/social-media-video-specs).",
      ],
    },
    {
      type: "heading",
      text: "Keeping this table current",
    },
    {
      type: "paragraph",
      text: "These numbers move. X's Premium ceiling, Bluesky's video length, and Instagram's API duration cap have all changed in the last two years. If you are building against them programmatically, read them from one constant in your own codebase rather than sprinkling magic numbers through your publisher — and re-check them when a publish starts failing with a validation error you have not seen before.",
    },
    {
      type: "paragraph",
      text: "If you would rather not track them at all, that is precisely the job a scheduler should be doing for you.",
    },
  ],
  faq: [
    {
      question: "What is the TikTok caption character limit?",
      answer:
        "Video captions sent through TikTok's API, which is what schedulers use, are capped at 2,200 characters. Photo descriptions allow 4,000 and photo titles 90. The TikTok app itself lets you type up to 4,000 into a video caption.",
    },
    {
      question: "What is the Instagram caption character limit?",
      answer:
        "2,200 characters, including hashtags, and no more than 5 hashtags since December 2025. Only roughly the first 125 characters show before the “more” link, so lead with the hook.",
    },
    {
      question: "What is the character limit on X in 2026?",
      answer:
        "280 characters for standard accounts and up to 25,000 for verified Premium accounts. Links always count as 23 characters regardless of their real length, because X rewrites them through its t.co shortener.",
    },
    {
      question: "Which social platform has the shortest character limit?",
      answer:
        "X at 280 characters for non-Premium accounts. Bluesky is next at 300. If you cross-post to either, they set the effective ceiling for the whole post.",
    },
    {
      question: "Do hashtags count toward the character limit?",
      answer:
        "Yes, on every platform. Instagram's 2,200-character limit includes the hashtag block, and since December 2025 Instagram separately caps posts and Reels at five hashtags, down from thirty.",
    },
    {
      question: "How many characters show before Instagram truncates a caption?",
      answer:
        "Roughly 125 characters before the “more” link appears, though it varies with the surface and the account name length. Put your hook and call to action in the first sentence.",
    },
    {
      question: "Can I write one caption for all platforms?",
      answer:
        "Yes, if you write to the most restrictive limit in your selection. The better approach is one base caption plus per-platform overrides where a network needs shorter copy or different hashtags, which is how Social0's composer works.",
    },
  ],
  relatedPaths: [
    { href: "/features", label: "Platform schedulers" },
    { href: "/features/twitter-scheduler", label: "X (Twitter) scheduler" },
    { href: "/features/linkedin-scheduler", label: "LinkedIn scheduler" },
  ],
  relatedSlugs: [
    "social-media-video-specs",
    "social-media-image-sizes",
    "cross-posting-vs-repurposing",
    "how-to-schedule-x-posts",
    "how-to-schedule-instagram-posts",
  ],
};
