"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

// Whenever a visitor enters the public home page from another route (login,
// signup, dashboard, or any public page), start at the top/hero instead of a
// stale scroll position or the bottom CTA. Hash links keep their target.
export function HomeScrollReset() {
  const pathname = usePathname();
  const previousPathname = useRef(pathname);

  useEffect(() => {
    if (
      pathname === "/" &&
      previousPathname.current !== "/" &&
      !window.location.hash
    ) {
      window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    }
    previousPathname.current = pathname;
  }, [pathname]);

  return null;
}
