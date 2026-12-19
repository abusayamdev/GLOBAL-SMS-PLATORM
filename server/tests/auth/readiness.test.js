import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createDatabaseReadiness } from "../../auth/readiness.js";

function createFakeDatabase({ userIndexes = [] } = {}) {
  const db = {
    calls: [],
    userIndexes,
    collection(name) {
      return {
        listIndexes: async () => {
          db.calls.push(name);
          const indexes = name === "user" ? db.userIndexes : [];
          return { toArray: async () => indexes };
        },
      };
    },
  };
  return db;
}

function createReadiness(database, overrides = {}) {
  return createDatabaseReadiness({
    database,
    timeoutMs: 200,
    pollMs: 10,
    sleep: async () => {},
    now: (() => {
      let tick = 0;
      return () => {
        tick += 25;
        return tick;
      };
    })(),
    ...overrides,
  });
}

describe("database index readiness", () => {
  it("passes when the unique user.email index is present and caches success", async () => {
    const database = createFakeDatabase({
      userIndexes: [{ key: { email: 1 }, unique: true }],
    });
    const readiness = createReadiness(database);
    await readiness.ensureReady();
    await readiness.ensureReady();
    assert.equal(database.calls.filter((name) => name === "user").length, 1);
    assert.equal(database.calls.some((name) => name !== "user"), false);
  });

  it("polls until the asynchronously created user.email index appears", async () => {
    let calls = 0;
    const database = {
      collection() {
        return {
          listIndexes: () => ({
            toArray: async () => {
              calls += 1;
              return calls < 3 ? [] : [{ key: { email: 1 }, unique: true }];
            },
          }),
        };
      },
    };
    const readiness = createReadiness(database);
    await readiness.ensureReady();
    assert.equal(calls, 3);
  });

  it("fails closed with DATABASE_NOT_READY when the email index never appears", async () => {
    const database = createFakeDatabase({ userIndexes: [] });
    const readiness = createReadiness(database);
    await assert.rejects(readiness.ensureReady(), (error) => {
      assert.equal(error.code, "DATABASE_NOT_READY");
      assert.equal(error.status, 503);
      assert.equal(error.expose, true);
      return true;
    });
  });

  it("retries after a failure instead of caching the rejection", async () => {
    const database = createFakeDatabase({ userIndexes: [] });
    const readiness = createReadiness(database);
    await assert.rejects(readiness.ensureReady(), { code: "DATABASE_NOT_READY" });
    database.userIndexes = [{ key: { email: 1 }, unique: true }];
    await readiness.ensureReady();
  });

  it("shares one in-flight check across concurrent cold-start callers", async () => {
    let release;
    const gate = new Promise((resolve) => {
      release = resolve;
    });
    let calls = 0;
    const database = {
      collection() {
        return {
          listIndexes: () => ({
            toArray: async () => {
              calls += 1;
              await gate;
              return [{ key: { email: 1 }, unique: true }];
            },
          }),
        };
      },
    };
    const readiness = createReadiness(database);
    const pending = [readiness.ensureReady(), readiness.ensureReady(), readiness.ensureReady()];
    release();
    await Promise.all(pending);
    assert.equal(calls, 1);
  });
});
