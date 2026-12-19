import type { Metadata } from "next";
import { AdminSessionGate } from "@/components/auth/admin-session-gate";

export const metadata: Metadata = {
  title: "User Dashboard | Global SMS",
  robots: {
    index: false,
    follow: false,
  },
};

export default function UserDashboardPage() {
  return (
    <AdminSessionGate
      allowedRoles={["user"]}
      overviewHref="/user"
      loadingText="Verifying your session…"
      title="User Dashboard"
      forbiddenMessage="This account is not authorized to access the user dashboard."
      description="Authentication is ready. The user dashboard is outside this phase."
    />
  );
}
