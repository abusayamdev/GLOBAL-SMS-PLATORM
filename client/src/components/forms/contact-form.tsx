"use client";

import { useRef, useState, type FormEvent } from "react";
import { LoaderCircle, Send } from "lucide-react";

type ContactErrors = {
  name?: string;
  email?: string;
  subject?: string;
  message?: string;
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function ContactForm() {
  const submittingRef = useRef(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState<ContactErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [previewNotice, setPreviewNotice] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submittingRef.current) return;
    setPreviewNotice("");
    const nextErrors: ContactErrors = {};
    if (!name.trim() || name.trim().length > 100) {
      nextErrors.name = "Enter your name (1 to 100 characters).";
    }
    if (!EMAIL_PATTERN.test(email.trim()) || email.trim().length > 254) {
      nextErrors.email = "Enter a valid email address.";
    }
    if (!subject.trim()) nextErrors.subject = "Enter a subject.";
    if (message.trim().length < 10) {
      nextErrors.message = "Enter a message of at least 10 characters.";
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    submittingRef.current = true;
    setIsSubmitting(true);
    try {
      // This is a UI-only preview. There is no contact backend integration yet.
      await new Promise((resolve) => setTimeout(resolve, 350));
      setPreviewNotice(
        "UI preview only: your message was not sent. The contact form is not connected to a backend or email provider yet."
      );
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  }

  return (
    <form className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm [&_input]:h-10 [&_input]:w-full [&_input]:rounded-lg [&_input]:border [&_input]:border-slate-200 [&_input]:bg-white [&_input]:px-3 [&_input]:text-xs [&_input]:text-slate-800 [&_input]:outline-none [&_input:focus]:border-blue-500 [&_textarea]:min-h-28 [&_textarea]:w-full [&_textarea]:rounded-lg [&_textarea]:border [&_textarea]:border-slate-200 [&_textarea]:bg-white [&_textarea]:px-3 [&_textarea]:py-2 [&_textarea]:text-xs [&_textarea]:text-slate-800 [&_textarea]:outline-none [&_textarea:focus]:border-blue-500 [&_label]:text-xs [&_label]:font-medium [&_label]:text-slate-700" noValidate onSubmit={handleSubmit}>
      {previewNotice && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-5 text-amber-800" role="status">
          {previewNotice}
        </div>
      )}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <label htmlFor="contact-name">Full name</label>
          <input
            aria-describedby={errors.name ? "contact-name-error" : undefined}
            aria-invalid={errors.name ? true : undefined}
            autoComplete="name"
            id="contact-name"
            onChange={(event) => setName(event.target.value)}
            placeholder="Your name"
            type="text"
            value={name}
          />
          {errors.name && (
            <p className="text-[11px] text-red-700" id="contact-name-error">{errors.name}</p>
          )}
        </div>
        <div className="grid gap-1.5">
          <label htmlFor="contact-email">Email address</label>
          <input
            aria-describedby={errors.email ? "contact-email-error" : undefined}
            aria-invalid={errors.email ? true : undefined}
            autoComplete="email"
            id="contact-email"
            onChange={(event) => setEmail(event.target.value)}
            placeholder="name@company.com"
            type="email"
            value={email}
          />
          {errors.email && (
            <p className="text-[11px] text-red-700" id="contact-email-error">{errors.email}</p>
          )}
        </div>
      </div>
      <div className="grid gap-1.5">
        <label htmlFor="contact-subject">Subject</label>
        <input
          aria-describedby={errors.subject ? "contact-subject-error" : undefined}
          aria-invalid={errors.subject ? true : undefined}
          id="contact-subject"
          onChange={(event) => setSubject(event.target.value)}
          placeholder="How can we help?"
          type="text"
          value={subject}
        />
        {errors.subject && (
          <p className="text-[11px] text-red-700" id="contact-subject-error">{errors.subject}</p>
        )}
      </div>
      <div className="grid gap-1.5">
        <label htmlFor="contact-message">Message</label>
        <textarea
          aria-describedby={errors.message ? "contact-message-error" : "contact-message-hint"}
          aria-invalid={errors.message ? true : undefined}
          id="contact-message"
          onChange={(event) => setMessage(event.target.value)}
          placeholder="Tell us what you would like to know about the platform."
          value={message}
        />
        {errors.message ? (
          <p className="text-[11px] text-red-700" id="contact-message-error">{errors.message}</p>
        ) : (
          <small className="text-[10px] text-muted-foreground" id="contact-message-hint">
            This form is a design preview; messages are not delivered.
          </small>
        )}
      </div>
      <div className="flex items-center justify-between gap-3">
        <p className="text-[10px] leading-5 text-muted-foreground">
          Preview form — no data is transmitted or stored.
        </p>
        <button className="button button--primary" disabled={isSubmitting} type="submit">
          {isSubmitting ? (
            <>
              <LoaderCircle aria-hidden="true" className="animate-spin" />
              Preparing preview
            </>
          ) : (
            <>
              <Send aria-hidden="true" size={15} />
              Send message
            </>
          )}
        </button>
      </div>
    </form>
  );
}
