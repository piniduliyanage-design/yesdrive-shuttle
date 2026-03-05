"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";

type PickupRequest = {
  id: string;
  customer_name: string | null;
  phone: string | null;
  terminal: string | null;
  passengers: number | null;
  status: string | null;
  created_at: string | null;
};

/**
 * Returns a YYYY-MM-DD string for "today" in Australia/Sydney.
 */
function sydneyDateKey(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Australia/Sydney",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const y = parts.find((p) => p.type === "year")?.value ?? "1970";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  const d = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${y}-${m}-${d}`; // e.g. 2026-03-05
}

/**
 * Returns ISO string for Sydney start-of-day converted to UTC,
 * suitable for Supabase filter: created_at >= startOfDaySydneyUTC()
 */
function startOfDaySydneyUTCISO(now = new Date()) {
  // Get Sydney "now" as a Date in local runtime, by formatting and re-parsing.
  // This is a common trick to safely compute day boundaries in a target timezone.
  const sydneyNow = new Date(
    now.toLocaleString("en-US", { timeZone: "Australia/Sydney" })
  );

  // Create midnight Sydney "local" date (in runtime local), then shift to UTC ISO.
  const midnightSydneyLocal = new Date(
    sydneyNow.getFullYear(),
    sydneyNow.getMonth(),
    sydneyNow.getDate(),
    0,
    0,
    0,
    0
  );

  // Figure out the offset between runtime local and Sydney-local representation
  const sameMomentSydneyLocal = new Date(
    now.toLocaleString("en-US", { timeZone: "Australia/Sydney" })
  );
  const offsetMs = now.getTime() - sameMomentSydneyLocal.getTime();

  // Convert Sydney-midnight-local to actual UTC moment
  const midnightSydneyUTC = new Date(midnightSydneyLocal.getTime() + offsetMs);
  return midnightSydneyUTC.toISOString();
}

