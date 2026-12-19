import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { MongoClient, MongoServerError, ObjectId } from "mongodb";
import { betterAuth } from "better-auth";
import { mongodbAdapter } from "@better-auth/mongo-adapter";
import { admin } from "better-auth/plugins";
import { createAccessControl } from "better-auth/plugins/access";

const REQUIRED_ENV = [
  "BETTER_AUTH_POC_MONGODB_URI",
  "BETTER_AUTH_POC_DB_NAME",
  "BETTER_AUTH_POC_ALLOWED_HOST",
  "BETTER_AUTH_POC_EXPECTED_REPLICA_SET",
  "BETTER_AUTH_POC_ENABLE_WRITES",
  "BETTER_AUTH_POC_CONFIRM_DISPOSABLE_DB",
];
const CONFIRMATION = "I_CONFIRM_DISPOSABLE_TEST_DATABASE";
const DB_NAME_PATTERN = /^global_sms_poc_[a-z0-9_]{3,48}$/;
const PASSWORD = randomBytes(32).toString("base64url");

class PocFailure extends Error {
  constructor() {
    super("Injected PoC failure");
    this.name = "PocFailure";
  }
}

class InvitationRejected extends Error {
  constructor() {
    super("Invitation was not redeemable");
    this.name = "InvitationRejected";
  }
}

function readConfig() {
  const missing = REQUIRED_ENV.filter((key) => !process.env[key]);
  if (missing.length) {
    throw new Error(`Missing dedicated PoC configuration: ${missing.join(", ")}`);
  }

  const databaseName = process.env.BETTER_AUTH_POC_DB_NAME;
  const allowedHost = process.env.BETTER_AUTH_POC_ALLOWED_HOST.toLowerCase();
  const uri = process.env.BETTER_AUTH_POC_MONGODB_URI;

  if (!DB_NAME_PATTERN.test(databaseName)) {
    throw new Error("PoC database name must match global_sms_poc_<lowercase_id>.");
  }
  if (process.env.BETTER_AUTH_POC_ENABLE_WRITES !== "1") {
    throw new Error("Explicit PoC write opt-in is missing.");
  }
  if (process.env.BETTER_AUTH_POC_CONFIRM_DISPOSABLE_DB !== CONFIRMATION) {
    throw new Error("Disposable database confirmation is missing.");
  }

  let parsed;
  try {
    parsed = new URL(uri);
  } catch {
    throw new Error("Dedicated PoC MongoDB URI is invalid.");
  }
  if (!["mongodb:", "mongodb+srv:"].includes(parsed.protocol)) {
    throw new Error("Dedicated PoC URI must use MongoDB protocol.");
  }
  if (parsed.hostname.toLowerCase() !== allowedHost) {
    throw new Error("PoC URI host does not exactly match the pinned host.");
  }

  const uriDatabase = decodeURIComponent(parsed.pathname.replace(/^\/+/, ""));
  if (uriDatabase && uriDatabase !== databaseName) {
    throw new Error("PoC URI database does not match the explicit database name.");
  }

  const existingUri = process.env.MONGODB_URI;
  if (existingUri) {
    try {
      if (new URL(existingUri).hostname.toLowerCase() === parsed.hostname.toLowerCase()) {
        throw new Error("PoC host matches the configured application MongoDB host.");
      }
    } catch (error) {
      if (error.message === "PoC host matches the configured application MongoDB host.") {
        throw error;
      }
      throw new Error("Configured application MongoDB URI could not be safely compared.");
    }
  }
  if (process.env.MONGODB_DB_NAME === databaseName) {
    throw new Error("PoC database matches the configured application database.");
  }

  return {
    uri,
    databaseName,
    expectedReplicaSet: process.env.BETTER_AUTH_POC_EXPECTED_REPLICA_SET,
  };
}

function createSchemaPlugin() {
  return {
    id: "atomic-invitation-poc-schema",
    schema: {
      pocInvitation: {
        modelName: "pocInvitation",
        fields: {
          tokenHash: { type: "string", unique: true },
          email: { type: "string" },
          assignedRole: { type: "string" },
          status: { type: "string" },
          expiresAt: { type: "date" },
          createdAt: { type: "date" },
          consumedAt: { type: "date", required: false },
        },
      },
      pocAudit: {
        modelName: "pocAudit",
        fields: {
          eventId: { type: "string", unique: true },
          eventType: { type: "string" },
          targetId: { type: "string" },
          actor: { type: "string" },
          createdAt: { type: "date" },
        },
      },
    },
  };
}

