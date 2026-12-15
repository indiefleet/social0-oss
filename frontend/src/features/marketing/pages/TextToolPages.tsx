import { useId, useMemo, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import Link from "@/components/AppLink";
import { ToolHero } from "@/components/landing/ToolHero";
import { MarketingPageLayout } from "@/components/landing/MarketingPageLayout";
import { SeoHead } from "@/components/seo/SeoHead";
import { PseoJsonLd } from "@/components/seo/PseoJsonLd";
import { useSession } from "@/lib/auth-client";
import { signInUrl } from "@/lib/sign-in-url";
import { absoluteUrl } from "@/lib/seo";
import { databullGoal } from "@/lib/databull";
import { postEverywhere } from "@/lib/tool-handoff";
import { useToolDraft } from "@/lib/use-tool-draft";
import { FREE_TOOLS_PATH } from "@/lib/content/free-tools";
import { BEST_TIME, INSTAGRAM_FONTS, INSTAGRAM_LINE_BREAKS, INSTAGRAM_USERNAMES, freeToolPath, type StandaloneTool } from "@/lib/content/free-tools-standalone";
import { BEST_TIMES, DAY_NAMES, allFonts, formatWindow, usernameIdeas, withSpacers } from "@/lib/text-tools";
import { cn } from "@/lib/utils";

const card = "flex min-w-0 flex-col gap-3 rounded-2xl border border-border bg-card p-4 sm:p-5";
const inputCls = "w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-[15px] focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50";
const primary = "inline-flex items-center rounded-lg bg-emerald-500 px-4 py-2.5 text-[14px] font-bold text-emerald-950 hover:bg-emerald-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50";
const ghost = "inline-flex items-center rounded-lg border border-border px-3 py-2 text-[13px] font-semibold hover:border-foreground/40";

type Guide = { title: string; body: ReactNode }[];

const RELATED: [string, string][] = [
  ["instagram-font-generator", "Instagram font generator"],
  ["instagram-username-generator", "Instagram username generator"],
  ["instagram-line-break-generator", "Instagram line break generator"],
  ["best-time-to-post", "Best time to post"],
  ["linkedin-text-formatter", "LinkedIn text formatter"],
  ["instagram-grid-maker", "Instagram grid maker"],
];

function Shell({ t, keywords, guide, children }: { t: StandaloneTool; keywords: string[]; guide: Guide; children: ReactNode }) {
  const { data: session } = useSession();
  const url = absoluteUrl(freeToolPath(t.slug));
  return (
    <MarketingPageLayout signedIn={!!session?.user}>
      <SeoHead title={t.metaTitle} description={t.metaDescription} path={freeToolPath(t.slug)} canonical={url} keywords={keywords} />
      <PseoJsonLd
        graphs={[
          { "@context": "https://schema.org", "@type": "WebApplication", name: t.name, url, description: t.metaDescription, applicationCategory: "UtilitiesApplication", operatingSystem: "Any", offers: { "@type": "Offer", price: "0", priceCurrency: "USD" } },
          { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [["Social0", absoluteUrl("/")], ["Free tools", absoluteUrl(FREE_TOOLS_PATH)], [t.name, url]].map(([name, item], i) => ({ "@type": "ListItem", position: i + 1, name, item })) },
          { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: t.faq.map((f) => ({ "@type": "Question", name: f.question, acceptedAnswer: { "@type": "Answer", text: f.answer } })) },
        ]}
      />
      <div className="mx-auto flex w-full max-w-[1120px] flex-col gap-8 px-4 py-10 sm:px-6 lg:px-8">
        <nav className="text-[12px] text-muted-foreground" aria-label="Breadcrumb">
          <Link href="/" className="hover:underline">Social0</Link> › <Link href={FREE_TOOLS_PATH} className="hover:underline">Free tools</Link> › {t.name}
        </nav>
        <ToolHero title={t.name} intro={t.intro} local />
        {children}
        <section className="grid max-w-[900px] gap-6">
          {guide.map((g) => (
            <div key={g.title}>
              <h2 className="mb-2 font-serif text-[24px] font-bold">{g.title}</h2>
              <div className="space-y-2 text-[15px] leading-relaxed text-muted-foreground">{g.body}</div>
            </div>
          ))}
        </section>
        <section className="grid gap-8 md:grid-cols-3">
          <div>
            <h2 className="mb-2 font-serif text-[24px] font-bold">How to use it</h2>
            <ol className="list-decimal space-y-1 pl-5 text-[14px] text-muted-foreground">{t.howTo.map((h) => <li key={h}>{h}</li>)}</ol>
          </div>
          <div>
            <h2 className="mb-2 font-serif text-[24px] font-bold">Good to know</h2>
            <ul className="list-disc space-y-1 pl-5 text-[14px] text-muted-foreground">{t.notes.map((n) => <li key={n}>{n}</li>)}</ul>
          </div>
          <div>
            <h2 className="mb-2 font-serif text-[24px] font-bold">More free tools</h2>
            <div className="flex flex-wrap gap-2">
              {RELATED.filter(([s]) => s !== t.slug).map(([s, l]) => (
                <Link key={s} href={freeToolPath(s)} className="rounded-full border border-border px-3 py-1 text-[13px] hover:border-foreground/40">{l}</Link>
              ))}
              <Link href={FREE_TOOLS_PATH} className="rounded-full border border-border px-3 py-1 text-[13px] hover:border-foreground/40">All free tools</Link>
            </div>
          </div>
        </section>
        <section className="max-w-[760px]">
          <h2 className="mb-3 font-serif text-[24px] font-bold">FAQ</h2>
          <div className="flex flex-col divide-y divide-border">
            {t.faq.map((f) => (
              <details key={f.question} className="py-3">
                <summary className="cursor-pointer text-[15px] font-semibold">{f.question}</summary>
                <p className="mt-2 text-[14px] text-muted-foreground">{f.answer}</p>
              </details>
            ))}
          </div>
        </section>
        <aside className="flex flex-col items-start gap-2 rounded-2xl border border-emerald-600/30 bg-emerald-500/5 p-5">
          <h2 className="font-serif text-[22px] font-bold">Post it to 9 networks from one place</h2>
          <p className="text-[14px] text-muted-foreground">Social0 schedules Instagram, TikTok, X, LinkedIn, YouTube, Facebook, Threads, Pinterest and Bluesky, with API, MCP and CLI on every plan. Free for 3 accounts.</p>
          <Link href="/pricing" className={primary} onClick={() => databullGoal("free_tool_cta", { tool: t.slug, where: "footer" })}>See pricing and start free</Link>
        </aside>
      </div>
    </MarketingPageLayout>
  );
}

/** Copy button + "Schedule this post" handoff shared by the text tools. */
function useActions(slug: string) {
  const { data: session } = useSession();
  const navigate = useNavigate();
  const [copied, setCopied] = useState<string | null>(null);
  const copy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      return;
    }
    setCopied(id);
    databullGoal("free_tool_copy", { tool: slug });
    window.setTimeout(() => setCopied(null), 1500);
  };
  const schedule = (text: string) => {
    databullGoal("free_tool_cta", { tool: slug });
    void postEverywhere({ text, from: slug }, !!session?.user, navigate, signInUrl);
  };
  return { copied, copy, schedule };
}

