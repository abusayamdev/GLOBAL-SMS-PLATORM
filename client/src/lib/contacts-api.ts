// Shared browser API client for live owner-scoped Contacts & Contact Groups.
// Server routes: GET/POST/PATCH/DELETE /api/v1/admin/contacts and
// /api/v1/admin/contact-groups. No owner/user id is sent from the browser; the
// server derives ownership from the verified Better Auth session.

export type ContactRecord = {
  id: string;
  name: string;
  email: string;
  phone: string;
  groupId: string | null;
  groupName: string | null;
  createdAt: string | null;
  updatedAt: string | null;
};

export type ContactSummary = {
  total: number;
  assigned: number;
  unassigned: number;
};

export type ContactGroupRecord = {
  id: string;
  name: string;
  description: string;
  memberCount: number;
  createdAt: string | null;
  updatedAt: string | null;
};

export type ContactGroupSummary = {
  total: number;
  membersAssigned: number;
};

export class ContactsApiError extends Error {
  status: number;
  code: string | null;
  constructor(status: number, message: string, code: string | null = null) {
    super(message);
    this.name = "ContactsApiError";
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
    throw new ContactsApiError(
      0,
      "Unable to reach the server. Check your connection and try again."
    );
  }
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    const code =
      typeof body?.error?.code === "string" ? body.error.code : null;
    if (response.status === 401) {
      throw new ContactsApiError(
        401,
        "Your session has expired. Please sign in again.",
        code
      );
    }
    if (response.status === 403) {
      throw new ContactsApiError(
        403,
        body?.error?.message ??
          "You do not have permission to perform this contacts action.",
        code
      );
    }
    throw new ContactsApiError(
      response.status,
      body?.error?.message ?? "The contacts request failed.",
      code
    );
  }
  if (!body || body.data === undefined) {
    throw new ContactsApiError(
      500,
      "The server returned an unexpected contacts response."
    );
  }
  return body.data as T;
}

export async function fetchContacts(signal?: AbortSignal) {
  return requestJson<{ contacts: ContactRecord[]; summary: ContactSummary }>(
    "/api/v1/admin/contacts",
    { signal }
  );
}

export async function createContact(payload: {
  name: string;
  email: string;
  phone: string;
  groupId?: string | null;
}) {
  return requestJson<{ contact: ContactRecord; auditRecorded: boolean }>(
    "/api/v1/admin/contacts",
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    }
  );
}

export async function updateContact(
  contactId: string,
  payload: Partial<{
    name: string;
    email: string;
    phone: string;
    groupId: string | null;
  }>
) {
  return requestJson<{
    contact: ContactRecord;
    changed: boolean;
    auditRecorded: boolean;
  }>(`/api/v1/admin/contacts/${encodeURIComponent(contactId)}`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export async function deleteContact(contactId: string) {
  return requestJson<{
    success: boolean;
    deleted: boolean;
    contactId: string;
    auditRecorded: boolean;
  }>(`/api/v1/admin/contacts/${encodeURIComponent(contactId)}`, {
    method: "DELETE",
  });
}

export async function fetchContactGroups(signal?: AbortSignal) {
  return requestJson<{
    groups: ContactGroupRecord[];
    summary: ContactGroupSummary;
  }>("/api/v1/admin/contact-groups", { signal });
}

export async function createContactGroup(payload: {
  name: string;
  description: string;
}) {
  return requestJson<{ group: ContactGroupRecord; auditRecorded: boolean }>(
    "/api/v1/admin/contact-groups",
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    }
  );
}

export async function updateContactGroup(
  groupId: string,
  payload: Partial<{ name: string; description: string }>
) {
  return requestJson<{
    group: ContactGroupRecord;
    changed: boolean;
    auditRecorded: boolean;
  }>(`/api/v1/admin/contact-groups/${encodeURIComponent(groupId)}`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export async function deleteContactGroup(groupId: string) {
  return requestJson<{
    success: boolean;
    deleted: boolean;
    groupId: string;
    unassignedCount: number;
    auditRecorded: boolean;
  }>(`/api/v1/admin/contact-groups/${encodeURIComponent(groupId)}`, {
    method: "DELETE",
  });
}

export function formatContactDate(value: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "—";
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(date);
}
