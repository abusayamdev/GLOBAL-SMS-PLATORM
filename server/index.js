import express from "express";
import { fileURLToPath } from "node:url";
import { fromNodeHeaders, toNodeHandler } from "better-auth/node";
import { isAPIError } from "better-auth/api";
import { auth, config, database, emailVerificationAdapter } from "./auth/auth.js";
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
});
const invitationRateLimiters = {
  read: createInvitationRateLimiter({
    collection: database.collection("invitation_rate_limits"),
    namespace: "admin-read",
    limit: 60,
    keyForRequest: (request) => request.authContext?.user?.id,
  }),
  sensitive: createInvitationRateLimiter({
    collection: database.collection("invitation_rate_limits"),
    namespace: "admin-mutation",
    limit: 5,
    keyForRequest: (request) => request.authContext?.user?.id,
  }),
  validate: createInvitationRateLimiter({
    collection: database.collection("invitation_rate_limits"),
    namespace: "public-validation",
    limit: 10,
    keyForRequest: (request) => request.ip,
  }),
  signup: createInvitationRateLimiter({
    collection: database.collection("invitation_rate_limits"),
    namespace: "public-signup",
    limit: 5,
    keyForRequest: (request) => request.ip,
  }),
};

const app = createApp({
  authHandler: toNodeHandler(auth),
  getSession: (request) =>
    auth.api.getSession({ headers: fromNodeHeaders(request.headers) }),
  legacyAdminEmail: config.legacyAdminEmail,
  frontendOrigin: config.frontendOrigin,
  invitationService,
  invitationRateLimiters,
  redemptionService,
  recoveryService,
  verifyPassword: async (request, password) => {
    try {
      const result = await auth.api.verifyPassword({
        body: { password },
        headers: fromNodeHeaders(request.headers),
      });
      return result.status === true;
    } catch (error) {
      if (isAPIError(error) && error.status >= 400 && error.status < 500) {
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
