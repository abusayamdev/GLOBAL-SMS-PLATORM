"use client";

import { useMemo, useState, type FormEvent } from "react";
import { MessageSquare, Send } from "lucide-react";
import { ConfirmDialog } from "@/components/dashboard/dialogs";
import { DemoTag, PageHeader, StatusBadge } from "@/components/dashboard/primitives";
import {
  demoContacts,
  demoContactGroups,
  demoSenderIds,
} from "@/lib/demo-data";

type RecipientMode = "single" | "contact" | "group";

export default function AdminSendSmsPage() {
  const approvedSenders = useMemo(
    () => demoSenderIds.filter((sender) => sender.status === "approved"),
    []
  );
  const [senderId, setSenderId] = useState(approvedSenders[0]?.name ?? "");
  const [mode, setMode] = useState<RecipientMode>("single");
  const [singleRecipient, setSingleRecipient] = useState("");
  const [contactId, setContactId] = useState(demoContacts[0]?.id ?? "");
  const [groupId, setGroupId] = useState(demoContactGroups[0]?.id ?? "");
  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [previewNotice, setPreviewNotice] = useState("");

  const selectedContact = demoContacts.find((contact) => contact.id === contactId);
  const selectedGroup = demoContactGroups.find((group) => group.id === groupId);

  const recipientDisplay = useMemo(() => {
    if (mode === "single") return singleRecipient.trim();
    if (mode === "contact") return selectedContact ? `${selectedContact.name} (${selectedContact.phone})` : "";
    return selectedGroup ? `${selectedGroup.name} — ${selectedGroup.members} sample members` : "";
  }, [mode, selectedContact, selectedGroup, singleRecipient]);

  const segments = Math.max(1, Math.ceil(message.length / 160));

  function validate() {
    const nextErrors: Record<string, string> = {};
    if (!senderId) nextErrors.senderId = "Choose an approved Sender ID.";
    if (mode === "single") {
      if (!singleRecipient.trim()) {
        nextErrors.recipient = "Enter a recipient phone number.";
      } else if (singleRecipient.replace(/[^\d]/g, "").length < 8) {
        nextErrors.recipient = "Enter a valid phone number with country code.";
      }
    }
    if (mode === "contact" && !contactId) nextErrors.recipient = "Choose a contact.";
    if (mode === "group" && !groupId) nextErrors.recipient = "Choose a contact group.";
    if (!message.trim()) nextErrors.message = "Enter a message.";
    else if (message.length > 320) nextErrors.message = "Preview limit is 320 characters (2 segments).";
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPreviewNotice("");
    if (!validate()) return;
    setConfirmOpen(true);
  }

  return (
    <>
      <PageHeader
        description="Compose a single SMS with recipient selection, character counter and preview. This is a UI design preview — no SMS is sent and no provider is called."
        eyebrow="Send SMS"
        actions={<DemoTag />}
        title="Send a message"
      />

      {previewNotice && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-5 text-amber-800" role="status">{previewNotice}</div>
      )}

      <form className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]" noValidate onSubmit={handleSubmit}>
        <div className="grid gap-4">
          <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs" aria-labelledby="send-recipient-title">
            <div className="mb-3.5 flex flex-wrap items-start justify-between gap-2.5">
              <div>
                <h2 id="send-recipient-title">Recipient and sender</h2>
                <p className="mt-1 text-[10px] leading-4 text-slate-500">Select who receives the message and which approved Sender ID to show.</p>
              </div>
            </div>
            <div className="grid gap-4">
              <div className="grid gap-1.5">
                <label htmlFor="send-sender-id">Sender ID</label>
                <select
                  aria-invalid={errors.senderId ? true : undefined}
                  className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 outline-none focus-visible:border-blue-500 focus-visible:ring-3 focus-visible:ring-blue-500/15"
                  id="send-sender-id"
                  onChange={(event) => setSenderId(event.target.value)}
                  value={senderId}
                >
                  {approvedSenders.map((sender) => (
                    <option key={sender.id} value={sender.name}>
                      {sender.name} — {sender.country}
                    </option>
                  ))}
                </select>
                {errors.senderId && <p className="text-[11px] text-red-700">{errors.senderId}</p>}
              </div>

              <div className="grid gap-1.5">
                <span className="text-[11px] font-semibold text-slate-700">Recipient selection</span>
                <div className="flex flex-wrap gap-2" role="group" aria-label="Recipient selection mode">
                  {([
                    { id: "single", label: "Single number" },
                    { id: "contact", label: "Contact" },
                    { id: "group", label: "Contact group" },
                  ] as const).map((option) => (
                    <button
                      aria-pressed={mode === option.id}
                      className={
                        mode === option.id
                          ? "inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-transparent bg-blue-600 px-3 text-[11px] font-semibold leading-none text-white transition-colors hover:bg-blue-700"
                          : "inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-[11px] font-semibold leading-none text-slate-800 transition-colors hover:bg-slate-50"
                      }
                      key={option.id}
                      onClick={() => {
                        setMode(option.id);
                        setErrors((current) => ({ ...current, recipient: "" }));
                      }}
                      type="button"
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>

              {mode === "single" && (
                <div className="grid gap-1.5">
                  <label htmlFor="send-recipient">Recipient phone number</label>
                  <input
                    aria-invalid={errors.recipient ? true : undefined}
                    className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 outline-none transition-colors placeholder:text-slate-400 read-only:bg-slate-50 focus-visible:border-blue-500 focus-visible:ring-3 focus-visible:ring-blue-500/15"
                    id="send-recipient"
                    onChange={(event) => setSingleRecipient(event.target.value)}
                    placeholder="+8801XXXXXXXXX"
                    type="tel"
                    value={singleRecipient}
                  />
                  {errors.recipient && <p className="text-[11px] text-red-700">{errors.recipient}</p>}
                </div>
              )}

              {mode === "contact" && (
                <div className="grid gap-1.5">
                  <label htmlFor="send-contact">Contact</label>
                  <select
                    className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 outline-none focus-visible:border-blue-500 focus-visible:ring-3 focus-visible:ring-blue-500/15"
                    id="send-contact"
                    onChange={(event) => setContactId(event.target.value)}
                    value={contactId}
                  >
                    {demoContacts.map((contact) => (
                      <option key={contact.id} value={contact.id}>
                        {contact.name} — {contact.phone}
                      </option>
                    ))}
                  </select>
                  {errors.recipient && <p className="text-[11px] text-red-700">{errors.recipient}</p>}
                </div>
              )}

              {mode === "group" && (
                <div className="grid gap-1.5">
                  <label htmlFor="send-group">Contact group</label>
                  <select
                    className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 outline-none focus-visible:border-blue-500 focus-visible:ring-3 focus-visible:ring-blue-500/15"
                    id="send-group"
                    onChange={(event) => setGroupId(event.target.value)}
                    value={groupId}
                  >
                    {demoContactGroups.map((group) => (
                      <option key={group.id} value={group.id}>
                        {group.name} — {group.members} sample members
                      </option>
                    ))}
                  </select>
                  {errors.recipient && <p className="text-[11px] text-red-700">{errors.recipient}</p>}
                </div>
              )}
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs" aria-labelledby="send-composer-title">
            <div className="mb-3.5 flex flex-wrap items-start justify-between gap-2.5">
              <div>
                <h2 id="send-composer-title">Message composer</h2>
                <p className="mt-1 text-[10px] leading-4 text-slate-500">Write a concise message for preview.</p>
              </div>
              <MessageSquare aria-hidden="true" className="size-4 text-muted-foreground" />
            </div>
            <div className="grid gap-1.5">
              <label htmlFor="send-message">Message text</label>
              <textarea
                aria-describedby="send-message-counter"
                aria-invalid={errors.message ? true : undefined}
                className="min-h-24 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 outline-none placeholder:text-slate-400 focus-visible:border-blue-500 focus-visible:ring-3 focus-visible:ring-blue-500/15"
                id="send-message"
                maxLength={380}
                onChange={(event) => setMessage(event.target.value)}
                placeholder="Type your message preview…"
                value={message}
              />
              {errors.message && <p className="text-[11px] text-red-700">{errors.message}</p>}
              <small id="send-message-counter">
                {message.length} / 160 characters · {segments} preview segment{segments === 1 ? "" : "s"}
              </small>
            </div>
            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <button className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-transparent px-3 text-[11px] font-semibold leading-none transition-colors disabled:cursor-not-allowed disabled:opacity-55 [&_svg]:size-4 border-slate-200 bg-white text-slate-800 hover:bg-slate-50" onClick={() => setMessage("")} type="button">
                Clear message
              </button>
              <button className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-transparent px-3 text-[11px] font-semibold leading-none transition-colors disabled:cursor-not-allowed disabled:opacity-55 [&_svg]:size-4 bg-blue-600 text-white hover:bg-blue-700" type="submit">
                <Send aria-hidden="true" />
                Review & send preview
              </button>
            </div>
          </section>
        </div>

        <div className="grid gap-4">
          <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs" aria-labelledby="send-preview-title">
            <div className="mb-3.5 flex flex-wrap items-start justify-between gap-2.5">
              <div>
                <h2 id="send-preview-title">Message preview</h2>
                <p className="mt-1 text-[10px] leading-4 text-slate-500">How the recipient would see the message.</p>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] leading-4 font-semibold whitespace-nowrap text-slate-600">Preview</span>
            </div>
            <div className="rounded-2xl border border-[#e1e8f2] bg-[#f8fbff] p-4">
              <div className="mb-3 flex items-center justify-between gap-2">
                <StatusBadge label={senderId || "Sender ID"} tone="info" />
                <span className="text-[10px] text-muted-foreground">SMS preview</span>
              </div>
              <div className="max-w-[92%] rounded-2xl rounded-tl-md border border-[#dfe8f6] bg-white px-3.5 py-2.5 text-[12px] leading-6 text-[#344a66] shadow-sm">
                {message.trim() || "Your message preview will appear here."}
              </div>
              <p className="mt-3 text-[10px] leading-5 text-muted-foreground">
                To: {recipientDisplay || "Select a recipient"} · {segments} segment{segments === 1 ? "" : "s"}
              </p>
            </div>
            <p className="text-[10px] leading-5 text-slate-500 mt-3">
              Delivery dates and final status are never shown until a real provider
              confirms them. No message is sent from this preview.
            </p>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs" aria-labelledby="send-checklist-title">
            <div className="mb-3.5 flex flex-wrap items-start justify-between gap-2.5">
              <h2 id="send-checklist-title">Before sending</h2>
            </div>
            <ul className="mt-4 grid list-none gap-2.5 p-0 [&_li]:flex [&_li]:items-start [&_li]:gap-2 [&_li]:text-xs [&_li]:leading-6 [&_li]:text-slate-600 [&_svg]:mt-0.5 [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-emerald-600">
              <li>Confirm the recipient has consented to receive SMS.</li>
              <li>Use an approved Sender ID for the destination country.</li>
              <li>Keep messages concise to limit segments and cost.</li>
              <li>Delivery is confirmed only by a real provider status update.</li>
            </ul>
          </section>
        </div>
      </form>

      <ConfirmDialog
        confirmLabel="Confirm preview"
        description={`This is a design preview. Confirming will not send an SMS. Recipient: ${recipientDisplay || "none selected"} · Sender ID: ${senderId || "none"} · ${segments} segment${segments === 1 ? "" : "s"}.`}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => {
          setConfirmOpen(false);
          setPreviewNotice(
            "UI preview only — no SMS was sent. SMS provider integration is not implemented yet."
          );
        }}
        open={confirmOpen}
        title="Confirm sending preview?"
      />
    </>
  );
}
