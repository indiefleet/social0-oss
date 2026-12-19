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
import { BEST_TIME, INSTAGRAM_FONTS, LINKEDIN_FONTS, X_FONTS, YOUTUBE_TITLE_CHECKER, YOUTUBE_TAG_GENERATOR, INSTAGRAM_HANDLE_CHECKER, TIKTOK_HANDLE_CHECKER, INSTAGRAM_LINE_BREAKS, INSTAGRAM_USERNAMES, freeToolPath, type StandaloneTool } from "@/lib/content/free-tools-standalone";
import { BEST_TIMES, DAY_NAMES, HANDLE_MAX, YT_TAG_LIMIT, allFonts, checkHandle, formatWindow, parseTags, suggestTags, tagCost, tagProblems, titleChecks, usernameIdeas, withSpacers, xWeightedLength } from "@/lib/text-tools";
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
  ["x-font-generator", "X font generator"],
  ["linkedin-font-generator", "LinkedIn font generator"],
  ["youtube-title-checker", "YouTube title checker"],
  ["youtube-tag-generator", "YouTube tag generator"],
  ["instagram-handle-checker", "Instagram handle checker"],
  ["tiktok-username-checker", "TikTok username checker"],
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
          <h2 className="font-serif text-[22px] font-bold">Post it to 10 networks from one place</h2>
          <p className="text-[14px] text-muted-foreground">Social0 schedules Instagram, TikTok, X, LinkedIn, YouTube, Facebook, Threads, Pinterest, Bluesky and Mastodon, with API, MCP and CLI on every plan. Free for 3 accounts.</p>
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

function NetworkFontPage({ T, draftKey, keywords, guide, counters }: { T: StandaloneTool; draftKey: string; keywords: string[]; guide: Guide; counters: (text: string) => ReactNode }) {
  const [text, setText] = useState("Your text here");
  useToolDraft<string>(draftKey, text, setText);
  const { copied, copy, schedule } = useActions(T.slug);
  const id = useId();
  const fonts = useMemo(() => allFonts(text || "Your text here"), [text]);
  return (
    <Shell t={T} keywords={keywords} guide={guide}>
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
        <div className={cn(card, "lg:sticky lg:top-20")}>
          <label htmlFor={id} className="text-[14px] font-semibold">Your text</label>
          <textarea id={id} value={text} onChange={(e) => setText(e.target.value)} rows={4} className={inputCls} />
          <p className="text-[12px] text-muted-foreground">{counters(text)}</p>
          <button type="button" className={ghost} onClick={() => schedule(text)}>Schedule this post free →</button>
        </div>
        <ul className="grid gap-2 sm:grid-cols-2">
          {fonts.map((f) => (
            <li key={f.id} className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card px-3.5 py-2.5">
              <span className="min-w-0">
                <span className="block text-[11px] uppercase tracking-wide text-muted-foreground">{f.label}</span>
                <span className="block break-words text-[17px]">{f.text}</span>
                <span className="block text-[11px] text-muted-foreground">{counters(f.text)}</span>
              </span>
              <button type="button" className={ghost} onClick={() => copy(f.id, f.text)}>{copied === f.id ? "Copied" : "Copy"}</button>
            </li>
          ))}
        </ul>
      </div>
    </Shell>
  );
}

const over = (n: number, max: number) => (n > max ? "font-bold text-red-600" : "font-semibold");

