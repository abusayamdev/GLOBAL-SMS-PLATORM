import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  getBootstrapConfig,
  parseBootstrapArgs,
  runBootstrap,
} from "../scripts/bootstrap-super-admin.js";

const bootstrapEnvironment = {
  SUPER_ADMIN_BOOTSTRAP_MONGODB_URI:
    "mongodb://bootstrap:placeholder@poc.example.test:27017/global_sms_test?replicaSet=poc-rs",
  SUPER_ADMIN_BOOTSTRAP_DB_NAME: "global_sms_test",
  SUPER_ADMIN_BOOTSTRAP_ALLOWED_HOST: "poc.example.test",
  SUPER_ADMIN_BOOTSTRAP_EXPECTED_REPLICA_SET: "poc-rs",
  SUPER_ADMIN_BOOTSTRAP_EMAIL: "Admin@Example.Test",
  SUPER_ADMIN_BOOTSTRAP_ENVIRONMENT: "disposable",
  SUPER_ADMIN_BOOTSTRAP_CONFIRMATION: "I_CONFIRM_NONPRODUCTION_BOOTSTRAP",
  ADMIN_EMAIL: "admin@example.test",
};

describe("offline Super Admin bootstrap safeguards", () => {
  it("defaults to dry-run and requires explicit --apply", () => {
    assert.deepEqual(parseBootstrapArgs([]), { apply: false });
    assert.deepEqual(parseBootstrapArgs(["--dry-run"]), { apply: false });
    assert.deepEqual(parseBootstrapArgs(["--apply"]), { apply: true });
    assert.throws(() => parseBootstrapArgs(["--force"]));
    assert.throws(() => parseBootstrapArgs(["--apply", "--dry-run"]));
  });

  it("requires a dedicated, non-production target and explicit confirmation", () => {
    assert.equal(getBootstrapConfig(bootstrapEnvironment).apply, false);
    assert.throws(
      () =>
        getBootstrapConfig({
          ...bootstrapEnvironment,
          SUPER_ADMIN_BOOTSTRAP_ENVIRONMENT: "production",
        }),
      /restricted to disposable or staging/
    );
    assert.throws(
      () =>
        getBootstrapConfig({
          ...bootstrapEnvironment,
          SUPER_ADMIN_BOOTSTRAP_CONFIRMATION: "",
        }),
      /Missing required bootstrap configuration/
    );
  });

  it("rejects database, host, or legacy administrator mismatches", () => {
    assert.throws(
      () =>
        getBootstrapConfig({
          ...bootstrapEnvironment,
          SUPER_ADMIN_BOOTSTRAP_DB_NAME: "global_sms_staging",
        }),
      /database name does not match/
    );
    assert.throws(
      () =>
        getBootstrapConfig({
          ...bootstrapEnvironment,
          SUPER_ADMIN_BOOTSTRAP_ALLOWED_HOST: "wrong.example.test",
        }),
      /exact allowed host/
    );
    assert.throws(
      () =>
        getBootstrapConfig({
          ...bootstrapEnvironment,
          SUPER_ADMIN_BOOTSTRAP_EMAIL: "other@example.test",
        }),
      /legacy ADMIN_EMAIL/
    );
  });

  it("refuses to target the configured application MongoDB host", () => {
    assert.throws(
      () =>
        getBootstrapConfig({
          ...bootstrapEnvironment,
          MONGODB_URI: "mongodb://app:placeholder@poc.example.test/global_sms_prod",
        }),
      /matches the configured application MongoDB host/
    );
  });

  it("runs the default dry-run without issuing database writes", async () => {
    let writeAttempted = false;
    const user = {
      _id: { toString: () => "legacy-user-id" },
      email: "admin@example.test",
      emailVerified: true,
      banned: false,
      role: "admin",
    };
    class ReadOnlyMongoClient {
      constructor(uri) {
        assert.equal(uri, bootstrapEnvironment.SUPER_ADMIN_BOOTSTRAP_MONGODB_URI);
      }

      async connect() {}

      db(name) {
        if (name === "admin") {
          return {
            command: async () => ({
              setName: "poc-rs",
              isWritablePrimary: true,
              maxWireVersion: 25,
            }),
          };
        }
        return {
          collection(collectionName) {
            assert.equal(collectionName, "user");
            return {
              findOne: async (filter) =>
                filter.role instanceof RegExp ? null : user,
              insertOne: async () => {
                writeAttempted = true;
                throw new Error("Dry-run attempted a write");
              },
              updateOne: async () => {
                writeAttempted = true;
                throw new Error("Dry-run attempted a write");
              },
            };
          },
        };
      }

      async close() {}

      startSession() {
        writeAttempted = true;
        throw new Error("Dry-run started a transaction");
      }
    }

    const messages = [];
    await runBootstrap({
      env: bootstrapEnvironment,
      MongoClientClass: ReadOnlyMongoClient,
      output: { log: (message) => messages.push(message) },
    });

    assert.equal(writeAttempted, false);
    assert.deepEqual(messages, [
      "DRY RUN: eligible legacy admin account found; no database changes made.",
    ]);
  });
});
