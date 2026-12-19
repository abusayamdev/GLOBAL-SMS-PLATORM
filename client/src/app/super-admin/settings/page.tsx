import { AccountSettings } from "@/components/dashboard/account-settings";

export default function SuperAdminSettingsPage() {
  return (
    <AccountSettings
      description="Manage your Super Admin profile, account preferences, password and active sessions. Platform-wide configuration controls will be added in a later approved phase."
      eyebrow="Super Admin settings"
      title="Platform Settings"
    />
  );
}
