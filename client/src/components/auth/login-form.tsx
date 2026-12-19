"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Eye, EyeOff, LoaderCircle, ShieldCheck } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { AuthPageHeader } from "@/components/auth/auth-page-header";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authClient } from "@/lib/auth-client";
import { resolvePostLoginDestination } from "@/lib/auth-route-policy";
import { useAuthSession } from "@/lib/auth-session";
import { ROLE_LABELS } from "@/lib/dashboard-navigation";
import { dashboardPathForRole } from "@/lib/permissions";

export function LoginForm() {
  const router = useRouter();
  const {
    status: authStatus,
    session: authSession,
    refresh,
    signOut,
  } = useAuthSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState("");

  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get("error");
    let message = "";
    if (code === "access-denied") {
      message =
        "This account is not authorized to access that dashboard. Sign in with an account whose role has access.";
    } else if (code === "service-unavailable") {
      message =
        "We could not verify your session right now. Please try again shortly.";
    }
    if (!message) return;
    const timeout = window.setTimeout(() => setErrorMessage(message), 0);
    return () => window.clearTimeout(timeout);
  }, []);

  const displayedError =
    errorMessage ||
    (authStatus === "forbidden"
      ? "This account role is not supported or is not authorized to access the dashboard."
      : "");
  const signedInDashboardPath =
    authStatus === "authenticated" && authSession
      ? dashboardPathForRole(authSession.user.role)
      : null;
  const authenticated = Boolean(
    authStatus === "authenticated" && authSession && signedInDashboardPath
  );
  const displayName = authSession?.user.name || authSession?.user.email || "";

  async function handleSignOut() {
    setSigningOut(true);
    setSignOutError("");
    const result = await signOut();
    if (!result.ok) {
      setSignOutError(result.error);
      setSigningOut(false);
      return;
    }
    setSigningOut(false);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");

    if (!email.trim() || !password) {
      setErrorMessage("Enter your email address and password.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setErrorMessage("Enter a valid email address.");
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await authClient.signIn.email({
        email: email.trim(),
        password,
        rememberMe,
      });

      if (result.error) {
        if (result.error.status === 429) {
          setErrorMessage("Too many attempts. Please wait a moment and try again.");
        } else {
          setErrorMessage("Unable to sign in with those details.");
        }
        return;
      }

      // Resolve the role from the server-verified session, never from client
      // state, then return to the public website (where the navbar shows the
      // profile menu) unless a safe same-role protected return URL was
      // provided. A return URL can never grant access to another role's
      // dashboard.
      const sessionResult = await refresh();
      if (sessionResult.status === "authenticated") {
        const rawRedirect = new URLSearchParams(window.location.search).get(
          "redirect"
        );
        const path = resolvePostLoginDestination(
          sessionResult.session.user.role,
          rawRedirect
        );
        if (path) {
          if (path === "/") {
            try {
              window.sessionStorage.setItem("global-sms:home-scroll-top", "1");
            } catch {
              // Storage can be unavailable; the public page still loads.
            }
          }
          router.replace(path);
          return;
        }
        setErrorMessage("This account role is not supported.");
        return;
      }
      if (sessionResult.status === "forbidden") {
        setErrorMessage("This account is not authorized to access the dashboard.");
        return;
      }
      if (sessionResult.status === "unauthenticated") {
        setErrorMessage(
          "Sign-in succeeded, but no active session was created. Verify your email or try again."
        );
        return;
      }
      setErrorMessage("Unable to verify your session. Please try again.");
    } catch {
      setErrorMessage("Sign-in is temporarily unavailable. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="auth-page">
      <AuthPageHeader linkHref="/" linkLabel="Back to website" />

      <main className="auth-page__main container">
        <section aria-labelledby="auth-intro-title" className="auth-page__intro">
          <p className="auth-page__eyebrow">
            <ShieldCheck aria-hidden="true" size={16} />
            Secure platform access
          </p>
          <h1 id="auth-intro-title">A secure workspace for global messaging.</h1>
          <p className="auth-page__intro-description">
            Sign in with your account to continue to the platform. Your workspace
            is determined by the role assigned on the server.
          </p>
          <div className="auth-page__assurance">
            <span className="auth-page__assurance-icon">
              <ShieldCheck aria-hidden="true" size={18} />
            </span>
            <span>
              <strong>Protected sign-in</strong>
              <span>Sessions are verified by the platform API.</span>
            </span>
          </div>
        </section>

        <Card className="auth-card">
          <CardHeader className="auth-card__header">
            <p className="auth-card__overline">
              {authenticated ? "Account active" : "Account sign in"}
            </p>
            <CardTitle className="auth-card__title">
              {authenticated ? "You are already signed in" : "Welcome back"}
            </CardTitle>
            <CardDescription>
              {authenticated
                ? "Your session is active. Open your dashboard or return to the public website."
                : "Enter your email and password to sign in to your workspace."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {authStatus === "loading" ? (
              <div aria-busy="true" className="grid gap-4">
                <p
                  className="flex items-center gap-2 text-xs text-muted-foreground"
                  role="status"
                >
                  <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
                  Checking your session…
                </p>
                {[100, 72, 55].map((width) => (
                  <span
                    aria-hidden="true"
                    className="block h-9 animate-pulse rounded-lg bg-slate-100"
                    key={width}
                    style={{ width: `${width}%` }}
                  />
                ))}
              </div>
            ) : authenticated && authSession && signedInDashboardPath ? (
              <div className="grid gap-4">
                {signOutError && (
                  <Alert className="auth-form__alert" variant="destructive">
                    <AlertDescription>{signOutError}</AlertDescription>
                  </Alert>
                )}
                <div
                  className="flex items-start gap-3 rounded-xl border border-blue-100 bg-blue-50/70 p-4 text-blue-950"
                  role="status"
                >
                  <ShieldCheck
                    aria-hidden="true"
                    className="mt-0.5 size-5 shrink-0 text-blue-700"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">
                      Signed in as {displayName}
                    </p>
                    <p className="mt-1 truncate text-sm leading-6 text-blue-900/80">
                      {authSession.user.email} · {ROLE_LABELS[authSession.user.role]}
                    </p>
                  </div>
                </div>
                <Link
                  className={buttonVariants({ className: "w-full" })}
                  href={signedInDashboardPath}
                >
                  Open your dashboard
                </Link>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <Link
                    className={buttonVariants({ variant: "outline", className: "w-full" })}
                    href="/"
                  >
                    Back to public website
                  </Link>
                  <Button
                    className="w-full"
                    disabled={signingOut}
                    onClick={() => void handleSignOut()}
                    type="button"
                    variant="outline"
                  >
                    {signingOut ? "Signing out…" : "Sign out"}
                  </Button>
                </div>
              </div>
            ) : (
              <form className="auth-form" noValidate onSubmit={handleSubmit}>
                {displayedError && (
                  <Alert className="auth-form__alert" variant="destructive">
                    <AlertDescription>{displayedError}</AlertDescription>
                  </Alert>
                )}

                <div className="auth-form__field">
                  <Label htmlFor="email">Email address</Label>
                  <Input
                    autoComplete="username"
                    className="auth-form__input"
                    id="email"
                    name="email"
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="name@company.com"
                    type="email"
                    value={email}
                  />
                </div>

                <div className="auth-form__field">
                  <div className="auth-form__label-row">
                    <Label htmlFor="password">Password</Label>
                  </div>
                  <div className="auth-form__password">
                    <Input
                      autoComplete="current-password"
                      className="auth-form__input auth-form__password-input"
                      id="password"
                      name="password"
                      onChange={(event) => setPassword(event.target.value)}
                      type={showPassword ? "text" : "password"}
                      value={password}
                    />
                    <Button
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      aria-pressed={showPassword}
                      className="auth-form__visibility"
                      onClick={() => setShowPassword((visible) => !visible)}
                      size="icon"
                      type="button"
                      variant="ghost"
                    >
                      {showPassword ? (
                        <EyeOff aria-hidden="true" />
                      ) : (
                        <Eye aria-hidden="true" />
                      )}
                    </Button>
                  </div>
                </div>

                <div className="auth-form__options">
                  <div className="auth-form__remember">
                    <Checkbox
                      checked={rememberMe}
                      id="remember-me"
                      onCheckedChange={(checked) => setRememberMe(checked === true)}
                    />
                    <Label htmlFor="remember-me">Remember me</Label>
                  </div>
                  <span className="auth-form__recovery">
                    Password recovery is not available yet.
                  </span>
                </div>

                <Button
                  className="auth-form__submit"
                  disabled={isSubmitting}
                  type="submit"
                >
                  {isSubmitting ? (
                    <>
                      <LoaderCircle aria-hidden="true" className="animate-spin" />
                      Signing in
                    </>
                  ) : (
                    "Sign in"
                  )}
                </Button>
                <p className="auth-form__privacy">
                  New to the platform? <Link href="/signup">Create an account</Link>
                </p>
              </form>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
