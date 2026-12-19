"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import CollapsibleSection from "@/components/ui/CollapsibleSection";
import UserManagementSettings from "@/components/admin/UserManagementSettings";
import BudgetSettings from "@/components/admin/BudgetSettings";
import { PlusIcon, TrashIcon } from "@heroicons/react/24/outline";
import { DEFAULT_ACCENT_COLORS } from "@/lib/default-accent-colors";

type CalendarConfig = { id: string; color?: string };

type ProjectColumnConfig = { id: string; label: string; color: string };

type SettingsResponse = {
  allowAccountCreation?: boolean;
  auditUserCrud?: boolean;
  weatherLat?: number | null;
  weatherLon?: number | null;
  weatherLocationName?: string | null;
  weatherIconSet?: "openweather" | "meteocons" | "visualcrossing" | null;
  calendarConfigs?: CalendarConfig[] | null;
};

type SchemaStatusResponse = {
  weatherLocationSupported?: boolean;
  calendarConfigsSupported?: boolean;
};

const DEFAULT_PROJECT_COLUMNS: ProjectColumnConfig[] = [
  { id: "NOT_READY", label: "Step 0", color: "" },
  { id: "STARTING", label: "Step 1", color: "#93c5fd" },
  { id: "IN_PROGRESS", label: "Step 2", color: "#60a5fa" },
  { id: "COMPLETE", label: "Step 3", color: "#3b82f6" },
];

