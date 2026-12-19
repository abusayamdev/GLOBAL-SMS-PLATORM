"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { Eye, EyeOff, LoaderCircle, MailCheck, ShieldCheck } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Brand } from "@/components/ui/brand";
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

type PanelKind =
  | "loading"
  | "missing"
  | "invalid"
  | "expired"
  | "revoked"
  | "already_used"
  | "recovery_required"
  | "in_progress"
  | "unavailable"
  | "form"
  | "done";

const PANEL_COPY: Partial<Record<PanelKind, { title: string; message: string }>> = {
  missing: {
    title: "No invitation found",
    message:
      "Open the invitation link from your Super Admin to create your account. This page cannot create an account without an invitation.",
  },
  invalid: {
    title: "Invitation is invalid",
    message:
      "This invitation link is not valid. Ask a Super Admin to send you a new invitation.",
  },
  expired: {
    title: "Invitation expired",
    message:
      "This invitation has expired. Ask a Super Admin to send you a new invitation.",
  },
  revoked: {
    title: "Invitation revoked",
    message:
      "This invitation is no longer valid. Contact a Super Admin if you believe this is a mistake.",
  },
  already_used: {
    title: "Invitation already used",
    message:
      "This invitation has already been used to create an account. Sign in with your account instead.",
  },
  recovery_required: {
    title: "Account setup needs attention",
    message:
      "We could not finish setting up this account. Please contact a Super Admin for help; do not submit this form again.",
  },
  in_progress: {
    title: "Invitation in use",
    message:
      "This invitation is already being used. If you just submitted the form, check your invitation again in a moment.",
  },
  unavailable: {
    title: "Invitation check unavailable",
    message:
      "We could not check your invitation right now. Please try again in a moment.",
  },
};

type ApiPayload = {
  data?: {
    valid?: boolean;
    status?: string;
    email?: string | null;
    verification_pending?: boolean;
    emailVerified?: boolean;
  };
  error?: { code?: string; message?: string };
};

