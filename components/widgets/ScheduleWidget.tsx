"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Widget from "@/components/ui/Widget";
import { CalendarEvent, ScheduleData } from "@/lib/api/calendar";
import { format, isToday, isTomorrow } from "date-fns";
import { getDateKeyInTimezone } from "@/lib/date-utils";
import {
  findNextEvent,
  getEventStartMs,
  getEventEndMs,
  getEventStatus,
  isAllDayEvent,
  orderCurrentEvents,
} from "@/lib/schedule-events";

interface ScheduleWidgetProps {
  isExpanded?: boolean;
  onExpandToggle?: () => void;
}

function getBrowserTimezone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

/** Parses a yyyy-MM-dd key as local midnight (for date-fns labels). */
function parseDayKey(dayKey: string): Date {
  const [y, m, d] = dayKey.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/**
 * Time label for an event as shown on `dayKey`. Overnight and multi-day events
 * show "Until …" on later days and "All day" on days they fully cover.
 */
function formatEventTimeRange(event: CalendarEvent, dayKey: string, timezone: string): string {
  if (isAllDayEvent(event)) return "All day";
  const start = new Date(getEventStartMs(event, timezone));
  const end = new Date(getEventEndMs(event, timezone));
  const startsToday = getDateKeyInTimezone(start, timezone) === dayKey;
  const endsToday = getDateKeyInTimezone(new Date(end.getTime() - 1), timezone) === dayKey;
  if (startsToday && endsToday) {
    const samePeriod = format(start, "a") === format(end, "a");
    return `${format(start, samePeriod ? "h:mm" : "h:mm a")} – ${format(end, "h:mm a")}`;
  }
  if (startsToday) return `${format(start, "h:mm a")} – ${format(end, "EEE h:mm a")}`;
  if (endsToday) return `Until ${format(end, "h:mm a")}`;
  return "All day";
}

function formatUpcomingEvent(event: CalendarEvent, timezone: string): string {
  const start = isAllDayEvent(event)
    ? parseDayKey(event.start.date!)
    : new Date(getEventStartMs(event, timezone));
  const dateLabel = isToday(start)
    ? "Today"
    : isTomorrow(start)
      ? "Tomorrow"
      : format(start, "EEE, MMM d");
  const time = isAllDayEvent(event) ? "All day" : format(start, "h:mm a");
  return `${event.summary} – ${dateLabel}, ${time}`;
}

function NowBadge() {
  return (
    <span className="shrink-0 rounded-full bg-accent px-2.5 py-0.5 text-[0.9375rem] font-bold text-accent-ink">
      Now
    </span>
  );
}

function CalendarDot({ color }: { color?: string }) {
  return (
    <span
      className="h-3 w-3 shrink-0 rounded-full bg-muted"
      style={color ? { backgroundColor: color } : undefined}
      aria-hidden
    />
  );
}

/** One line: time, calendar color, title and, when it fits the view, the location. */
function EventRow({
  event,
  time,
  isNow,
  showLocation = false,
}: {
  event: CalendarEvent;
  time: string;
  isNow: boolean;
  showLocation?: boolean;
}) {
  return (
    <li className="flex min-h-[2.75rem] flex-wrap items-center gap-x-4 py-1 sm:flex-nowrap">
      <span className="w-full shrink-0 text-lg leading-tight text-muted sm:w-[11.125rem]">{time}</span>
      <CalendarDot color={event.color} />
      <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3.5">
        <span className="min-w-0 break-words text-[1.3125rem] font-medium leading-snug">{event.summary}</span>
        {isNow && <NowBadge />}
        {showLocation && event.location && (
          <span className="min-w-0 truncate text-[1.0625rem] text-muted">{event.location}</span>
        )}
      </span>
    </li>
  );
}

/** How often to re-evaluate which events are ended/active without refetching. */
const CLOCK_TICK_MS = 30 * 1000;
/** How often to refetch from the calendar API. */
const REFRESH_MS = 5 * 60 * 1000;

export default function ScheduleWidget({ isExpanded, onExpandToggle }: ScheduleWidgetProps = {}) {
  const [schedule, setSchedule] = useState<ScheduleData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => new Date());
  const timezone = useMemo(() => getBrowserTimezone(), []);

  const fetchSchedule = useCallback(async () => {
    try {
      const timeMin = new Date().toISOString();
      const response = await fetch(
        `/api/widgets/schedule?timezone=${encodeURIComponent(timezone)}&timeMin=${encodeURIComponent(timeMin)}`,
        { cache: "no-store" }
      );
      const data = await response.json();
      if (!response.ok) {
        throw new Error(
          (data?.error as string) || "Failed to fetch schedule"
        );
      }
      setSchedule(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load schedule");
    } finally {
      setLoading(false);
      setNow(new Date());
    }
  }, [timezone]);

  useEffect(() => {
    fetchSchedule();
    const refresh = setInterval(fetchSchedule, REFRESH_MS);
    // Tick the clock so events drop off / move to "Now" on time between refetches.
    const tick = setInterval(() => setNow(new Date()), CLOCK_TICK_MS);
    return () => {
      clearInterval(refresh);
      clearInterval(tick);
    };
  }, [fetchSchedule]);

  const todayKey = getDateKeyInTimezone(now, timezone);

  /** Days from today on, with ended events removed; today's in-progress events first. */
  const visibleDays = useMemo(() => {
    if (!schedule) return [];
    return schedule.weeklyEvents
      .filter((day) => day.date >= todayKey)
      .map((day) => ({
        date: day.date,
        events: orderCurrentEvents(day.events, now, timezone),
      }))
      .filter((day) => day.events.length > 0);
  }, [schedule, now, timezone, todayKey]);

  const formatEventDate = (dateString: string) => {
    const date = parseDayKey(dateString);
    if (isToday(date)) return "Today";
    if (isTomorrow(date)) return "Tomorrow";
    return format(date, "EEE, MMM d");
  };

  const todayEvents = visibleDays.find((d) => d.date === todayKey)?.events ?? [];
  const allDayToday = todayEvents.filter((e) => isAllDayEvent(e));
  // Already ordered: in-progress first, then upcoming by start time.
  const timedToday = todayEvents.filter((e) => !isAllDayEvent(e));
  const isNow = (event: CalendarEvent) =>
    !isAllDayEvent(event) && getEventStatus(event, now, timezone) === "active";

  const status = loading ? (
    <div className="text-lg text-muted">Loading schedule...</div>
  ) : error ? (
    <div className="text-lg text-danger">Error: {error}</div>
  ) : !schedule ? (
    <div className="text-lg text-muted">No upcoming events</div>
  ) : null;

  const nothingToday = () => {
    const nextEvent = findNextEvent(
      visibleDays.flatMap((d) => d.events),
      now,
      timezone
    );
    return (
      <>
        <div className="text-[1.3125rem] text-muted">No events today</div>
        {nextEvent && (
          <div className="mt-6">
            <div className="text-lg font-semibold text-accent">Upcoming</div>
            <div className="mt-2 flex items-center gap-3 text-[1.3125rem] font-medium">
              <CalendarDot color={nextEvent.color} />
              <span className="min-w-0 break-words">{formatUpcomingEvent(nextEvent, timezone)}</span>
            </div>
          </div>
        )}
      </>
    );
  };

  const tile = () => {
    if (todayEvents.length === 0) return nothingToday();

    const maxListLines = 3;
    const overflowCount =
      timedToday.length > maxListLines ? timedToday.length - (maxListLines - 1) : 0;
    const listed = timedToday.slice(0, overflowCount > 0 ? maxListLines - 1 : maxListLines);
    return (
      <ul className="space-y-1">
        {[...allDayToday, ...listed].map((e) => (
          <EventRow
            key={e.id}
            event={e}
            time={formatEventTimeRange(e, todayKey, timezone)}
            isNow={isNow(e)}
          />
        ))}
        {overflowCount > 0 && (
          <li className="text-lg text-muted sm:pl-[13.875rem]">Plus {overflowCount} more events</li>
        )}
      </ul>
    );
  };

  const sidebar = () => {
    if (todayEvents.length === 0) return nothingToday();

    const [featured, ...later] = timedToday;
    return (
      <>
        {featured && (
          <>
            <div className="text-lg font-semibold text-accent">{isNow(featured) ? "Now" : "Next"}</div>
            <div className="mt-2 break-words text-4xl font-medium leading-[1.14] tracking-[-0.02em]">
              {featured.summary}
            </div>
            <div className="mt-3 text-[1.1875rem] text-muted">
              {formatEventTimeRange(featured, todayKey, timezone)}
            </div>
            {later.length > 0 && (
              <div className="mt-1 text-[1.1875rem] text-muted">Plus {later.length} more today</div>
            )}
          </>
        )}
        {allDayToday.length > 0 && (
          <ul className={`space-y-2 text-lg ${featured ? "mt-7 border-t border-edge pt-4" : ""}`}>
            {allDayToday.map((e) => (
              <li key={e.id} className="flex items-center gap-3">
                <CalendarDot color={e.color} />
                <span className="min-w-0 break-words">{e.summary}</span>
              </li>
            ))}
          </ul>
        )}
      </>
    );
  };

  const weeklyContent = !schedule ? null : visibleDays.length === 0 ? (
    <div className="text-lg text-muted">No events this week</div>
  ) : (
    <div className="mt-2">
      {visibleDays.map((day) => (
        <section key={day.date} className="border-t border-line py-2.5 sm:flex">
          <h4
            className={`shrink-0 text-[1.1875rem] font-semibold leading-[2.75rem] sm:w-[8.875rem] ${
              day.date === todayKey ? "text-accent" : ""
            }`}
          >
            {formatEventDate(day.date)}
          </h4>
          <ul className="min-w-0 flex-1">
            {day.events.map((event) => (
              <EventRow
                key={event.id}
                event={event}
                time={formatEventTimeRange(event, day.date, timezone)}
                isNow={isNow(event)}
                showLocation
              />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );

  return (
    <Widget
      name="Schedule"
      expandedTitle="This week"
      expandedContent={weeklyContent}
      isExpanded={isExpanded}
      onExpandToggle={onExpandToggle}
    >
      {status ?? (isExpanded ? sidebar() : tile())}
    </Widget>
  );
}
