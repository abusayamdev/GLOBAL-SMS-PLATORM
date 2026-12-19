"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Eye, EyeOff, LoaderCircle, ShieldCheck } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Brand } from "@/components/ui/brand";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authClient } from "@/lib/auth-client";
import { dashboardPathForRole } from "@/lib/permissions";
import { fetchServerSession } from "@/lib/server-session";

export function LoginForm() {
  const router = useRouter();
  const { data: session, isPending } = authClient.useSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (isPending || !session?.user) return;
    const controller = new AbortController();
    async function redirectToDashboard() {
      try {
        const result = await fetchServerSession(controller.signal);
        if (controller.signal.aborted) return;
        if (result.status === "authenticated") {
          const path = dashboardPathForRole(result.session.user.role);
          if (path) router.replace(path);
          else setErrorMessage("This account role is not supported.");
        } else if (result.status === "forbidden") {
          setErrorMessage("This account is not authorized to access the dashboard.");
        }
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }
    void redirectToDashboard();
    return () => controller.abort();
  }, [isPending, router, session]);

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

      // Resolve the role from the server-verified session, never from
      // client state, then route to the matching dashboard.
      const sessionResult = await fetchServerSession();
      if (sessionResult.status === "authenticated") {
        const path = dashboardPathForRole(sessionResult.session.user.role);
        if (path) {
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
      setErrorMessage("Unable to verify your session. Please try again.");
    } catch {
      setErrorMessage("Sign-in is temporarily unavailable. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="auth-page">
      <header className="auth-page__header container">
        <Brand href="/" />
        <Link className="auth-page__back-link" href="/">
          Back to website
        </Link>
      </header>

      <main className="auth-page__main container">
        <section aria-labelledby="auth-intro-title" className="auth-page__intro">
          <p className="auth-page__eyebrow">
            <ShieldCheck aria-hidden="true" size={16} />
            Private administrator access
          </p>
          <h1 id="auth-intro-title">A secure workspace for global messaging.</h1>
          <p className="auth-page__intro-description">
            Sign in to continue to the platform. Access is limited to the
            authorized administrator.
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
            <p className="auth-card__overline">Administrator portal</p>
            <CardTitle className="auth-card__title">Welcome back</CardTitle>
            <CardDescription>
              Enter your administrator credentials to sign in.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form className="auth-form" noValidate onSubmit={handleSubmit}>
              {errorMessage && (
                <Alert className="auth-form__alert" variant="destructive">
                  <AlertDescription>{errorMessage}</AlertDescription>
                </Alert>
              )}

              <div className="auth-form__field">
                <Label htmlFor="email">Email address</Label>
                <Input
                  autoComplete="username"
                  autoFocus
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
                disabled={isSubmitting || isPending}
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
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
