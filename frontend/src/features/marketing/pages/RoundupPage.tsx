import type { ReactNode } from "react";
import Link from "@/components/AppLink";
import { MarketingPageLayout } from "@/components/landing/MarketingPageLayout";
import { SeoHead } from "@/components/seo/SeoHead";
import { PseoJsonLd } from "@/components/seo/PseoJsonLd";
import { ROUNDUP_CHECKED, ROUNDUP_PATH, getRoundup } from "@/lib/content/roundups";
import { parseInline } from "@/lib/rich-text";
import { absoluteUrl } from "@/lib/seo";
import { ArrowRight } from "lucide-react";

const eyebrow = "mb-3 text-[11px] font-medium uppercase tracking-widest text-muted-foreground";
const h2Class = "font-sans text-[clamp(24px,3.4vw,32px)] font-bold leading-tight tracking-tight text-[#333C4D] dark:text-white";
const card = "rounded-2xl border border-border bg-card dark:border-white/10 dark:bg-[#1A1A1A]";
const codeInline = "rounded bg-muted px-1 text-[13px] text-foreground dark:bg-[#151515]";
const ctaClass = "inline-flex items-center gap-2 rounded-[10px] bg-emerald-500 px-6 py-3 text-[15px] font-semibold text-[#04140c] hover:bg-emerald-400";
const linkClass = "font-medium text-emerald-700 underline-offset-2 hover:underline dark:text-emerald-400";

function Inline({ text }: { text: string }): ReactNode {
  return parseInline(text).map((n, i) => {
    if (n.type === "strong") return <strong key={i}>{n.value}</strong>;
    if (n.type === "code") return <code key={i} className={codeInline}>{n.value}</code>;
    if (n.type === "link") {
      return n.href.startsWith("/") ? (
        <Link key={i} href={n.href} className={linkClass}>{n.value}</Link>
      ) : (
        <a key={i} href={n.href} className={linkClass} target="_blank" rel="noopener noreferrer">{n.value}</a>
      );
    }
    return n.value;
  });
}

