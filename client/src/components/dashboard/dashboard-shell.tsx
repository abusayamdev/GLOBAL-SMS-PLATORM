"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BadgeCheck,
  BarChart3,
  Bell,
  ChevronRight,
  Contact,
  Info,
  LayoutDashboard,
  LoaderCircle,
  LogOut,
  Menu,
  MessageSquare,
  Search,
  Send,
  Settings,
  ShieldCheck,
  Users,
  UsersRound,
  UserCog,
  type LucideIcon,
} from "lucide-react";
import { Brand } from "@/components/ui/brand";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";
import {
  DASHBOARD_NAVIGATION,
  ROLE_DASHBOARD_ROOT,
  ROLE_LABELS,
  type DashboardIconName,
} from "@/lib/dashboard-navigation";
import { DEMO_NOTICE, demoNotifications } from "@/lib/demo-data";
import { hasPermission, type AppRole } from "@/lib/permissions";
import {
  fetchServerSession,
  type ServerSession,
} from "@/lib/server-session";
import { cn } from "cn";

const NAV_ICONS: Record<DashboardIconName, LucideIcon> = {
  dashboard: LayoutDashboard,
  reports: BarChart3,
  message: MessageSquare,
  send: Send,
  contacts: Contact,
  groups: UsersRound,
  senderId: BadgeCheck,
  settings: Settings,
  users: Users,
  userCog: UserCog,
  shield: ShieldCheck,
  accounts: BadgeCheck,
  audit: Contact,
};

type GateState =
  | { status: "loading" }
  | { status: "ready"; session: ServerSession }
  | { status: "forbidden"; session: ServerSession | null }
  | { status: "error" };