export function XFontPage() {
  return (
    <NetworkFontPage
      T={X_FONTS}
      draftKey="x-fonts"
      keywords={["twitter font generator", "x font generator", "twitter fonts", "bold text for twitter", "fancy text for x"]}
      counters={(t) => <>X count: <b className={over(xWeightedLength(t), 280)}>{xWeightedLength(t)}</b> / 280</>}
      guide={[
        { title: "Where these fonts work on X", body: <><p>Posts, replies, your bio and your display name accept them. They are Unicode characters, so they copy and paste as text and show the same on iPhone, Android and the web.</p><p>They do not work in your @handle, which only allows letters, numbers and underscores.</p></> },
        { title: "Why the count goes up", body: <><p>X weighs each character: basic Latin letters count as 1 and most other characters count as 2. Styled letters live outside basic Latin, so a styled word costs double. A 280-character post can hold only about 140 styled letters, which is why one styled hook line plus plain text works better than a fully styled post.</p></> },
        { title: "What to style", body: <><p>Bold or sans bold for the first line of a thread, a name or a number you want the eye to land on. Leave hashtags, links and mentions plain so they stay clickable and searchable. If you post the same idea on LinkedIn and Instagram, Social0 lets you tweak the text for each network before it goes out.</p></> },
      ]}
    />
  );
}

export function LinkedInFontPage() {
  return (
    <NetworkFontPage
      T={LINKEDIN_FONTS}
      draftKey="linkedin-fonts"
      keywords={["linkedin font generator", "linkedin fonts", "bold text for linkedin", "linkedin headline fonts", "fancy text for linkedin"]}
      counters={(t) => (
        <>
          Headline: <b className={over([...t].length, 220)}>{[...t].length}</b> / 220 · Post: <b className={over([...t].length, 3000)}>{[...t].length}</b> / 3,000
        </>
      )}
      guide={[
        { title: "Where these fonts work on LinkedIn", body: <><p>Your headline, About section, posts, comments and messages accept them. They are Unicode characters, so they paste as text and keep their look on desktop and mobile.</p></> },
        { title: "Use them lightly", body: <><p>A bold hook line or a short name reads well. A whole paragraph in script or gothic does not, and screen readers may spell it out letter by letter. Keep the words you want to be found for, such as your job title, in plain text.</p></> },
        { title: "Need bold in the middle of a post?", body: <><p>Use the <Link href={freeToolPath("linkedin-text-formatter")} className="underline">LinkedIn text formatter</Link>: select just the words you want, press Bold, and copy the whole post. Then schedule it with Social0 along with your other networks.</p></> },
      ]}
    />
  );
}

export function YouTubeTitleCheckerPage() {
  const T = YOUTUBE_TITLE_CHECKER;
  const [title, setTitle] = useState("");
  useToolDraft<string>("youtube-title", title, setTitle);
  const id = useId();
  const c = useMemo(() => titleChecks(title), [title]);
  const rows: [boolean, string][] = [
    [!c.overLimit, `Within 100 characters (${c.length})`],
    [!c.cutOffAt60, "Fully visible if search cuts titles near 60 characters"],
    [c.allCapsWords <= 1, c.allCapsWords <= 1 ? "At most one all-caps word" : `${c.allCapsWords} all-caps words can read as shouting`],
    [c.shoutyRatio < 0.5, "Less than half of the letters are capitals"],
    [c.hasNumber, "Has a number (optional, often helps a list or result title)"],
  ];
  return (
    <Shell
      t={T}
      keywords={["youtube title checker", "youtube title length", "youtube title character limit", "youtube title preview"]}
      guide={[
        { title: "Length and cut-off", body: <><p>YouTube accepts 100 characters. That is the hard limit; what viewers see is shorter. Search results, the home feed and the mobile app each show a different number of characters, and wide letters such as W and M take more room than I and l. Around 60 characters is a common safe length, so the preview below is an estimate.</p></> },
        { title: "Write for the front of the title", body: <><p>Put the words that describe the video, and that people would type, first. Brand names and series labels can go at the end. If the title makes a promise, the first minute of the video has to keep it.</p></> },
        { title: "Titles for Shorts too", body: <><p>Shorts show a short title over the video, so a tighter title works there. Social0 can upload one video to YouTube Shorts, TikTok and Instagram Reels together, with a different title or caption for each.</p></> },
      ]}
    >
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className={card}>
          <label htmlFor={id} className="text-[14px] font-semibold">Your title</label>
          <textarea id={id} value={title} onChange={(e) => setTitle(e.target.value)} rows={3} className={inputCls} placeholder="How I scheduled 30 days of posts in 20 minutes" />
          <p className="text-[12px] text-muted-foreground">Length: <b className={over(c.length, 100)}>{c.length}</b> / 100</p>
        </div>
        <div className={card}>
          <h2 className="text-[14px] font-semibold">Preview (about 60 characters)</h2>
          <p className="break-words rounded-lg border border-border bg-background px-3 py-2 text-[15px] font-semibold">{c.shown || "Your title appears here"}</p>
          <ul className="space-y-1 text-[13px]">
            {title.trim() && rows.map(([ok, label]) => (
              <li key={label} className={ok ? "text-emerald-700 dark:text-emerald-400" : "text-amber-700 dark:text-amber-400"}>{ok ? "✓" : "!"} {label}</li>
            ))}
          </ul>
        </div>
      </div>
    </Shell>
  );
}

