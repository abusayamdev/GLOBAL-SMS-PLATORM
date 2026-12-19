import type { ReactNode } from "react";
import Link from "next/link";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteNavbar } from "@/components/layout/site-navbar";

export function PublicPageShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-white">
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <SiteNavbar />
      <main id="main-content">{children}</main>
      <SiteFooter />
    </div>
  );
}

export function PublicPageHero({
  eyebrow,
  title,
  lead,
  primaryAction,
  secondaryAction,
}: {
  eyebrow: string;
  title: string;
  lead: string;
  primaryAction?: { label: string; href: string };
  secondaryAction?: { label: string; href: string };
}) {
  return (
    <section className="relative overflow-hidden border-b border-slate-100 bg-slate-50/70 py-14 md:py-20">
      <div className="container relative z-10 max-w-3xl">
        <p className="mb-4 inline-flex items-center gap-2 text-[11px] font-bold tracking-wide text-blue-600">{eyebrow}</p>
        <h1 className="text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl md:text-5xl">
          {title}
        </h1>
        <p className="mt-4 max-w-2xl text-[15px] leading-7 text-slate-500">{lead}</p>
        {(primaryAction || secondaryAction) && (
          <div className="mt-6 flex flex-wrap gap-2.5">
            {primaryAction && (
              <Link className="button button--primary button--large" href={primaryAction.href}>
                {primaryAction.label}
              </Link>
            )}
            {secondaryAction && (
              <Link className="button button--outline button--large" href={secondaryAction.href}>
                {secondaryAction.label}
              </Link>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
