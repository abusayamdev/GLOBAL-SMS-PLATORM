import express from "express";
import { fileURLToPath } from "node:url";
import { fromNodeHeaders, toNodeHandler } from "better-auth/node";
import { isAPIError } from "better-auth/api";
import { auth, config, database, emailVerificationAdapter } from "./auth/auth.js";
import { isClientError } from "./auth/authorization-middleware.js";
import { emailAdapterIsConfigured } from "./auth/email-verification.js";
import {
  resolveAuthenticatedIdentity,
  resolveClientIdentity,
  resolveTokenIdentity,
} from "./auth/client-identity.js";
import { createDatabaseReadiness } from "./auth/readiness.js";
import { createUserRepository } from "./auth/user-repository.js";
import { createApp } from "./app.js";
import { createInvitationAuditRepository } from "./invitations/audit-repository.js";
import { createInvitationRateLimiter } from "./invitations/rate-limiter.js";
import {
  createRecoveryService,
  createRedemptionService,
} from "./invitations/redemption-service.js";
import { createInvitationRepository } from "./invitations/repository.js";
import { createInvitationService } from "./invitations/service.js";

const invitationRepository = createInvitationRepository({
  invitations: database.collection("user_invitations"),
  operations: database.collection("invitation_operations"),
  rateLimits: database.collection("invitation_rate_limits"),
});
const redemptionLeaseMs = config.invitationRedemptionLeaseMinutes * 60 * 1000;
const invitationService = createInvitationService({
  repository: invitationRepository,
  audit: createInvitationAuditRepository({
    collection: database.collection("audit_events"),
  }),
  trustedOrigin: config.frontendOrigin,
  expirationHours: config.invitationExpirationHours,
  redemptionLeaseMs,
});
const userRepository = createUserRepository({
  users: database.collection("user"),
});
const databaseReadiness = createDatabaseReadiness({
  database,
  invitationRepository,
});
const platformIdentityOptions = {
  trustPlatformHeaders: config.trustPlatformClientIp,
};
const redemptionService = createRedemptionService({
  invitationService,
  repository: invitationRepository,
  userRepository,
  authApi: {
    signUpEmail: ({ body, headers }) => auth.api.signUpEmail({ body, headers }),
    sendVerificationEmail: ({ body, headers }) =>
      auth.api.sendVerificationEmail({ body, headers }),
  },
  emailVerificationAdapter,
  trustedOrigin: config.frontendOrigin,
  redemptionLeaseMs,
  ensureDatabaseReady: () => databaseReadiness.ensureReady(),
});
const recoveryService = createRecoveryService({
  invitationService,
  repository: invitationRepository,
  userRepository,
  authApi: {
    sendVerificationEmail: ({ body, headers }) =>
      auth.api.sendVerificationEmail({ body, headers }),
  },
  emailVerificationAdapter,
  trustedOrigin: config.frontendOrigin,
  redemptionLeaseMs,
  ensureDatabaseReady: () => databaseReadiness.ensureReady(),
});
const invitationRateLimiters = {
  read: createInvitationRateLimiter({
    collection: database.collection("invitation_rate_limits"),
    namespace: "admin-read",
    limit: 60,
    keyForRequest: resolveAuthenticatedIdentity,
  }),
  sensitive: createInvitationRateLimiter({
    collection: database.collection("invitation_rate_limits"),
    namespace: "admin-mutation",
    limit: 5,
    keyForRequest: resolveAuthenticatedIdentity,
  }),
  validate: createInvitationRateLimiter({
    collection: database.collection("invitation_rate_limits"),
    namespace: "public-validation",
    limit: 10,
    keyForRequest: (request) => resolveClientIdentity(request, platformIdentityOptions),
  }),
  validateToken: createInvitationRateLimiter({
    collection: database.collection("invitation_rate_limits"),
    namespace: "public-validation-token",
    limit: 10,
    keyForRequest: (request) => resolveTokenIdentity(request, platformIdentityOptions),
  }),
  signup: createInvitationRateLimiter({
    collection: database.collection("invitation_rate_limits"),
    namespace: "public-signup",
    limit: 5,
    keyForRequest: (request) => resolveClientIdentity(request, platformIdentityOptions),
  }),
  signupToken: createInvitationRateLimiter({
    collection: database.collection("invitation_rate_limits"),
    namespace: "public-signup-token",
    limit: 5,
    keyForRequest: (request) => resolveTokenIdentity(request, platformIdentityOptions),
  }),
};

const app = createApp({
  authHandler: toNodeHandler(auth),
  getSession: (request) =>
    auth.api.getSession({ headers: fromNodeHeaders(request.headers) }),
  frontendOrigin: config.frontendOrigin,
  invitationService,
  invitationRateLimiters,
  redemptionService,
  recoveryService,
  requireEmailVerified: emailAdapterIsConfigured(emailVerificationAdapter),
  verifyPassword: async (request, password) => {
    try {
      const result = await auth.api.verifyPassword({
        body: { password },
        headers: fromNodeHeaders(request.headers),
      });
      return result.status === true;
    } catch (error) {
      // Better Auth APIError carries the numeric status in `statusCode`
      // (its `status` is a string name). Only client errors mean the
      // credentials/session were rejected; anything else is unexpected
      // and must propagate fail-closed rather than masquerade as a
      // password mismatch.
      if (isAPIError(error) && isClientError(error)) {
        return false;
      }
      throw error;
    }
  },
});

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const port = Number(process.env.PORT) || 3001;
  app.listen(port, () => {
    console.log(`API listening on port ${port}`);
  });
}

export default app;
