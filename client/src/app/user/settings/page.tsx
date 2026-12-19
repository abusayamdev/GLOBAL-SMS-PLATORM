import { AccountSettings } from "@/components/dashboard/account-settings";

export default function UserSettingsPage() {
  return (
    <AccountSettings
      description="Manage your profile overview, account preferences and password/security preview. Profile edits and password changes are UI previews until account management APIs are implemented."
      eyebrow="User settings"
      showPreferences
      title="Profile & Settings"
    />
  );
}
