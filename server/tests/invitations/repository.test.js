import assert from "node:assert/strict";
import { ObjectId } from "mongodb";
import { describe, it } from "node:test";
import { createInvitationRepository } from "../../invitations/repository.js";

describe("invitation repository compare-and-set updates", () => {
  it("returns the document snapshot from its own atomic token rotation", async () => {
    const id = new ObjectId();
    let stored = {
      _id: id,
      status: "pending",
      stateVersion: 0,
      tokenHash: "old-hash",
      expiresAt: new Date("2027-01-01T00:00:00.000Z"),
    };
    const invitations = {
      async createIndex() {},
      async findOneAndUpdate(filter, update, options) {
        assert.equal(filter.status, "pending");
        assert.equal(filter.stateVersion, 0);
        assert.equal(options.returnDocument, "after");
        assert.equal(options.includeResultMetadata, false);

        const updated = {
          ...stored,
          ...update.$set,
          stateVersion: stored.stateVersion + update.$inc.stateVersion,
        };
        stored = updated;
        const operationResult = { ...updated };
        stored = {
          ...updated,
          tokenHash: "later-concurrent-hash",
          stateVersion: updated.stateVersion + 1,
        };
        return operationResult;
      },
    };
    const repository = createInvitationRepository({
      invitations,
      operations: { async createIndex() {} },
      rateLimits: { async createIndex() {} },
    });

    const rotated = await repository.rotatePendingToken({
      id,
      expectedVersion: 0,
      tokenHash: "this-request-hash",
      expiresAt: new Date("2027-01-02T00:00:00.000Z"),
      now: new Date("2026-12-19T00:00:00.000Z"),
    });

    assert.equal(rotated.tokenHash, "this-request-hash");
    assert.equal(rotated.stateVersion, 1);
    assert.equal(stored.tokenHash, "later-concurrent-hash");
    assert.equal(stored.stateVersion, 2);
  });
});