function HandleCheckerPage({ T, network, url, keywords, guide }: { T: StandaloneTool; network: "instagram" | "tiktok"; url: (h: string) => string; keywords: string[]; guide: Guide }) {
  const [raw, setRaw] = useState("");
  useToolDraft<string>(`${network}-handle`, raw, setRaw);
  const id = useId();
  const r = useMemo(() => checkHandle(raw, network), [raw, network]);
  const label = network === "instagram" ? "Instagram" : "TikTok";
  return (
    <Shell t={T} keywords={keywords} guide={guide}>
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className={card}>
          <label htmlFor={id} className="text-[14px] font-semibold">{label} username</label>
          <input id={id} value={raw} onChange={(e) => setRaw(e.target.value)} placeholder="@yourname" autoCapitalize="none" autoCorrect="off" spellCheck={false} className={inputCls} />
          <p className="text-[12px] text-muted-foreground">Length: <b className={over(r.length, HANDLE_MAX[network])}>{r.length}</b> / {HANDLE_MAX[network]}</p>
        </div>
        <div className={card}>
          <h2 className="text-[14px] font-semibold">Result</h2>
          {!r.handle ? (
            <p className="text-[13px] text-muted-foreground">Type a username to check it.</p>
          ) : (
            <ul className="space-y-1 text-[13px]" aria-live="polite">
              {r.errors.map((e) => <li key={e} className="text-red-600">✗ {e}</li>)}
              {r.warnings.map((w) => <li key={w} className="text-amber-700 dark:text-amber-400">! {w}</li>)}
              {r.ok && <li className="text-emerald-700 dark:text-emerald-400">✓ Format looks valid. This does not mean the name is free.</li>}
            </ul>
          )}
          {r.ok && (
            <a className={ghost} href={url(r.handle)} target="_blank" rel="noopener noreferrer">Open on {label} to see if it is taken →</a>
          )}
        </div>
      </div>
    </Shell>
  );
}

export function InstagramHandleCheckerPage() {
  return (
    <HandleCheckerPage
      T={INSTAGRAM_HANDLE_CHECKER}
      network="instagram"
      url={(h) => `https://www.instagram.com/${h}/`}
      keywords={["instagram handle checker", "instagram username checker", "instagram username rules", "instagram username length"]}
      guide={[
        { title: "What this checks", body: <><p>The format only: the characters in the name, its length and where periods sit. It never contacts Instagram, so it cannot say whether a name is available.</p></> },
        { title: "Picking a handle people can type", body: <><p>Say it out loud. If you have to spell it, people will mistype it. Skip long strings of digits and doubled underscores, and keep it short enough not to be cut off in comments. Need ideas? Try the <Link href={freeToolPath("instagram-username-generator")} className="underline">Instagram username generator</Link>.</p></> },
        { title: "Match your other networks", body: <><p>Once you have the name, claim it on TikTok, X and YouTube too. Social0 then posts to all of them from one place.</p></> },
      ]}
    />
  );
}

