"use client";

import { useQuery } from "@tanstack/react-query";
import type { WeatherData } from "@/lib/api/weather";
import type { WeatherIconSet } from "@/lib/weather-icons";

export type WeatherResponse = WeatherData & {
  weatherIconSet?: WeatherIconSet | null;
};

const REFRESH_MS = 15 * 60 * 1000;

/** Current weather and forecast, shared by the Weather widget and the theme. */
export function useWeather({ enabled = true }: { enabled?: boolean } = {}) {
  return useQuery<WeatherResponse>({
    queryKey: ["weather"],
    queryFn: async () => {
      const response = await fetch("/api/widgets/weather");
      if (!response.ok) throw new Error("Failed to fetch weather");
      return response.json();
    },
    enabled,
    staleTime: REFRESH_MS,
    refetchInterval: REFRESH_MS,
  });
}
