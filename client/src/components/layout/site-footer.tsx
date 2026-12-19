"use client";

import Link from "next/link";
import { Brand } from "@/components/ui/brand";
import { useAuthSession } from "@/lib/auth-session";
import {
  profileSettingsLabelForRole,
  profileSettingsPathForRole,
  ROLE_DASHBOARD_ROOT,
} from "@/lib/dashboard-navigation";

const productLinks = [
  { label: "Platform overview", href: "/about" },
  { label: "Features", href: "/features" },
  { label: "Pricing preview", href: "/pricing" },
  { label: "Contact", href: "/contact" },
];

const supportLinks = [
  { label: "Security approach", href: "/features#security" },
  { label: "Support & contact", href: "/contact" },
];

const guestResourceLinks = [
  { label: "Log in", href: "/login" },
  { label: "Create an account", href: "/signup" },
  ...supportLinks,
];

export function SiteFooter() {
  const { status, session } = useAuthSession();
  const authenticated = status === "authenticated" && session !== null;
  const resourceLinks = authenticated
    ? [
        {
          label: "Dashboard",
          href: ROLE_DASHBOARD_ROOT[session.user.role],
        },
        {
          label: profileSettingsLabelForRole(session.user.role),
          href: profileSettingsPathForRole(session.user.role),
        },
        ...supportLinks,
      ]
    : guestResourceLinks;

  return (
    <footer className="site-footer">
      <div className="container">
        <div className="site-footer__main">
          <div className="site-footer__brand">
            <Brand href="/" />
            <p>
              A focused workspace for planning and monitoring international
              business messaging, with destination rules kept in view.
            </p>
          </div>

          <div className="site-footer__column">
            <h2>Product</h2>
            {productLinks.map((link) => (
              <Link href={link.href} key={link.label}>
                {link.label}
              </Link>
            ))}
          </div>

          <div className="site-footer__column">
            <h2>Resources</h2>
            {resourceLinks.map((link) => (
              <Link href={link.href} key={link.label}>
                {link.label}
              </Link>
            ))}
          </div>
        </div>

        <div className="site-footer__bottom">
          <p>© Global SMS Management Platform</p>
          <div className="site-footer__legal">
            <a href="#privacy-note">Privacy policy</a>
            <a href="#terms-note">Terms of service</a>
          </div>
          <p className="site-footer__legal-note" id="privacy-note">
            Privacy policy details will be published before public launch.
          </p>
          <p className="site-footer__legal-note" id="terms-note">
            Terms of service details will be published before public launch.
          </p>
        </div>
      </div>
    </footer>
  );
}
