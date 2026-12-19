/**
 * AI tools that can drive Social0 (MCP, API or CLI). Single list for every
 * surface that names them, so users never assume their tool is unsupported.
 * `href` is the public setup guide; tools without their own page use the
 * general MCP page or the developer docs.
 */
export const AI_CLIENTS = [
  { id: "claude", label: "Claude", href: "/claude" },
  { id: "claude-code", label: "Claude Code", href: "/claude-code" },
  { id: "chatgpt", label: "ChatGPT", href: "/chatgpt" },
  { id: "codex", label: "Codex", href: "/codex" },
  { id: "grok", label: "Grok", href: "/grok" },
  { id: "grokbot", label: "Grokbot", href: "/grok" },
  { id: "openclaw", label: "OpenClaw", href: "/openclaw" },
  { id: "hermes", label: "Hermes", href: "/hermes" },
  { id: "cursor", label: "Cursor", href: "/cursor" },
  { id: "gemini", label: "Gemini", href: "/gemini" },
  { id: "muse", label: "Muse", href: "/mcp" },
  { id: "cli-api", label: "CLI / API", href: "/developers" },
  { id: "any-mcp", label: "Any MCP client", href: "/mcp" },
] as const;
