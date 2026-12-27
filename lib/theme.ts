/**
 * Dashboard themes ("Harbor" light and dark) and the clock-driven fade between them.
 *
 * Colors are published as CSS variables (`--c-<token>`, space-separated RGB) and used through
 * the Tailwind colors in tailwind.config.ts, e.g. `bg-canvas`, `text-muted`.
 */

/** How long before sunset/sunrise the fade starts. It finishes exactly at sunset/sunrise. */
export const FADE_MINUTES = 120;

/** Local times used until the weather service has reported a sunrise and sunset. */
export const FALLBACK_SUNRISE_HOUR = 7;
export const FALLBACK_SUNSET_HOUR = 19;

export const LIGHT_THEME = {
  /** Page background. */
  canvas: "#103258",
  /** Side panel, dialogs and settings cards. */
  panel: "#184473",
  /** Buttons, inputs and cards on the canvas. */
  control: "#1E4A7A",
  /** Controls sitting on a panel, and hover states. */
  raised: "#255686",
  ink: "#FFFFFF",
  muted: "#BBD0E6",
  /** Divider on the canvas. */
  line: "#2F5480",
  /** Divider or outline on a panel. */
  edge: "#3D6796",
  accent: "#F4C667",
  "accent-ink": "#2B1F05",
  danger: "#FFB8AC",
  success: "#8EDDA8",
} as const;

export type ThemeToken = keyof typeof LIGHT_THEME;
export type ThemeColors = Record<ThemeToken, string>;

export const DARK_THEME: ThemeColors = {
  canvas: "#071425",
  panel: "#0C1F37",
  control: "#122B48",
  raised: "#163353",
  ink: "#E3EBF4",
  muted: "#94ABC4",
  line: "#1A3049",
  edge: "#23405F",
  accent: "#E2B45A",
  "accent-ink": "#231904",
  danger: "#F29A8C",
  success: "#74BE8C",
};

export type Rgb = [number, number, number];

export function hexToRgb(hex: string): Rgb {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Colors at `darkness` between light (0) and dark (1). */
export function blendTheme(darkness: number): Record<ThemeToken, Rgb> {
  const t = Math.min(1, Math.max(0, darkness));
  const tokens = Object.keys(LIGHT_THEME) as ThemeToken[];
  return Object.fromEntries(
    tokens.map((token) => {
      const from = hexToRgb(LIGHT_THEME[token]);
      const to = hexToRgb(DARK_THEME[token]);
      return [token, from.map((c, i) => Math.round(c + (to[i] - c) * t))];
    })
  ) as Record<ThemeToken, Rgb>;
}

/** Unix seconds, as reported by the weather API. */
export interface SunTimes {
  sunrise: number;
  sunset: number;
}

const DAY_SECONDS = 24 * 60 * 60;

export function isValidSunTimes(value: unknown): value is SunTimes {
  if (typeof value !== "object" || value === null) return false;
  const { sunrise, sunset } = value as Partial<SunTimes>;
  return (
    typeof sunrise === "number" &&
    typeof sunset === "number" &&
    Number.isFinite(sunrise) &&
    Number.isFinite(sunset) &&
    // The API layer reports 0 when there is no sunrise or sunset (e.g. polar day).
    sunrise > 0 &&
    sunset > sunrise &&
    sunset - sunrise < DAY_SECONDS
  );
}

export function fallbackSunTimes(now: Date): SunTimes {
  const at = (hour: number) =>
    new Date(now.getFullYear(), now.getMonth(), now.getDate(), hour).getTime() / 1000;
  return { sunrise: at(FALLBACK_SUNRISE_HOUR), sunset: at(FALLBACK_SUNSET_HOUR) };
}

/**
 * How dark the theme should be at `nowMs`: 0 in daytime, 1 at night, and in between during the
 * `fadeMinutes` leading up to sunset and sunrise.
 *
 * Sun times repeat daily here, so times saved a few days ago still give a sensible answer.
 */
export function getDarkness(
  nowMs: number,
  { sunrise, sunset }: SunTimes,
  fadeMinutes: number = FADE_MINUTES
): number {
  const dayLength = sunset - sunrise;
  const nightLength = DAY_SECONDS - dayLength;
  // Never let a fade start before the previous one has finished.
  const fade = Math.min(fadeMinutes * 60, dayLength, nightLength);

  const elapsed = nowMs / 1000 - sunrise;
  const sinceSunrise = ((elapsed % DAY_SECONDS) + DAY_SECONDS) % DAY_SECONDS;

  if (sinceSunrise < dayLength) {
    const untilSunset = dayLength - sinceSunrise;
    return untilSunset >= fade ? 0 : 1 - untilSunset / fade;
  }
  const untilSunrise = DAY_SECONDS - sinceSunrise;
  return untilSunrise >= fade ? 1 : untilSunrise / fade;
}

export function themeToCssText(colors: Record<ThemeToken, Rgb>): string {
  return Object.entries(colors)
    .map(([token, rgb]) => `--c-${token}:${rgb.join(" ")}`)
    .join(";");
}

export const SUN_TIMES_STORAGE_KEY = "housedash.sunTimes";
export const THEME_CSS_STORAGE_KEY = "housedash.themeCss";

/**
 * Runs before first paint and restores the last applied colors, so the hourly reload doesn't
 * flash the light theme at night. ThemeSync then corrects them for the current time.
 */
export const THEME_BOOT_SCRIPT = `try{var c=localStorage.getItem(${JSON.stringify(
  THEME_CSS_STORAGE_KEY
)});if(c&&/^[-a-z0-9:; ]+$/.test(c))document.documentElement.style.cssText=c}catch(e){}`;
