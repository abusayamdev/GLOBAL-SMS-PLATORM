import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createInvitationService } from "../../invitations/service.js";
import { assertInvitationTransition } from "../../invitations/state-machine.js";
import { createInvitationToken } from "../../invitations/token.js";
import {
  createRecoveryService,
  createRedemptionService,
} from "../../invitations/redemption-service.js";
import { getSignupContext } from "../../auth/signup-gate.js";
import {
  createMockEmailVerificationAdapter,
  createUnconfiguredEmailVerificationAdapter,
} from "../../auth/email-verification.js";

class TestId {
  constructor(value) {
    this.value = value;
  }
  toString() {
    return this.value;
  }
}

const PASSWORD = "password-1234";
let submitSequence = 0;
function submitKey() {
  submitSequence += 1;
  return `redeem-submit-key-${submitSequence}`;
}

function createHarness({
  signUpBehavior = "ok",
  emailConfigured = true,
  auditFailure = null,
  ensureDatabaseReady = null,
} = {}) {
  const invitations = [];
  const operations = new Map();
  const events = [];
  const logs = [];
  const users = new Map();
  const state = {
    sendBehavior: "ok",
    signUpCalls: [],
    sendCalls: [],
    sentEmails: [],
    userSequence: 0,
    currentTime: new Date("2026-12-19T00:00:00.000Z"),
  };

  const repository = {
    async ensureIndexes() {},
    async insertInvitation(document) {
      const saved = { ...document, _id: new TestId(String(invitations.length + 1)) };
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
    async findByRedemptionId(redemptionId) {
      return invitations.find((item) => item.redemptionId === redemptionId) ?? null;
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
        return safe;
      });
      return { items, page, limit, total: invitations.length };
    },
    async transition({ id, from, to, expectedVersion, now, fields = {}, redemptionId }) {
      const invitation = invitations.find(
        (item) => item._id.toString() === String(id?.toString?.() ?? id)
      );
      if (
        !invitation ||
        invitation.status !== from ||
        invitation.stateVersion !== expectedVersion ||
        (redemptionId && invitation.redemptionId !== redemptionId) ||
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
      const invitation = invitations.find(
        (item) => item._id.toString() === String(id?.toString?.() ?? id)
      );
      if (!invitation || invitation.status !== "pending" || invitation.stateVersion !== expectedVersion) {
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
        Object.assign(operation, { status: "failed", failedAt, failureCode });
      }
    },
    async setRedemptionCreatedUser({ id, redemptionId, userId, now }) {
      const invitation = invitations.find(
        (item) => item._id.toString() === String(id?.toString?.() ?? id)
      );
      if (
        !invitation ||
        invitation.status !== "redeeming" ||
        invitation.redemptionId !== redemptionId
      ) {
        return null;
      }
      Object.assign(invitation, {
        createdUserId: String(userId),
        updatedAt: now,
        stateVersion: invitation.stateVersion + 1,
      });
      return invitation;
    },
  };

  const audit = {
    async record(event) {
      if (auditFailure?.(event)) throw new Error("audit store unavailable");
      events.push({ ...event });
    },
  };

  const logger = {
    error(entry) {
      logs.push(entry);
    },
  };

  const invitationService = createInvitationService({
    repository,
    audit,
    trustedOrigin: "https://app.example.test",
    expirationHours: 48,
    redemptionLeaseMs: 60_000,
    tokenFactory: createInvitationToken,
    now: () => new Date(state.currentTime),
    logger,
  });

  const creator = {
    id: "super-admin-1",
    email: "admin@example.test",
    name: "Super Admin",
    emailVerified: true,
    role: "super_admin",
    banned: false,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
  };
  users.set(creator.id, creator);

  const userRepository = {
    async findByEmail(email) {
      return (
        [...users.values()].find((user) => user.email === email.toLowerCase()) ?? null
      );
    },
    async findById(id) {
      return users.get(String(id)) ?? null;
    },
  };

  const authApi = {
    async signUpEmail({ body, headers }) {
      state.signUpCalls.push({
        email: body.email,
        name: body.name,
        origin: headers.get("origin"),
      });
      const signupContext = getSignupContext();
      if (!signupContext) throw new Error("signup gate context missing");
      if (signUpBehavior === "throw-before") {
        throw new Error("simulated failure before write");
      }
      state.userSequence += 1;
      const user = {
        id: `created-user-${state.userSequence}`,
        email: body.email,
        name: body.name,
        emailVerified: false,
        role: signupContext.role,
        banned: false,
        createdAt: new Date(state.currentTime),
      };
      users.set(user.id, user);
      if (signUpBehavior === "throw-after") {
        throw new Error("simulated failure after write");
      }
      if (signUpBehavior === "synthetic-duplicate") {
        users.delete(user.id);
        return {
          token: null,
          user: { id: "synthetic-id", email: body.email, emailVerified: false },
        };
      }
      return { token: null, user };
    },
    async sendVerificationEmail({ body }) {
      state.sendCalls.push(body.email);
      if (state.sendBehavior === "throw") {
        throw new Error("simulated provider failure");
      }
      state.sentEmails.push({
        email: body.email,
        token: "verification-token-secret-value",
        url: "https://app.example.test/api/auth/verify-email?token=verification-token-secret-value",
      });
      return { status: true };
    },
  };

  const emailVerificationAdapter = emailConfigured
    ? createMockEmailVerificationAdapter()
    : createUnconfiguredEmailVerificationAdapter();

  const redemptionService = createRedemptionService({
    invitationService,
    repository,
    userRepository,
    authApi,
    emailVerificationAdapter,
    trustedOrigin: "https://app.example.test",
    redemptionLeaseMs: 60_000,
    now: () => new Date(state.currentTime),
    logger,
    ensureDatabaseReady,
  });
  const recoveryService = createRecoveryService({
    invitationService,
    repository,
    userRepository,
    authApi,
    emailVerificationAdapter,
    trustedOrigin: "https://app.example.test",
    redemptionLeaseMs: 60_000,
    now: () => new Date(state.currentTime),
    logger,
  });

  return {
    invitations,
    events,
    logs,
    users,
    creator,
    state,
    invitationService,
    redemptionService,
    recoveryService,
    addUser(user) {
      users.set(user.id, user);
      return user;
    },
    setTime(value) {
      state.currentTime = new Date(value);
    },
    async invite(email, assignedRole = "user") {
      submitSequence += 1;
      const created = await invitationService.create({
        email,
        assignedRole,
        actorId: creator.id,
        requestId: `request-invite-${submitSequence}`,
        idempotencyKey: `invite-operation-key-${submitSequence}`,
      });
      const token = new URL(created.invitationUrl).hash.slice("#token=".length);
      return { invitation: created.invitation, token };
    },
    inviteeUsers() {
      return [...users.values()].filter((user) => user.id !== creator.id);
    },
  };
}

