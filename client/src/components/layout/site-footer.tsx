import Link from "next/link";
import { Brand } from "@/components/ui/brand";

const productLinks = [
  { label: "Platform overview", href: "/about" },
  { label: "Features", href: "/features" },
  { label: "Pricing preview", href: "/pricing" },
  { label: "Contact", href: "/contact" },
];

const resourceLinks = [
  { label: "Log in", href: "/login" },
  { label: "Create an account", href: "/signup" },
  { label: "Security approach", href: "/features#security" },
  { label: "Support & contact", href: "/contact" },
];

export function SiteFooter() {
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
