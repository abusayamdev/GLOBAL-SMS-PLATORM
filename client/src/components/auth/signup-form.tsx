"use client";

import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { Eye, EyeOff, LoaderCircle, ShieldCheck, UserPlus } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { AuthPageHeader } from "@/components/auth/auth-page-header";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authClient } from "@/lib/auth-client";
import { useAuthSession } from "@/lib/auth-session";
import { ROLE_LABELS } from "@/lib/dashboard-navigation";
import { dashboardPathForRole } from "@/lib/permissions";
import {
  hasRegistrationErrors,
  validateRegistrationForm,
  type RegistrationFieldErrors,
} from "@/lib/registration-validation";

type RegistrationState = "form" | "done";

export function SignupForm() {
  const {
    status: authStatus,
    session: authSession,
    refresh,
  } = useAuthSession();
  const submittingRef = useRef(false);
  const [state, setState] = useState<RegistrationState>("form");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<RegistrationFieldErrors>({});
  const [errorMessage, setErrorMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [registeredEmail, setRegisteredEmail] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // Guard against double-submit (state updates are async).
    if (submittingRef.current) return;
    setErrorMessage("");

    const errors = validateRegistrationForm({
      name,
      email,
      password,
      confirmPassword,
    });
    setFieldErrors(errors);
    if (hasRegistrationErrors(errors)) return;

    submittingRef.current = true;
    setIsSubmitting(true);
    const normalizedEmail = email.trim().toLowerCase();
    try {
      const result = await authClient.signUp.email({
        name: name.trim(),
        email: normalizedEmail,
        password,
      });

      if (result.error) {
        const code = result.error.code ?? "";
        const status = result.error.status;
        if (
          code === "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL" ||
          code === "USER_ALREADY_EXISTS" ||
          status === 422
        ) {
          setErrorMessage(
            "An account with this email already exists. Try signing in instead."
          );
        } else if (code === "ROLE_NOT_ALLOWED") {
          setErrorMessage("Registration cannot assign account roles.");
        } else if (code === "PASSWORD_TOO_SHORT" || code === "PASSWORD_TOO_LONG") {
          setErrorMessage("Password must be 8 to 128 characters.");
        } else if (code === "INVALID_EMAIL") {
          setErrorMessage("Enter a valid email address.");
        } else if (status === 429) {
          setErrorMessage("Too many attempts. Please wait a moment and try again.");
        } else {
          setErrorMessage("Unable to create your account. Please try again.");
        }
        return;
      }

      // Keep the shared auth state in sync when Better Auth auto-signs-in
      // (no email provider configured); otherwise the session stays absent
      // until the account is verified and explicitly signed in.
      await refresh();
      setPassword("");
      setConfirmPassword("");
      setRegisteredEmail(normalizedEmail);
      setState("done");
    } catch {
      setErrorMessage("Unable to create your account. Please try again.");
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  }

  const signedInDashboardPath =
    authStatus === "authenticated" && authSession
      ? dashboardPathForRole(authSession.user.role)
      : null;

  return (
    <div className="auth-page">
      <AuthPageHeader linkHref="/login" linkLabel="Sign in" />

      <main className="auth-page__main container">
        <section aria-labelledby="signup-intro-title" className="auth-page__intro">
          <p className="auth-page__eyebrow">
            <ShieldCheck aria-hidden="true" size={16} />
            Self-service registration
          </p>
          <h1 id="signup-intro-title">Create your Global SMS account.</h1>
          <p className="auth-page__intro-description">
            Register with your name, email, and a secure password to start
            managing your own SMS operations.
          </p>
          <div className="auth-page__assurance">
            <span className="auth-page__assurance-icon">
              <ShieldCheck aria-hidden="true" size={18} />
            </span>
            <span>
              <strong>Safe account creation</strong>
              <span>Passwords are hashed and sessions are verified by the platform API.</span>
            </span>
          </div>
        </section>

        <Card className="auth-card">
          <CardHeader className="auth-card__header">
            <p className="auth-card__overline">Account access</p>
            <CardTitle className="auth-card__title">Create your account</CardTitle>
            <CardDescription>
              Enter your details to register a new account.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {state === "done" ? (
              <div className="grid gap-5">
                <div
                  role="status"
                  className="flex items-start gap-3 rounded-xl border border-blue-100 bg-blue-50/70 p-4 text-blue-950"
                >
                  <UserPlus
                    aria-hidden="true"
                    className="mt-0.5 size-5 shrink-0 text-blue-700"
                  />
                  <div>
                    <p className="text-sm font-semibold">Account created</p>
                    {signedInDashboardPath && authSession ? (
                      <p className="mt-1 text-sm leading-6 text-blue-900/80">
                        Your account was created for {registeredEmail}. You are
                        signed in as a{" "}
                        {ROLE_LABELS[authSession.user.role]}.
                      </p>
                    ) : (
                      <p className="mt-1 text-sm leading-6 text-blue-900/80">
                        Your account was created for {registeredEmail}. You can
                        now sign in with your email address and password.
                      </p>
                    )}
                  </div>
                </div>
                {signedInDashboardPath ? (
                  <Link
                    className={buttonVariants({ className: "w-full" })}
                    href={signedInDashboardPath}
                  >
                    Go to your dashboard
                  </Link>
                ) : (
                  <Link className={buttonVariants({ className: "w-full" })} href="/login">
                    Continue to sign in
                  </Link>
                )}
              </div>
            ) : (
              <form className="auth-form" noValidate onSubmit={handleSubmit}>
                {errorMessage && (
                  <Alert className="auth-form__alert" variant="destructive">
                    <AlertDescription>{errorMessage}</AlertDescription>
                  </Alert>
                )}

                <div className="auth-form__field">
                  <Label htmlFor="signup-name">Name</Label>
                  <Input
                    aria-describedby={fieldErrors.name ? "signup-name-error" : undefined}
                    aria-invalid={fieldErrors.name ? true : undefined}
                    autoComplete="name"
                    autoFocus
                    className="auth-form__input"
                    id="signup-name"
                    name="name"
                    onChange={(event) => setName(event.target.value)}
                    type="text"
                    value={name}
                  />
                  {fieldErrors.name && (
                    <p id="signup-name-error" className="text-xs text-destructive">
                      {fieldErrors.name}
                    </p>
                  )}
                </div>

                <div className="auth-form__field">
                  <Label htmlFor="signup-email">Email address</Label>
                  <Input
                    aria-describedby={fieldErrors.email ? "signup-email-error" : undefined}
                    aria-invalid={fieldErrors.email ? true : undefined}
                    autoComplete="email"
                    className="auth-form__input"
                    id="signup-email"
                    name="email"
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="name@company.com"
                    type="email"
                    value={email}
                  />
                  {fieldErrors.email && (
                    <p id="signup-email-error" className="text-xs text-destructive">
                      {fieldErrors.email}
                    </p>
                  )}
                </div>

                <div className="auth-form__field">
                  <Label htmlFor="signup-password">Password</Label>
                  <div className="auth-form__password">
                    <Input
                      aria-describedby="signup-password-requirements"
                      aria-invalid={fieldErrors.password ? true : undefined}
                      autoComplete="new-password"
                      className="auth-form__input auth-form__password-input"
                      id="signup-password"
                      name="password"
                      onChange={(event) => setPassword(event.target.value)}
                      type={showPassword ? "text" : "password"}
                      value={password}
                    />
                    <Button
                      aria-label={showPassword ? "Hide passwords" : "Show passwords"}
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
                  <p id="signup-password-requirements" className="text-xs text-muted-foreground">
                    Use 8 to 128 characters.
                  </p>
                  {fieldErrors.password && (
                    <p className="text-xs text-destructive">{fieldErrors.password}</p>
                  )}
                </div>

                <div className="auth-form__field">
                  <Label htmlFor="signup-confirm-password">Confirm password</Label>
                  <Input
                    aria-describedby={
                      fieldErrors.confirmPassword
                        ? "signup-confirm-password-error"
                        : undefined
                    }
                    aria-invalid={fieldErrors.confirmPassword ? true : undefined}
                    autoComplete="new-password"
                    className="auth-form__input"
                    id="signup-confirm-password"
                    name="confirmPassword"
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    type={showPassword ? "text" : "password"}
                    value={confirmPassword}
                  />
                  {fieldErrors.confirmPassword && (
                    <p
                      id="signup-confirm-password-error"
                      className="text-xs text-destructive"
                    >
                      {fieldErrors.confirmPassword}
                    </p>
                  )}
                </div>

                <Button
                  className="auth-form__submit"
                  disabled={isSubmitting}
                  type="submit"
                >
                  {isSubmitting ? (
                    <>
                      <LoaderCircle aria-hidden="true" className="animate-spin" />
                      Creating account
                    </>
                  ) : (
                    "Register"
                  )}
                </Button>
                <p className="auth-form__privacy">
                  Already have an account? <Link href="/login">Sign in</Link>
                </p>
              </form>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
