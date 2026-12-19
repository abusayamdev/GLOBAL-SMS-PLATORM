"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { LogOut, ShieldCheck } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Brand } from "@/components/ui/brand";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { authClient } from "@/lib/auth-client";
import { ACCOUNT_BLOCKED_PATH } from "@/lib/auth-errors";
import {
  canAccessRoute,
  filterNavigationItems,
  type AppRole,
} from "@/lib/permissions";
import {
  fetchServerSession,
  type ServerSession,
} from "@/lib/server-session";

type GateState =
  | { status: "loading" }
  | { status: "ready"; session: ServerSession }
  | { status: "forbidden" }
  | { status: "error" };

type AdminSessionGateProps = {
  allowedRoles?: AppRole[];
  overviewHref?: string;
  title?: string;
  loadingText?: string;
  forbiddenMessage?: string;
  description?: string;
};

export function AdminSessionGate({
  allowedRoles = ["admin", "super_admin"],
  overviewHref = "/admin",
  title = "Workspace access verified",
  loadingText = "Verifying your session…",
  forbiddenMessage = "This account is not authorized to access this workspace.",
  description = "Authentication is ready. This dashboard is a placeholder for a later phase.",
}: AdminSessionGateProps = {}) {
  const router = useRouter();
  const [gate, setGate] = useState<GateState>({ status: "loading" });
  const [logoutError, setLogoutError] = useState("");
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const allowedRolesKey = allowedRoles.join("|");

  useEffect(() => {
    const controller = new AbortController();
    const allowed = allowedRolesKey.split("|");

    async function verifySession() {
      try {
        const result = await fetchServerSession(controller.signal);
        if (controller.signal.aborted) return;
        if (result.status === "unauthenticated") {
          router.replace("/login");
          return;
        }
        if (result.status === "blocked") {
          router.replace(ACCOUNT_BLOCKED_PATH);
          return;
        }
        if (result.status === "forbidden" || result.status === "error") {
          setGate({ status: result.status });
          return;
        }
        const session = result.session;
        if (
          !allowed.includes(session.user.role) ||
          !canAccessRoute(session.permissions, ["dashboard.read"])
        ) {
          setGate({ status: "forbidden" });
          return;
        }
        setGate({ status: "ready", session });
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }
        setGate({ status: "error" });
      }
    }

    void verifySession();
    return () => controller.abort();
  }, [allowedRolesKey, router]);

  async function handleLogout() {
    setIsLoggingOut(true);
    setLogoutError("");
    try {
      const result = await authClient.signOut();
      if (result.error) {
        setLogoutError("Unable to sign out right now. Please try again.");
        return;
      }
      router.replace("/login");
    } catch {
      setLogoutError("Unable to sign out right now. Please try again.");
    } finally {
      setIsLoggingOut(false);
    }
  }

  const navigation = [{ label: "Overview", href: overviewHref, permission: "dashboard.read" as const }];

  return (
    <div className="auth-page admin-page">
      <header className="auth-page__header container">
        <Brand href="/" />
        {(gate.status === "ready" || gate.status === "forbidden") && (
          <Button
            disabled={isLoggingOut}
            onClick={handleLogout}
            variant="outline"
          >
            <LogOut aria-hidden="true" />
            {isLoggingOut ? "Signing out" : "Sign out"}
          </Button>
        )}
      </header>

      <main className="admin-page__main container">
        {logoutError && (
          <Alert className="admin-page__error" variant="destructive">
            <AlertDescription>{logoutError}</AlertDescription>
          </Alert>
        )}
        {gate.status === "loading" && (
          <p className="admin-page__status" role="status">
            {loadingText}
          </p>
        )}
        {gate.status === "forbidden" && (
          <Card className="auth-card admin-page__card">
            <CardHeader>
              <CardTitle>Access not authorized</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-muted-foreground">{forbiddenMessage}</p>
            </CardContent>
          </Card>
        )}
        {gate.status === "error" && (
          <Alert className="admin-page__error" variant="destructive">
            <AlertDescription>
              Your session could not be verified. Please try again later.
            </AlertDescription>
          </Alert>
        )}
        {gate.status === "ready" && (
          <Card className="auth-card admin-page__card">
            <CardHeader>
              <p className="auth-card__overline">Protected workspace</p>
              <CardTitle>{title}</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="admin-page__identity">
                <span className="auth-page__assurance-icon">
                  <ShieldCheck aria-hidden="true" size={18} />
                </span>
                <span>
                  <strong>{gate.session.user.name || "User"}</strong>
                  <span>{gate.session.user.email}</span>
                  <span>{gate.session.user.role.replace("_", " ")}</span>
                </span>
              </div>
              <nav aria-label="Workspace navigation">
                {filterNavigationItems(
                  navigation,
                  gate.session.permissions
                ).map((item) => (
                  <Link href={item.href} key={item.href}>
                    {item.label}
                  </Link>
                ))}
              </nav>
              <p className="text-muted-foreground">{description}</p>
            </CardContent>
          </Card>
        )}
      </main>
    </div>
  );
}
