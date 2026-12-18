import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useParams, useSearchParams } from "react-router-dom";
import { addDays, startOfDay } from "date-fns";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { fetchPublicCalendar, type SharedCalendar } from "@/api/agency";
import { Tabs } from "@/components/app";
import { Button } from "@/components/ui/button";
import { SeoHead } from "@/components/seo/SeoHead";
import { formatTimezoneLabel } from "@/lib/date-format";
import { CalendarContext, type CalendarContextValue } from "@/features/dashboard/calendar/calendar-context";
import {
  buildEvents,
  dayKeyOf,
  displayTimezone,
  fromWall,
  groupByDay,
  parseDayKey,
  periodLabel,
  rangeFor,
  shiftAnchor,
  toWall,
  type CalendarApiPost,
} from "@/features/dashboard/calendar/calendar-model";
import { CalendarMonthView } from "@/features/dashboard/calendar/CalendarMonthView";
import { CalendarWeekView } from "@/features/dashboard/calendar/CalendarWeekView";
import { useIsMobile, useNow } from "@/features/dashboard/calendar/use-calendar-data";

type View = "month" | "week";
const VIEW_TABS: { value: View; label: string }[] = [
  { value: "month", label: "Month" },
  { value: "week", label: "Week" },
];
const NOOP = () => {};
const NO_PENDING: ReadonlySet<string> = new Set();
const NO_BROKEN: ReadonlySet<string> = new Set();

/** Shared posts in the dashboard calendar's own shape. Ids are list indexes, never database ids. */
function toCalendarPosts(posts: SharedCalendar["posts"]): CalendarApiPost[] {
  return posts.map((p, i) => ({
    id: String(i),
    snippet: p.snippet,
    status: p.status,
    displayDate: p.at,
    scheduledAt: p.status === "scheduled" || p.status === "draft" ? p.at : null,
    platform: p.platforms[0] ?? null,
    profileImageUrl: null,
    platformUsername: null,
    publications: p.platforms.map((platform, j) => ({
      publicationId: `${i}-${j}`,
      connectedAccountId: null,
      platform,
      status: p.status === "published" ? "published" : null,
      platformUsername: null,
      platformPostUrl: null,
      errorKind: null,
    })),
  }));
}

/** No-login, read-only calendar an agency shares with a client. */
export default function CalendarSharePage() {
  const { token = "" } = useParams();
  const [params, setParams] = useSearchParams();
  const isMobile = useIsMobile();
  const now = useNow();
  const view: View = params.get("view") === "week" ? "week" : "month";

  // The grid is drawn in the workspace's zone once known; the fetch window is
  // padded a day each side so the viewer's zone never clips an edge post.
  const browserTz = displayTimezone(null);
  const anchorKey = params.get("date");
  const fetchAnchor = parseDayKey(anchorKey) ?? startOfDay(toWall(now, browserTz));
  const fetchRange = rangeFor(view, fetchAnchor);
  const from = fromWall(addDays(fetchRange.start, -1), browserTz);
  const to = fromWall(addDays(fetchRange.end, 1), browserTz);
  const q = useQuery({
    queryKey: ["public-calendar", token, view, dayKeyOf(fetchRange.start)],
    queryFn: () => fetchPublicCalendar(token, from, to),
    placeholderData: keepPreviousData,
    retry: false,
  });

  const data = q.data;
  const tz = displayTimezone(data?.timezone);
  const use24 = data?.use24HourTimeFormat ?? false;
  const nowWall = toWall(now, tz);
  const anchor = parseDayKey(anchorKey) ?? startOfDay(nowWall);
  const range = rangeFor(view, anchor);

  const events = data
    ? buildEvents(toCalendarPosts(data.posts), {
        tz,
        nowMs: now.getTime(),
        brokenAccountIds: NO_BROKEN,
      }).map((e) => ({ ...e, thumbnailUrl: data.posts[Number(e.id)]?.thumbnailUrl ?? null }))
    : [];
  const eventsByDay = groupByDay(events);

  const setNav = (next: { view?: View; date?: string | null }) => {
    const p = new URLSearchParams(params);
    if (next.view) p.set("view", next.view);
    if (next.date !== undefined) {
      if (next.date) p.set("date", next.date);
      else p.delete("date");
    }
    setParams(p, { replace: true });
  };

  const ctx: CalendarContextValue = {
    tz,
    use24,
    dateFormat: null,
    nowWall,
    canCreate: false,
    canMove: false,
    dragging: null,
    setDragging: NOOP,
    pending: NO_PENDING,
    moveTo: NOOP,
    createAt: NOOP,
    // A day opens its week: the read-only page has no day drawer.
    openDay: (key) => setNav({ view: "week", date: key }),
    postHref: () => "",
    linkState: { from: "" },
    slotsByDay: new Map(),
    readOnly: true,
  };

  const brand = data?.brand;
  const prevLabel = view === "week" ? "Previous week" : "Previous month";
  const nextLabel = view === "week" ? "Next week" : "Next month";

  return (
    <main className="min-h-screen bg-bg px-4 py-8 text-text">
      <SeoHead title="Content calendar" description="Content calendar" path="/calendar/share" robots={{ index: false, follow: false }} />
      <div className="mx-auto max-w-6xl">
        {q.isError && !data ? (
          <p className="rounded-xl border border-border p-6 text-sm">
            This calendar link isn't active. Ask for a new one.
          </p>
        ) : (
          <CalendarContext.Provider value={ctx}>
            {brand?.name || brand?.logoUrl ? (
              <div className="mb-6 flex items-center gap-3">
                {brand.logoUrl ? (
                  <img src={brand.logoUrl} alt="" className="h-8 w-auto max-w-[160px] object-contain" />
                ) : null}
                {brand.name ? <span className="text-base font-semibold">{brand.name}</span> : null}
              </div>
            ) : null}
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1.5">
                <h1 className="dash-page-title mr-2 text-xl">{periodLabel(view, anchor)}</h1>
                <Button variant="outline" size="sm" onClick={() => setNav({ date: null })}>
                  Today
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={prevLabel}
                  onClick={() => setNav({ date: dayKeyOf(shiftAnchor(view, anchor, -1)) })}
                >
                  <ChevronLeft aria-hidden />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={nextLabel}
                  onClick={() => setNav({ date: dayKeyOf(shiftAnchor(view, anchor, 1)) })}
                >
                  <ChevronRight aria-hidden />
                </Button>
              </div>
              <Tabs
                items={VIEW_TABS}
                value={view}
                onChange={(v) => setNav({ view: v })}
                variant="pill"
                aria-label="Calendar view"
              />
            </div>
            <div aria-busy={q.isFetching || undefined}>
              {view === "month" ? (
                <CalendarMonthView
                  days={range.days}
                  anchor={anchor}
                  eventsByDay={eventsByDay}
                  compact={isMobile}
                />
              ) : (
                <div className="overflow-x-auto">
                  <div className="min-w-[720px]">
                    <CalendarWeekView days={range.days} eventsByDay={eventsByDay} />
                  </div>
                </div>
              )}
            </div>
            <p className="mt-4 text-xs text-text-muted">Times in {formatTimezoneLabel(tz)}</p>
          </CalendarContext.Provider>
        )}
      </div>
    </main>
  );
}
