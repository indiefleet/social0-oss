/**
 * Setup pages for AI coding agents and assistants: /claude-code, /cursor,
 * /chatgpt, /codex, /gemini, /claude, /grok, /hermes, /openclaw. One source for the SPA page, the crawler HTML
 * (scripts/crawler-entry.ts), route meta and the sitemap
 * (scripts/generate-sitemap.mjs reads slug / metaTitle / metaDescription by
 * regex, so keep that field order and the description on its own line).
 *
 * Only claim what works: the commands below were checked against `claude mcp
 * add --help`, `codex mcp add` (which writes the config shown) and the hosted
 * server's OAuth discovery. Text uses the same inline subset as blog posts:
 * **bold**, `code`, [label](href).
 */

export type SetupBlock = { label: string; note?: string; language: string; code: string };

export type AgentSetup = {
  slug: string;
  name: string;
  metaTitle: string;
  metaDescription: string;
  keywords: string[];
  heroHeadline: string;
  heroSubheadline: string;
  blocks: SetupBlock[];
  steps: string[];
  prompts: { prompt: string; result: string }[];
  auth: string;
  /** Honest limits specific to this client. */
  limits: string[];
  faq: { question: string; answer: string }[];
  related: { href: string; label: string }[];
};

export const HOSTED_MCP = "https://mcp.social0.app/mcp";

/** Same on every page: what the free plan includes (src/lib/plans.ts, api-rate-limits.ts). */
export const FREE_PLAN_FACTS = [
  ["Price", "$0, no credit card"],
  ["Connected accounts", "3"],
  ["Posts", "10 lifetime posts"],
  ["API, MCP and CLI", "Included on Free"],
  ["API requests", "60 per hour (Creator 1,000, Agency 5,000)"],
  ["Networks", "X, LinkedIn, Instagram, TikTok, YouTube, Facebook Pages, Threads, Bluesky, Mastodon, Pinterest"],
] as const;

export const PAID_PLAN_LINE =
  "Creator is $29/month for 15 accounts and unlimited posts. Agency is $59/month for 59 accounts, then $1/month per extra account.";

const COMMON_LIMIT =
  "Social accounts are connected by a human in the Social0 dashboard (OAuth with each network). The agent can post to connected accounts but cannot connect them for you.";

