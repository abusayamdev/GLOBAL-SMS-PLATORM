import { APIError, createAuthMiddleware } from "better-auth/api";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "./config.js";

// Fail-closed gate for Better Auth account creation (verified against 1.7.31).
// Public registration is served by the documented Better Auth sign-up
// endpoint. The endpoint hook rejects privileged input fields and validates
// name/email/password server-side; the database hook forces role "user" and
// safe defaults on that endpoint only. Every other user-creation path (Admin
// createUser, internal callers) stays rejected. Uses only documented Better
// Auth hooks (hooks.before and databaseHooks); no internal APIs.
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const PRIVILEGED_SIGNUP_FIELDS = [
  "role",
  "banned",
  "banReason",
  "banExpires",
  "emailVerified",
];

function invalidSignupField(code, message) {
  return APIError.from("BAD_REQUEST", { message, code });
}

function privilegedFieldPresent(body) {
  return PRIVILEGED_SIGNUP_FIELDS.some((field) => Object.hasOwn(body, field));
}

export function createSignupGateHooks({
  requireVerifiedEmail = true,
  onSessionCreated,
} = {}) {
  const beforeHook = createAuthMiddleware(async (ctx) => {
    if (ctx.path !== "/sign-up/email") return;
    const body = ctx.body ?? {};
    if (privilegedFieldPresent(body)) {
      throw APIError.from("BAD_REQUEST", {
        message: "Registration cannot assign roles or account privileges.",
        code: "ROLE_NOT_ALLOWED",
      });
    }
    // Explicit server-side validation for public registration input. Better
    // Auth validates email/password too, but its schema accepts an empty name.
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name || name.length > 100) {
      throw invalidSignupField(
        "INVALID_NAME",
        "Name must be 1 to 100 characters."
      );
    }
    const rawEmail = typeof body.email === "string" ? body.email.trim() : "";
    if (rawEmail.length > 254 || !EMAIL_PATTERN.test(rawEmail)) {
      throw invalidSignupField("INVALID_EMAIL", "A valid email address is required.");
    }
    if (
      typeof body.password !== "string" ||
      body.password.length < PASSWORD_MIN_LENGTH ||
      body.password.length > PASSWORD_MAX_LENGTH
    ) {
      throw invalidSignupField(
        "INVALID_PASSWORD",
        `Password must be ${PASSWORD_MIN_LENGTH} to ${PASSWORD_MAX_LENGTH} characters.`
      );
    }
  });

  const databaseHooks = {
    user: {
      create: {
        before: async (user, endpointContext) => {
          const emailNormalized =
            typeof user?.email === "string" ? user.email.trim().toLowerCase() : null;
          // Public registration only: force the default role and safe
          // defaults on the sign-up endpoint. Any other creation path
          // (Admin createUser, internal callers) stays blocked.
          if (endpointContext?.path !== "/sign-up/email" || !emailNormalized) {
            return false;
          }
          return {
            data: {
              ...user,
              name: typeof user.name === "string" ? user.name.trim() : user.name,
              role: "user",
              banned: false,
              banReason: null,
              banExpires: null,
              emailVerified: false,
            },
          };
        },
      },
    },
    session: {
      create: {
        before: async (session, context) => {
          try {
            const internalAdapter = context?.context?.internalAdapter;
            if (!internalAdapter?.findUserById) return false;
            const user = await internalAdapter.findUserById(session.userId);
            if (!user || user.banned === true) {
              return false;
            }
            if (requireVerifiedEmail && user.emailVerified !== true) {
              return false;
            }
            return;
          } catch {
            return false;
          }
        },
        ...(typeof onSessionCreated === "function"
          ? {
              after: async (session) => {
                try {
                  await onSessionCreated(session);
                } catch {
                  // Login metadata is best-effort and must not fail sign-in.
                }
              },
            }
          : {}),
      },
    },
  };

  return Object.freeze({ beforeHook, databaseHooks });
}
