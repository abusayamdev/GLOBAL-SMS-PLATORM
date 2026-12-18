"use client";

import { useEffect, useRef, useState } from "react";
import { Brand } from "@/components/ui/brand";

const navigation = [
  { label: "Home", href: "#home", current: true },
  { label: "Features", href: "#features" },
  { label: "Solutions", href: "#solutions" },
  { label: "Documentation", href: "#documentation" },
  { label: "About", href: "#about" },
  { label: "Contact", href: "#contact" },
];

export function SiteNavbar() {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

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
  }

  return (
    <header className="site-header">
      <div className="site-header__inner container">
        <Brand />

        <nav className="site-nav site-nav--desktop" aria-label="Main navigation">
          {navigation.map((item) => (
            <a
              aria-current={item.current ? "page" : undefined}
              className="site-nav__link"
              href={item.href}
              key={item.label}
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="site-header__actions">
          <button
            className="button button--quiet site-header__login"
            disabled
            title="Admin sign-in will be available in the authentication phase."
            type="button"
          >
            Log in
            <span className="sr-only"> Admin sign-in is not available yet.</span>
          </button>
          <a className="button button--primary site-header__start" href="#contact">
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
          </a>
        </div>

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
            <a
              aria-current={item.current ? "page" : undefined}
              className="site-nav__mobile-link"
              href={item.href}
              key={item.label}
              onClick={closeMenu}
            >
              {item.label}
            </a>
          ))}
          <div className="site-nav__mobile-actions">
            <button
              className="button button--quiet"
              disabled
              title="Admin sign-in will be available in the authentication phase."
              type="button"
            >
              Log in
            </button>
            <a className="button button--primary" href="#contact" onClick={closeMenu}>
              Get started
            </a>
          </div>
        </nav>
      )}
    </header>
  );
}