export function SignupForm() {
  const tokenRef = useRef<string | null>(null);
  const idempotencyKeyRef = useRef<string | null>(null);
  const [panel, setPanel] = useState<PanelKind>("loading");
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [hasToken, setHasToken] = useState(false);

  async function validateInvitation(token: string) {
    setPanel("loading");
    try {
      const response = await fetch("/api/v1/invitations/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        cache: "no-store",
        body: JSON.stringify({ token }),
      });
      const payload = (await response.json().catch(() => null)) as ApiPayload | null;
      if (!response.ok || !payload?.data) {
        setPanel("unavailable");
        return;
      }
      if (payload.data.valid && payload.data.status === "pending") {
        setEmail(payload.data.email ?? "");
        setPanel("form");
        return;
      }
      switch (payload.data.status) {
        case "expired":
          setPanel("expired");
          break;
        case "revoked":
          setPanel("revoked");
          break;
        case "consumed":
          setPanel("already_used");
          break;
        case "recovery_required":
          setPanel("recovery_required");
          break;
        case "redeeming":
          setPanel("in_progress");
          break;
        default:
          setPanel("invalid");
      }
    } catch {
      setPanel("unavailable");
    }
  }

  useEffect(() => {
    if (tokenRef.current) {
      void validateInvitation(tokenRef.current);
      return;
    }
    const hash = window.location.hash;
    const token = hash.startsWith("#token=")
      ? decodeURIComponent(hash.slice("#token=".length))
      : null;
    // Remove the token from the visible URL immediately. It is kept only in
    // transient page memory and is never stored or sent with the page load.
    if (hash) {
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
    }
    if (!token) {
      setPanel("missing");
      return;
    }
    tokenRef.current = token;
    setHasToken(true);
    void validateInvitation(token);
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    const token = tokenRef.current;
    if (!token) {
      setPanel("missing");
      return;
    }
    if (!name.trim()) {
      setErrorMessage("Enter your name.");
      return;
    }
    if (password.length < 8 || password.length > 128) {
      setErrorMessage("Password must be 8 to 128 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setErrorMessage("Passwords do not match.");
      return;
    }

    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current = crypto.randomUUID();
    }
    setIsSubmitting(true);
    try {
      const response = await fetch("/api/v1/invitations/redeem", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencyKeyRef.current,
        },
        credentials: "include",
        cache: "no-store",
        body: JSON.stringify({ token, name: name.trim(), password }),
      });
      const payload = (await response.json().catch(() => null)) as ApiPayload | null;

      if (response.ok) {
        setPassword("");
        setConfirmPassword("");
        tokenRef.current = null;
        setHasToken(false);
        idempotencyKeyRef.current = null;
        setPanel("done");
        return;
      }

      const code = payload?.error?.code;
      if (code === "INVITATION_EXPIRED") {
        setPanel("expired");
      } else if (code === "INVITATION_REVOKED") {
        setPanel("revoked");
      } else if (code === "INVITATION_ALREADY_USED") {
        setPanel("already_used");
      } else if (code === "RECOVERY_REQUIRED" || code === "INVITATION_IN_PROGRESS") {
        setPanel(code === "RECOVERY_REQUIRED" ? "recovery_required" : "in_progress");
      } else if (code === "INVITATION_NOT_FOUND") {
        setPanel("invalid");
      } else if (response.status === 429) {
        setErrorMessage("Too many attempts. Please wait a moment and try again.");
      } else if (code === "EMAIL_ALREADY_REGISTERED") {
        setErrorMessage("An account already exists for the invited email address. Sign in instead.");
      } else if (
        code === "INVALID_NAME" ||
        code === "INVALID_PASSWORD" ||
        code === "INVALID_IDEMPOTENCY_KEY"
      ) {
        setErrorMessage(payload?.error?.message ?? "Check the form and try again.");
      } else {
        setErrorMessage("Account setup is temporarily unavailable. Please try again.");
      }
    } catch {
      setErrorMessage("Account setup is temporarily unavailable. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  const panelCopy = PANEL_COPY[panel];
  const showRetry =
    (panel === "in_progress" || panel === "unavailable") && hasToken;

  return (
    <div className="auth-page">
      <header className="auth-page__header container">
        <Brand href="/" />
        <Link className="auth-page__back-link" href="/login">
          Sign in
        </Link>
      </header>

      <main className="auth-page__main container">
        <section aria-labelledby="signup-intro-title" className="auth-page__intro">
          <p className="auth-page__eyebrow">
            <ShieldCheck aria-hidden="true" size={16} />
            Invitation-only access
          </p>
          <h1 id="signup-intro-title">You&apos;ve been invited.</h1>
          <p className="auth-page__intro-description">
            Create your account with the email address your Super Admin
            invited. Public self-registration is disabled.
          </p>
          <div className="auth-page__assurance">
            <span className="auth-page__assurance-icon">
              <ShieldCheck aria-hidden="true" size={18} />
            </span>
            <span>
              <strong>Protected account setup</strong>
              <span>Your invitation is checked before any account is created.</span>
            </span>
          </div>
        </section>

        <Card className="auth-card">
          <CardHeader className="auth-card__header">
            <p className="auth-card__overline">Account access</p>
            <CardTitle className="auth-card__title">Create your account</CardTitle>
            <CardDescription>
              Set your name and password for the invited email address.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {panel === "loading" && (
              <p role="status" className="flex items-center gap-2 text-sm">
                <LoaderCircle aria-hidden="true" className="animate-spin" />
                Checking your invitation…
              </p>
            )}

            {panelCopy && (
              <div className="grid gap-5">
                <div
                  role="status"
                  className="flex items-start gap-3 rounded-xl border border-blue-100 bg-blue-50/70 p-4 text-blue-950"
                >
                  <MailCheck
                    aria-hidden="true"
                    className="mt-0.5 size-5 shrink-0 text-blue-700"
                  />
                  <div>
                    <p className="text-sm font-semibold">{panelCopy.title}</p>
                    <p className="mt-1 text-sm leading-6 text-blue-900/80">
                      {panelCopy.message}
                    </p>
                  </div>
                </div>
                {showRetry ? (
                  <Button
                    className="w-full"
                    onClick={() => tokenRef.current && void validateInvitation(tokenRef.current)}
                    type="button"
                    variant="outline"
                  >
                    Check invitation again
                  </Button>
                ) : null}
                <Link className={buttonVariants({ className: "w-full" })} href="/login">
                  Return to sign in
                </Link>
              </div>
            )}

            {panel === "done" && (
              <div className="grid gap-5">
                <div
                  role="status"
                  className="flex items-start gap-3 rounded-xl border border-blue-100 bg-blue-50/70 p-4 text-blue-950"
                >
                  <MailCheck
                    aria-hidden="true"
                    className="mt-0.5 size-5 shrink-0 text-blue-700"
                  />
                  <div>
                    <p className="text-sm font-semibold">Verify your email</p>
                    <p className="mt-1 text-sm leading-6 text-blue-900/80">
                      Your account was created for {email}. We sent a
                      verification link to that address. Verify your email,
                      then sign in — you will not be signed in automatically.
                    </p>
                  </div>
                </div>
                <Link className={buttonVariants({ className: "w-full" })} href="/login">
                  Go to sign in
                </Link>
              </div>
            )}

            {panel === "form" && (
              <form className="auth-form" noValidate onSubmit={handleSubmit}>
                {errorMessage && (
                  <Alert className="auth-form__alert" variant="destructive">
                    <AlertDescription>{errorMessage}</AlertDescription>
                  </Alert>
                )}

                <div className="auth-form__field">
                  <Label htmlFor="signup-email">Invited email address</Label>
                  <Input
                    aria-readonly="true"
                    autoComplete="email"
                    className="auth-form__input"
                    id="signup-email"
                    name="email"
                    readOnly
                    type="email"
                    value={email}
                  />
                </div>

                <div className="auth-form__field">
                  <Label htmlFor="signup-name">Name</Label>
                  <Input
                    autoComplete="name"
                    autoFocus
                    className="auth-form__input"
                    id="signup-name"
                    name="name"
                    onChange={(event) => setName(event.target.value)}
                    type="text"
                    value={name}
                  />
                </div>

                <div className="auth-form__field">
                  <Label htmlFor="signup-password">Password</Label>
                  <div className="auth-form__password">
                    <Input
                      aria-describedby="signup-password-requirements"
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
                </div>

                <div className="auth-form__field">
                  <Label htmlFor="signup-confirm-password">Confirm password</Label>
                  <Input
                    autoComplete="new-password"
                    className="auth-form__input"
                    id="signup-confirm-password"
                    name="confirmPassword"
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    type={showPassword ? "text" : "password"}
                    value={confirmPassword}
                  />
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
                    "Create account"
                  )}
                </Button>
                <p className="auth-form__privacy">
                  After creating your account, verify your email before
                  signing in. <Link href="/login">Sign in</Link>
                </p>
              </form>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
