import type { Metadata } from "next";
import { AdminSessionGate } from "@/components/auth/admin-session-gate";

export const metadata: Metadata = {
  title: "Administrator Workspace | Global SMS",
  robots: {
    index: false,
    follow: false,
  },
};

export default function AdminPage() {
  return <AdminSessionGate />;
}
