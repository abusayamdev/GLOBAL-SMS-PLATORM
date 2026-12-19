// Reusable support actions (shadcn-style button links) used by the blocked
// account screen. Keeping these links separate lets us change the support
// email/contact destination in one place later.

import Link from "next/link";
import { ArrowLeft, Mail } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import {
  buildBlockedAccountMailto,
  getSupportEmail,
} from "@/lib/support-contact";

export function SupportContactActions() {
  const supportEmail = getSupportEmail();
  const mailtoHref = buildBlockedAccountMailto(supportEmail);

  return (
    <div className="grid gap-3">
      <div className="flex flex-col gap-2 sm:flex-row">
        <a
          className={buttonVariants({ className: "h-10 gap-2 px-4 text-xs sm:flex-1" })}
          href={mailtoHref}
        >
          <Mail aria-hidden="true" />
          Contact Support
        </a>
        <Link
          className={buttonVariants({
            className: "h-10 gap-2 px-4 text-xs sm:flex-1",
            variant: "outline",
          })}
          href="/"
        >
          <ArrowLeft aria-hidden="true" />
          Back to website
        </Link>
      </div>
      <p className="text-center text-[11px] leading-5 text-muted-foreground">
        Support email:{" "}
        <a
          className="font-semibold text-blue-600 underline-offset-2 hover:underline"
          href={mailtoHref}
        >
          {supportEmail}
        </a>
      </p>
    </div>
  );
}
