"use client";

// Live Admin Send SMS composer. Loads approved Sender IDs and owner contacts
// from MongoDB, validates an international E.164 recipient and GTP/UCS-2
// segments, obtains confirmation, and submits one SMS to the same-origin API.
// Mock/test mode is clearly labelled so no real SMS is implied unless Twilio is
// configured and selected live on the server. Group/bulk sending is not part of
// this single-SMS phase.

import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { MessageSquare, Send } from "lucide-react";
import { ConfirmDialog } from "@/components/dashboard/dialogs";
import {
  ErrorState,
  LoadingState,
  PageHeader,
  StatusBadge,
} from "@/components/dashboard/primitives";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { PhoneNumberInput } from "@/components/ui/phone-number-input";
import { Textarea } from "@/components/ui/textarea";
import { fetchContacts, type ContactRecord } from "@/lib/contacts-api";
import { fetchSenderIds, type SenderIdRecord } from "@/lib/sender-id-api";
import {
  analyzeSmsTextClient,
  fetchSmsOverview,
  formatSmsDate,
  isValidSmsRecipient,
  sendSms,
  SMS_MAX_TEXT_LENGTH,
  smsStatusLabel,
  smsStatusTone,
  type SmsMessageRecord,
  type SmsProviderPublicInfo,
} from "@/lib/sms-api";

type RecipientMode = "single" | "contact";

function errorMessage(caught: unknown, fallback: string) {
  return caught instanceof Error ? caught.message : fallback;
}

