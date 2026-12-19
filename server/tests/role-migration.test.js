import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  ACTIVE_ROLES,
  getMigrationConfig,
  LEGACY_ROLE_MAP,
  parseMigrationArgs,
  RoleMigrationConfigurationError,
  runRoleMigration,
  summarizeRoles,
} from "../scripts/migrate-legacy-roles.js";

const baseEnv = {
  NODE_ENV: "development",
  ROLE_MIGRATION_MONGODB_URI: "mongodb://127.0.0.1:27017/global_sms_development?replicaSet=rs0",
  ROLE_MIGRATION_DB_NAME: "global_sms_development",
  ROLE_MIGRATION_ALLOWED_HOST: "127.0.0.1",
  ROLE_MIGRATION_EXPECTED_REPLICA_SET: "rs0",
};

function createFakeMongo(seedUsers, { hello = {} } = {}) {
  const state = {
    users: seedUsers.map((user) => ({ ...user })),
    connected: false,
    closed: false,
    updateCalls: 0,
    hello: {
      setName: "rs0",
      isWritablePrimary: true,
      maxWireVersion: 17,
      ...hello,
    },
  };

  function matches(user, filter) {
    if (!filter || Object.keys(filter).length === 0) return true;
    for (const [key, value] of Object.entries(filter)) {
      if (value && typeof value === "object" && Array.isArray(value.$in)) {
        if (!value.$in.includes(user[key])) return false;
      } else if (user[key] !== value) {
        return false;
      }
    }
    return true;
  }

  class FakeMongoClient {
    async connect() {
      state.connected = true;
    }
    async close() {
      state.closed = true;
    }
    db(name) {
      if (name === "admin") {
        return { command: async () => state.hello };
      }
      return {
        collection(collectionName) {
          assert.equal(collectionName, "user");
          return {
            find(filter) {
              return {
                async toArray() {
                  return state.users
                    .filter((user) => matches(user, filter))
                    .map((user) => ({ ...user }));
                },
              };
            },
            async updateOne(filter, update) {
              state.updateCalls += 1;
              const user = state.users.find((candidate) => matches(candidate, filter));
              if (!user) return { matchedCount: 0, modifiedCount: 0 };
              Object.assign(user, update.$set);
              return { matchedCount: 1, modifiedCount: 1 };
            },
          };
        },
      };
    }
  }
  return { FakeMongoClient, state };
}

function createOutput() {
  const lines = [];
  return { lines, log: (line) => lines.push(line) };
}

const fixtureUsers = [
  {
    _id: "u1",
    email: "operator@example.test",
    role: "operator",
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    name: "Legacy Operator",
  },
  {
    _id: "u2",
    email: "viewer@example.test",
    role: "viewer",
    createdAt: new Date("2026-01-02T00:00:00.000Z"),
    name: "Legacy Viewer",
  },
  { _id: "u3", email: "user@example.test", role: "user", createdAt: new Date("2026-01-03T00:00:00.000Z") },
  { _id: "u4", email: "admin@example.test", role: "admin", createdAt: new Date("2026-01-04T00:00:00.000Z") },
  { _id: "u5", email: "super@example.test", role: "super_admin", createdAt: new Date("2026-01-05T00:00:00.000Z") },
];

describe("legacy role migration configuration and helpers", () => {
  it("defines the legacy mapping and active roles", () => {
    assert.deepEqual(LEGACY_ROLE_MAP, { operator: "user", viewer: "user" });
    assert.deepEqual(ACTIVE_ROLES, ["super_admin", "admin", "user"]);
  });

  it("defaults to dry-run and requires an explicit confirmation to apply", () => {
    assert.deepEqual(parseMigrationArgs([]), { apply: false });
    assert.deepEqual(parseMigrationArgs(["--dry-run"]), { apply: false });
    assert.deepEqual(parseMigrationArgs(["--apply"]), { apply: true });
    assert.throws(() => parseMigrationArgs(["--apply", "--dry-run"]));
    assert.throws(() => parseMigrationArgs(["--apply", "--apply"]));
    assert.throws(() => parseMigrationArgs(["--force"]));

    assert.equal(getMigrationConfig(baseEnv, []).apply, false);
    assert.throws(
      () => getMigrationConfig(baseEnv, ["--apply"]),
      RoleMigrationConfigurationError
    );
    assert.equal(
      getMigrationConfig(
        { ...baseEnv, ROLE_MIGRATION_CONFIRMATION: "I_CONFIRM_ROLE_MIGRATION" },
        ["--apply"]
      ).apply,
      true
    );
  });

  it("rejects production environments, unsafe database names, and host mismatches", () => {
    assert.throws(
      () => getMigrationConfig({ ...baseEnv, NODE_ENV: "production" }, []),
      RoleMigrationConfigurationError
    );
    assert.throws(
      () =>
        getMigrationConfig(
          { ...baseEnv, ROLE_MIGRATION_DB_NAME: "global_sms_production" },
          []
        ),
      RoleMigrationConfigurationError
    );
    assert.throws(
      () =>
        getMigrationConfig(
          { ...baseEnv, ROLE_MIGRATION_ALLOWED_HOST: "other.example" },
          []
        ),
      RoleMigrationConfigurationError
    );
    assert.throws(
      () => getMigrationConfig({ ...baseEnv, ROLE_MIGRATION_MONGODB_URI: "" }, []),
      /Missing required role migration configuration/
    );
  });

  it("summarizes legacy, active, unknown, and missing roles", () => {
    const summary = summarizeRoles([
      { role: "operator" },
      { role: "viewer" },
      { role: "viewer" },
      { role: "user" },
      { role: "admin" },
      { role: "super_admin" },
    ]);
    assert.equal(summary.total, 6);
    assert.equal(summary.affected, 3);
    assert.equal(summary.counts.operator, 1);
    assert.equal(summary.counts.viewer, 2);
    assert.equal(summary.ready, true);

    const unsafe = summarizeRoles([
      { role: "operator" },
      { role: "owner" },
      { role: "admin,viewer" },
      {},
    ]);
    assert.equal(unsafe.ready, false);
    assert.deepEqual(unsafe.unknown, { owner: 1, "admin,viewer": 1 });
    assert.equal(unsafe.missing, 1);
  });
});

