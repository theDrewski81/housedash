import {
  addDaysToDateStr,
  getDateKeyInTimezone,
  getStartOfDayInTimezone,
} from "@/lib/date-utils";

/**
 * Minimal event shape for timing logic. Matches Google Calendar's start/end:
 * timed events use `dateTime` (RFC 3339 with offset); all-day events use `date`
 * (yyyy-MM-dd, end date exclusive).
 */
export interface TimedEventLike {
  start: { dateTime?: string; date?: string };
  end: { dateTime?: string; date?: string };
}

export type EventStatus = "ended" | "active" | "upcoming";

export function isAllDayEvent(event: TimedEventLike): boolean {
  return !event.start.dateTime;
}

/**
 * Event start as epoch ms. All-day dates are midnight in `timezone`, not UTC
 * midnight (`new Date("2026-12-19")` is UTC, which is the previous evening in the US).
 */
export function getEventStartMs(event: TimedEventLike, timezone: string): number {
  if (event.start.dateTime) return new Date(event.start.dateTime).getTime();
  return getStartOfDayInTimezone(event.start.date ?? "", timezone).getTime();
}

/** Event end as epoch ms (exclusive). All-day end dates are midnight in `timezone`. */
export function getEventEndMs(event: TimedEventLike, timezone: string): number {
  if (event.end.dateTime) return new Date(event.end.dateTime).getTime();
  if (event.end.date) return getStartOfDayInTimezone(event.end.date, timezone).getTime();
  // Defensive: an all-day event without an end lasts one day.
  if (event.start.date) {
    return getStartOfDayInTimezone(addDaysToDateStr(event.start.date, 1), timezone).getTime();
  }
  return getEventStartMs(event, timezone);
}

/** ended: end <= now. active: start <= now < end. upcoming: start > now. */
export function getEventStatus(
  event: TimedEventLike,
  now: Date,
  timezone: string
): EventStatus {
  const t = now.getTime();
  if (getEventEndMs(event, timezone) <= t) return "ended";
  if (getEventStartMs(event, timezone) <= t) return "active";
  return "upcoming";
}

/**
 * Local day keys (yyyy-MM-dd in `timezone`) that the event overlaps, so a
 * multi-day or overnight event appears on every day it covers.
 */
export function getEventDayKeys(event: TimedEventLike, timezone: string): string[] {
  const startMs = getEventStartMs(event, timezone);
  // End is exclusive: an event ending exactly at midnight does not touch the next day.
  const lastMs = Math.max(startMs, getEventEndMs(event, timezone) - 1);
  const firstKey = getDateKeyInTimezone(new Date(startMs), timezone);
  const lastKey = getDateKeyInTimezone(new Date(lastMs), timezone);
  const keys = [firstKey];
  let key = firstKey;
  // Cap guards against malformed data producing an unbounded loop.
  for (let i = 0; i < 366 && key < lastKey; i++) {
    key = addDaysToDateStr(key, 1);
    keys.push(key);
  }
  return keys;
}

/**
 * Drops ended events and orders the rest: events in progress first, then
 * upcoming ones, each group by start time (ties broken by end time).
 */
export function orderCurrentEvents<T extends TimedEventLike>(
  events: T[],
  now: Date,
  timezone: string
): T[] {
  const rank = (s: EventStatus) => (s === "active" ? 0 : 1);
  return events
    .map((event) => ({ event, status: getEventStatus(event, now, timezone) }))
    .filter((x) => x.status !== "ended")
    .sort(
      (a, b) =>
        rank(a.status) - rank(b.status) ||
        getEventStartMs(a.event, timezone) - getEventStartMs(b.event, timezone) ||
        getEventEndMs(a.event, timezone) - getEventEndMs(b.event, timezone)
    )
    .map((x) => x.event);
}

/** Sorts by start time, all-day events first within the same start. */
export function sortByStart<T extends TimedEventLike>(events: T[], timezone: string): T[] {
  return [...events].sort(
    (a, b) =>
      getEventStartMs(a, timezone) - getEventStartMs(b, timezone) ||
      Number(isAllDayEvent(b)) - Number(isAllDayEvent(a)) ||
      getEventEndMs(a, timezone) - getEventEndMs(b, timezone)
  );
}

/**
 * Groups events by each local day they overlap, from `fromKey` onward, days in
 * order and events within a day by start time.
 */
export function groupEventsByDay<T extends TimedEventLike>(
  events: T[],
  timezone: string,
  fromKey: string
): Array<{ date: string; events: T[] }> {
  const map = new Map<string, T[]>();
  for (const event of events) {
    for (const key of getEventDayKeys(event, timezone)) {
      if (key < fromKey) continue;
      const list = map.get(key);
      if (list) list.push(event);
      else map.set(key, [event]);
    }
  }
  return [...map.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, list]) => ({ date, events: sortByStart(list, timezone) }));
}

/** First event that has not ended: in progress or next to start. */
export function findNextEvent<T extends TimedEventLike>(
  events: T[],
  now: Date,
  timezone: string
): T | null {
  return orderCurrentEvents(events, now, timezone)[0] ?? null;
}
