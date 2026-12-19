"use client";

import { useMemo, useState } from "react";
import { Download, Eye, FileText } from "lucide-react";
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
  StatusBadge,
} from "@/components/dashboard/primitives";
import { demoReports } from "@/lib/demo-data";

type ReportRow = (typeof demoReports)[number];

export default function UserReportsPage() {
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<ReportRow | null>(null);
  const [downloadNotice, setDownloadNotice] = useState("");

  const types = useMemo(
    () => Array.from(new Set(demoReports.map((report) => report.type))),
    []
  );

  const filtered = useMemo(() => {
    return demoReports.filter((report) => {
      const matchesSearch =
        !search.trim() ||
        `${report.title} ${report.description} ${report.type}`
          .toLowerCase()
          .includes(search.trim().toLowerCase());
      const matchesType = typeFilter === "all" || report.type === typeFilter;
      const matchesFrom = !fromDate || report.updatedAt >= fromDate;
      const matchesTo = !toDate || report.updatedAt <= toDate;
      return matchesSearch && matchesType && matchesFrom && matchesTo;
    });
  }, [fromDate, search, toDate, typeFilter]);

  const paged = paginate(filtered, page, 5);

  const columns: DataTableColumn<ReportRow>[] = [
    {
      key: "title",
      header: "Report",
      render: (report) => (
        <>
          <span className="font-semibold text-slate-800">{report.title}</span>
          <span className="mt-0.5 block text-[10px] text-slate-400">{report.description}</span>
        </>
      ),
    },
    { key: "type", header: "Type", render: (report) => report.type },
    { key: "range", header: "Date range", render: (report) => report.dateRange },
    { key: "updated", header: "Updated", render: (report) => report.updatedAt },
    { key: "status", header: "Status", render: (report) => <StatusBadge status={report.status} /> },
    {
      key: "actions",
      header: "Actions",
      render: (report) => (
        <button
          className="rounded-md px-1.5 py-1 text-[10px] font-semibold text-blue-600 transition-colors hover:bg-blue-50"
          onClick={() => {
            setDownloadNotice("");
            setSelected(report);
          }}
          type="button"
        >
          <Eye aria-hidden="true" className="mr-1 inline size-3" />
          View details
        </button>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        description="Browse authorized reports with search, type and date filters. Report content is sample UI data until reporting APIs are implemented."
        eyebrow="Reports"
        actions={<DemoTag />}
        title="Reports"
      />

      {downloadNotice && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-5 text-amber-800" role="status">{downloadNotice}</div>
      )}

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs" aria-label="Reports table">
        <div className="flex flex-wrap items-center justify-between gap-2.5 px-4 pt-4 pb-3">
          <TableSearch
            label="Search reports"
            onChange={(value) => {
              setSearch(value);
              setPage(1);
            }}
            placeholder="Search reports…"
            value={search}
          />
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by report type"
              className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 outline-none focus-visible:border-blue-500 focus-visible:ring-3 focus-visible:ring-blue-500/15"
              onChange={(event) => {
                setTypeFilter(event.target.value);
                setPage(1);
              }}
              value={typeFilter}
            >
              <option value="all">All types</option>
              {types.map((type) => (
                <option key={type} value={type}>{type}</option>
              ))}
            </select>
            <label className="sr-only" htmlFor="report-from-date">From date</label>
            <input
              aria-label="From date"
              className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-800 outline-none focus-visible:border-blue-500 focus-visible:ring-3 focus-visible:ring-blue-500/15"
              id="report-from-date"
              onChange={(event) => {
                setFromDate(event.target.value);
                setPage(1);
              }}
              type="date"
              value={fromDate}
            />
            <label className="sr-only" htmlFor="report-to-date">To date</label>
            <input
              aria-label="To date"
              className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-800 outline-none focus-visible:border-blue-500 focus-visible:ring-3 focus-visible:ring-blue-500/15"
              id="report-to-date"
              onChange={(event) => {
                setToDate(event.target.value);
                setPage(1);
              }}
              type="date"
              value={toDate}
            />
          </div>
        </div>
        <DataTable
          caption="Sample reports list"
          columns={columns}
          emptyMessage="No reports match the selected search and date filters."
          emptyTitle="No reports found"
          getRowId={(row) => row.id}
          rows={paged.rows}
        />
        <TablePagination
          itemLabel="reports"
          onPageChange={setPage}
          page={paged.page}
          totalItems={paged.totalItems}
          totalPages={paged.totalPages}
        />
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs" aria-label="Sample report detail preview">
        <div className="mb-3.5 flex flex-wrap items-start justify-between gap-2.5">
          <div>
            <h2>Report details</h2>
            <p className="mt-1 text-[10px] leading-4 text-slate-500">Select “View details” on any report row.</p>
          </div>
          <span className="inline-flex size-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600 [&_svg]:size-4" aria-hidden="true"><FileText /></span>
        </div>
        <p className="text-[10px] leading-5 text-slate-500">
          Report exports and live report data are planned for later backend phases.
          Download actions are displayed as UI previews only.
        </p>
      </section>

      <FormDialog
        description={
          selected
            ? `${selected.description} This is a sample report preview; no live data is queried.`
            : undefined
        }
        onCancel={() => setSelected(null)}
        onSubmit={() => {
          setDownloadNotice(
            "UI preview only — report download/export is not implemented yet. No file was generated."
          );
          setSelected(null);
        }}
        open={selected !== null}
        submitLabel="Export preview"
        title={selected?.title ?? "Report details"}
      >
        {selected && (
          <div className="grid gap-4">
            <div className="flex flex-wrap gap-2">
              <StatusBadge status={selected.type} tone="info" />
              <StatusBadge status={selected.status} />
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] leading-4 font-semibold whitespace-nowrap text-slate-600">Sample data</span>
            </div>
            <dl className="grid grid-cols-2 gap-3 text-[11px]">
              <div>
                <dt className="text-muted-foreground">Report ID (demo)</dt>
                <dd className="font-medium text-navy">{selected.id}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Date range</dt>
                <dd className="font-medium text-navy">{selected.dateRange}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Last updated</dt>
                <dd className="font-medium text-navy">{selected.updatedAt}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Report type</dt>
                <dd className="font-medium text-navy">{selected.type}</dd>
              </div>
            </dl>
            <p className="text-[10px] leading-5 text-slate-500">
              <Download aria-hidden="true" className="mr-1 inline size-3" />
              Export functionality is a UI preview; no download occurs.
            </p>
          </div>
        )}
      </FormDialog>
    </>
  );
}
