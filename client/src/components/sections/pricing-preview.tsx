import Link from "next/link";
import { Check } from "lucide-react";
import { SectionHeading } from "@/components/ui/section-heading";
import { publicPlans } from "@/lib/public-content";

export function PricingPreview() {
  return (
    <section
      aria-labelledby="pricing-preview-title"
      className="py-14 md:py-20 border-t border-slate-100 bg-slate-50"
      id="pricing"
    >
      <div className="container">
        <SectionHeading
          align="center"
          description="Illustrative plan structure only. Final pricing, billing policies and subscription terms have not been approved yet."
          eyebrow="Pricing preview"
          id="pricing-preview-title"
          title="Plans designed to grow with your messaging operations."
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
        <p className="mt-6 text-center text-[11px] text-muted-foreground">
          Placeholder pricing UI only —{" "}
          <Link className="text-blue hover:underline" href="/pricing">
            see pricing details and notes
          </Link>
          .
        </p>
      </div>
    </section>
  );
}