export const AGENT_SETUPS: AgentSetup[] = [
  {
    slug: "claude-code",
    name: "Claude Code",
    metaTitle: "Post to Social Media from Claude Code: MCP & CLI Setup | Social0",
    metaDescription:
      "Add Social0 to Claude Code with one claude mcp add command, or use the CLI. Schedule posts to X, LinkedIn, Threads and 6 more from your terminal. Free plan.",
    keywords: [
      "claude code social media",
      "claude mcp add social media",
      "claude code mcp scheduler",
      "post to twitter from claude code",
      "social media MCP server claude code",
    ],
    heroHeadline: "Post from Claude Code: one command, ten networks",
    heroSubheadline:
      "Add the Social0 MCP server with a single `claude mcp add` line, or let Claude Code run the `social0` CLI. It reads your git log and changelog, you approve the text, Social0 schedules it.",
    blocks: [
      {
        label: "Option A: MCP (one line, browser sign-in)",
        note: "Add `--scope user` to make it available in every project.",
        language: "bash",
        code: `claude mcp add --transport http social0 ${HOSTED_MCP}`,
      },
      {
        label: "Then sign in inside Claude Code",
        note: "Run `/mcp`, pick social0, choose Authenticate and approve in the browser. No API key goes in a config file.",
        language: "text",
        code: "/mcp",
      },
      {
        label: "Option B: CLI (Claude Code runs it in its shell)",
        note: "Create an API key under Dashboard, API keys, then paste it when `social0 login` asks. It is stored in your OS keychain.",
        language: "bash",
        code: "npm install -g social0\nsocial0 login\nsocial0 accounts",
      },
      {
        label: "Option C: local MCP with an API key",
        note: "Use this if you want the MCP tools to read local files (screenshots, videos) by path.",
        language: "bash",
        code: "claude mcp add --transport stdio social0 --env SOCIAL0_API_KEY=sk_live_your_key -- npx -y @social0/mcp",
      },
      {
        label: "Check it worked",
        language: "bash",
        code: "claude mcp list",
      },
    ],
    steps: [
      "Connect your social accounts in the [Social0 dashboard](/dashboard/connections). This is the one step that needs a human.",
      `Run the \`claude mcp add\` line above (or install the CLI), then \`/mcp\` and approve Social0 in your browser.`,
      "Ask: \"Show my connected Social0 accounts.\" If your accounts come back, you are done.",
    ],
    prompts: [
      {
        prompt:
          "Read the commits since the last tag and write a 4-post X thread about what changed for users. Show me the text, then schedule it for tomorrow 9am.",
        result:
          "Claude Code runs git log, drafts the thread and waits for your OK. After you approve it calls schedule_content with your X account and the time converted to UTC, then returns a tracking id.",
      },
      {
        prompt:
          "Turn the newest CHANGELOG.md entry into a LinkedIn post and a shorter X post. LinkedIn Tuesday 10am, X Tuesday 4pm.",
        result:
          "Two scheduled posts, one per network, each with its own time. Both show up in the Social0 calendar where you can edit or cancel them.",
      },
      {
        prompt:
          "Upload docs/settings.png and draft a Threads and Bluesky post announcing the new settings page. Show me before scheduling.",
        result:
          "With the CLI or the local MCP option, Claude Code uploads the file from disk and attaches it. With the hosted MCP it needs a public URL or base64 data instead of a local path.",
      },
      {
        prompt: "Which of my posts from the last week failed, and why?",
        result:
          "Claude Code lists recent posts and checks per-network status with get_publish_status, then tells you which network failed and the error Social0 recorded.",
      },
    ],
    auth: "Hosted MCP uses OAuth: approving Social0 in the browser creates a dedicated connector API key that you can revoke any time under Dashboard, API keys. The CLI and local MCP use an `sk_live_` API key you create yourself. Claude Code never sees your social network passwords.",
    limits: [
      COMMON_LIMIT,
      "Posting is public. Tell Claude Code to show the exact text and target accounts first, and to schedule instead of publishing immediately (the snippet below makes that a standing rule).",
      "The hosted MCP cannot read local file paths. Use the CLI or the local MCP option for files on disk.",
    ],
    faq: [
      {
        question: "How do I add Social0 to Claude Code?",
        answer:
          "Run `claude mcp add --transport http social0 https://mcp.social0.app/mcp`, then run `/mcp` inside Claude Code and approve Social0 in your browser. To use the terminal CLI instead, run `npm install -g social0` and `social0 login`.",
      },
      {
        question: "Should Claude Code use the CLI or MCP?",
        answer:
          "Claude Code has a shell, so the CLI is the simplest and also uploads local files. MCP gives it structured tools with no global install and a browser sign-in instead of a pasted key. Both call the same Social0 publishing pipeline.",
      },
      {
        question: "Can Claude Code schedule posts, not just publish?",
        answer:
          "Yes. Ask for a date and time, for example \"schedule this for tomorrow 9am on LinkedIn and X\". It calls schedule_post or schedule_content and Social0 publishes at that time.",
      },
      {
        question: "Is the free plan enough to try this?",
        answer:
          "Yes. Free includes the API, MCP and CLI, 3 connected accounts and 10 lifetime posts at 60 API requests per hour, with no credit card. Creator ($29/month, 15 accounts) removes the post cap.",
      },
      {
        question: "Which social networks can Claude Code post to through Social0?",
        answer:
          "X (Twitter), LinkedIn, Instagram, TikTok, YouTube, Facebook Pages, Threads, Bluesky, Mastodon and Pinterest, for the accounts you connected in the dashboard.",
      },
    ],
    related: [
      { href: "/mcp", label: "Social0 MCP server" },
      { href: "/tools/cli", label: "Social0 CLI" },
      { href: "/blog/post-to-social-media-from-claude-code", label: "Guide: post from Claude Code" },
      { href: "/codex", label: "Codex setup" },
      { href: "/cursor", label: "Cursor setup" },
    ],
  },
  {
    slug: "cursor",
    name: "Cursor",
    metaTitle: "Social Media MCP for Cursor: Setup & Example Prompts | Social0",
    metaDescription:
      "Add the Social0 MCP server to Cursor with a small mcp.json, sign in with OAuth and post to X, LinkedIn and 7 more networks. Free plan includes MCP.",
    keywords: [
      "cursor mcp social media",
      "cursor mcp.json social media scheduler",
      "post to social media from cursor",
      "cursor social media mcp server",
    ],
    heroHeadline: "Social media MCP for Cursor: paste one config, sign in, post",
    heroSubheadline:
      "Add Social0 to `.cursor/mcp.json`, approve it in the browser, and Cursor's agent can draft, schedule and publish to ten networks while it has your repo in context.",
    blocks: [
      {
        label: "Remote MCP: add to ~/.cursor/mcp.json (all projects) or .cursor/mcp.json (one project)",
        language: "json",
        code: `{\n  "mcpServers": {\n    "social0": {\n      "url": "${HOSTED_MCP}"\n    }\n  }\n}`,
      },
      {
        label: "Local MCP with an API key (if your Cursor build lacks remote OAuth MCP)",
        note: "Needs Node.js 20+ and an `sk_live_` key from Dashboard, API keys.",
        language: "json",
        code: `{\n  "mcpServers": {\n    "social0": {\n      "command": "npx",\n      "args": ["-y", "@social0/mcp"],\n      "env": { "SOCIAL0_API_KEY": "sk_live_your_key" }\n    }\n  }\n}`,
      },
    ],
    steps: [
      "Connect your social accounts in the [Social0 dashboard](/dashboard/connections).",
      "Save the JSON above, then open Cursor Settings, MCP. Social0 appears in the list; click Connect (or Needs login) and approve it in the browser.",
      "In agent mode ask: \"Show my connected Social0 accounts.\" Then try a real post.",
    ],
    prompts: [
      {
        prompt:
          "Look at my staged diff and write a short X post and a LinkedIn post about this change. Show me both before scheduling.",
        result:
          "Cursor reads the diff, drafts two posts tuned to each network's length, and waits. After you approve it schedules each with schedule_content.",
      },
      {
        prompt: "Schedule \"We just shipped dark mode\" to X and Bluesky for tomorrow at 9am my time.",
        result:
          "The agent converts 9am to UTC, calls schedule_content for the two accounts and returns a tracking id you can ask it to poll with get_publish_status.",
      },
      {
        prompt: "List my scheduled posts for this week.",
        result: "Cursor calls list_posts and summarises what is queued, per network and time.",
      },
      {
        prompt: "Draft a Threads post from README.md's first paragraph but do not publish it.",
        result:
          "A draft is created with create_draft. It sits unpublished in your Social0 drafts until you or the agent schedules it.",
      },
    ],
    auth: "The remote server uses OAuth. Approving it in the browser creates a dedicated connector API key you can revoke under Dashboard, API keys. The local option keeps your `sk_live_` key in the env block of your own mcp.json. Social network passwords are never shared with Cursor.",
    limits: [
      COMMON_LIMIT,
      "Cursor's MCP UI and OAuth support change between versions. If Connect does not appear, update Cursor or use the local npx option.",
      "The hosted server takes public URLs or base64 for media; the local npx server can also read file paths.",
    ],
    faq: [
      {
        question: "How do I add a social media MCP server to Cursor?",
        answer:
          "Add `{\"mcpServers\": {\"social0\": {\"url\": \"https://mcp.social0.app/mcp\"}}}` to ~/.cursor/mcp.json or .cursor/mcp.json, open Cursor Settings, MCP, click Connect on social0 and approve it in your browser.",
      },
      {
        question: "Do I need an API key for Cursor?",
        answer:
          "Not for the remote server: you sign in with Social0 OAuth. Only the local `npx @social0/mcp` option needs an `sk_live_` API key.",
      },
      {
        question: "Can Cursor post without asking me first?",
        answer:
          "That depends on your Cursor approval settings for MCP tool calls. Keep tool approval on, or tell the agent to draft and show text before scheduling, since posts are public.",
      },
      {
        question: "Does the Cursor setup work on the free plan?",
        answer:
          "Yes. Free includes MCP, the API and the CLI with 3 accounts, 10 lifetime posts and 60 API requests per hour.",
      },
    ],
    related: [
      { href: "/mcp", label: "Social0 MCP server" },
      { href: "/tools/cursor", label: "Cursor MCP overview" },
      { href: "/claude-code", label: "Claude Code setup" },
      { href: "/chatgpt", label: "ChatGPT setup" },
    ],
  },
  {
    slug: "chatgpt",
    name: "ChatGPT",
    metaTitle: "Schedule Social Media Posts from ChatGPT with MCP | Social0",
    metaDescription:
      "Connect ChatGPT to Social0 with one MCP URL and OAuth, then schedule and publish to X, LinkedIn, Instagram, TikTok and 5 more from chat. Free plan, no API key.",
    keywords: [
      "chatgpt social media scheduler",
      "chatgpt mcp connector social media",
      "post to instagram from chatgpt",
      "chatgpt schedule linkedin posts",
    ],
    heroHeadline: "Schedule social media posts from ChatGPT",
    heroSubheadline:
      "Add one MCP URL as a ChatGPT connector, approve Social0 once, and tell ChatGPT what to post and when. No API key and nothing to install.",
    blocks: [
      {
        label: "Connector URL (MCP server)",
        note: "Authentication: OAuth. ChatGPT discovers the sign-in from the server and sends you to Social0 to approve.",
        language: "text",
        code: HOSTED_MCP,
      },
    ],
    steps: [
      "Connect your social accounts in the [Social0 dashboard](/dashboard/connections).",
      "In ChatGPT open Settings, Connectors. If your plan requires it, turn on Developer mode under Advanced. Add a custom connector (MCP server) with the URL above and sign in to Social0 when prompted.",
      "Enable the connector in a new chat and ask: \"Show my connected Social0 accounts.\"",
    ],
    prompts: [
      {
        prompt: "Schedule this for tomorrow 9am on LinkedIn and X: \"We just launched our annual plan.\"",
        result:
          "ChatGPT asks to run the Social0 tool, converts your local time to UTC and calls schedule_content. You get back a tracking id and the per-network status.",
      },
      {
        prompt: "Here is my blog post (pasted). Write a LinkedIn version and a 3-post X thread and save both as drafts.",
        result:
          "ChatGPT writes the copy and calls create_draft for each, so nothing goes live. Review and schedule them in the dashboard or by asking.",
      },
      {
        prompt: "Which platforms fit this caption and image best? Then publish it to the top two.",
        result:
          "It calls suggest_best_platforms for a recommendation, asks you to confirm, then publishes with publish_now and polls get_publish_status until each network finishes.",
      },
      {
        prompt: "What do I have scheduled for next week?",
        result: "It calls list_posts and summarises scheduled posts by day and network.",
      },
    ],
    auth: "OAuth only. Approving Social0 creates a dedicated connector API key that you can revoke any time under Dashboard, API keys. ChatGPT never receives your social network passwords.",
    limits: [
      COMMON_LIMIT,
      "Custom MCP connectors in ChatGPT depend on your plan and, for workspaces, on admin settings, and OpenAI renames the menus from time to time. If you cannot find Connectors, check OpenAI's current help page.",
      "ChatGPT cannot read files on your computer for this connector. Give media as a public URL, or paste it as data the connector accepts.",
    ],
    faq: [
      {
        question: "Can ChatGPT schedule social media posts?",
        answer:
          "Yes, through an MCP connector. Add https://mcp.social0.app/mcp in ChatGPT's connector settings, sign in to Social0, then ask for a post with a date and time. ChatGPT calls Social0's schedule tool and Social0 publishes at that time.",
      },
      {
        question: "Do I need an API key to use Social0 in ChatGPT?",
        answer: "No. The connector signs in with OAuth. API keys are only for the CLI and local MCP.",
      },
      {
        question: "Can ChatGPT post to Instagram and TikTok?",
        answer:
          "Yes, if those accounts are connected in Social0. Connecting an account is done once in the dashboard; ChatGPT cannot connect accounts itself. Instagram and TikTok posts need media.",
      },
      {
        question: "Is it free?",
        answer:
          "Social0's free plan includes MCP, the API and the CLI: 3 accounts and 10 lifetime posts, no credit card. Whether ChatGPT custom connectors are available depends on your ChatGPT plan.",
      },
    ],
    related: [
      { href: "/mcp", label: "Social0 MCP server" },
      { href: "/tools/chatgpt", label: "ChatGPT MCP overview" },
      { href: "/blog/post-to-social-media-with-ai-agents", label: "Guide: post from ChatGPT or Claude" },
      { href: "/claude-code", label: "Claude Code setup" },
    ],
  },
  {
    slug: "codex",
    name: "Codex",
    metaTitle: "Post to Social Media from OpenAI Codex CLI: MCP Setup | Social0",
    metaDescription:
      "Add Social0 to the OpenAI Codex CLI with codex mcp add, log in with OAuth and schedule posts to X, LinkedIn, Threads and 6 more from your terminal. Free plan.",
    keywords: [
      "codex cli mcp social media",
      "codex mcp add social media scheduler",
      "openai codex post to twitter",
      "codex agent social media posting",
    ],
    heroHeadline: "Post from the Codex CLI with Social0 MCP",
    heroSubheadline:
      "Register Social0 with `codex mcp add`, sign in once, and Codex can schedule and publish to ten networks, or run the `social0` CLI from its shell.",
    blocks: [
      {
        label: "Option A: remote MCP (OAuth)",
        language: "bash",
        code: `codex mcp add social0 --url ${HOSTED_MCP}\ncodex mcp login social0`,
      },
      {
        label: "That writes this to ~/.codex/config.toml",
        language: "toml",
        code: `[mcp_servers.social0]\nurl = "${HOSTED_MCP}"`,
      },
      {
        label: "Option B: local MCP with an API key",
        note: "Needs Node.js 20+ and an `sk_live_` key from Dashboard, API keys. The key is stored in your Codex config, so keep that file private.",
        language: "bash",
        code: "codex mcp add social0 --env SOCIAL0_API_KEY=sk_live_your_key -- npx -y @social0/mcp",
      },
      {
        label: "Option C: CLI from Codex's shell",
        language: "bash",
        code: "npm install -g social0\nsocial0 login\nsocial0 accounts",
      },
    ],
    steps: [
      "Connect your social accounts in the [Social0 dashboard](/dashboard/connections).",
      "Run the `codex mcp add` line, then `codex mcp login social0` and approve Social0 in your browser.",
      "Start Codex and ask: \"Show my connected Social0 accounts.\" Then give it a post to schedule.",
    ],
    prompts: [
      {
        prompt: "Summarise the last 5 merged PRs as a release post for LinkedIn and X. Show me the text first.",
        result:
          "Codex reads the git history, drafts one post per network and waits for your approval before calling any Social0 tool.",
      },
      {
        prompt: "Schedule that for Thursday 10am on both accounts.",
        result:
          "It calls schedule_content for the LinkedIn and X accounts with the time in UTC and returns the tracking id.",
      },
      {
        prompt: "Run social0 accounts and tell me which of my connections have expired.",
        result:
          "With the CLI option Codex runs the command in its shell and reads the status column; expired accounts need reconnecting in the dashboard.",
      },
      {
        prompt: "Check whether the post we scheduled yesterday went out on every network.",
        result: "It calls get_post and reports success or failure per network.",
      },
    ],
    auth: "Remote MCP uses OAuth through `codex mcp login`, which creates a dedicated connector API key you can revoke under Dashboard, API keys. The local MCP and CLI options use an `sk_live_` key you create. Social network passwords are never shared.",
    limits: [
      COMMON_LIMIT,
      "Codex's MCP commands and sandbox rules vary by version. If the add or login command differs, run `codex mcp --help` and use Option B or C.",
      "Codex may block network access in its sandbox, which stops MCP and CLI calls to Social0. Allow it for the session if needed.",
    ],
    faq: [
      {
        question: "How do I add Social0 to the Codex CLI?",
        answer:
          "Run `codex mcp add social0 --url https://mcp.social0.app/mcp`, then `codex mcp login social0` and approve Social0 in your browser. For a local server with an API key, run `codex mcp add social0 --env SOCIAL0_API_KEY=sk_live_your_key -- npx -y @social0/mcp`.",
      },
      {
        question: "Can Codex use the Social0 CLI instead of MCP?",
        answer:
          "Yes. Install it with `npm install -g social0`, run `social0 login`, and ask Codex to run commands such as `social0 publish` or `social0 schedule`. The CLI uploads local files directly.",
      },
      {
        question: "Does this work with other terminal agents?",
        answer:
          "Any agent that supports remote MCP over HTTP with OAuth can use the same URL, and any agent with a shell can run the CLI. See the MCP page for ChatGPT, Claude, Cursor, OpenClaw and Hermes.",
      },
      {
        question: "Is there a free plan?",
        answer:
          "Yes. Free includes the API, MCP and CLI with 3 connected accounts and 10 lifetime posts, no credit card.",
      },
    ],
    related: [
      { href: "/mcp", label: "Social0 MCP server" },
      { href: "/tools/cli", label: "Social0 CLI" },
      { href: "/claude-code", label: "Claude Code setup" },
      { href: "/cursor", label: "Cursor setup" },
    ],
  },
  {
    slug: "gemini",
    name: "Gemini CLI",
    metaTitle: "Post to Social Media from Gemini CLI: MCP Setup | Social0",
    metaDescription:
      "Add Social0 to Gemini CLI with gemini mcp add, sign in with /mcp auth and schedule posts to X, LinkedIn, Threads and 6 more from your terminal. Free plan.",
    keywords: [
      "gemini cli mcp social media",
      "gemini mcp add social media scheduler",
      "post to twitter from gemini cli",
      "gemini cli social media posting",
    ],
    heroHeadline: "Post from Gemini CLI with Social0 MCP",
    heroSubheadline:
      "Register Social0 with `gemini mcp add`, authenticate once with `/mcp auth`, and Gemini CLI can draft, schedule and publish to ten networks, or run the `social0` CLI from its shell.",
    blocks: [
      {
        label: "Option A: remote MCP (OAuth)",
        note: "Add `--scope user` to make it available in every project. The default scope is the current project.",
        language: "bash",
        code: `gemini mcp add --transport http social0 ${HOSTED_MCP}`,
      },
      {
        label: "Then sign in inside Gemini CLI",
        note: "Opens a browser, so it needs a machine with a local browser. Run it again if the token expires.",
        language: "text",
        code: "/mcp auth social0",
      },
      {
        label: "That writes this to ~/.gemini/settings.json (or .gemini/settings.json)",
        language: "json",
        code: `{\n  "mcpServers": {\n    "social0": {\n      "httpUrl": "${HOSTED_MCP}"\n    }\n  }\n}`,
      },
      {
        label: "Option B: remote MCP with an API key (headless machines)",
        note: "Create an `sk_live_` key under Dashboard, API keys. The hosted server accepts it as a Bearer token. The key is stored in your Gemini settings file, so keep it private.",
        language: "bash",
        code: `gemini mcp add --transport http -H "Authorization: Bearer sk_live_your_key" social0 ${HOSTED_MCP}`,
      },
      {
        label: "Option C: CLI from Gemini's shell",
        language: "bash",
        code: "npm install -g social0\nsocial0 login\nsocial0 accounts",
      },
    ],
    steps: [
      "Connect your social accounts in the [Social0 dashboard](/dashboard/connections). This is the one step that needs a human.",
      "Run the `gemini mcp add` line, start Gemini CLI, then `/mcp auth social0` and approve Social0 in your browser.",
      "Ask: \"Show my connected Social0 accounts.\" Then give it a post to schedule.",
    ],
    prompts: [
      {
        prompt: "Read the last 5 commits and write a release post for LinkedIn and X. Show me the text first.",
        result:
          "Gemini CLI runs git log, drafts one post per network and waits for your approval before it calls any Social0 tool.",
      },
      {
        prompt: "Schedule that for Thursday 10am my time on both accounts.",
        result:
          "It calls schedule_content for the LinkedIn and X accounts with the time converted to UTC and returns a tracking id.",
      },
      {
        prompt: "Run social0 accounts and tell me which connections have expired.",
        result:
          "With the CLI option Gemini runs the command in its shell and reads the status column. Expired accounts need reconnecting in the dashboard.",
      },
      {
        prompt: "Did the post we scheduled yesterday go out on every network?",
        result: "It calls get_post and reports success or failure per network.",
      },
    ],
    auth: "Remote MCP uses OAuth: Gemini CLI discovers the sign-in from the server and approving Social0 creates a dedicated connector API key you can revoke under Dashboard, API keys. Option B and the CLI use an `sk_live_` key you create yourself. Social network passwords are never shared.",
    limits: [
      COMMON_LIMIT,
      "`/mcp auth` opens a browser window, so it does not work over plain SSH or in containers without one. Use the API key option there.",
      "Gemini CLI's MCP commands and settings change between versions. If a flag differs, run `gemini mcp add --help`.",
      "This page covers Gemini CLI. The Gemini app and gemini.google.com do not have a documented way to add a custom MCP server that we have tested.",
    ],
    faq: [
      {
        question: "How do I add Social0 to Gemini CLI?",
        answer:
          "Run `gemini mcp add --transport http social0 https://mcp.social0.app/mcp`, start Gemini CLI and run `/mcp auth social0`, then approve Social0 in your browser.",
      },
      {
        question: "Can I use an API key instead of OAuth in Gemini CLI?",
        answer:
          "Yes. Pass `-H \"Authorization: Bearer sk_live_your_key\"` to `gemini mcp add`. The hosted Social0 server accepts API keys as Bearer tokens, which helps on machines without a browser.",
      },
      {
        question: "Does this work in the Gemini app?",
        answer:
          "This guide is for Gemini CLI, which supports remote MCP servers. We have not tested a custom MCP server in the Gemini app, so we do not give steps for it.",
      },
      {
        question: "Is the free plan enough?",
        answer:
          "Yes. Free includes the API, MCP and CLI with 3 connected accounts and 10 lifetime posts, no credit card.",
      },
    ],
    related: [
      { href: "/mcp", label: "Social0 MCP server" },
      { href: "/tools/cli", label: "Social0 CLI" },
      { href: "/claude-code", label: "Claude Code setup" },
      { href: "/codex", label: "Codex setup" },
    ],
  },
  {
    slug: "claude",
    name: "Claude",
    metaTitle: "Schedule Social Media Posts from Claude with MCP | Social0",
    metaDescription:
      "Add Social0 as a custom connector in Claude on the web or desktop, approve it with OAuth and schedule posts to X, LinkedIn, Instagram and 6 more from chat.",
    keywords: [
      "claude social media scheduler",
      "claude custom connector social media",
      "claude desktop mcp social media",
      "post to linkedin from claude",
    ],
    heroHeadline: "Schedule social media posts from Claude",
    heroSubheadline:
      "Add one URL as a custom connector in Claude, approve Social0 once, and tell Claude what to post and when. No API key and nothing to install.",
    blocks: [
      {
        label: "Custom connector URL (remote MCP server)",
        note: "Sign-in method: OAuth. Claude discovers it from the server.",
        language: "text",
        code: HOSTED_MCP,
      },
      {
        label: "Optional: Claude Desktop with a local server and an API key",
        note: "Needs Node.js 20+ and an `sk_live_` key from Dashboard, API keys. Add to ~/Library/Application Support/Claude/claude_desktop_config.json on macOS, then restart Claude Desktop. This option can read local files by path.",
        language: "json",
        code: `{\n  "mcpServers": {\n    "social0": {\n      "command": "npx",\n      "args": ["-y", "@social0/mcp"],\n      "env": { "SOCIAL0_API_KEY": "sk_live_your_key" }\n    }\n  }\n}`,
      },
    ],
    steps: [
      "Connect your social accounts in the [Social0 dashboard](/dashboard/connections).",
      "In Claude open the connectors page, click Add, then Add custom connector. Paste the URL above, leave the sign-in method on OAuth and click Add. Approve Social0 in the browser. On Team and Enterprise plans an owner adds it under Organization settings, Connectors.",
      "In a chat click the plus button, choose Connectors, switch Social0 on, and ask: \"Show my connected Social0 accounts.\"",
    ],
    prompts: [
      {
        prompt: "Schedule this for tomorrow 9am on LinkedIn and X: \"We just launched our annual plan.\"",
        result:
          "Claude asks to run the Social0 tool, converts your local time to UTC and calls schedule_content. You get a tracking id and per-network status.",
      },
      {
        prompt: "Here is my newsletter (pasted). Write a LinkedIn version and a 3-post X thread and save both as drafts.",
        result: "Claude writes the copy and calls create_draft for each, so nothing goes live until you schedule it.",
      },
      {
        prompt: "What do I have scheduled for next week?",
        result: "It calls list_posts and summarises scheduled posts by day and network.",
      },
      {
        prompt: "Which of my posts from last week got the most engagement?",
        result:
          "Claude reads live metrics with get_analytics. Analytics cover posts published through Social0 and are still marked experimental in the dashboard.",
      },
    ],
    auth: "OAuth for the custom connector: approving Social0 creates a dedicated connector API key you can revoke under Dashboard, API keys. The optional local server uses an `sk_live_` key you create. Claude never receives your social network passwords.",
    limits: [
      COMMON_LIMIT,
      "Claude connects to remote servers from Anthropic's cloud, so the connector works on the web, in the desktop app and on mobile once added, but not for a server on your own machine. Social0's hosted URL is public, so that is fine here.",
      "Custom connectors depend on your plan (Free accounts are limited to one) and Anthropic renames menus from time to time. Check Anthropic's current help page if a menu differs.",
      "The hosted server takes public URLs or base64 for media, not local file paths. Use the local option or the CLI for files on disk.",
      "For the terminal agent, see the Claude Code page instead.",
    ],
    faq: [
      {
        question: "How do I add Social0 to Claude?",
        answer:
          "Open Claude's connectors page, choose Add, then Add custom connector, paste https://mcp.social0.app/mcp, keep OAuth as the sign-in method and approve Social0 in your browser.",
      },
      {
        question: "Do I need an API key?",
        answer:
          "Not for the custom connector: it signs in with OAuth. Only the optional local Claude Desktop server uses an `sk_live_` key.",
      },
      {
        question: "Does it work in Claude Code?",
        answer: "Yes, with a different command. See the Claude Code setup page.",
      },
      {
        question: "Is it free?",
        answer:
          "Social0's free plan includes MCP, the API and the CLI: 3 accounts and 10 lifetime posts, no credit card. Claude's own plan limits custom connectors separately.",
      },
    ],
    related: [
      { href: "/mcp", label: "Social0 MCP server" },
      { href: "/claude-code", label: "Claude Code setup" },
      { href: "/chatgpt", label: "ChatGPT setup" },
      { href: "/blog/post-to-social-media-with-ai-agents", label: "Guide: post from ChatGPT or Claude" },
    ],
  },
  {
    slug: "grok",
    name: "Grok",
    metaTitle: "Post to Social Media from Grok via the xAI API and MCP | Social0",
    metaDescription:
      "Give Grok the Social0 MCP server through the xAI API with an sk_live_ key, so it can schedule and publish to X, LinkedIn, Instagram and 6 more networks.",
    keywords: [
      "grok mcp social media",
      "xai api remote mcp social media",
      "grok schedule posts",
      "grok api mcp tool social0",
    ],
    heroHeadline: "Post from Grok through the xAI API",
    heroSubheadline:
      "xAI's API can attach a remote MCP server to a Grok request. Point it at Social0 with an API key and Grok can draft, schedule and publish to ten networks.",
    blocks: [
      {
        label: "xAI Responses API with the Social0 MCP server",
        note: "Create an `sk_live_` key under Dashboard, API keys. The hosted server accepts it as a Bearer token. `allowed_tools` keeps the tool list small; leave it out to load every tool.",
        language: "bash",
        code: `curl https://api.grok.com/v1/responses \\\n  -H "Content-Type: application/json" \\\n  -H "Authorization: Bearer $XAI_API_KEY" \\\n  -d '{\n  "model": "YOUR_GROK_MODEL",\n  "input": [{"role": "user", "content": "Show my connected Social0 accounts."}],\n  "tools": [{\n    "type": "mcp",\n    "server_url": "${HOSTED_MCP}",\n    "server_label": "social0",\n    "server_description": "Schedule and publish social media posts",\n    "allowed_tools": ["list_accounts", "create_draft", "schedule_content", "get_publish_status", "list_posts"],\n    "authorization": "sk_live_your_key"\n  }]\n}'`,
      },
      {
        label: "Option B: CLI from any Grok-driven agent that has a shell",
        language: "bash",
        code: "npm install -g social0\nsocial0 login\nsocial0 accounts",
      },
    ],
    steps: [
      "Connect your social accounts in the [Social0 dashboard](/dashboard/connections).",
      "Create a Social0 API key under Dashboard, API keys and an xAI API key in your xAI console.",
      "Send the request above, using the model name from xAI's current model list, and ask Grok to list your accounts. Then give it a post to schedule.",
    ],
    prompts: [
      {
        prompt: "Show my connected Social0 accounts.",
        result: "Grok calls list_accounts and returns your connected networks. Run this first to confirm the key works.",
      },
      {
        prompt: "Save this as a LinkedIn draft, do not publish: \"We shipped dark mode today.\"",
        result: "Grok calls create_draft. The post sits unpublished in your Social0 drafts.",
      },
      {
        prompt: "Schedule \"We shipped dark mode\" to X and Bluesky for tomorrow 9am UTC.",
        result: "Grok calls schedule_content for the two accounts and returns a tracking id you can poll with get_publish_status.",
      },
    ],
    auth: "xAI sends the `authorization` value to the MCP server as a token. Social0's hosted server accepts an `sk_live_` API key as a Bearer token, so no browser sign-in is needed. If your SDK does not add the Bearer prefix, pass an explicit `headers` entry instead. Keep the key out of client-side code and revoke it under Dashboard, API keys if it leaks.",
    limits: [
      COMMON_LIMIT,
      "This is the xAI API route. We have not tested adding a custom MCP server inside the Grok app or on grok.com, and xAI's documentation we checked on 2026-12-19 describes remote MCP only for the API and SDKs, so we do not give steps for the app.",
      "xAI supports Streaming HTTP and SSE MCP servers, which includes Social0's hosted endpoint. Parameter names differ between the REST API and xAI's SDKs, so check xAI's current reference.",
      "Posting is public. Ask Grok to show the exact text and accounts first, and to schedule instead of publishing immediately.",
    ],
    faq: [
      {
        question: "Can Grok post to social media through Social0?",
        answer:
          "Yes, through the xAI API. Attach https://mcp.social0.app/mcp as a remote MCP tool with your Social0 API key as the authorization value, and Grok can call Social0's publish and schedule tools.",
      },
      {
        question: "Does it work in the Grok app?",
        answer:
          "We have not tested it. xAI's documentation describes remote MCP for the API and SDKs, so this page only covers that route.",
      },
      {
        question: "Why an API key instead of OAuth?",
        answer:
          "The xAI API takes a token for the MCP server rather than running a browser sign-in. Social0's hosted server accepts a `sk_live_` key as a Bearer token for this case.",
      },
      {
        question: "Is the free plan enough?",
        answer:
          "Yes. Free includes the API and MCP with 3 connected accounts and 10 lifetime posts at 60 API requests per hour. xAI API usage is billed by xAI separately.",
      },
    ],
    related: [
      { href: "/mcp", label: "Social0 MCP server" },
      { href: "/tools/api", label: "Social0 API" },
      { href: "/chatgpt", label: "ChatGPT setup" },
      { href: "/claude", label: "Claude setup" },
    ],
  },
  {
    slug: "hermes",
    name: "Hermes Agent",
    metaTitle: "Post to Social Media from Hermes Agent: MCP Setup | Social0",
    metaDescription:
      "Add Social0 to Hermes Agent with hermes mcp add and OAuth, then schedule and publish to X, LinkedIn, Threads and 6 more networks from the agent. Free plan.",
    keywords: [
      "hermes agent mcp social media",
      "hermes mcp add social media scheduler",
      "nous hermes agent post to twitter",
      "hermes agent social media posting",
    ],
    heroHeadline: "Post from Hermes Agent with Social0 MCP",
    heroSubheadline:
      "Register Social0 with `hermes mcp add`, sign in with OAuth, and Hermes Agent can schedule and publish to ten networks, or run the `social0` CLI from its shell.",
    blocks: [
      {
        label: "Option A: remote MCP (OAuth)",
        language: "bash",
        code: `hermes mcp add social0 --url ${HOSTED_MCP} --auth oauth`,
      },
      {
        label: "That is the same as this in ~/.hermes/config.yaml",
        language: "yaml",
        code: `mcp_servers:\n  social0:\n    url: "${HOSTED_MCP}"\n    auth: oauth`,
      },
      {
        label: "Option B: remote MCP with an API key (headless machines)",
        note: "Create an `sk_live_` key under Dashboard, API keys. The hosted server accepts it as a Bearer token. Keep the key in an environment variable, not in the file.",
        language: "yaml",
        code: `mcp_servers:\n  social0:\n    url: "${HOSTED_MCP}"\n    headers:\n      Authorization: "Bearer \${SOCIAL0_API_KEY}"`,
      },
      {
        label: "Option C: CLI from Hermes's shell",
        language: "bash",
        code: "npm install -g social0\nsocial0 login\nsocial0 accounts",
      },
    ],
    steps: [
      "Connect your social accounts in the [Social0 dashboard](/dashboard/connections).",
      "Run the `hermes mcp add` line, approve Social0 in the browser, and choose which tools to enable when Hermes asks.",
      "Start a new session or run `/reload mcp`, then ask: \"Show my connected Social0 accounts.\"",
    ],
    prompts: [
      {
        prompt: "Write a LinkedIn post and an X post about this week's changelog. Show me both before scheduling.",
        result: "Hermes drafts one post per network and waits for your approval before calling any Social0 tool.",
      },
      {
        prompt: "Schedule them for Tuesday 10am and 4pm my time.",
        result: "It calls schedule_content for each account with the times converted to UTC and returns tracking ids.",
      },
      {
        prompt: "List my scheduled posts for this week.",
        result: "It calls list_posts and summarises what is queued, per network and time.",
      },
      {
        prompt: "Run social0 accounts and tell me which connections have expired.",
        result: "With the CLI option Hermes runs the command and reads the status column.",
      },
    ],
    auth: "Remote MCP uses OAuth: Hermes opens a browser sign-in and approving Social0 creates a dedicated connector API key you can revoke under Dashboard, API keys. Option B and the CLI use an `sk_live_` key you create. Social network passwords are never shared.",
    limits: [
      COMMON_LIMIT,
      "On a remote or headless machine the browser sign-in needs another route: Hermes documents a device-code login and SSH port forwarding, or use the API key option.",
      "Hermes's commands and config format change between versions. If a flag differs, run `hermes mcp --help`.",
      "Posting is public. Ask Hermes to show the exact text and accounts first, and to schedule instead of publishing immediately.",
    ],
    faq: [
      {
        question: "How do I add Social0 to Hermes Agent?",
        answer:
          "Run `hermes mcp add social0 --url https://mcp.social0.app/mcp --auth oauth`, approve Social0 in your browser, then start a new session or run `/reload mcp`.",
      },
      {
        question: "Can Hermes use the Social0 CLI instead of MCP?",
        answer:
          "Yes. Install it with `npm install -g social0`, run `social0 login`, and ask Hermes to run `social0` commands. The CLI also uploads local files.",
      },
      {
        question: "Is there a Social0 skill for Hermes?",
        answer:
          "The Social0 skill follows the open Agent Skills format and can be added with `npx skills add abhishek-b-r/social0-cli`. MCP or the CLI is the better-tested route.",
      },
      {
        question: "Is the free plan enough?",
        answer: "Yes. Free includes the API, MCP and CLI with 3 connected accounts and 10 lifetime posts, no credit card.",
      },
    ],
    related: [
      { href: "/mcp", label: "Social0 MCP server" },
      { href: "/tools/cli", label: "Social0 CLI" },
      { href: "/openclaw", label: "OpenClaw setup" },
      { href: "/claude-code", label: "Claude Code setup" },
    ],
  },
  {
    slug: "openclaw",
    name: "OpenClaw",
    metaTitle: "Post to Social Media from OpenClaw: MCP & Skill Setup | Social0",
    metaDescription:
      "Add Social0 to OpenClaw with openclaw mcp set and OAuth login, or install the Social0 skill, and schedule posts to X, LinkedIn, Threads and 6 more networks.",
    keywords: [
      "openclaw mcp social media",
      "openclaw skill social media scheduler",
      "openclaw post to twitter",
      "openclaw social media agent",
    ],
    heroHeadline: "Post from OpenClaw with Social0",
    heroSubheadline:
      "Save Social0 as an OpenClaw MCP server and sign in with OAuth, or install the Social0 skill. Either way OpenClaw can draft, schedule and publish to ten networks.",
    blocks: [
      {
        label: "Option A: remote MCP (OAuth)",
        note: "`transport` must be streamable-http: OpenClaw defaults to SSE if it is left out.",
        language: "bash",
        code: `openclaw mcp set social0 '{"url":"${HOSTED_MCP}","transport":"streamable-http","auth":"oauth"}'\nopenclaw mcp login social0`,
      },
      {
        label: "Check it worked",
        language: "bash",
        code: "openclaw mcp status --verbose\nopenclaw mcp doctor social0 --probe",
      },
      {
        label: "Option B: the Social0 skill (uses the CLI)",
        language: "bash",
        code: "openclaw skills install @abhishek-b-r/social0\nnpm install -g social0\nsocial0 login",
      },
    ],
    steps: [
      "Connect your social accounts in the [Social0 dashboard](/dashboard/connections).",
      "Run the `openclaw mcp set` line and `openclaw mcp login social0`. With the Gateway running it prints a sign-in link: approve it until the page confirms you are connected.",
      "Ask OpenClaw: \"Show my connected Social0 accounts.\" Then give it a post to schedule.",
    ],
    prompts: [
      {
        prompt: "Write a short LinkedIn post about our new pricing page and show it to me before scheduling.",
        result: "OpenClaw drafts the text and waits. Nothing reaches Social0 until you approve.",
      },
      {
        prompt: "Schedule it for tomorrow 9am on LinkedIn and X.",
        result: "It calls schedule_content for both accounts with the time in UTC and returns a tracking id.",
      },
      {
        prompt: "What failed in my posts from the last week, and why?",
        result: "It lists recent posts and checks per-network status with get_publish_status, then reports the error Social0 recorded.",
      },
    ],
    auth: "Remote MCP uses OAuth through `openclaw mcp login`: approving Social0 creates a dedicated connector API key you can revoke under Dashboard, API keys. The skill and CLI use an `sk_live_` key created by `social0 login`. Social network passwords are never shared.",
    limits: [
      COMMON_LIMIT,
      "`openclaw mcp login` needs the Gateway running. If the browser is on another device, OpenClaw documents a manual callback fallback.",
      "OpenClaw ignores static Authorization headers while OAuth is enabled for a server, so do not mix the two.",
      "The skill is a thin wrapper around the `social0` CLI: install the CLI too. OpenClaw's commands change between versions, so check `openclaw mcp --help` if one differs.",
    ],
    faq: [
      {
        question: "How do I add Social0 to OpenClaw?",
        answer:
          "Run `openclaw mcp set social0` with a JSON config that has the Social0 URL, `transport` set to `streamable-http` and `auth` set to `oauth`, then run `openclaw mcp login social0` and approve Social0 in the browser.",
      },
      {
        question: "Should I use the skill or MCP?",
        answer:
          "MCP gives structured tools and a browser sign-in with no key in a file. The skill teaches OpenClaw to drive the `social0` CLI, which also uploads local files. Both reach the same publishing pipeline.",
      },
      {
        question: "Is the free plan enough?",
        answer: "Yes. Free includes the API, MCP and CLI with 3 connected accounts and 10 lifetime posts, no credit card.",
      },
    ],
    related: [
      { href: "/mcp", label: "Social0 MCP server" },
      { href: "/tools/openclaw", label: "OpenClaw skill overview" },
      { href: "/hermes", label: "Hermes Agent setup" },
      { href: "/claude-code", label: "Claude Code setup" },
    ],
  },
];

export const AGENT_SETUP_PATHS = AGENT_SETUPS.map((s) => `/${s.slug}`);

export function getAgentSetup(slug: string): AgentSetup | undefined {
  return AGENT_SETUPS.find((s) => s.slug === slug);
}