function formatTimeSydney(iso?: string | null) {
  if (!iso) return "—";
  const d = new Date(iso);
  return d.toLocaleString("en-AU", {
    timeZone: "Australia/Sydney",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function minutesSince(iso?: string | null) {
  if (!iso) return 0;
  const ms = Date.now() - new Date(iso).getTime();
  return Math.max(0, Math.floor(ms / 60000));
}

function statusStyles(status?: string | null) {
  switch ((status || "").toLowerCase()) {
    case "waiting":
      return "bg-yellow-100 text-yellow-900 border-yellow-200";
    case "dispatched":
      return "bg-blue-100 text-blue-900 border-blue-200";
    case "picked_up":
      return "bg-green-100 text-green-900 border-green-200";
    case "not_found":
      return "bg-red-100 text-red-900 border-red-200";
    case "cancelled":
      return "bg-gray-100 text-gray-900 border-gray-200";
    default:
      return "bg-slate-100 text-slate-900 border-slate-200";
  }
}

export default function DashboardPage() {
  const [requests, setRequests] = useState<PickupRequest[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [statusFilter, setStatusFilter] = useState("all");
  const [terminalFilter, setTerminalFilter] = useState("all");
  const [search, setSearch] = useState("");

  // UI tick for wait-time re-render (no DB calls)
  const [tick, setTick] = useState(0);

  // Track "today" in Sydney so we can reset at midnight
  const [todaySydneyKey, setTodaySydneyKey] = useState(() => sydneyDateKey());
  const todaySydneyKeyRef = useRef(todaySydneyKey);
  useEffect(() => {
    todaySydneyKeyRef.current = todaySydneyKey;
  }, [todaySydneyKey]);

  async function loadRequests() {
    setLoading(true);

    // Only fetch rows from Sydney start-of-day to now
    const startOfDayISO = startOfDaySydneyUTCISO();

    const { data, error } = await supabase
      .from("pickup_requests")
      .select("*")
      .gte("created_at", startOfDayISO)
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Load error:", error);
      setLoading(false);
      return;
    }

    setRequests((data as PickupRequest[]) || []);
    setLoading(false);
  }

  async function updateStatus(id: string, status: string) {
    const { error } = await supabase
      .from("pickup_requests")
      .update({ status })
      .eq("id", id);

    if (error) {
      console.error("Update error:", error);
      alert("Update failed: " + error.message);
      return;
    }

    // Optimistic UI update (realtime will also refresh)
    setRequests((prev) =>
      prev.map((r) => (r.id === id ? { ...r, status } : r))
    );
  }

  async function copyToClipboard(text: string) {
    try {
      await navigator.clipboard.writeText(text);
    } catch (e) {
      console.error(e);
      alert("Could not copy to clipboard.");
    }
  }

  // Initial load + Supabase realtime subscription
  useEffect(() => {
    loadRequests();

    const channel = supabase
      .channel("pickup_requests_changes")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "pickup_requests" },
        () => {
          // Any INSERT/UPDATE/DELETE => refresh list (still filtered to "today")
          loadRequests();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // UI timer for updating wait time every 30 seconds (no DB polling)
  useEffect(() => {
    const interval = setInterval(() => {
      setTick((t) => t + 1);
    }, 30000);

    return () => clearInterval(interval);
  }, []);

  // Midnight reset: check Sydney date every minute; if day changed, reload and clear filters if you want
  useEffect(() => {
    const interval = setInterval(() => {
      const key = sydneyDateKey();
      if (key !== todaySydneyKeyRef.current) {
        todaySydneyKeyRef.current = key;
        setTodaySydneyKey(key);

        // Reset list to new day (will likely be empty)
        loadRequests();

        // Optional: also reset filters/search at new day:
        setSearch("");
        setStatusFilter("all");
        setTerminalFilter("all");
      }
    }, 60000); // check every 60 seconds

    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtered = useMemo(() => {
    const s = search.trim().toLowerCase();

    return requests.filter((r) => {
      const statusOk =
        statusFilter === "all" ||
        (r.status || "").toLowerCase() === statusFilter.toLowerCase();

      const terminalOk =
        terminalFilter === "all" ||
        (r.terminal || "").toLowerCase() === terminalFilter.toLowerCase();

      const searchOk =
        !s ||
        (r.customer_name || "").toLowerCase().includes(s) ||
        (r.phone || "").toLowerCase().includes(s);

      return statusOk && terminalOk && searchOk;
    });
    // tick included to keep wait mins updating on screen
  }, [requests, statusFilter, terminalFilter, search, tick]);

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const r of requests) {
      const key = (r.status || "unknown").toLowerCase();
      c[key] = (c[key] || 0) + 1;
    }
    return c;
  }, [requests]);

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <div className="border-b bg-white">
        <div className="mx-auto max-w-7xl px-6 py-5 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <img
              src="/yesdrive-logo.png"
              alt="YesDrive"
              className="h-10 w-auto"
            />
            <div>
              <h1 className="text-xl font-bold text-black">
                Shuttle Dispatch Dashboard
              </h1>
              <p className="text-sm text-slate-600">
                Showing requests for <span className="font-semibold">{todaySydneyKey}</span>{" "}
                (Sydney date) · Requested time shown in Sydney timezone
              </p>
            </div>
          </div>

          <button
            onClick={loadRequests}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-black hover:bg-slate-50"
          >
            Refresh now
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="mx-auto max-w-7xl px-6 py-6">
        {/* Summary + Filters */}
        <div className="mb-5 grid grid-cols-12 gap-4">
          <div className="col-span-12 lg:col-span-7">
            <div className="grid grid-cols-5 gap-3">
              <StatCard label="Waiting" value={counts["waiting"] || 0} accent="bg-yellow-100" />
              <StatCard label="Dispatched" value={counts["dispatched"] || 0} accent="bg-blue-100" />
              <StatCard label="Picked up" value={counts["picked_up"] || 0} accent="bg-green-100" />
              <StatCard label="Not found" value={counts["not_found"] || 0} accent="bg-red-100" />
              <StatCard label="Total" value={requests.length} accent="bg-slate-100" />
            </div>
          </div>

          <div className="col-span-12 lg:col-span-5">
            <div className="rounded-xl border bg-white p-4">
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-3">
                  <label className="text-xs font-semibold text-slate-700">
                    Search (name or phone)
                  </label>
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="e.g. John or +61..."
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-black placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-400"
                  />
                </div>

                <div className="col-span-1">
                  <label className="text-xs font-semibold text-slate-700">
                    Status
                  </label>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-black focus:outline-none focus:ring-2 focus:ring-blue-400"
                  >
                    <option value="all">All</option>
                    <option value="waiting">Waiting</option>
                    <option value="dispatched">Dispatched</option>
                    <option value="picked_up">Picked up</option>
                    <option value="not_found">Not found</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                </div>

                <div className="col-span-1">
                  <label className="text-xs font-semibold text-slate-700">
                    Terminal
                  </label>
                  <select
                    value={terminalFilter}
                    onChange={(e) => setTerminalFilter(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-black focus:outline-none focus:ring-2 focus:ring-blue-400"
                  >
                    <option value="all">All</option>
                    <option value="T1">T1</option>
                    <option value="T2">T2</option>
                    <option value="T3">T3</option>
                    <option value="T4">T4</option>
                  </select>
                </div>

                <div className="col-span-1 flex items-end">
                  <button
                    onClick={() => {
                      setSearch("");
                      setStatusFilter("all");
                      setTerminalFilter("all");
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-black hover:bg-slate-50"
                  >
                    Clear
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Table */}
        <div className="rounded-xl border bg-white overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b">
            <div>
              <h2 className="text-sm font-bold text-black">Pickup Requests</h2>
              <p className="text-xs text-slate-600">
                Showing {filtered.length} of {requests.length}
              </p>
            </div>

            {loading ? (
              <span className="text-xs text-slate-600">Loading…</span>
            ) : (
              <span className="text-xs text-slate-600">
                Updated:{" "}
                {new Date().toLocaleTimeString("en-AU", {
                  timeZone: "Australia/Sydney",
                })}
              </span>
            )}
          </div>

          <table className="w-full">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-600">
              <tr className="border-b">
                <th className="px-4 py-3 text-left">Customer</th>
                <th className="px-4 py-3 text-left">Phone</th>
                <th className="px-4 py-3 text-left">Pickup</th>
                <th className="px-4 py-3 text-right">Pax</th>
                <th className="px-4 py-3 text-left">Requested (Sydney)</th>
                <th className="px-4 py-3 text-left">Wait</th>
                <th className="px-4 py-3 text-left">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>

            <tbody className="divide-y">
              {filtered.map((r) => {
                const waitMins = minutesSince(r.created_at);
                const urgent =
                  (r.status || "").toLowerCase() === "waiting" && waitMins >= 15;

                return (
                  <tr key={r.id} className={urgent ? "bg-red-50/40" : ""}>
                    <td className="px-4 py-3 text-sm text-black font-semibold">
                      {r.customer_name || "—"}
                    </td>

                    <td className="px-4 py-3 text-sm text-black">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs">
                          {r.phone || "—"}
                        </span>
                        {r.phone ? (
                          <button
                            onClick={() => copyToClipboard(r.phone!)}
                            className="rounded border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-black hover:bg-slate-50"
                            title="Copy phone"
                          >
                            Copy
                          </button>
                        ) : null}
                      </div>
                    </td>

                    <td className="px-4 py-3 text-sm text-black">
                      <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-1 text-xs font-bold text-black">
                        {r.terminal || "—"}
                      </span>
                    </td>

                    <td className="px-4 py-3 text-sm text-black text-right font-bold">
                      {r.passengers ?? "—"}
                    </td>

                    <td className="px-4 py-3 text-sm text-slate-700">
                      {formatTimeSydney(r.created_at)}
                    </td>

                    <td className="px-4 py-3 text-sm">
                      <span
                        className={`inline-flex items-center rounded-md border px-2 py-1 text-xs font-bold ${
                          urgent
                            ? "border-red-200 bg-red-100 text-red-900"
                            : "border-slate-200 bg-slate-50 text-slate-800"
                        }`}
                      >
                        {waitMins} min
                      </span>
                    </td>

                    <td className="px-4 py-3 text-sm">
                      <span
                        className={`inline-flex items-center rounded-md border px-2 py-1 text-xs font-bold ${statusStyles(
                          r.status
                        )}`}
                      >
                        {(r.status || "unknown").toUpperCase()}
                      </span>
                    </td>

                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-2">
                        {(r.status || "").toLowerCase() === "waiting" ? (
                          <button
                            onClick={() => updateStatus(r.id, "dispatched")}
                            className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-bold text-white hover:bg-blue-700"
                          >
                            Dispatch
                          </button>
                        ) : (
                          <button
                            onClick={() => updateStatus(r.id, "waiting")}
                            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-black hover:bg-slate-50"
                          >
                            Set Waiting
                          </button>
                        )}

                        <button
                          onClick={() => updateStatus(r.id, "cancelled")}
                          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-black hover:bg-slate-50"
                          title="Mark as cancelled"
                        >
                          Cancel
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}

              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-10 text-center text-sm text-slate-600"
                  >
                    No requests for today yet.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>

        <p className="mt-4 text-xs text-slate-600">
          Tip: rows highlight when a customer has been waiting 15+ minutes.
        </p>
      </div>
    </div>
  );
}

function StatCard({
  label,
  value,
  accent,
}: {
  label: string;
  value: number;
  accent: string;
}) {
  return (
    <div className="rounded-xl border bg-white p-4">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs font-semibold text-slate-600">{label}</p>
          <p className="mt-1 text-2xl font-extrabold text-black">{value}</p>
        </div>
        <div className={`h-10 w-10 rounded-xl ${accent} border`} />
      </div>
    </div>
  );
}