describe("offline legacy role migration (fake Mongo fixtures)", () => {
  it("dry-run reports the plan and performs no writes", async () => {
    const { FakeMongoClient, state } = createFakeMongo(fixtureUsers);
    const output = createOutput();
    const result = await runRoleMigration({
      env: baseEnv,
      args: [],
      MongoClientClass: FakeMongoClient,
      output,
    });
    assert.equal(result.applied, false);
    assert.equal(result.modified, 0);
    assert.equal(result.summary.affected, 2);
    assert.equal(state.connected, true);
    assert.equal(state.closed, true);
    assert.equal(state.updateCalls, 0);
    assert.deepEqual(state.users.map((u) => u.role), [
      "operator",
      "viewer",
      "user",
      "admin",
      "super_admin",
    ]);
    const text = output.lines.join("\n");
    assert.match(text, /DRY RUN/);
    assert.match(text, /Backup recommendation/);
    assert.match(text, /operator -> user \(1\)/);
    assert.match(text, /viewer -> user \(1\)/);
    assert.equal(text.includes("operator@example.test"), false);
  });

  it("apply migrates operator/viewer to user, preserves other fields, and is idempotent", async () => {
    const { FakeMongoClient, state } = createFakeMongo(fixtureUsers);
    const applyEnv = {
      ...baseEnv,
      ROLE_MIGRATION_CONFIRMATION: "I_CONFIRM_ROLE_MIGRATION",
    };
    const firstOutput = createOutput();
    const first = await runRoleMigration({
      env: applyEnv,
      args: ["--apply"],
      MongoClientClass: FakeMongoClient,
      output: firstOutput,
    });
    assert.equal(first.applied, true);
    assert.equal(first.modified, 2);
    assert.equal(state.closed, true);
    assert.deepEqual(state.users.map((u) => u.role), [
      "user",
      "user",
      "user",
      "admin",
      "super_admin",
    ]);
    const migrated = state.users.find((u) => u._id === "u1");
    assert.equal(migrated.email, "operator@example.test");
    assert.equal(migrated.name, "Legacy Operator");
    assert.equal(migrated.createdAt.toISOString(), "2026-01-01T00:00:00.000Z");
    assert.equal(migrated.role, "user");

    const secondOutput = createOutput();
    const second = await runRoleMigration({
      env: applyEnv,
      args: ["--apply"],
      MongoClientClass: FakeMongoClient,
      output: secondOutput,
    });
    assert.equal(second.applied, true);
    assert.equal(second.modified, 0);
    assert.equal(second.summary.affected, 0);
    assert.equal(state.updateCalls, 2);
  });

  it("refuses to apply when unknown or missing roles exist", async () => {
    const { FakeMongoClient, state } = createFakeMongo([
      ...fixtureUsers,
      { _id: "u6", email: "mystery@example.test", role: "owner" },
    ]);
    await assert.rejects(
      runRoleMigration({
        env: {
          ...baseEnv,
          ROLE_MIGRATION_CONFIRMATION: "I_CONFIRM_ROLE_MIGRATION",
        },
        args: ["--apply"],
        MongoClientClass: FakeMongoClient,
        output: createOutput(),
      }),
      /outside the known role set/
    );
    assert.equal(state.updateCalls, 0);
    assert.equal(state.users.find((u) => u._id === "u1").role, "operator");
    assert.equal(state.closed, true);
  });

  it("refuses to run when the target is not the expected writable replica set", async () => {
    const { FakeMongoClient, state } = createFakeMongo(fixtureUsers, {
      hello: { setName: "other-rs" },
    });
    await assert.rejects(
      runRoleMigration({
        env: baseEnv,
        args: [],
        MongoClientClass: FakeMongoClient,
        output: createOutput(),
      }),
      /expected writable replica set/
    );
    assert.equal(state.updateCalls, 0);
    assert.equal(state.closed, true);
  });
});
