import type { Metadata } from "next";
import Link from "next/link";
import {
  Check,
  Globe2,
  Lock,
  MessageSquare,
  ShieldCheck,
  Users,
} from "lucide-react";
import {
  PublicPageHero,
  PublicPageShell,
} from "@/components/layout/public-page-shell";
import { SectionHeading } from "@/components/ui/section-heading";

export const metadata: Metadata = {
  title: "About | Global SMS",
  description:
    "Learn about the Global SMS Management Platform — a deliberate, secure approach to international business messaging.",
};

export default function AboutPage() {
  return (
    <PublicPageShell>
      <PublicPageHero
        eyebrow="About the platform"
        lead="Global SMS Management Platform is building a focused, secure workspace for organizations that send business SMS across borders — with clear roles, transparent status tracking and a deliberate path to production readiness."
        primaryAction={{ label: "Explore features", href: "/features" }}
        secondaryAction={{ label: "Contact us", href: "/contact" }}
        title="Messaging operations, built with intention."
      />

      <section className="py-14 md:py-20 border-t border-slate-100 bg-slate-50" aria-labelledby="about-mission-title">
        <div className="container grid grid-cols-1 items-center gap-10 lg:grid-cols-2 lg:gap-16">
          <div>
            <SectionHeading
              description="Sending business SMS internationally involves country rules, Sender ID requirements and multiple status stages. The platform brings those pieces into a coherent experience instead of an overwhelming control panel."
              eyebrow="Our approach"
              id="about-mission-title"
              title="Clarity first. Complexity only where it is justified."
            />
            <ul className="mt-4 grid list-none gap-2.5 p-0 [&_li]:flex [&_li]:items-start [&_li]:gap-2 [&_li]:text-xs [&_li]:leading-6 [&_li]:text-slate-600 [&_svg]:mt-0.5 [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-emerald-600">
              <li>
                <Check aria-hidden="true" />
                A simple, role-aware structure for users, admins and platform owners
              </li>
              <li>
                <Check aria-hidden="true" />
                Honest status communication — provider acceptance is distinct from delivery
              </li>
              <li>
                <Check aria-hidden="true" />
                Security enforced on the server, not just hidden in the interface
              </li>
              <li>
                <Check aria-hidden="true" />
                A measured build process with reviewed phases and documented decisions
              </li>
            </ul>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-7 [&_h3]:mb-2 [&_h3]:text-base [&_h3]:font-semibold [&_h3]:text-slate-900 [&_p]:text-xs [&_p]:leading-6 [&_p]:text-slate-500">
            <h3>Where the platform is today</h3>
            <p>
              The project has completed its authentication foundation, public
              registration, three-role permission model and dashboard design
              system. Operational SMS features are being delivered in planned
              phases, so dashboard previews use clearly labelled sample data.
            </p>
            <div className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-2" style={{ marginTop: 18 }}>
              <div>
                <p className="text-2xl font-semibold tracking-tight text-navy">3</p>
                <p className="text-[11px] text-muted-foreground">Active roles with server-side permissions</p>
              </div>
              <div>
                <p className="text-2xl font-semibold tracking-tight text-navy">1</p>
                <p className="text-[11px] text-muted-foreground">Shared authentication system</p>
              </div>
              <div>
                <p className="text-2xl font-semibold tracking-tight text-navy">3</p>
                <p className="text-[11px] text-muted-foreground">Role-specific dashboard experiences</p>
              </div>
              <div>
                <p className="text-2xl font-semibold tracking-tight text-navy">0</p>
                <p className="text-[11px] text-muted-foreground">Fabricated live delivery claims</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="py-14 md:py-20" aria-labelledby="about-values-title">
        <div className="container">
          <SectionHeading
            align="center"
            description="The principles that guide every design and engineering decision on the platform."
            eyebrow="Principles"
            id="about-values-title"
            title="What we optimize for."
          />
          <div className="mt-10 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <article className="flex h-full flex-col gap-2.5 rounded-2xl border border-slate-200 bg-white p-5 [&_h3]:mt-1.5 [&_h3]:text-base [&_h3]:font-semibold [&_h3]:tracking-tight [&_h3]:text-slate-900 [&_p]:text-xs [&_p]:leading-6 [&_p]:text-slate-500">
              <span className="inline-flex size-10 items-center justify-center rounded-xl border border-blue-100 bg-blue-50 text-blue-600 [&_svg]:size-5" aria-hidden="true">
                <ShieldCheck />
              </span>
              <span className="text-[10px] font-bold tracking-wider text-slate-500 uppercase">Security</span>
              <h3>Trustworthy by design</h3>
              <p>
                Role checks, session verification and account status enforcement
                live in the backend. The interface mirrors those boundaries for
                clarity and usability.
              </p>
            </article>
            <article className="flex h-full flex-col gap-2.5 rounded-2xl border border-slate-200 bg-white p-5 [&_h3]:mt-1.5 [&_h3]:text-base [&_h3]:font-semibold [&_h3]:tracking-tight [&_h3]:text-slate-900 [&_p]:text-xs [&_p]:leading-6 [&_p]:text-slate-500">
              <span className="inline-flex size-10 items-center justify-center rounded-xl border border-blue-100 bg-blue-50 text-blue-600 [&_svg]:size-5" aria-hidden="true">
                <Globe2 />
              </span>
              <span className="text-[10px] font-bold tracking-wider text-slate-500 uppercase">Reliability</span>
              <h3>Honest operational states</h3>
              <p>
                We avoid pretending that an action succeeded when it has not.
                Preview data is clearly labelled, and delivery claims are only
                made once a real provider confirms them.
              </p>
            </article>
            <article className="flex h-full flex-col gap-2.5 rounded-2xl border border-slate-200 bg-white p-5 [&_h3]:mt-1.5 [&_h3]:text-base [&_h3]:font-semibold [&_h3]:tracking-tight [&_h3]:text-slate-900 [&_p]:text-xs [&_p]:leading-6 [&_p]:text-slate-500">
              <span className="inline-flex size-10 items-center justify-center rounded-xl border border-blue-100 bg-blue-50 text-blue-600 [&_svg]:size-5" aria-hidden="true">
                <Users />
              </span>
              <span className="text-[10px] font-bold tracking-wider text-slate-500 uppercase">Usability</span>
              <h3>Focused experiences</h3>
              <p>
                Users see what they need for their own reports; Admins manage
                messaging operations; Super Admins govern accounts and platform
                settings without unnecessary clutter.
              </p>
            </article>
            <article className="flex h-full flex-col gap-2.5 rounded-2xl border border-slate-200 bg-white p-5 [&_h3]:mt-1.5 [&_h3]:text-base [&_h3]:font-semibold [&_h3]:tracking-tight [&_h3]:text-slate-900 [&_p]:text-xs [&_p]:leading-6 [&_p]:text-slate-500">
              <span className="inline-flex size-10 items-center justify-center rounded-xl border border-blue-100 bg-blue-50 text-blue-600 [&_svg]:size-5" aria-hidden="true">
                <MessageSquare />
              </span>
              <span className="text-[10px] font-bold tracking-wider text-slate-500 uppercase">Ownership</span>
              <h3>Data isolation</h3>
              <p>
                User-owned resources are designed to be scoped to the
                authenticated owner, with backend authorization preventing
                cross-account access.
              </p>
            </article>
            <article className="flex h-full flex-col gap-2.5 rounded-2xl border border-slate-200 bg-white p-5 [&_h3]:mt-1.5 [&_h3]:text-base [&_h3]:font-semibold [&_h3]:tracking-tight [&_h3]:text-slate-900 [&_p]:text-xs [&_p]:leading-6 [&_p]:text-slate-500">
              <span className="inline-flex size-10 items-center justify-center rounded-xl border border-blue-100 bg-blue-50 text-blue-600 [&_svg]:size-5" aria-hidden="true">
                <Lock />
              </span>
              <span className="text-[10px] font-bold tracking-wider text-slate-500 uppercase">Governance</span>
              <h3>Accountable administration</h3>
              <p>
                Sensitive administrative actions are designed to be audited, and
                the last active Super Admin is protected from demotion or
                deactivation.
              </p>
            </article>
            <article className="flex h-full flex-col gap-2.5 rounded-2xl border border-slate-200 bg-white p-5 [&_h3]:mt-1.5 [&_h3]:text-base [&_h3]:font-semibold [&_h3]:tracking-tight [&_h3]:text-slate-900 [&_p]:text-xs [&_p]:leading-6 [&_p]:text-slate-500">
              <span className="inline-flex size-10 items-center justify-center rounded-xl border border-blue-100 bg-blue-50 text-blue-600 [&_svg]:size-5" aria-hidden="true">
                <Check />
              </span>
              <span className="text-[10px] font-bold tracking-wider text-slate-500 uppercase">Practicality</span>
              <h3>Deliberate delivery</h3>
              <p>
                Every phase is scoped, tested and reviewed before moving on. We
                prefer maintainable, well-understood architecture over
                unnecessary complexity.
              </p>
            </article>
          </div>
          <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
            <Link className="button button--primary button--large" href="/signup">
              Create an account
            </Link>
            <Link className="button button--outline button--large" href="/features">
              Explore the features
            </Link>
          </div>
        </div>
      </section>
    </PublicPageShell>
  );
}
