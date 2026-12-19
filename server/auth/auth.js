import { admin } from "better-auth/plugins";
import { betterAuth } from "better-auth";
import { mongodbAdapter } from "@better-auth/mongo-adapter";
import { MongoClient } from "mongodb";
import { createAuthOptions, getMongoClientOptions, getServerConfig } from "./config.js";
import {
  createEmailVerificationAdapterFromConfig,
  emailAdapterIsConfigured,
} from "./email-verification.js";
import { createInvitationRepository } from "../invitations/repository.js";
import { getBetterAuthAdminOptions } from "./role-permissions.js";
import { createSignupGateHooks } from "./signup-gate.js";

export const config = getServerConfig();
export const mongoClient = new MongoClient(config.mongoUri, getMongoClientOptions());
export const database = mongoClient.db(config.databaseName);

export const emailVerificationAdapter =
  createEmailVerificationAdapterFromConfig(config);

// Separate repository instance used only by the signup gate resolver to load
// the reserved invitation by redemption ID. It performs reads only.
const signupGateRepository = createInvitationRepository({
  invitations: database.collection("user_invitations"),
  operations: database.collection("invitation_operations"),
  rateLimits: database.collection("invitation_rate_limits"),
});
const signupGate = createSignupGateHooks({
  requireVerifiedEmail: emailAdapterIsConfigured(emailVerificationAdapter),
  resolveReservation: async (context) => {
    try {
      return await signupGateRepository.findByRedemptionId(context.redemptionId);
    } catch {
      return null;
    }
  },
});

export const auth = betterAuth(
  createAuthOptions(config, mongodbAdapter(database, { client: mongoClient }), {
    adminPlugin: admin,
    adminPluginOptions: getBetterAuthAdminOptions(),
    signupGate,
    emailVerificationAdapter,
  })
);
