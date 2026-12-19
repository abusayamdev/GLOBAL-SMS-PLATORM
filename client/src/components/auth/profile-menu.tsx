"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ChevronDown,
  LayoutDashboard,
  LogOut,
  Settings,
} from "lucide-react";
import { accountMenuLinksForRole, ROLE_LABELS } from "@/lib/dashboard-navigation";
import { useAuthSession } from "@/lib/auth-session";

function initialsFor(name: string) {
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
  return initials || "U";
}

export function ProfileMenu() {
  const router = useRouter();
  const { status, session, signOut } = useAuthSession();
  const menuId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const pendingFocusRef = useRef<"first" | "last" | null>(null);
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    const pending = pendingFocusRef.current;
    pendingFocusRef.current = null;
    const items = menuRef.current?.querySelectorAll<HTMLElement>(
      '[role="menuitem"]:not([disabled])'
    );
    if (!items?.length) return;
    items[pending === "last" ? items.length - 1 : 0]?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;

    function handlePointerDown(event: PointerEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    }
    function handleKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  if (status !== "authenticated" || !session) return null;

  const role = session.user.role;
  const links = accountMenuLinksForRole(role);
  const displayName = session.user.name || session.user.email;
  const initials = initialsFor(displayName);

  function closeMenu(restoreFocus = false) {
    setOpen(false);
    setError("");
    if (restoreFocus) triggerRef.current?.focus();
  }

  function handleTriggerKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      pendingFocusRef.current = event.key === "ArrowDown" ? "first" : "last";
      setError("");
      setOpen(true);
    } else if (event.key === "Escape") {
      event.preventDefault();
      closeMenu(true);
    }
  }

  function handleMenuKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const items = Array.from(
      menuRef.current?.querySelectorAll<HTMLElement>(
        '[role="menuitem"]:not([disabled])'
      ) ?? []
    );
    if (!items.length) return;
    const currentIndex = items.indexOf(document.activeElement as HTMLElement);
    let nextIndex: number | null = null;
    if (event.key === "ArrowDown") {
      nextIndex = currentIndex < 0 ? 0 : (currentIndex + 1) % items.length;
    } else if (event.key === "ArrowUp") {
      nextIndex =
        currentIndex < 0
          ? items.length - 1
          : (currentIndex - 1 + items.length) % items.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = items.length - 1;
    }
    if (nextIndex !== null) {
      event.preventDefault();
      items[nextIndex]?.focus();
    }
  }

  async function handleSignOut() {
    setError("");
    setSigningOut(true);
    const result = await signOut();
    if (!result.ok) {
      setError(result.error);
      setSigningOut(false);
      return;
    }
    setOpen(false);
    router.replace("/login");
    router.refresh();
  }

  return (
    <div
      className="relative"
      onBlur={(event) => {
        if (
          !event.currentTarget.contains(event.relatedTarget as Node | null)
        ) {
          setOpen(false);
        }
      }}
      ref={containerRef}
    >
      <button
        aria-controls={menuId}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={`Account menu for ${displayName}`}
        className="inline-flex h-[42px] items-center gap-2 rounded-[10px] border border-slate-200 bg-white px-1.5 pr-2 text-[12px] font-semibold text-navy transition-colors hover:border-slate-300 hover:bg-slate-50 focus-visible:border-blue-500 focus-visible:ring-3 focus-visible:ring-blue-500/15 focus-visible:outline-none"
        onClick={() => {
          setError("");
          setOpen((current) => !current);
        }}
        onKeyDown={handleTriggerKeyDown}
        ref={triggerRef}
        type="button"
      >
        <span
          aria-hidden="true"
          className="inline-flex size-7 items-center justify-center overflow-hidden rounded-lg bg-blue-50 text-[11px] font-bold text-blue-600"
        >
          {session.user.image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              alt=""
              className="size-full object-cover"
              src={session.user.image}
            />
          ) : (
            initials
          )}
        </span>
        <span className="hidden min-[480px]:flex flex-col items-start gap-0.5 text-left">
          <strong className="max-w-[120px] truncate text-[11px] font-semibold text-slate-900">
            {displayName}
          </strong>
          <span className="text-[9px] leading-none font-medium text-slate-500">
            {ROLE_LABELS[role]}
          </span>
        </span>
        <ChevronDown
          aria-hidden="true"
          className="size-3.5 text-slate-500"
        />
      </button>

      {open && (
        <div
          aria-label="Account menu"
          className="absolute top-[calc(100%+10px)] right-0 z-50 w-72 max-w-[calc(100vw-24px)] rounded-xl border border-slate-200 bg-white p-2 shadow-xl"
          id={menuId}
          onKeyDown={handleMenuKeyDown}
          ref={menuRef}
          role="menu"
        >
          <div
            className="grid gap-0.5 rounded-lg bg-slate-50 px-2.5 py-2 text-[11px] leading-5 text-slate-600"
            role="presentation"
          >
            <strong className="truncate text-xs font-semibold text-slate-900">
              {displayName}
            </strong>
            <span className="truncate">{session.user.email}</span>
            <span className="text-[10px] font-semibold text-slate-500">
              {ROLE_LABELS[role]}
            </span>
          </div>
          <div className="mt-1 grid gap-0.5">
            <Link
              className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-[11px] font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:bg-slate-100 focus-visible:outline-none"
              href={links.dashboard.href}
              onClick={() => closeMenu()}
              role="menuitem"
            >
              <LayoutDashboard aria-hidden="true" className="size-3.5" />
              {links.dashboard.label}
            </Link>
            <Link
              className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-[11px] text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:bg-slate-100 focus-visible:outline-none"
              href={links.settings.href}
              onClick={() => closeMenu()}
              role="menuitem"
            >
              <Settings aria-hidden="true" className="size-3.5" />
              {links.settings.label}
            </Link>
            <button
              className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-[11px] text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:bg-slate-100 focus-visible:outline-none disabled:opacity-55"
              disabled={signingOut}
              onClick={() => void handleSignOut()}
              role="menuitem"
              type="button"
            >
              <LogOut aria-hidden="true" className="size-3.5" />
              {signingOut ? "Signing out…" : "Log out"}
            </button>
          </div>
          {error && (
            <p
              className="mt-1 rounded-lg border border-red-200 bg-red-50 px-2 py-1.5 text-[10px] leading-4 text-red-700"
              role="alert"
            >
              {error}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
