"use client";

// Reusable read-only contact details dialog showing live MongoDB timestamps
// and optional group assignment. No secrets exist in contact records.

import { FormDialog } from "@/components/dashboard/dialogs";
import { Badge } from "@/components/ui/badge";
import {
  formatContactDate,
  type ContactRecord,
} from "@/lib/contacts-api";

export function ContactDetailsDialog({
  contact,
  onCancel,
}: {
  contact: ContactRecord;
  onCancel: () => void;
}) {
  return (
    <FormDialog
      cancelLabel="Close"
      onCancel={onCancel}
      onSubmit={onCancel}
      open
      submitLabel="Done"
      title={contact.name}
      wide
    >
      <div className="grid gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="info">Live MongoDB contact</Badge>
          {contact.groupName ? (
            <Badge variant="success">{contact.groupName}</Badge>
          ) : (
            <Badge variant="outline">Unassigned</Badge>
          )}
        </div>
        <dl className="grid grid-cols-1 gap-3 text-[11px] sm:grid-cols-2">
          <div>
            <dt className="text-slate-500">Email address</dt>
            <dd className="mt-0.5 font-medium break-all text-slate-800">
              {contact.email}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Phone number</dt>
            <dd className="mt-0.5 font-medium text-slate-800">{contact.phone}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Contact group</dt>
            <dd className="mt-0.5 font-medium text-slate-800">
              {contact.groupName ?? "Unassigned"}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Created</dt>
            <dd className="mt-0.5 font-medium text-slate-800">
              {formatContactDate(contact.createdAt)}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Last updated</dt>
            <dd className="mt-0.5 font-medium text-slate-800">
              {formatContactDate(contact.updatedAt)}
            </dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-slate-500">Record ID</dt>
            <dd className="mt-0.5 font-mono text-[10px] break-all text-slate-700">
              {contact.id}
            </dd>
          </div>
        </dl>
      </div>
    </FormDialog>
  );
}
