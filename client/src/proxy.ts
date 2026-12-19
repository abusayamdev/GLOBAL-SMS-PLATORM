import { NextResponse, type NextRequest } from "next/server";
import {
  decideRouteAccess,
  isProtectedDashboardPath,
} from "@/lib/auth-route-policy";
import { isAppRole, type AppRole } from "@/lib/permissions";

type ProxySession =
  | { status: "authenticated"; role: AppRole }
  | { status: "unauthenticated" }
  | { status: "blocked" }
  | { status: "forbidden" }
  | { status: "error" };

function getApiOrigin(): string | null {
  const configured =
    process.env.API_ORIGIN ??
    (process.env.NODE_ENV === "production" ? undefined : "http://localhost:3001");
  if (!configured) return null;
  try {
    const parsed = new URL(configured);
    if (!["http:", "https:"].includes(parsed.protocol)) return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

async function resolveServerSession(
  request: NextRequest
): Promise<ProxySession> {
  const apiOrigin = getApiOrigin();
  if (!apiOrigin) return { status: "error" };

  let response: Response;
  try {
    response = await fetch(`${apiOrigin}/api/v1/admin/session`, {
      method: "GET",
      headers: {
        accept: "application/json",
        cookie: request.headers.get("cookie") ?? "",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    return { status: "error" };
  }

  if (response.status === 401) return { status: "unauthenticated" };
  if (response.status === 403) {
    const body = (await response.json().catch(() => null)) as {
      error?: { code?: unknown };
    } | null;
    if (body?.error?.code === "ACCOUNT_BLOCKED") return { status: "blocked" };
    return { status: "forbidden" };
  }
  if (!response.ok) return { status: "error" };

  try {
    const result = (await response.json()) as {
      data?: {
        user?: { role?: unknown };
        permissions?: unknown;
      };
    };
    const role = result.data?.user?.role;
    if (!isAppRole(role) || !Array.isArray(result.data?.permissions)) {
      return { status: "error" };
    }
    return { status: "authenticated", role };
  } catch {
    return { status: "error" };
  }
}

export async function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  if (!isProtectedDashboardPath(pathname)) {
    return NextResponse.next();
  }

  const session = await resolveServerSession(request);
  const decision = decideRouteAccess({
    pathname,
    search: request.nextUrl.search,
    sessionStatus: session.status,
    role: session.status === "authenticated" ? session.role : undefined,
  });

  if (decision.action === "next") {
    return NextResponse.next();
  }
  return NextResponse.redirect(new URL(decision.location, request.url));
}

export const config = {
  matcher: [
    "/user",
    "/user/:path*",
    "/admin",
    "/admin/:path*",
    "/super-admin",
    "/super-admin/:path*",
  ],
};
