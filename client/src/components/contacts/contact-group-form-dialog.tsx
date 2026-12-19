"use client";

// Create/edit contact group dialog using shadcn FormDialog/Input/Label/Textarea.
// Group name uniqueness is enforced case-insensitively per owner on the server.

import { useState } from "react";
import { FormDialog } from "@/components/dashboard/dialogs";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { ContactGroupRecord } from "@/lib/contacts-api";

export type ContactGroupFormPayload = {
  name: string;
  description: string;
};

export function ContactGroupFormDialog({
  group = null,
  busy = false,
  error = "",
  onCancel,
  onSubmit,
}: {
  group?: ContactGroupRecord | null;
  busy?: boolean;
  error?: string;
  onCancel: () => void;
  onSubmit: (payload: ContactGroupFormPayload) => void;
}) {
  const [name, setName] = useState(group?.name ?? "");
  const [description, setDescription] = useState(group?.description ?? "");
  const [localError, setLocalError] = useState("");

  function handleSubmit() {
    const cleanName = name.trim();
    const cleanDescription = description.trim();
    if (!cleanName || cleanName.length > 80) {
      setLocalError("Group name must be 1 to 80 characters.");
      return;
    }
    if (cleanDescription.length > 300) {
      setLocalError("Group description must be 300 characters or fewer.");
      return;
    }
    setLocalError("");
    onSubmit({ name: cleanName, description: cleanDescription });
  }

  const shownError = localError || error;

  return (
    <FormDialog
      cancelLabel="Cancel"
      description="Group changes are saved to MongoDB for your account. Deleting a group later unassigns its contacts without deleting them."
      onCancel={onCancel}
      onSubmit={handleSubmit}
      open
      submitLabel={busy ? "Saving…" : group ? "Update group" : "Create group"}
      title={group ? "Edit contact group" : "Create contact group"}
    >
      <div className="grid gap-3">
        <div className="grid gap-1.5">
          <Label className="text-[11px] text-slate-700" htmlFor="group-form-name">
            Group name
          </Label>
          <Input
            className="h-9 text-xs"
            disabled={busy}
            id="group-form-name"
            maxLength={80}
            onChange={(event) => setName(event.target.value)}
            placeholder="Customers"
            type="text"
            value={name}
          />
          <p className="text-[10px] text-slate-500">
            Names are unique per account and compared case-insensitively.
          </p>
        </div>
        <div className="grid gap-1.5">
          <Label
            className="text-[11px] text-slate-700"
            htmlFor="group-form-description"
          >
            Description (optional)
          </Label>
          <Textarea
            className="min-h-20 text-xs"
            disabled={busy}
            id="group-form-description"
            maxLength={300}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Who belongs in this group?"
            value={description}
          />
          <p className="text-[10px] text-slate-500">
            Optional, up to 300 characters.
          </p>
        </div>
      </div>
      {shownError && (
        <p className="mt-2 text-[11px] text-red-700" role="alert">
          {shownError}
        </p>
      )}
    </FormDialog>
  );
}
