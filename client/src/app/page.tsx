import { SiteFooter } from "@/components/layout/site-footer";
import { SiteNavbar } from "@/components/layout/site-navbar";
import { AccessCta } from "@/components/sections/access-cta";
import { DeliverySection } from "@/components/sections/delivery-section";
import { FaqSection } from "@/components/sections/faq-section";
import { FeatureGrid } from "@/components/sections/feature-grid";
import { GlobalReachSection } from "@/components/sections/global-reach-section";
import { HeroSection } from "@/components/sections/hero-section";
import { PlatformIntro } from "@/components/sections/platform-intro";
import { PricingPreview } from "@/components/sections/pricing-preview";
import { SecuritySection } from "@/components/sections/security-section";

export default function Home() {
  return (
    <>
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <SiteNavbar />
      <main id="main-content">
        <HeroSection />
        <PlatformIntro />
        <FeatureGrid />
        <GlobalReachSection />
        <DeliverySection />
        <SecuritySection />
        <PricingPreview />
        <FaqSection />
        <AccessCta />
      </main>
      <SiteFooter />
    </>
  );
}
