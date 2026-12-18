import { Brand } from "@/components/ui/brand";

const productLinks = [
  { label: "Platform overview", href: "#about" },
  { label: "Features", href: "#features" },
  { label: "Global messaging", href: "#solutions" },
  { label: "Delivery visibility", href: "#documentation" },
];

const resourceLinks = [
  { label: "Documentation", href: "#documentation" },
  { label: "Security approach", href: "#security" },
  { label: "Compliance principles", href: "#security" },
  { label: "Support & contact", href: "#contact" },
];

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="container">
        <div className="site-footer__main">
          <div className="site-footer__brand">
            <Brand />
            <p>
              A focused workspace for planning and monitoring international
              business messaging, with destination rules kept in view.
            </p>
          </div>

          <div className="site-footer__column">
            <h2>Product</h2>
            {productLinks.map((link) => (
              <a href={link.href} key={link.label}>
                {link.label}
              </a>
            ))}
          </div>

          <div className="site-footer__column">
            <h2>Resources</h2>
            {resourceLinks.map((link) => (
              <a href={link.href} key={link.label}>
                {link.label}
              </a>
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
