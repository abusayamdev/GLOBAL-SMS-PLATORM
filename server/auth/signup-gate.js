import { AsyncLocalStorage } from "node:async_hooks";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { isRole } from "./role-permissions.js";

// Fail-closed gate for Better Auth account creation (verified against 1.7.31).
// Public sign-up is relaxed only inside an invitation redemption: the
// redemption service runs auth.api.signUpEmail within this AsyncLocalStorage
// context after atomically reserving the invitation. Every other user-creation
// path (direct HTTP sign-up, Admin createUser, any future internal caller)
// has no context here and is rejected. This uses only documented Better Auth
// hooks (hooks.before and databaseHooks); it does not touch internal APIs.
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

export function createSignupGateHooks({ resolveReservation, now = Date.now } = {}) {
  if (typeof resolveReservation !== "function") {
    throw new TypeError("Signup gate requires a reservation resolver.");
  }

  const beforeHook = createAuthMiddleware(async (ctx) => {
    if (ctx.path !== "/sign-up/email") return;
    const context = getSignupContext();
    if (!context) throw invitationRequiredError();
    const body = ctx.body ?? {};
    const email =
      typeof body.email === "string" ? body.email.trim().toLowerCase() : null;
    if (!email || email !== context.emailNormalized) {
      throw invitationRequiredError();
    }
    // The privileged fields must never arrive from the signup caller; the
    // role is taken from the reserved invitation record in the DB hook below.
    for (const field of ["role", "banned", "banReason", "banExpires", "emailVerified"]) {
      if (Object.hasOwn(body, field)) throw invitationRequiredError();
    }
  });

  const databaseHooks = {
    user: {
      create: {
        before: async (user) => {
          const context = getSignupContext();
          if (!context) return false;
          const emailNormalized =
            typeof user?.email === "string" ? user.email.trim().toLowerCase() : null;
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
            if (!user || user.emailVerified !== true || user.banned === true) {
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
