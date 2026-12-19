"use client";

// Read-only SMS message details dialog. Shows persisted provider/lifecycle
// metadata and message content for the owner's own message; test/mock records
// are clearly labelled as simulated so no real carrier delivery is implied.

import { FormDialog } from "@/components/dashboard/dialogs";
import { Badge } from "@/components/ui/badge";
import { StatusBadge } from "@/components/dashboard/primitives";
import {
  formatSmsDate,
  smsStatusLabel,
  smsStatusTone,
  type SmsMessageRecord,
} from "@/lib/sms-api";

export function SmsMessageDetailsDialog({
  message,
  onCancel,
}: {
  message: SmsMessageRecord;
  onCancel: () => void;
}) {
  return (
    <FormDialog
      cancelLabel="Close"
      onCancel={onCancel}
      onSubmit={onCancel}
      open
      submitLabel="Done"
      title={`Message ${message.id.slice(-8)}`}
      wide
    >
      <div className="grid gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge
            label={smsStatusLabel(message.status)}
            tone={smsStatusTone(message.status)}
          />
          {message.simulated ? (
            <Badge variant="warning">Test mode — no real SMS sent</Badge>
          ) : (
            <Badge variant="success">Live provider</Badge>
          )}
          <Badge variant="outline">
            {message.provider === "twilio" ? "Twilio" : "Mock provider"}
          </Badge>
        </div>

        <dl className="grid grid-cols-1 gap-3 text-[11px] sm:grid-cols-2">
          <div>
            <dt className="text-slate-500">Recipient</dt>
            <dd className="mt-0.5 font-medium break-all text-slate-800">
              {message.recipient}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Sender ID</dt>
            <dd className="mt-0.5 font-medium text-slate-800">
              {message.senderName || "—"}
              {message.senderCountry ? (
                <span className="font-normal text-slate-500">
                  {" "}
                  · {message.senderCountry}
                </span>
              ) : null}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Encoding / segments</dt>
            <dd className="mt-0.5 font-medium text-slate-800">
              {message.encoding} · {message.segmentCount} segment
              {message.segmentCount === 1 ? "" : "s"}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Provider status</dt>
            <dd className="mt-0.5 font-medium break-all text-slate-800">
              {message.providerStatus || "—"}
              {message.providerReasonCode
                ? ` (${message.providerReasonCode})`
                : ""}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Created</dt>
            <dd className="mt-0.5 font-medium text-slate-800">
              {formatSmsDate(message.createdAt)}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Provider accepted at</dt>
            <dd className="mt-0.5 font-medium text-slate-800">
              {formatSmsDate(message.providerAcceptedAt)}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Delivered at</dt>
            <dd className="mt-0.5 font-medium text-slate-800">
              {formatSmsDate(message.deliveredAt)}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Provider message ID</dt>
            <dd className="mt-0.5 font-mono text-[10px] break-all text-slate-700">
              {message.providerMessageId || "—"}
            </dd>
          </div>
          {message.failureCode && (
            <div className="sm:col-span-2">
              <dt className="text-slate-500">Failure code</dt>
              <dd className="mt-0.5 font-medium text-red-700">
                {message.failureCode}
              </dd>
            </div>
          )}
          <div className="sm:col-span-2">
            <dt className="text-slate-500">Record ID</dt>
            <dd className="mt-0.5 font-mono text-[10px] break-all text-slate-700">
              {message.id}
            </dd>
          </div>
        </dl>

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs leading-6 whitespace-pre-wrap text-slate-700">
          {message.text}
        </div>

        <p className="text-[10px] leading-5 text-slate-500">
          {message.simulated
            ? "This message was handled by the test/mock provider. No real SMS was sent and no carrier delivery is implied."
            : "Provider acceptance is not proof of delivery. Final delivery is updated only by a verified provider status callback."}
        </p>
      </div>
    </FormDialog>
  );
}
