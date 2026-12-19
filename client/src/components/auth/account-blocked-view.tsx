// Blocked-account page layout. The route file only exports metadata and
// renders this view; header/background/layout live here for easier updates.

import { AuthPageHeader } from "@/components/auth/auth-page-header";
import { BlockedAccountCard } from "@/components/auth/blocked-account-card";

export function AccountBlockedView() {
  return (
    <div className="auth-page">
      <AuthPageHeader linkHref="/" linkLabel="Back to website" />
      <main className="container flex flex-1 items-center justify-center py-10">
        <section
          aria-labelledby="account-blocked-title"
          className="grid w-full justify-items-center gap-4"
        >
          <BlockedAccountCard />
          <p className="max-w-lg text-center text-[11px] leading-5 text-slate-500">
            If your access is restored by an administrator, you can return to
            the sign-in page and continue using your workspace normally.
          </p>
        </section>
      </main>
    </div>
  );
}
