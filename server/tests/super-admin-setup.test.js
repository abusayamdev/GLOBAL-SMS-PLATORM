import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { memoryAdapter } from "better-auth/adapters/memory";
import {
  createSuperAdminSetupAuth,
  getSuperAdminSetupConfig,
  parseSuperAdminSetupArgs,
  runSuperAdminSetup,
  SUPER_ADMIN_SETUP_CONFIRMATION,
} from "../scripts/setup-super-admin.js";

const setupEnvironment = {
  NODE_ENV: "development",
  DATABASE_ENVIRONMENT: "development",
  SUPER_ADMIN_SETUP_MONGODB_URI:
    "mongodb://setup:placeholder@dev.example.test:27017/GLOBALMessage?replicaSet=dev-rs",
  SUPER_ADMIN_SETUP_DB_NAME: "GLOBALMessage",
  SUPER_ADMIN_SETUP_ALLOWED_HOST: "dev.example.test",
  SUPER_ADMIN_SETUP_EXPECTED_REPLICA_SET: "dev-rs",
  SUPER_ADMIN_SETUP_EMAIL: "Super.Admin@Example.Test",
  SUPER_ADMIN_SETUP_NAME: "Setup Super Admin",
  SUPER_ADMIN_SETUP_ENVIRONMENT: "development",
};

const applyEnvironment = {
  ...setupEnvironment,
  SUPER_ADMIN_SETUP_CONFIRMATION: SUPER_ADMIN_SETUP_CONFIRMATION,
  SUPER_ADMIN_SETUP_PASSWORD: "StrongSetupPass123!",
};

function createFakeMongo({
  existingUser = null,
  hello = {
    setName: "dev-rs",
    isWritablePrimary: true,
    maxWireVersion: 25,
  },
} = {}) {
  const users = existingUser ? [{ ...existingUser }] : [];
  const writes = [];
  const connections = [];
  let connectCalled = false;
  let closeCalled = false;

  class FakeMongoClient {
    constructor(uri, options) {
      connections.push({ uri, options });
    }

    async connect() {
      connectCalled = true;
    }

    db(name) {
      if (name === "admin") {
        return { command: async () => hello };
      }
      return {
        collection(collectionName) {
          assert.equal(collectionName, "user");
          return {
            findOne: async (filter) =>
              users.find((user) => user.email === filter.email) ?? null,
            insertOne: async (document) => {
              writes.push(document);
              users.push(document);
              return { insertedId: "fake-id" };
            },
          };
        },
      };
    }

    async close() {
      closeCalled = true;
    }
  }

  return {
    FakeMongoClient,
    users,
    writes,
    connections,
    get connectCalled() {
      return connectCalled;
    },
    get closeCalled() {
      return closeCalled;
    },
  };
}

