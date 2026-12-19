import type { Metadata } from "next";
import { AccountBlockedView } from "@/components/auth/account-blocked-view";

// Dedicated public page for users blocked by an administrator. Login errors
// with BANNED_USER/ACCOUNT_BLOCKED (and blocked session checks) navigate here.
export const metadata: Metadata = {
  title: "Account Blocked | Global SMS",
  robots: { index: false, follow: false },
};

export default function AccountBlockedPage() {
  return <AccountBlockedView />;
}
