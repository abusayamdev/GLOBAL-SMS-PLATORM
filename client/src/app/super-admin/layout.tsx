import type { Metadata } from "next";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";

export const metadata: Metadata = {
  title: "Super Admin Dashboard | Global SMS",
  robots: { index: false, follow: false },
};

export default function SuperAdminDashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <DashboardShell role="super_admin">{children}</DashboardShell>;
}
