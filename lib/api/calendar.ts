import { addDaysToDateStr, getDateKeyInTimezone, getStartOfDayInTimezone } from "@/lib/date-utils";
import { findNextEvent, groupEventsByDay } from "@/lib/schedule-events";

export interface CalendarEvent {
  id: string;
  summary: string;
  description?: string;
  start: {
    dateTime?: string;
    date?: string;
  };
  end: {
    dateTime?: string;
    date?: string;
  };
  location?: string;
  /** Calendar ID this event belongs to (for multi-calendar) */
  calendarId?: string;
  /** Assigned color for the calendar (hex) */
  color?: string;
}

export interface ScheduleData {
  nextEvent: CalendarEvent | null;
  weeklyEvents: Array<{
    date: string;
    events: CalendarEvent[];
  }>;
}

/** Days shown in the weekly view, starting with today. */
const SCHEDULE_DAYS = 7;

/** Fetch window: from `now` to the end of the last day shown, in the user's timezone. */
function getScheduleWindow(now: Date, timezone: string) {
  const todayKey = getDateKeyInTimezone(now, timezone);
  const timeMax = getStartOfDayInTimezone(addDaysToDateStr(todayKey, SCHEDULE_DAYS), timezone);
  return { todayKey, timeMax };
}

function buildSchedule(
  events: CalendarEvent[],
  now: Date,
  timezone: string,
  todayKey: string
): ScheduleData {
  return {
    nextEvent: findNextEvent(events, now, timezone),
    weeklyEvents: groupEventsByDay(events, timezone, todayKey),
  };
}

/**
 * Fetches events from one public Google calendar that have not ended by `now`
 * (Google's timeMin filters on end time, so events in progress are included).
 */
async function fetchCalendarEvents(
  calendarId: string,
  now: Date,
  timeMax: Date
): Promise<CalendarEvent[]> {
  const apiKey = process.env.GOOGLE_CALENDAR_API_KEY;
  if (!apiKey) {
    throw new Error("GOOGLE_CALENDAR_API_KEY is not set");
  }

  const params = new URLSearchParams({
    timeMin: now.toISOString(),
    timeMax: timeMax.toISOString(),
    singleEvents: "true",
    orderBy: "startTime",
    maxResults: "250",
    key: apiKey,
  });

  const url = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events?${params}`;
  const baseUrl = process.env.NEXTAUTH_URL || "https://dash.susknet.com";
  const headers: HeadersInit = {
    Referer: `${baseUrl}/`,
  };

  const response = await fetch(url, { headers, cache: "no-store" });
  const data = await response.json();

  if (!response.ok) {
    const msg =
      (data?.error?.message as string) ||
      "Failed to fetch calendar events. Ensure GOOGLE_CALENDAR_ID is a public calendar and GOOGLE_CALENDAR_API_KEY is valid.";
    throw new Error(msg);
  }

  return (data.items || [])
    .filter((item: any) => item.status !== "cancelled")
    .map((item: any) => ({
      id: item.id,
      summary: item.summary || "No title",
      description: item.description,
      start: item.start,
      end: item.end,
      location: item.location,
    }));
}

export async function getCalendarEvents(
  calendarId: string,
  timezone = "UTC",
  /** If provided (client "now" as ISO), use for the window and next event; otherwise use server time */
  timeMinISO?: string
): Promise<ScheduleData> {
  const now = timeMinISO ? new Date(timeMinISO) : new Date();
  const { todayKey, timeMax } = getScheduleWindow(now, timezone);
  const events = await fetchCalendarEvents(calendarId, now, timeMax);
  return buildSchedule(events, now, timezone, todayKey);
}

export type CalendarConfig = { id: string; color?: string };

/** Fetch and merge events from multiple calendars */
export async function getCalendarEventsFromConfigs(
  configs: CalendarConfig[],
  timezone: string,
  timeMinISO?: string
): Promise<ScheduleData> {
  if (configs.length === 0) {
    return { nextEvent: null, weeklyEvents: [] };
  }

  const now = timeMinISO ? new Date(timeMinISO) : new Date();
  const { todayKey, timeMax } = getScheduleWindow(now, timezone);

  const results = await Promise.allSettled(
    configs.map((c) => fetchCalendarEvents(c.id, now, timeMax))
  );

  const events: CalendarEvent[] = [];
  results.forEach((result, i) => {
    const config = configs[i];
    if (result.status !== "fulfilled") {
      console.warn(`Calendar ${config.id} failed:`, result.reason);
      return;
    }
    for (const e of result.value) {
      events.push({
        ...e,
        id: `${config.id}__${e.id}`,
        calendarId: config.id,
        color: config.color,
      });
    }
  });

  return buildSchedule(events, now, timezone, todayKey);
}
