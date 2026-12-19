// Shared browser API client for Super Admin user-management pages.
// Keeping fetch/error handling here makes future endpoint changes easy to
// apply across Users, Admins, Accounts, and Audit Logs without duplication.

export type ManagedUser = {
  id: string;
  name: string;
  email: string;
  role: string;
  validRole: boolean;
  status: "active" | "blocked";
  banned: boolean;
  banReason: string | null;
  banExpiresAt: string | null;
  emailVerified: boolean;
  createdAt: string | null;
  updatedAt: string | null;
  lastLoginAt: string | null;
  loginCount: number | null;
  activeSessionCount: number;
  latestSessionAt: string | null;
  latestSessionExpiresAt: string | null;
  providers: string[];
  hasCredentialAccount: boolean;
  checkedAt: string;
};

export type UserSummary = {
  total: number;
  active: number;
  blocked: number;
  admins: number;
  superAdmins: number;
  users: number;
  loggedInUsers: number;
};

export type AuditEvent = {
  id: string;
  actorId: string | null;
  actorEmail: string | null;
  actorRole: string | null;
  action: string;
  targetType: string | null;
  targetId: string | null;
  targetEmail: string | null;
  targetRole: string | null;
  result: string;
  metadata: Record<string, unknown>;
  requestId: string | null;
  timestamp: string | null;
};

export class UserManagementApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "UserManagementApiError";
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
      throw new UserManagementApiError(
        401,
        "Your session has expired. Please sign in again."
      );
    }
    if (response.status === 403) {
      throw new UserManagementApiError(
        403,
        body?.error?.message ??
          "Only a Super Admin can perform user-management actions."
      );
    }
    throw new UserManagementApiError(
      response.status,
      body?.error?.message ?? "The user-management request failed."
    );
  }
  return body.data as T;
}

export async function fetchManagedUsers(signal?: AbortSignal) {
  return requestJson<{ users: ManagedUser[]; summary: UserSummary }>(
    "/api/v1/admin/users",
    { signal }
  );
}

export async function fetchAuditEvents(signal?: AbortSignal) {
  return requestJson<{ events: AuditEvent[] }>("/api/v1/admin/audit-logs", {
    signal,
  });
}

export async function blockManagedUser(userId: string, reason?: string) {
  return requestJson<{
    success: boolean;
    changed: boolean;
    userId: string;
    status: string;
    auditRecorded: boolean;
  }>(`/api/v1/admin/users/${encodeURIComponent(userId)}/block`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(reason ? { reason } : {}),
  });
}

export async function unblockManagedUser(userId: string) {
  return requestJson<{
    success: boolean;
    changed: boolean;
    userId: string;
    status: string;
    auditRecorded: boolean;
  }>(`/api/v1/admin/users/${encodeURIComponent(userId)}/unblock`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({}),
  });
}

export async function deleteManagedUser(userId: string) {
  return requestJson<{
    success: boolean;
    deleted: boolean;
    userId: string;
    auditRecorded: boolean;
  }>(`/api/v1/admin/users/${encodeURIComponent(userId)}`, {
    method: "DELETE",
  });
}

export async function changeManagedUserRole(
  userId: string,
  role: "user" | "admin"
) {
  return requestJson<{
    success: boolean;
    changed: boolean;
    userId: string;
    role: string;
    auditRecorded: boolean;
  }>(`/api/v1/admin/users/${encodeURIComponent(userId)}/role`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ role }),
  });
}

export function formatManagementDate(value: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "—";
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}
