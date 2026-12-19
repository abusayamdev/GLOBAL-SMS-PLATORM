export type AppRole = "super_admin" | "admin" | "user";

export type AppPermission =
  | "dashboard.read"
  | "reports.read"
  | "messages.read"
  | "messages.read_content"
  | "messages.read_pii"
  | "messages.send"
  | "contacts.read"
  | "contacts.manage"
  | "contact_groups.read"
  | "contact_groups.manage"
  | "sender_ids.use"
  | "sender_ids.manage"
  | "users.manage"
  | "roles.assign"
  | "invitations.manage"
  | "settings.manage"
  | "audit_logs.read";

export const ALL_APP_PERMISSIONS: readonly AppPermission[] = Object.freeze([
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
  "users.manage",
  "roles.assign",
  "invitations.manage",
  "settings.manage",
  "audit_logs.read",
]);

// Mirrors the approved backend matrix (D-023) for UI/navigation visibility
// only. Backend authorization remains the security boundary.
const USER_APP_PERMISSIONS: readonly AppPermission[] = Object.freeze([
  "dashboard.read",
  "reports.read",
]);

const ADMIN_APP_PERMISSIONS: readonly AppPermission[] = Object.freeze([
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
]);

export const ROLE_PERMISSIONS: Readonly<
  Record<AppRole, readonly AppPermission[]>
> = Object.freeze({
  user: USER_APP_PERMISSIONS,
  admin: ADMIN_APP_PERMISSIONS,
  super_admin: ALL_APP_PERMISSIONS,
});

export function isAppRole(role: unknown): role is AppRole {
  return (
    typeof role === "string" &&
    ["super_admin", "admin", "user"].includes(role)
  );
}

export function dashboardPathForRole(role: unknown): string | null {
  switch (role) {
    case "user":
      return "/user";
    case "admin":
      return "/admin";
    case "super_admin":
      return "/super-admin";
    default:
      return null;
  }
}

export function permissionsForRole(role: unknown): AppPermission[] {
  return isAppRole(role) ? [...ROLE_PERMISSIONS[role]] : [];
}

export function hasRolePermission(
  role: unknown,
  permission: AppPermission
): boolean {
  return isAppRole(role) && ROLE_PERMISSIONS[role].includes(permission);
}

export function hasPermission(
  permissions: unknown,
  permission: AppPermission
) {
  return Array.isArray(permissions) && permissions.includes(permission);
}

export function canAccessRoute(
  permissions: unknown,
  requiredPermissions: readonly AppPermission[]
) {
  return (
    requiredPermissions.length > 0 &&
    requiredPermissions.every((permission) =>
      hasPermission(permissions, permission)
    )
  );
}

export function filterNavigationItems<
  T extends { permission: AppPermission },
>(items: readonly T[], permissions: unknown) {
  return items.filter((item) =>
    hasPermission(permissions, item.permission)
  );
}