function createIdempotencyKey() {
  try {
    if (typeof globalThis.crypto?.randomUUID === "function") {
      return globalThis.crypto.randomUUID();
    }
  } catch {
    // Fallback below covers older/insecure browser contexts.
  }
  return `sms-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export default function AdminSendSmsPage() {
  const [approvedSenders, setApprovedSenders] = useState<SenderIdRecord[]>([]);
  const [contacts, setContacts] = useState<ContactRecord[]>([]);
  const [providerInfo, setProviderInfo] = useState<SmsProviderPublicInfo | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [senderId, setSenderId] = useState("");
  const [mode, setMode] = useState<RecipientMode>("single");
  const [recipientE164, setRecipientE164] = useState("");
  const [phoneInputKey, setPhoneInputKey] = useState(0);
  const [contactId, setContactId] = useState("");
  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [lastSent, setLastSent] = useState<SmsMessageRecord | null>(null);
  const [sendNotice, setSendNotice] = useState("");
  const [sendError, setSendError] = useState("");

  function applyLoadedData(
    sendersData: Awaited<ReturnType<typeof fetchSenderIds>>,
    contactsData: Awaited<ReturnType<typeof fetchContacts>>,
    smsData: Awaited<ReturnType<typeof fetchSmsOverview>>
  ) {
    const approved = sendersData.senderIds.filter(
      (sender) => sender.status === "approved"
    );
    setApprovedSenders(approved);
    setContacts(contactsData.contacts);
    setProviderInfo(smsData.provider);
    setSenderId((current) =>
      approved.some((sender) => sender.id === current)
        ? current
        : (approved[0]?.id ?? "")
    );
    setContactId((current) =>
      contactsData.contacts.some((contact) => contact.id === current)
        ? current
        : (contactsData.contacts[0]?.id ?? "")
    );
  }

  async function loadData() {
    setLoading(true);
    setLoadError("");
    try {
      const [sendersData, contactsData, smsData] = await Promise.all([
        fetchSenderIds(),
        fetchContacts(),
        fetchSmsOverview(),
      ]);
      applyLoadedData(sendersData, contactsData, smsData);
    } catch (caught) {
      setLoadError(errorMessage(caught, "SMS send page data could not be loaded."));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      fetchSenderIds(controller.signal),
      fetchContacts(controller.signal),
      fetchSmsOverview(controller.signal),
    ])
      .then(([sendersData, contactsData, smsData]) => {
        if (controller.signal.aborted) return;
        applyLoadedData(sendersData, contactsData, smsData);
        setLoadError("");
      })
      .catch((caught) => {
        if (controller.signal.aborted) return;
        setLoadError(
          errorMessage(caught, "SMS send page data could not be loaded.")
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);

  const selectedSender = approvedSenders.find((sender) => sender.id === senderId);
  const selectedContact = contacts.find((contact) => contact.id === contactId);
  const recipientValue =
    mode === "single"
      ? recipientE164
      : (selectedContact?.phone ?? "").trim();
  const recipientDisplay =
    mode === "single"
      ? recipientE164
      : selectedContact
        ? `${selectedContact.name} (${selectedContact.phone})`
        : "";

  const analysis = useMemo(() => analyzeSmsTextClient(message), [message]);
  const providerNote =
    providerInfo?.live
      ? providerInfo.configured
        ? "Live provider mode: sending will submit this message to the configured SMS provider. Provider acceptance is not final delivery."
        : "Live provider is selected but not fully configured on the server; sending will fail closed until the Super Admin configures it."
      : "Test mode: the mock provider is active. The message record is saved in MongoDB as simulated provider acceptance, and no real SMS is sent.";

  function validate() {
    const nextErrors: Record<string, string> = {};
    if (!senderId || !selectedSender) {
      nextErrors.senderId = "Choose an approved Sender ID.";
    }
    if (mode === "single") {
      if (!recipientE164) {
        nextErrors.recipient = "Choose a country and enter a recipient number.";
      } else if (!isValidSmsRecipient(recipientE164)) {
        nextErrors.recipient =
          "Enter a valid national number (total 8–15 digits including country code).";
      }
    } else {
      if (!contactId || !selectedContact) {
        nextErrors.recipient = "Choose a contact.";
      } else if (!isValidSmsRecipient(selectedContact.phone)) {
        nextErrors.recipient =
          "The selected contact's phone number must be in international E.164 format.";
      }
    }
    const trimmed = message.trim();
    if (!trimmed) {
      nextErrors.message = "Enter a message.";
    } else if (trimmed.length > SMS_MAX_TEXT_LENGTH) {
      nextErrors.message = `Message must be ${SMS_MAX_TEXT_LENGTH} characters or fewer.`;
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSendNotice("");
    setSendError("");
    if (!validate()) return;
    setConfirmOpen(true);
  }

  async function handleConfirmSend() {
    setConfirmOpen(false);
    setSubmitting(true);
    setSendNotice("");
    setSendError("");
    setLastSent(null);
    try {
      const result = await sendSms({
        recipient: recipientValue,
        senderIdId: senderId,
        text: message.trim(),
        idempotencyKey: createIdempotencyKey(),
      });
      setLastSent(result.message);
      setSendNotice(
        result.created
          ? result.message.simulated
            ? "Message saved in MongoDB with simulated provider acceptance. No real SMS was sent because the mock test provider is active."
            : "Message submitted. The provider accepted the request; final delivery will be updated by provider status."
          : "An existing message record was returned for this idempotent request."
      );
      setMessage("");
      setRecipientE164("");
      setPhoneInputKey((current) => current + 1);
    } catch (caught) {
      setSendError(errorMessage(caught, "Unable to send the SMS message."));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <PageHeader
        actions={
          <Link
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-[11px] font-semibold leading-none text-slate-800 transition-colors hover:bg-slate-50"
            href="/admin/sms"
          >
            SMS history
          </Link>
        }
        description="Compose and send one SMS to a recipient using an approved Sender ID. Test mode is clearly labelled; real delivery only occurs when the server is configured for the live Twilio provider."
        eyebrow="Send SMS"
        title="Send a message"
      />

      {loading ? (
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
          <LoadingState label="Loading approved Sender IDs and contacts…" />
        </section>
      ) : loadError ? (
        <ErrorState
          action={
            <Button
              className="h-9 px-3.5 text-xs"
              onClick={() => void loadData()}
              type="button"
            >
              Try again
            </Button>
          }
          message={loadError}
          title="Send SMS page could not be loaded"
        />
      ) : (
        <>
          {providerInfo && !providerInfo.live && (
            <div
              className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-5 text-amber-800"
              role="note"
            >
              <strong className="font-semibold">Test mode:</strong> the mock SMS
              provider is active. No real SMS will be sent; a simulated message
              record will be stored in MongoDB.
            </div>
          )}
          {providerInfo?.live && !providerInfo.configured && (
            <div
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] leading-5 text-red-700"
              role="alert"
            >
              Live SMS provider is selected but not configured on the server.
              Sending will fail safely until the Super Admin adds the required
              server environment variables.
            </div>
          )}
          {sendNotice && (
            <div
              className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] leading-5 text-emerald-800"
              role="status"
            >
              {sendNotice}
              {lastSent && (
                <span className="mt-1 flex flex-wrap items-center gap-2">
                  <StatusBadge
                    label={smsStatusLabel(lastSent.status)}
                    tone={smsStatusTone(lastSent.status)}
                  />
                  <span>Record {lastSent.id.slice(-8)}</span>
                  <Link
                    className="font-semibold text-blue-700 hover:underline"
                    href="/admin/sms"
                  >
                    Open SMS history
                  </Link>
                </span>
              )}
            </div>
          )}
          {sendError && (
            <div
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] leading-5 text-red-700"
              role="alert"
            >
              {sendError}
            </div>
          )}

          <form
            className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]"
            noValidate
            onSubmit={handleSubmit}
          >
            <div className="grid gap-4">
              <section
                aria-labelledby="send-recipient-title"
                className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
              >
                <div className="mb-3.5">
                  <h2
                    className="text-sm font-semibold tracking-tight text-slate-900"
                    id="send-recipient-title"
                  >
                    Recipient and sender
                  </h2>
                  <p className="mt-1 text-[10px] leading-4 text-slate-500">
                    Choose an approved Sender ID and one recipient. Each send
                    creates one owner-scoped message record.
                  </p>
                </div>
                <div className="grid gap-4">
                  <div className="grid gap-1.5">
                    <Label
                      className="text-[11px] text-slate-700"
                      htmlFor="send-sender-id"
                    >
                      Sender ID
                    </Label>
                    {approvedSenders.length === 0 ? (
                      <div
                        className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] leading-5 text-red-700"
                        role="alert"
                      >
                        No approved Sender ID is available for your account.
                        Request and get one approved from the{" "}
                        <Link
                          className="font-semibold underline"
                          href="/admin/sender-ids"
                        >
                          Sender IDs page
                        </Link>
                        .
                      </div>
                    ) : (
                      <select
                        aria-invalid={errors.senderId ? true : undefined}
                        className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 outline-none focus-visible:border-blue-500 focus-visible:ring-3 focus-visible:ring-blue-500/15"
                        id="send-sender-id"
                        onChange={(event) => setSenderId(event.target.value)}
                        value={senderId}
                      >
                        {approvedSenders.map((sender) => (
                          <option key={sender.id} value={sender.id}>
                            {sender.name} — {sender.country}
                          </option>
                        ))}
                      </select>
                    )}
                    {errors.senderId && (
                      <p className="text-[11px] text-red-700" role="alert">
                        {errors.senderId}
                      </p>
                    )}
                  </div>

                  <div className="grid gap-1.5">
                    <span className="text-[11px] font-semibold text-slate-700">
                      Recipient selection
                    </span>
                    <div
                      aria-label="Recipient selection mode"
                      className="flex flex-wrap gap-2"
                      role="group"
                    >
                      {(
                        [
                          { id: "single", label: "Single number" },
                          { id: "contact", label: "Saved contact" },
                        ] as const
                      ).map((option) => (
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
                            setErrors((current) => ({
                              ...current,
                              recipient: "",
                            }));
                          }}
                          type="button"
                        >
                          {option.label}
                        </button>
                      ))}
                    </div>
                    <p className="text-[10px] text-slate-500">
                      Group/bulk sending is not part of this single-SMS phase.
                    </p>
                  </div>

                  {mode === "single" ? (
                    <PhoneNumberInput
                      disabled={submitting}
                      error={errors.recipient ?? ""}
                      hint="Choose any country from the selector; enter the national number without the country code."
                      id="send-recipient"
                      initialValue=""
                      key={phoneInputKey}
                      label="Recipient phone number"
                      onChange={(value) => setRecipientE164(value)}
                      placeholder="1711000001"
                    />
                  ) : (
                    <div className="grid gap-1.5">
                      <Label
                        className="text-[11px] text-slate-700"
                        htmlFor="send-contact"
                      >
                        Saved contact
                      </Label>
                      {contacts.length === 0 ? (
                        <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] leading-5 text-slate-600">
                          No contacts saved yet. Use single number or add a
                          contact from the{" "}
                          <Link
                            className="font-semibold text-blue-600 hover:underline"
                            href="/admin/contacts"
                          >
                            Contacts page
                          </Link>
                          .
                        </div>
                      ) : (
                        <select
                          className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 outline-none focus-visible:border-blue-500 focus-visible:ring-3 focus-visible:ring-blue-500/15"
                          id="send-contact"
                          onChange={(event) => setContactId(event.target.value)}
                          value={contactId}
                        >
                          {contacts.map((contact) => (
                            <option key={contact.id} value={contact.id}>
                              {contact.name} — {contact.phone}
                            </option>
                          ))}
                        </select>
                      )}
                      {errors.recipient && (
                        <p className="text-[11px] text-red-700" role="alert">
                          {errors.recipient}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </section>

              <section
                aria-labelledby="send-composer-title"
                className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
              >
                <div className="mb-3.5 flex flex-wrap items-start justify-between gap-2.5">
                  <div>
                    <h2
                      className="text-sm font-semibold tracking-tight text-slate-900"
                      id="send-composer-title"
                    >
                      Message composer
                    </h2>
                    <p className="mt-1 text-[10px] leading-4 text-slate-500">
                      Write a concise message. Segments and encoding are
                      calculated before submission.
                    </p>
                  </div>
                  <MessageSquare
                    aria-hidden="true"
                    className="size-4 text-slate-400"
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label
                    className="text-[11px] text-slate-700"
                    htmlFor="send-message"
                  >
                    Message text
                  </Label>
                  <Textarea
                    aria-invalid={errors.message ? true : undefined}
                    className="min-h-24 text-xs"
                    id="send-message"
                    maxLength={SMS_MAX_TEXT_LENGTH}
                    onChange={(event) => setMessage(event.target.value)}
                    placeholder="Type your SMS message…"
                    value={message}
                  />
                  {errors.message && (
                    <p className="text-[11px] text-red-700" role="alert">
                      {errors.message}
                    </p>
                  )}
                  <p className="text-[10px] text-slate-500" id="send-message-counter">
                    {analysis.length} / {SMS_MAX_TEXT_LENGTH} characters ·{" "}
                    {analysis.encoding} · {analysis.segmentCount} segment
                    {analysis.segmentCount === 1 ? "" : "s"}
                  </p>
                </div>
                <div className="mt-4 flex flex-wrap justify-end gap-2">
                  <Button
                    className="h-9 px-3.5 text-xs"
                    disabled={submitting}
                    onClick={() => setMessage("")}
                    type="button"
                    variant="outline"
                  >
                    Clear message
                  </Button>
                  <Button
                    className="h-9 px-3.5 text-xs"
                    disabled={submitting || approvedSenders.length === 0}
                    type="submit"
                  >
                    <Send aria-hidden="true" />
                    Review &amp; send
                  </Button>
                </div>
              </section>
            </div>

            <div className="grid gap-4">
              <section
                aria-labelledby="send-preview-title"
                className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
              >
                <div className="mb-3.5 flex flex-wrap items-start justify-between gap-2.5">
                  <div>
                    <h2
                      className="text-sm font-semibold tracking-tight text-slate-900"
                      id="send-preview-title"
                    >
                      Message preview
                    </h2>
                    <p className="mt-1 text-[10px] leading-4 text-slate-500">
                      What the recipient would see in their messaging app.
                    </p>
                  </div>
                  <Badge variant={providerInfo?.live ? "success" : "warning"}>
                    {providerInfo?.live ? "Live provider" : "Test mode"}
                  </Badge>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <StatusBadge
                      label={
                        selectedSender?.name ||
                        (providerInfo?.live ? "Live provider" : "Test mode")
                      }
                      tone="info"
                    />
                    <span className="text-[10px] text-slate-500">
                      {providerInfo?.name === "twilio" ? "Twilio" : "Mock"}
                    </span>
                  </div>
                  <div className="max-w-[92%] rounded-2xl rounded-tl-md border border-slate-200 bg-white px-3.5 py-2.5 text-[12px] leading-6 text-slate-700 shadow-sm whitespace-pre-wrap">
                    {message.trim() || "Your message preview will appear here."}
                  </div>
                  <p className="mt-3 text-[10px] leading-5 text-slate-500">
                    To: {recipientDisplay || "Select a recipient"} ·{" "}
                    {analysis.encoding} · {analysis.segmentCount} segment
                    {analysis.segmentCount === 1 ? "" : "s"}
                  </p>
                </div>
                <p className="mt-3 text-[10px] leading-5 text-slate-500">
                  {providerNote}
                </p>
              </section>

              <section
                aria-labelledby="send-checklist-title"
                className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
              >
                <h2
                  className="text-sm font-semibold tracking-tight text-slate-900"
                  id="send-checklist-title"
                >
                  Before sending
                </h2>
                <ul className="mt-3 grid list-none gap-2.5 p-0 text-[11px] leading-5 text-slate-600">
                  <li>Confirm the recipient has consented to receive SMS.</li>
                  <li>Use an approved Sender ID for the destination country.</li>
                  <li>Keep messages concise to limit segments and cost.</li>
                  <li>
                    Final delivery is confirmed only by a verified provider
                    status callback.
                  </li>
                  {providerInfo?.live && (
                    <li>
                      Twilio trial accounts can only send to recipient numbers
                      verified in the Twilio Console.
                    </li>
                  )}
                </ul>
                {lastSent && (
                  <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[10px] leading-5 text-slate-600">
                    Last record: {lastSent.id.slice(-8)} ·{" "}
                    {formatSmsDate(lastSent.createdAt)} ·{" "}
                    {smsStatusLabel(lastSent.status)}
                  </div>
                )}
              </section>
            </div>
          </form>

          <ConfirmDialog
            cancelLabel="Cancel"
            confirmLabel={
              providerInfo?.live ? "Send SMS" : "Send test message"
            }
            description={`Recipient: ${recipientDisplay || "none selected"} · Sender ID: ${selectedSender?.name || "none"} · ${analysis.encoding} · ${analysis.segmentCount} segment${analysis.segmentCount === 1 ? "" : "s"}. ${providerNote}`}
            onCancel={() => setConfirmOpen(false)}
            onConfirm={() => void handleConfirmSend()}
            open={confirmOpen}
            title={
              providerInfo?.live
                ? "Confirm SMS send?"
                : "Confirm test message send?"
            }
            tone={providerInfo?.live ? "default" : "success"}
          />
        </>
      )}
    </>
  );
}
