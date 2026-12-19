import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DASHBOARD_ROUTES,
  PUBLIC_PAGES,
  decideRouteAccess,
  dashboardPathForActiveRole,
  isAllowedDashboardRoute,
  isProtectedDashboardPath,
  isPublicPath,
  isSessionExpired,
  loginRedirectPath,
  resolvePostLoginDestination,
  roleForDashboardPath,
  sanitizeReturnUrl,
} from "../src/lib/auth-route-policy.ts";
import { dashboardPathForRole } from "../src/lib/permissions.ts";
import {
  accountMenuLinksForRole,
  profileSettingsLabelForRole,
  profileSettingsPathForRole,
  ROLE_DASHBOARD_ROOT,
  ROLE_LABELS,
} from "../src/lib/dashboard-navigation.ts";

const roles = ["user", "admin", "super_admin"];

describe("Phase 1.4 public access policy", () => {
  it("keeps every required public page public for every auth state", () => {
    assert.deepEqual([...PUBLIC_PAGES], [
      "/",
      "/features",
      "/pricing",
      "/about",
      "/contact",
      "/login",
      "/signup",
    ]);
    for (const page of PUBLIC_PAGES) {
      assert.equal(isPublicPath(page), true, `${page} must be public`);
      for (const sessionStatus of [
        "unauthenticated",
        "authenticated",
        "forbidden",
        "error",
      ]) {
        const decision = decideRouteAccess({
          pathname: page,
          sessionStatus,
          role: sessionStatus === "authenticated" ? "user" : undefined,
        });
        assert.deepEqual(decision, { action: "next" }, `${page} (${sessionStatus})`);
      }
    }
    assert.equal(isPublicPath("/admin"), false);
    assert.equal(isPublicPath("/user/settings"), false);
  });
});

describe("Phase 1.4 login role destinations", () => {
  it("maps each role to the correct private dashboard tab", () => {
    assert.equal(dashboardPathForActiveRole("user"), "/user");
    assert.equal(dashboardPathForActiveRole("admin"), "/admin");
    assert.equal(dashboardPathForActiveRole("super_admin"), "/super-admin");
    assert.equal(dashboardPathForActiveRole("owner"), null);
    assert.equal(dashboardPathForActiveRole(null), null);
    assert.equal(dashboardPathForRole("super_admin"), "/super-admin");
  });

  it("returns normal logins to the public website and rejects invalid roles", () => {
    assert.equal(resolvePostLoginDestination("user", null), "/");
    assert.equal(resolvePostLoginDestination("admin", undefined), "/");
    assert.equal(resolvePostLoginDestination("super_admin", ""), "/");
    assert.equal(resolvePostLoginDestination("owner", "/admin"), null);
  });

  it("accepts only same-role dashboard return URLs and preserves query strings", () => {
    assert.equal(
      resolvePostLoginDestination("admin", "/admin/contacts?page=2"),
      "/admin/contacts?page=2"
    );
    assert.equal(
      resolvePostLoginDestination("super_admin", "/super-admin/audit-logs"),
      "/super-admin/audit-logs"
    );
    assert.equal(
      resolvePostLoginDestination("user", "/user/reports"),
      "/user/reports"
    );
    // A valid return URL for another role must never bypass authorization.
    assert.equal(resolvePostLoginDestination("user", "/admin/sms"), "/");
    assert.equal(
      resolvePostLoginDestination("admin", "/super-admin/users"),
      "/"
    );
    assert.equal(
      resolvePostLoginDestination("super_admin", "/user/reports"),
      "/"
    );
    // Public/unknown paths fall back to the public website, not directly to a
    // dashboard.
    assert.equal(resolvePostLoginDestination("user", "/features"), "/");
    assert.equal(resolvePostLoginDestination("admin", "/admin/unknown"), "/");
  });

  it("rejects malicious or malformed return URLs", () => {
    const unsafe = [
      "https://evil.example/admin",
      "http://evil.example",
      "//evil.example/admin",
      "/\\evil.example",
      "/admin\\evil",
      "javascript:alert(1)",
      "data:text/html,hi",
      "/admin#fragment",
      "/admin%2f..%2fuser",
      "/admin/%5c..",
      "/admin\nLocation: https://evil.example",
      "",
      null,
      undefined,
      42,
      { pathname: "/admin" },
      `/${"a".repeat(2100)}`,
    ];
    for (const value of unsafe) {
      assert.equal(sanitizeReturnUrl(value), null, `should reject ${String(value)}`);
    }
    for (const value of unsafe) {
      if (typeof value === "string" && value.trim() && !value.startsWith("/")) {
        continue;
      }
      assert.equal(
        resolvePostLoginDestination("admin", value),
        "/",
        `admin must fall back to the public site for ${String(value)}`
      );
    }
  });

  it("sanitizes return paths for proxy login redirects", () => {
    assert.equal(
      loginRedirectPath("/admin/contacts?page=2"),
      "/login?redirect=%2Fadmin%2Fcontacts%3Fpage%3D2"
    );
    assert.equal(loginRedirectPath("/user"), "/login?redirect=%2Fuser");
    assert.equal(loginRedirectPath("https://evil.example/admin"), "/login");
    assert.equal(loginRedirectPath("//evil.example/admin"), "/login");
    assert.equal(loginRedirectPath("/features"), "/login");
    assert.equal(loginRedirectPath(""), "/login");
  });
});

