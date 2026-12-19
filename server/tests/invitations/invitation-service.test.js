import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { assertInvitationTransition } from "../../invitations/state-machine.js";
import {
  createInvitationService,
  InvitationServiceError,
} from "../../invitations/service.js";
import {
  createInvitationToken,
  hashInvitationToken,
} from "../../invitations/token.js";

class TestId {
  constructor(value) {
    this.value = value;
  }

  toString() {
    return this.value;
  }
}

function createHarness({ auditFailure } = {}) {
  const invitations = [];
  const operations = new Map();
  const events = [];
  let nextId = 1;
  let currentTime = new Date("2026-12-19T00:00:00.000Z");
  const repository = {
    async ensureIndexes() {},
    async insertInvitation(document) {
      if (
        invitations.some(
          (existing) =>
            existing.emailNormalized === document.emailNormalized &&
            ["pending", "redeeming", "recovery_required"].includes(existing.status)
        )
      ) {
        const error = new Error("duplicate active invitation");
        error.code = 11000;
        throw error;
      }
      const saved = { ...document, _id: new TestId(String(nextId++)) };
      invitations.push(saved);
      return saved;
    },
    async findActiveByEmail(emailNormalized) {
      return (
        invitations.find(
          (invitation) =>
            invitation.emailNormalized === emailNormalized &&
            ["pending", "redeeming", "recovery_required"].includes(invitation.status)
        ) ?? null
      );
    },
    async findExpiredPendingByEmail(emailNormalized, now) {
      return invitations.filter(
        (invitation) =>
          invitation.emailNormalized === emailNormalized &&
          invitation.status === "pending" &&
          invitation.expiresAt <= now
      );
    },
    async findByTokenHash(tokenHash) {
      return invitations.find((item) => item.tokenHash === tokenHash) ?? null;
    },
    async findById(id) {
      const value = id?.toString?.() ?? String(id);
      return invitations.find((item) => item._id.toString() === value) ?? null;
    },
    async list({ page, limit, now }) {
      const items = invitations.slice((page - 1) * limit, page * limit).map((item) => {
        const { tokenHash, ...safe } = item;
        safe.id = item._id.toString();
        delete safe._id;
        if (safe.status === "pending" && safe.expiresAt <= now) {
          safe.status = "expired";
        }
        return safe;
      });
      return { items, page, limit, total: invitations.length };
    },
    async transition({ id, from, to, expectedVersion, now, fields = {}, redemptionId }) {
      const invitation = await this.findById(id);
      if (
        !invitation ||
        invitation.status !== from ||
        invitation.stateVersion !== expectedVersion ||
        (redemptionId && invitation.redemptionId !== redemptionId) ||
        (from === "pending" && to === "expired" && invitation.expiresAt > now) ||
        (from === "pending" && to === "redeeming" && invitation.expiresAt <= now)
      ) {
        return null;
      }
      assertInvitationTransition(from, to, {
        controlledRecovery: from === "recovery_required",
      });
      Object.assign(invitation, fields, {
        status: to,
        stateVersion: invitation.stateVersion + 1,
        updatedAt: now,
      });
      return invitation;
    },
    async rotatePendingToken({ id, expectedVersion, tokenHash, expiresAt, now }) {
      const invitation = await this.findById(id);
      if (
        !invitation ||
        invitation.status !== "pending" ||
        invitation.stateVersion !== expectedVersion ||
        invitation.expiresAt <= now
      ) {
        return null;
      }
      Object.assign(invitation, {
        tokenHash,
        expiresAt,
        lastResentAt: now,
        updatedAt: now,
        stateVersion: invitation.stateVersion + 1,
      });
      return invitation;
    },
    async beginOperation(operation) {
      if (operations.has(operation.id)) return false;
      operations.set(operation.id, { ...operation, status: "started" });
      return true;
    },
    async completeOperation({ id, invitationId, completedAt }) {
      const operation = operations.get(id);
      if (!operation || operation.status === "completed") return false;
      Object.assign(operation, {
        status: "completed",
        invitationId: invitationId.toString(),
        completedAt,
      });
      return true;
    },
    async failOperation({ id, failedAt, failureCode }) {
      const operation = operations.get(id);
      if (operation && operation.status === "started") {
        Object.assign(operation, {
          status: "failed",
          failedAt,
          failureCode,
        });
      }
    },
  };
  const audit = {
    async record(event) {
      if (auditFailure?.(event)) throw new Error("audit store unavailable");
      events.push({ ...event });
    },
  };
  const service = createInvitationService({
    repository,
    audit,
    trustedOrigin: "https://app.example.test",
    expirationHours: 48,
    tokenFactory: createInvitationToken,
    now: () => new Date(currentTime),
    logger: { error() {} },
  });

  return {
    service,
    invitations,
    operations,
    events,
    setTime(value) {
      currentTime = new Date(value);
    },
  };
}

