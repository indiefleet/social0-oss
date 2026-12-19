export type ComparisonRow = {
  feature: string;
  social0: string;
  competitor: string;
  /** Official page that shows the competitor cell. */
  source?: string;
};

export type AlternativePage = {
  slug: string;
  competitorName: string;
  metaTitle: string;
  metaDescription: string;
  keywords: string[];
  heroHeadline: string;
  heroSubheadline: string;
  /** One-paragraph answer shown first, before any pitch. */
  verdict?: string;
  /** Fair "stay with them if" reasons. */
  pickThemIf?: string[];
  /** Date the competitor's pricing and docs were last checked by hand (YYYY-MM-DD). */
  checkedOn?: string;
  /** Official competitor pages the claims on this page rest on. */
  sources?: { label: string; url: string }[];
  intro: string;
  whySwitch: string[];
  comparisonRows: ComparisonRow[];
  faq: { question: string; answer: string }[];
  relatedFeatureSlugs: string[];
};
