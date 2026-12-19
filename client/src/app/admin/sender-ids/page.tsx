"use client";

// Live Admin Sender IDs page. Lists and creates owner-scoped Sender ID requests
// in MongoDB. Optional evidence images are uploaded to ImgBB by the server.
// Complex dialogs are split into components under components/sender-ids/.

import { useEffect, useMemo, useState } from "react";
import {
  BadgeCheck,
  Eye,
  LoaderCircle,
  Plus,
  RefreshCw,
  Trash2,
} from "lucide-react";
import {
  DataTable,
  TablePagination,
  TableSearch,
  paginate,
  type DataTableColumn,
} from "@/components/dashboard/data-table";
import { ConfirmDialog } from "@/components/dashboard/dialogs";
import {
  ErrorState,
  LoadingState,
  PageHeader,
  StatCard,
  StatusBadge,
} from "@/components/dashboard/primitives";
import { Button } from "@/components/ui/button";
import { SenderIdDetailsDialog } from "@/components/sender-ids/sender-id-details-dialog";
import {
  SenderIdRequestDialog,
  type SenderIdRequestPayload,
} from "@/components/sender-ids/sender-id-request-dialog";
import {
  createSenderId,
  deleteSenderId,
  fetchSenderIds,
  formatSenderIdDate,
  type SenderIdRecord,
  type SenderIdSummary,
} from "@/lib/sender-id-api";

