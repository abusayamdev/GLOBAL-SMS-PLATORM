import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createInvitationAuditRepository } from "../../invitations/audit-repository.js";

function createCollection() {
  const documents = new Map();
  return {
    documents,
    async insertOne(document) {
      if (documents.has(document._id)) {
        const error = new Error("duplicate key");
        error.code = 11000;
        throw error;
      }
      documents.set(document._id, document);
    },
    async findOne(filter) {
      return documents.get(filter._id) ?? null;
    },
  };
}

function validEvent(overrides = {}) {
  return {
    eventId: "invitation:abc:created:0",
    actorId: "super-admin-id",
    action: "INVITATION_CREATED",
    invitationId: "abc",
    assignedRole: "operator",
    createdAt: new Date("2026-12-19T00:00:00.000Z"),
    requestId: "request-audit-1",
    outcome: "SUCCESS",
    metadata: {},
    ...overrides,
  };
}

describe("invitation audit persistence", () => {
  it("persists only allowlisted audit fields and is idempotent by event ID", async () => {
    const collection = createCollection();
    const audit = createInvitationAuditRepository({ collection });
    const event = validEvent();
    await audit.record(event);
    await audit.record(event);
    const stored = collection.documents.get(event.eventId);

    assert.equal(collection.documents.size, 1);
    assert.equal(stored.actorId, event.actorId);
    assert.equal(stored.action, event.action);
    assert.equal(stored.targetId, event.invitationId);
    assert.equal(stored.assignedRole, event.assignedRole);
    assert.equal(stored.requestId, event.requestId);
    assert.equal("password" in stored, false);
    assert.equal("token" in stored, false);
    assert.equal("tokenHash" in stored, false);
  });

  it("rejects passwords, tokens, token hashes, and unknown audit metadata", async () => {
    const audit = createInvitationAuditRepository({
      collection: createCollection(),
    });
    for (const metadata of [
      { password: "not-persisted" },
      { token: "not-persisted" },
      { tokenHash: "not-persisted" },
      { resolution: "raw secret value" },
    ]) {
      await assert.rejects(
        audit.record(validEvent({ metadata })),
        /Invalid invitation audit metadata|unsupported fields|unsupported value/
      );
    }
  });
});