describe("Phase 1.4 role-based route protection", () => {
  it("defines exactly the approved dashboard routes per role", () => {
    assert.deepEqual([...DASHBOARD_ROUTES.user], [
      "/user",
      "/user/reports",
      "/user/settings",
    ]);
    assert.deepEqual([...DASHBOARD_ROUTES.admin], [
      "/admin",
      "/admin/sms",
      "/admin/sms/send",
      "/admin/contacts",
      "/admin/contact-groups",
      "/admin/sender-ids",
      "/admin/reports",
      "/admin/settings",
    ]);
    assert.deepEqual([...DASHBOARD_ROUTES.super_admin], [
      "/super-admin",
      "/super-admin/users",
      "/super-admin/admins",
      "/super-admin/roles",
      "/super-admin/sender-ids",
      "/super-admin/accounts",
      "/super-admin/reports",
      "/super-admin/audit-logs",
      "/super-admin/settings",
    ]);

    for (const role of roles) {
      for (const route of DASHBOARD_ROUTES[role]) {
        assert.equal(isAllowedDashboardRoute(role, route), true);
        assert.equal(roleForDashboardPath(route), role);
        assert.equal(isProtectedDashboardPath(route), true);
        for (const otherRole of roles.filter((item) => item !== role)) {
          assert.equal(
            isAllowedDashboardRoute(otherRole, route),
            false,
            `${otherRole} must not access ${route}`
          );
        }
      }
      assert.equal(isAllowedDashboardRoute(role, "/login"), false);
      assert.equal(isAllowedDashboardRoute("owner", "/admin"), false);
      assert.equal(isAllowedDashboardRoute(role, "/admin/unknown"), false);
    }
  });

  it("redirects logged-out visitors to login with a safe return URL", () => {
    for (const route of ["/user", "/admin/sms/send", "/super-admin/users"]) {
      const decision = decideRouteAccess({
        pathname: route,
        sessionStatus: "unauthenticated",
      });
      assert.equal(decision.action, "redirect");
      assert.equal(
        decision.location,
        `/login?redirect=${encodeURIComponent(route)}`
      );
    }
    const withQuery = decideRouteAccess({
      pathname: "/admin/contacts",
      search: "?page=2",
      sessionStatus: "unauthenticated",
    });
    assert.equal(
      withQuery.location,
      "/login?redirect=%2Fadmin%2Fcontacts%3Fpage%3D2"
    );
  });

  it("keeps valid roles inside their own dashboard and denies cross-role routes", () => {
    assert.deepEqual(
      decideRouteAccess({
        pathname: "/user/reports",
        sessionStatus: "authenticated",
        role: "user",
      }),
      { action: "next" }
    );
    assert.deepEqual(
      decideRouteAccess({
        pathname: "/admin/sms/send",
        sessionStatus: "authenticated",
        role: "admin",
      }),
      { action: "next" }
    );
    assert.deepEqual(
      decideRouteAccess({
        pathname: "/super-admin/roles",
        sessionStatus: "authenticated",
        role: "super_admin",
      }),
      { action: "next" }
    );

    for (const pathname of ["/admin", "/super-admin", "/super-admin/users"]) {
      assert.deepEqual(
        decideRouteAccess({
          pathname,
          sessionStatus: "authenticated",
          role: "user",
        }),
        { action: "redirect", location: "/user" }
      );
    }
    assert.deepEqual(
      decideRouteAccess({
        pathname: "/super-admin",
        sessionStatus: "authenticated",
        role: "admin",
      }),
      { action: "redirect", location: "/admin" }
    );
  });

  it("fails closed for forbidden, errored, or invalid-role sessions", () => {
    assert.deepEqual(
      decideRouteAccess({
        pathname: "/admin",
        sessionStatus: "forbidden",
      }),
      { action: "redirect", location: "/login?error=access-denied" }
    );
    assert.deepEqual(
      decideRouteAccess({
        pathname: "/admin",
        sessionStatus: "error",
      }),
      {
        action: "rewrite",
        location: "/session-unavailable",
      }
    );
    assert.deepEqual(
      decideRouteAccess({
        pathname: "/admin/contacts",
        search: "?page=2",
        sessionStatus: "error",
      }),
      {
        action: "rewrite",
        location: "/session-unavailable",
      }
    );
    assert.deepEqual(
      decideRouteAccess({
        pathname: "/admin",
        sessionStatus: "blocked",
      }),
      { action: "redirect", location: "/account-blocked" }
    );
    for (const role of [undefined, null, "owner", "operator", "admin,super_admin"]) {
      assert.deepEqual(
        decideRouteAccess({
          pathname: "/admin",
          sessionStatus: "authenticated",
          role,
        }),
        { action: "redirect", location: "/login?error=access-denied" }
      );
    }
  });

  it("treats malformed or missing session expiry as expired", () => {
    assert.equal(isSessionExpired(new Date(Date.now() - 1000)), true);
    assert.equal(isSessionExpired("2020-01-01T00:00:00.000Z"), true);
    assert.equal(isSessionExpired("2030-01-01T00:00:00.000Z"), false);
    assert.equal(isSessionExpired(new Date(Date.now() + 60_000)), false);
    assert.equal(isSessionExpired(null), true);
    assert.equal(isSessionExpired(undefined), true);
    assert.equal(isSessionExpired("not-a-date"), true);
    assert.equal(isSessionExpired("2030-01-01T00:00:00.000Z", Date.parse("2031-01-01T00:00:00.000Z")), true);
  });
});

describe("Phase 1.4 account menu destinations", () => {
  it("points the Dashboard and settings links at the role's own pages", () => {
    assert.deepEqual(ROLE_DASHBOARD_ROOT, {
      user: "/user",
      admin: "/admin",
      super_admin: "/super-admin",
    });
    assert.deepEqual(ROLE_LABELS, {
      user: "User",
      admin: "Admin",
      super_admin: "Super Admin",
    });

    for (const role of roles) {
      const links = accountMenuLinksForRole(role);
      assert.equal(links.dashboard.label, "Dashboard");
      assert.equal(links.dashboard.href, ROLE_DASHBOARD_ROOT[role]);
      assert.equal(links.settings.href, profileSettingsPathForRole(role));
      assert.equal(links.settings.href, `${ROLE_DASHBOARD_ROOT[role]}/settings`);
      assert.equal(isAllowedDashboardRoute(role, links.settings.href), true);
      assert.equal(
        links.settings.label,
        role === "super_admin" ? "Platform Settings" : "Profile & Settings"
      );
      assert.equal(
        profileSettingsLabelForRole(role),
        links.settings.label
      );
    }
  });
});
