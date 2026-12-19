// Shared browser API client for live account/profile settings.
// Every endpoint is owner-scoped on the server from the verified Better Auth
// session; this client never sends a user id. Passwords and raw session tokens
// are never returned by the API or stored in this module.

import type { AppRole } from "@/lib/permissions";

export type AccountProfile = {
  id: string;
  name: string;
  email: string;
  role: AppRole | string;
  image: string | null;
  emailVerified: boolean;
  profileNote: string;
  createdAt: string | null;
  updatedAt: string | null;
  lastLoginAt: string | null;
  loginCount: number | null;
  providers: string[];
  hasCredentialAccount: boolean;
};

export type AccountPreferences = {
  reportNotifications: boolean;
  securityReminders: boolean;
  productAnnouncements: boolean;
  timezone: "UTC" | "Asia/Dhaka" | "Europe/London" | string;
};

export type AccountSession = {
  id: string;
  createdAt: string | null;
  updatedAt: string | null;
  expiresAt: string | null;
  userAgent: string | null;
  current: boolean;
  active: boolean;
};

export type AccountOverview = {
  profile: AccountProfile;
  preferences: AccountPreferences;
  sessions: {
    total: number;
    items: AccountSession[];
  };
};

export class AccountSettingsApiError extends Error {
  status: number;
  code: string | null;
  constructor(status: number, message: string, code: string | null = null) {
    super(message);
    this.name = "AccountSettingsApiError";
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
    throw new AccountSettingsApiError(
      0,
      "Unable to reach the server. Check your connection and try again."
    );
  }
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    const code =
      typeof body?.error?.code === "string" ? body.error.code : null;
    if (response.status === 401) {
      throw new AccountSettingsApiError(
        401,
        "Your session has expired. Please sign in again.",
        code
      );
    }
    if (response.status === 403) {
      throw new AccountSettingsApiError(
        403,
        body?.error?.message ??
          "You do not have permission to update these account settings.",
        code
      );
    }
    throw new AccountSettingsApiError(
      response.status,
      body?.error?.message ?? "The account settings request failed.",
      code
    );
  }
  if (!body || body.data === undefined) {
    throw new AccountSettingsApiError(
      500,
      "The server returned an unexpected account settings response."
    );
  }
  return body.data as T;
}

export async function fetchAccountOverview(signal?: AbortSignal) {
  return requestJson<AccountOverview>("/api/v1/admin/account", { signal });
}

export async function updateAccountProfile(payload: {
  name: string;
  profileNote: string;
}) {
  return requestJson<{
    profile: AccountProfile;
    preferences: AccountPreferences;
    changed: boolean;
    auditRecorded: boolean;
  }>("/api/v1/admin/account/profile", {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export async function updateAccountPreferences(
  preferences: AccountPreferences
) {
  return requestJson<{
    preferences: AccountPreferences;
    auditRecorded: boolean;
  }>("/api/v1/admin/account/preferences", {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(preferences),
  });
}

export async function uploadAccountAvatar(imageDataUrl: string) {
  return requestJson<{
    profile: AccountProfile;
    preferences: AccountPreferences;
    changed: boolean;
    auditRecorded: boolean;
  }>("/api/v1/admin/account/avatar", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ imageDataUrl }),
  });
}

export async function removeAccountAvatar() {
  return requestJson<{
    profile: AccountProfile;
    preferences: AccountPreferences;
    changed: boolean;
    auditRecorded: boolean;
  }>("/api/v1/admin/account/avatar", {
    method: "DELETE",
  });
}

export async function changeAccountPassword(payload: {
  currentPassword: string;
  newPassword: string;
}) {
  return requestJson<{
    success: boolean;
    passwordChanged: boolean;
    auditRecorded: boolean;
  }>("/api/v1/admin/account/password", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export async function revokeAccountSession(sessionId: string) {
  return requestJson<{
    success: boolean;
    revoked: boolean;
    sessionId: string;
    auditRecorded: boolean;
  }>(`/api/v1/admin/account/sessions/${encodeURIComponent(sessionId)}/revoke`, {
    method: "POST",
  });
}

export async function revokeOtherAccountSessions() {
  return requestJson<{
    success: boolean;
    revokedCount: number;
    auditRecorded: boolean;
  }>("/api/v1/admin/account/sessions/revoke-others", {
    method: "POST",
  });
}

export function formatAccountDate(value: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "—";
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

// Converts a raw browser user-agent string into a compact, safe device label.
// The raw string is never rendered as HTML; this is display-only metadata.
export function describeSessionDevice(userAgent: string | null) {
  if (!userAgent) return "Unknown device";
  const browser = /Edg\//i.test(userAgent)
    ? "Microsoft Edge"
    : /OPR\//i.test(userAgent)
      ? "Opera"
      : /Firefox\//i.test(userAgent)
        ? "Firefox"
        : /Chrome\//i.test(userAgent)
          ? "Chrome"
          : /Safari\//i.test(userAgent)
            ? "Safari"
            : "Browser";
  const operatingSystem = /Windows/i.test(userAgent)
    ? "Windows"
    : /Android/i.test(userAgent)
      ? "Android"
      : /iPhone|iPad|iPod/i.test(userAgent)
        ? "iOS"
        : /Mac OS X|Macintosh/i.test(userAgent)
          ? "macOS"
          : /Linux/i.test(userAgent)
            ? "Linux"
            : "Unknown OS";
  return `${browser} on ${operatingSystem}`;
}
