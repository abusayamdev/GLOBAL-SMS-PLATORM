import type { AppRole } from "@/lib/permissions";

export const PUBLIC_PAGES = Object.freeze([
  "/",
  "/features",
  "/pricing",
  "/about",
  "/contact",
  "/login",
  "/signup",
] as const);

export const DASHBOARD_ROUTES: Readonly<
  Record<AppRole, readonly string[]>
> = Object.freeze({
  user: Object.freeze(["/user", "/user/reports", "/user/settings"]),
  admin: Object.freeze([
    "/admin",
    "/admin/sms",
    "/admin/sms/send",
    "/admin/contacts",
    "/admin/contact-groups",
    "/admin/sender-ids",
    "/admin/reports",
    "/admin/settings",
  ]),
  super_admin: Object.freeze([
    "/super-admin",
    "/super-admin/users",
    "/super-admin/admins",
    "/super-admin/roles",
    "/super-admin/sender-ids",
    "/super-admin/accounts",
    "/super-admin/reports",
    "/super-admin/audit-logs",
    "/super-admin/settings",
  ]),
});

const ROLE_DASHBOARD_ROOTS: Readonly<Record<AppRole, string>> = Object.freeze({
  user: "/user",
  admin: "/admin",
  super_admin: "/super-admin",
});

const RETURN_URL_BASE = "https://internal.invalid";

// Successful normal login returns visitors to the public website so the
// navbar shows their profile menu; the profile menu links to the role-correct
// dashboard. A safe same-role return URL from a protected-route redirect is
// still honored.
export const POST_LOGIN_PUBLIC_PATH = "/";

export type AuthStatus =
  | "loading"
  | "authenticated"
  | "unauthenticated"
  | "blocked"
  | "forbidden"
  | "error";

export type RouteAccessDecision =
  | { action: "next" }
  | { action: "redirect"; location: string }
  | { action: "rewrite"; location: string };

function isActiveRole(role: unknown): role is AppRole {
  return (
    typeof role === "string" &&
    ["user", "admin", "super_admin"].includes(role)
  );
}

export function normalizePathname(pathname: unknown): string | null {
  if (typeof pathname !== "string" || !pathname.startsWith("/")) return null;
  if (/[\u0000-\u001F\u007F\\]/.test(pathname)) return null;
  if (pathname.startsWith("//")) return null;
  const normalized =
    pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  return normalized || "/";
}

export function isPublicPath(pathname: unknown): boolean {
  const normalized = normalizePathname(pathname);
  return Boolean(
    normalized &&
      (PUBLIC_PAGES as readonly string[]).includes(normalized)
  );
}

export function dashboardPathForActiveRole(
  role: unknown
): string | null {
  return isActiveRole(role) ? ROLE_DASHBOARD_ROOTS[role] : null;
}

export function isAllowedDashboardRoute(
  role: unknown,
  pathname: unknown
): boolean {
  const normalized = normalizePathname(pathname);
  return Boolean(
    normalized &&
      isActiveRole(role) &&
      DASHBOARD_ROUTES[role].includes(normalized)
  );
}

export function roleForDashboardPath(pathname: unknown): AppRole | null {
  const normalized = normalizePathname(pathname);
  if (!normalized) return null;
  for (const role of Object.keys(ROLE_DASHBOARD_ROOTS) as AppRole[]) {
    const root = ROLE_DASHBOARD_ROOTS[role];
    if (normalized === root || normalized.startsWith(`${root}/`)) {
      return role;
    }
  }
  return null;
}

export function isProtectedDashboardPath(pathname: unknown): boolean {
  return roleForDashboardPath(pathname) !== null;
}

export function sanitizeReturnUrl(rawReturn: unknown): string | null {
  if (typeof rawReturn !== "string") return null;
  const value = rawReturn.trim();
  if (!value || value.length > 2048) return null;
  if (/[\u0000-\u001F\u007F\\]/.test(value)) return null;
  if (!value.startsWith("/") || value.startsWith("//")) return null;
  if (/%2f|%5c|%00|%0d|%0a/i.test(value)) return null;

  let parsed: URL;
  try {
    parsed = new URL(value, RETURN_URL_BASE);
  } catch {
    return null;
  }
  if (
    parsed.origin !== RETURN_URL_BASE ||
    parsed.username ||
    parsed.password ||
    parsed.hash
  ) {
    return null;
  }
  const pathname = normalizePathname(parsed.pathname);
  if (!pathname) return null;
  return `${pathname}${parsed.search}`;
}

export function resolvePostLoginDestination(
  role: unknown,
  rawReturn?: unknown
): string | null {
  if (!dashboardPathForActiveRole(role)) return null;

  const safeReturn = sanitizeReturnUrl(rawReturn);
  if (safeReturn) {
    const parsed = new URL(safeReturn, RETURN_URL_BASE);
    const pathname = normalizePathname(parsed.pathname);
    if (
      pathname &&
      isAllowedDashboardRoute(role, pathname) &&
      isProtectedDashboardPath(pathname)
    ) {
      return `${pathname}${parsed.search}`;
    }
  }
  return POST_LOGIN_PUBLIC_PATH;
}

export function loginRedirectPath(target?: unknown): string {
  const safeTarget = sanitizeReturnUrl(target);
  if (!safeTarget) return "/login";
  const parsed = new URL(safeTarget, RETURN_URL_BASE);
  const pathname = normalizePathname(parsed.pathname);
  if (!pathname || !isProtectedDashboardPath(pathname)) return "/login";
  return `/login?redirect=${encodeURIComponent(`${pathname}${parsed.search}`)}`;
}

export function isSessionExpired(
  expiresAt: unknown,
  now: number = Date.now()
): boolean {
  let expiresAtMs: number;
  if (expiresAt instanceof Date) {
    expiresAtMs = expiresAt.getTime();
  } else if (
    typeof expiresAt === "string" ||
    typeof expiresAt === "number"
  ) {
    expiresAtMs = new Date(expiresAt).getTime();
  } else {
    return true;
  }
  return !Number.isFinite(expiresAtMs) || expiresAtMs <= now;
}

export function decideRouteAccess({
  pathname,
  search = "",
  sessionStatus,
  role,
}: {
  pathname: string;
  search?: string;
  sessionStatus: Exclude<AuthStatus, "loading">;
  role?: unknown;
}): RouteAccessDecision {
  const normalized = normalizePathname(pathname);
  if (!normalized || isPublicPath(normalized)) return { action: "next" };

  const ownerRole = roleForDashboardPath(normalized);
  if (!ownerRole) return { action: "next" };

  if (sessionStatus === "unauthenticated") {
    return {
      action: "redirect",
      location: loginRedirectPath(`${normalized}${search}`),
    };
  }
  if (sessionStatus === "blocked") {
    return {
      action: "redirect",
      location: "/account-blocked",
    };
  }
  if (sessionStatus === "forbidden") {
    return {
      action: "redirect",
      location: "/login?error=access-denied",
    };
  }
  if (sessionStatus === "error") {
    // Transient API/database verification failures keep the user on the
    // requested URL by rewriting to an internal retry view. The dashboard
    // itself is not rendered; the retry view verifies the session again and
    // returns to the current safe same-role URL instead of losing the route or
    // dropping the user on the public home page.
    return {
      action: "rewrite",
      location: "/session-unavailable",
    };
  }
  if (!isActiveRole(role)) {
    return {
      action: "redirect",
      location: "/login?error=access-denied",
    };
  }
  if (role !== ownerRole) {
    return {
      action: "redirect",
      location: ROLE_DASHBOARD_ROOTS[role],
    };
  }
  return { action: "next" };
}
