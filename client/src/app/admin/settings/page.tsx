import { AccountSettings } from "@/components/dashboard/account-settings";

export default function AdminSettingsPage() {
  return (
    <AccountSettings
      description="Manage your Admin profile, account preferences, password and active sessions. Changes are saved to your MongoDB account through the authenticated API."
      eyebrow="Admin settings"
      title="Account & Profile Settings"
    />
  );
}
