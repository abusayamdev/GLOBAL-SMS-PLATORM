"use client";

import { useMemo, useState } from "react";
import { BadgeCheck, Eye, Plus } from "lucide-react";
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
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { demoSenderIds } from "@/lib/demo-data";

type SenderRow = (typeof demoSenderIds)[number];

export default function AdminSenderIdsPage() {
  const [senders, setSenders] = useState<SenderRow[]>(demoSenderIds);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [viewing, setViewing] = useState<SenderRow | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [senderName, setSenderName] = useState("");
  const [country, setCountry] = useState("");
  const [formError, setFormError] = useState("");
  const [notice, setNotice] = useState("");

  const filtered = useMemo(() => {
    return senders.filter((sender) => {
      const matchesSearch =
        !search.trim() ||
        `${sender.name} ${sender.country} ${sender.status}`
          .toLowerCase()
          .includes(search.trim().toLowerCase());
      const matchesStatus = statusFilter === "all" || sender.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [search, senders, statusFilter]);

  const paged = paginate(filtered, page, 6);

  function submitSenderRequest() {
    const name = senderName.trim();
    if (!name || name.length > 11 || !/^[A-Za-z0-9 ]+$/.test(name)) {
      setFormError("Enter a Sender ID of 1 to 11 letters, numbers or spaces.");
      return;
    }
    if (!country.trim()) {
      setFormError("Enter the destination country for this Sender ID.");
      return;
    }
    setSenders((current) => [
      {
        id: `SID-DEMO-${current.length + 1}`,
        name,
        country: country.trim(),
        status: "pending",
        submittedAt: "2026-12-19",
        reviewNote: "Preview request — awaiting sample review.",
      },
      ...current,
    ]);
    setNotice(
      "UI preview only — the Sender ID request was added to local demo state only and was not submitted to a provider or saved to a database."
    );
    setSenderName("");
    setCountry("");
    setFormError("");
    setFormOpen(false);
    setPage(1);
  }

  const columns: DataTableColumn<SenderRow>[] = [
    {
      key: "name",
      header: "Sender ID",
      render: (sender) => (
        <>
          <span className="font-semibold text-slate-800">{sender.name}</span>
          <span className="mt-0.5 block text-[10px] text-slate-400">{sender.id}</span>
        </>
      ),
    },
    { key: "country", header: "Country", render: (sender) => sender.country },
    { key: "status", header: "Status", render: (sender) => <StatusBadge status={sender.status} /> },
    { key: "submitted", header: "Submitted", render: (sender) => sender.submittedAt },
    {
      key: "review",
      header: "Review note",
      render: (sender) => (
        <span className="block max-w-[220px] truncate">{sender.reviewNote}</span>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      render: (sender) => (
        <button
          className="rounded-md px-1.5 py-1 text-[10px] font-semibold text-blue-600 transition-colors hover:bg-blue-50"
          onClick={() => setViewing(sender)}
          type="button"
        >
          <Eye aria-hidden="true" className="mr-1 inline size-3" /> Details
        </button>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        description="View Sender IDs, their approval status and review notes. Submission in this preview is local UI state only — no provider request is made."
        eyebrow="Sender IDs"
        actions={
          <>
            <DemoTag />
            <Button className="h-9 px-3 text-[11px]" onClick={() => setFormOpen(true)} type="button">
              <Plus aria-hidden="true" /> Request Sender ID
            </Button>
          </>
        }
        title="Sender IDs"
      />

      {notice && (
        <div
          className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-5 text-amber-800"
          role="status"
        >
          {notice}
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatCard hint="Sample total" icon={BadgeCheck} label="Sender IDs" value={senders.length} />
        <StatCard hint="Approved in sample data" icon={BadgeCheck} label="Approved" tone="mint" value={senders.filter((s) => s.status === "approved").length} />
        <StatCard hint="Awaiting sample review" icon={BadgeCheck} label="Pending / rejected" tone="amber" value={senders.filter((s) => s.status !== "approved").length} />
      </div>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs" aria-label="Sender ID list">
        <div className="flex flex-wrap items-center justify-between gap-2.5 px-4 pt-4 pb-3">
          <TableSearch
            label="Search Sender IDs"
            onChange={(value) => {
              setSearch(value);
              setPage(1);
            }}
            placeholder="Search name or country…"
            value={search}
          />
          <select
            aria-label="Filter Sender IDs by status"
            className="h-9 w-auto rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 outline-none focus-visible:border-blue-500"
            onChange={(event) => {
              setStatusFilter(event.target.value);
              setPage(1);
            }}
            value={statusFilter}
          >
            <option value="all">All statuses</option>
            <option value="approved">Approved</option>
            <option value="pending">Pending</option>
            <option value="rejected">Rejected</option>
          </select>
        </div>
        <DataTable
          caption="Sample Sender IDs"
          columns={columns}
          emptyMessage="No Sender IDs match the current search and filter."
          emptyTitle="No Sender IDs found"
          getRowId={(row) => row.id}
          rows={paged.rows}
        />
        <TablePagination
          itemLabel="Sender IDs"
          onPageChange={setPage}
          page={paged.page}
          totalItems={paged.totalItems}
          totalPages={paged.totalPages}
        />
      </section>

      <FormDialog
        description="Request a new Sender ID in the design preview. Nothing is submitted to a provider or saved to the database."
        onCancel={() => setFormOpen(false)}
        onSubmit={submitSenderRequest}
        open={formOpen}
        submitLabel="Submit preview request"
        title="Request a Sender ID"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="grid gap-1.5">
            <Label className="text-[11px] text-slate-700" htmlFor="sender-form-name">Sender ID name</Label>
            <Input
              className="h-9 text-xs"
              id="sender-form-name"
              onChange={(event) => setSenderName(event.target.value)}
              placeholder="GLOBALSMS"
              type="text"
              value={senderName}
            />
          </div>
          <div className="grid gap-1.5">
            <Label className="text-[11px] text-slate-700" htmlFor="sender-form-country">Country</Label>
            <Input
              className="h-9 text-xs"
              id="sender-form-country"
              onChange={(event) => setCountry(event.target.value)}
              placeholder="Bangladesh"
              type="text"
              value={country}
            />
          </div>
        </div>
        {formError && <p className="mt-2 text-[11px] text-red-700" role="alert">{formError}</p>}
      </FormDialog>

      <FormDialog
        cancelLabel="Close"
        onCancel={() => setViewing(null)}
        onSubmit={() => setViewing(null)}
        open={viewing !== null}
        submitLabel="Done"
        title={viewing ? `Sender ID · ${viewing.name}` : "Sender ID details"}
      >
        {viewing && (
          <div className="grid gap-3">
            <div className="flex flex-wrap gap-2">
              <StatusBadge status={viewing.status} />
              <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                Sample data
              </span>
            </div>
            <dl className="grid grid-cols-1 gap-3 text-[11px] sm:grid-cols-2">
              <div><dt className="text-slate-500">Country</dt><dd className="font-medium text-slate-800">{viewing.country}</dd></div>
              <div><dt className="text-slate-500">Submitted</dt><dd className="font-medium text-slate-800">{viewing.submittedAt}</dd></div>
              <div className="sm:col-span-2"><dt className="text-slate-500">Review note</dt><dd className="font-medium text-slate-800">{viewing.reviewNote}</dd></div>
            </dl>
          </div>
        )}
      </FormDialog>
    </>
  );
}
