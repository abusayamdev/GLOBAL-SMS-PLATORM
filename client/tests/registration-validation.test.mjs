import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  hasRegistrationErrors,
  validateRegistrationForm,
} from "../src/lib/registration-validation.ts";
import {
  ALL_APP_PERMISSIONS,
  dashboardPathForRole,
  hasRolePermission,
  isAppRole,
  permissionsForRole,
  ROLE_PERMISSIONS,
} from "../src/lib/permissions.ts";

const validInput = {
  name: "Public User",
  email: "user@example.test",
  password: "Password123!",
  confirmPassword: "Password123!",
};

describe("registration form validation", () => {
  it("accepts valid input", () => {
    const errors = validateRegistrationForm(validInput);
    assert.deepEqual(errors, {});
    assert.equal(hasRegistrationErrors(errors), false);
  });

  it("requires name, email, password and confirmation", () => {
    const errors = validateRegistrationForm({
      name: "  ",
      email: "",
      password: "",
      confirmPassword: "",
    });
    assert.ok(errors.name);
    assert.ok(errors.email);
    assert.ok(errors.password);
    assert.ok(errors.confirmPassword);
  });

  it("rejects invalid email formats", () => {
    for (const email of ["not-an-email", "a@b", "a b@example.test"]) {
      assert.ok(validateRegistrationForm({ ...validInput, email }).email);
    }
  });

  it("enforces password length and confirmation match", () => {
    assert.ok(
      validateRegistrationForm({ ...validInput, password: "short", confirmPassword: "short" })
        .password
    );
    assert.ok(
      validateRegistrationForm({
        ...validInput,
        password: "x".repeat(129),
        confirmPassword: "x".repeat(129),
      }).password
    );
    assert.ok(
      validateRegistrationForm({ ...validInput, confirmPassword: "Different123!" })
        .confirmPassword
    );
  });
});

describe("role-based dashboard routing", () => {
  it("maps the three roles to their dashboards and rejects unknown roles", () => {
    assert.equal(dashboardPathForRole("user"), "/user");
    assert.equal(dashboardPathForRole("admin"), "/admin");
    assert.equal(dashboardPathForRole("super_admin"), "/super-admin");
    assert.equal(dashboardPathForRole("owner"), null);
    assert.equal(dashboardPathForRole(null), null);
  });

  it("recognizes exactly the three active roles", () => {
    assert.equal(isAppRole("user"), true);
    assert.equal(isAppRole("admin"), true);
    assert.equal(isAppRole("super_admin"), true);
    for (const legacyOrInvalid of ["operator", "viewer", "owner", "admin,viewer"]) {
      assert.equal(isAppRole(legacyOrInvalid), false);
    }
  });
});

describe("frontend role permission catalogue (approved matrix)", () => {
  it("matches backend permissions exactly", async () => {
    const backend = await import("../../server/auth/role-permissions.js");
    for (const role of ["user", "admin", "super_admin"]) {
      assert.deepEqual(permissionsForRole(role), backend.getRolePermissions(role));
    }
    assert.deepEqual(ROLE_PERMISSIONS.super_admin, ALL_APP_PERMISSIONS);
  });

  it("gives user only dashboard and report viewing", () => {
    assert.equal(hasRolePermission("user", "dashboard.read"), true);
    assert.equal(hasRolePermission("user", "reports.read"), true);
    for (const denied of [
      "messages.read",
      "messages.send",
      "contacts.manage",
      "contact_groups.manage",
      "sender_ids.manage",
      "users.manage",
      "roles.assign",
      "settings.manage",
      "audit_logs.read",
    ]) {
      assert.equal(hasRolePermission("user", denied), false);
    }
  });

  it("gives admin operational permissions without administrative ones", () => {
    for (const allowed of [
      "dashboard.read",
      "reports.read",
      "messages.send",
      "contacts.manage",
      "contact_groups.manage",
      "sender_ids.manage",
    ]) {
      assert.equal(hasRolePermission("admin", allowed), true);
    }
    for (const denied of [
      "users.manage",
      "roles.assign",
      "invitations.manage",
      "settings.manage",
      "audit_logs.read",
    ]) {
      assert.equal(hasRolePermission("admin", denied), false);
    }
  });

  it("gives super_admin all operational and administrative permissions", () => {
    for (const allowed of [
      "dashboard.read",
      "reports.read",
      "messages.send",
      "contacts.manage",
      "contact_groups.manage",
      "sender_ids.manage",
      "users.manage",
      "roles.assign",
      "invitations.manage",
      "settings.manage",
      "audit_logs.read",
    ]) {
      assert.equal(hasRolePermission("super_admin", allowed), true);
    }
  });

  it("fails closed for legacy roles in frontend permission checks", () => {
    assert.deepEqual(permissionsForRole("operator"), []);
    assert.deepEqual(permissionsForRole("viewer"), []);
    assert.equal(hasRolePermission("viewer", "dashboard.read"), false);
  });
});

describe("role-specific dashboard navigation", () => {
  it("keeps navigation isolated by role and aligned with permissions", async () => {
    const { DASHBOARD_NAVIGATION, ROLE_DASHBOARD_ROOT } = await import(
      "../src/lib/dashboard-navigation.ts"
    );
    for (const role of ["user", "admin", "super_admin"]) {
      const items = DASHBOARD_NAVIGATION[role];
      assert.ok(items.length > 0);
      for (const item of items) {
        assert.equal(item.href.startsWith(ROLE_DASHBOARD_ROOT[role]), true);
        assert.equal(hasRolePermission(role, item.permission), true, `${role} nav permission ${item.permission}`);
      }
    }

    const userLabels = DASHBOARD_NAVIGATION.user.map((item) => item.label);
    assert.deepEqual(userLabels, ["Overview", "Reports", "Profile & Settings"]);
    for (const forbidden of ["Send SMS", "SMS Management", "Contacts", "Contact Groups", "Sender IDs", "User Management", "Audit Logs"]) {
      assert.equal(userLabels.includes(forbidden), false);
    }

    const adminLabels = DASHBOARD_NAVIGATION.admin.map((item) => item.label);
    for (const expected of ["Overview", "SMS Management", "Send SMS", "Contacts", "Contact Groups", "Sender IDs", "Reports", "Account Settings"]) {
      assert.equal(adminLabels.includes(expected), true);
    }
    for (const forbidden of ["User Management", "Admin Management", "Role Management", "Audit Logs", "Platform Settings"]) {
      assert.equal(adminLabels.includes(forbidden), false);
    }

    const superAdminLabels = DASHBOARD_NAVIGATION.super_admin.map((item) => item.label);
    for (const expected of ["Overview", "User Management", "Admin Management", "Role Management", "Account Management", "Platform Reports", "Audit Logs", "Platform Settings"]) {
      assert.equal(superAdminLabels.includes(expected), true);
    }
    for (const item of DASHBOARD_NAVIGATION.super_admin) {
      assert.equal(item.href.startsWith("/super-admin"), true);
    }
  });
});
