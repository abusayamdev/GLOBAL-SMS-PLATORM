// Support-contact configuration for blocked-account and help surfaces.
// Set NEXT_PUBLIC_SUPPORT_EMAIL in the client environment to display the real
// administrator/support inbox. The fallback is a clearly development-only
// placeholder and must be replaced before production launch.
export const FALLBACK_SUPPORT_EMAIL = "support@example.test";

function normalizeEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed) ? trimmed : null;
}

export function getSupportEmail(): string {
  return (
    normalizeEmail(process.env.NEXT_PUBLIC_SUPPORT_EMAIL) ??
    FALLBACK_SUPPORT_EMAIL
  );
}

export function buildBlockedAccountMailto(email: string = getSupportEmail()) {
  const subject = "Account access support request";
  const body = [
    "Hello Support,",
    "",
    "My account has been blocked and I would like to request a review.",
    "",
    "Registered email: ",
    "",
    "Thank you.",
  ].join("\n");
  return `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