describe("Phase 1.5A Super Admin setup safeguards", () => {
  it("defaults to dry-run and requires explicit --apply", () => {
    assert.deepEqual(parseSuperAdminSetupArgs([]), { apply: false });
    assert.deepEqual(parseSuperAdminSetupArgs(["--dry-run"]), { apply: false });
    assert.deepEqual(parseSuperAdminSetupArgs(["--apply"]), { apply: true });
    assert.throws(() => parseSuperAdminSetupArgs(["--force"]));
    assert.throws(() => parseSuperAdminSetupArgs(["--apply", "--dry-run"]));
    assert.throws(() => parseSuperAdminSetupArgs(["--apply", "--apply"]));
  });

  it("requires explicit development identity, target variables, confirmation, and password only for apply", () => {
    const dryRun = getSuperAdminSetupConfig(setupEnvironment);
    assert.equal(dryRun.apply, false);
    assert.equal(dryRun.environment, "development");
    assert.equal(dryRun.databaseName, "GLOBALMessage");
    assert.equal(dryRun.email, "super.admin@example.test");
    assert.equal(Object.hasOwn(dryRun, "password"), false);
    assert.equal(Object.hasOwn(dryRun, "confirmation"), false);

    const apply = getSuperAdminSetupConfig(applyEnvironment, ["--apply"]);
    assert.equal(apply.apply, true);
    assert.equal(Object.hasOwn(apply, "password"), false);

    const missing = { ...setupEnvironment };
    delete missing.SUPER_ADMIN_SETUP_MONGODB_URI;
    assert.throws(
      () => getSuperAdminSetupConfig(missing),
      /Missing required Super Admin setup configuration: SUPER_ADMIN_SETUP_MONGODB_URI/
    );
    assert.throws(
      () =>
        getSuperAdminSetupConfig(
          { ...applyEnvironment, SUPER_ADMIN_SETUP_CONFIRMATION: "" },
          ["--apply"]
        ),
      /SUPER_ADMIN_SETUP_CONFIRMATION/
    );
    assert.throws(
      () =>
        getSuperAdminSetupConfig(
          { ...applyEnvironment, SUPER_ADMIN_SETUP_PASSWORD: "short" },
          ["--apply"]
        ),
      /SUPER_ADMIN_SETUP_PASSWORD must be 8-128 characters/
    );
    assert.throws(
      () =>
        getSuperAdminSetupConfig(
          { ...applyEnvironment, SUPER_ADMIN_SETUP_PASSWORD: "x".repeat(129) },
          ["--apply"]
        ),
      /SUPER_ADMIN_SETUP_PASSWORD must be 8-128 characters/
    );
    assert.throws(
      () =>
        getSuperAdminSetupConfig(
          { ...applyEnvironment, SUPER_ADMIN_SETUP_NAME: "   " },
          ["--apply"]
        ),
      /Missing required Super Admin setup configuration: SUPER_ADMIN_SETUP_NAME/
    );
    assert.throws(
      () =>
        getSuperAdminSetupConfig(
          { ...applyEnvironment, SUPER_ADMIN_SETUP_NAME: "x".repeat(101) },
          ["--apply"]
        ),
      /SUPER_ADMIN_SETUP_NAME must be 1-100 characters/
    );
    assert.throws(
      () =>
        getSuperAdminSetupConfig(
          { ...applyEnvironment, SUPER_ADMIN_SETUP_EMAIL: "not-an-email" },
          ["--apply"]
        ),
      /SUPER_ADMIN_SETUP_EMAIL must be a valid email address/
    );
  });

  it("refuses production and non-development environments", () => {
    for (const env of [
      { ...applyEnvironment, NODE_ENV: "production" },
      { ...applyEnvironment, SUPER_ADMIN_SETUP_ENVIRONMENT: "production" },
    ]) {
      assert.throws(
        () => getSuperAdminSetupConfig(env, ["--apply"]),
        /Production Super Admin setup is refused; a separately approved production procedure is required/
      );
    }
    assert.throws(
      () =>
        getSuperAdminSetupConfig(
          { ...setupEnvironment, NODE_ENV: "staging" },
          []
        ),
      /Super Admin setup requires NODE_ENV=development/
    );
    assert.throws(
      () =>
        getSuperAdminSetupConfig(
          { ...setupEnvironment, SUPER_ADMIN_SETUP_ENVIRONMENT: "staging" },
          []
        ),
      /restricted to the development environment/
    );
    assert.throws(
      () =>
        getSuperAdminSetupConfig(
          { ...setupEnvironment, DATABASE_ENVIRONMENT: "production" },
          []
        ),
      /refuses a non-development DATABASE_ENVIRONMENT/
    );
  });

  it("restricts database names and target host/URI consistency without echoing credentials", () => {
    for (const allowed of [
      "GLOBALMessage",
      "global_sms_development",
      "global_sms_dev_extra",
    ]) {
      assert.equal(
        getSuperAdminSetupConfig({
          ...setupEnvironment,
          SUPER_ADMIN_SETUP_DB_NAME: allowed,
          SUPER_ADMIN_SETUP_MONGODB_URI: `mongodb://setup:placeholder@dev.example.test:27017/${allowed}?replicaSet=dev-rs`,
        }).databaseName,
        allowed
      );
    }
    for (const rejected of [
      "global_sms_production",
      "global_sms_test",
      "global_sms_staging",
      "other_database",
    ]) {
      assert.throws(
        () =>
          getSuperAdminSetupConfig({
            ...setupEnvironment,
            SUPER_ADMIN_SETUP_DB_NAME: rejected,
          }),
        /requires the owner-approved development database/,
        `should reject ${rejected}`
      );
    }
    assert.throws(
      () =>
        getSuperAdminSetupConfig({
          ...setupEnvironment,
          SUPER_ADMIN_SETUP_ALLOWED_HOST: "wrong.example.test",
        }),
      /URI host does not match the exact allowed host/
    );
    assert.throws(
      () =>
        getSuperAdminSetupConfig({
          ...setupEnvironment,
          SUPER_ADMIN_SETUP_MONGODB_URI:
            "mongodb://setup:placeholder@dev.example.test:27017/other_db?replicaSet=dev-rs",
        }),
      /URI database does not match the explicit target database/
    );
    try {
      getSuperAdminSetupConfig({
        ...setupEnvironment,
        SUPER_ADMIN_SETUP_MONGODB_URI:
          "not-a-mongodb-uri://setup:super-secret-placeholder@dev.example.test",
      });
      assert.fail("invalid URI must be rejected");
    } catch (error) {
      assert.match(error.message, /SUPER_ADMIN_SETUP_MONGODB_URI is invalid/);
      assert.equal(error.message.includes("super-secret-placeholder"), false);
    }
    assert.throws(
      () =>
        getSuperAdminSetupConfig({
          ...setupEnvironment,
          SUPER_ADMIN_SETUP_MONGODB_URI:
            "mongodb://setup:placeholder@dev.example.test:27017/GLOBALMessage?replicaSet=dev-rs",
          SUPER_ADMIN_SETUP_DB_NAME: "global_sms_development",
        }),
      /URI database does not match the explicit target database/
    );
  });

  it("runs dry-run read-only and never creates accounts", async () => {
    const fake = createFakeMongo();
    const messages = [];
    let createCalled = false;
    const result = await runSuperAdminSetup({
      env: setupEnvironment,
      MongoClientClass: fake.FakeMongoClient,
      createSuperAdminAccount: async () => {
        createCalled = true;
      },
      output: { log: (message) => messages.push(message) },
    });
    assert.equal(result.created, false);
    assert.equal(result.alreadyExists, false);
    assert.equal(createCalled, false);
    assert.equal(fake.writes.length, 0);
    assert.equal(fake.connectCalled, true);
    assert.equal(fake.closeCalled, true);
    assert.equal(fake.connections[0].uri, setupEnvironment.SUPER_ADMIN_SETUP_MONGODB_URI);
    assert.equal(fake.connections[0].options.appName, "global-sms-super-admin-setup");
    assert.deepEqual(messages, [
      "DRY RUN: Super Admin account does not exist; no changes made.",
    ]);
  });

  it("is an idempotent no-op for an existing super_admin and refuses other roles", async () => {
    const existingSuperAdmin = {
      email: "super.admin@example.test",
      role: "super_admin",
    };
    const fakeExisting = createFakeMongo({ existingUser: existingSuperAdmin });
    const messages = [];
    let createCalled = false;
    const idempotent = await runSuperAdminSetup({
      env: applyEnvironment,
      args: ["--apply"],
      MongoClientClass: fakeExisting.FakeMongoClient,
      createSuperAdminAccount: async () => {
        createCalled = true;
      },
      output: { log: (message) => messages.push(message) },
    });
    assert.equal(idempotent.created, false);
    assert.equal(idempotent.alreadyExists, true);
    assert.equal(createCalled, false);
    assert.equal(fakeExisting.writes.length, 0);
    assert.deepEqual(messages, [
      "NO-OP: Super Admin account already exists; no changes made.",
    ]);

    const fakeOther = createFakeMongo({
      existingUser: { email: "super.admin@example.test", role: "user" },
    });
    await assert.rejects(
      runSuperAdminSetup({
        env: applyEnvironment,
        args: ["--apply"],
        MongoClientClass: fakeOther.FakeMongoClient,
        createSuperAdminAccount: async () => {
          createCalled = true;
        },
        output: { log: () => {} },
      }),
      /already exists with a different role; refusing to overwrite or modify it/
    );
    assert.equal(createCalled, false);
    assert.equal(fakeOther.writes.length, 0);
    assert.equal(fakeOther.closeCalled, true);
  });

  it("creates only the missing development Super Admin through the injected Better Auth account creator and verifies persistence", async () => {
    const existingUser = {
      email: "unrelated@example.test",
      role: "user",
    };
    const fake = createFakeMongo({ existingUser });
    const messages = [];
    const captured = [];
    const result = await runSuperAdminSetup({
      env: applyEnvironment,
      args: ["--apply"],
      MongoClientClass: fake.FakeMongoClient,
      createSuperAdminAccount: async ({ database, client, email, name, password }) => {
        assert.ok(database);
        assert.ok(client);
        captured.push({ email, name, password });
        fake.users.push({ email, name, role: "super_admin" });
        return { userId: "created-super-admin" };
      },
      output: { log: (message) => messages.push(message) },
    });
    assert.equal(result.created, true);
    assert.equal(result.alreadyExists, false);
    assert.deepEqual(captured, [
      {
        email: "super.admin@example.test",
        name: "Setup Super Admin",
        password: "StrongSetupPass123!",
      },
    ]);
    assert.equal(
      fake.users.find((user) => user.email === "super.admin@example.test")
        ?.role,
      "super_admin"
    );
    assert.equal(existingUser.role, "user");
    assert.deepEqual(messages, ["SUCCESS: Super Admin account created."]);
    const combinedLogs = messages.join("\n");
    assert.equal(combinedLogs.includes("StrongSetupPass123!"), false);
    assert.equal(combinedLogs.includes("placeholder"), false);
    assert.equal(combinedLogs.includes("dev.example.test"), false);
  });

  it("fails closed on replica-set mismatch, failed verification, and duplicate races", async () => {
    const fakeBadReplica = createFakeMongo({
      hello: {
        setName: "wrong-rs",
        isWritablePrimary: true,
        maxWireVersion: 25,
      },
    });
    await assert.rejects(
      runSuperAdminSetup({
        env: setupEnvironment,
        MongoClientClass: fakeBadReplica.FakeMongoClient,
        output: { log: () => {} },
      }),
      /did not identify as the expected writable replica set/
    );
    assert.equal(fakeBadReplica.writes.length, 0);
    assert.equal(fakeBadReplica.closeCalled, true);

    const fakeUnpersisted = createFakeMongo();
    await assert.rejects(
      runSuperAdminSetup({
        env: applyEnvironment,
        args: ["--apply"],
        MongoClientClass: fakeUnpersisted.FakeMongoClient,
        createSuperAdminAccount: async () => ({
          userId: "not-persisted",
        }),
        output: { log: () => {} },
      }),
      /verification failed; refusing to claim success/
    );

    const fakeRace = createFakeMongo();
    const messages = [];
    const raceResult = await runSuperAdminSetup({
      env: applyEnvironment,
      args: ["--apply"],
      MongoClientClass: fakeRace.FakeMongoClient,
      createSuperAdminAccount: async ({ email }) => {
        fakeRace.users.push({ email, role: "super_admin" });
        throw new Error("duplicate key");
      },
      output: { log: (message) => messages.push(message) },
    });
    assert.equal(raceResult.created, false);
    assert.equal(raceResult.alreadyExists, true);
    assert.deepEqual(messages, [
      "NO-OP: Super Admin account already exists; no changes made.",
    ]);
  });

  it("uses Better Auth-compatible account creation and password hashing (in-memory adapter only)", async () => {
    const db = {
      user: [],
      session: [],
      account: [],
      verification: [],
      rateLimit: [],
    };
    const setupAuth = createSuperAdminSetupAuth({
      database: db,
      adapterFactory: memoryAdapter,
    });
    const password = "MemoryAdapterPass123!";
    const result = await setupAuth.api.createUser({
      body: {
        email: "memory.superadmin@example.test",
        password,
        name: "Memory Super Admin",
        role: "super_admin",
        data: { emailVerified: true },
      },
    });
    assert.equal(result.user.role, "super_admin");
    assert.equal(db.user.length, 1);
    assert.equal(db.user[0].role, "super_admin");
    assert.equal(db.account.length, 1);
    assert.notEqual(db.account[0].password, password);
    assert.equal(JSON.stringify(db.account[0]).includes(password), false);
    const signIn = await setupAuth.api.signInEmail({
      body: { email: "memory.superadmin@example.test", password },
      headers: new Headers({ origin: "http://localhost:3000" }),
    });
    assert.equal(signIn.user.role, "super_admin");
  });
});