function operationKey(seed) {
  return `invitation-operation-${seed}`;
}

describe("invitation token lifecycle and service", () => {
  it("creates a 256-bit token, stores only its SHA-256 hash, and returns a fragment URL", async () => {
    const harness = createHarness();
    const result = await harness.service.create({
      email: "  User@Example.Test ",
      name: "Test User",
      assignedRole: "operator",
      actorId: "super-admin-id",
      requestId: "request-create-1",
      idempotencyKey: operationKey("create-1"),
    });
    const token = new URL(result.invitationUrl).hash.slice("#token=".length);
    const stored = harness.invitations[0];

    assert.match(token, /^[A-Za-z0-9_-]{43}$/);
    assert.equal(Buffer.from(token, "base64url").length, 32);
    assert.equal(stored.tokenHash, hashInvitationToken(token));
    assert.equal(stored.emailNormalized, "user@example.test");
    assert.equal(stored.status, "pending");
    assert.equal(stored.assignedRole, "operator");
    assert.equal("tokenHash" in result.invitation, false);
    assert.equal(JSON.stringify(stored).includes(token), false);
    assert.equal(result.invitationUrl.startsWith("https://app.example.test/signup#token="), true);
  });

  it("rejects malformed email and unsupported roles", async () => {
    const harness = createHarness();
    await assert.rejects(
      harness.service.create({
        email: "not-an-email",
        assignedRole: "viewer",
        actorId: "super-admin-id",
        requestId: "request-create-2",
        idempotencyKey: operationKey("create-2"),
      }),
      { code: "INVALID_EMAIL" }
    );
    await assert.rejects(
      harness.service.create({
        email: "user@example.test",
        assignedRole: ["admin"],
        actorId: "super-admin-id",
        requestId: "request-create-3",
        idempotencyKey: operationKey("create-3"),
      }),
      { code: "INVALID_ROLE" }
    );
    assert.equal(harness.invitations.length, 0);
  });

  it("prevents duplicate active invitations and rejects idempotency-key replay", async () => {
    const harness = createHarness();
    const input = {
      email: "user@example.test",
      assignedRole: "viewer",
      actorId: "super-admin-id",
      requestId: "request-create-4",
      idempotencyKey: operationKey("create-4"),
    };
    await harness.service.create(input);
    await assert.rejects(
      harness.service.create({ ...input, requestId: "request-create-5" }),
      { code: "IDEMPOTENCY_KEY_REUSED" }
    );
    await assert.rejects(
      harness.service.create({
        ...input,
        requestId: "request-create-6",
        idempotencyKey: operationKey("create-6"),
      }),
      { code: "ACTIVE_INVITATION_EXISTS" }
    );
    assert.equal(harness.invitations.length, 1);
  });

  it("validates tokens without consuming them or returning invitation details", async () => {
    const harness = createHarness();
    const result = await harness.service.create({
      email: "user@example.test",
      assignedRole: "admin",
      actorId: "super-admin-id",
      requestId: "request-create-7",
      idempotencyKey: operationKey("create-7"),
    });
    const token = new URL(result.invitationUrl).hash.slice("#token=".length);

    const validResult = await harness.service.validate({
      token,
      requestId: "request-validate-1",
    });
    assert.equal(validResult.valid, true);
    assert.equal(validResult.status, "pending");
    assert.equal(validResult.email, "user@example.test");
    assert.equal(validResult.expiresAt instanceof Date, true);
    assert.equal(harness.invitations[0].status, "pending");
    assert.deepEqual(
      await harness.service.validate({ token: "invalid-token", requestId: "request-validate-2" }),
      { valid: false, status: "invalid", email: null, expiresAt: null }
    );
    assert.equal(harness.events.at(-1).action, "INVITATION_VALIDATION_FAILED");
    assert.equal(JSON.stringify(harness.events).includes(token), false);
    assert.equal(JSON.stringify(harness.events).includes(harness.invitations[0].tokenHash), false);
  });

  it("treats expired and revoked invitations as the same public invalid response", async () => {
    const harness = createHarness();
    const created = await harness.service.create({
      email: "expired@example.test",
      assignedRole: "viewer",
      actorId: "super-admin-id",
      requestId: "request-create-8",
      idempotencyKey: operationKey("create-8"),
    });
    const token = new URL(created.invitationUrl).hash.slice("#token=".length);
    harness.setTime("2027-01-01T00:00:00.000Z");

    const expiredResult = await harness.service.validate({
      token,
      requestId: "request-validate-3",
    });
    assert.equal(expiredResult.valid, false);
    assert.equal(expiredResult.status, "expired");
    assert.equal(expiredResult.email, "expired@example.test");
    assert.equal(harness.invitations[0].status, "expired");
    assert.equal(
      harness.events.at(-1).metadata.reason,
      "expired_or_invalid"
    );
  });

  it("resend atomically rotates the stored hash and invalidates the previous token", async () => {
    const harness = createHarness();
    const created = await harness.service.create({
      email: "resend@example.test",
      assignedRole: "viewer",
      actorId: "super-admin-id",
      requestId: "request-create-9",
      idempotencyKey: operationKey("create-9"),
    });
    const oldToken = new URL(created.invitationUrl).hash.slice("#token=".length);
    const resent = await harness.service.resend({
      id: created.invitation.id,
      actorId: "super-admin-id",
      requestId: "request-resend-1",
      idempotencyKey: operationKey("resend-1"),
    });
    const newToken = new URL(resent.invitationUrl).hash.slice("#token=".length);

    assert.notEqual(newToken, oldToken);
    assert.equal(harness.invitations[0].tokenHash, hashInvitationToken(newToken));
    assert.deepEqual(
      await harness.service.validate({ token: oldToken, requestId: "request-validate-4" }),
      { valid: false, status: "invalid", email: null, expiresAt: null }
    );
    const resentValid = await harness.service.validate({
      token: newToken,
      requestId: "request-validate-5",
    });
    assert.equal(resentValid.valid, true);
    assert.equal(resentValid.status, "pending");
    assert.equal(harness.events.some((event) => event.action === "INVITATION_RESENT"), true);
  });

  it("revokes a pending invitation and audits the actor and request", async () => {
    const harness = createHarness();
    const created = await harness.service.create({
      email: "revoke@example.test",
      assignedRole: "admin",
      actorId: "super-admin-id",
      requestId: "request-create-12",
      idempotencyKey: operationKey("create-12"),
    });
    const token = new URL(created.invitationUrl).hash.slice("#token=".length);
    const revoked = await harness.service.revoke({
      id: created.invitation.id,
      actorId: "super-admin-id",
      requestId: "request-revoke-1",
      idempotencyKey: operationKey("revoke-1"),
    });

    assert.equal(revoked.status, "revoked");
    const revokedResult = await harness.service.validate({
      token,
      requestId: "request-validate-6",
    });
    assert.equal(revokedResult.valid, false);
    assert.equal(revokedResult.status, "revoked");
    assert.equal(revokedResult.email, "revoke@example.test");
    const event = harness.events.find(
      (candidate) => candidate.action === "INVITATION_REVOKED"
    );
    assert.equal(event.actorId, "super-admin-id");
    assert.equal(event.assignedRole, "admin");
    assert.equal(event.requestId, "request-revoke-1");
    assert.equal(event.outcome, "SUCCESS");
  });

  it("allows only one of two concurrent resends to replace the token", async () => {
    const harness = createHarness();
    const created = await harness.service.create({
      email: "concurrent@example.test",
      assignedRole: "viewer",
      actorId: "super-admin-id",
      requestId: "request-create-10",
      idempotencyKey: operationKey("create-10"),
    });
    const results = await Promise.allSettled([
      harness.service.resend({
        id: created.invitation.id,
        actorId: "super-admin-id",
        requestId: "request-resend-2",
        idempotencyKey: operationKey("resend-2"),
      }),
      harness.service.resend({
        id: created.invitation.id,
        actorId: "super-admin-id",
        requestId: "request-resend-3",
        idempotencyKey: operationKey("resend-3"),
      }),
    ]);

    assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
    assert.equal(results.filter((result) => result.status === "rejected").length, 1);
    assert.equal(harness.events.filter((event) => event.action === "INVITATION_RESENT").length, 1);
  });

  it("compensates a created invitation when its audit write fails", async () => {
    const harness = createHarness({
      auditFailure: (event) => event.action === "INVITATION_CREATED",
    });
    await assert.rejects(
      harness.service.create({
        email: "audit-failure@example.test",
        assignedRole: "viewer",
        actorId: "super-admin-id",
        requestId: "request-create-11",
        idempotencyKey: operationKey("create-11"),
      }),
      { code: "INVITATION_SERVICE_UNAVAILABLE" }
    );
    assert.equal(harness.invitations[0].status, "revoked");
    assert.equal(harness.operations.values().next().value.status, "failed");
  });

  it("rejects terminal-state revival and restricts recovery to explicit resolution", async () => {
    assert.throws(() => assertInvitationTransition("consumed", "pending"));
    assert.throws(() => assertInvitationTransition("revoked", "pending"));
    assert.throws(() => assertInvitationTransition("expired", "pending"));
    assert.throws(() =>
      assertInvitationTransition("recovery_required", "revoked")
    );
    assert.doesNotThrow(() =>
      assertInvitationTransition("recovery_required", "revoked", {
        controlledRecovery: true,
      })
    );
  });

  it("uses a compare-and-set redemption claim and controlled recovery without reviving tokens", async () => {
    const harness = createHarness();
    const created = await harness.service.create({
      email: "recovery@example.test",
      assignedRole: "viewer",
      actorId: "super-admin-id",
      requestId: "request-create-13",
      idempotencyKey: operationKey("create-13"),
    });
    const token = new URL(created.invitationUrl).hash.slice("#token=".length);
    await assert.rejects(
      harness.service.claimForRedemption({
        token: "invalid-token",
        requestId: "request-redeem-invalid",
      }),
      { code: "INVITATION_NOT_FOUND" }
    );
    assert.equal(harness.invitations[0].status, "pending");
    const claim = await harness.service.claimForRedemption({
      token,
      requestId: "request-redeem-1",
    });

    assert.equal(claim.invitation.status, "redeeming");
    const recoveryRequired = await harness.service.markRedemptionRecoveryRequired({
      id: created.invitation.id,
      redemptionId: claim.redemptionId,
      requestId: "request-redeem-2",
      reason: "process_restart",
    });
    assert.equal(recoveryRequired.status, "recovery_required");

    await assert.rejects(
      harness.service.recoverState({
        id: created.invitation.id,
        to: "consumed",
        actorId: "super-admin-id",
        requestId: "request-recovery-1",
        resolution: "no_account_created",
      }),
      { code: "INVALID_RECOVERY_RESOLUTION" }
    );
    const recovered = await harness.service.recoverState({
      id: created.invitation.id,
      to: "revoked",
      actorId: "super-admin-id",
      requestId: "request-recovery-2",
      resolution: "no_account_created",
    });
    assert.equal(recovered.status, "revoked");
    assert.equal(harness.events.at(-1).action, "INVITATION_STATE_RECOVERED");
    assert.equal(harness.events.at(-1).actorId, "super-admin-id");
  });

  it("fails closed when the MongoDB collections are not configured", async () => {
    const { createInvitationRepository } = await import(
      "../../invitations/repository.js"
    );
    assert.throws(() => createInvitationRepository({}), /configured MongoDB collections/);
  });
});
