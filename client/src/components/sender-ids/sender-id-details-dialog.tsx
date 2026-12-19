"use client";

// Reusable Sender ID details dialog for both Admin (own request) and Super
// Admin (review registry) pages. Shows status, evidence image link/thumbnail,
// review note, reviewer/timestamps and never exposes private credentials.

import { ExternalLink } from "lucide-react";
import { FormDialog } from "@/components/dashboard/dialogs";
import { StatusBadge } from "@/components/dashboard/primitives";
import {
  formatSenderIdDate,
  type SenderIdRecord,
} from "@/lib/sender-id-api";

export function SenderIdDetailsDialog({
  record,
  onCancel,
}: {
  record: SenderIdRecord;
  onCancel: () => void;
}) {
  return (
    <FormDialog
      cancelLabel="Close"
      onCancel={onCancel}
      onSubmit={onCancel}
      open
      submitLabel="Done"
      title={`Sender ID — ${record.name}`}
      wide
    >
      <div className="grid gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={record.status} />
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
            Live MongoDB record
          </span>
        </div>
        <dl className="grid grid-cols-1 gap-3 text-[11px] sm:grid-cols-2">
          <div>
            <dt className="text-slate-500">Country</dt>
            <dd className="font-medium text-slate-800">{record.country}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Submitted</dt>
            <dd className="font-medium text-slate-800">
              {formatSenderIdDate(record.createdAt)}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Requester</dt>
            <dd className="font-medium text-slate-800">
              {record.ownerName || "—"}{" "}
              <span className="text-slate-500">({record.ownerEmail || "—"})</span>
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Updated</dt>
            <dd className="font-medium text-slate-800">
              {formatSenderIdDate(record.updatedAt)}
            </dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-slate-500">Review note</dt>
            <dd className="font-medium text-slate-800">
              {record.reviewNote || "No review note yet."}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Reviewed by</dt>
            <dd className="font-medium text-slate-800">
              {record.reviewedByEmail || "—"}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Reviewed at</dt>
            <dd className="font-medium text-slate-800">
              {formatSenderIdDate(record.reviewedAt)}
            </dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-slate-500">Record ID</dt>
            <dd className="break-all font-mono text-[10px] text-slate-700">
              {record.id}
            </dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-slate-500">Evidence image</dt>
            <dd className="mt-1">
              {record.evidenceImage?.url ? (
                <div className="flex flex-wrap items-start gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    alt={`Evidence image for ${record.name}`}
                    className="h-28 max-w-[240px] rounded-lg border border-slate-200 bg-white object-contain"
                    src={record.evidenceImage.thumbUrl ?? record.evidenceImage.url}
                  />
                  <div className="grid gap-1 text-[10px] text-slate-600">
                    <span className="font-semibold text-slate-800">
                      Hosted on {record.evidenceImage.hostedBy === "imgbb" ? "ImgBB" : record.evidenceImage.hostedBy}
                    </span>
                    <span>Uploaded {formatSenderIdDate(record.evidenceImage.uploadedAt)}</span>
                    <a
                      className="inline-flex w-fit items-center gap-1 font-semibold text-blue-600 underline-offset-2 hover:underline"
                      href={record.evidenceImage.url}
                      rel="noopener noreferrer"
                      target="_blank"
                    >
                      Open full image <ExternalLink aria-hidden="true" className="size-3" />
                    </a>
                  </div>
                </div>
              ) : (
                <span className="text-slate-500">No evidence image uploaded.</span>
              )}
            </dd>
          </div>
        </dl>
      </div>
    </FormDialog>
  );
}
