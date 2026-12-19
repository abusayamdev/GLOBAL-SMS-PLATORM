import { AccountSettings } from "@/components/dashboard/account-settings";
import { SmsProviderStatusCard } from "@/components/sms/sms-provider-status-card";

export default function SuperAdminSettingsPage() {
  return (
    <>
      <AccountSettings
        description="Manage your Super Admin profile, account preferences, password and active sessions. Platform-wide configuration controls are added below as live readiness cards."
        eyebrow="Super Admin settings"
        title="Platform Settings"
      />
      <div className="mt-4">
        <SmsProviderStatusCard />
      </div>
    </>
  );
}
