"use client";

// Live Admin SMS Management page. Shows owner-scoped message records saved in
// MongoDB with provider/lifecycle status, search/status filter/pagination,
// details dialog, stats, loading/error/refresh states. Mock/test messages are
// clearly labelled so simulated acceptance is never shown as real delivery.

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Eye, LoaderCircle, RefreshCw, Send } from "lucide-react";
import {
  DataTable,
  TablePagination,
  TableSearch,
  paginate,
  type DataTableColumn,
} from "@/components/dashboard/data-table";
import {
  ErrorState,
  LoadingState,
  PageHeader,
  StatCard,
  StatusBadge,
} from "@/components/dashboard/primitives";
import { SmsMessageDetailsDialog } from "@/components/sms/sms-message-details-dialog";
import { Button } from "@/components/ui/button";
import {
  fetchSmsOverview,
  formatSmsDate,
  smsStatusLabel,
  smsStatusTone,
  type SmsMessageRecord,
  type SmsProviderPublicInfo,
  type SmsSummary,
} from "@/lib/sms-api";

function errorMessage(caught: unknown, fallback: string) {
  return caught instanceof Error ? caught.message : fallback;
}

export default function AdminSmsManagementPage() {
  const [messages, setMessages] = useState<SmsMessageRecord[]>([]);
  const [summary, setSummary] = useState<SmsSummary>({
    total: 0,
    accepted: 0,
    delivered: 0,
    failed: 0,
    testMessages: 0,
  });
  const [providerInfo, setProviderInfo] = useState<SmsProviderPublicInfo | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [reloading, setReloading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<SmsMessageRecord | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchSmsOverview(controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        setMessages(data.messages);
        setSummary(data.summary);
        setProviderInfo(data.provider);
        setLoadError("");
      })
      .catch((caught) => {
        if (controller.signal.aborted) return;
        setLoadError(
          errorMessage(caught, "SMS history could not be loaded from MongoDB.")
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);

  async function reload() {
    setReloading(true);
    setLoadError("");
    try {
      const data = await fetchSmsOverview();
      setMessages(data.messages);
      setSummary(data.summary);
      setProviderInfo(data.provider);
    } catch (caught) {
      setLoadError(
        errorMessage(caught, "SMS history could not be loaded from MongoDB.")
      );
    } finally {
      setReloading(false);
    }
  }

  const filtered = useMemo(() => {
    return messages.filter((message) => {
      const haystack = `${message.id} ${message.recipient} ${message.senderName} ${message.text} ${message.status} ${message.providerStatus ?? ""}`.toLowerCase();
      const matchesSearch =
        !search.trim() || haystack.includes(search.trim().toLowerCase());
      const matchesStatus =
        statusFilter === "all" || message.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [messages, search, statusFilter]);

  const paged = paginate(filtered, page, 8);

  const columns: DataTableColumn<SmsMessageRecord>[] = [
    {
      key: "message",
      header: "Message",
      render: (message) => (
        <>
          <span className="font-semibold text-slate-800">
            {message.id.slice(-8)}
          </span>
          <span className="mt-0.5 block max-w-[280px] truncate text-[10px] text-slate-500">
            {message.text}
          </span>
        </>
      ),
    },
    {
      key: "recipient",
      header: "Recipient",
      render: (message) => (
        <>
          <span>{message.recipient}</span>
          <span className="mt-0.5 block text-[10px] text-slate-500">
            Sender ID: {message.senderName || "—"}
            {message.senderCountry ? ` · ${message.senderCountry}` : ""}
          </span>
        </>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (message) => (
        <div className="grid justify-items-start gap-1">
          <StatusBadge
            label={smsStatusLabel(message.status)}
            tone={smsStatusTone(message.status)}
          />
          <span className="text-[9px] text-slate-500">
            {message.encoding} · {message.segmentCount} segment
            {message.segmentCount === 1 ? "" : "s"}
          </span>
        </div>
      ),
    },
    {
      key: "provider",
      header: "Provider",
      render: (message) => (
        <>
          <span className="font-medium text-slate-700">
            {message.provider === "twilio" ? "Twilio" : "Mock"}
          </span>
          <span className="mt-0.5 block text-[10px] text-slate-500">
            {message.simulated ? "Test mode — simulated" : "Live provider"}
          </span>
        </>
      ),
    },
    {
      key: "created",
      header: "Created",
      render: (message) => formatSmsDate(message.createdAt),
    },
    {
      key: "actions",
      header: "Actions",
      render: (message) => (
        <button
          className="rounded-md px-1.5 py-1 text-[10px] font-semibold text-blue-600 transition-colors hover:bg-blue-50"
          onClick={() => setSelected(message)}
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
        actions={
          <>
            <Button
              className="h-9 px-3.5 text-xs"
              disabled={loading || reloading}
              onClick={() => void reload()}
              type="button"
              variant="outline"
            >
              {loading || reloading ? (
                <LoaderCircle aria-hidden="true" className="animate-spin" />
              ) : (
                <RefreshCw aria-hidden="true" />
              )}
              Refresh
            </Button>
            <Link
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 text-[11px] font-semibold leading-none text-white transition-colors hover:bg-blue-700 [&_svg]:size-4"
              href="/admin/sms/send"
            >
              <Send aria-hidden="true" />
              Send SMS
            </Link>
          </>
        }
        description="Live SMS history saved in MongoDB for your account. Provider acceptance, simulated test mode and failure states are shown honestly; final carrier delivery is only claimed when a verified provider status confirms it."
        eyebrow="SMS Management"
        title="SMS Management"
      />

      {providerInfo && !providerInfo.live && (
        <div
          className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-5 text-amber-800"
          role="note"
        >
          <strong className="font-semibold">Test mode:</strong> the current SMS
          provider is the mock adapter. Messages are saved in MongoDB with
          simulated provider acceptance; no real SMS is sent.
        </div>
      )}
      {providerInfo?.live && !providerInfo.configured && (
        <div
          className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] leading-5 text-red-700"
          role="alert"
        >
          Live SMS provider is selected but not fully configured on the server.
          Sending is disabled until the Super Admin configures the required
          server environment variables.
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          hint={`${summary.testMessages} simulated test record${summary.testMessages === 1 ? "" : "s"}`}
          icon={Send}
          label="All messages"
          value={summary.total}
        />
        <StatCard
          hint="Accepted by provider; delivery not yet confirmed"
          icon={Send}
          label="Accepted"
          tone="amber"
          value={summary.accepted}
        />
        <StatCard
          hint="Confirmed by provider status"
          icon={Send}
          label="Delivered"
          tone="mint"
          value={summary.delivered}
        />
        <StatCard
          hint="Provider rejected or failed"
          icon={Send}
          label="Failed"
          tone="violet"
          value={summary.failed}
        />
      </div>

      <section
        aria-label="SMS history table"
        className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2.5 px-4 pt-4 pb-3">
          <TableSearch
            label="Search SMS history"
            onChange={(value) => {
              setSearch(value);
              setPage(1);
            }}
            placeholder="Search recipient, message, sender or ID…"
            value={search}
          />
          <select
            aria-label="Filter SMS history by status"
            className="h-9 w-auto rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 outline-none focus-visible:border-blue-500"
            onChange={(event) => {
              setStatusFilter(event.target.value);
              setPage(1);
            }}
            value={statusFilter}
          >
            <option value="all">All statuses</option>
            <option value="PENDING_SUBMISSION">Pending submission</option>
            <option value="PROVIDER_ACCEPTED">Provider accepted</option>
            <option value="DELIVERED">Delivered</option>
            <option value="FAILED">Failed</option>
            <option value="UNKNOWN">Unknown</option>
          </select>
        </div>
        {loading ? (
          <LoadingState label="Loading SMS history from MongoDB…" />
        ) : loadError ? (
          <ErrorState
            action={
              <Button
                className="h-9 px-3.5 text-xs"
                onClick={() => void reload()}
                type="button"
              >
                Try again
              </Button>
            }
            message={loadError}
            title="SMS history could not be loaded"
          />
        ) : (
          <>
            <DataTable
              caption="Live SMS history from MongoDB"
              columns={columns}
              emptyMessage="No SMS messages match the current search and status filter. Use Send SMS to create the first message record."
              emptyTitle="No messages found"
              getRowId={(row) => row.id}
              rows={paged.rows}
            />
            <TablePagination
              itemLabel="messages"
              onPageChange={setPage}
              page={paged.page}
              showSampleLabel={false}
              totalItems={paged.totalItems}
              totalPages={paged.totalPages}
            />
          </>
        )}
      </section>

      {selected && (
        <SmsMessageDetailsDialog
          message={selected}
          onCancel={() => setSelected(null)}
        />
      )}
    </>
  );
}
