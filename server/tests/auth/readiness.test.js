import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createDatabaseReadiness } from "../../auth/readiness.js";

const READY_INDEXES = {
  user: [{ key: { email: 1 }, unique: true }],
  user_invitations: [
    { key: { tokenHash: 1 }, unique: true },
    {
      key: { emailNormalized: 1 },
      unique: true,
      partialFilterExpression: { status: { $in: ["pending"] } },
    },
    {
      key: { redemptionId: 1 },
      unique: true,
      partialFilterExpression: { redemptionId: { $type: "string" } },
    },
  ],
  invitation_rate_limits: [{ key: { expiresAt: 1 }, expireAfterSeconds: 0 }],
};

function createFakeDatabase(indexesByCollection) {
  const calls = [];
  return {
    calls,
    collection(name) {
      return {
        listIndexes: async () => {
          calls.push(name);
          const indexes =
            typeof indexesByCollection === "function"
              ? indexesByCollection(name)
              : indexesByCollection[name] ?? [];
          return { toArray: async () => indexes };
        },
      };
    },
  };
}

function createReadiness(database, overrides = {}) {
  let ensureCalls = 0;
  const readiness = createDatabaseReadiness({
    database,
    invitationRepository: {
      ensureIndexes: async () => {
        ensureCalls += 1;
      },
    },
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
  return { readiness, ensureCalls: () => ensureCalls };
}

describe("database index readiness", () => {
  it("passes when all required unique indexes are present and caches success", async () => {
    const database = createFakeDatabase(READY_INDEXES);
    const { readiness, ensureCalls } = createReadiness(database);
    await readiness.ensureReady();
    await readiness.ensureReady();
    assert.equal(ensureCalls(), 1);
    assert.equal(database.calls.filter((name) => name === "user").length, 1);
  });

  it("polls until the asynchronously created user.email index appears", async () => {
    let userListCalls = 0;
    const database = createFakeDatabase((name) => {
      if (name !== "user") return READY_INDEXES[name] ?? [];
      userListCalls += 1;
      return userListCalls < 3 ? [] : READY_INDEXES.user;
    });
    const { readiness } = createReadiness(database);
    await readiness.ensureReady();
    assert.equal(userListCalls, 3);
  });

  it("fails closed with DATABASE_NOT_READY when the email index never appears", async () => {
    const database = createFakeDatabase({ ...READY_INDEXES, user: [] });
    const { readiness } = createReadiness(database);
    await assert.rejects(readiness.ensureReady(), (error) => {
      assert.equal(error.code, "DATABASE_NOT_READY");
      assert.equal(error.status, 503);
      assert.equal(error.expose, true);
      return true;
    });
  });

  it("fails closed when invitation or rate-limit indexes are missing", async () => {
    for (const broken of [
      { ...READY_INDEXES, user_invitations: READY_INDEXES.user_invitations.slice(1) },
      { ...READY_INDEXES, user_invitations: READY_INDEXES.user_invitations.slice(0, 2) },
      { ...READY_INDEXES, invitation_rate_limits: [] },
    ]) {
      const { readiness } = createReadiness(createFakeDatabase(broken));
      await assert.rejects(readiness.ensureReady(), { code: "DATABASE_NOT_READY" });
    }
  });

  it("retries after a failure instead of caching the rejection", async () => {
    let ready = false;
    const database = createFakeDatabase((name) =>
      ready ? READY_INDEXES[name] ?? [] : name === "user" ? [] : READY_INDEXES[name] ?? []
    );
    const { readiness } = createReadiness(database);
    await assert.rejects(readiness.ensureReady(), { code: "DATABASE_NOT_READY" });
    ready = true;
    await readiness.ensureReady();
  });

  it("propagates invitation index initialization failures as not-ready and retries", async () => {
    let attempts = 0;
    const database = createFakeDatabase(READY_INDEXES);
    const readiness = createDatabaseReadiness({
      database,
      invitationRepository: {
        ensureIndexes: async () => {
          attempts += 1;
          if (attempts === 1) throw new Error("index build failed");
        },
      },
      timeoutMs: 200,
      pollMs: 10,
      sleep: async () => {},
    });
    await assert.rejects(readiness.ensureReady(), { code: "DATABASE_NOT_READY" });
    await readiness.ensureReady();
    assert.equal(attempts, 2);
  });

  it("shares one in-flight check across concurrent cold-start callers", async () => {
    let release;
    const gate = new Promise((resolve) => {
      release = resolve;
    });
    const database = createFakeDatabase(READY_INDEXES);
    const inner = database.collection.bind(database);
    database.collection = (name) => ({
      listIndexes: async () => {
        await gate;
        return inner(name).listIndexes();
      },
    });
    const { readiness, ensureCalls } = createReadiness(database);
    const pending = [readiness.ensureReady(), readiness.ensureReady(), readiness.ensureReady()];
    release();
    await Promise.all(pending);
    assert.equal(ensureCalls(), 1);
    assert.equal(database.calls.filter((name) => name === "user").length, 1);
  });
});
