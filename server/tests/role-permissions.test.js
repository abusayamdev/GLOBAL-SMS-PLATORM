import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  getRolePermissions,
  hasPermission,
  isPermission,
  isRole,
  PERMISSIONS,
  preservesLastActiveSuperAdmin,
  ROLES,
} from "../auth/role-permissions.js";

describe("application roles and permissions", () => {
  it("recognizes only the four exact lowercase role identifiers", () => {
    assert.deepEqual(ROLES, ["super_admin", "admin", "operator", "viewer"]);
    for (const role of ROLES) assert.equal(isRole(role), true);
    for (const role of ["SUPER_ADMIN", "owner", "admin,viewer", ["admin"], null]) {
      assert.equal(isRole(role), false);
    }
  });

  it("denies unknown roles and permissions", () => {
    assert.equal(isPermission("messages.send"), true);
    assert.equal(isPermission("messages.execute-anything"), false);
    assert.equal(hasPermission("owner", "messages.send"), false);
    assert.equal(hasPermission(["super_admin"], "users.manage"), false);
    assert.deepEqual(getRolePermissions("owner"), []);
  });

  it("grants Super Admin the complete explicit permission catalogue", () => {
    assert.deepEqual(getRolePermissions("super_admin"), PERMISSIONS);
    assert.equal(hasPermission("super_admin", "users.manage"), true);
    assert.equal(hasPermission("super_admin", "audit_logs.read"), true);
    assert.equal(hasPermission("super_admin", "messages.send"), true);
  });

  it("keeps Admin operational permissions separate from user governance", () => {
    for (const permission of [
      "messages.send",
      "contacts.manage",
      "contact_groups.manage",
      "sender_ids.manage",
      "reports.read",
    ]) {
      assert.equal(hasPermission("admin", permission), true);
    }
    for (const permission of [
      "users.manage",
      "roles.assign",
      "invitations.manage",
      "settings.manage",
      "audit_logs.read",
    ]) {
      assert.equal(hasPermission("admin", permission), false);
    }
  });

  it("limits Operator to sending and permitted read/use operations", () => {
    assert.equal(hasPermission("operator", "messages.send"), true);
    assert.equal(hasPermission("operator", "messages.read"), true);
    assert.equal(hasPermission("operator", "contacts.read"), true);
    assert.equal(hasPermission("operator", "contact_groups.read"), true);
    assert.equal(hasPermission("operator", "sender_ids.use"), true);
    assert.equal(hasPermission("operator", "reports.read"), false);
    assert.equal(hasPermission("operator", "contacts.manage"), false);
    assert.equal(hasPermission("operator", "contact_groups.manage"), false);
    assert.equal(hasPermission("operator", "settings.manage"), false);
  });

  it("keeps Viewer read-only and denies message content and recipient PII", () => {
    assert.equal(hasPermission("viewer", "dashboard.read"), true);
    assert.equal(hasPermission("viewer", "reports.read"), true);
    assert.equal(hasPermission("viewer", "messages.read"), true);
    assert.equal(hasPermission("viewer", "messages.read_content"), false);
    assert.equal(hasPermission("viewer", "messages.read_pii"), false);
    assert.equal(hasPermission("viewer", "messages.send"), false);
    assert.equal(hasPermission("viewer", "contacts.manage"), false);
  });

  it("prevents changes that would remove the last active Super Admin", () => {
    const demotion = {
      activeSuperAdminCount: 1,
      currentRole: "super_admin",
      nextRole: "admin",
    };
    assert.equal(preservesLastActiveSuperAdmin(demotion), false);
    assert.equal(
      preservesLastActiveSuperAdmin({
        ...demotion,
        activeSuperAdminCount: 2,
      }),
      true
    );
    assert.equal(
      preservesLastActiveSuperAdmin({
        ...demotion,
        nextRole: "super_admin",
        nextActive: false,
      }),
      false
    );
    assert.equal(
      preservesLastActiveSuperAdmin({
        activeSuperAdminCount: 0,
        currentRole: "admin",
        nextRole: "super_admin",
      }),
      true
    );
    assert.equal(
      preservesLastActiveSuperAdmin({
        ...demotion,
        activeSuperAdminCount: Number.NaN,
      }),
      false
    );
  });
});
