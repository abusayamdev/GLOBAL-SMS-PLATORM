import { AccountSettings } from "@/components/dashboard/account-settings";

export default function AdminSettingsPage() {
  return (
    <AccountSettings
      description="Review your admin profile, preferences and security preview. Profile edits and password changes are UI previews until account management APIs are implemented."
      eyebrow="Admin settings"
      showPreferences
      title="Account & Profile Settings"
    />
  );
}
