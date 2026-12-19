import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createInvitationRateLimiter } from "../../invitations/rate-limiter.js";

function createCollection() {
  const documents = new Map();
  return {
    documents,
    async createIndex() {},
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
});
