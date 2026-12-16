import { describe, expect, it } from "vitest";
import routeMeta from "./route-meta.generated.json";
import { crawlerHtmlForMeta } from "./_agent";
import { PRICING_FAQS } from "../src/components/landing/PricingFaq";

const meta = routeMeta.static["/pricing" as keyof typeof routeMeta.static] as {
  title: string;
  description: string;
  faqs: { question: string; answer: string }[];
};

describe("crawler-visible /pricing", () => {
  it("serves the same FAQ text as the page (run generate-sitemap.mjs after editing PricingFaq)", () => {
    expect(meta.faqs).toEqual(PRICING_FAQS.map((f) => ({ question: f.q, answer: f.a })));
  });

  it("puts real prices and the FAQ in the HTML bots read", () => {
    const html = crawlerHtmlForMeta(meta.title, meta.description, "/pricing", { faqs: meta.faqs });
    for (const price of ["$29", "$290", "$59", "$590", "$1 per account above 59"]) expect(html).toContain(price);
    expect(html).toContain("Frequently asked questions");
    expect(html).toContain("What counts as an account?");
  });
});
