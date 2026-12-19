import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { MongoClient } from "mongodb";
import { createInvitationToken } from "../../invitations/token.js";
import { createInvitationRepository } from "../../invitations/repository.js";

const REQUIRED_SETTINGS = [
  "INVITATION_TEST_MONGODB_URI",
  "INVITATION_TEST_DB_NAME",
  "INVITATION_TEST_ALLOWED_HOST",
  "INVITATION_TEST_REPLICA_SET",
  "INVITATION_TEST_ENABLE_WRITES",
  "INVITATION_TEST_CONFIRM_DISPOSABLE",
];
const TEST_CONFIRMATION = "I_CONFIRM_DISPOSABLE_INVITATION_TEST_DATABASE";
const COLLECTIONS = [
  "user_invitations",
  "invitation_operations",
  "invitation_rate_limits",
  "audit_events",
];

function getIntegrationConfig(env) {
  const provided = REQUIRED_SETTINGS.filter((name) => env[name] !== undefined);
  if (provided.length === 0) return null;
  const missing = REQUIRED_SETTINGS.filter((name) => !env[name]?.trim());
  if (missing.length) {
    throw new Error(`Missing dedicated invitation test settings: ${missing.join(", ")}`);
  }
  if (
    env.INVITATION_TEST_ENABLE_WRITES !== "1" ||
    env.INVITATION_TEST_CONFIRM_DISPOSABLE !== TEST_CONFIRMATION ||
    env.NODE_ENV === "production"
  ) {
    throw new Error("Invitation integration writes require explicit non-production confirmation.");
  }
  const databaseName = env.INVITATION_TEST_DB_NAME;
  if (!/^global_sms_(?:poc|test|dev)(?:_[a-z0-9_]+)?$/.test(databaseName)) {
    throw new Error("Invitation integration database name is not disposable-test-prefixed.");
  }
  if (env.MONGODB_DB_NAME && env.MONGODB_DB_NAME === databaseName) {
    throw new Error("Invitation integration database matches the configured application database.");
  }

  let uri;
  try {
    uri = new URL(env.INVITATION_TEST_MONGODB_URI);
  } catch {
    throw new Error("Dedicated invitation integration URI is invalid.");
  }
  if (!["mongodb:", "mongodb+srv:"].includes(uri.protocol)) {
    throw new Error("Dedicated invitation integration URI protocol is invalid.");
  }
  if (uri.hostname.toLowerCase() !== env.INVITATION_TEST_ALLOWED_HOST.toLowerCase()) {
    throw new Error("Dedicated invitation integration host does not match the pinned host.");
  }
  const uriDatabase = decodeURIComponent(uri.pathname.replace(/^\/+/, ""));
  if (uriDatabase && uriDatabase !== databaseName) {
    throw new Error("Dedicated invitation integration database does not match the URI.");
  }
  if (env.MONGODB_URI) {
    try {
      if (
        new URL(env.MONGODB_URI).hostname.toLowerCase() ===
        uri.hostname.toLowerCase()
      ) {
        throw new Error("Invitation test host matches the configured application MongoDB host.");
      }
    } catch (error) {
      if (error.message.includes("matches the configured application")) throw error;
      throw new Error("Configured application MongoDB URI is invalid.");
    }
  }
  return {
    uri: env.INVITATION_TEST_MONGODB_URI,
    databaseName,
    host: uri.hostname.toLowerCase(),
    replicaSet: env.INVITATION_TEST_REPLICA_SET,
  };
}

const integrationConfig = getIntegrationConfig(process.env);
let client;
let repository;
let database;

