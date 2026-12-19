"use client";

import Link from "next/link";
import { ProfileMenu } from "@/components/auth/profile-menu";
import { Brand } from "@/components/ui/brand";
import { useAuthSession } from "@/lib/auth-session";

export function AuthPageHeader({
  linkHref,
  linkLabel,
}: {
  linkHref: string;
  linkLabel: string;
}) {
  const { status } = useAuthSession();

  return (
    <header className="auth-page__header container">
      <Brand href="/" />
      {status === "loading" ? (
        <span
          aria-hidden="true"
          className="h-9 w-28 animate-pulse rounded-lg bg-slate-100"
        />
      ) : status === "authenticated" ? (
        <ProfileMenu />
      ) : (
        <Link className="auth-page__back-link" href={linkHref}>
          {linkLabel}
        </Link>
      )}
    </header>
  );
}
