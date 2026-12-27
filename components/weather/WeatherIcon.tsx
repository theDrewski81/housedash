"use client";

import type { ReactNode } from "react";
import { DEFAULT_WEATHER_ICON_SET, type WeatherIconSet } from "@/lib/weather-icons";

/** OpenWeather icon code -> Visual Crossing icon name (1st Set) */
const OPENWEATHER_TO_VISUALCROSSING: Record<string, string> = {
  "01d": "clear-day",
  "01n": "clear-night",
  "02d": "partly-cloudy-day",
  "02n": "partly-cloudy-night",
  "03d": "partly-cloudy-day",
  "03n": "partly-cloudy-night",
  "04d": "cloudy",
  "04n": "cloudy",
  "09d": "rain",
  "09n": "rain",
  "10d": "rain",
  "10n": "rain",
  "11d": "rain",
  "11n": "rain",
  "13d": "snow",
  "13n": "snow",
  "50d": "fog",
  "50n": "fog",
};

const METEOCONS_CDN =
  "https://cdn.jsdelivr.net/gh/basmilius/weather-icons@2.0.0/production/fill/openweathermap";
const VISUALCROSSING_CDN =
  "https://cdn.jsdelivr.net/gh/visualcrossing/WeatherIcons@main/SVG/1st%20Set%20-%20Color";
const OPENWEATHER_CDN = "https://openweathermap.org/img/wn";

const SUN = "stroke-accent";
const CLOUD = "stroke-ink";

const CLOUD_PATH = "M7 19h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.2 11.1 4 4 0 0 0 7 19z";
/** Smaller, higher cloud that leaves room for rain, snow or lightning below. */
const HIGH_CLOUD_PATH = "M7.5 14.5h9a3.6 3.6 0 0 0 .5-7.1A5.4 5.4 0 0 0 6.7 7.5a3.55 3.55 0 0 0 .8 7z";

/** Line drawings by OpenWeather code, without the day/night suffix unless they differ. */
const OUTLINE_ICONS: Record<string, ReactNode> = {
  "01d": (
    <g className={SUN}>
      <circle cx="12" cy="12" r="4.5" />
      <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" />
    </g>
  ),
  "01n": <path className={SUN} d="M19 14.5A7.5 7.5 0 1 1 10 5a6 6 0 0 0 9 9.5z" />,
  "02d": (
    <>
      <path className={SUN} d="M13 5.5a4 4 0 0 1 6.5 4M16 1.5v1M21.5 4l-.8.7M23 9h-1M10.5 4l.8.7" />
      <path className={CLOUD} d={CLOUD_PATH} />
    </>
  ),
  "02n": (
    <>
      <path className={SUN} d="M15.2 2.5a4.8 4.8 0 0 0 6.3 6.3 6 6 0 0 1-1.9 2.9M15.2 2.5a6 6 0 0 0-2.7 2.2" />
      <path className={CLOUD} d={CLOUD_PATH} />
    </>
  ),
  "04": <path className={CLOUD} d={CLOUD_PATH} />,
  "10": (
    <>
      <path className={CLOUD} d={HIGH_CLOUD_PATH} />
      <path className={SUN} d="M8.5 17.5l-1 3M12.5 17.5l-1 3M16.5 17.5l-1 3" />
    </>
  ),
  "11": (
    <>
      <path className={CLOUD} d={HIGH_CLOUD_PATH} />
      <path className={SUN} d="M12.8 16.5l-2.3 3h3l-2 3" />
    </>
  ),
  "13": (
    <>
      <path className={CLOUD} d={HIGH_CLOUD_PATH} />
      <path className={SUN} strokeWidth={2.2} d="M8 18.2h.01M12 18.2h.01M16 18.2h.01M10 21.3h.01M14 21.3h.01" />
    </>
  ),
  "50": <path className={CLOUD} d="M4 8h12M8 12h12M4 16h12M18.5 8h1.5M4 12h1.5M18.5 16h1.5" />,
};
OUTLINE_ICONS["03d"] = OUTLINE_ICONS["02d"];
OUTLINE_ICONS["03n"] = OUTLINE_ICONS["02n"];
OUTLINE_ICONS["09"] = OUTLINE_ICONS["10"];

function getOutlineIcon(icon: string): ReactNode {
  return OUTLINE_ICONS[icon] ?? OUTLINE_ICONS[icon.slice(0, 2)] ?? OUTLINE_ICONS["04"];
}

function getIconSrc(icon: string, iconSet: Exclude<WeatherIconSet, "outline">): string {
  const code = icon in OPENWEATHER_TO_VISUALCROSSING ? icon : "01d";
  switch (iconSet) {
    case "meteocons":
      return `${METEOCONS_CDN}/${code}.svg`;
    case "visualcrossing": {
      const vcName = OPENWEATHER_TO_VISUALCROSSING[code] ?? "clear-day";
      return `${VISUALCROSSING_CDN}/${vcName}.svg`;
    }
    default:
      return `${OPENWEATHER_CDN}/${icon}@2x.png`;
  }
}

interface WeatherIconProps {
  icon: string;
  iconSet?: WeatherIconSet | null;
  /** Size in pixels at the designed 1280x800 screen; scales with the layout. */
  size?: number;
  className?: string;
  alt?: string;
  title?: string;
}

export default function WeatherIcon({
  icon,
  iconSet,
  size = 40,
  className = "",
  alt = "Weather",
  title,
}: WeatherIconProps) {
  const set = iconSet ?? DEFAULT_WEATHER_ICON_SET;
  const style = { width: `${size / 16}rem`, height: `${size / 16}rem` };

  if (set === "outline") {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        strokeWidth={size > 60 ? 1.2 : 1.6}
        strokeLinecap="round"
        strokeLinejoin="round"
        role="img"
        aria-label={alt}
        className={`shrink-0 ${className}`}
        style={style}
      >
        {title && <title>{title}</title>}
        {getOutlineIcon(icon)}
      </svg>
    );
  }

  return (
    <img
      src={getIconSrc(icon, set)}
      alt={alt}
      title={title}
      width={size}
      height={size}
      className={`shrink-0 ${className}`}
      style={style}
    />
  );
}
