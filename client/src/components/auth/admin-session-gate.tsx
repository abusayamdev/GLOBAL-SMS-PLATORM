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
import {
  canAccessRoute,
  filterNavigationItems,
  isAppRole,
  type AppPermission,
  type AppRole,
} from "@/lib/permissions";

type AdminSession = {
  user: {
    id: string;
    email: string;
    name: string | null;
    role: AppRole;
  };
  permissions: AppPermission[];
  expiresAt: string;
};

const workspaceNavigation = [
  { label: "Overview", href: "/admin", permission: "dashboard.read" },
] as const;

type GateState =
  | { status: "loading" }
  | { status: "ready"; session: AdminSession }
  | { status: "forbidden" }
  | { status: "error" };

export function AdminSessionGate() {
  const router = useRouter();
  const [gate, setGate] = useState<GateState>({ status: "loading" });
  const [logoutError, setLogoutError] = useState("");
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  useEffect(() => {
    const controller = new AbortController();

    async function verifyAdmin() {
      try {
        const response = await fetch("/api/v1/admin/session", {
          cache: "no-store",
          credentials: "include",
          signal: controller.signal,
        });

        if (response.status === 401) {
          router.replace("/login");
          return;
        }
        if (response.status === 403) {
          setGate({ status: "forbidden" });
          return;
        }
        if (!response.ok) {
          setGate({ status: "error" });
          return;
        }

        const result = (await response.json()) as { data?: AdminSession };
        if (
          !result.data ||
          !isAppRole(result.data.user?.role) ||
          !Array.isArray(result.data.permissions)
        ) {
          setGate({ status: "error" });
          return;
        }
        if (
          !canAccessRoute(result.data.permissions, ["dashboard.read"])
        ) {
          setGate({ status: "forbidden" });
          return;
        }
        setGate({ status: "ready", session: result.data });
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }
        setGate({ status: "error" });
      }
    }

    void verifyAdmin();
    return () => controller.abort();
  }, [router]);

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
            Verifying administrator session…
          </p>
        )}
        {gate.status === "forbidden" && (
          <Card className="auth-card admin-page__card">
            <CardHeader>
              <CardTitle>Access not authorized</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-muted-foreground">
                This account is not authorized to access the administrator
                workspace.
              </p>
            </CardContent>
          </Card>
        )}
        {gate.status === "error" && (
          <Alert className="admin-page__error" variant="destructive">
            <AlertDescription>
              The administrator session could not be verified. Please try again
              later.
            </AlertDescription>
          </Alert>
        )}
        {gate.status === "ready" && (
          <Card className="auth-card admin-page__card">
            <CardHeader>
              <p className="auth-card__overline">Protected workspace</p>
              <CardTitle>Workspace access verified</CardTitle>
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
                  workspaceNavigation,
                  gate.session.permissions
                ).map((item) => (
                  <Link href={item.href} key={item.href}>
                    {item.label}
                  </Link>
                ))}
              </nav>
              <p className="text-muted-foreground">
                Authentication is ready. The admin dashboard is outside this
                phase.
              </p>
            </CardContent>
          </Card>
        )}
      </main>
    </div>
  );
}
