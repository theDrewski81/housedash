"use client";

import { useEffect, useState } from "react";
import { startOfDay } from "date-fns";
import { getMsUntilNextLocalMidnight } from "@/lib/hour-boundary";

/** Safety-net re-check, for timers that a sleeping tablet delays or drops. */
const RECHECK_MS = 60 * 1000;

/**
 * Local midnight of today, as a Date that changes when the local day changes.
 * A plain `useMemo(() => startOfDay(new Date()), [])` freezes on the day the page loaded,
 * so a page left open past midnight keeps showing yesterday's window.
 */
export function useLocalToday(): Date {
  const [today, setToday] = useState(() => startOfDay(new Date()));

  useEffect(() => {
    const sync = () =>
      setToday((prev) => {
        const current = startOfDay(new Date());
        return current.getTime() === prev.getTime() ? prev : current;
      });

    let midnightTimer: ReturnType<typeof setTimeout>;
    const scheduleMidnight = () => {
      midnightTimer = setTimeout(() => {
        sync();
        scheduleMidnight();
      }, getMsUntilNextLocalMidnight() + 1000);
    };
    scheduleMidnight();

    const interval = setInterval(sync, RECHECK_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") sync();
    };
    document.addEventListener("visibilitychange", onVisible);
    sync();

    return () => {
      clearTimeout(midnightTimer);
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  return today;
}
