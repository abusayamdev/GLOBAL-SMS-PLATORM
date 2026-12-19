// Shared browser API client for live SMS history/send and Super Admin provider
// readiness status. SMS content/recipient are only sent to the same-origin
// Express API; secrets/Twilio credentials are never part of this client.

export const SMS_MAX_TEXT_LENGTH = 1600;

export type SmsStatus =
  | "PENDING_SUBMISSION"
  | "PROVIDER_ACCEPTED"
  | "DELIVERED"
  | "FAILED"
  | "UNKNOWN";

export type SmsMessageRecord = {
  id: string;
  senderIdId: string | null;
  senderName: string;
  senderCountry: string;
  recipient: string;
  text: string;
  encoding: "GSM-7" | "UCS-2" | string;
  segmentCount: number;
  status: SmsStatus | string;
  provider: string;
  simulated: boolean;
  providerMessageId: string | null;
  providerStatus: string | null;
  providerReasonCode: string | null;
  failureCode: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  providerAcceptedAt: string | null;
  deliveredAt: string | null;
};

export type SmsSummary = {
  total: number;
  accepted: number;
  delivered: number;
  failed: number;
  testMessages: number;
};

export type SmsProviderPublicInfo = {
  name: string;
  mode: string;
  live: boolean;
  simulated: boolean;
  configured: boolean;
};

export type SmsProviderStatus = {
  provider: string;
  mode: string;
  live: boolean;
  simulated: boolean;
  configured: boolean;
  missing: string[];
  checks: Array<{
    key: string;
    env: string;
    label: string;
    configured: boolean;
    optional: boolean;
  }>;
  note: string;
  checkedAt: string;
};

export type SmsOverview = {
  messages: SmsMessageRecord[];
  summary: SmsSummary;
  provider: SmsProviderPublicInfo;
};

export class SmsApiError extends Error {
  status: number;
  code: string | null;
  constructor(status: number, message: string, code: string | null = null) {
    super(message);
    this.name = "SmsApiError";
    this.status = status;
    this.code = code;
  }
}

async function requestJson<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      cache: "no-store",
      credentials: "include",
      ...options,
    });
  } catch {
    throw new SmsApiError(
      0,
      "Unable to reach the server. Check your connection and try again."
    );
  }
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    const code =
      typeof body?.error?.code === "string" ? body.error.code : null;
    if (response.status === 401) {
      throw new SmsApiError(
        401,
        "Your session has expired. Please sign in again.",
        code
      );
    }
    if (response.status === 403) {
      throw new SmsApiError(
        403,
        body?.error?.message ??
          "You do not have permission to perform this SMS action.",
        code
      );
    }
    throw new SmsApiError(
      response.status,
      body?.error?.message ?? "The SMS request failed.",
      code
    );
  }
  if (!body || body.data === undefined) {
    throw new SmsApiError(
      500,
      "The server returned an unexpected SMS response."
    );
  }
  return body.data as T;
}

export async function fetchSmsOverview(signal?: AbortSignal) {
  return requestJson<SmsOverview>("/api/v1/admin/sms", { signal });
}

export async function sendSms(payload: {
  recipient: string;
  senderIdId: string;
  text: string;
  idempotencyKey: string;
}) {
  return requestJson<{
    message: SmsMessageRecord;
    created: boolean;
  }>("/api/v1/admin/sms/send", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export async function fetchSmsMessage(messageId: string) {
  return requestJson<{ message: SmsMessageRecord }>(
    `/api/v1/admin/sms/${encodeURIComponent(messageId)}`
  );
}

export async function fetchSmsProviderStatus(signal?: AbortSignal) {
  return requestJson<SmsProviderStatus>("/api/v1/admin/sms/provider-status", {
    signal,
  });
}

const GSM_BASIC_CHARS = new Set(
  Array.from(
    "@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞ ÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà"
  )
);
const GSM_EXTENSION_CHARS = new Set(Array.from("^{}\\[~]|€"));

// Mirrors the server segment calculation so the composer counter/confirmation
// matches what the backend will store. The server remains authoritative.
export function analyzeSmsTextClient(text: string) {
  const value = typeof text === "string" ? text : "";
  let isGsm = true;
  let septets = 0;
  for (const char of value) {
    if (GSM_BASIC_CHARS.has(char)) septets += 1;
    else if (GSM_EXTENSION_CHARS.has(char)) septets += 2;
    else {
      isGsm = false;
      break;
    }
  }
  if (isGsm) {
    return {
      encoding: "GSM-7" as const,
      length: Array.from(value).length,
      unitCount: septets,
      segmentCount: septets <= 160 ? 1 : Math.ceil(septets / 153),
    };
  }
  const characters = Array.from(value).length;
  return {
    encoding: "UCS-2" as const,
    length: characters,
    unitCount: characters,
    segmentCount: characters <= 70 ? 1 : Math.ceil(characters / 67),
  };
}

export function isValidSmsRecipient(value: string) {
  const cleaned = value.trim().replace(/[\s().-]/g, "");
  return /^\+[1-9]\d{7,14}$/.test(cleaned);
}

export function formatSmsDate(value: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "—";
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export function smsStatusLabel(status: string) {
  switch (status) {
    case "PENDING_SUBMISSION":
      return "Pending submission";
    case "PROVIDER_ACCEPTED":
      return "Provider accepted";
    case "DELIVERED":
      return "Delivered";
    case "FAILED":
      return "Failed";
    default:
      return "Unknown";
  }
}

export function smsStatusTone(
  status: string
): "warning" | "info" | "success" | "danger" | "neutral" {
  switch (status) {
    case "PROVIDER_ACCEPTED":
      return "info";
    case "DELIVERED":
      return "success";
    case "FAILED":
      return "danger";
    case "PENDING_SUBMISSION":
      return "warning";
    default:
      return "neutral";
  }
}
