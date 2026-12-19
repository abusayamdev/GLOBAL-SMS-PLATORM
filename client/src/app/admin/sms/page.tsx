"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Eye, Send } from "lucide-react";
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
import { demoMessages } from "@/lib/demo-data";

type MessageRow = (typeof demoMessages)[number];

export default function AdminSmsManagementPage() {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<MessageRow | null>(null);

  const filtered = useMemo(() => {
    return demoMessages.filter((message) => {
      const matchesSearch =
        !search.trim() ||
        `${message.id} ${message.recipient} ${message.senderId} ${message.message}`
          .toLowerCase()
          .includes(search.trim().toLowerCase());
      const matchesStatus = status === "all" || message.status === status;
      return matchesSearch && matchesStatus;
    });
  }, [search, status]);

  const paged = paginate(filtered, page, 6);

  const columns: DataTableColumn<MessageRow>[] = [
    {
      key: "message",
      header: "Message",
      render: (message) => (
        <>
          <span className="font-semibold text-slate-800">{message.id}</span>
          <span className="mt-0.5 block text-[10px] text-slate-500">{message.message}</span>
        </>
      ),
    },
    {
      key: "recipient",
      header: "Recipient",
      render: (message) => (
        <>
          <span>{message.recipient}</span>
          <span className="mt-0.5 block text-[10px] text-slate-500">Sender ID: {message.senderId}</span>
        </>
      ),
    },
    { key: "status", header: "Status", render: (message) => <StatusBadge status={message.status} /> },
    { key: "created", header: "Created", render: (message) => message.createdAt },
    {
      key: "actions",
      header: "Actions",
      render: (message) => (
        <button className="rounded-md px-1.5 py-1 text-[10px] font-semibold text-blue-600 transition-colors hover:bg-blue-50" onClick={() => setSelected(message)} type="button">
          <Eye aria-hidden="true" className="mr-1 inline size-3" />
          Details
        </button>
      ),
    },
  ];

  const deliveredCount = demoMessages.filter((message) => message.status === "delivered").length;
  const failedCount = demoMessages.filter((message) => message.status === "failed").length;
  const pendingCount = demoMessages.filter((message) => message.status === "pending").length;

  return (
    <>
      <PageHeader
        description="Review SMS history, delivery status badges and message details. Sending and history are UI previews until provider and messaging APIs are implemented."
        eyebrow="SMS Management"
        actions={
          <>
            <DemoTag />
            <Link className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-transparent px-3 text-[11px] font-semibold leading-none transition-colors disabled:cursor-not-allowed disabled:opacity-55 [&_svg]:size-4 bg-blue-600 text-white hover:bg-blue-700" href="/admin/sms/send">
              <Send aria-hidden="true" />
              Send SMS
            </Link>
          </>
        }
        title="SMS Management"
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard hint="Sample preview messages" icon={Send} label="All messages" value={demoMessages.length} />
        <StatCard hint="Delivered status sample" icon={Send} label="Delivered" tone="mint" value={deliveredCount} />
        <StatCard hint="Provider acceptance only" icon={Send} label="Sent / pending" tone="amber" value={pendingCount} />
        <StatCard hint="Failed status sample" icon={Send} label="Failed" tone="violet" value={failedCount} />
      </div>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs" aria-label="SMS history table">
        <div className="flex flex-wrap items-center justify-between gap-2.5 px-4 pt-4 pb-3">
          <TableSearch
            label="Search SMS history"
            onChange={(value) => {
              setSearch(value);
              setPage(1);
            }}
            placeholder="Search recipient, message or ID…"
            value={search}
          />
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by delivery status"
              className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 outline-none focus-visible:border-blue-500 focus-visible:ring-3 focus-visible:ring-blue-500/15"
              onChange={(event) => {
                setStatus(event.target.value);
                setPage(1);
              }}
              value={status}
            >
              <option value="all">All statuses</option>
              <option value="delivered">Delivered</option>
              <option value="sent">Sent</option>
              <option value="pending">Pending</option>
              <option value="failed">Failed</option>
            </select>
          </div>
        </div>
        <DataTable
          caption="Sample SMS history"
          columns={columns}
          emptyMessage="No sample messages match the current search and status filter."
          emptyTitle="No messages found"
          getRowId={(row) => row.id}
          rows={paged.rows}
        />
        <TablePagination
          itemLabel="messages"
          onPageChange={setPage}
          page={paged.page}
          totalItems={paged.totalItems}
          totalPages={paged.totalPages}
        />
      </section>

      <FormDialog
        cancelLabel="Close"
        description="Sample message details. No value on this dialog comes from a provider or live database."
        onCancel={() => setSelected(null)}
        onSubmit={() => setSelected(null)}
        open={selected !== null}
        submitLabel="Done"
        title={selected ? `Message ${selected.id}` : "Message details"}
        wide
      >
        {selected && (
          <div className="grid gap-4">
            <div className="flex flex-wrap gap-2">
              <StatusBadge status={selected.status} />
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] leading-4 font-semibold whitespace-nowrap text-slate-600">Sample data</span>
            </div>
            <dl className="grid grid-cols-1 gap-3 text-[11px] sm:grid-cols-2">
              <div>
                <dt className="text-muted-foreground">Recipient</dt>
                <dd className="font-medium text-navy">{selected.recipient}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Sender ID</dt>
                <dd className="font-medium text-navy">{selected.senderId}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Created</dt>
                <dd className="font-medium text-navy">{selected.createdAt}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Delivered at</dt>
                <dd className="font-medium text-navy">{selected.deliveredAt || "—"}</dd>
              </div>
            </dl>
            <div className="rounded-xl border border-[#e6ecf5] bg-[#fafbfd] p-3 text-[12px] leading-6 text-[#465a74]">
              {selected.message}
            </div>
            <p className="text-[10px] leading-5 text-slate-500">
              Delivery states shown here are sample design values and do not claim
              real carrier delivery.
            </p>
          </div>
        )}
      </FormDialog>
    </>
  );
}
