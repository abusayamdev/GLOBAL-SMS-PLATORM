"use client";

import {
  isAppRole,
  type AppPermission,
  type AppRole,
} from "@/lib/permissions";

export type ServerSession = {
  user: {
    id: string;
    email: string;
    name: string | null;
    image?: string | null;
    role: AppRole;
  };
  permissions: AppPermission[];
  expiresAt: string;
};

export type ServerSessionResult =
  | { status: "authenticated"; session: ServerSession }
  | { status: "unauthenticated" }
  | { status: "blocked" }
  | { status: "forbidden" }
  | { status: "error" };

// Fetches the server-authoritative session (role and permissions) from the
// Express API. Client state is never trusted for role decisions.
export async function fetchServerSession(
  signal?: AbortSignal
): Promise<ServerSessionResult> {
  try {
    const response = await fetch("/api/v1/admin/session", {
      cache: "no-store",
      credentials: "include",
      signal,
    });
    if (response.status === 401) return { status: "unauthenticated" };
    if (response.status === 403) {
      const body = (await response.json().catch(() => null)) as {
        error?: { code?: unknown };
      } | null;
      if (body?.error?.code === "ACCOUNT_BLOCKED") {
        return { status: "blocked" };
      }
      return { status: "forbidden" };
    }
    if (!response.ok) return { status: "error" };
    const result = (await response.json()) as { data?: ServerSession };
    if (
      !result.data ||
      !isAppRole(result.data.user?.role) ||
      !Array.isArray(result.data.permissions)
    ) {
      return { status: "error" };
    }
    return { status: "authenticated", session: result.data };
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw error;
    }
    return { status: "error" };
  }
}