export default function AdminSenderIdsPage() {
  const [senders, setSenders] = useState<SenderIdRecord[]>([]);
  const [summary, setSummary] = useState<SenderIdSummary>({
    total: 0,
    pending: 0,
    approved: 0,
    rejected: 0,
  });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [viewing, setViewing] = useState<SenderIdRecord | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [formBusy, setFormBusy] = useState(false);
  const [formError, setFormError] = useState("");
  const [pendingDelete, setPendingDelete] = useState<SenderIdRecord | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [actionError, setActionError] = useState("");

  async function reloadSenders(silent = false) {
    if (!silent) setLoading(true);
    setLoadError("");
    try {
      const data = await fetchSenderIds();
      setSenders(data.senderIds);
      setSummary(data.summary);
    } catch (error) {
      setLoadError(
        error instanceof Error
          ? error.message
          : "Sender IDs could not be loaded from MongoDB."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    fetchSenderIds(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) {
          setSenders(data.senderIds);
          setSummary(data.summary);
          setLoadError("");
        }
      })
      .catch((error) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        if (controller.signal.aborted) return;
        setLoadError(
          error instanceof Error
            ? error.message
            : "Sender IDs could not be loaded from MongoDB."
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);

  const filtered = useMemo(() => {
    return senders.filter((sender) => {
      const matchesSearch =
        !search.trim() ||
        `${sender.name} ${sender.country} ${sender.status}`
          .toLowerCase()
          .includes(search.trim().toLowerCase());
      const matchesStatus =
        statusFilter === "all" || sender.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [search, senders, statusFilter]);

  const paged = paginate(filtered, page, 8);

  async function handleCreateRequest(payload: SenderIdRequestPayload) {
    setFormBusy(true);
    setFormError("");
    try {
      const result = await createSenderId(payload);
      setFormOpen(false);
      setNotice(
        `Sender ID request ${result.senderId.name} for ${result.senderId.country} was saved to MongoDB with status pending.`
      );
      await reloadSenders(true);
      setPage(1);
    } catch (error) {
      setFormError(
        error instanceof Error
          ? error.message
          : "Unable to save the Sender ID request."
      );
    } finally {
      setFormBusy(false);
    }
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    const target = pendingDelete;
    setPendingDelete(null);
    setActionBusy(true);
    setActionError("");
    setNotice("");
    try {
      await deleteSenderId(target.id);
      setNotice(`${target.name} (${target.country}) was deleted.`);
      await reloadSenders(true);
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : "Unable to delete this Sender ID request."
      );
    } finally {
      setActionBusy(false);
    }
  }

  const columns: DataTableColumn<SenderIdRecord>[] = [
    {
      key: "name",
      header: "Sender ID",
      render: (sender) => (
        <>
          <span className="font-semibold text-slate-800">{sender.name}</span>
          <span className="mt-0.5 block font-mono text-[9px] text-slate-400">
            {sender.id.slice(-8)}
          </span>
        </>
      ),
    },
    { key: "country", header: "Country", render: (sender) => sender.country },
    {
      key: "status",
      header: "Status",
      render: (sender) => <StatusBadge status={sender.status} />,
    },
    {
      key: "submitted",
      header: "Submitted",
      render: (sender) =>
        sender.createdAt ? formatSenderIdDate(sender.createdAt).split(",")[0] : "—",
    },
    {
      key: "evidence",
      header: "Evidence",
      render: (sender) =>
        sender.evidenceImage?.thumbUrl ? (
          <a
            href={sender.evidenceImage.url ?? undefined}
            rel="noopener noreferrer"
            target="_blank"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              alt={`Evidence for ${sender.name}`}
              className="h-10 w-14 rounded-md border border-slate-200 bg-white object-cover"
              src={sender.evidenceImage.thumbUrl}
            />
          </a>
        ) : (
          <span className="text-[10px] text-slate-400">No image</span>
        ),
    },
    {
      key: "review",
      header: "Review note",
      render: (sender) => (
        <span className="block max-w-[220px] truncate">
          {sender.reviewNote || "Awaiting review"}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      render: (sender) => (
        <div className="flex flex-wrap gap-1.5">
          <button
            className="rounded-md px-1.5 py-1 text-[10px] font-semibold text-blue-600 transition-colors hover:bg-blue-50"
            onClick={() => setViewing(sender)}
            type="button"
          >
            <Eye aria-hidden="true" className="mr-1 inline size-3" /> Details
          </button>
          {sender.status !== "approved" && (
            <button
              className="rounded-md px-1.5 py-1 text-[10px] font-semibold text-red-600 transition-colors hover:bg-red-50 disabled:opacity-50"
              disabled={actionBusy}
              onClick={() => setPendingDelete(sender)}
              type="button"
            >
              <Trash2 aria-hidden="true" className="mr-1 inline size-3" /> Delete
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        description="Live Sender ID requests saved in MongoDB for your account. Request a Sender ID with optional evidence image (uploaded to ImgBB server-side); Super Admin reviews pending requests."
        eyebrow="Sender IDs"
        actions={
          <>
            <Button
              className="h-9 px-3.5 text-xs"
              disabled={loading || actionBusy}
              onClick={() => {
                setNotice("");
                void reloadSenders();
              }}
              type="button"
              variant="outline"
            >
              {loading || actionBusy ? (
                <LoaderCircle aria-hidden="true" className="animate-spin" />
              ) : (
                <RefreshCw aria-hidden="true" />
              )}
              Refresh
            </Button>
            <Button
              className="h-9 px-3 text-[11px]"
              onClick={() => {
                setFormError("");
                setFormOpen(true);
              }}
              type="button"
            >
              <Plus aria-hidden="true" /> Request Sender ID
            </Button>
          </>
        }
        title="Sender IDs"
      />

      {notice && (
        <div
          className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] leading-5 text-emerald-800"
          role="status"
        >
          {notice}
        </div>
      )}
      {actionError && (
        <div
          className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] leading-5 text-red-700"
          role="alert"
        >
          {actionError}
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatCard
          hint="Live requests in MongoDB"
          icon={BadgeCheck}
          label="Sender IDs"
          value={summary.total}
        />
        <StatCard
          hint="Approved by Super Admin"
          icon={BadgeCheck}
          label="Approved"
          tone="mint"
          value={summary.approved}
        />
        <StatCard
          hint="Pending / rejected requests"
          icon={BadgeCheck}
          label="Pending / rejected"
          tone="amber"
          value={summary.pending + summary.rejected}
        />
      </div>

      <section
        className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs"
        aria-label="Sender ID list"
      >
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
        {loading ? (
          <LoadingState label="Loading Sender IDs from MongoDB…" />
        ) : loadError ? (
          <ErrorState
            action={
              <Button
                className="h-9 px-3.5 text-xs"
                onClick={() => void reloadSenders()}
                type="button"
              >
                Try again
              </Button>
            }
            message={loadError}
            title="Sender IDs could not be loaded"
          />
        ) : (
          <>
            <DataTable
              caption="Live Sender IDs from MongoDB"
              columns={columns}
              emptyMessage="No Sender IDs match the current search and filter. Use Request Sender ID to submit the first request."
              emptyTitle="No Sender IDs found"
              getRowId={(row) => row.id}
              rows={paged.rows}
            />
            <TablePagination
              itemLabel="Sender IDs"
              onPageChange={setPage}
              page={paged.page}
              showSampleLabel={false}
              totalItems={paged.totalItems}
              totalPages={paged.totalPages}
            />
          </>
        )}
      </section>

      {formOpen && (
        <SenderIdRequestDialog
          busy={formBusy}
          error={formError}
          onCancel={() => {
            if (!formBusy) setFormOpen(false);
          }}
          onSubmit={(payload) => void handleCreateRequest(payload)}
        />
      )}

      {viewing && (
        <SenderIdDetailsDialog
          onCancel={() => setViewing(null)}
          record={viewing}
        />
      )}

      <ConfirmDialog
        cancelLabel="Cancel"
        confirmLabel="Delete request"
        description={
          pendingDelete
            ? `Delete "${pendingDelete.name}" for ${pendingDelete.country}? This removes the request from MongoDB and is audited.`
            : ""
        }
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => void confirmDelete()}
        open={pendingDelete !== null}
        title={pendingDelete ? "Delete Sender ID request?" : "Delete Sender ID request?"}
        tone="danger"
      />
    </>
  );
}
