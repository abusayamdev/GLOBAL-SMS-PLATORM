import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createInvitationRateLimiter } from "../../invitations/rate-limiter.js";

function createCollection({ createIndexImpl } = {}) {
  const documents = new Map();
  return {
    documents,
    createIndexCalls: 0,
    async createIndex(...args) {
      this.createIndexCalls += 1;
      if (createIndexImpl) return createIndexImpl(...args);
      return undefined;
    },
    async updateOne(filter, _pipeline, options) {
      const current = documents.get(filter._id);
      if (!current && !options?.upsert) return;
      const now = new Date("2026-12-19T00:00:00.000Z");
      const bucketStart = new Date(
        Math.floor(now.getTime() / 60_000) * 60_000
      );
      documents.set(filter._id, {
        _id: filter._id,
        count:
          current?.bucketStart?.getTime() === bucketStart.getTime()
            ? current.count + 1
            : 1,
        bucketStart,
      });
    },
    async findOne(filter) {
      return documents.get(filter._id) ?? null;
    },
  };
}

function createResponse() {
  return {
    headers: {},
    statusCode: 200,
    setHeader(name, value) {
      this.headers[name.toLowerCase()] = value;
    },
    status(value) {
      this.statusCode = value;
      return this;
    },
    json(value) {
      this.body = value;
      return this;
    },
  };
}

describe("invitation API rate limiting", () => {
  it("limits a hashed client identity and returns Retry-After", async () => {
    const collection = createCollection();
    const limiter = createInvitationRateLimiter({
      collection,
      namespace: "public-validation",
      limit: 1,
      keyForRequest: (request) => request.ip,
      now: () => Date.parse("2026-12-19T00:00:30.000Z"),
    });
    const request = { ip: "192.0.2.10", requestId: "rate-request-1" };
    const first = createResponse();
    let firstNext = false;
    await limiter(request, first, () => {
      firstNext = true;
    });
    const second = createResponse();
    let secondNext = false;
    await limiter(request, second, () => {
      secondNext = true;
    });

    assert.equal(firstNext, true);
    assert.equal(secondNext, false);
    assert.equal(second.statusCode, 429);
    assert.equal(second.headers["retry-after"], "30");
    assert.equal(second.body.error.requestId, request.requestId);
    assert.equal(
      [...collection.documents.keys()].some((key) => key.includes(request.ip)),
      false
    );
  });

  it("fails closed when the rate-limit store is unavailable", async () => {
    const error = new Error("database detail");
    const limiter = createInvitationRateLimiter({
      collection: {
        createIndex: async () => {
          throw error;
        },
        updateOne: async () => {},
        findOne: async () => null,
      },
      namespace: "public-validation",
      limit: 1,
      keyForRequest: () => "client",
    });
    let nextError;
    await limiter(
      { requestId: "rate-request-2" },
      createResponse(),
      (value) => {
        nextError = value;
      }
    );

    assert.equal(nextError.status, 503);
    assert.equal(nextError.message.includes("database detail"), false);
  });

  async function run(limiter, request = { requestId: "rate-request-x", ip: "192.0.2.20" }) {
    let nextError = "not-called";
    const response = createResponse();
    const done = limiter(request, response, (error) => {
      nextError = error ?? null;
    });
    await done;
    return { response, nextError };
  }

  function recoveryLimiter(collection) {
    return createInvitationRateLimiter({
      collection,
      namespace: "public-validation",
      limit: 60,
      keyForRequest: () => "client",
    });
  }

  it("retries index initialization after a transient failure, then caches success", async () => {
    let attempts = 0;
    const collection = createCollection({
      createIndexImpl: async () => {
        attempts += 1;
        if (attempts === 1) throw new Error("transient database error");
      },
    });
    const limiter = recoveryLimiter(collection);

    const first = await run(limiter);
    assert.equal(first.nextError?.status, 503);
    assert.equal(first.nextError?.code, "RATE_LIMITER_UNAVAILABLE");

    const second = await run(limiter);
    assert.equal(second.nextError, null);

    const third = await run(limiter);
    assert.equal(third.nextError, null);
    assert.equal(collection.createIndexCalls, 2);
  });

  it("shares one in-flight index initialization across concurrent requests", async () => {
    let resolveIndex;
    const collection = createCollection({
      createIndexImpl: () =>
        new Promise((resolve) => {
          resolveIndex = resolve;
        }),
    });
    const limiter = recoveryLimiter(collection);

    const pending = Array.from({ length: 5 }, (_, index) =>
      run(limiter, { requestId: `rate-concurrent-${index}`, ip: "192.0.2.30" })
    );
    assert.equal(collection.createIndexCalls, 1);
    resolveIndex();
    const results = await Promise.all(pending);
    assert.equal(results.every((result) => result.nextError === null), true);
    assert.equal(collection.createIndexCalls, 1);
  });

  it("keeps failing closed and retries initialization on every request while MongoDB is down", async () => {
    const collection = createCollection({
      createIndexImpl: async () => {
        throw new Error("database unavailable");
      },
    });
    const limiter = recoveryLimiter(collection);

    const first = await run(limiter);
    const second = await run(limiter);
    assert.equal(first.nextError?.status, 503);
    assert.equal(second.nextError?.status, 503);
    assert.equal(second.nextError?.message.includes("database unavailable"), false);
    assert.equal(collection.createIndexCalls, 2);
  });

  it("shares counters across limiter instances backed by the same store (multi-instance)", async () => {
    const collection = createCollection();
    const makeLimiter = () =>
      createInvitationRateLimiter({
        collection,
        namespace: "public-signup",
        limit: 2,
        keyForRequest: () => "203.0.113.99",
      });
    const instanceA = makeLimiter();
    const instanceB = makeLimiter();

    assert.equal((await run(instanceA)).nextError, null);
    assert.equal((await run(instanceB)).nextError, null);
    const third = await run(instanceA);
    assert.equal(third.response.statusCode, 429);
  });
});
