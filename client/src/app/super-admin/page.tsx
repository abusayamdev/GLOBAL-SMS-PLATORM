import type { Metadata } from "next";
import { AdminSessionGate } from "@/components/auth/admin-session-gate";

export const metadata: Metadata = {
  title: "Super Admin Dashboard | Global SMS",
  robots: {
    index: false,
    follow: false,
  },
};

export default function SuperAdminDashboardPage() {
  return (
    <AdminSessionGate
      allowedRoles={["super_admin"]}
      overviewHref="/super-admin"
      loadingText="Verifying your session…"
      title="Super Admin Dashboard"
      forbiddenMessage="Super Admin access is required to access this workspace."
      description="Authentication is ready. The Super Admin dashboard is outside this phase."
    />
  );
}
