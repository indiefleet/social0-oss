/** Pure helpers for the Instagram font, username, line-break and best-time free tools. */

// ---------- Fonts ----------
type Alpha = { upper: number; lower: number; digit?: number; holes?: Record<string, number> };
const A = (upper: number, lower: number, digit?: number, holes?: Record<string, number>): Alpha => ({ upper, lower, digit, holes });

const ALPHAS: { id: string; label: string; a: Alpha }[] = [
  { id: "bold", label: "Bold", a: A(0x1d5d4, 0x1d5ee, 0x1d7ec) },
  { id: "italic", label: "Italic", a: A(0x1d608, 0x1d622) },
  { id: "boldItalic", label: "Bold italic", a: A(0x1d63c, 0x1d656) },
  { id: "serifBold", label: "Serif bold", a: A(0x1d400, 0x1d41a, 0x1d7ce) },
  { id: "serifItalic", label: "Serif italic", a: A(0x1d434, 0x1d44e, undefined, { h: 0x210e }) },
  { id: "script", label: "Script", a: A(0x1d49c, 0x1d4b6, undefined, { B: 0x212c, E: 0x2130, F: 0x2131, H: 0x210b, I: 0x2110, L: 0x2112, M: 0x2133, R: 0x211b, e: 0x212f, g: 0x210a, o: 0x2134 }) },
  { id: "boldScript", label: "Bold script", a: A(0x1d4d0, 0x1d4ea) },
  { id: "gothic", label: "Gothic", a: A(0x1d504, 0x1d51e, undefined, { C: 0x212d, H: 0x210c, I: 0x2111, R: 0x211c, Z: 0x2128 }) },
  { id: "boldGothic", label: "Bold gothic", a: A(0x1d56c, 0x1d586) },
  { id: "double", label: "Double-struck", a: A(0x1d538, 0x1d552, 0x1d7d8, { C: 0x2102, H: 0x210d, N: 0x2115, P: 0x2119, Q: 0x211a, R: 0x211d, Z: 0x2124 }) },
  { id: "sans", label: "Sans", a: A(0x1d5a0, 0x1d5ba, 0x1d7e2) },
  { id: "mono", label: "Monospace", a: A(0x1d670, 0x1d68a, 0x1d7f6) },
  { id: "circled", label: "Bubble", a: A(0x24b6, 0x24d0) },
  { id: "squared", label: "Squared", a: A(0x1f130, 0x1f130) },
  { id: "full", label: "Wide", a: A(0xff21, 0xff41, 0xff10) },
];

function map(text: string, { upper, lower, digit, holes }: Alpha): string {
  return [...text]
    .map((c) => {
      if (holes?.[c]) return String.fromCodePoint(holes[c]);
      const cp = c.codePointAt(0)!;
      if (cp >= 65 && cp <= 90) return String.fromCodePoint(upper + cp - 65);
      if (cp >= 97 && cp <= 122) return String.fromCodePoint(lower + cp - 97);
      if (digit !== undefined && cp >= 48 && cp <= 57) return String.fromCodePoint(digit + cp - 48);
      return c;
    })
    .join("");
}

const SMALL_CAPS = "ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀsᴛᴜᴠᴡxʏᴢ";
const FLIP = "ɐqɔpǝɟƃɥᴉɾʞlɯuodbɹsʇnʌʍxʎz";
const lowerMap = (text: string, to: string) =>
  [...text].map((c) => (/[a-z]/i.test(c) ? to[c.toLowerCase().charCodeAt(0) - 97] : c)).join("");
const marks = (text: string, m: string) => [...text].map((c) => (/\s/.test(c) ? c : c + m)).join("");

export type FontResult = { id: string; label: string; text: string };

export function allFonts(text: string): FontResult[] {
  const out: FontResult[] = ALPHAS.map(({ id, label, a }) => ({ id, label, text: map(text, a) }));
  out.push(
    { id: "smallcaps", label: "Small caps", text: lowerMap(text, SMALL_CAPS) },
    { id: "flip", label: "Upside down", text: [...lowerMap(text, FLIP)].reverse().join("") },
    { id: "underline", label: "Underline", text: marks(text, "̲") },
    { id: "strike", label: "Strikethrough", text: marks(text, "̶") },
    { id: "slash", label: "Slashed", text: marks(text, "̷") },
  );
  return out;
}

// ---------- Usernames ----------
const PREFIX = ["the", "its", "real", "hey", "mr", "ms", "just", "iam", "official", "team"];
const SUFFIX = ["hq", "studio", "daily", "co", "official", "world", "club", "lab", "page", "online", "society"];

export const IG_USERNAME = /^(?!.*\.\.)[a-z0-9._]{1,30}$/;

