// Authentication error helpers shared by login/dashboard/proxy flows.
// Keeping blocked-account detection in one file makes future auth error
// changes easier to update without touching multiple screens.

export const ACCOUNT_BLOCKED_PATH = "/account-blocked";

type AuthErrorLike = {
  code?: unknown;
  message?: unknown;
  status?: unknown;
  body?: { code?: unknown; message?: unknown };
};

// Better Auth's Admin plugin rejects banned sign-ins with code BANNED_USER.
// Older/custom API responses may use ACCOUNT_BLOCKED or a human message
// mentioning "banned"/"blocked"; all of those route to the dedicated page.
export function isBlockedAccountError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const candidate = error as AuthErrorLike;
  const codes = [candidate.code, candidate.body?.code];
  if (
    codes.some(
      (code) =>
        typeof code === "string" &&
        /^(?:BANNED_USER|ACCOUNT_BLOCKED)$/i.test(code.trim())
    )
  ) {
    return true;
  }
  const messages = [candidate.message, candidate.body?.message];
  return messages.some(
    (message) =>
      typeof message === "string" &&
      /\b(?:banned|blocked)\b|account\s+(?:is\s+)?(?:banned|blocked)/i.test(
        message
      )
  );
}