export function TikTokUsernameCheckerPage() {
  return (
    <HandleCheckerPage
      T={TIKTOK_HANDLE_CHECKER}
      network="tiktok"
      url={(h) => `https://www.tiktok.com/@${h}`}
      keywords={["tiktok username checker", "tiktok handle checker", "tiktok username rules", "tiktok username length"]}
      guide={[
        { title: "What this checks", body: <><p>The format only: the characters in the name, its length and the period rule. It never contacts TikTok, so it cannot say whether a name is available.</p></> },
        { title: "Picking a username", body: <><p>Short, easy to say and close to the name you use elsewhere beats a clever one. Your username is also the link people share, so avoid characters that are hard to read aloud.</p></> },
        { title: "Match your other networks", body: <><p>Claim the same name on Instagram, X and YouTube while you are here. Social0 then posts to all of them from one place.</p></> },
      ]}
    />
  );
}

export function YouTubeTagGeneratorPage() {
  const T = YOUTUBE_TAG_GENERATOR;
  const [title, setTitle] = useState("");
  const [tags, setTags] = useState("");
  const [edited, setEdited] = useState(false);
  useToolDraft<string>("youtube-tag-title", title, setTitle);
  const a = useId();
  const b = useId();
  const { copied, copy } = useActions(T.slug);
  const onTitle = (v: string) => {
    setTitle(v);
    if (!edited) setTags(suggestTags(v).join(", "));
  };
  const list = useMemo(() => parseTags(tags), [tags]);
  const cost = tagCost(list);
  const problems = tagProblems(list);
  return (
    <Shell
      t={T}
      keywords={["youtube tag generator", "youtube tags", "youtube tag counter", "youtube tags character limit"]}
      guide={[
        { title: "The 500-character limit", body: <><p>YouTube allows 500 characters in total across all tags. A tag that contains a space counts 2 extra, and tags over 100 characters, duplicates and single-character tags are dropped without an error. The counter on this page follows those rules.</p></> },
        { title: "Do tags matter?", body: <><p>Less than most guides say. YouTube Help states that tags play a minimal role in discovery, and that your title, thumbnail and description matter more. Use tags for spelling variants and clear topic words, then put your effort into the title. Try the <Link href={freeToolPath("youtube-title-checker")} className="underline">YouTube title checker</Link>.</p></> },
        { title: "Where to paste them", body: <><p>In YouTube Studio open the video, press Show more and paste the comma-separated list into Tags. Social0 can also set tags when it uploads and schedules a video for you.</p></> },
      ]}
    >
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className={card}>
          <label htmlFor={a} className="text-[14px] font-semibold">Video title or topic</label>
          <input id={a} value={title} onChange={(e) => onTitle(e.target.value)} placeholder="How I scheduled 30 days of posts in 20 minutes" className={inputCls} />
          <label htmlFor={b} className="text-[14px] font-semibold">Tags (comma separated, edit freely)</label>
          <textarea id={b} value={tags} onChange={(e) => { setTags(e.target.value); setEdited(true); }} rows={6} className={inputCls} />
          <p className="text-[12px] text-muted-foreground">{list.length} tags · <b className={over(cost, YT_TAG_LIMIT)}>{cost}</b> / {YT_TAG_LIMIT} characters</p>
          {!!problems.tooLong.length && <p className="text-[12px] text-red-600">{problems.tooLong.length} tag(s) over 100 characters will be dropped.</p>}
          {!!problems.single.length && <p className="text-[12px] text-amber-700 dark:text-amber-400">Single-character tags are dropped: {problems.single.join(", ")}</p>}
          <button type="button" className={primary} disabled={!list.length} onClick={() => copy("tags", list.join(", "))}>{copied === "tags" ? "Copied" : "Copy tags"}</button>
        </div>
        <div className={card}>
          <h2 className="text-[14px] font-semibold">Your tags</h2>
          {list.length ? (
            <ul className="flex flex-wrap gap-2">
              {list.map((t) => <li key={t} className="rounded-full border border-border bg-background px-3 py-1 text-[13px]">{t}</li>)}
            </ul>
          ) : (
            <p className="text-[13px] text-muted-foreground">Type a title to get tags.</p>
          )}
        </div>
      </div>
    </Shell>
  );
}
