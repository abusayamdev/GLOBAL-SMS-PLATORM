import type { Metadata } from "next";
import Link from "next/link";
import {
  BadgeCheck,
  BarChart3,
  Contact,
  Lock,
  MessageSquare,
  Send,
  ShieldCheck,
  UsersRound,
} from "lucide-react";
import {
  PublicPageHero,
  PublicPageShell,
} from "@/components/layout/public-page-shell";
import { SectionHeading } from "@/components/ui/section-heading";

export const metadata: Metadata = {
  title: "Features | Global SMS",
  description:
    "Explore the planned feature set of the Global SMS Management Platform: SMS management, delivery monitoring, contacts, groups, Sender IDs, reports and security.",
};

const featureIcons = [Send, BarChart3, Contact, UsersRound, BadgeCheck, MessageSquare, ShieldCheck, Lock, MessageSquare];

export default function FeaturesPage() {
  const features = [
    {
      title: "SMS management",
      description:
        "Prepare and track single-message workflows from a focused operational workspace as sending capabilities are delivered in upcoming phases.",
    },
    {
      title: "Message delivery monitoring",
      description:
        "Follow provider acceptance and delivery status separately with clear status badges, filters and history views designed for operational review.",
    },
    {
      title: "Contact management",
      description:
        "Organize recipient details in one place with searchable contact tables, detail views and clear validation states.",
    },
    {
      title: "Contact groups",
      description:
        "Group contacts for repeatable workflows and manage membership with straightforward, permission-aware interfaces.",
    },
    {
      title: "Sender ID management",
      description:
        "Submit Sender ID requests, review approval or rejection status and keep approved identifiers organized by destination.",
    },
    {
      title: "Reporting and analytics",
      description:
        "Explore delivery summaries, usage trends and date-filtered reports through clean tables and charts designed for decision-making.",
    },
    {
      title: "Role-aware access",
      description:
        "User, Admin and Super Admin experiences each receive their own navigation and permissions, with all authorization enforced on the backend.",
    },
    {
      title: "Platform security",
      description:
        "Database-backed sessions, secure cookies, server-side permission checks and audit logging are built into the platform foundation.",
    },
    {
      title: "Audit visibility",
      description:
        "Super Admin workspaces surface administrative activity tables with actor, action, target and timestamp context for review.",
    },
  ];

  return (
    <PublicPageShell>
      <PublicPageHero
        eyebrow="Platform capabilities"
        lead="A clear, role-aware workspace designed for international SMS operations — from message preparation and delivery visibility to contacts, Sender IDs and reporting."
        primaryAction={{ label: "Create an account", href: "/signup" }}
        secondaryAction={{ label: "View pricing preview", href: "/pricing" }}
        title="Everything you need to manage global messaging with clarity."
      />

      <section className="py-14 md:py-20 border-t border-slate-100 bg-slate-50" aria-labelledby="feature-list-title">
        <div className="container">
          <SectionHeading
            align="center"
            description="Designed around the approved permission matrix: users view dashboards and reports, Admins manage operations, and Super Admins govern users, roles and platform settings."
            eyebrow="Capabilities"
            id="feature-list-title"
            title="Built around operational clarity and control."
          />
          <div className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {features.map((feature, index) => {
              const Icon = featureIcons[index] ?? MessageSquare;
              return (
                <article className="flex h-full flex-col gap-2.5 rounded-2xl border border-slate-200 bg-white p-5 [&_h3]:mt-1.5 [&_h3]:text-base [&_h3]:font-semibold [&_h3]:tracking-tight [&_h3]:text-slate-900 [&_p]:text-xs [&_p]:leading-6 [&_p]:text-slate-500" key={feature.title}>
                  <span className="inline-flex size-10 items-center justify-center rounded-xl border border-blue-100 bg-blue-50 text-blue-600 [&_svg]:size-5" aria-hidden="true">
                    <Icon />
                  </span>
                  <span className="text-[10px] font-bold tracking-wider text-slate-400 uppercase">Feature {String(index + 1).padStart(2, "0")}</span>
                  <h3>{feature.title}</h3>
                  <p>{feature.description}</p>
                </article>
              );
            })}
          </div>
          <p className="mt-8 text-center text-[11px] leading-6 text-muted-foreground">
            Some capabilities above are planned for later backend phases. Dashboard
            previews currently use clearly labelled sample data.
          </p>
        </div>
      </section>

      <section className="py-14 md:py-20" id="security" aria-labelledby="feature-security-title">
        <div className="container grid grid-cols-1 items-center gap-10 lg:grid-cols-2 lg:gap-16">
          <div>
            <SectionHeading
              description="The platform combines server-verified sessions with explicit, deny-by-default permissions. Navigation hiding is never treated as a security boundary."
              eyebrow="Security by design"
              id="feature-security-title"
              title="Access that respects roles and ownership."
            />
            <ul className="mt-4 grid list-none gap-2.5 p-0 [&_li]:flex [&_li]:items-start [&_li]:gap-2 [&_li]:text-xs [&_li]:leading-6 [&_li]:text-slate-600 [&_svg]:mt-0.5 [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-emerald-600">
              <li>
                <ShieldCheck aria-hidden="true" />
                One shared authentication system with database-backed sessions
              </li>
              <li>
                <ShieldCheck aria-hidden="true" />
                Three active roles: user, admin and super_admin with an approved matrix
              </li>
              <li>
                <ShieldCheck aria-hidden="true" />
                Public registration can only ever create a user account
              </li>
              <li>
                <ShieldCheck aria-hidden="true" />
                Administrative actions and audit-log views are restricted to Super Admin
              </li>
            </ul>
            <div className="mt-6 flex flex-wrap gap-2.5">
              <Link className="button button--primary" href="/about">
                Learn about the platform
              </Link>
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-7 [&_h3]:mb-2 [&_h3]:text-base [&_h3]:font-semibold [&_h3]:text-slate-900 [&_p]:text-xs [&_p]:leading-6 [&_p]:text-slate-500">
            <h3>Designed for three focused experiences</h3>
            <p>
              Each role receives its own dedicated dashboard: the User Dashboard
              for overview and reports, the Admin Dashboard for SMS operations,
              and the Super Admin Dashboard for governance and platform settings.
            </p>
            <ul className="mt-4 grid list-none gap-2.5 p-0 [&_li]:flex [&_li]:items-start [&_li]:gap-2 [&_li]:text-xs [&_li]:leading-6 [&_li]:text-slate-600 [&_svg]:mt-0.5 [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-emerald-600">
              <li>
                <MessageSquare aria-hidden="true" />
                Operational views prioritize clarity over visual clutter
              </li>
              <li>
                <BarChart3 aria-hidden="true" />
                Reports and analytics use consistent tables, filters and charts
              </li>
              <li>
                <Lock aria-hidden="true" />
                Preview data stays clearly separated from live authentication
              </li>
            </ul>
          </div>
        </div>
      </section>
    </PublicPageShell>
  );
}
