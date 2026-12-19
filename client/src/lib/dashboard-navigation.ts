import type { AppPermission, AppRole } from "@/lib/permissions";

export type DashboardIconName =
  | "dashboard"
  | "reports"
  | "message"
  | "send"
  | "contacts"
  | "groups"
  | "senderId"
  | "settings"
  | "users"
  | "userCog"
  | "shield"
  | "accounts"
  | "audit";

export type DashboardNavItem = {
  label: string;
  href: string;
  icon: DashboardIconName;
  permission: AppPermission;
};

const USER_NAV: readonly DashboardNavItem[] = Object.freeze([
  { label: "Overview", href: "/user", icon: "dashboard", permission: "dashboard.read" },
  { label: "Reports", href: "/user/reports", icon: "reports", permission: "reports.read" },
  { label: "Profile & Settings", href: "/user/settings", icon: "settings", permission: "dashboard.read" },
]);

const ADMIN_NAV: readonly DashboardNavItem[] = Object.freeze([
  { label: "Overview", href: "/admin", icon: "dashboard", permission: "dashboard.read" },
  { label: "SMS Management", href: "/admin/sms", icon: "message", permission: "messages.read" },
  { label: "Send SMS", href: "/admin/sms/send", icon: "send", permission: "messages.send" },
  { label: "Contacts", href: "/admin/contacts", icon: "contacts", permission: "contacts.read" },
  { label: "Contact Groups", href: "/admin/contact-groups", icon: "groups", permission: "contact_groups.read" },
  { label: "Sender IDs", href: "/admin/sender-ids", icon: "senderId", permission: "sender_ids.use" },
  { label: "Reports", href: "/admin/reports", icon: "reports", permission: "reports.read" },
  { label: "Account Settings", href: "/admin/settings", icon: "settings", permission: "dashboard.read" },
]);

const SUPER_ADMIN_NAV: readonly DashboardNavItem[] = Object.freeze([
  { label: "Overview", href: "/super-admin", icon: "dashboard", permission: "dashboard.read" },
  { label: "User Management", href: "/super-admin/users", icon: "users", permission: "users.manage" },
  { label: "Admin Management", href: "/super-admin/admins", icon: "userCog", permission: "users.manage" },
  { label: "Role Management", href: "/super-admin/roles", icon: "shield", permission: "roles.assign" },
  { label: "Sender ID Approval", href: "/super-admin/sender-ids", icon: "senderId", permission: "sender_ids.manage" },
  { label: "Account Management", href: "/super-admin/accounts", icon: "accounts", permission: "users.manage" },
  { label: "Platform Reports", href: "/super-admin/reports", icon: "reports", permission: "reports.read" },
  { label: "Audit Logs", href: "/super-admin/audit-logs", icon: "audit", permission: "audit_logs.read" },
  { label: "Platform Settings", href: "/super-admin/settings", icon: "settings", permission: "settings.manage" },
]);

// Navigation is role-specific and mirrors the approved permission matrix
// (D-023). It is a UX feature only; backend authorization remains mandatory.
export const DASHBOARD_NAVIGATION: Readonly<
  Record<AppRole, readonly DashboardNavItem[]>
> = Object.freeze({
  user: USER_NAV,
  admin: ADMIN_NAV,
  super_admin: SUPER_ADMIN_NAV,
});

export const ROLE_LABELS: Readonly<Record<AppRole, string>> = Object.freeze({
  user: "User",
  admin: "Admin",
  super_admin: "Super Admin",
});

export const ROLE_DASHBOARD_ROOT: Readonly<Record<AppRole, string>> = Object.freeze({
  user: "/user",
  admin: "/admin",
  super_admin: "/super-admin",
});

export function profileSettingsPathForRole(role: AppRole): string {
  return `${ROLE_DASHBOARD_ROOT[role]}/settings`;
}

export function profileSettingsLabelForRole(role: AppRole): string {
  return role === "super_admin" ? "Platform Settings" : "Profile & Settings";
}

// Shared by the public navbar, auth-page headers and dashboard profile menu so
// every entry point links to the authenticated server-provided role's pages.
export function accountMenuLinksForRole(role: AppRole): {
  dashboard: { label: "Dashboard"; href: string };
  settings: { label: string; href: string };
} {
  return {
    dashboard: { label: "Dashboard", href: ROLE_DASHBOARD_ROOT[role] },
    settings: {
      label: profileSettingsLabelForRole(role),
      href: profileSettingsPathForRole(role),
    },
  };
}
