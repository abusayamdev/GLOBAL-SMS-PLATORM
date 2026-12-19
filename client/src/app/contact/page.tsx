import type { Metadata } from "next";
import { Mail, MapPin, MessageSquare, ShieldCheck } from "lucide-react";
import { ContactForm } from "@/components/forms/contact-form";
import {
  PublicPageHero,
  PublicPageShell,
} from "@/components/layout/public-page-shell";
import { SectionHeading } from "@/components/ui/section-heading";

export const metadata: Metadata = {
  title: "Contact | Global SMS",
  description:
    "Contact the Global SMS Management Platform team. This page is a UI preview; the contact form does not send messages yet.",
};

export default function ContactPage() {
  return (
    <PublicPageShell>
      <PublicPageHero
        eyebrow="Contact"
        lead="Have a question about the platform, onboarding or future commercial plans? Use the form preview below or review the information panel."
        title="Let's talk about your messaging needs."
      />

      <section className="py-14 md:py-20 border-t border-slate-100 bg-slate-50" aria-labelledby="contact-form-title">
        <div className="container grid grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-12">
          <div>
            <SectionHeading
              description="Our contact workflow is being prepared. The form below demonstrates the intended experience, validation and feedback states."
              eyebrow="Get in touch"
              id="contact-form-title"
              title="Send us a message."
            />
            <div className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-2" style={{ marginTop: 24 }}>
              <article className="flex h-full flex-col gap-2.5 rounded-2xl border border-slate-200 bg-white p-5 [&_h3]:mt-1.5 [&_h3]:text-base [&_h3]:font-semibold [&_h3]:tracking-tight [&_h3]:text-slate-900 [&_p]:text-xs [&_p]:leading-6 [&_p]:text-slate-500">
                <span className="inline-flex size-10 items-center justify-center rounded-xl border border-blue-100 bg-blue-50 text-blue-600 [&_svg]:size-5" aria-hidden="true">
                  <Mail />
                </span>
                <h3>Email support</h3>
                <p>
                  A support email address will be published before public launch.
                  No support inbox is configured in this preview.
                </p>
              </article>
              <article className="flex h-full flex-col gap-2.5 rounded-2xl border border-slate-200 bg-white p-5 [&_h3]:mt-1.5 [&_h3]:text-base [&_h3]:font-semibold [&_h3]:tracking-tight [&_h3]:text-slate-900 [&_p]:text-xs [&_p]:leading-6 [&_p]:text-slate-500">
                <span className="inline-flex size-10 items-center justify-center rounded-xl border border-blue-100 bg-blue-50 text-blue-600 [&_svg]:size-5" aria-hidden="true">
                  <MessageSquare />
                </span>
                <h3>Prefer the platform?</h3>
                <p>
                  Create a User account to explore the public registration
                  experience while the dashboard features are being completed.
                </p>
              </article>
            </div>
            <div className="mt-5 rounded-xl border border-blue-100 bg-blue-50/60 p-4">
              <div className="flex items-start gap-3 text-sm text-blue-950">
                <ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-blue-700" />
                <p className="text-xs leading-6 text-blue-900/80">
                  <strong>Preview limitation:</strong> this contact form is a UI
                  preview. It performs no network request, does not store your
                  message, and cannot claim that a message was delivered.
                </p>
              </div>
            </div>
          </div>
          <ContactForm />
        </div>
      </section>

      <section className="py-14 md:py-20 py-10 md:py-14" aria-label="Office information placeholder">
        <div className="container mt-10 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <article className="flex h-full flex-col gap-2.5 rounded-2xl border border-slate-200 bg-white p-5 [&_h3]:mt-1.5 [&_h3]:text-base [&_h3]:font-semibold [&_h3]:tracking-tight [&_h3]:text-slate-900 [&_p]:text-xs [&_p]:leading-6 [&_p]:text-slate-500">
            <span className="inline-flex size-10 items-center justify-center rounded-xl border border-blue-100 bg-blue-50 text-blue-600 [&_svg]:size-5" aria-hidden="true">
              <MapPin />
            </span>
            <h3>Company information</h3>
            <p>
              Registered business address, company details and legal contact
              information will be added before public launch.
            </p>
          </article>
          <article className="flex h-full flex-col gap-2.5 rounded-2xl border border-slate-200 bg-white p-5 [&_h3]:mt-1.5 [&_h3]:text-base [&_h3]:font-semibold [&_h3]:tracking-tight [&_h3]:text-slate-900 [&_p]:text-xs [&_p]:leading-6 [&_p]:text-slate-500">
            <span className="inline-flex size-10 items-center justify-center rounded-xl border border-blue-100 bg-blue-50 text-blue-600 [&_svg]:size-5" aria-hidden="true">
              <Mail />
            </span>
            <h3>Response times</h3>
            <p>
              Support hours and response-time targets will be published together
              with the support contact details.
            </p>
          </article>
          <article className="flex h-full flex-col gap-2.5 rounded-2xl border border-slate-200 bg-white p-5 [&_h3]:mt-1.5 [&_h3]:text-base [&_h3]:font-semibold [&_h3]:tracking-tight [&_h3]:text-slate-900 [&_p]:text-xs [&_p]:leading-6 [&_p]:text-slate-500">
            <span className="inline-flex size-10 items-center justify-center rounded-xl border border-blue-100 bg-blue-50 text-blue-600 [&_svg]:size-5" aria-hidden="true">
              <MessageSquare />
            </span>
            <h3>Sales conversations</h3>
            <p>
              Commercial terms, including final pricing and onboarding, will be
              discussed directly once sales channels are configured.
            </p>
          </article>
        </div>
      </section>
    </PublicPageShell>
  );
}
