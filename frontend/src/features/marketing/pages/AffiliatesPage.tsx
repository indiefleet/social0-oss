import { LandingHeader } from "@/components/landing/LandingHeader";
import { LandingFooter } from "@/components/landing/LandingFooter";

const linkClass =
  "text-emerald-600 hover:text-emerald-700 underline dark:text-emerald-400 dark:hover:text-emerald-300";

const APPLY_URL =
  "mailto:support@social0.app?subject=Social0%20affiliate%20application&body=Name%3A%0AWhere%20you%20publish%20(link)%3A%0AAudience%20size%3A%0AHow%20you%27d%20show%20Social0%3A";

const TERMS = [
  "30% of every payment from customers you refer, for their first 12 months.",
  "Covers Creator and Agency, monthly or yearly, and Agency extra accounts.",
  "Your link is social0.app/?ref=yourname (any page works). We credit the customer to you when your link is the first one they used before signing up.",
  "Commission is earned on the amount actually paid, after refunds and chargebacks. A refunded payment is taken back from your balance.",
  "Paid monthly by PayPal or Wise, 30 days after the customer's payment, once your balance reaches $50.",
  "You can't refer yourself or your own accounts, bid on the Social0 name in ads, post your link on coupon sites, or send unsolicited messages.",
  "Say you earn a commission wherever you share the link.",
  "We can end the program or change these terms with 30 days' notice; commissions you already earned are still paid.",
];

const FITS = [
  {
    title: "n8n and automation consultants",
    body: "Your clients want posts to go out from a workflow. Social0 has a REST API, webhooks, an MCP server and a CLI on every plan, so the posting step is one HTTP node.",
  },
  {
    title: "MCP and AI-agent YouTubers",
    body: "Show an agent posting to X, LinkedIn, Instagram, TikTok and five more networks from Claude, ChatGPT or Cursor. The hosted server is one URL with a sign-in, and the free plan is enough for a demo.",
  },
  {
    title: "Social media coaches",
    body: "Your students post the same content to many accounts. Creator is $29/month for 15 accounts with unlimited posts, and Agency $59/month for 59.",
  },
];

export default function AffiliatesPage() {
  return (
    <div className="landing landing-page min-h-screen flex flex-col bg-background text-foreground">
      {/* Draft: kept out of search and the sitemap until the terms are final. */}
      <meta name="robots" content="noindex, nofollow" />
      <title>Social0 affiliate program: 30% for 12 months</title>
      <LandingHeader />
      <main className="flex-1 max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 w-full">
        <h1 className="font-serif font-bold text-[clamp(28px,4vw,40px)] leading-tight text-foreground mb-5">
          Earn 30% for 12 months on every customer you send
        </h1>
        <p className="text-base text-muted-foreground mb-10">
          Social0 is a social media scheduler with an API, MCP server and CLI.
          If your audience automates their posting, runs AI agents, or manages
          many accounts, you can earn a share of what they pay.
        </p>

        <section className="mb-12">
          <h2 className="font-serif font-semibold text-xl sm:text-2xl text-foreground mb-5">
            Who it's for
          </h2>
          <div className="grid gap-4 sm:grid-cols-3">
            {FITS.map((f) => (
              <div key={f.title} className="rounded-xl border border-border p-5">
                <h3 className="font-semibold text-foreground mb-2">{f.title}</h3>
                <p className="text-sm leading-relaxed text-muted-foreground">{f.body}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mb-12">
          <h2 className="font-serif font-semibold text-xl sm:text-2xl text-foreground mb-3">
            What you can earn
          </h2>
          <p className="text-base leading-relaxed text-muted-foreground">
            One agency on Agency monthly ($59) earns you $17.70 a month, or
            $212.40 over 12 months. Ten creators on Creator monthly ($29) earn
            you $87 a month.
          </p>
        </section>

        <section className="mb-12">
          <h2 className="font-serif font-semibold text-xl sm:text-2xl text-foreground mb-4">
            Terms
          </h2>
          <ul className="space-y-3">
            {TERMS.map((t) => (
              <li key={t} className="flex gap-3 text-base leading-relaxed text-foreground">
                <span className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-foreground/40" aria-hidden />
                {t}
              </li>
            ))}
          </ul>
        </section>

        <section>
          <h2 className="font-serif font-semibold text-xl sm:text-2xl text-foreground mb-3">
            Apply
          </h2>
          <p className="text-base leading-relaxed text-muted-foreground">
            Email us where you publish and how you'd show Social0. We reply
            within two working days with your link and a free Agency account
            to make your content with.{" "}
            <a href={APPLY_URL} className={linkClass}>
              Apply by email
            </a>
          </p>
        </section>
      </main>
      <LandingFooter />
    </div>
  );
}
