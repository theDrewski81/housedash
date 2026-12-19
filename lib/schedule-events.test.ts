import { describe, expect, it } from "vitest";
import {
  findNextEvent,
  getEventDayKeys,
  getEventEndMs,
  getEventStartMs,
  getEventStatus,
  groupEventsByDay,
  orderCurrentEvents,
} from "@/lib/schedule-events";

const TZ = "America/New_York";

type E = {
  id: string;
  start: { dateTime?: string; date?: string };
  end: { dateTime?: string; date?: string };
};

const timed = (id: string, start: string, end: string): E => ({
  id,
  start: { dateTime: start },
  end: { dateTime: end },
});
const allDay = (id: string, start: string, end: string): E => ({
  id,
  start: { date: start },
  end: { date: end },
});

// 12:30 PM Eastern on Dec 19, 2026 (EST, UTC-5)
const NOW = new Date("2026-12-19T17:30:00Z");

describe("all-day events use local midnight, not UTC", () => {
  it("starts and ends at midnight in the timezone", () => {
    const e = allDay("a", "2026-12-19", "2026-12-20");
    expect(new Date(getEventStartMs(e, TZ)).toISOString()).toBe("2026-12-19T05:00:00.000Z");
    expect(new Date(getEventEndMs(e, TZ)).toISOString()).toBe("2026-12-20T05:00:00.000Z");
  });

  it("is grouped on its own day, not the previous one", () => {
    expect(getEventDayKeys(allDay("a", "2026-12-19", "2026-12-20"), TZ)).toEqual(["2026-12-19"]);
  });

  it("is still active at 9 PM local on its day", () => {
    const e = allDay("a", "2026-12-19", "2026-12-20");
    expect(getEventStatus(e, new Date("2026-12-20T02:00:00Z"), TZ)).toBe("active");
  });
});

describe("getEventStatus", () => {
  it("classifies ended, active and upcoming events", () => {
    expect(getEventStatus(timed("x", "2026-12-19T09:00:00-05:00", "2026-12-19T10:00:00-05:00"), NOW, TZ)).toBe("ended");
    expect(getEventStatus(timed("x", "2026-12-19T11:00:00-05:00", "2026-12-19T14:00:00-05:00"), NOW, TZ)).toBe("active");
    expect(getEventStatus(timed("x", "2026-12-19T15:00:00-05:00", "2026-12-19T16:00:00-05:00"), NOW, TZ)).toBe("upcoming");
  });

  it("treats an event as ended exactly at its end time", () => {
    const e = timed("x", "2026-12-19T11:30:00-05:00", "2026-12-19T12:30:00-05:00");
    expect(getEventStatus(e, NOW, TZ)).toBe("ended");
  });

  it("compares instants, so events in other offsets work", () => {
    // 10:00–11:00 Pacific = 1:00–2:00 PM Eastern: upcoming at 12:30 Eastern.
    const e = timed("x", "2026-12-19T10:00:00-08:00", "2026-12-19T11:00:00-08:00");
    expect(getEventStatus(e, NOW, TZ)).toBe("upcoming");
  });
});

describe("orderCurrentEvents", () => {
  it("drops ended events, puts in-progress first, then upcoming by start", () => {
    const events = [
      timed("later", "2026-12-19T17:00:00-05:00", "2026-12-19T18:00:00-05:00"),
      timed("ended", "2026-12-19T08:00:00-05:00", "2026-12-19T09:00:00-05:00"),
      timed("soon", "2026-12-19T13:00:00-05:00", "2026-12-19T13:30:00-05:00"),
      timed("active-late-start", "2026-12-19T12:00:00-05:00", "2026-12-19T12:45:00-05:00"),
      timed("active", "2026-12-19T11:00:00-05:00", "2026-12-19T14:00:00-05:00"),
    ];
    expect(orderCurrentEvents(events, NOW, TZ).map((e) => e.id)).toEqual([
      "active",
      "active-late-start",
      "soon",
      "later",
    ]);
  });
});

describe("getEventDayKeys", () => {
  it("lists every day an overnight event touches", () => {
    const e = timed("x", "2026-12-19T22:00:00-05:00", "2026-12-20T02:00:00-05:00");
    expect(getEventDayKeys(e, TZ)).toEqual(["2026-12-19", "2026-12-20"]);
  });

  it("does not spill onto the next day when ending at midnight", () => {
    const e = timed("x", "2026-12-19T22:00:00-05:00", "2026-12-20T00:00:00-05:00");
    expect(getEventDayKeys(e, TZ)).toEqual(["2026-12-19"]);
  });

  it("covers each day of a multi-day all-day event (end date exclusive)", () => {
    expect(getEventDayKeys(allDay("x", "2026-12-18", "2026-12-21"), TZ)).toEqual([
      "2026-12-18",
      "2026-12-19",
      "2026-12-20",
    ]);
  });
});

describe("groupEventsByDay", () => {
  it("shows a multi-day event that started before today on today", () => {
    const trip = allDay("trip", "2026-12-17", "2026-12-21");
    const days = groupEventsByDay([trip], TZ, "2026-12-19");
    expect(days.map((d) => d.date)).toEqual(["2026-12-19", "2026-12-20"]);
  });

  it("sorts days and events within a day", () => {
    const days = groupEventsByDay(
      [
        timed("b", "2026-12-20T09:00:00-05:00", "2026-12-20T10:00:00-05:00"),
        timed("a2", "2026-12-19T15:00:00-05:00", "2026-12-19T16:00:00-05:00"),
        allDay("a0", "2026-12-19", "2026-12-20"),
        timed("a1", "2026-12-19T13:00:00-05:00", "2026-12-19T14:00:00-05:00"),
      ],
      TZ,
      "2026-12-19"
    );
    expect(days.map((d) => [d.date, d.events.map((e) => e.id)])).toEqual([
      ["2026-12-19", ["a0", "a1", "a2"]],
      ["2026-12-20", ["b"]],
    ]);
  });
});

describe("findNextEvent", () => {
  it("returns the in-progress event before an upcoming one", () => {
    const events = [
      timed("upcoming", "2026-12-19T13:00:00-05:00", "2026-12-19T14:00:00-05:00"),
      timed("active", "2026-12-19T12:00:00-05:00", "2026-12-19T15:00:00-05:00"),
    ];
    expect(findNextEvent(events, NOW, TZ)?.id).toBe("active");
  });

  it("returns null when everything has ended", () => {
    const events = [timed("x", "2026-12-19T08:00:00-05:00", "2026-12-19T09:00:00-05:00")];
    expect(findNextEvent(events, NOW, TZ)).toBeNull();
  });
});