describe(
  "isolated MongoDB invitation repository integration",
  { skip: integrationConfig === null },
  () => {
    before(async () => {
      client = new MongoClient(integrationConfig.uri, {
        appName: "global-sms-invitation-integration-test",
        connectTimeoutMS: 10_000,
        serverSelectionTimeoutMS: 10_000,
      });
      await client.connect();
      const hello = await client.db("admin").command({ hello: 1 });
      if (
        hello.setName !== integrationConfig.replicaSet ||
        hello.isWritablePrimary !== true ||
        !Number.isInteger(hello.maxWireVersion) ||
        hello.maxWireVersion < 7
      ) {
        throw new Error("Target is not the explicitly configured writable replica set.");
      }

      database = client.db(integrationConfig.databaseName);
      const existing = await database
        .listCollections({}, { nameOnly: true })
        .toArray();
      const existingNames = new Set(existing.map((collection) => collection.name));
      if (COLLECTIONS.some((name) => existingNames.has(name))) {
        throw new Error(
          "Disposable integration database already contains invitation test collections."
        );
      }

      repository = createInvitationRepository({
        invitations: database.collection("user_invitations"),
        operations: database.collection("invitation_operations"),
        rateLimits: database.collection("invitation_rate_limits"),
      });
      await repository.ensureIndexes();
    });

    after(async () => {
      if (client) await client.close();
    });

    it("enforces unique active email and single-winner concurrent token rotation", async () => {
      const { tokenHash: firstHash } = createInvitationToken();
      const inserted = await repository.insertInvitation({
        emailNormalized: "replica-set-test@example.test",
        assignedRole: "viewer",
        tokenHash: firstHash,
        status: "pending",
        stateVersion: 0,
        createdAt: new Date(),
        updatedAt: new Date(),
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
        createdBy: "isolated-integration-test",
      });

      await assert.rejects(
        repository.insertInvitation({
          emailNormalized: "replica-set-test@example.test",
          assignedRole: "operator",
          tokenHash: createInvitationToken().tokenHash,
          status: "pending",
          stateVersion: 0,
          createdAt: new Date(),
          updatedAt: new Date(),
          expiresAt: new Date(Date.now() + 60 * 60 * 1000),
          createdBy: "isolated-integration-test",
        }),
        { code: 11000 }
      );

      const now = new Date();
      const candidates = [
        createInvitationToken(),
        createInvitationToken(),
      ];
      const updates = await Promise.all(
        candidates.map(({ tokenHash }) =>
          repository.rotatePendingToken({
            id: inserted._id,
            expectedVersion: 0,
            tokenHash,
            expiresAt: new Date(now.getTime() + 60 * 60 * 1000),
            now,
          })
        )
      );
      assert.equal(updates.filter(Boolean).length, 1);

      const stored = await repository.findById(inserted._id.toString());
      assert.equal(stored.stateVersion, 1);
      assert.equal(candidates.some((candidate) => candidate.tokenHash === stored.tokenHash), true);
      assert.notEqual(stored.tokenHash, firstHash);
    });

    it("allows exactly one concurrent redemption claim and records the created user", async () => {
      const { tokenHash } = createInvitationToken();
      const createdAt = new Date();
      const inserted = await repository.insertInvitation({
        emailNormalized: "replica-set-redeem@example.test",
        assignedRole: "operator",
        tokenHash,
        status: "pending",
        stateVersion: 0,
        createdAt,
        updatedAt: createdAt,
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
        createdBy: "isolated-integration-test",
      });

      const now = new Date();
      const claims = await Promise.all(
        ["claim-a", "claim-b"].map((redemptionId) =>
          repository.transition({
            id: inserted._id,
            from: "pending",
            to: "redeeming",
            expectedVersion: 0,
            now,
            redemptionId,
            fields: {
              redemptionId,
              redeemingAt: now,
              redemptionLeaseExpiresAt: new Date(now.getTime() + 600_000),
              redemptionIdempotencyKeyHash: "set-redemption-created-user",
              redemptionRequestId: `integration-${redemptionId}`,
            },
          })
        )
      );
      assert.equal(claims.filter(Boolean).length, 1);
      const winner = claims.find(Boolean);

      const byRedemption = await repository.findByRedemptionId(
        winner.redemptionId
      );
      assert.equal(byRedemption._id.toString(), inserted._id.toString());

      const recorded = await repository.setRedemptionCreatedUser({
        id: inserted._id,
        redemptionId: winner.redemptionId,
        userId: "integration-created-user",
        now: new Date(),
      });
      assert.equal(recorded.createdUserId, "integration-created-user");
      assert.equal(recorded.status, "redeeming");

      const wrongRedemption = await repository.setRedemptionCreatedUser({
        id: inserted._id,
        redemptionId: "not-the-winner",
        userId: "integration-other-user",
        now: new Date(),
      });
      assert.equal(wrongRedemption, null);
    });
  }
);
