"use client";

// Live Super Admin audit-log page. Loads real MongoDB `audit_events` records
// (user block/unblock/delete/role changes, bootstrap events, etc.); no demo
// fixtures are used here. Fetching/serialization lives in the shared
// user-management API helper so the UI can evolve independently.

import { useEffect, useMemo, useState } from "react";
import { Activity, Eye, LoaderCircle, RefreshCw } from "lucide-react";
import {
  DataTable,
  TablePagination,
  TableSearch,
  paginate,
  type DataTableColumn,
} from "@/components/dashboard/data-table";
import { FormDialog } from "@/components/dashboard/dialogs";
import {
  ErrorState,
  LoadingState,
  PageHeader,
  StatCard,
  StatusBadge,
} from "@/components/dashboard/primitives";
import { Button } from "@/components/ui/button";
import {
  fetchAuditEvents,
  formatManagementDate,
  type AuditEvent,
} from "@/lib/user-management-api";

function actionLabel(action: string) {
  return action
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export default function SuperAdminAuditLogsPage() {
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [search, setSearch] = useState("");
  const [actionFilter, setActionFilter] = useState("all");
  const [resultFilter, setResultFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [viewing, setViewing] = useState<AuditEvent | null>(null);

  async function refreshEvents() {
    setLoading(true);
    setLoadError("");
    try {
      const data = await fetchAuditEvents();
      setEvents(data.events);
    } catch (error) {
      setLoadError(
        error instanceof Error
          ? error.message
          : "Audit events could not be loaded."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    fetchAuditEvents(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) {
          setEvents(data.events);
          setLoadError("");
        }
      })
      .catch((error) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        if (controller.signal.aborted) return;
        setLoadError(
          error instanceof Error
            ? error.message
            : "Audit events could not be loaded."
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);

  const actions = useMemo(
    () => Array.from(new Set(events.map((event) => event.action))).sort(),
    [events]
  );
  const results = useMemo(
    () => Array.from(new Set(events.map((event) => event.result))).sort(),
    [events]
  );

  const filtered = useMemo(() => {
    return events.filter((event) => {
      const matchesSearch =
        !search.trim() ||
        `${event.id} ${event.actorEmail ?? ""} ${event.action} ${event.targetEmail ?? ""} ${event.targetId ?? ""}`
          .toLowerCase()
          .includes(search.trim().toLowerCase());
      const matchesAction =
        actionFilter === "all" || event.action === actionFilter;
      const matchesResult =
        resultFilter === "all" || event.result === resultFilter;
      return matchesSearch && matchesAction && matchesResult;
    });
  }, [actionFilter, events, resultFilter, search]);

  const paged = paginate(filtered, page, 8);

  const columns: DataTableColumn<AuditEvent>[] = [
    {
      key: "action",
      header: "Action",
      render: (event) => (
        <>
          <span className="font-semibold text-slate-800">
            {actionLabel(event.action)}
          </span>
          <span className="mt-0.5 block font-mono text-[9px] text-slate-400">
            {event.id.slice(-8)}
          </span>
        </>
      ),
    },
    {
      key: "actor",
      header: "Actor",
      render: (event) => (
        <>
          <span className="text-slate-700">{event.actorEmail ?? "System"}</span>
          <span className="mt-0.5 block text-[10px] text-slate-500">
            {event.actorRole ?? "system"}
          </span>
        </>
      ),
    },
    {
      key: "target",
      header: "Target",
      render: (event) => (
        <>
          <span className="text-slate-700">{event.targetEmail ?? "—"}</span>
          <span className="mt-0.5 block text-[10px] text-slate-500">
            {event.targetType ?? "record"}
          </span>
        </>
      ),
    },
    {
      key: "timestamp",
      header: "Timestamp",
      render: (event) => formatManagementDate(event.timestamp),
    },
    {
      key: "result",
      header: "Result",
      render: (event) => <StatusBadge status={event.result.toLowerCase()} />,
    },
    {
      key: "details",
      header: "Details",
      render: (event) => (
        <button
          className="rounded-md px-1.5 py-1 text-[10px] font-semibold text-blue-600 hover:bg-blue-50"
          onClick={() => setViewing(event)}
          type="button"
        >
          <Eye aria-hidden="true" className="mr-1 inline size-3" /> View
        </button>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        description="Live administrative audit events from MongoDB with actor, action, target, timestamp and result. Passwords, hashes, session tokens and secrets are never recorded."
        eyebrow="Audit Logs"
        actions={
          <Button
            className="h-9 px-3.5 text-xs"
            disabled={loading}
            onClick={() => void refreshEvents()}
            type="button"
            variant="outline"
          >
            {loading ? (
              <LoaderCircle aria-hidden="true" className="animate-spin" />
            ) : (
              <RefreshCw aria-hidden="true" />
            )}
            Refresh
          </Button>
        }
        title="Audit Logs"
      />

      {loadError && (
        <div
          className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] leading-5 text-red-700"
          role="alert"
        >
          {loadError}
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatCard
          hint="Live audit events in MongoDB"
          icon={Activity}
          label="Audit entries"
          value={events.length}
        />
        <StatCard
          hint="Successful audited actions"
          icon={Activity}
          label="Successful"
          tone="mint"
          value={events.filter((event) => event.result === "SUCCESS").length}
        />
        <StatCard
          hint="Other recorded outcomes"
          icon={Activity}
          label="Other results"
          tone="amber"
          value={events.filter((event) => event.result !== "SUCCESS").length}
        />
      </div>

      <section
        className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs"
        aria-label="Audit logs table"
      >
        <div className="flex flex-wrap items-center justify-between gap-2.5 px-4 pt-4 pb-3">
          <TableSearch
            label="Search audit logs"
            onChange={(value) => {
              setSearch(value);
              setPage(1);
            }}
            placeholder="Search actor, action or target…"
            value={search}
          />
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter audit logs by action"
              className="h-9 w-auto rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 outline-none focus-visible:border-blue-500"
              onChange={(event) => {
                setActionFilter(event.target.value);
                setPage(1);
              }}
              value={actionFilter}
            >
              <option value="all">All actions</option>
              {actions.map((action) => (
                <option key={action} value={action}>
                  {actionLabel(action)}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter audit logs by result"
              className="h-9 w-auto rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 outline-none focus-visible:border-blue-500"
              onChange={(event) => {
                setResultFilter(event.target.value);
                setPage(1);
              }}
              value={resultFilter}
            >
              <option value="all">All results</option>
              {results.map((result) => (
                <option key={result} value={result}>
                  {result}
                </option>
              ))}
            </select>
          </div>
        </div>
        {loading ? (
          <LoadingState label="Loading audit events from MongoDB…" />
        ) : loadError ? (
          <ErrorState
            action={
              <Button
                className="h-9 px-3.5 text-xs"
                onClick={() => void refreshEvents()}
                type="button"
              >
                Try again
              </Button>
            }
            message={loadError}
            title="Audit logs could not be loaded"
          />
        ) : (
          <>
            <DataTable
              caption="Live administrative audit logs"
              columns={columns}
              emptyMessage="No audit entries match the current search and filters."
              emptyTitle="No audit entries found"
              getRowId={(row) => row.id}
              rows={paged.rows}
            />
            <TablePagination
              itemLabel="audit entries"
              onPageChange={setPage}
              page={paged.page}
              showSampleLabel={false}
              totalItems={paged.totalItems}
              totalPages={paged.totalPages}
            />
          </>
        )}
      </section>

      <FormDialog
        cancelLabel="Close"
        onCancel={() => setViewing(null)}
        onSubmit={() => setViewing(null)}
        open={viewing !== null}
        submitLabel="Done"
        title={viewing ? `Audit entry ${viewing.id.slice(-8)}` : "Audit entry"}
        wide
      >
        {viewing && (
          <dl className="grid grid-cols-1 gap-3 text-[11px] sm:grid-cols-2">
            <div>
              <dt className="text-slate-500">Actor</dt>
              <dd className="font-medium text-slate-800">
                {viewing.actorEmail ?? "System"} ({viewing.actorRole ?? "system"})
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Action</dt>
              <dd className="font-medium text-slate-800">
                {actionLabel(viewing.action)}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Target</dt>
              <dd className="font-medium text-slate-800">
                {viewing.targetEmail ?? viewing.targetId ?? "—"}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Timestamp</dt>
              <dd className="font-medium text-slate-800">
                {formatManagementDate(viewing.timestamp)}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Result</dt>
              <dd>
                <StatusBadge status={viewing.result.toLowerCase()} />
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Request ID</dt>
              <dd className="break-all font-mono text-[10px] text-slate-700">
                {viewing.requestId ?? "—"}
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-slate-500">Metadata</dt>
              <dd>
                <pre className="mt-1 overflow-x-auto rounded-lg border border-slate-200 bg-slate-50 p-3 text-[10px] leading-5 text-slate-700">
                  {JSON.stringify(viewing.metadata, null, 2)}
                </pre>
              </dd>
            </div>
          </dl>
        )}
      </FormDialog>
    </>
  );
}
