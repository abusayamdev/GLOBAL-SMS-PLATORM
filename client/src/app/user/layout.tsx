import type { Metadata } from "next";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";

export const metadata: Metadata = {
  title: "User Dashboard | Global SMS",
  robots: { index: false, follow: false },
};

export default function UserDashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <DashboardShell role="user">{children}</DashboardShell>;
}
