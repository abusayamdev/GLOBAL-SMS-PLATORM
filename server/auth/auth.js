import { admin } from "better-auth/plugins";
import { betterAuth } from "better-auth";
import { mongodbAdapter } from "@better-auth/mongo-adapter";
import { MongoClient, ObjectId } from "mongodb";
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

async function recordLoginMetadata(session) {
  try {
    const userId = session?.userId;
    if (!userId) return;
    let filter;
    if (userId instanceof ObjectId) {
      filter = { _id: userId };
    } else if (typeof userId === "string") {
      filter = /^[a-f0-9]{24}$/i.test(userId)
        ? { $or: [{ _id: userId }, { _id: new ObjectId(userId) }] }
        : { _id: userId };
    } else {
      return;
    }
    await database.collection("user").updateOne(filter, {
      $set: { lastLoginAt: new Date() },
      $inc: { loginCount: 1 },
    });
  } catch {
    // Best-effort metadata only; never block a valid authenticated session.
  }
}

const signupGate = createSignupGateHooks({
  requireVerifiedEmail: emailAdapterIsConfigured(emailVerificationAdapter),
  onSessionCreated: recordLoginMetadata,
});

export const auth = betterAuth(
  createAuthOptions(config, mongodbAdapter(database, { client: mongoClient }), {
    adminPlugin: admin,
    adminPluginOptions: getBetterAuthAdminOptions(),
    signupGate,
    emailVerificationAdapter,
  })
);
