"use client";

import { useMemo, useState } from "react";
import { Activity, Eye } from "lucide-react";
import {
  DataTable,
  TablePagination,
  TableSearch,
  paginate,
  type DataTableColumn,
} from "@/components/dashboard/data-table";
import { FormDialog } from "@/components/dashboard/dialogs";
import {
  DemoTag,
  PageHeader,
  StatCard,
  StatusBadge,
} from "@/components/dashboard/primitives";
import { demoAuditLogs } from "@/lib/demo-data";

type AuditRow = (typeof demoAuditLogs)[number];

export default function SuperAdminAuditLogsPage() {
  const [search, setSearch] = useState("");
  const [actorFilter, setActorFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [viewing, setViewing] = useState<AuditRow | null>(null);

  const actors = useMemo(
    () => Array.from(new Set(demoAuditLogs.map((event) => event.actor))),
    []
  );

  const filtered = useMemo(() => {
    return demoAuditLogs.filter((event) => {
      const matchesSearch =
        !search.trim() ||
        `${event.id} ${event.actor} ${event.action} ${event.target}`
          .toLowerCase()
          .includes(search.trim().toLowerCase());
      const matchesActor = actorFilter === "all" || event.actor === actorFilter;
      return matchesSearch && matchesActor;
    });
  }, [actorFilter, search]);

  const paged = paginate(filtered, page, 7);

  const columns: DataTableColumn<AuditRow>[] = [
    {
      key: "action",
      header: "Action",
      render: (event) => (
        <>
          <span className="font-semibold text-slate-800">{event.action}</span>
          <span className="mt-0.5 block text-[10px] text-slate-500">{event.id}</span>
        </>
      ),
    },
    {
      key: "actor",
      header: "Actor",
      render: (event) => (
        <>
          <span>{event.actor}</span>
          <span className="mt-0.5 block text-[10px] text-slate-500">{event.actorRole}</span>
        </>
      ),
    },
    { key: "target", header: "Target", render: (event) => event.target },
    { key: "timestamp", header: "Timestamp", render: (event) => event.timestamp },
    {
      key: "result",
      header: "Result",
      render: (event) => <StatusBadge status={event.result} />,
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
        description="Review administrative activity entries with actor, action, target, timestamp and result. Audit entries shown here are clearly labelled sample fixtures."
        eyebrow="Audit Logs"
        actions={<DemoTag />}
        title="Audit Logs"
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatCard hint="Sample activity entries" icon={Activity} label="Audit entries" value={demoAuditLogs.length} />
        <StatCard hint="Sample successful results" icon={Activity} label="Successful" tone="mint" value={demoAuditLogs.filter((event) => event.result === "Success").length} />
        <StatCard hint="Sample entries awaiting outcome" icon={Activity} label="Other results" tone="amber" value={demoAuditLogs.filter((event) => event.result !== "Success").length} />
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
          <select
            aria-label="Filter audit logs by actor"
            className="h-9 w-auto rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 outline-none focus-visible:border-blue-500"
            onChange={(event) => {
              setActorFilter(event.target.value);
              setPage(1);
            }}
            value={actorFilter}
          >
            <option value="all">All actors</option>
            {actors.map((actor) => (
              <option key={actor} value={actor}>{actor}</option>
            ))}
          </select>
        </div>
        <DataTable
          caption="Sample administrative audit logs"
          columns={columns}
          emptyMessage="No audit entries match the current search and actor filter."
          emptyTitle="No audit entries found"
          getRowId={(row) => row.id}
          rows={paged.rows}
        />
        <TablePagination
          itemLabel="audit entries"
          onPageChange={setPage}
          page={paged.page}
          totalItems={paged.totalItems}
          totalPages={paged.totalPages}
        />
      </section>

      <FormDialog
        cancelLabel="Close"
        onCancel={() => setViewing(null)}
        onSubmit={() => setViewing(null)}
        open={viewing !== null}
        submitLabel="Done"
        title={viewing ? `Audit entry ${viewing.id}` : "Audit entry"}
      >
        {viewing && (
          <dl className="grid grid-cols-1 gap-3 text-[11px] sm:grid-cols-2">
            <div><dt className="text-slate-500">Actor</dt><dd className="font-medium text-slate-800">{viewing.actor} ({viewing.actorRole})</dd></div>
            <div><dt className="text-slate-500">Action</dt><dd className="font-medium text-slate-800">{viewing.action}</dd></div>
            <div><dt className="text-slate-500">Target</dt><dd className="font-medium text-slate-800">{viewing.target}</dd></div>
            <div><dt className="text-slate-500">Timestamp</dt><dd className="font-medium text-slate-800">{viewing.timestamp}</dd></div>
            <div><dt className="text-slate-500">Result</dt><dd><StatusBadge status={viewing.result} /></dd></div>
            <div className="sm:col-span-2 text-[10px] leading-5 text-slate-500">
              This is a sample audit entry for UI review. Real audit logging and retention
              policies are planned backend workflows.
            </div>
          </dl>
        )}
      </FormDialog>
    </>
  );
}
