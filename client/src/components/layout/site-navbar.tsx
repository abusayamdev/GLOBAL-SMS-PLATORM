"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ProfileMenu } from "@/components/auth/profile-menu";
import { Brand } from "@/components/ui/brand";
import { ROLE_DASHBOARD_ROOT } from "@/lib/dashboard-navigation";
import { useAuthSession } from "@/lib/auth-session";

const navigation = [
  { label: "Home", href: "/" },
  { label: "Features", href: "/features" },
  { label: "Pricing", href: "/pricing" },
  { label: "About", href: "/about" },
  { label: "Contact", href: "/contact" },
];

export function SiteNavbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { status, session, signOut } = useAuthSession();
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileSigningOut, setMobileSigningOut] = useState(false);
  const [mobileAuthError, setMobileAuthError] = useState("");
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const authenticated = status === "authenticated" && session !== null;

  useEffect(() => {
    if (!menuOpen) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMenuOpen(false);
        menuButtonRef.current?.focus();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [menuOpen]);

  function closeMenu() {
    setMenuOpen(false);
    setMobileAuthError("");
  }

  function handleNavClick(href: string) {
    closeMenu();
    if (href === "/") {
      if (pathname === "/") {
        window.scrollTo({ top: 0, left: 0, behavior: "instant" });
      } else {
        try {
          window.sessionStorage.setItem("global-sms:home-scroll-top", "1");
        } catch {
          // Storage can be unavailable; Next Link still performs navigation.
        }
      }
    }
  }

  useEffect(() => {
    if (pathname !== "/") return;
    let pending = false;
    try {
      pending =
        window.sessionStorage.getItem("global-sms:home-scroll-top") === "1";
      if (pending) {
        window.sessionStorage.removeItem("global-sms:home-scroll-top");
      }
    } catch {
      pending = false;
    }
    if (!pending) return;
    const frame = window.requestAnimationFrame(() => {
      window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [pathname]);

  async function handleMobileSignOut() {
    setMobileAuthError("");
    setMobileSigningOut(true);
    const result = await signOut();
    if (!result.ok) {
      setMobileAuthError(result.error);
      setMobileSigningOut(false);
      return;
    }
    setMenuOpen(false);
    router.replace("/login");
    router.refresh();
  }

  return (
    <header className="site-header">
      <div className="site-header__inner container">
        <Brand href="/" />

        <nav className="site-nav site-nav--desktop" aria-label="Main navigation">
          {navigation.map((item) => (
            <Link
              aria-current={pathname === item.href ? "page" : undefined}
              className="site-nav__link"
              href={item.href}
              key={item.href}
              onClick={() => handleNavClick(item.href)}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        {status === "loading" ? (
          <div aria-hidden="true" className="site-header__actions">
            <span className="hidden h-[42px] w-[172px] animate-pulse rounded-[10px] bg-slate-100 sm:block" />
          </div>
        ) : authenticated ? (
          <div className="site-header__actions site-header__actions--authenticated">
            <ProfileMenu />
          </div>
        ) : (
          <div className="site-header__actions">
            <Link className="button button--quiet site-header__login" href="/login">
              Log in
            </Link>
            <Link className="button button--primary site-header__start" href="/signup">
              Get started
              <svg aria-hidden="true" viewBox="0 0 20 20" fill="none">
                <path
                  d="M4.5 10h11m-4.5-4.5L15.5 10 11 14.5"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="1.7"
                />
              </svg>
            </Link>
          </div>
        )}

        <button
          aria-controls="mobile-navigation"
          aria-expanded={menuOpen}
          aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
          className="site-header__menu-button"
          onClick={() => setMenuOpen((open) => !open)}
          ref={menuButtonRef}
          type="button"
        >
          {menuOpen ? (
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none">
              <path
                d="m6 6 12 12M18 6 6 18"
                stroke="currentColor"
                strokeLinecap="round"
                strokeWidth="1.8"
              />
            </svg>
          ) : (
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none">
              <path
                d="M4 7h16M4 12h16M4 17h16"
                stroke="currentColor"
                strokeLinecap="round"
                strokeWidth="1.8"
              />
            </svg>
          )}
        </button>
      </div>

      {menuOpen && (
        <nav
          aria-label="Mobile navigation"
          className="site-nav__mobile container"
          id="mobile-navigation"
        >
          {navigation.map((item) => (
            <Link
              aria-current={pathname === item.href ? "page" : undefined}
              className="site-nav__mobile-link"
              href={item.href}
              key={item.href}
              onClick={() => handleNavClick(item.href)}
            >
              {item.label}
            </Link>
          ))}
          {status === "loading" ? (
            <p className="px-3 pt-3 text-[11px] text-slate-500" role="status">
              Checking your session…
            </p>
          ) : authenticated && session ? (
            <>
              <div className="mt-2 grid gap-1 border-t border-line px-3 pt-3">
                <strong className="truncate text-xs font-semibold text-navy">
                  {session.user.name || session.user.email}
                </strong>
                <span className="truncate text-[11px] text-slate-500">
                  {session.user.email}
                </span>
              </div>
              {mobileAuthError && (
                <p
                  className="mx-3 mt-1 rounded-lg border border-red-200 bg-red-50 px-2 py-1.5 text-[10px] leading-4 text-red-700"
                  role="alert"
                >
                  {mobileAuthError}
                </p>
              )}
              <div className="site-nav__mobile-actions">
                <Link
                  className="button button--primary"
                  href={ROLE_DASHBOARD_ROOT[session.user.role]}
                  onClick={closeMenu}
                >
                  Dashboard
                </Link>
                <button
                  className="button button--outline"
                  disabled={mobileSigningOut}
                  onClick={() => void handleMobileSignOut()}
                  type="button"
                >
                  {mobileSigningOut ? "Signing out…" : "Log out"}
                </button>
              </div>
            </>
          ) : (
            <div className="site-nav__mobile-actions">
              <Link className="button button--quiet" href="/login" onClick={closeMenu}>
                Log in
              </Link>
              <Link className="button button--primary" href="/signup" onClick={closeMenu}>
                Get started
              </Link>
            </div>
          )}
        </nav>
      )}
    </header>
  );
}