/** Seeded so Shuffle gives a new list, tests stay stable. */
export function usernameIdeas(name: string, niche: string, seed = 1, n = 30): string[] {
  const clean = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().split(" ").filter(Boolean);
  const base = clean(name);
  const nic = clean(niche);
  if (!base.length) return [];
  let st = seed * 2654435761;
  const rnd = (k: number) => {
    st = (st * 1664525 + 1013904223) >>> 0;
    return st % k;
  };
  const b = base.join(""), bd = base.join("."), bu = base.join("_");
  const n1 = nic[0];
  const pre = () => PREFIX[rnd(PREFIX.length)];
  const suf = () => SUFFIX[rnd(SUFFIX.length)];
  const digit = () => String(1 + rnd(99));
  const makers: (() => string)[] = [
    () => b,
    () => bd,
    () => bu,
    () => pre() + b,
    () => b + suf(),
    () => `${b}.${suf()}`,
    () => `${pre()}_${bu}`,
    () => `${b}_${digit()}`,
    () => `${b}${digit()}`,
    ...(n1 ? [() => `${b}.${n1}`, () => `${b}_${n1}`, () => `${n1}by${b}`, () => `${n1}.${b}`, () => `${b}${n1}`, () => `${n1}_with_${b}`, () => `${b}.${n1}.${suf()}`] : []),
  ];
  const seen = new Set<string>();
  for (let i = 0; i < 400 && seen.size < n; i++) {
    const u = makers[i < makers.length ? i : rnd(makers.length)]();
    if (IG_USERNAME.test(u)) seen.add(u);
  }
  return [...seen];
}

// ---------- Line breaks ----------
const SPACER = "⠀";
/** Blank lines become a line holding one invisible braille blank so Instagram keeps them. */
export const withSpacers = (text: string) =>
  text.replace(/\r\n?/g, "\n").split("\n").map((l) => (l.trim() === "" ? SPACER : l.replace(/[ \t]+$/, ""))).join("\n");

// ---------- Best time to post ----------
export type Windows = [number, number][]; // [startHour, endHour) in the audience's local 24h time
export type BestTimePlatform = { id: string; name: string; days: (Windows | null)[] }; // Mon..Fri
const W = (...r: [number, number][]) => r;

/** Source: Sprout Social best-times study (data 2025-11-27..2026-02-27). null = not listed. */
export const BEST_TIMES: BestTimePlatform[] = [
  { id: "instagram", name: "Instagram", days: [W([14, 16]), W([13, 19]), W([12, 21], [23, 24]), W([12, 14]), null] },
  { id: "tiktok", name: "TikTok", days: [W([15, 17]), W([14, 18]), W([13, 20]), W([13, 17]), W([15, 17])] },
  { id: "linkedin", name: "LinkedIn", days: [W([13, 14]), W([11, 17]), W([11, 16]), W([11, 12], [13, 17]), W([11, 12], [13, 14])] },
  { id: "x", name: "X (Twitter)", days: [W([14, 15], [17, 18]), W([12, 18]), W([12, 18]), W([12, 18]), null] },
  { id: "facebook", name: "Facebook", days: [W([12, 13]), W([12, 20]), W([12, 20]), W([12, 14], [20, 21]), null] },
];

export const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];

function offsetMin(tz: string, at: Date): number {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" })
      .formatToParts(at).map((x) => [x.type, +x.value]),
  );
  return (Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - at.getTime()) / 60000;
}

/** Instant at which the wall clock in `tz` reads the given date and hour (reference week of 2026-01-05, a Monday). */
export function wallToInstant(tz: string, dayIdx: number, hour: number): Date {
  const guess = Date.UTC(2026, 0, 5 + dayIdx, hour);
  const first = guess - offsetMin(tz, new Date(guess)) * 60000;
  return new Date(guess - offsetMin(tz, new Date(first)) * 60000);
}

/** "Mon 11:30 PM to Tue 1:30 AM" for one window, shown in `viewTz`. */
export function formatWindow(audienceTz: string, viewTz: string, dayIdx: number, [s, e]: [number, number]): string {
  const f = (d: Date) => {
    const p = Object.fromEntries(
      new Intl.DateTimeFormat("en-US", { timeZone: viewTz, weekday: "short", hour: "numeric", minute: "2-digit", hour12: true })
        .formatToParts(d).map((x) => [x.type, x.value]),
    );
    return [p.weekday, `${p.hour}:${p.minute} ${p.dayPeriod}`];
  };
  const [da, ta] = f(wallToInstant(audienceTz, dayIdx, s));
  const [db, tb] = f(wallToInstant(audienceTz, dayIdx, e));
  return da === db ? `${da} ${ta} to ${tb}` : `${da} ${ta} to ${db} ${tb}`;
}
