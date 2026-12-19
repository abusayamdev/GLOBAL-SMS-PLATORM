"use client";

// Internal retry view served when Next proxy cannot verify the session because
// the API/database is briefly unavailable. The proxy keeps the requested
// dashboard URL and rewrites here, so this view retries the server session and
// returns to the same role-safe dashboard route instead of dropping the user on
// the public home page. Kept separate from the blocked-account page because the
// session is not invalid and no support contact is needed.

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { RefreshCw, ShieldAlert } from "lucide-react";
import { AuthPageHeader } from "@/components/auth/auth-page-header";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ACCOUNT_BLOCKED_PATH } from "@/lib/auth-errors";
import {
  loginRedirectPath,
  resolvePostLoginDestination,
} from "@/lib/auth-route-policy";
import { useAuthSession } from "@/lib/auth-session";

const RETRY_MESSAGE =
  "We could not verify your session right now. Please try again shortly.";
const AUTO_RETRY_DELAY_MS = 1_500;

// The proxy rewrites to this view without changing the browser URL, so the
// original dashboard pathname + search remain available on window.location for
// validating and restoring the user's own route after rechecking the session.
function currentTarget(): string {
  return `${window.location.pathname}${window.location.search}`;
}

export function SessionUnavailableView() {
  const { refresh } = useAuthSession();
  const [checking, setChecking] = useState(false);
  const [errorMessage, setErrorMessage] = useState(RETRY_MESSAGE);
  const navigatingRef = useRef(false);
  const mountedRef = useRef(true);

  const navigate = useCallback((destination: string) => {
    navigatingRef.current = true;
    // A hard navigation guarantees the Next proxy re-runs the session check
    // before rendering the dashboard, especially when the browser URL already
    // equals the recovered route after an internal rewrite.
    window.location.replace(destination);
  }, []);

  const checkSession = useCallback(
    async (silent = false) => {
      if (navigatingRef.current) return;
      if (!silent) {
        setChecking(true);
        setErrorMessage("");
      }
      try {
        const result = await refresh();
        if (navigatingRef.current || !mountedRef.current) return;
        if (result.status === "authenticated") {
          const destination =
            resolvePostLoginDestination(
              result.session.user.role,
              currentTarget()
            ) ?? "/";
          navigate(destination);
          return;
        }
        if (result.status === "blocked") {
          navigate(ACCOUNT_BLOCKED_PATH);
          return;
        }
        if (result.status === "unauthenticated") {
          const target = currentTarget();
          navigate(
            target.startsWith("/") ? loginRedirectPath(target) : "/login"
          );
          return;
        }
        if (result.status === "forbidden") {
          navigate("/login?error=access-denied");
          return;
        }
        if (!silent) {
          setChecking(false);
          setErrorMessage(RETRY_MESSAGE);
        }
      } catch {
        if (!silent && mountedRef.current) {
          setChecking(false);
          setErrorMessage(RETRY_MESSAGE);
        }
      }
    },
    [navigate, refresh]
  );

  useEffect(() => {
    mountedRef.current = true;
    // Keep the error visible immediately, then make one quiet automatic retry
    // in case the connection already recovered. The user can also press Retry.
    const timer = window.setTimeout(() => {
      if (mountedRef.current) void checkSession(true);
    }, AUTO_RETRY_DELAY_MS);
    return () => {
      mountedRef.current = false;
      window.clearTimeout(timer);
    };
  }, [checkSession]);

  return (
    <div className="auth-page">
      <AuthPageHeader linkHref="/" linkLabel="Back to website" />
      <main className="container flex flex-1 items-center justify-center py-10">
        <section
          aria-labelledby="session-unavailable-title"
          className="grid w-full justify-items-center gap-4"
        >
          <Card className="w-full max-w-xl border-amber-200/80 shadow-sm">
            <CardHeader className="items-start gap-3">
              <div className="flex items-center justify-between gap-3">
                <span
                  aria-hidden="true"
                  className="inline-flex size-11 items-center justify-center rounded-xl bg-amber-50 text-amber-600"
                >
                  <ShieldAlert className="size-5" />
                </span>
                <Badge variant="warning">Temporary connection issue</Badge>
              </div>
              <div className="grid gap-1.5">
                <CardTitle
                  className="text-xl text-slate-900"
                  id="session-unavailable-title"
                >
                  We could not verify your session right now
                </CardTitle>
                <CardDescription className="text-sm leading-6 text-slate-600">
                  The platform could not reach the authentication service. Your
                  session was not signed out, and you will return to your
                  dashboard page after a successful check.
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent className="grid gap-4">
              {errorMessage && (
                <Alert variant="destructive">
                  <AlertDescription>{errorMessage}</AlertDescription>
                </Alert>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  className="h-9 px-3.5 text-xs"
                  disabled={checking}
                  onClick={() => void checkSession(false)}
                  type="button"
                >
                  <RefreshCw
                    aria-hidden="true"
                    className={checking ? "animate-spin" : undefined}
                  />
                  {checking ? "Checking session…" : "Try again"}
                </Button>
                <Button
                  className="h-9 px-3.5 text-xs"
                  nativeButton={false}
                  render={<Link href="/" />}
                  variant="outline"
                >
                  Back to website
                </Button>
              </div>
              <p className="text-[11px] leading-5 text-slate-500">
                If this continues, check your internet connection and try again
                shortly. Never share your password or session details.
              </p>
            </CardContent>
          </Card>
        </section>
      </main>
    </div>
  );
}
