import { useState, type ReactNode } from "react";
import Link from "@/components/AppLink";
import { MarketingPageLayout } from "@/components/landing/MarketingPageLayout";
import { SeoHead } from "@/components/seo/SeoHead";
import { Button } from "@/components/ui/button";
import { DOCS_MCP_URL } from "@/lib/docs-url";
import {
  FREE_PLAN_FACTS,
  PAID_PLAN_LINE,
  getAgentSetup,
  type SetupBlock,
} from "@/lib/content/agent-setups";
import { parseInline } from "@/lib/rich-text";
import { absoluteUrl } from "@/lib/seo";
import { ArrowRight, Check, Copy } from "lucide-react";

const eyebrow =
  "mb-3 text-[11px] font-medium uppercase tracking-widest text-muted-foreground";
const h2Class =
  "font-sans text-[clamp(24px,3.4vw,32px)] font-bold leading-tight tracking-tight text-[#333C4D] dark:text-white";
const card = "rounded-2xl border border-border bg-card dark:border-white/10 dark:bg-[#1A1A1A]";
const codeInline = "rounded bg-muted px-1 text-[13px] text-foreground dark:bg-[#151515]";
const linkClass =
  "font-medium text-emerald-700 underline-offset-2 hover:underline dark:text-emerald-400";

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

function CodeBlock({ block }: { block: SetupBlock }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    void navigator.clipboard.writeText(block.code);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };
  return (
    <div>
      <p className="mb-2 text-[14px] font-semibold text-foreground">{block.label}</p>
      <div className="relative">
        <pre className="overflow-auto rounded-xl border border-border bg-[#0d1117] p-4 pr-24 text-[12px] leading-relaxed text-[#e6edf3] dark:border-white/10 sm:text-[13px]">
          <code>{block.code}</code>
        </pre>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          className="absolute right-3 top-3 gap-1.5"
          onClick={copy}
        >
          {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? "Copied" : "Copy"}
        </Button>
      </div>
      {block.note ? (
        <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">
          <Inline text={block.note} />
        </p>
      ) : null}
    </div>
  );
}

export default function AgentSetupPage({ slug }: { slug: string }) {
  const setup = getAgentSetup(slug);
  if (!setup) return null;
  const path = `/${setup.slug}`;

  return (
    <MarketingPageLayout showCta={false}>
      <SeoHead
        title={setup.metaTitle}
        description={setup.metaDescription}
        path={path}
        keywords={setup.keywords}
        canonical={absoluteUrl(path)}
      />

      <section className="px-4 pb-10 pt-14 sm:px-6 sm:pt-16 lg:px-8 lg:pt-20">
        <div className="mx-auto max-w-200">
          <p className={eyebrow}>Social0 setup for {setup.name}</p>
          <h1 className="font-sans text-[clamp(32px,5vw,48px)] font-bold leading-[1.1] tracking-tight text-[#333C4D] dark:text-white">
            {setup.heroHeadline}
          </h1>
          <p className="mt-5 text-[16px] leading-relaxed text-muted-foreground sm:text-[17px]">
            <Inline text={setup.heroSubheadline} />
          </p>
          <div className="mt-8 space-y-6">
            {setup.blocks.map((b) => (
              <CodeBlock key={b.label} block={b} />
            ))}
          </div>
          <p className="mt-6 text-[14px] leading-relaxed text-muted-foreground">
            Free plan includes MCP, API and CLI: 3 accounts, 10 posts, no credit card.{" "}
            <Link href="/pricing" className={linkClass}>See pricing</Link>
          </p>
        </div>
      </section>

      <section className="border-t border-border px-4 py-12 sm:px-6 lg:px-8 dark:border-white/8">
        <div className="mx-auto max-w-200">
          <h2 className={h2Class}>Setup in 3 steps</h2>
          <ol className="mt-5 list-decimal space-y-3 pl-5 text-[15px] leading-relaxed text-muted-foreground">
            {setup.steps.map((s) => (
              <li key={s}><Inline text={s} /></li>
            ))}
          </ol>
        </div>
      </section>

      <section className="border-t border-border px-4 py-12 sm:px-6 lg:px-8 dark:border-white/8">
        <div className="mx-auto max-w-200">
          <h2 className={h2Class}>Example prompts and what happens</h2>
          <div className="mt-6 space-y-4">
            {setup.prompts.map((p) => (
              <div key={p.prompt} className={`${card} p-5`}>
                <p className="text-[15px] font-medium text-foreground">“{p.prompt}”</p>
                <p className="mt-2 text-[14px] leading-relaxed text-muted-foreground">
                  <strong className="font-medium text-foreground">What happens: </strong>
                  <Inline text={p.result} />
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="border-t border-border px-4 py-12 sm:px-6 lg:px-8 dark:border-white/8">
        <div className="mx-auto max-w-200 space-y-10">
          <div>
            <h2 className={h2Class}>Sign-in and security</h2>
            <p className="mt-4 text-[15px] leading-relaxed text-muted-foreground">
              <Inline text={setup.auth} />
            </p>
          </div>

          <div>
            <h2 className={h2Class}>Free plan and limits</h2>
            <div className={`${card} mt-4 overflow-hidden`}>
              <table className="w-full text-left text-[14px]">
                <tbody>
                  {FREE_PLAN_FACTS.map(([k, v]) => (
                    <tr key={k} className="border-b border-border last:border-0 dark:border-white/10">
                      <th scope="row" className="w-1/3 px-4 py-3 font-medium text-foreground">{k}</th>
                      <td className="px-4 py-3 text-muted-foreground">{v}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-[14px] leading-relaxed text-muted-foreground">{PAID_PLAN_LINE}</p>
            <ul className="mt-4 list-disc space-y-2 pl-5 text-[14px] leading-relaxed text-muted-foreground">
              {setup.limits.map((l) => (
                <li key={l}><Inline text={l} /></li>
              ))}
            </ul>
          </div>

          <div>
            <h2 className={h2Class}>Frequently asked questions</h2>
            <div className="mt-4 space-y-5">
              {setup.faq.map((f) => (
                <div key={f.question}>
                  <h3 className="text-[16px] font-semibold text-foreground">{f.question}</h3>
                  <p className="mt-1.5 text-[14px] leading-relaxed text-muted-foreground">
                    <Inline text={f.answer} />
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className={`${card} p-6`}>
            <h2 className="font-sans text-[18px] font-bold text-[#333C4D] dark:text-white">More</h2>
            <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-[14px]">
              {setup.related.map((r) => (
                <li key={r.href}>
                  <Link href={r.href} className={linkClass}>{r.label}</Link>
                </li>
              ))}
              <li>
                <a href={DOCS_MCP_URL} className={linkClass} target="_blank" rel="noopener noreferrer">
                  MCP docs
                </a>
              </li>
            </ul>
            <Link
              href="/auth"
              className="mt-5 inline-flex items-center gap-2 rounded-[10px] bg-emerald-500 px-6 py-3 text-[15px] font-semibold text-[#04140c] hover:bg-emerald-400"
            >
              Start free
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>
    </MarketingPageLayout>
  );
}
