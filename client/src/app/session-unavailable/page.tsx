import type { Metadata } from "next";
import { SessionUnavailableView } from "@/components/auth/session-unavailable-view";

// Internal route rewritten to by client/src/proxy.ts when a protected
// dashboard session check fails because the API/database is temporarily
// unavailable. The browser URL stays on the requested dashboard route; the
// client view reads that safe pathname/search to return there after recovery.
export const metadata: Metadata = {
  title: "Verifying Session | Global SMS",
  robots: { index: false, follow: false },
};

export default function SessionUnavailablePage() {
  return <SessionUnavailableView />;
}
