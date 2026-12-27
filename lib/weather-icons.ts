/** Weather icon sets selectable in Settings > Weather. The first one is the default. */
export const WEATHER_ICON_SETS = [
  { id: "outline", label: "Line icons (default)" },
  { id: "openweather", label: "OpenWeather" },
  { id: "meteocons", label: "Meteocons" },
  { id: "visualcrossing", label: "Visual Crossing" },
] as const;

export type WeatherIconSet = (typeof WEATHER_ICON_SETS)[number]["id"];

export const DEFAULT_WEATHER_ICON_SET: WeatherIconSet = "outline";

export function isWeatherIconSet(value: unknown): value is WeatherIconSet {
  return WEATHER_ICON_SETS.some((set) => set.id === value);
}
