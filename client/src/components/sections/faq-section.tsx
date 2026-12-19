import { SectionHeading } from "@/components/ui/section-heading";
import { publicFaqs } from "@/lib/public-content";

export function FaqSection() {
  return (
    <section
      aria-labelledby="faq-title"
      className="py-14 md:py-20"
      id="faq"
    >
      <div className="container">
        <SectionHeading
          align="center"
          description="Straight answers about the platform's current design-phase status, registration and security model."
          eyebrow="Frequently asked questions"
          id="faq-title"
          title="Questions, answered clearly."
        />
        <div className="mx-auto mt-9 grid max-w-3xl gap-2.5">
          {publicFaqs.map((faq) => (
            <details className="rounded-xl border border-slate-200 bg-white [&_summary]:flex [&_summary]:cursor-pointer [&_summary]:list-none [&_summary]:items-center [&_summary]:justify-between [&_summary]:gap-3 [&_summary]:px-4 [&_summary]:py-3.5 [&_summary]:text-[13px] [&_summary]:font-semibold [&_summary]:text-slate-800 [&_p]:px-4 [&_p]:pb-4 [&_p]:text-xs [&_p]:leading-6 [&_p]:text-slate-500" key={faq.question}>
              <summary>{faq.question}</summary>
              <p>{faq.answer}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
