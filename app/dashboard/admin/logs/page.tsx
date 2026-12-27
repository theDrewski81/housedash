"use client";

import { useEffect, useState, useCallback } from "react";

type LogEntry = {
  id: string;
  action: string;
  targetUserId: string | null;
  details: Record<string, unknown> | null;
  createdAt: string;
  adminUser: {
    id: string;
    email: string;
    name: string;
  } | null;
};

type LogsResponse = {
  items: LogEntry[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
};

const PAGE_SIZE = 20;

export default function AdminLogsPage() {
  const [data, setData] = useState<LogsResponse | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [auditUserCrud, setAuditUserCrud] = useState(false);
  const [settingsLoading, setSettingsLoading] = useState(true);

  const loadSettings = useCallback(async () => {
    setSettingsLoading(true);
    try {
      const res = await fetch("/api/admin/settings");
      if (!res.ok) throw new Error("Failed to load settings");
      const json = await res.json();
      setAuditUserCrud(json.auditUserCrud ?? false);
    } catch {
      setAuditUserCrud(false);
    } finally {
      setSettingsLoading(false);
    }
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/admin/logs?page=${page}&pageSize=${PAGE_SIZE}`
      );
      if (!res.ok) throw new Error("Failed to load logs");
      const json = await res.json();
      setData(json);
    } catch {
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  useEffect(() => {
    load();
  }, [load]);

  const handleAuditToggle = async (checked: boolean) => {
    setAuditUserCrud(checked);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ auditUserCrud: checked }),
      });
      if (!res.ok) throw new Error("Failed to update setting");
    } catch {
      setAuditUserCrud(!checked);
    }
  };

  const formatAction = (action: string): string => {
    return action
      .split("_")
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(" ");
  };

  return (
    <div className="space-y-6">
        <h1 className="text-[1.9375rem] font-medium tracking-[-0.02em]">Logs</h1>

        <section className="bg-panel rounded-2xl p-6">
          <h2 className="text-xl font-semibold mb-4">Log settings</h2>
          {settingsLoading ? (
            <div className="text-muted">Loading...</div>
          ) : (
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={auditUserCrud}
                onChange={(e) => handleAuditToggle(e.target.checked)}
                className="checkbox"
              />
              <span className="text-ink">
                Log user management actions
              </span>
            </label>
          )}
        </section>

        {loading && <div className="text-muted">Loading...</div>}

        {!loading && data && (
          <>
            <div className="bg-panel rounded-2xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-base">
                  <thead>
                    <tr className="border-b border-edge text-ink bg-panel">
                      <th className="py-3 px-4">Time</th>
                      <th className="py-3 px-4">Admin</th>
                      <th className="py-3 px-4">Action</th>
                      <th className="py-3 px-4">Target / Details</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.items.length === 0 ? (
                      <tr>
                        <td
                          colSpan={4}
                          className="py-8 px-4 text-center text-muted"
                        >
                          No log entries yet. Enable the option above to record
                          actions.
                        </td>
                      </tr>
                    ) : (
                      data.items.map((e) => (
                        <tr
                          key={e.id}
                          className="border-b border-edge hover:bg-control/50"
                        >
                          <td className="py-2 px-4 text-muted whitespace-nowrap">
                            {new Date(e.createdAt).toLocaleString()}
                          </td>
                          <td className="py-2 px-4 text-ink">
                            {e.adminUser?.name ?? e.adminUser?.email ?? "—"}
                          </td>
                          <td className="py-2 px-4 text-ink">
                            {formatAction(e.action)}
                          </td>
                          <td className="py-2 px-4 text-muted">
                            {e.targetUserId ? (
                              <span className="text-muted font-mono text-[0.9375rem]">
                                {e.targetUserId}
                              </span>
                            ) : null}
                            {e.details && Object.keys(e.details).length > 0 ? (
                              <>
                                {e.targetUserId ? " — " : null}
                                {Object.entries(e.details).map(([k, v]) => (
                                  <span key={k} className="mr-2">
                                    {k}:{" "}
                                    {typeof v === "object"
                                      ? JSON.stringify(v)
                                      : String(v)}
                                  </span>
                                ))}
                              </>
                            ) : null}
                            {!e.targetUserId &&
                              (!e.details || Object.keys(e.details).length === 0) &&
                              "—"}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {data.totalPages > 1 && (
              <div className="flex items-center gap-4 text-muted">
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page <= 1}
                  className="btn btn-secondary"
                >
                  Previous
                </button>
                <span>
                  Page {data.page} of {data.totalPages} ({data.total} total)
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setPage((p) => Math.min(data.totalPages, p + 1))
                  }
                  disabled={page >= data.totalPages}
                  className="btn btn-secondary"
                >
                  Next
                </button>
              </div>
            )}
          </>
        )}

        {!loading && !data && (
          <div className="text-danger">Failed to load logs.</div>
        )}
      </div>
  );
}
