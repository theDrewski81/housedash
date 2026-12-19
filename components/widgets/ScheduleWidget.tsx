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
    return `${format(start, "h:mm a")} – ${format(end, "h:mm a")}`;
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
    <span className="ml-2 inline-block rounded bg-green-600/80 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white align-middle">
      Now
    </span>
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

  const currentContent = (() => {
    if (loading) return <div className="text-gray-400">Loading schedule...</div>;
    if (error) return <div className="text-red-400">Error: {error}</div>;
    if (!schedule) return <div className="text-gray-400">No upcoming events</div>;

    const todayEvents = visibleDays.find((d) => d.date === todayKey)?.events ?? [];
    const allDayToday = todayEvents.filter((e) => isAllDayEvent(e));
    // Already ordered: in-progress first, then upcoming by start time.
    const activeOrRemaining = todayEvents.filter((e) => !isAllDayEvent(e));
    const nextEvent = findNextEvent(
      visibleDays.flatMap((d) => d.events),
      now,
      timezone
    );

    const hasEventsToday = allDayToday.length > 0 || activeOrRemaining.length > 0;

    if (!hasEventsToday) {
      return (
        <div className="flex flex-col min-h-[140px]">
          <div className="text-gray-400 flex-shrink-0">No events today</div>
          {nextEvent && (
            <div className="flex-1 flex flex-col justify-end">
              <div className="font-semibold text-sm text-gray-300 mb-1">
                Upcoming
              </div>
              <div className="text-sm flex items-center gap-2">
                {nextEvent.color && (
                  <span
                    className="shrink-0 w-2 h-2 rounded-full"
                    style={{ backgroundColor: nextEvent.color }}
                    aria-hidden
                  />
                )}
                {formatUpcomingEvent(nextEvent, timezone)}
              </div>
            </div>
          )}
        </div>
      );
    }

    const maxListLines = 3;
    const overflowCount =
      activeOrRemaining.length > maxListLines
        ? activeOrRemaining.length - (maxListLines - 1)
        : 0;
    const displayList = overflowCount > 0
      ? activeOrRemaining.slice(0, maxListLines - 1)
      : activeOrRemaining.slice(0, maxListLines);

    return (
      <div className="flex flex-col min-h-[140px]">
        <div className="flex-shrink-0">
          {allDayToday.map((e) => (
            <div
              key={e.id}
              className="font-medium text-sm flex items-center gap-2"
            >
              {e.color && (
                <span
                  className="shrink-0 w-2 h-2 rounded-full"
                  style={{ backgroundColor: e.color }}
                  aria-hidden
                />
              )}
              {e.summary}
            </div>
          ))}
        </div>
        <div className="flex-1 flex items-center justify-center">
          <ul className="list-none space-y-2 text-center w-full">
            {displayList.map((e) => (
              <li key={e.id} className="text-left flex items-start gap-2">
                {e.color && (
                  <span
                    className="shrink-0 w-2 h-2 rounded-full mt-1.5"
                    style={{ backgroundColor: e.color }}
                    aria-hidden
                  />
                )}
                <div>
                  <div className="font-semibold text-base">
                    {e.summary}
                    {getEventStatus(e, now, timezone) === "active" && <NowBadge />}
                  </div>
                  <div className="text-sm text-gray-400">
                    {formatEventTimeRange(e, todayKey, timezone)}
                  </div>
                </div>
              </li>
            ))}
            {overflowCount > 0 && (
              <li className="text-gray-400 text-sm">
                Plus {overflowCount} more events
              </li>
            )}
          </ul>
        </div>
      </div>
    );
  })();

  const weeklyContent = schedule ? (
    <div className="space-y-4">
      {visibleDays.length > 0 ? (
        visibleDays.map((day) => (
          <div key={day.date} className="border-b border-gray-700 pb-3 last:border-0">
            <div className="font-semibold text-sm mb-2 text-gray-300">
              {formatEventDate(day.date)}
            </div>
            <div className="space-y-2">
              {day.events.map((event) => (
                <div
                  key={event.id}
                  className="bg-gray-700 rounded p-2 text-sm flex gap-2"
                >
                  {event.color && (
                    <span
                      className="shrink-0 w-1 rounded-full self-stretch min-h-[2rem]"
                      style={{ backgroundColor: event.color }}
                      aria-hidden
                    />
                  )}
                  <div className="min-w-0">
                    <div className="font-medium">
                      {event.summary}
                      {getEventStatus(event, now, timezone) === "active" &&
                        !isAllDayEvent(event) && <NowBadge />}
                    </div>
                    <div className="text-gray-400 text-xs mt-1">
                      {formatEventTimeRange(event, day.date, timezone)}
                      {event.location && ` • ${event.location}`}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))
      ) : (
        <div className="text-gray-400 text-sm">No events this week</div>
      )}
    </div>
  ) : null;

  return (
    <Widget
      title="Schedule"
      expandedContent={weeklyContent}
      className="lg:col-span-1"
      isExpanded={isExpanded}
      onExpandToggle={onExpandToggle}
    >
      {currentContent}
    </Widget>
  );
}
