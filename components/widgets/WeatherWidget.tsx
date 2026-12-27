"use client";

import Widget from "@/components/ui/Widget";
import WeatherIcon from "@/components/weather/WeatherIcon";
import { type WeatherResponse, useWeather } from "@/lib/hooks/useWeather";

interface WeatherWidgetProps {
  isExpanded?: boolean;
  onExpandToggle?: () => void;
  className?: string;
}

const DAY_SECONDS = 24 * 60 * 60;

function formatHour(unixSeconds: number): string {
  return new Date(unixSeconds * 1000).toLocaleTimeString("en-US", { hour: "numeric", hour12: true });
}

/** The next sunrise or sunset at the weather location, or the pressure when neither is known. */
function getSunOrPressure(current: WeatherResponse["current"]): { label: string; value: string } {
  const { sunrise, sunset } = current;
  if (!sunrise || !sunset) {
    return { label: "Pressure", value: `${current.pressure} hPa` };
  }
  const now = Math.floor(Date.now() / 1000);
  const next =
    now < sunrise
      ? { label: "Sunrise", time: sunrise }
      : now < sunset
        ? { label: "Sunset", time: sunset }
        : { label: "Sunrise", time: sunrise + DAY_SECONDS };
  const value = new Date((next.time + (current.timezone ?? 0)) * 1000).toLocaleTimeString("en-US", {
    timeZone: "UTC",
    hour: "numeric",
    minute: "2-digit",
  });
  return { label: next.label, value };
}

export default function WeatherWidget({
  isExpanded,
  onExpandToggle,
  className,
}: WeatherWidgetProps = {}) {
  const { data: weather, isLoading, error } = useWeather();
  const iconSet = weather?.weatherIconSet;

  const today = weather?.forecast?.[0];
  const hours = weather?.hourly?.slice(0, 6) ?? [];
  const nextDays = weather?.forecast?.slice(1, 6) ?? [];
  const details = weather
    ? [
        { label: "Feels like", value: `${weather.current.feelsLike}°F` },
        { label: "Wind", value: `${weather.current.windSpeed} mph` },
        { label: "Humidity", value: `${weather.current.humidity}%` },
        getSunOrPressure(weather.current),
      ]
    : [];

  const status = isLoading ? (
    <div className="text-lg text-muted">Loading weather...</div>
  ) : (
    <div className="text-lg text-danger">Error: {error?.message ?? "Failed to load weather"}</div>
  );

  const highLow = today && (
    <>
      <span className="text-muted">High</span> {today.temp.max}°{" "}
      <span className="ml-1.5 text-muted">Low</span> {today.temp.min}°
    </>
  );

  const tile = weather ? (
    <>
      <div className="flex items-center gap-3">
        <WeatherIcon
          icon={weather.current.icon}
          iconSet={iconSet}
          size={80}
          alt={weather.current.description}
          title={weather.current.description}
        />
        <div className="text-[4.75rem] font-light leading-[1.05] tracking-[-0.04em]">
          {weather.current.temp}°
        </div>
        <div className="min-w-0 text-lg leading-[1.45]">
          <div className="first-letter:uppercase">{weather.current.description}</div>
          <div className="whitespace-nowrap">{highLow}</div>
        </div>
      </div>
      {hours.length > 0 && (
        <div className="mt-[1.125rem] flex justify-between">
          {hours.map((h) => (
            <div key={h.dt} className="flex flex-col items-center gap-1">
              <span className="whitespace-nowrap text-base text-muted">{formatHour(h.dt)}</span>
              <WeatherIcon icon={h.icon} iconSet={iconSet} size={36} alt={h.description} title={h.description} />
              <span className="text-[1.1875rem] font-semibold">{h.temp}°</span>
            </div>
          ))}
        </div>
      )}
      <dl className="mt-5 grid grid-cols-2 gap-x-8 gap-y-1.5 text-[1.0625rem]">
        {details.map((d) => (
          <div key={d.label} className="flex justify-between gap-2 whitespace-nowrap">
            <dt className="text-muted">{d.label}</dt>
            <dd className="font-semibold">{d.value}</dd>
          </div>
        ))}
      </dl>
    </>
  ) : (
    status
  );

  const sidebar = weather ? (
    <>
      <WeatherIcon
        icon={weather.current.icon}
        iconSet={iconSet}
        size={110}
        alt={weather.current.description}
        title={weather.current.description}
      />
      <div className="mt-2.5 text-[5.25rem] font-light leading-[1.05] tracking-[-0.03em]">
        {weather.current.temp}°F
      </div>
      <div className="mt-2.5 text-[1.375rem] first-letter:uppercase">{weather.current.description}</div>
      <div className="mt-2.5 text-xl">{highLow}</div>
    </>
  ) : (
    status
  );

  const expandedContent = weather ? (
    <>
      {hours.length > 0 && (
        <div className="flex shrink-0 justify-between gap-4 overflow-x-auto sm:px-3">
          {hours.map((h) => (
            <div key={h.dt} className="flex flex-col items-center gap-2.5">
              <span className="whitespace-nowrap text-lg text-muted">{formatHour(h.dt)}</span>
              <WeatherIcon icon={h.icon} iconSet={iconSet} size={58} alt={h.description} title={h.description} />
              <span className="text-[1.625rem] font-medium">{h.temp}°</span>
            </div>
          ))}
        </div>
      )}
      <dl className="mt-7 grid grid-cols-2 gap-6 sm:grid-cols-4">
        {details.map((d) => (
          <div key={d.label} className="border-t border-line pt-3">
            <dt className="text-[1.0625rem] text-muted">{d.label}</dt>
            <dd className="mt-0.5 text-[1.625rem] font-medium">{d.value}</dd>
          </div>
        ))}
      </dl>
      <ul className="mt-auto pt-8">
        {nextDays.map((day) => (
          <li key={day.date} className="flex h-[3.875rem] items-center border-t border-line text-[1.375rem]">
            <span className="w-16 font-semibold sm:w-[6.875rem]">
              {new Date(day.date + "T12:00:00").toLocaleDateString("en-US", { weekday: "short" })}
            </span>
            <WeatherIcon icon={day.icon} iconSet={iconSet} size={38} alt={day.description} title={day.description} />
            <span className="min-w-0 flex-1 truncate pl-4 text-lg text-muted first-letter:uppercase sm:pl-5">
              {day.description}
            </span>
            <span className="w-12 text-right text-muted sm:w-20">{day.temp.min}°</span>
            <span className="w-14 text-right font-semibold sm:w-20">{day.temp.max}°</span>
          </li>
        ))}
      </ul>
    </>
  ) : null;

  return (
    <Widget
      name="Weather"
      expandedTitle="Next hours"
      expandedContent={expandedContent}
      className={className}
      isExpanded={isExpanded}
      onExpandToggle={onExpandToggle}
    >
      {isExpanded ? sidebar : tile}
    </Widget>
  );
}
