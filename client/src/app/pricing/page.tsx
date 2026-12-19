import type { Metadata } from "next";
import Link from "next/link";
import { Check } from "lucide-react";
import {
  PublicPageHero,
  PublicPageShell,
} from "@/components/layout/public-page-shell";
import { SectionHeading } from "@/components/ui/section-heading";
import { publicFaqs, publicPlans } from "@/lib/public-content";

export const metadata: Metadata = {
  title: "Pricing | Global SMS",
  description:
    "Placeholder pricing preview for the Global SMS Management Platform. Final commercial pricing has not been approved.",
};

export default function PricingPage() {
  return (
    <PublicPageShell>
      <PublicPageHero
        eyebrow="Pricing preview"
        lead="Plans are shown as placeholders so the structure can be reviewed. No prices, billing model or subscription terms have been approved, and nothing on this page is a commercial offer."
        primaryAction={{ label: "Get started", href: "/signup" }}
        secondaryAction={{ label: "Talk to us", href: "/contact" }}
        title="Simple plan structure, ready for final pricing."
      />

      <section className="py-14 md:py-20 border-t border-slate-100 bg-slate-50" aria-labelledby="pricing-plans-title">
        <div className="container">
          <SectionHeading
            align="center"
            description="Every plan card below is clearly marked as a placeholder. Feature lists describe planned capabilities, not currently activated services."
            eyebrow="Illustrative plans"
            id="pricing-plans-title"
            title="Choose the shape of plan that fits your team."
          />
          <div className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-3">
            {publicPlans.map((plan) => (
              <article
                className={`flex flex-col rounded-2xl border border-slate-200 bg-white p-6 [&_h3]:mt-3 [&_h3]:text-xl [&_h3]:font-semibold [&_h3]:tracking-tight [&_h3]:text-slate-900 [&_p]:mt-2.5 [&_p]:text-xs [&_p]:leading-6 [&_p]:text-slate-500${plan.featured ? " shadow-lg ring-1 ring-blue-200" : ""}`}
                key={plan.name}
              >
                <p className="text-[10px] font-bold tracking-wider text-blue-600 uppercase">{plan.label}</p>
                <h3>{plan.name}</h3>
                <p className="mt-4 text-lg font-semibold tracking-tight text-slate-800 [&_span]:mt-1 [&_span]:block [&_span]:text-[10px] [&_span]:font-normal [&_span]:tracking-normal [&_span]:text-slate-400">
                  {plan.price}
                  <span>{plan.priceNote}</span>
                </p>
                <p>{plan.description}</p>
                <ul className="mt-4 grid list-none gap-2.5 p-0 [&_li]:flex [&_li]:items-start [&_li]:gap-2 [&_li]:text-xs [&_li]:leading-6 [&_li]:text-slate-600 [&_svg]:mt-0.5 [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-emerald-600">
                  {plan.features.map((feature) => (
                    <li key={feature}>
                      <Check aria-hidden="true" />
                      {feature}
                    </li>
                  ))}
                </ul>
                <div className="mt-auto pt-5">
                  <Link
                    className={`button ${plan.featured ? "button--primary" : "button--outline"} w-full`}
                    href={plan.href}
                  >
                    {plan.cta}
                  </Link>
                </div>
              </article>
            ))}
          </div>
          <p className="mt-7 text-center text-[11px] leading-6 text-muted-foreground">
            Placeholder pricing UI only. Final prices, currencies, taxes, billing
            terms and provider costs will be published after business approval.
          </p>
        </div>
      </section>

      <section className="py-14 md:py-20" aria-labelledby="pricing-faq-title">
        <div className="container">
          <SectionHeading
            align="center"
            description="Honest answers about what is real today and what is still planned."
            eyebrow="Pricing questions"
            id="pricing-faq-title"
            title="What you should know about pricing."
          />
          <div className="mx-auto mt-9 grid max-w-3xl gap-2.5">
            {publicFaqs.slice(0, 4).map((faq) => (
              <details className="rounded-xl border border-slate-200 bg-white [&_summary]:flex [&_summary]:cursor-pointer [&_summary]:list-none [&_summary]:items-center [&_summary]:justify-between [&_summary]:gap-3 [&_summary]:px-4 [&_summary]:py-3.5 [&_summary]:text-[13px] [&_summary]:font-semibold [&_summary]:text-slate-800 [&_p]:px-4 [&_p]:pb-4 [&_p]:text-xs [&_p]:leading-6 [&_p]:text-slate-500" key={faq.question}>
                <summary>{faq.question}</summary>
                <p>{faq.answer}</p>
              </details>
            ))}
          </div>
        </div>
      </section>
    </PublicPageShell>
  );
}