export default function RoundupPage({ slug }: { slug: string }) {
  const r = getRoundup(slug);
  if (!r) return null;
  const path = ROUNDUP_PATH(r.slug);
  const url = absoluteUrl(path);
  return (
    <MarketingPageLayout showCta={false}>
      <SeoHead title={r.metaTitle} description={r.metaDescription} path={path} keywords={r.keywords} canonical={url} />
      <PseoJsonLd
        graphs={[
          {
            "@context": "https://schema.org",
            "@type": "ItemList",
            name: r.h1,
            numberOfItems: r.entries.length,
            itemListElement: r.entries.map((e, i) => ({ "@type": "ListItem", position: i + 1, name: e.name, url: e.site })),
          },
          { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: r.faq.map((f) => ({ "@type": "Question", name: f.question, acceptedAnswer: { "@type": "Answer", text: f.answer } })) },
        ]}
      />

      <section className="px-4 pb-10 pt-14 sm:px-6 sm:pt-16 lg:px-8 lg:pt-20">
        <div className="mx-auto max-w-200">
          <p className={eyebrow}>Roundup · facts checked {ROUNDUP_CHECKED}</p>
          <h1 className="font-sans text-[clamp(32px,5vw,48px)] font-bold leading-[1.1] tracking-tight text-[#333C4D] dark:text-white">{r.h1}</h1>
          <p className="mt-5 text-[16px] leading-relaxed text-muted-foreground sm:text-[17px]"><Inline text={r.intro} /></p>
          <p className="mt-4 text-[14px] leading-relaxed text-muted-foreground">
            Disclosure: Social0 is our product, so it is listed first. The other entries are in alphabetical order, and every fact links to the vendor&apos;s own page.
          </p>
          <div className="mt-6 rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-5">
            <p className="text-[12px] font-semibold uppercase tracking-widest text-emerald-700 dark:text-emerald-400">Our pick</p>
            <p className="mt-2 text-[16px] font-medium leading-relaxed text-foreground">{r.verdict}</p>
            <Link href="/auth" className={`${ctaClass} mt-4`}>
              Try Social0 free
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          <h2 className="mt-8 text-[16px] font-semibold text-foreground">What we looked at</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-[14px] leading-relaxed text-muted-foreground">
            {r.lens.map((l) => <li key={l}>{l}</li>)}
          </ul>
        </div>
      </section>

      <section className="border-t border-border px-4 py-12 sm:px-6 lg:px-8 dark:border-white/8">
        <div className="mx-auto max-w-200 space-y-5">
          {r.entries.map((e) => (
            <article key={e.name} className={`${card} p-5${e.ours ? " border-emerald-500/40" : ""}`} id={e.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}>
              <h2 className="font-sans text-[22px] font-bold text-[#333C4D] dark:text-white">
                {e.name}
                {e.ours ? <span className="ml-2 rounded-full bg-emerald-500/15 px-2 py-0.5 align-middle text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">#1 pick · ours</span> : null}
              </h2>
              <p className="mt-1 text-[14px] text-muted-foreground"><Inline text={e.summary} /></p>
              <ul className="mt-3 list-disc space-y-2 pl-5 text-[14px] leading-relaxed text-muted-foreground">
                {e.facts.map((f) => (
                  <li key={f.text}>
                    <Inline text={f.text} />{" "}
                    <a href={f.source} className="text-[12px] underline" target="_blank" rel="noopener noreferrer nofollow">source</a>
                  </li>
                ))}
              </ul>
              {e.ours ? (
                <>
                  <p className="mt-3 text-[14px] leading-relaxed text-foreground">
                    <strong className="font-medium">Best when: </strong>{e.fitsWhen}
                  </p>
                  <Link href="/auth" className={`${ctaClass} mt-4`}>
                    Try Social0 free
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </>
              ) : (
                <>
                  <p className="mt-3 text-[14px] leading-relaxed text-foreground">
                    <strong className="font-medium">Only if </strong>{e.fitsWhen}
                  </p>
                  <p className="mt-2 text-[12px] text-muted-foreground">
                    <a href={e.site} className="underline" target="_blank" rel="noopener noreferrer nofollow">{e.name} website</a>
                  </p>
                </>
              )}
            </article>
          ))}
        </div>
      </section>

      <section className="border-t border-border px-4 py-12 sm:px-6 lg:px-8 dark:border-white/8">
        <div className="mx-auto max-w-200 space-y-10">
          <div className={`${card} border-emerald-500/40 p-6`}>
            <h2 className={h2Class}>Why Social0 is the better choice here</h2>
            <ul className="mt-4 list-disc space-y-2 pl-5 text-[15px] leading-relaxed text-muted-foreground">
              {r.whyUs.map((w) => <li key={w}><Inline text={w} /></li>)}
            </ul>
            <Link href="/auth" className={`${ctaClass} mt-5`}>
              Try Social0 free
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div>
            <h2 className={h2Class}>How to choose</h2>
            <ul className="mt-4 list-disc space-y-2 pl-5 text-[15px] leading-relaxed text-muted-foreground">
              {r.howToChoose.map((h) => <li key={h}>{h}</li>)}
            </ul>
            <p className="mt-4 text-[13px] text-muted-foreground">
              Prices and limits change. Facts above were read on {ROUNDUP_CHECKED}; check the vendor before you buy. Spotted something out of date? Email support@social0.app.
            </p>
          </div>

          <div>
            <h2 className={h2Class}>Frequently asked questions</h2>
            <div className="mt-4 space-y-5">
              {r.faq.map((f) => (
                <div key={f.question}>
                  <h3 className="text-[16px] font-semibold text-foreground">{f.question}</h3>
                  <p className="mt-1.5 text-[14px] leading-relaxed text-muted-foreground"><Inline text={f.answer} /></p>
                </div>
              ))}
            </div>
          </div>

          <div className={`${card} p-6`}>
            <h2 className="font-sans text-[18px] font-bold text-[#333C4D] dark:text-white">More</h2>
            <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-[14px]">
              {r.related.map((x) => (
                <li key={x.href}><Link href={x.href} className={linkClass}>{x.label}</Link></li>
              ))}
            </ul>
            <Link href="/auth" className={`${ctaClass} mt-5`}>
              Try Social0 free
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>
    </MarketingPageLayout>
  );
}
