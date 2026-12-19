import { describe, expect, it } from "vitest";
import { AGENT_SETUPS, HOSTED_MCP } from "./agent-setups";

describe("agent setup pages", () => {
  it("has a unique slug, 3-5 prompts and a FAQ for every client", () => {
    expect(new Set(AGENT_SETUPS.map((s) => s.slug)).size).toBe(AGENT_SETUPS.length);
    for (const s of AGENT_SETUPS) {
      expect(s.prompts.length).toBeGreaterThanOrEqual(3);
      expect(s.prompts.length).toBeLessThanOrEqual(5);
      expect(s.faq.length).toBeGreaterThan(0);
      expect(s.metaDescription.length).toBeGreaterThanOrEqual(110);
      expect(s.metaDescription.length).toBeLessThanOrEqual(160);
      expect(s.metaTitle.length).toBeLessThanOrEqual(70);
    }
  });

  it("uses the hosted MCP URL and the real add commands", () => {
    const code = (slug: string) =>
      AGENT_SETUPS.find((s) => s.slug === slug)!.blocks.map((b) => b.code).join("\n");
    expect(code("claude-code")).toContain(`claude mcp add --transport http social0 ${HOSTED_MCP}`);
    expect(code("codex")).toContain(`codex mcp add social0 --url ${HOSTED_MCP}`);
    expect(code("cursor")).toContain(HOSTED_MCP);
    expect(code("chatgpt")).toContain(HOSTED_MCP);
    expect(code("gemini")).toContain(`gemini mcp add --transport http social0 ${HOSTED_MCP}`);
    expect(code("hermes")).toContain(`hermes mcp add social0 --url ${HOSTED_MCP} --auth oauth`);
    expect(code("openclaw")).toContain(`"transport":"streamable-http"`);
    expect(code("grok")).toContain(`"server_url": "${HOSTED_MCP}"`);
    expect(code("claude")).toContain(HOSTED_MCP);
  });
});
