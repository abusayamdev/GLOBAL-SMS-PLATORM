import { AccountSettings } from "@/components/dashboard/account-settings";

export default function UserSettingsPage() {
  return (
    <AccountSettings
      description="Manage your profile information, account preferences, password and active sessions. Changes are saved to your MongoDB account through the authenticated API."
      eyebrow="User settings"
      title="Profile & Settings"
    />
  );
}
