// Shared browser API client for live Sender ID request/review pages.
// Server routes: GET/POST /api/v1/admin/sender-ids, POST .../:id/review,
// DELETE .../:id. Evidence images are uploaded to ImgBB server-side; this
// client only sends an optional base64 data URL to the create endpoint.

export type SenderIdRecord = {
  id: string;
  name: string;
  country: string;
  status: "pending" | "approved" | "rejected";
  ownerUserId: string;
  ownerName: string;
  ownerEmail: string;
  evidenceImage: {
    url: string | null;
    displayUrl: string | null;
    thumbUrl: string | null;
    hostedBy: string;
    uploadedAt: string | null;
  } | null;
  reviewNote: string | null;
  reviewedBy: string | null;
  reviewedByEmail: string | null;
  reviewedAt: string | null;
  createdAt: string | null;
  updatedAt: string | null;
};

export type SenderIdSummary = {
  total: number;
  pending: number;
  approved: number;
  rejected: number;
};

export class SenderIdApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "SenderIdApiError";
    this.status = status;
  }
}

async function requestJson<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const response = await fetch(path, {
    cache: "no-store",
    credentials: "include",
    ...options,
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    if (response.status === 401) {
      throw new SenderIdApiError(
        401,
        "Your session has expired. Please sign in again."
      );
    }
    if (response.status === 403) {
      throw new SenderIdApiError(
        403,
        body?.error?.message ??
          "You do not have permission to perform this Sender ID action."
      );
    }
    throw new SenderIdApiError(
      response.status,
      body?.error?.message ?? "The Sender ID request failed."
    );
  }
  return body.data as T;
}

export async function fetchSenderIds(signal?: AbortSignal) {
  return requestJson<{ senderIds: SenderIdRecord[]; summary: SenderIdSummary }>(
    "/api/v1/admin/sender-ids",
    { signal }
  );
}

export async function createSenderId(payload: {
  name: string;
  country: string;
  imageDataUrl?: string;
}) {
  return requestJson<{ senderId: SenderIdRecord; auditRecorded: boolean }>(
    "/api/v1/admin/sender-ids",
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    }
  );
}

export async function reviewSenderId(
  id: string,
  decision: "approve" | "reject",
  reviewNote?: string
) {
  return requestJson<{ senderId: SenderIdRecord; auditRecorded: boolean }>(
    `/api/v1/admin/sender-ids/${encodeURIComponent(id)}/review`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ decision, reviewNote: reviewNote ?? "" }),
    }
  );
}

export async function deleteSenderId(id: string) {
  return requestJson<{
    success: boolean;
    deleted: boolean;
    senderId: string;
    auditRecorded: boolean;
  }>(`/api/v1/admin/sender-ids/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export function formatSenderIdDate(value: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "—";
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}
