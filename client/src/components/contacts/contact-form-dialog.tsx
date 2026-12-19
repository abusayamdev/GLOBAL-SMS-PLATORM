"use client";

// Create/edit contact dialog using shadcn FormDialog/Input/Label. Validates
// name/email/phone client-side and lets the owner optionally assign one of
// their live contact groups (or leave the contact unassigned).

import { useState } from "react";
import { FormDialog } from "@/components/dashboard/dialogs";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PhoneNumberInput } from "@/components/ui/phone-number-input";
import type {
  ContactGroupRecord,
  ContactRecord,
} from "@/lib/contacts-api";
import {
  buildE164Phone,
  parsePhoneToCountryParts,
} from "@/lib/country-calling-codes";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type ContactFormPayload = {
  name: string;
  email: string;
  phone: string;
  groupId: string | null;
};

export function ContactFormDialog({
  contact = null,
  groups,
  busy = false,
  error = "",
  onCancel,
  onSubmit,
}: {
  contact?: ContactRecord | null;
  groups: ContactGroupRecord[];
  busy?: boolean;
  error?: string;
  onCancel: () => void;
  onSubmit: (payload: ContactFormPayload) => void;
}) {
  const [name, setName] = useState(contact?.name ?? "");
  const [email, setEmail] = useState(contact?.email ?? "");
  const initialPhoneParts = parsePhoneToCountryParts(contact?.phone ?? "");
  const [phone, setPhone] = useState(
    contact?.phone
      ? buildE164Phone(initialPhoneParts.iso2, initialPhoneParts.localNumber) ||
          contact.phone
      : ""
  );
  const [groupId, setGroupId] = useState(contact?.groupId ?? "");
  const [localError, setLocalError] = useState("");

  function handleSubmit() {
    const cleanName = name.trim();
    const cleanEmail = email.trim();
    const cleanPhone = phone.trim();
    if (!cleanName || cleanName.length > 100) {
      setLocalError("Contact name must be 1 to 100 characters.");
      return;
    }
    if (!EMAIL_PATTERN.test(cleanEmail) || cleanEmail.length > 254) {
      setLocalError("Enter a valid email address.");
      return;
    }
    const digits = cleanPhone.replace(/[^\d]/g, "");
    if (
      !/^\+[1-9]\d{7,14}$/.test(cleanPhone) ||
      digits.length < 8 ||
      digits.length > 15
    ) {
      setLocalError(
        "Choose the country and enter a valid national phone number (E.164 format)."
      );
      return;
    }
    setLocalError("");
    onSubmit({
      name: cleanName,
      email: cleanEmail,
      phone: cleanPhone,
      groupId: groupId || null,
    });
  }

  const shownError = localError || error;

  return (
    <FormDialog
      cancelLabel="Cancel"
      description="Contact changes are saved to MongoDB for your account. Duplicate email addresses and phone numbers are prevented per owner."
      onCancel={onCancel}
      onSubmit={handleSubmit}
      open
      submitLabel={busy ? "Saving…" : contact ? "Update contact" : "Add contact"}
      title={contact ? "Edit contact" : "Add contact"}
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="grid gap-1.5 sm:col-span-2">
          <Label className="text-[11px] text-slate-700" htmlFor="contact-form-name">
            Contact name
          </Label>
          <Input
            className="h-9 text-xs"
            disabled={busy}
            id="contact-form-name"
            maxLength={100}
            onChange={(event) => setName(event.target.value)}
            placeholder="Alice Rahman"
            type="text"
            value={name}
          />
        </div>
        <div className="grid gap-1.5">
          <Label className="text-[11px] text-slate-700" htmlFor="contact-form-email">
            Email address
          </Label>
          <Input
            className="h-9 text-xs"
            disabled={busy}
            id="contact-form-email"
            maxLength={254}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="alice@example.com"
            type="email"
            value={email}
          />
        </div>
        <div className="sm:col-span-2">
          <PhoneNumberInput
            disabled={busy}
            error={localError && localError.includes("phone") ? localError : ""}
            hint="The country code is selected dynamically; the saved value is stored in international E.164 format."
            id="contact-form-phone"
            initialValue={contact?.phone ?? ""}
            label="Phone number"
            onChange={setPhone}
            placeholder="1711000001"
          />
        </div>
        <div className="grid gap-1.5 sm:col-span-2">
          <Label className="text-[11px] text-slate-700" htmlFor="contact-form-group">
            Contact group
          </Label>
          <select
            className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 outline-none focus-visible:border-blue-500 focus-visible:ring-3 focus-visible:ring-blue-500/15"
            disabled={busy}
            id="contact-form-group"
            onChange={(event) => setGroupId(event.target.value)}
            value={groupId}
          >
            <option value="">Unassigned</option>
            {groups.map((group) => (
              <option key={group.id} value={group.id}>
                {group.name}
              </option>
            ))}
          </select>
          <p className="text-[10px] text-slate-500">
            Each contact can belong to one group. Create groups from Contact Groups.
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