export function InstagramFontPage() {
  const T = INSTAGRAM_FONTS;
  const [text, setText] = useState("Your name here");
  useToolDraft<string>("instagram-fonts", text, setText);
  const { copied, copy, schedule } = useActions(T.slug);
  const id = useId();
  const fonts = useMemo(() => allFonts(text || "Your name here"), [text]);
  return (
    <Shell
      t={T}
      keywords={["instagram font generator", "instagram bio fonts", "cool text generator", "fancy fonts for instagram", "instagram fonts copy and paste"]}
      guide={[
        { title: "Where these fonts work", body: <><p>Anywhere that accepts plain text: the Instagram bio and Name field, captions, comments, story text and DMs, plus TikTok, X, LinkedIn, Facebook and WhatsApp. The styled letters are Unicode characters from the Mathematical Alphanumeric Symbols block, so they travel as text and survive copy and paste.</p><p>They do not work in the Instagram username, which only allows letters, numbers, periods and underscores.</p></> },
        { title: "Which style for what", body: <><p>Bold and sans bold are the easiest to read, so they suit a headline or a key phrase in a caption. Script and bold script look good for a name but get hard to read in a long line. Bubble and wide read as playful. Small caps and monospace give a clean, technical feel for a bio.</p><p>A simple rule: style your name and one tagline, leave everything else plain. Readers using screen readers, and Instagram search, treat styled letters as symbols rather than words, so a fully styled bio is harder to find and to hear.</p></> },
        { title: "Bio ideas", body: <><p>Name in bold, then one line of what you do, then one line of who it is for, then a call to action. For example a bold name, "Design tips for freelancers", and "New guide every Friday". Keep it under 150 characters and put the keyword people search for in the Name field, plain, because that field is searchable.</p></> },
      ]}
    >
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
        <div className={cn(card, "lg:sticky lg:top-20")}>
          <label htmlFor={id} className="text-[14px] font-semibold">Your text</label>
          <textarea id={id} value={text} onChange={(e) => setText(e.target.value)} rows={4} className={inputCls} />
          <p className="text-[12px] text-muted-foreground">Bio counter: <b className={text.length > 150 ? "text-red-600" : ""}>{[...text].length}</b> / 150 (before styling).</p>
          <button type="button" className={ghost} onClick={() => schedule(text)}>Schedule this post free →</button>
        </div>
        <ul className="grid gap-2 sm:grid-cols-2">
          {fonts.map((f) => (
            <li key={f.id} className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card px-3.5 py-2.5">
              <span className="min-w-0">
                <span className="block text-[11px] uppercase tracking-wide text-muted-foreground">{f.label}</span>
                <span className="block break-words text-[17px]">{f.text}</span>
              </span>
              <button type="button" className={ghost} onClick={() => copy(f.id, f.text)}>{copied === f.id ? "Copied" : "Copy"}</button>
            </li>
          ))}
        </ul>
      </div>
    </Shell>
  );
}

