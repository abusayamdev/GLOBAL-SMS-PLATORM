import { AsyncLocalStorage } from "node:async_hooks";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "./config.js";
import { isRole } from "./role-permissions.js";

// Fail-closed gate for Better Auth account creation (verified against 1.7.31).
// Phase 1.1: ordinary public sign-up is allowed on the sign-up endpoint
// itself, with the role forced server-side to "user" by the database hook
// below and privileged input fields rejected by the endpoint hook. The
// legacy invitation redemption path (AsyncLocalStorage reservation context
// from the redemption service) keeps its stricter reservation checks.
// Every other user-creation path (Admin createUser, any future internal
// caller) has neither context and is rejected. This uses only documented
// Better Auth hooks (hooks.before and databaseHooks); no internal APIs.
const signupContext = new AsyncLocalStorage();

export function runWithSignupContext(context, fn) {
  return signupContext.run(context, fn);
}

export function getSignupContext() {
  return signupContext.getStore() ?? null;
}

function invitationRequiredError() {
  return APIError.from("FORBIDDEN", {
    message: "Account creation requires a valid invitation.",
    code: "INVITATION_REQUIRED",
  });
}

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
  resolveReservation,
  requireVerifiedEmail = true,
  now = Date.now,
} = {}) {
  if (typeof resolveReservation !== "function") {
    throw new TypeError("Signup gate requires a reservation resolver.");
  }

  const beforeHook = createAuthMiddleware(async (ctx) => {
    if (ctx.path !== "/sign-up/email") return;
    const body = ctx.body ?? {};
    // Privileged fields must never arrive from any signup caller. On the
    // public path the role is forced to "user" by the database hook; on
    // the legacy reservation path it comes from the invitation record.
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
    const context = getSignupContext();
    if (!context) return;
    const email =
      typeof body.email === "string" ? body.email.trim().toLowerCase() : null;
    if (!email || email !== context.emailNormalized) {
      throw invitationRequiredError();
    }
  });

  const databaseHooks = {
    user: {
      create: {
        before: async (user, endpointContext) => {
          const context = getSignupContext();
          const emailNormalized =
            typeof user?.email === "string" ? user.email.trim().toLowerCase() : null;
          if (!context) {
            // Public registration path only: force the default role and
            // safe defaults on the sign-up endpoint. Any other creation
            // path (Admin createUser, internal callers) stays blocked.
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
          }
          if (!emailNormalized || emailNormalized !== context.emailNormalized) {
            return false;
          }
          let invitation;
          try {
            invitation = await resolveReservation(context);
          } catch {
            return false;
          }
          const usableNow = now();
          if (
            !invitation ||
            invitation.status !== "redeeming" ||
            invitation.redemptionId !== context.redemptionId ||
            invitation.emailNormalized !== emailNormalized ||
            !isRole(invitation.assignedRole) ||
            (invitation.expiresAt instanceof Date &&
              invitation.expiresAt.getTime() <= usableNow) ||
            (invitation.redemptionLeaseExpiresAt instanceof Date &&
              invitation.redemptionLeaseExpiresAt.getTime() <= usableNow)
          ) {
            return false;
          }
          return {
            data: {
              ...user,
              role: invitation.assignedRole,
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
      },
    },
  };

  return Object.freeze({ beforeHook, databaseHooks });
}