function createRoles() {
  const statements = {
    user: [
      "create",
      "list",
      "set-role",
      "ban",
      "impersonate",
      "delete",
      "set-password",
      "set-email",
      "set-phone",
      "get",
      "update",
    ],
    session: ["list", "revoke", "delete"],
  };
  const access = createAccessControl(statements);
  return {
    access,
    roles: {
      super_admin: access.newRole({
        user: [
          "create",
          "list",
          "set-role",
          "ban",
          "impersonate",
          "delete",
          "set-password",
          "set-email",
          "set-phone",
          "get",
          "update",
        ],
        session: ["list", "revoke", "delete"],
      }),
      viewer: access.newRole({ user: [], session: [] }),
    },
  };
}

function sleep(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function waitForUniqueIndex(database, collectionName, field) {
  const end = Date.now() + 30000;
  while (Date.now() < end) {
    try {
      const indexes = await database.collection(collectionName).listIndexes().toArray();
      if (indexes.some((index) => index.key?.[field] === 1 && index.unique === true)) {
        return;
      }
    } catch (error) {
      if (error.code !== 26 && error.codeName !== "NamespaceNotFound") {
        throw error;
      }
    }
    await sleep(250);
  }
  throw new Error("A required unique index was not created before timeout.");
}

function hashToken(token) {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

function makeBarrier(parties) {
  let arrived = 0;
  let release;
  const promise = new Promise((resolve) => {
    release = resolve;
  });
  return async () => {
    arrived += 1;
    if (arrived >= parties) release();
    await promise;
  };
}

async function run() {
  const config = readConfig();
  const client = new MongoClient(config.uri, {
    appName: "global-sms-phase-2-4-invitation-poc",
    connectTimeoutMS: 10000,
    serverSelectionTimeoutMS: 10000,
  });

  try {
    await client.connect();
    const hello = await client.db("admin").command({ hello: 1 });
    if (
      typeof hello.setName !== "string" ||
      hello.setName !== config.expectedReplicaSet ||
      hello.isWritablePrimary !== true ||
      !Number.isInteger(hello.maxWireVersion) ||
      hello.maxWireVersion < 7
    ) {
      throw new Error("MongoDB did not positively identify as the expected writable replica set.");
    }

    const database = client.db(config.databaseName);
    const roleConfig = createRoles();
    const auth = betterAuth({
      baseURL: "http://localhost:3000",
      database: mongodbAdapter(database, { client }),
      emailAndPassword: {
        enabled: true,
        disableSignUp: true,
        requireEmailVerification: true,
      },
      logger: { disabled: true },
      secret: randomBytes(32).toString("base64url"),
      plugins: [
        admin({
          ac: roleConfig.access,
          roles: roleConfig.roles,
          defaultRole: "viewer",
          adminRoles: ["super_admin"],
        }),
        createSchemaPlugin(),
      ],
    });

    const context = await auth.$context;
    const adapter = context.adapter;
    const require = createRequire(import.meta.resolve("better-auth"));
    const transactionModuleUrl = pathToFileURL(
      require.resolve("@better-auth/core/context"),
    ).href;
    const transactionContext = await import(transactionModuleUrl);
    if (
      typeof transactionContext.runWithTransaction !== "function" ||
      typeof transactionContext.getCurrentAdapter !== "function"
    ) {
      throw new Error("Installed Better Auth transaction context helpers are unavailable.");
    }

    await Promise.all([
      waitForUniqueIndex(database, "user", "email"),
      waitForUniqueIndex(database, "pocInvitation", "tokenHash"),
      waitForUniqueIndex(database, "pocAudit", "eventId"),
    ]);

    const runId = randomUUID();
    const emailFor = (label) => `${runId}-${label}@example.com`;
    const inviteFor = async (label, options = {}) => {
      const token = randomBytes(32).toString("base64url");
      const invitation = await adapter.create({
        model: "pocInvitation",
        data: {
          tokenHash: hashToken(token),
          email: options.email ?? emailFor(label),
          assignedRole: options.role ?? "viewer",
          status: options.status ?? "pending",
          expiresAt: options.expiresAt ?? new Date(Date.now() + 60 * 60 * 1000),
          createdAt: new Date(),
        },
      });
      return { invitation, token };
    };

    let injectedRetryCount = 0;
    const redeem = async (token, options = {}) => {
      const tokenHash = hashToken(token);
      return transactionContext.runWithTransaction(adapter, async () => {
        const transactionAdapter = await transactionContext.getCurrentAdapter(adapter);
        const invitation = await transactionAdapter.findOne({
          model: "pocInvitation",
          where: [{ field: "tokenHash", value: tokenHash }],
        });
        if (
          !invitation ||
          invitation.status !== "pending" ||
          new Date(invitation.expiresAt).getTime() <= Date.now()
        ) {
          throw new InvitationRejected();
        }

        if (options.afterRead) await options.afterRead();

        const consumed = await transactionAdapter.updateMany({
          model: "pocInvitation",
          where: [
            { field: "id", value: invitation.id },
            { field: "status", value: "pending" },
            { field: "expiresAt", operator: "gt", value: new Date() },
          ],
          update: { status: "consumed", consumedAt: new Date() },
        });
        if (consumed !== 1) throw new InvitationRejected();
        if (options.failAfterConsumption) throw new PocFailure();

        const created = await auth.api.createUser({
          body: {
            email: invitation.email,
            name: "Disposable PoC User",
            password: PASSWORD,
            role: invitation.assignedRole,
          },
        });
        if (!created?.user?.id) throw new Error("Better Auth did not return a created user.");
        options.captureUserId?.(created.user.id);
        if (options.failAfterUserCreation) throw new PocFailure();

        await transactionAdapter.create({
          model: "pocAudit",
          data: {
            eventId: `invitation-redeemed:${invitation.id}`,
            eventType: "invitation_redeemed",
            targetId: created.user.id,
            actor: "poc-super-admin",
            createdAt: new Date(),
          },
        });
        if (options.failAfterAudit) throw new PocFailure();
        if (options.forceRetry && injectedRetryCount++ === 0) {
          const error = new MongoServerError({ message: "Injected transient transaction error." });
          error.addErrorLabel("TransientTransactionError");
          throw error;
        }
        return { invitation, user: created.user };
      });
    };

    const assertNoPartialRedemption = async (invitation, email, userId) => {
      const [storedInvitation, user, audit] = await Promise.all([
        database.collection("pocInvitation").findOne({ _id: new ObjectId(invitation.id) }),
        database.collection("user").findOne({ email }),
        database.collection("pocAudit").findOne({
          eventId: `invitation-redeemed:${invitation.id}`,
        }),
      ]);
      assert.equal(storedInvitation?.status, "pending");
      assert.equal(user, null);
      assert.equal(audit, null);
      if (userId) {
        assert.equal(
          await database
            .collection("account")
            .countDocuments({ userId: new ObjectId(userId) }),
          0,
        );
      }
    };

    let passed = 0;
    let failed = 0;
    const check = async (name, action) => {
      try {
        await action();
        passed += 1;
        console.log(`PASS ${name}`);
      } catch (error) {
        failed += 1;
        console.log(`FAIL ${name} (${error?.name ?? "Error"})`);
      }
    };

    let valid;
    await check("valid redemption commits user, invitation, and audit together", async () => {
      valid = await inviteFor("valid");
      const result = await redeem(valid.token);
      const [storedInvitation, user, audit] = await Promise.all([
        database
          .collection("pocInvitation")
          .findOne({ _id: new ObjectId(valid.invitation.id) }),
        database.collection("user").findOne({ email: valid.invitation.email }),
        database.collection("pocAudit").findOne({
          eventId: `invitation-redeemed:${valid.invitation.id}`,
        }),
      ]);
      assert.equal(storedInvitation?.status, "consumed");
      assert.equal(user?.id ?? user?._id?.toString(), result.user.id);
      assert.equal(user?.role, "viewer");
      assert.equal(user?.emailVerified, false);
      assert.ok(audit);
      assert.equal(audit.token, undefined);
      assert.equal(audit.tokenHash, undefined);
      assert.equal(
        await database
          .collection("session")
          .countDocuments({ userId: new ObjectId(result.user.id) }),
        0,
      );
    });

    await check("failure after invitation consumption rolls back all writes", async () => {
      const fixture = await inviteFor("fail-consume");
      await assert.rejects(redeem(fixture.token, { failAfterConsumption: true }));
      await assertNoPartialRedemption(fixture.invitation, fixture.invitation.email);
    });

    await check("failure after Better Auth user and credential creation rolls back", async () => {
      const fixture = await inviteFor("fail-user");
      let rolledBackUserId;
      await assert.rejects(
        redeem(fixture.token, {
          failAfterUserCreation: true,
          captureUserId: (id) => {
            rolledBackUserId = id;
          },
        }),
      );
      await assertNoPartialRedemption(
        fixture.invitation,
        fixture.invitation.email,
        rolledBackUserId,
      );
    });

    await check("failure after audit insert rolls back the complete transaction", async () => {
      const fixture = await inviteFor("fail-audit");
      let rolledBackUserId;
      await assert.rejects(
        redeem(fixture.token, {
          failAfterAudit: true,
          captureUserId: (id) => {
            rolledBackUserId = id;
          },
        }),
      );
      await assertNoPartialRedemption(
        fixture.invitation,
        fixture.invitation.email,
        rolledBackUserId,
      );
    });

    await check("duplicate and replayed invitation redemption is rejected", async () => {
      assert.ok(valid);
      await assert.rejects(redeem(valid.token));
      assert.equal(
        await database.collection("pocAudit").countDocuments({
          eventId: `invitation-redeemed:${valid.invitation.id}`,
        }),
        1,
      );
    });

    await check("concurrent redemption has exactly one winner", async () => {
      const fixture = await inviteFor("concurrent");
      const barrier = makeBarrier(2);
      const outcomes = await Promise.allSettled([
        redeem(fixture.token, { afterRead: barrier }),
        redeem(fixture.token, { afterRead: barrier }),
      ]);
      assert.equal(outcomes.filter((result) => result.status === "fulfilled").length, 1);
      assert.equal(outcomes.filter((result) => result.status === "rejected").length, 1);
      assert.equal(
        await database.collection("user").countDocuments({ email: fixture.invitation.email }),
        1,
      );
      assert.equal(
        await database.collection("pocAudit").countDocuments({
          eventId: `invitation-redeemed:${fixture.invitation.id}`,
        }),
        1,
      );
    });

    await check("transient transaction callback retry is idempotent", async () => {
      const fixture = await inviteFor("retry");
      const before = injectedRetryCount;
      await redeem(fixture.token, { forceRetry: true });
      assert.equal(injectedRetryCount - before, 2);
      assert.equal(
        await database.collection("user").countDocuments({ email: fixture.invitation.email }),
        1,
      );
      assert.equal(
        await database.collection("pocAudit").countDocuments({
          eventId: `invitation-redeemed:${fixture.invitation.id}`,
        }),
        1,
      );
    });

    await check("duplicate email leaves the invitation pending", async () => {
      const fixture = await inviteFor("duplicate-email", { email: valid.invitation.email });
      await assert.rejects(redeem(fixture.token));
      const storedInvitation = await database
        .collection("pocInvitation")
        .findOne({ _id: new ObjectId(fixture.invitation.id) });
      assert.equal(storedInvitation?.status, "pending");
      assert.equal(
        await database.collection("user").countDocuments({ email: fixture.invitation.email }),
        1,
      );
      assert.equal(
        await database.collection("pocAudit").countDocuments({
          eventId: `invitation-redeemed:${fixture.invitation.id}`,
        }),
        0,
      );
    });

    await check("expired invitation is rejected without writes", async () => {
      const fixture = await inviteFor("expired", {
        expiresAt: new Date(Date.now() - 1000),
      });
      await assert.rejects(redeem(fixture.token));
      await assertNoPartialRedemption(fixture.invitation, fixture.invitation.email);
    });

    await check("revoked invitation is rejected without writes", async () => {
      const fixture = await inviteFor("revoked");
      await adapter.update({
        model: "pocInvitation",
        where: [{ field: "id", value: fixture.invitation.id }],
        update: { status: "revoked" },
      });
      await assert.rejects(redeem(fixture.token));
      const stored = await database
        .collection("pocInvitation")
        .findOne({ _id: new ObjectId(fixture.invitation.id) });
      assert.equal(stored?.status, "revoked");
      assert.equal(
        await database.collection("user").countDocuments({ email: fixture.invitation.email }),
        0,
      );
    });

    await check("invalid invitation token is rejected", async () => {
      await assert.rejects(redeem(randomBytes(32).toString("base64url")));
    });

    await check("public Better Auth sign-up remains disabled", async () => {
      let rejected = false;
      try {
        const response = await auth.api.signUpEmail({
          body: {
            email: emailFor("public-signup"),
            name: "Public Sign-up Probe",
            password: PASSWORD,
          },
        });
        rejected = Boolean(response?.error) || response?.status >= 400;
      } catch {
        rejected = true;
      }
      assert.equal(rejected, true);
      assert.equal(
        await database.collection("user").countDocuments({ email: emailFor("public-signup") }),
        0,
      );
    });

    console.log(`RESULT ${passed} passed; ${failed} failed.`);
    if (failed) process.exitCode = 1;
  } finally {
    await client.close();
  }
}

try {
  await run();
} catch (error) {
  const safeMessage = error?.message?.startsWith("Missing dedicated PoC configuration:")
    ? error.message
    : `Preflight or PoC setup stopped safely (${error?.name ?? "Error"}).`;
  console.error(`BLOCKED: ${safeMessage}`);
  console.error("No cleanup or destructive database operation was attempted.");
  process.exitCode = 1;
}
