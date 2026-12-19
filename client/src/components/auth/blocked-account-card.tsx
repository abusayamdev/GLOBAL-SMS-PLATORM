// shadcn-style blocked-account card. This component owns only the visual
// message and embeds SupportContactActions; the page route/layout is kept in
// separate files so copy or support behavior can be updated independently.

import { ShieldAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { SupportContactActions } from "@/components/auth/support-contact-actions";

export function BlockedAccountCard() {
  return (
    <Card
      className="w-full max-w-xl border-red-200/80 shadow-sm"
      role="alert"
    >
      <CardHeader className="items-start gap-3">
        <div className="flex items-center justify-between gap-3">
          <span
            aria-hidden="true"
            className="inline-flex size-11 items-center justify-center rounded-xl bg-red-50 text-red-600"
          >
            <ShieldAlert className="size-5" />
          </span>
          <Badge variant="danger">Account restricted</Badge>
        </div>
        <div className="grid gap-1.5">
          <CardTitle
            className="text-xl text-slate-900"
            id="account-blocked-title"
          >
            Your account has been blocked
          </CardTitle>
          <CardDescription className="text-sm leading-6 text-slate-600">
            A platform administrator has blocked this account. Sign-in and
            dashboard access are disabled for your protection.
          </CardDescription>
        </div>
      </CardHeader>
      <CardContent className="grid gap-4">
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs leading-6 text-slate-600">
          <p className="font-semibold text-slate-800">
            Need help or think this was a mistake?
          </p>
          <p className="mt-1">
            Contact support and include your registered email address. Never
            share your password, verification links, or session details in a
            support message.
          </p>
        </div>
        <SupportContactActions />
      </CardContent>
    </Card>
  );
}
