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
  it("recognizes exactly the three active lowercase role identifiers", () => {
    assert.deepEqual(ROLES, ["super_admin", "admin", "user"]);
    for (const role of ROLES) assert.equal(isRole(role), true);
    for (const role of [
      "operator",
      "viewer",
      "SUPER_ADMIN",
      "owner",
      "admin,viewer",
      ["admin"],
      null,
    ]) {
      assert.equal(isRole(role), false);
    }
  });

  it("grants the user role exactly dashboard and reports viewing only", () => {
    assert.deepEqual(getRolePermissions("user"), [
      "dashboard.read",
      "reports.read",
    ]);
    for (const permission of [
      "messages.read",
      "messages.read_content",
      "messages.read_pii",
      "messages.send",
      "contacts.read",
      "contacts.manage",
      "contact_groups.read",
      "contact_groups.manage",
      "sender_ids.use",
      "sender_ids.manage",
      "users.manage",
      "roles.assign",
      "invitations.manage",
      "settings.manage",
      "audit_logs.read",
    ]) {
      assert.equal(hasPermission("user", permission), false);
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

  it("grants Admin operational permissions but no administrative permissions", () => {
    for (const permission of [
      "dashboard.read",
      "reports.read",
      "messages.send",
      "messages.read",
      "messages.read_content",
      "messages.read_pii",
      "contacts.read",
      "contacts.manage",
      "contact_groups.read",
      "contact_groups.manage",
      "sender_ids.use",
      "sender_ids.manage",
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

  it("does not define a public create-super-admin permission", () => {
    for (const label of [
      "super_admin.create",
      "users.create_super_admin",
      "create.super_admin",
      "roles.grant_super_admin",
    ]) {
      assert.equal(isPermission(label), false);
    }
    assert.equal(
      PERMISSIONS.some((permission) => /create[-_. ]?super/i.test(permission)),
      false
    );
  });

  it("fails closed for retired legacy roles until migration", () => {
    for (const legacy of ["operator", "viewer"]) {
      assert.equal(isRole(legacy), false);
      assert.deepEqual(getRolePermissions(legacy), []);
      assert.equal(hasPermission(legacy, "dashboard.read"), false);
      assert.equal(hasPermission(legacy, "messages.send"), false);
    }
  });

  it("allows Super Admin all operational and administrative permissions", () => {
    for (const permission of [
      "dashboard.read",
      "reports.read",
      "messages.send",
      "contacts.manage",
      "contact_groups.manage",
      "sender_ids.manage",
      ...PERMISSIONS.filter((p) => p.startsWith("users.") || p === "roles.assign" || p === "invitations.manage" || p === "settings.manage" || p === "audit_logs.read"),
    ]) {
      assert.equal(hasPermission("super_admin", permission), true);
    }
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
