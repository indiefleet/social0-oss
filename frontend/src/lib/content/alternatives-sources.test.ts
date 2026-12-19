import { describe, expect, it } from "vitest";
import { ALTERNATIVES } from "./alternatives";
import { CATALOG_ALTERNATIVES } from "./alternatives-catalog";

const catalogSlugs = new Set(CATALOG_ALTERNATIVES.map((a) => a.slug));

describe("alternatives sourcing", () => {
  it("every hand-written competitor cell cites an official https source", () => {
    for (const a of ALTERNATIVES.filter((x) => x.sources)) {
      expect(a.sources!.length, a.slug).toBeGreaterThan(0);
      for (const r of a.comparisonRows) {
        expect(r.source, `${a.slug}: ${r.feature}`).toMatch(/^https:\/\//);
      }
    }
  });

  it("catalog pages make no claims about the competitor", () => {
    for (const a of ALTERNATIVES.filter((x) => catalogSlugs.has(x.slug) && !x.sources)) {
      for (const r of a.comparisonRows) {
        expect(r.competitor, a.slug).toMatch(/^See .+ site$/);
      }
    }
  });
});
