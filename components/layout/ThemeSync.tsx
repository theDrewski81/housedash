"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { useWeather } from "@/lib/hooks/useWeather";
import {
  SUN_TIMES_STORAGE_KEY,
  THEME_CSS_STORAGE_KEY,
  type SunTimes,
  blendTheme,
  fallbackSunTimes,
  getDarkness,
  isValidSunTimes,
  themeToCssText,
} from "@/lib/theme";

/** One small color step a minute: too small to notice, and next to no work for the tablet. */
const TICK_MS = 60 * 1000;

function readSavedSunTimes(): SunTimes | null {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(SUN_TIMES_STORAGE_KEY) ?? "null");
    return isValidSunTimes(saved) ? saved : null;
  } catch {
    return null;
  }
}

function save(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage can be blocked or full; the theme still works for this page view.
  }
}

function applyTheme(sunTimes: SunTimes | null) {
  const now = new Date();
  const colors = blendTheme(getDarkness(now.getTime(), sunTimes ?? fallbackSunTimes(now)));
  const root = document.documentElement;
  for (const [token, rgb] of Object.entries(colors)) {
    root.style.setProperty(`--c-${token}`, rgb.join(" "));
  }
  // Colors the Android status bar when the dashboard is installed as an app.
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", `rgb(${colors.canvas.join(",")})`);
  save(THEME_CSS_STORAGE_KEY, themeToCssText(colors));
}

/** Keeps the page's colors in step with local sunrise and sunset. */
export default function ThemeSync() {
  const pathname = usePathname();
  // The weather API needs a signed-in user, so other pages use the saved sun times.
  const { data } = useWeather({ enabled: pathname?.startsWith("/dashboard") ?? false });
  const sunrise = data?.current.sunrise;
  const sunset = data?.current.sunset;

  useEffect(() => {
    const reported = { sunrise, sunset };
    const sunTimes = isValidSunTimes(reported) ? reported : readSavedSunTimes();
    if (sunTimes) save(SUN_TIMES_STORAGE_KEY, JSON.stringify(sunTimes));

    const apply = () => applyTheme(sunTimes);
    const onVisible = () => {
      if (document.visibilityState === "visible") apply();
    };
    apply();
    const timer = setInterval(apply, TICK_MS);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [sunrise, sunset, pathname]);

  return null;
}