describe("invitation redemption", () => {
  it("redeems valid invitations for every approved role", async () => {
    for (const role of ["super_admin", "admin", "user"]) {
      const harness = createHarness();
      const email = `invited-${role}@example.test`;
      const { token } = await harness.invite(email, role);
      const result = await harness.redemptionService.redeem({
        token,
        name: "Invited User",
        password: PASSWORD,
        requestId: `request-redeem-${role}`,
        idempotencyKey: submitKey(),
      });
      assert.deepEqual(result, {
        status: "verification_pending",
        email,
        emailVerified: false,
      });
      const created = harness.inviteeUsers();
      assert.equal(created.length, 1);
      assert.equal(created[0].role, role);
      assert.equal(created[0].email, email);
      assert.equal(created[0].emailVerified, false);
      assert.equal(harness.invitations[0].status, "consumed");
      assert.equal(harness.invitations[0].createdUserId, created[0].id);
      assert.equal(harness.state.sendCalls.length, 1);
      assert.equal(harness.state.signUpCalls[0].origin, "https://app.example.test");
    }
  });

  it("rejects invalid, expired, revoked, and replayed invitations", async () => {
    const invalid = createHarness();
    await assert.rejects(
      invalid.redemptionService.redeem({
        token: "invalid-token",
        name: "User",
        password: PASSWORD,
        requestId: "request-invalid",
        idempotencyKey: submitKey(),
      }),
      { code: "INVITATION_NOT_FOUND" }
    );
    assert.equal(invalid.state.signUpCalls.length, 0);

    const expired = createHarness();
    const expiredInvite = await expired.invite("expired@example.test");
    expired.setTime("2026-12-22T00:00:01.000Z");
    await assert.rejects(
      expired.redemptionService.redeem({
        token: expiredInvite.token,
        name: "User",
        password: PASSWORD,
        requestId: "request-expired",
        idempotencyKey: submitKey(),
      }),
      { code: "INVITATION_EXPIRED" }
    );
    assert.equal(expired.invitations[0].status, "expired");
    assert.equal(expired.inviteeUsers().length, 0);

    const revoked = createHarness();
    const revokedInvite = await revoked.invite("revoked@example.test");
    await revoked.invitationService.revoke({
      id: revokedInvite.invitation.id,
      actorId: revoked.creator.id,
      requestId: "request-revoke",
      idempotencyKey: "revoke-operation-key-0001",
    });
    await assert.rejects(
      revoked.redemptionService.redeem({
        token: revokedInvite.token,
        name: "User",
        password: PASSWORD,
        requestId: "request-revoked",
        idempotencyKey: submitKey(),
      }),
      { code: "INVITATION_REVOKED" }
    );
    assert.equal(revoked.inviteeUsers().length, 0);

    const replay = createHarness();
    const replayInvite = await replay.invite("replay@example.test");
    const firstKey = submitKey();
    await replay.redemptionService.redeem({
      token: replayInvite.token,
      name: "User",
      password: PASSWORD,
      requestId: "request-replay-1",
      idempotencyKey: firstKey,
    });
    await assert.rejects(
      replay.redemptionService.redeem({
        token: replayInvite.token,
        name: "User",
        password: PASSWORD,
        requestId: "request-replay-2",
        idempotencyKey: submitKey(),
      }),
      { code: "INVITATION_ALREADY_USED" }
    );
    const idempotent = await replay.redemptionService.redeem({
      token: replayInvite.token,
      name: "User",
      password: PASSWORD,
      requestId: "request-replay-3",
      idempotencyKey: firstKey,
    });
    assert.equal(idempotent.idempotentReplay, true);
    assert.equal(replay.inviteeUsers().length, 1);
    assert.equal(replay.state.signUpCalls.length, 1);
  });

  it("rejects duplicate emails, tampered roles, and bad passwords before/at creation", async () => {
    const duplicate = createHarness();
    const dupInvite = await duplicate.invite("duplicate@example.test");
    duplicate.addUser({
      id: "existing-user",
      email: "duplicate@example.test",
      name: "Existing",
      emailVerified: true,
      role: "user",
      banned: false,
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
    });
    await assert.rejects(
      duplicate.redemptionService.redeem({
        token: dupInvite.token,
        name: "User",
        password: PASSWORD,
        requestId: "request-duplicate",
        idempotencyKey: submitKey(),
      }),
      { code: "EMAIL_ALREADY_REGISTERED" }
    );
    assert.equal(duplicate.invitations[0].status, "pending");
    assert.equal(duplicate.state.signUpCalls.length, 0);

    const tampered = createHarness();
    const tamperInvite = await tampered.invite("user@example.test", "user");
    await tampered.redemptionService.redeem({
      token: tamperInvite.token,
      name: "User",
      password: PASSWORD,
      role: "super_admin",
      email: "attacker@example.test",
      requestId: "request-tamper",
      idempotencyKey: submitKey(),
    });
    assert.equal(tampered.inviteeUsers()[0].role, "user");
    assert.equal(tampered.inviteeUsers()[0].email, "user@example.test");

    const weak = createHarness();
    const weakInvite = await weak.invite("weak@example.test");
    for (const password of ["short", "x".repeat(129)]) {
      await assert.rejects(
        weak.redemptionService.redeem({
          token: weakInvite.token,
          name: "User",
          password,
          requestId: "request-weak",
          idempotencyKey: submitKey(),
        }),
        { code: "INVALID_PASSWORD" }
      );
    }
    assert.equal(weak.invitations[0].status, "pending");
    assert.equal(weak.state.signUpCalls.length, 0);
  });

  it("refuses redemption when the creator is no longer a verified Super Admin", async () => {
    const harness = createHarness();
    const { token } = await harness.invite("orphan@example.test", "super_admin");
    harness.users.delete(harness.creator.id);
    await assert.rejects(
      harness.redemptionService.redeem({
        token,
        name: "User",
        password: PASSWORD,
        requestId: "request-orphan",
        idempotencyKey: submitKey(),
      }),
      { code: "INVITATION_NOT_GRANTABLE" }
    );
    assert.equal(harness.invitations[0].status, "pending");
    assert.equal(harness.state.signUpCalls.length, 0);
  });

  it("rejects signup before reservation when email verification is unconfigured", async () => {
    const harness = createHarness({ emailConfigured: false });
    const { token } = await harness.invite("no-mail@example.test");
    await assert.rejects(
      harness.redemptionService.redeem({
        token,
        name: "User",
        password: PASSWORD,
        requestId: "request-no-mail",
        idempotencyKey: submitKey(),
      }),
      { code: "EMAIL_VERIFICATION_NOT_CONFIGURED" }
    );
    assert.equal(harness.invitations[0].status, "pending");
    assert.equal(harness.state.signUpCalls.length, 0);
  });

  it("allows only one of two concurrent redemption attempts", async () => {
    const harness = createHarness();
    const { token } = await harness.invite("race@example.test");
    const attempt = (suffix) =>
      harness.redemptionService.redeem({
        token,
        name: "User",
        password: PASSWORD,
        requestId: `request-race-${suffix}`,
        idempotencyKey: submitKey(),
      });
    const results = await Promise.allSettled([attempt("a"), attempt("b")]);
    assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
    assert.equal(results.filter((r) => r.status === "rejected").length, 1);
    assert.equal(harness.inviteeUsers().length, 1);
    assert.equal(harness.invitations[0].status, "consumed");
  });

  it("moves definitely-failed creation to recovery and reconciles to revoked", async () => {
    const harness = createHarness({ signUpBehavior: "throw-before" });
    const { token, invitation } = await harness.invite("failed@example.test");
    await assert.rejects(
      harness.redemptionService.redeem({
        token,
        name: "User",
        password: PASSWORD,
        requestId: "request-failed",
        idempotencyKey: submitKey(),
      }),
      { code: "RECOVERY_REQUIRED" }
    );
    assert.equal(harness.invitations[0].status, "recovery_required");
    assert.equal(harness.inviteeUsers().length, 0);
    const recovered = await harness.recoveryService.reconcile({
      id: invitation.id,
      actorId: harness.creator.id,
      requestId: "request-reconcile-failed",
    });
    assert.equal(recovered.status, "revoked");
  });

  it("completes redemption when signup fails after the user was written", async () => {
    const harness = createHarness({ signUpBehavior: "throw-after" });
    const { token } = await harness.invite("after-write@example.test", "admin");
    const result = await harness.redemptionService.redeem({
      token,
      name: "User",
      password: PASSWORD,
      requestId: "request-after-write",
      idempotencyKey: submitKey(),
    });
    assert.equal(result.status, "verification_pending");
    assert.equal(harness.invitations[0].status, "consumed");
    assert.equal(harness.inviteeUsers().length, 1);
    assert.equal(harness.inviteeUsers()[0].role, "admin");
  });

  it("enters recovery when verification delivery fails and reconciles to consumed", async () => {
    const harness = createHarness();
    harness.state.sendBehavior = "throw";
    const { token, invitation } = await harness.invite("delivery@example.test", "admin");
    const key = submitKey();
    await assert.rejects(
      harness.redemptionService.redeem({
        token,
        name: "User",
        password: PASSWORD,
        requestId: "request-delivery",
        idempotencyKey: key,
      }),
      { code: "RECOVERY_REQUIRED" }
    );
    assert.equal(harness.invitations[0].status, "recovery_required");
    assert.ok(harness.invitations[0].createdUserId);
    assert.equal(harness.inviteeUsers().length, 1);

    await assert.rejects(
      harness.redemptionService.redeem({
        token,
        name: "User",
        password: PASSWORD,
        requestId: "request-delivery-retry",
        idempotencyKey: key,
      }),
      { code: "RECOVERY_REQUIRED" }
    );
    assert.equal(harness.state.signUpCalls.length, 1);

    harness.state.sendBehavior = "ok";
    const outcomes = await Promise.allSettled([
      harness.recoveryService.reconcile({
        id: invitation.id,
        actorId: harness.creator.id,
        requestId: "request-reconcile-1",
      }),
      harness.recoveryService.reconcile({
        id: invitation.id,
        actorId: harness.creator.id,
        requestId: "request-reconcile-2",
      }),
    ]);
    assert.equal(outcomes.filter((r) => r.status === "fulfilled").length, 1);
    assert.equal(outcomes.filter((r) => r.status === "rejected").length, 1);
    assert.equal(harness.invitations[0].status, "consumed");
    assert.equal(harness.inviteeUsers().length, 1);
  });

  it("treats a synthetic duplicate response as recovery, never success", async () => {
    const harness = createHarness({ signUpBehavior: "synthetic-duplicate" });
    const { token } = await harness.invite("synthetic@example.test");
    await assert.rejects(
      harness.redemptionService.redeem({
        token,
        name: "User",
        password: PASSWORD,
        requestId: "request-synthetic",
        idempotencyKey: submitKey(),
      }),
      { code: "RECOVERY_REQUIRED" }
    );
    assert.equal(harness.invitations[0].status, "recovery_required");
    assert.equal(harness.inviteeUsers().length, 0);
  });

  it("marks expired redemption leases as recovery_required on validate", async () => {
    const harness = createHarness();
    const { token } = await harness.invite("stale@example.test");
    await harness.invitationService.claimForRedemption({
      token,
      requestId: "request-stale-claim",
    });
    harness.setTime("2026-12-19T00:02:00.000Z");
    const result = await harness.invitationService.validate({
      token,
      requestId: "request-stale-validate",
    });
    assert.equal(result.valid, false);
    assert.equal(result.status, "recovery_required");
    assert.equal(harness.invitations[0].status, "recovery_required");
  });

  it("never exposes passwords, invitation tokens, or verification tokens", async () => {
    const harness = createHarness();
    const { token } = await harness.invite("secret@example.test");
    const result = await harness.redemptionService.redeem({
      token,
      name: "User",
      password: PASSWORD,
      requestId: "request-secret",
      idempotencyKey: submitKey(),
    });
    const serialized = JSON.stringify({
      result,
      events: harness.events,
      logs: harness.logs,
    });
    assert.equal(serialized.includes(PASSWORD), false);
    assert.equal(serialized.includes(token), false);
    assert.equal(serialized.includes("verification-token-secret-value"), false);
    await assert.rejects(
      harness.redemptionService.redeem({
        token,
        name: "User",
        password: PASSWORD,
        requestId: "request-secret-2",
        idempotencyKey: "missing-length",
      }),
      { code: "INVALID_IDEMPOTENCY_KEY" }
    );
  });

  it("fails closed with DATABASE_NOT_READY before reserving when indexes are not ready", async () => {
    const harness = createHarness({
      ensureDatabaseReady: async () => {
        const error = new Error("index detail must not leak");
        error.code = "DATABASE_NOT_READY";
        throw error;
      },
    });
    const { token } = await harness.invite("not-ready@example.test");
    await assert.rejects(
      harness.redemptionService.redeem({
        token,
        name: "User",
        password: PASSWORD,
        requestId: "request-not-ready",
        idempotencyKey: submitKey(),
      }),
      (error) => {
        assert.equal(error.code, "DATABASE_NOT_READY");
        assert.equal(error.status, 503);
        assert.equal(JSON.stringify(error.message).includes("index detail"), false);
        return true;
      }
    );
    assert.equal(harness.invitations[0].status, "pending");
    assert.equal(harness.state.signUpCalls.length, 0);
    assert.equal(harness.inviteeUsers().length, 0);
  });
});