export function InstagramUsernamePage() {
  const T = INSTAGRAM_USERNAMES;
  const [name, setName] = useState("");
  const [niche, setNiche] = useState("");
  const [seed, setSeed] = useState(1);
  const { copied, copy } = useActions(T.slug);
  const a = useId();
  const b = useId();
  const ideas = useMemo(() => usernameIdeas(name, niche, seed), [name, niche, seed]);
  return (
    <Shell
      t={T}
      keywords={["instagram username generator", "instagram username ideas", "instagram name ideas", "aesthetic instagram usernames"]}
      guide={[
        { title: "How good usernames are built", body: <><p>Most memorable handles follow a few patterns: your name alone, your name plus what you do (anna.travel), a short prefix (the, its, real) or a short suffix (hq, studio, daily). The generator mixes those patterns with your words and drops anything that breaks Instagram's rules.</p></> },
        { title: "Tips for picking one", body: <><p>Say it out loud. If you have to spell it, people will mistype it. Skip long strings of digits and doubled underscores. Prefer periods or nothing over underscores, which are hard to see in an underlined link. Keep it under about 15 characters so it is not cut off in comments and tags.</p><p>For a business, the name people already know beats a clever one: customers search for it. If your exact name is taken, add what you do (studio, hq, daily) rather than random numbers.</p></> },
        { title: "Check it, then claim it", body: <><p>The Check link opens instagram.com/name. If Instagram says the page is not available, nobody has it yet. Claim it in Settings, and reserve the same name on TikTok, X and YouTube while you are at it. Once your handles match, Social0 can post to all of them at once.</p></> },
      ]}
    >
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
        <div className={card}>
          <label htmlFor={a} className="text-[14px] font-semibold">Your name or brand</label>
          <input id={a} value={name} onChange={(e) => setName(e.target.value)} placeholder="Anna Lee" className={inputCls} />
          <label htmlFor={b} className="text-[14px] font-semibold">What you post about (optional)</label>
          <input id={b} value={niche} onChange={(e) => setNiche(e.target.value)} placeholder="travel" className={inputCls} />
          <button type="button" className={primary} onClick={() => setSeed((s) => s + 1)}>Shuffle ideas</button>
        </div>
        <ul className="grid gap-2 sm:grid-cols-2">
          {!ideas.length && <li className="text-[14px] text-muted-foreground">Type a name to get 30 ideas.</li>}
          {ideas.map((u) => (
            <li key={u} className="flex items-center justify-between gap-2 rounded-xl border border-border bg-card px-3.5 py-2">
              <span className="min-w-0 break-all font-mono text-[14px]">@{u}</span>
              <span className="flex shrink-0 gap-1.5">
                <button type="button" className={ghost} onClick={() => copy(u, u)}>{copied === u ? "Copied" : "Copy"}</button>
                <a className={ghost} href={`https://www.instagram.com/${u}/`} target="_blank" rel="noopener noreferrer">Check</a>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </Shell>
  );
}

export function InstagramLineBreakPage() {
  const T = INSTAGRAM_LINE_BREAKS;
  const [text, setText] = useState("Designer & coffee fan\n\nTips for freelancers\n\nNew guide every Friday");
  useToolDraft<string>("instagram-line-breaks", text, setText);
  const { copied, copy, schedule } = useActions(T.slug);
  const id = useId();
  const out = withSpacers(text);
  const n = [...out].length;
  return (
    <Shell
      t={T}
      keywords={["instagram line break generator", "instagram bio line break", "instagram caption spacing", "instagram blank line"]}
      guide={[
        { title: "Why blank lines disappear", body: <><p>Instagram trims empty lines and trailing spaces when you save a bio or caption, mostly when the text is pasted from a computer or another app. A line that holds one invisible character is not empty, so it stays.</p></> },
        { title: "Make a bio easy to read", body: <><p>You have 150 characters, so each line has to earn its place. A common layout is: who you are, what you offer, who it is for, and one call to action, each on its own line. Blank lines between them make the bio scannable on a phone.</p><p>Captions allow 2,200 characters, but only the first line or two show before the more link. Put the hook first, then use blank lines to break the rest into short blocks.</p></> },
        { title: "If it does not stick", body: <><p>Instagram changes how it handles whitespace now and then. If the gaps vanish after saving, edit the bio in the phone app, where pressing return works as a line break, or use a line with a period or a dot instead of a fully empty one.</p></> },
      ]}
    >
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <div className={card}>
          <label htmlFor={id} className="text-[14px] font-semibold">Your bio or caption</label>
          <textarea id={id} value={text} onChange={(e) => setText(e.target.value)} rows={9} className={inputCls} />
          <p className="text-[12px] text-muted-foreground">
            <b className={n > 150 ? "text-amber-600" : ""}>{n}</b> characters. Bio limit 150, caption limit 2,200.
          </p>
          <div className="flex flex-wrap gap-3">
            <button type="button" className={primary} onClick={() => copy("o", out)}>{copied === "o" ? "Copied" : "Copy with line breaks"}</button>
            <button type="button" className={ghost} onClick={() => schedule(out)}>Schedule this post free →</button>
          </div>
        </div>
        <div className={cn(card, "bg-muted/60")}>
          <span className="text-[12px] font-bold uppercase tracking-wide text-muted-foreground">Preview</span>
          <p className="whitespace-pre-wrap break-words text-[14px] leading-relaxed">{out.replace(/⠀/g, " ")}</p>
        </div>
      </div>
    </Shell>
  );
}

const ZONES = ["America/New_York", "America/Chicago", "America/Denver", "America/Los_Angeles", "America/Sao_Paulo", "UTC", "Europe/London", "Europe/Paris", "Europe/Berlin", "Africa/Lagos", "Asia/Dubai", "Asia/Kolkata", "Asia/Singapore", "Asia/Tokyo", "Australia/Sydney"];

export function BestTimePage() {
  const T = BEST_TIME;
  const mine = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  const [platform, setPlatform] = useState("instagram");
  const [audience, setAudience] = useState("America/New_York");
  const [view, setView] = useState(mine);
  const p = BEST_TIMES.find((x) => x.id === platform)!;
  const zones = [...new Set([...ZONES, mine])];
  const sel = "rounded-xl border border-border bg-background px-3 py-2 text-[14px]";
  return (
    <Shell
      t={T}
      keywords={["best time to post on instagram", "best time to post on tiktok", "best time to post on linkedin", "best time to post on social media", "best time to post on x"]}
      guide={[
        { title: "How to use these times", body: <><p>The study counts engagement by the audience member's local time, so a window of 2 to 4 p.m. on Monday means 2 to 4 p.m. wherever the follower lives. If your audience sits in one zone, the table above shows that window in your own time. If it is spread across the world, pick the zone with the most followers, or post twice.</p></> },
        { title: "Why your own data wins", body: <><p>Averages cover every industry, so they flatten real peaks. Students, shift workers and B2B buyers are online at different hours. Treat the windows as a first guess: post in them for two to four weeks, then compare reach and saves against your usual hours. Social0's analytics shows how each post you published performed so you can see your own pattern.</p></> },
        { title: "Timing is the easy part", body: <><p>A good post at a slightly off time beats a weak post at the perfect time. Pick two or three windows you can keep, schedule a week at a time, and spend your effort on the hook. Scheduling is what makes the habit stick: you write once, the posts go out at the right local time without you being online.</p></> },
      ]}
    >
      <div className="grid gap-4">
        <div className="flex flex-wrap gap-3">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Platform">
            {BEST_TIMES.map((x) => (
              <button key={x.id} type="button" onClick={() => setPlatform(x.id)} aria-pressed={platform === x.id}
                className={cn("rounded-md px-3 py-1.5 text-[13px] font-medium", platform === x.id ? "bg-foreground text-background" : "border border-border text-muted-foreground hover:text-foreground")}>{x.name}</button>
            ))}
          </div>
          <label className="flex items-center gap-2 text-[13px]">Audience time zone
            <select className={sel} value={audience} onChange={(e) => setAudience(e.target.value)}>{zones.map((z) => <option key={z}>{z}</option>)}</select>
          </label>
          <label className="flex items-center gap-2 text-[13px]">Show in
            <select className={sel} value={view} onChange={(e) => setView(e.target.value)}>{zones.map((z) => <option key={z}>{z}</option>)}</select>
          </label>
        </div>
        <div className={card}>
          <h2 className="text-[18px] font-semibold">Best times to post on {p.name}</h2>
          <table className="w-full text-left text-[14px]">
            <thead><tr className="text-[12px] uppercase tracking-wide text-muted-foreground"><th className="py-1.5 pr-3">Day</th><th>Windows ({view})</th></tr></thead>
            <tbody className="divide-y divide-border">
              {DAY_NAMES.map((d, i) => (
                <tr key={d}>
                  <td className="py-2 pr-3 font-semibold align-top">{d}</td>
                  <td className="py-2">{p.days[i] ? p.days[i]!.map((w) => <div key={w[0]}>{formatWindow(audience, view, i, w)}</div>) : <span className="text-muted-foreground">Not listed in the study</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-[12px] text-muted-foreground">Source: Sprout Social, best times to post study (data 27 Nov 2025 to 27 Feb 2026, about 307,000 profiles). Windows are in the audience's local time. The study lists no weekend windows. <Link href="/dashboard/new" className="underline">Schedule at these times with Social0</Link>.</p>
        </div>
      </div>
    </Shell>
  );
}
