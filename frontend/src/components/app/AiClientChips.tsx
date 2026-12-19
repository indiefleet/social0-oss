import { Bot, Terminal } from "lucide-react";
import { AI_CLIENTS } from "@/lib/content/ai-clients";
import { ChatGptIcon, ClaudeIcon, CursorIcon, GeminiIcon, GrokIcon, McpIcon, OpenClawIcon } from "@/components/landing/agent-brand-icons";

const ICONS: Record<string, (p: { className?: string }) => React.ReactNode> = {
  claude: ClaudeIcon,
  "claude-code": ClaudeIcon,
  chatgpt: ChatGptIcon,
  codex: ChatGptIcon,
  grok: GrokIcon,
  grokbot: GrokIcon,
  cursor: CursorIcon,
  gemini: GeminiIcon,
  "any-mcp": McpIcon,
  openclaw: OpenClawIcon,
  "cli-api": Terminal,
};

/** Link chips to each AI tool's setup guide (opens in a new tab). */
export function AiClientChips() {
  return (
    <ul className="flex flex-wrap gap-1.5">
      {AI_CLIENTS.map((c) => {
        const Icon = ICONS[c.id] ?? Bot;
        return (
          <li key={c.id}>
            <a
              href={c.href}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full border border-border bg-bg-elevated px-3 text-[13px] font-medium text-text-muted transition-colors hover:border-text-subtle hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 touch:h-10"
            >
              <Icon className="size-3.5" />
              {c.label}
            </a>
          </li>
        );
      })}
    </ul>
  );
}
