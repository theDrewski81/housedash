"use client";

import { useEffect, useState } from "react";
import { format } from "date-fns";

/** Current time, updated as each minute starts. Null until mounted, so server HTML matches. */
function useCurrentMinute(): Date | null {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      clearTimeout(timer);
      setNow(new Date());
      timer = setTimeout(tick, 60_000 - (Date.now() % 60_000) + 50);
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") tick();
    };
    tick();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  return now;
}

/** Today's date alone, for phones, which already show the time. */
export function CurrentDate() {
  const now = useCurrentMinute();
  return <>{now ? format(now, "EEEE, MMMM d") : "\u00a0"}</>;
}

export default function Clock({ size }: { size: "large" | "small" }) {
  const now = useCurrentMinute();
  const isLarge = size === "large";

  return (
    <div>
      <div
        className={`font-light leading-[0.95] ${
          isLarge ? "text-[7.75rem] tracking-[-0.045em]" : "text-[4.125rem] tracking-[-0.03em]"
        }`}
      >
        {now ? format(now, "h:mm") : "\u00a0"}
      </div>
      <div className={isLarge ? "mt-2.5 text-[1.5625rem]" : "mt-2 text-xl text-muted"}>
        {now ? format(now, "EEEE, MMMM d") : "\u00a0"}
      </div>
    </div>
  );
}