export default function AdminSettingsPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savingCalendars, setSavingCalendars] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [weatherLocation, setWeatherLocation] = useState<string>("");
  const [weatherIconSet, setWeatherIconSet] = useState<string>("openweather");
  const [weatherLocationSupported, setWeatherLocationSupported] =
    useState<boolean>(true);
  const [calendarConfigsSupported, setCalendarConfigsSupported] =
    useState<boolean>(true);
  const [calendarConfigs, setCalendarConfigs] = useState<CalendarConfig[]>([]);
  const [newCalendarId, setNewCalendarId] = useState("");
  const [projectsColumns, setProjectsColumns] =
    useState<ProjectColumnConfig[]>(DEFAULT_PROJECT_COLUMNS);
  const [savingProjects, setSavingProjects] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [settingsRes, schemaRes, prefsRes] = await Promise.all([
        fetch("/api/admin/settings"),
        fetch("/api/admin/settings/schema-status"),
        fetch("/api/user/preferences"),
      ]);
      if (!settingsRes.ok) throw new Error("Failed to load settings");
      const data: SettingsResponse = await settingsRes.json();
      setWeatherLocation(
        data.weatherLocationName != null && data.weatherLocationName !== ""
          ? data.weatherLocationName
          : ""
      );
      setWeatherIconSet(
        data.weatherIconSet === "meteocons" ||
        data.weatherIconSet === "visualcrossing" ||
        data.weatherIconSet === "openweather"
          ? data.weatherIconSet
          : "openweather"
      );
      setCalendarConfigs(
        Array.isArray(data.calendarConfigs) ? data.calendarConfigs : []
      );
      if (schemaRes.ok) {
        const schemaData: SchemaStatusResponse = await schemaRes.json();
        setWeatherLocationSupported(
          schemaData.weatherLocationSupported !== false
        );
        setCalendarConfigsSupported(
          schemaData.calendarConfigsSupported !== false
        );
      }
      if (prefsRes.ok) {
        const prefs = (await prefsRes.json()) as {
          projectsConfig?: { columns?: ProjectColumnConfig[] };
        };
        const cols = prefs.projectsConfig?.columns;
        if (Array.isArray(cols) && cols.length > 0) {
          setProjectsColumns(
            cols.map((c) => ({
              id: typeof c.id === "string" ? c.id : "",
              label: typeof c.label === "string" ? c.label : c.id ?? "",
              color: typeof c.color === "string" ? c.color : "",
            }))
          );
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load settings");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSuccess(false);
    try {
      const value = weatherLocation.trim() || null;
      const iconSet =
        weatherIconSet === "meteocons" ||
        weatherIconSet === "visualcrossing" ||
        weatherIconSet === "openweather"
          ? weatherIconSet
          : null;
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          weatherLocation: value,
          weatherIconSet: iconSet,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          data.error ?? data.details ?? "Failed to update settings"
        );
      }
      setSuccess(true);
      setWeatherLocation(
        data.weatherLocationName != null && data.weatherLocationName !== ""
          ? data.weatherLocationName
          : ""
      );
      if (
        data.weatherIconSet === "meteocons" ||
        data.weatherIconSet === "visualcrossing" ||
        data.weatherIconSet === "openweather"
      ) {
        setWeatherIconSet(data.weatherIconSet);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  const handleAddCalendar = () => {
    const id = newCalendarId.trim();
    if (!id) return;
    if (calendarConfigs.some((c) => c.id === id)) return;
    const color =
      DEFAULT_ACCENT_COLORS[
        calendarConfigs.length % DEFAULT_ACCENT_COLORS.length
      ];
    setCalendarConfigs([...calendarConfigs, { id, color }]);
    setNewCalendarId("");
  };

  const handleRemoveCalendar = (index: number) => {
    setCalendarConfigs(calendarConfigs.filter((_, i) => i !== index));
  };

  const handleCalendarColorChange = (index: number, color: string) => {
    setCalendarConfigs(
      calendarConfigs.map((c, i) => (i === index ? { ...c, color } : c))
    );
  };

  const handleProjectsColumnChange = (
    index: number,
    field: "label" | "color",
    value: string
  ) => {
    setProjectsColumns(
      projectsColumns.map((c, i) =>
        i === index ? { ...c, [field]: value } : c
      )
    );
  };

  const handleSaveProjects = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProjects(true);
    setError(null);
    setSuccess(false);
    try {
      const res = await fetch("/api/user/preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectsConfig: { columns: projectsColumns },
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          data.error ?? "Failed to update Projects settings"
        );
      }
      setSuccess(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to save Projects");
    } finally {
      setSavingProjects(false);
    }
  };

  const handleSaveCalendars = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCalendars(true);
    setError(null);
    setSuccess(false);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          calendarConfigs:
            calendarConfigs.length > 0 ? calendarConfigs : null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          data.error ?? data.details ?? "Failed to update calendars"
        );
      }
      setSuccess(true);
      setCalendarConfigs(
        Array.isArray(data.calendarConfigs) ? data.calendarConfigs : []
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to save calendars");
    } finally {
      setSavingCalendars(false);
    }
  };

  return (
    <div className="space-y-6">
        <h1 className="text-2xl font-bold text-white">Settings</h1>

        {loading ? (
          <div className="text-gray-400">Loading...</div>
        ) : (
          <>
            <CollapsibleSection title="Weather" defaultCollapsed={true}>
              {!weatherLocationSupported && (
                <div className="mb-4 rounded border border-amber-600/50 bg-amber-900/20 px-3 py-2 text-sm text-amber-200">
                  Migrations required to save weather location. See README Docker
                  section to run migrations.
                </div>
              )}
              <p className="text-gray-400 text-sm mb-4">
                Enter city and state (e.g. Seattle, WA) or ZIP code (e.g.
                98101). Leave empty for default (New York City).
              </p>
              <form onSubmit={handleSave} className="space-y-4 max-w-md">
                {error && (
                  <p className="text-red-400 text-sm" role="alert">
                    {error}
                  </p>
                )}
                {success && (
                  <p className="text-green-400 text-sm" role="status">
                    Settings saved.
                  </p>
                )}
                <div>
                  <label
                    htmlFor="weather-location"
                    className="block text-sm text-gray-300 mb-1"
                  >
                    Location
                  </label>
                  <input
                    id="weather-location"
                    type="text"
                    value={weatherLocation}
                    onChange={(e) => setWeatherLocation(e.target.value)}
                    className="w-full rounded border border-gray-600 bg-gray-700 px-3 py-2 text-white placeholder-gray-500"
                    placeholder="e.g. Seattle, WA or 98101"
                  />
                </div>
                <div>
                  <label
                    htmlFor="weather-icon-set"
                    className="block text-sm text-gray-300 mb-1"
                  >
                    Icon set
                  </label>
                  <select
                    id="weather-icon-set"
                    value={weatherIconSet}
                    onChange={(e) => setWeatherIconSet(e.target.value)}
                    className="w-full rounded border border-gray-600 bg-gray-700 px-3 py-2 text-white"
                  >
                    <option value="openweather">OpenWeather (default)</option>
                    <option value="meteocons">Meteocons</option>
                    <option value="visualcrossing">Visual Crossing</option>
                  </select>
                </div>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {saving ? "Saving..." : "Save"}
                </button>
              </form>
            </CollapsibleSection>

            <CollapsibleSection title="Calendars" defaultCollapsed={true}>
              {!calendarConfigsSupported && (
                <div className="mb-4 rounded border border-amber-600/50 bg-amber-900/20 px-3 py-2 text-sm text-amber-200">
                  Migrations required to manage calendars. Run{" "}
                  <code className="bg-gray-800 px-1 rounded">
                    npx prisma migrate dev
                  </code>{" "}
                  or see README Docker section.
                </div>
              )}
              <p className="text-gray-400 text-sm mb-4">
                Add public Google Calendar IDs. Get the ID from calendar
                Settings → Integrate calendar (e.g.{" "}
                <code className="bg-gray-700 px-1 rounded text-gray-300">
                  xxx@group.calendar.google.com
                </code>
                ). Assign a color to each calendar for the Schedule widget.
              </p>
              <form onSubmit={handleSaveCalendars} className="space-y-4">
                <div className="space-y-3">
                  {calendarConfigs.map((cal, index) => (
                    <div
                      key={`${cal.id}-${index}`}
                      className="flex items-center gap-3 rounded border border-gray-600 bg-gray-700/50 p-3"
                    >
                      <input
                        type="color"
                        value={cal.color ?? DEFAULT_ACCENT_COLORS[0]}
                        onChange={(e) =>
                          handleCalendarColorChange(index, e.target.value)
                        }
                        className="h-9 w-9 cursor-pointer rounded border border-gray-600 bg-transparent p-0"
                        title="Calendar color"
                      />
                      <input
                        type="text"
                        value={cal.id}
                        readOnly
                        className="flex-1 rounded border border-gray-600 bg-gray-700 px-3 py-2 text-sm text-gray-300"
                      />
                      <button
                        type="button"
                        onClick={() => handleRemoveCalendar(index)}
                        className="rounded p-2 text-gray-400 hover:bg-gray-600 hover:text-red-400"
                        aria-label="Remove calendar"
                      >
                        <TrashIcon className="h-5 w-5" />
                      </button>
                    </div>
                  ))}
                </div>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={newCalendarId}
                    onChange={(e) => setNewCalendarId(e.target.value)}
                    onKeyDown={(e) =>
                      e.key === "Enter" && (e.preventDefault(), handleAddCalendar())
                    }
                    placeholder="Calendar ID (e.g. xxx@group.calendar.google.com)"
                    className="flex-1 min-w-[200px] rounded border border-gray-600 bg-gray-700 px-3 py-2 text-white placeholder-gray-500"
                  />
                  <button
                    type="button"
                    onClick={handleAddCalendar}
                    disabled={!newCalendarId.trim()}
                    className="inline-flex items-center gap-1 rounded bg-gray-600 px-3 py-2 text-white hover:bg-gray-500 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <PlusIcon className="h-5 w-5" />
                    Add
                  </button>
                </div>
                <button
                  type="submit"
                  disabled={savingCalendars || !calendarConfigsSupported}
                  className="px-4 py-2 rounded bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {savingCalendars ? "Saving..." : "Save calendars"}
                </button>
              </form>
            </CollapsibleSection>

            <CollapsibleSection title="Projects" defaultCollapsed={true}>
              <p className="text-gray-400 text-sm mb-4">
                Customize the Projects widget kanban columns. Edit each column
                label (Step 0 through Step 3). Color can be set for Step 1–3.
                Changes apply to your Projects widget.
              </p>
              <form onSubmit={handleSaveProjects} className="space-y-4">
                <div className="space-y-3">
                  {projectsColumns.map((col, index) => (
                    <div
                      key={col.id}
                      className="flex items-center gap-3 rounded border border-gray-600 bg-gray-700/50 p-3"
                    >
                      {col.id !== "NOT_READY" ? (
                        <input
                          type="color"
                          value={col.color || "#93c5fd"}
                          onChange={(e) =>
                            handleProjectsColumnChange(
                              index,
                              "color",
                              e.target.value
                            )
                          }
                          className="h-9 w-9 cursor-pointer rounded border border-gray-600 bg-transparent p-0"
                          title="Column color"
                        />
                      ) : (
                        <div className="h-9 w-9 shrink-0" aria-hidden />
                      )}
                      <input
                        type="text"
                        value={col.label}
                        onChange={(e) =>
                          handleProjectsColumnChange(
                            index,
                            "label",
                            e.target.value
                          )
                        }
                        className="flex-1 rounded border border-gray-600 bg-gray-700 px-3 py-2 text-sm text-white"
                        placeholder="Column label"
                      />
                      <span className="text-xs text-gray-500 shrink-0">
                        {col.id}
                      </span>
                    </div>
                  ))}
                </div>
                <button
                  type="submit"
                  disabled={savingProjects}
                  className="px-4 py-2 rounded bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {savingProjects ? "Saving..." : "Save Projects"}
                </button>
              </form>
            </CollapsibleSection>

            <CollapsibleSection title="Budget" defaultCollapsed={true}>
              <BudgetSettings />
            </CollapsibleSection>

            <CollapsibleSection title="User Management" defaultCollapsed={true}>
              <UserManagementSettings />
            </CollapsibleSection>

            <div className="pt-4 border-t border-gray-700">
              <Link
                href="/dashboard/admin/logs"
                className="text-gray-400 hover:text-white transition-colors"
              >
                Logs
              </Link>
            </div>
          </>
        )}
      </div>
  );
}
