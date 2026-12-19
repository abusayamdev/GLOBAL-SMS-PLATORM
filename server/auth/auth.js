import { admin } from "better-auth/plugins";
import { betterAuth } from "better-auth";
import { mongodbAdapter } from "@better-auth/mongo-adapter";
import { MongoClient } from "mongodb";
import { createAuthOptions, getMongoClientOptions, getServerConfig } from "./config.js";
import {
  createEmailVerificationAdapterFromConfig,
  emailAdapterIsConfigured,
} from "./email-verification.js";
import { getBetterAuthAdminOptions } from "./role-permissions.js";
import { createSignupGateHooks } from "./signup-gate.js";

export const config = getServerConfig();
// A single validated target is used by both the Better Auth MongoDB adapter
// and the application readiness/session paths; there is no fallback database.
export const databaseTarget = Object.freeze({
  environment: config.databaseEnvironment,
  databaseName: config.databaseName,
});
export const mongoClient = new MongoClient(config.mongoUri, getMongoClientOptions());
export const database = mongoClient.db(config.databaseName);

export const emailVerificationAdapter =
  createEmailVerificationAdapterFromConfig(config);

const signupGate = createSignupGateHooks({
  requireVerifiedEmail: emailAdapterIsConfigured(emailVerificationAdapter),
});

export const auth = betterAuth(
  createAuthOptions(config, mongodbAdapter(database, { client: mongoClient }), {
    adminPlugin: admin,
    adminPluginOptions: getBetterAuthAdminOptions(),
    signupGate,
    emailVerificationAdapter,
  })
);
