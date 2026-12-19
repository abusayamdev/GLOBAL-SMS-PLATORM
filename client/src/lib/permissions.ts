export type AppRole = "super_admin" | "admin" | "operator" | "viewer";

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

export function isAppRole(role: unknown): role is AppRole {
  return (
    typeof role === "string" &&
    ["super_admin", "admin", "operator", "viewer"].includes(role)
  );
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
