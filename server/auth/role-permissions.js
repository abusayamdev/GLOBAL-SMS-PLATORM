import { createAccessControl } from "better-auth/plugins/access";
import { defaultStatements } from "better-auth/plugins/admin/access";

// Phase 1.2: exactly three active roles. Legacy `operator` and `viewer`
// accounts are mapped to `user` by the offline migration script.
export const ROLES = Object.freeze(["super_admin", "admin", "user"]);

export const SENSITIVE_SESSION_FRESH_AGE_SECONDS = 5 * 60;

const PERMISSION_DEFINITIONS = Object.freeze({
  "dashboard.read": ["dashboard", "read"],
  "reports.read": ["reports", "read"],
  "messages.read": ["messages", "read"],
  "messages.read_content": ["messages", "read_content"],
  "messages.read_pii": ["messages", "read_pii"],
  "messages.send": ["messages", "send"],
  "contacts.read": ["contacts", "read"],
  "contacts.manage": ["contacts", "manage"],
  "contact_groups.read": ["contact_groups", "read"],
  "contact_groups.manage": ["contact_groups", "manage"],
  "sender_ids.use": ["sender_ids", "use"],
  "sender_ids.manage": ["sender_ids", "manage"],
  "users.manage": ["users", "manage"],
  "roles.assign": ["roles", "assign"],
  "invitations.manage": ["invitations", "manage"],
  "settings.manage": ["settings", "manage"],
  "audit_logs.read": ["audit_logs", "read"],
});

export const PERMISSIONS = Object.freeze(
  Object.keys(PERMISSION_DEFINITIONS)
);

const ALL_PERMISSIONS = Object.freeze([...PERMISSIONS]);

const ROLE_PERMISSIONS = Object.freeze({
  super_admin: ALL_PERMISSIONS,
  admin: Object.freeze([
    "dashboard.read",
    "reports.read",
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
  ]),
  // Approved product matrix (D-023): the user role may view the User
  // Dashboard and authorized reports only. No SMS sending or operational
  // management permissions are granted to user.
  user: Object.freeze([
    "dashboard.read",
    "reports.read",
  ]),
});

const ADMIN_ACL_STATEMENTS = Object.freeze({
  ...defaultStatements,
  dashboard: ["read"],
  reports: ["read"],
  messages: ["read", "read_content", "read_pii", "send"],
  contacts: ["read", "manage"],
  contact_groups: ["read", "manage"],
  sender_ids: ["use", "manage"],
  users: ["manage"],
  roles: ["assign"],
  invitations: ["manage"],
  settings: ["manage"],
  audit_logs: ["read"],
});

const SUPER_ADMIN_USER_ACTIONS = Object.freeze([
  "create",
  "list",
  "set-role",
  "ban",
  "impersonate",
  "impersonate-admins",
  "delete",
  "set-password",
  "set-email",
  "set-phone",
  "get",
  "update",
]);
const SUPER_ADMIN_SESSION_ACTIONS = Object.freeze([
  "list",
  "revoke",
  "delete",
]);

export function isRole(role) {
  return typeof role === "string" && ROLES.includes(role);
}

export function isPermission(permission) {
  return (
    typeof permission === "string" &&
    Object.prototype.hasOwnProperty.call(PERMISSION_DEFINITIONS, permission)
  );
}

export function getRolePermissions(role) {
  return isRole(role) ? [...ROLE_PERMISSIONS[role]] : [];
}

export function hasPermission(role, permission) {
  return (
    isRole(role) &&
    isPermission(permission) &&
    ROLE_PERMISSIONS[role].includes(permission)
  );
}

export function preservesLastActiveSuperAdmin({
  activeSuperAdminCount,
  currentRole,
  nextRole,
  currentActive = true,
  nextActive = true,
}) {
  if (
    !Number.isSafeInteger(activeSuperAdminCount) ||
    activeSuperAdminCount < 0 ||
    !isRole(currentRole) ||
    !isRole(nextRole) ||
    typeof currentActive !== "boolean" ||
    typeof nextActive !== "boolean"
  ) {
    return false;
  }

  const removesActiveSuperAdmin =
    currentRole === "super_admin" &&
    currentActive &&
    (nextRole !== "super_admin" || !nextActive);

  return !removesActiveSuperAdmin || activeSuperAdminCount > 1;
}

function getAclRolePermissions(role) {
  const permissions = {};
  for (const permission of ROLE_PERMISSIONS[role]) {
    const [resource, action] = PERMISSION_DEFINITIONS[permission];
    permissions[resource] ??= [];
    permissions[resource].push(action);
  }

  if (role === "super_admin") {
    permissions.user = [...SUPER_ADMIN_USER_ACTIONS];
    permissions.session = [...SUPER_ADMIN_SESSION_ACTIONS];
  }

  return permissions;
}

export function getBetterAuthAdminOptions() {
  const accessControl = createAccessControl(ADMIN_ACL_STATEMENTS);
  const roles = Object.fromEntries(
    ROLES.map((role) => [
      role,
      accessControl.newRole(getAclRolePermissions(role)),
    ])
  );

  return {
    ac: accessControl,
    adminRoles: ["super_admin"],
    defaultRole: "user",
    roles,
  };
}