export function DashboardShell({
  role,
  children,
}: {
  role: AppRole;
  children: ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [gate, setGate] = useState<GateState>({ status: "loading" });
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    async function verify() {
      try {
        const result = await fetchServerSession(controller.signal);
        if (controller.signal.aborted) return;
        if (result.status === "unauthenticated") {
          router.replace("/login");
          return;
        }
        if (result.status === "error") {
          setGate({ status: "error" });
          return;
        }
        if (result.status === "forbidden") {
          setGate({ status: "forbidden", session: null });
          return;
        }
        if (result.session.user.role !== role) {
          setGate({ status: "forbidden", session: result.session });
          return;
        }
        setGate({ status: "ready", session: result.session });
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setGate({ status: "error" });
      }
    }
    void verify();
    return () => controller.abort();
  }, [role, router]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setSidebarOpen(false);
      setProfileOpen(false);
      setNotificationsOpen(false);
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, []);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await authClient.signOut();
    } catch {
      // Even if the network call fails, return to the login screen.
    } finally {
      setSigningOut(false);
      router.replace("/login");
    }
  }

  if (gate.status === "loading") {
    return (
      <div className="grid min-h-screen grid-cols-1 bg-slate-50">
        <main className="mx-auto grid w-full max-w-6xl gap-5 p-6" aria-busy="true">
          <p className="flex items-center gap-2 text-xs text-slate-500" role="status">
            <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
            Verifying your session and role…
          </p>
          <div className="grid gap-3 rounded-xl border border-slate-200 bg-white p-5" aria-hidden="true">
            {[100, 70, 85, 55].map((widthItem) => (
              <span
                className="block h-3.5 animate-pulse rounded-md bg-slate-100"
                key={widthItem}
                style={{ width: `${widthItem}%` }}
              />
            ))}
          </div>
        </main>
      </div>
    );
  }

  if (gate.status === "error") {
    return (
      <div className="grid min-h-screen grid-cols-1 bg-slate-50">
        <main className="mx-auto grid w-full max-w-6xl gap-5 p-6">
          <div
            className="grid justify-items-center gap-3 rounded-xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-500"
            role="alert"
          >
            <strong className="text-base font-semibold text-slate-900">
              Session could not be verified
            </strong>
            <p>Please check your connection and try again, or sign in again.</p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button className="h-9 px-3.5 text-xs" onClick={() => router.refresh()} type="button">
                Retry
              </Button>
              <Button className="h-9 px-3.5 text-xs" nativeButton={false} render={<Link href="/login" />} variant="outline">
                Go to sign in
              </Button>
            </div>
          </div>
        </main>
      </div>
    );
  }

  if (gate.status === "forbidden") {
    const ownRoot = gate.session ? ROLE_DASHBOARD_ROOT[gate.session.user.role] : null;
    return (
      <div className="grid min-h-screen grid-cols-1 bg-slate-50">
        <main className="mx-auto grid w-full max-w-6xl gap-5 p-6">
          <div
            className="grid justify-items-center gap-3 rounded-xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-500"
            role="alert"
          >
            <strong className="text-base font-semibold text-slate-900">
              Access not authorized
            </strong>
            <p>
              Your account role does not have access to this dashboard. Backend
              authorization also enforces every API request.
            </p>
            <Button
              className="h-9 px-3.5 text-xs"
              nativeButton={false}
              render={<Link href={ownRoot ?? "/login"} />}
            >
              {ownRoot ? "Open my dashboard" : "Return to sign in"}
            </Button>
          </div>
        </main>
      </div>
    );
  }

  const { session } = gate;
  const navigation = DASHBOARD_NAVIGATION[role].filter((item) =>
    hasPermission(session.permissions, item.permission)
  );
  const currentItem =
    navigation.find((item) => item.href === pathname) ??
    [...navigation]
      .sort((a, b) => b.href.length - a.href.length)
      .find((item) => pathname.startsWith(`${item.href}/`));
  const displayName = session.user.name || session.user.email;
  const initials = displayName
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

  const rootHref = ROLE_DASHBOARD_ROOT[role];

  return (
    <div className="grid min-h-screen grid-cols-1 bg-slate-50 lg:grid-cols-[258px_minmax(0,1fr)]">
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      {sidebarOpen && (
        <button
          aria-label="Close navigation menu"
          className="fixed inset-0 z-40 bg-slate-950/45 lg:hidden"
          onClick={() => setSidebarOpen(false)}
          type="button"
        />
      )}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex h-dvh w-[262px] max-w-[84vw] flex-col overflow-y-auto bg-[#0d1c33] px-3.5 pt-5 pb-4 text-slate-200 shadow-2xl transition-transform duration-200 lg:sticky lg:top-0 lg:z-auto lg:h-screen lg:w-auto lg:max-w-none lg:translate-x-0 lg:shadow-none",
          sidebarOpen ? "translate-x-0" : "-translate-x-[105%]"
        )}
        id="dashboard-sidebar"
      >
        <div className="px-2 [&_.brand]:text-white [&_.brand__descriptor]:text-[8px] [&_.brand__descriptor]:text-slate-400 [&_.brand__mark]:size-9 [&_.brand__mark]:rounded-xl [&_.brand__mark]:bg-white/10 [&_.brand__mark]:text-teal-200 [&_.brand__name]:text-sm [&_.brand__name]:text-white">
          <Brand href={rootHref} />
        </div>
        <span className="mx-2 mt-4 inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-[10px] font-semibold tracking-wide text-slate-300">
          <ShieldCheck aria-hidden="true" size={13} />
          <strong className="font-semibold text-white">{ROLE_LABELS[role]}</strong> workspace
        </span>
        <nav aria-label={`${ROLE_LABELS[role]} navigation`} className="mt-4 grid gap-1">
          <span className="mx-2.5 mt-2 mb-1 text-[9px] font-bold tracking-wider text-slate-500 uppercase">
            Workspace
          </span>
          {navigation.map((item) => {
            const Icon = NAV_ICONS[item.icon];
            const active =
              item.href === pathname ||
              (item.href !== rootHref && pathname.startsWith(`${item.href}/`));
            return (
              <Link
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs leading-none font-medium transition-colors [&_svg]:size-4 [&_svg]:shrink-0",
                  active
                    ? "bg-blue-600/25 font-semibold text-white [&_svg]:text-blue-200"
                    : "text-slate-300 hover:bg-white/5 hover:text-white [&_svg]:text-slate-400"
                )}
                href={item.href}
                key={item.href}
                onClick={() => setSidebarOpen(false)}
              >
                <Icon aria-hidden="true" />
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="mt-auto border-t border-white/10 px-2 pt-4 pb-0.5 text-[10px] leading-5 text-slate-500">
          <p>Global SMS Management Platform</p>
          <button
            className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-300 transition-colors hover:text-white [&_svg]:size-3.5"
            disabled={signingOut}
            onClick={() => void handleSignOut()}
            type="button"
          >
            <LogOut aria-hidden="true" />
            {signingOut ? "Signing out…" : "Sign out"}
          </button>
        </div>
      </aside>

      <div className="min-w-0">
        <header className="sticky top-0 z-20 flex min-h-16 items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-3 py-2.5 backdrop-blur md:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <Button
              aria-controls="dashboard-sidebar"
              aria-expanded={sidebarOpen}
              aria-label="Open navigation menu"
              className="size-9 shrink-0 lg:hidden"
              onClick={() => setSidebarOpen((open) => !open)}
              size="icon"
              type="button"
              variant="outline"
            >
              <Menu aria-hidden="true" />
            </Button>
            <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
              <span>{ROLE_LABELS[role]} dashboard</span>
              {currentItem && currentItem.href !== rootHref && (
                <>
                  <ChevronRight aria-hidden="true" className="size-3" />
                  <strong className="font-semibold text-slate-900">{currentItem.label}</strong>
                </>
              )}
            </nav>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5">
            <div className="relative hidden xl:block">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-slate-500"
              />
              <input
                aria-label="Search preview (demo only)"
                className="h-8 w-48 rounded-lg border border-slate-200 bg-slate-50 pr-2.5 pl-8 text-[11px] outline-none placeholder:text-slate-400 focus-visible:border-blue-500"
                placeholder="Search preview…"
                readOnly
                type="search"
              />
            </div>
            <div className="relative">
              <Button
                aria-expanded={notificationsOpen}
                aria-label="Notifications"
                className="relative size-9"
                onClick={() => {
                  setNotificationsOpen((open) => !open);
                  setProfileOpen(false);
                }}
                size="icon"
                type="button"
                variant="ghost"
              >
                <Bell aria-hidden="true" />
                <span className="absolute top-2 right-2 size-1.5 rounded-full border border-white bg-blue-600" />
              </Button>
              {notificationsOpen && (
                <div
                  aria-label="Notifications"
                  className="absolute top-[calc(100%+10px)] right-0 z-30 w-[min(320px,calc(100vw-24px))] rounded-xl border border-slate-200 bg-white p-3 shadow-xl"
                  role="dialog"
                >
                  <p className="mx-1 mb-2 text-[11px] font-bold text-slate-900">
                    Notifications (demo UI)
                  </p>
                  {demoNotifications.map((item) => (
                    <div className="grid gap-1 rounded-lg px-2 py-2 text-[11px] leading-5 text-slate-600" key={item.id}>
                      <strong className="text-[11px] font-semibold text-slate-800">{item.title}</strong>
                      <span>{item.body}</span>
                      <time className="text-[9px] text-slate-500">{item.time}</time>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="relative">
              <Button
                aria-expanded={profileOpen}
                aria-label="Account menu"
                className="h-9 gap-2 rounded-lg border border-slate-200 px-1.5 pr-2"
                onClick={() => {
                  setProfileOpen((open) => !open);
                  setNotificationsOpen(false);
                }}
                type="button"
                variant="outline"
              >
                <span aria-hidden="true" className="inline-flex size-7 items-center justify-center rounded-lg bg-blue-50 text-[11px] font-bold text-blue-600">
                  {initials || "U"}
                </span>
                <span className="hidden flex-col items-start gap-0.5 text-left sm:flex">
                  <strong className="max-w-[120px] truncate text-[11px] font-semibold text-slate-900">
                    {displayName}
                  </strong>
                  <span className="text-[9px] text-slate-500 capitalize">{ROLE_LABELS[role]}</span>
                </span>
              </Button>
              {profileOpen && (
                <div
                  className="absolute top-[calc(100%+10px)] right-0 z-30 w-56 rounded-xl border border-slate-200 bg-white p-3 shadow-xl"
                  role="menu"
                >
                  <div className="grid gap-1 px-2 py-2 text-[11px] leading-5 text-slate-600">
                    <strong className="font-semibold text-slate-800">{displayName}</strong>
                    <span>{session.user.email}</span>
                    <time className="text-[9px] text-slate-500">{session.user.role}</time>
                  </div>
                  <Link
                    className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-[11px] text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
                    href={`${rootHref}/settings`}
                    onClick={() => setProfileOpen(false)}
                  >
                    <Settings aria-hidden="true" className="size-3.5" />
                    Account settings
                  </Link>
                  <button
                    className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-[11px] text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
                    disabled={signingOut}
                    onClick={() => void handleSignOut()}
                    type="button"
                  >
                    <LogOut aria-hidden="true" className="size-3.5" />
                    {signingOut ? "Signing out…" : "Sign out"}
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="mx-auto grid w-full max-w-[1440px] gap-5 px-3 py-5 pb-12 md:px-6" id="main-content">
          <div
            className="flex items-start gap-2.5 rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-[11px] leading-5 text-blue-900"
            role="note"
          >
            <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-blue-600" />
            <span>
              <strong className="font-semibold">Design preview:</strong>{" "}
              {DEMO_NOTICE.replace(/^Design preview — /, "")}
            </span>
          </div>
          {children}
        </main>
      </div>
    </div>
  );
}
