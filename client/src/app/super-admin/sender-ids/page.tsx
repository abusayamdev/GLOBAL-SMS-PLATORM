"use client";

// Live Super Admin Sender IDs approval registry. Lists all owner-scoped
// requests from MongoDB and allows approve/reject with a review note, plus
// details and deletion cleanup. Review dialog and details live in modular
// components under components/sender-ids/.

import { useEffect, useMemo, useState } from "react";
import {
  BadgeCheck,
  CheckCircle2,
  Eye,
  LoaderCircle,
  RefreshCw,
  Trash2,
  XCircle,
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
import { SenderIdReviewDialog } from "@/components/sender-ids/sender-id-review-dialog";
import {
  deleteSenderId,
  fetchSenderIds,
  formatSenderIdDate,
  reviewSenderId,
  type SenderIdRecord,
  type SenderIdSummary,
} from "@/lib/sender-id-api";

export default function SuperAdminSenderIdsPage() {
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
  const [reviewTarget, setReviewTarget] = useState<{
    record: SenderIdRecord;
    decision: "approve" | "reject";
  } | null>(null);
  const [reviewBusy, setReviewBusy] = useState(false);
  const [reviewError, setReviewError] = useState("");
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
        `${sender.name} ${sender.country} ${sender.ownerEmail} ${sender.ownerName} ${sender.status}`
          .toLowerCase()
          .includes(search.trim().toLowerCase());
      const matchesStatus =
        statusFilter === "all" || sender.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [search, senders, statusFilter]);

  const paged = paginate(filtered, page, 8);

  async function submitReview(reviewNote: string) {
    if (!reviewTarget) return;
    setReviewBusy(true);
    setReviewError("");
    try {
      const result = await reviewSenderId(
        reviewTarget.record.id,
        reviewTarget.decision,
        reviewNote
      );
      setReviewTarget(null);
      setNotice(
        `${result.senderId.name} for ${result.senderId.country} was ${result.senderId.status}.`
      );
      await reloadSenders(true);
    } catch (error) {
      setReviewError(
        error instanceof Error
          ? error.message
          : "Unable to save the Sender ID review."
      );
    } finally {
      setReviewBusy(false);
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
          : "Unable to delete this Sender ID record."
      );
    } finally {
      setActionBusy(false);
    }
  }

  const columns: DataTableColumn<SenderIdRecord>[] = [
    {
      key: "requester",
      header: "Requester",
      render: (sender) => (
        <>
          <span className="font-semibold text-slate-800">
            {sender.ownerName || "Admin"}
          </span>
          <span className="mt-0.5 block text-[10px] text-slate-500">
            {sender.ownerEmail || "—"}
          </span>
        </>
      ),
    },
    {
      key: "sender",
      header: "Sender ID",
      render: (sender) => (
        <>
          <span className="font-semibold text-slate-800">{sender.name}</span>
          <span className="mt-0.5 block text-[10px] text-slate-500">{sender.country}</span>
        </>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (sender) => <StatusBadge status={sender.status} />,
    },
    {
      key: "submitted",
      header: "Submitted",
      render: (sender) => formatSenderIdDate(sender.createdAt),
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
      key: "actions",
      header: "Actions",
      render: (sender) => (
        <div className="flex flex-wrap gap-1.5">
          <button
            className="rounded-md px-1.5 py-1 text-[10px] font-semibold text-blue-600 hover:bg-blue-50"
            onClick={() => setViewing(sender)}
            type="button"
          >
            <Eye aria-hidden="true" className="mr-1 inline size-3" /> Details
          </button>
          {sender.status === "pending" && (
            <>
              <button
                className="rounded-md px-1.5 py-1 text-[10px] font-semibold text-emerald-600 hover:bg-emerald-50"
                onClick={() => {
                  setReviewError("");
                  setReviewTarget({ record: sender, decision: "approve" });
                }}
                type="button"
              >
                <CheckCircle2 aria-hidden="true" className="mr-1 inline size-3" /> Approve
              </button>
              <button
                className="rounded-md px-1.5 py-1 text-[10px] font-semibold text-red-600 hover:bg-red-50"
                onClick={() => {
                  setReviewError("");
                  setReviewTarget({ record: sender, decision: "reject" });
                }}
                type="button"
              >
                <XCircle aria-hidden="true" className="mr-1 inline size-3" /> Reject
              </button>
            </>
          )}
          <button
            className="rounded-md px-1.5 py-1 text-[10px] font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
            disabled={actionBusy}
            onClick={() => setPendingDelete(sender)}
            type="button"
          >
            <Trash2 aria-hidden="true" className="mr-1 inline size-3" /> Delete
          </button>
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        description="Live Sender ID approval registry from MongoDB. Review pending requests from Admin accounts, approve or reject with a note, inspect ImgBB-hosted evidence images, and manage records securely."
        eyebrow="Sender IDs"
        actions={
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
        }
        title="Sender ID Approval"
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

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard hint="All Sender ID requests" icon={BadgeCheck} label="Total requests" value={summary.total} />
        <StatCard hint="Awaiting review" icon={BadgeCheck} label="Pending" tone="amber" value={summary.pending} />
        <StatCard hint="Approved for use" icon={BadgeCheck} label="Approved" tone="mint" value={summary.approved} />
        <StatCard hint="Rejected requests" icon={BadgeCheck} label="Rejected" tone="violet" value={summary.rejected} />
      </div>

      <section
        className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs"
        aria-label="Sender ID approval list"
      >
        <div className="flex flex-wrap items-center justify-between gap-2.5 px-4 pt-4 pb-3">
          <TableSearch
            label="Search Sender ID requests"
            onChange={(value) => {
              setSearch(value);
              setPage(1);
            }}
            placeholder="Search requester, Sender ID or country…"
            value={search}
          />
          <select
            aria-label="Filter Sender ID requests by status"
            className="h-9 w-auto rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 outline-none focus-visible:border-blue-500"
            onChange={(event) => {
              setStatusFilter(event.target.value);
              setPage(1);
            }}
            value={statusFilter}
          >
            <option value="all">All statuses</option>
            <option value="pending">Pending</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
          </select>
        </div>
        {loading ? (
          <LoadingState label="Loading Sender ID requests from MongoDB…" />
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
            title="Sender ID requests could not be loaded"
          />
        ) : (
          <>
            <DataTable
              caption="Live Sender ID approval registry from MongoDB"
              columns={columns}
              emptyMessage="No Sender ID requests match the current search and filter."
              emptyTitle="No Sender ID requests found"
              getRowId={(row) => row.id}
              rows={paged.rows}
            />
            <TablePagination
              itemLabel="requests"
              onPageChange={setPage}
              page={paged.page}
              showSampleLabel={false}
              totalItems={paged.totalItems}
              totalPages={paged.totalPages}
            />
          </>
        )}
      </section>

      {viewing && (
        <SenderIdDetailsDialog
          onCancel={() => setViewing(null)}
          record={viewing}
        />
      )}

      {reviewTarget && (
        <SenderIdReviewDialog
          busy={reviewBusy}
          decision={reviewTarget.decision}
          error={reviewError}
          onCancel={() => {
            if (!reviewBusy) setReviewTarget(null);
          }}
          onSubmit={(note) => void submitReview(note)}
          record={reviewTarget.record}
        />
      )}

      <ConfirmDialog
        cancelLabel="Cancel"
        confirmLabel="Delete Sender ID"
        description={
          pendingDelete
            ? `Delete "${pendingDelete.name}" for ${pendingDelete.country}? This removes the record from MongoDB and is audited; use this only for cleanup or invalid records.`
            : ""
        }
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => void confirmDelete()}
        open={pendingDelete !== null}
        title="Delete Sender ID record?"
        tone="danger"
      />
    </>
  );
}
