import { NextResponse } from "next/server";
import {
  getCalendarEvents,
  getCalendarEventsFromConfigs,
} from "@/lib/api/calendar";
import { getAppConfig } from "@/lib/app-config";

/** Returns the IANA timezone if valid, otherwise UTC. */
function resolveTimezone(value: string | null): string {
  if (!value) return "UTC";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return value;
  } catch {
    return "UTC";
  }
}

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const apiKey = process.env.GOOGLE_CALENDAR_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        {
          error:
            "Set GOOGLE_CALENDAR_API_KEY in .env for the Schedule widget.",
        },
        { status: 500 }
      );
    }

    const { searchParams } = new URL(request.url);
    const timezone = resolveTimezone(searchParams.get("timezone"));
    // Client "now" as ISO; when valid, the fetch window and next event use client time.
    const timeMinParam = searchParams.get("timeMin");
    const timeMin =
      timeMinParam && !Number.isNaN(Date.parse(timeMinParam)) ? timeMinParam : null;
    const calendarIdOverride = searchParams.get("calendarId");

    const config = await getAppConfig();
    const calendarConfigs = config.calendarConfigs;

    let schedule;
    if (
      calendarConfigs &&
      calendarConfigs.length > 0 &&
      !calendarIdOverride
    ) {
      schedule = await getCalendarEventsFromConfigs(
        calendarConfigs,
        timezone,
        timeMin ?? undefined
      );
    } else {
      const calendarId =
        calendarIdOverride || process.env.GOOGLE_CALENDAR_ID;
      if (!calendarId) {
        return NextResponse.json(
          {
            error:
              "Add calendars in Settings, or set GOOGLE_CALENDAR_ID in .env (use a public calendar ID).",
          },
          { status: 500 }
        );
      }
      schedule = await getCalendarEvents(calendarId, timezone, timeMin ?? undefined);
    }

    return NextResponse.json(schedule);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to fetch calendar events";
    console.error("Calendar API error:", message, error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
