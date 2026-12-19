"use client";

// Super Admin approve/reject dialog for a pending Sender ID request. Keeps the
// review note local and delegates the real API call to the page.

import { useState } from "react";
import { FormDialog } from "@/components/dashboard/dialogs";
import { StatusBadge } from "@/components/dashboard/primitives";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { SenderIdRecord } from "@/lib/sender-id-api";

export function SenderIdReviewDialog({
  record,
  decision,
  busy = false,
  error = "",
  onCancel,
  onSubmit,
}: {
  record: SenderIdRecord;
  decision: "approve" | "reject";
  busy?: boolean;
  error?: string;
  onCancel: () => void;
  onSubmit: (reviewNote: string) => void;
}) {
  const [reviewNote, setReviewNote] = useState("");
  const label = decision === "approve" ? "Approve" : "Reject";

  return (
    <FormDialog
      cancelLabel="Cancel"
      description={
        decision === "approve"
          ? `Approve Sender ID "${record.name}" for ${record.country}? This makes it an approved record in MongoDB and is audited.`
          : `Reject Sender ID "${record.name}" for ${record.country}? A review note helps the requester understand why. This is audited.`
      }
      onCancel={onCancel}
      onSubmit={() => onSubmit(reviewNote)}
      open
      submitLabel={busy ? "Saving…" : `${label} Sender ID`}
      title={`${label} Sender ID — ${record.name}`}
    >
      <div className="grid gap-3">
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-[11px] text-slate-600">
          <StatusBadge status={record.status} />
          <span>
            {record.name} · {record.country} · requested by{" "}
            {record.ownerEmail || "unknown"}
          </span>
        </div>
        <div className="grid gap-1.5">
          <Label className="text-[11px] text-slate-700" htmlFor="sender-review-note">
            Review note {decision === "reject" ? "(recommended)" : "(optional)"}
          </Label>
          <Textarea
            className="min-h-20 text-xs"
            disabled={busy}
            id="sender-review-note"
            maxLength={300}
            onChange={(event) => setReviewNote(event.target.value)}
            placeholder={
              decision === "approve"
                ? "Approved for the selected destination route."
                : "Explain why this Sender ID request was rejected."
            }
            value={reviewNote}
          />
          <p className="text-[10px] text-slate-500">
            Maximum 300 characters. The note is saved with the request and audit event.
          </p>
        </div>
        {error && (
          <p className="text-[11px] text-red-700" role="alert">
            {error}
          </p>
        )}
      </div>
    </FormDialog>
  );
}
