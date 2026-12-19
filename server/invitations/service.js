import { createHash, randomUUID } from "node:crypto";
import { isRole } from "../auth/role-permissions.js";
import {
  createInvitationToken,
  hashInvitationToken,
  isInvitationToken,
} from "./token.js";

export const REDEMPTION_LEASE_MS = 10 * 60 * 1000;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ALLOWED_STATUSES = new Set([
  "pending",
  "redeeming",
  "consumed",
  "revoked",
  "expired",
  "recovery_required",
]);

export class InvitationServiceError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = "InvitationServiceError";
    this.status = status;
    this.code = code;
    this.expose = status !== 500;
  }
}

function hash(value) {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

function safeInvitation(document) {
  if (!document) return null;
  const { tokenHash, ...safe } = document;
  safe.id = safe._id.toString();
  delete safe._id;
  return safe;
}

function operationHash(actorId, action, idempotencyKey) {
  return hash(`${actorId}\0${action}\0${idempotencyKey}`);
}

function validateIdempotencyKey(value) {
  if (
    typeof value !== "string" ||
    value.length < 16 ||
    value.length > 128 ||
    !/^[A-Za-z0-9._~:-]+$/.test(value)
  ) {
    throw new InvitationServiceError(
      400,
      "INVALID_IDEMPOTENCY_KEY",
      "A valid Idempotency-Key header is required."
    );
  }
  return value;
}

function requireActor(actorId) {
  if (typeof actorId !== "string" || actorId.length === 0) {
    throw new InvitationServiceError(
      401,
      "UNAUTHENTICATED",
      "Authentication is required."
    );
  }
}

function normalizeEmail(value) {
  if (
    typeof value !== "string" ||
    value.length > 254 ||
    !EMAIL_PATTERN.test(value.trim())
  ) {
    throw new InvitationServiceError(
      400,
      "INVALID_EMAIL",
      "A valid email address is required."
    );
  }
  return value.trim().toLowerCase();
}

function parseListOptions(input, now) {
  const page = input.page === undefined ? 1 : Number(input.page);
  const limit = input.limit === undefined ? 25 : Number(input.limit);
  if (!Number.isSafeInteger(page) || page < 1) {
    throw new InvitationServiceError(400, "INVALID_PAGE", "Page must be a positive integer.");
  }
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) {
    throw new InvitationServiceError(
      400,
      "INVALID_LIMIT",
      "Limit must be an integer between 1 and 100."
    );
  }
  if (input.status !== undefined && !ALLOWED_STATUSES.has(input.status)) {
    throw new InvitationServiceError(400, "INVALID_STATUS", "Invitation status is invalid.");
  }

  const parseDate = (value, field) => {
    if (value === undefined) return undefined;
    if (typeof value !== "string") {
      throw new InvitationServiceError(400, "INVALID_DATE_FILTER", `${field} is invalid.`);
    }
    const parsed = new Date(value);
    if (!Number.isFinite(parsed.getTime())) {
      throw new InvitationServiceError(400, "INVALID_DATE_FILTER", `${field} is invalid.`);
    }
    return parsed;
  };

  const createdAfter = parseDate(input.createdAfter, "createdAfter");
  const createdBefore = parseDate(input.createdBefore, "createdBefore");
  if (createdAfter && createdBefore && createdAfter > createdBefore) {
    throw new InvitationServiceError(
      400,
      "INVALID_DATE_RANGE",
      "createdAfter must not be later than createdBefore."
    );
  }

  let email;
  if (input.email !== undefined) {
    if (typeof input.email !== "string" || input.email.length > 254) {
      throw new InvitationServiceError(400, "INVALID_EMAIL_FILTER", "Email filter is invalid.");
    }
    email = input.email.trim().toLowerCase();
  }

  return {
    page,
    limit,
    status: input.status,
    email,
    createdAfter,
    createdBefore,
    now,
  };
}

function serviceUnavailable(message = "Invitation service is temporarily unavailable.") {
  return new InvitationServiceError(503, "INVITATION_SERVICE_UNAVAILABLE", message);
}

export function createInvitationService({
  repository,
  audit,
  trustedOrigin,
  expirationHours = 48,
  redemptionLeaseMs = REDEMPTION_LEASE_MS,
  tokenFactory = createInvitationToken,
  now = () => new Date(),
  logger = console,
}) {
  if (
    !repository ||
    !audit ||
    typeof trustedOrigin !== "string" ||
    !Number.isSafeInteger(expirationHours) ||
    expirationHours < 1 ||
    !Number.isSafeInteger(redemptionLeaseMs) ||
    redemptionLeaseMs < 1000
  ) {
    throw new TypeError("Invitation service requires repository, audit, origin, and valid expiry.");
  }

  const expiryMilliseconds = expirationHours * 60 * 60 * 1000;
  if (!Number.isSafeInteger(expiryMilliseconds)) {
    throw new TypeError("Invitation expiry is outside the supported range.");
  }

  function createToken() {
    const generated = tokenFactory();
    if (
      !isInvitationToken(generated?.token) ||
      generated.tokenHash !== hashInvitationToken(generated.token)
    ) {
      throw serviceUnavailable();
    }
    return generated;
  }

  async function recordAudit(event) {
    try {
      await audit.record(event);
    } catch {
      throw serviceUnavailable("Invitation action could not be audited.");
    }
  }

  async function failOperation(id, failureCode) {
    try {
      await repository.failOperation({
        id,
        failedAt: now(),
        failureCode,
      });
    } catch {
      throw serviceUnavailable();
    }
  }

  async function claimOperation({
    actorId,
    action,
    idempotencyKey,
    requestId,
  }) {
    requireActor(actorId);
    const key = validateIdempotencyKey(idempotencyKey);
    const id = operationHash(actorId, action, key);
    const claimed = await repository.beginOperation({
      id,
      actorId,
      action,
      createdAt: now(),
      requestId,
    });
    if (!claimed) {
      throw new InvitationServiceError(
        409,
        "IDEMPOTENCY_KEY_REUSED",
        "This operation key was already used; use a new key for a new action."
      );
    }
    return id;
  }

  async function expireDueForEmail(emailNormalized, requestId) {
    const due = await repository.findExpiredPendingByEmail(emailNormalized, now());
    for (const invitation of due) {
      await expireInvitation(invitation, requestId);
    }
  }

  async function expireInvitation(invitation, requestId) {
    const expiredAt = now();
    const expired = await repository.transition({
      id: invitation._id,
      from: "pending",
      to: "expired",
      expectedVersion: invitation.stateVersion,
      now: expiredAt,
    });
    if (!expired) return null;
    await recordAudit({
      eventId: `invitation:${expired._id}:expired:${expired.stateVersion}`,
      actorId: null,
      action: "INVITATION_EXPIRED",
      invitationId: expired._id.toString(),
      assignedRole: expired.assignedRole,
      createdAt: expiredAt,
      requestId,
      outcome: "SUCCESS",
    });
    return expired;
  }

  async function recordFailure(requestId, invitation, reason) {
    await recordAudit({
      eventId: `invitation-validation:${requestId}`,
      actorId: null,
      action: "INVITATION_VALIDATION_FAILED",
      invitationId: invitation?._id?.toString() ?? null,
      assignedRole: invitation?.assignedRole ?? null,
      createdAt: now(),
      requestId,
      outcome: "REJECTED",
      metadata: { reason },
    });
  }

  function redemptionLeaseExpired(invitation, at) {
    const lease =
      invitation?.redemptionLeaseExpiresAt instanceof Date
        ? invitation.redemptionLeaseExpiresAt
        : invitation?.redeemingAt instanceof Date
          ? new Date(invitation.redeemingAt.getTime() + redemptionLeaseMs)
          : null;
    return Boolean(lease && lease.getTime() <= at.getTime());
  }

  const RECOVERY_REASONS = new Set([
    "account_creation_uncertain",
    "account_creation_failed",
    "verification_delivery_failed",
    "audit_write_failed",
    "process_restart",
  ]);

  async function transitionToRecoveryRequired({ invitation, redemptionId, requestId, reason, userId }) {
    const changedAt = now();
    const recovered = await repository.transition({
      id: invitation._id,
      from: "redeeming",
      to: "recovery_required",
      expectedVersion: invitation.stateVersion,
      now: changedAt,
      redemptionId,
      fields: {
        recoveryReason: RECOVERY_REASONS.has(reason)
          ? reason
          : "account_creation_uncertain",
        redemptionId: null,
        ...(userId ? { createdUserId: String(userId) } : {}),
      },
    });
    if (!recovered) {
      throw new InvitationServiceError(
        409,
        "INVITATION_STATE_CHANGED",
        "Invitation state changed."
      );
    }
    await recordAudit({
      eventId: `invitation:${recovered._id}:recovery-required:${recovered.stateVersion}`,
      actorId: null,
      action: "INVITATION_STATE_RECOVERED",
      invitationId: recovered._id.toString(),
      assignedRole: recovered.assignedRole,
      createdAt: changedAt,
      requestId,
      outcome: "FAILED",
      metadata: { resolution: "recovery_required" },
    });
    return recovered;
  }

  async function compensateUnexposedInvitation({
    invitation,
    requestId,
    actorId,
    action,
    operationId,
  }) {
    let revoked;
    try {
      revoked = await repository.transition({
        id: invitation._id,
        from: "pending",
        to: "revoked",
        expectedVersion: invitation.stateVersion,
        now: now(),
        fields: {
          revokedAt: now(),
          revokedBy: actorId,
          recoveryReason: "one_time_delivery_failed",
        },
      });
    } catch {
      logger.error?.({
        requestId,
        invitationId: invitation._id.toString(),
        event: "invitation_compensation_failed",
      });
    }

    try {
      await repository.failOperation({
        id: operationId,
        failedAt: now(),
        failureCode: "ACTION_NOT_DELIVERED",
      });
    } catch {
      logger.error?.({
        requestId,
        invitationId: invitation._id.toString(),
        event: "invitation_operation_reconciliation_required",
      });
    }

    if (revoked) {
      try {
        await audit.record({
          eventId: `invitation:${revoked._id}:delivery-recovery:${revoked.stateVersion}`,
          actorId,
          action: "INVITATION_STATE_RECOVERED",
          invitationId: revoked._id.toString(),
          assignedRole: revoked.assignedRole,
          createdAt: now(),
          requestId,
          outcome: "SUCCESS",
          metadata: { resolution: "revoked_before_one_time_url_delivery" },
        });
      } catch {
        logger.error?.({
          requestId,
          invitationId: revoked._id.toString(),
          event: "invitation_recovery_audit_failed",
        });
      }
    }
  }

  return Object.freeze({
    async create({ email, name, assignedRole, actorId, requestId, idempotencyKey }) {
      const emailNormalized = normalizeEmail(email);
      if (!isRole(assignedRole)) {
        throw new InvitationServiceError(400, "INVALID_ROLE", "Assigned role is invalid.");
      }
      let normalizedName;
      if (name !== undefined) {
        if (typeof name !== "string" || name.trim().length === 0 || name.trim().length > 100) {
          throw new InvitationServiceError(400, "INVALID_NAME", "Name must be 1 to 100 characters.");
        }
        normalizedName = name.trim();
      }

      const operationId = await claimOperation({
        actorId,
        action: "create",
        idempotencyKey,
        requestId,
      });

      let invitation;
      try {
        await repository.ensureIndexes();
        await expireDueForEmail(emailNormalized, requestId);
        const active = await repository.findActiveByEmail(emailNormalized);
        if (active) {
          throw new InvitationServiceError(
            409,
            "ACTIVE_INVITATION_EXISTS",
            "An active invitation already exists for this email."
          );
        }

        const { token, tokenHash } = createToken();
        const createdAt = now();
        invitation = await repository.insertInvitation({
          emailNormalized,
          ...(normalizedName ? { name: normalizedName } : {}),
          assignedRole,
          tokenHash,
          status: "pending",
          stateVersion: 0,
          createdAt,
          updatedAt: createdAt,
          expiresAt: new Date(createdAt.getTime() + expiryMilliseconds),
          createdBy: actorId,
          requestId,
        });

        try {
          await recordAudit({
            eventId: `invitation:${invitation._id}:created:0`,
            actorId,
            action: "INVITATION_CREATED",
            invitationId: invitation._id.toString(),
            assignedRole,
            createdAt,
            requestId,
            outcome: "SUCCESS",
          });
          const completed = await repository.completeOperation({
            id: operationId,
            invitationId: invitation._id,
            completedAt: now(),
          });
          if (!completed) throw serviceUnavailable();
        } catch {
          await compensateUnexposedInvitation({
            invitation,
            requestId,
            actorId,
            action: "create",
            operationId,
          });
          throw serviceUnavailable("Invitation was not delivered; create a new invitation.");
        }

        return {
          invitation: safeInvitation(invitation),
          invitationUrl: `${trustedOrigin}/signup#token=${encodeURIComponent(token)}`,
        };
      } catch (error) {
        if (error instanceof InvitationServiceError) {
          await failOperation(operationId, error.code);
          throw error;
        }
        if (invitation) {
          await compensateUnexposedInvitation({
            invitation,
            requestId,
            actorId,
            action: "create",
            operationId,
          });
        } else {
          await failOperation(operationId, "CREATE_FAILED");
        }
        if (error?.code === 11000) {
          throw new InvitationServiceError(
            409,
            "ACTIVE_INVITATION_EXISTS",
            "An active invitation already exists for this email."
          );
        }
        if (error instanceof InvitationServiceError) throw error;
        throw serviceUnavailable();
      }
    },

    async list(input = {}) {
      const query = parseListOptions(input, now());
      const result = await repository.list(query);
      return {
        ...result,
        items: result.items.map((item) => {
          if (
            item.status === "pending" &&
            item.expiresAt instanceof Date &&
            item.expiresAt.getTime() <= query.now.getTime()
          ) {
            return { ...item, status: "expired" };
          }
          return item;
        }),
      };
    },

    async resend({ id, actorId, requestId, idempotencyKey }) {
      const operationId = await claimOperation({
        actorId,
        action: "resend",
        idempotencyKey,
        requestId,
      });
      let rotated;
      try {
        const current = await repository.findById(id);
        if (!current) {
          throw new InvitationServiceError(404, "INVITATION_NOT_FOUND", "Invitation was not found.");
        }
        const nowValue = now();
        if (current.status === "pending" && current.expiresAt <= nowValue) {
          await expireInvitation(current, requestId);
          throw new InvitationServiceError(
            409,
            "INVITATION_NOT_RESENDABLE",
            "Only a pending, unexpired invitation can be resent."
          );
        }
        if (current.status !== "pending") {
          throw new InvitationServiceError(
            409,
            "INVITATION_NOT_RESENDABLE",
            "Only a pending, unexpired invitation can be resent."
          );
        }

        const { token, tokenHash } = createToken();
        const sentAt = now();
        rotated = await repository.rotatePendingToken({
          id: current._id,
          expectedVersion: current.stateVersion,
          tokenHash,
          expiresAt: new Date(sentAt.getTime() + expiryMilliseconds),
          now: sentAt,
        });
        if (!rotated) {
          throw new InvitationServiceError(
            409,
            "INVITATION_CHANGED",
            "Invitation changed; retry with a new operation key."
          );
        }

        try {
          await recordAudit({
            eventId: `invitation:${rotated._id}:resent:${rotated.stateVersion}`,
            actorId,
            action: "INVITATION_RESENT",
            invitationId: rotated._id.toString(),
            assignedRole: rotated.assignedRole,
            createdAt: sentAt,
            requestId,
            outcome: "SUCCESS",
          });
          const completed = await repository.completeOperation({
            id: operationId,
            invitationId: rotated._id,
            completedAt: now(),
          });
          if (!completed) throw serviceUnavailable();
        } catch {
          await compensateUnexposedInvitation({
            invitation: rotated,
            requestId,
            actorId,
            action: "resend",
            operationId,
          });
          throw serviceUnavailable("Invitation was not delivered; retry with a new operation key.");
        }

        return {
          invitation: safeInvitation(rotated),
          invitationUrl: `${trustedOrigin}/signup#token=${encodeURIComponent(token)}`,
        };
      } catch (error) {
        if (error instanceof InvitationServiceError) {
          await failOperation(operationId, error.code);
          throw error;
        }
        if (rotated) {
          await compensateUnexposedInvitation({
            invitation: rotated,
            requestId,
            actorId,
            action: "resend",
            operationId,
          });
        } else {
          await failOperation(operationId, "RESEND_FAILED");
        }
        if (error?.code === 11000) {
          throw new InvitationServiceError(409, "INVITATION_CHANGED", "Invitation changed; retry with a new operation key.");
        }
        throw serviceUnavailable();
      }
    },

    async revoke({ id, actorId, requestId, idempotencyKey }) {
      const operationId = await claimOperation({
        actorId,
        action: "revoke",
        idempotencyKey,
        requestId,
      });
      try {
        const current = await repository.findById(id);
        if (!current) {
          throw new InvitationServiceError(404, "INVITATION_NOT_FOUND", "Invitation was not found.");
        }
        const nowValue = now();
        if (current.status === "pending" && current.expiresAt <= nowValue) {
          await expireInvitation(current, requestId);
          throw new InvitationServiceError(
            409,
            "INVITATION_NOT_REVOCABLE",
            "Only a pending, unexpired invitation can be revoked."
          );
        }
        if (current.status !== "pending") {
          throw new InvitationServiceError(
            409,
            "INVITATION_NOT_REVOCABLE",
            "Only a pending, unexpired invitation can be revoked."
          );
        }

        const revokedAt = now();
        const revoked = await repository.transition({
          id: current._id,
          from: "pending",
          to: "revoked",
          expectedVersion: current.stateVersion,
          now: revokedAt,
          fields: { revokedAt, revokedBy: actorId },
        });
        if (!revoked) {
          throw new InvitationServiceError(
            409,
            "INVITATION_CHANGED",
            "Invitation changed; retry with a new operation key."
          );
        }

        await recordAudit({
          eventId: `invitation:${revoked._id}:revoked:${revoked.stateVersion}`,
          actorId,
          action: "INVITATION_REVOKED",
          invitationId: revoked._id.toString(),
          assignedRole: revoked.assignedRole,
          createdAt: revokedAt,
          requestId,
          outcome: "SUCCESS",
        });
        const completed = await repository.completeOperation({
          id: operationId,
          invitationId: revoked._id,
          completedAt: now(),
        });
        if (!completed) throw serviceUnavailable();
        return safeInvitation(revoked);
      } catch (error) {
        await failOperation(
          operationId,
          error instanceof InvitationServiceError ? error.code : "REVOKE_FAILED"
        );
        if (error instanceof InvitationServiceError) throw error;
        throw serviceUnavailable();
      }
    },

    async validate({ token, requestId }) {
      const invalidResponse = {
        valid: false,
        status: "invalid",
        email: null,
        expiresAt: null,
      };
      if (!isInvitationToken(token)) {
        await recordFailure(requestId, null, "invalid");
        return invalidResponse;
      }
      const tokenHash = hashInvitationToken(token);
      let invitation = await repository.findByTokenHash(tokenHash);
      if (!invitation) {
        await recordFailure(requestId, null, "invalid");
        return invalidResponse;
      }
      const validatedAt = now();
      const wasExpiredPending =
        invitation.status === "pending" &&
        invitation.expiresAt instanceof Date &&
        invitation.expiresAt.getTime() <= validatedAt.getTime();
      if (wasExpiredPending) {
        const expired = await expireInvitation(invitation, requestId);
        if (expired) invitation = expired;
      } else if (
        invitation.status === "redeeming" &&
        redemptionLeaseExpired(invitation, validatedAt)
      ) {
        try {
          invitation = await transitionToRecoveryRequired({
            invitation,
            redemptionId: invitation.redemptionId,
            requestId,
            reason: "account_creation_uncertain",
          });
        } catch {
          const fresh = await repository.findById(invitation._id);
          if (fresh) invitation = fresh;
        }
      }
      const status =
        invitation.status === "pending" &&
        invitation.expiresAt instanceof Date &&
        invitation.expiresAt.getTime() <= validatedAt.getTime()
          ? "expired"
          : invitation.status;
      const valid = status === "pending";
      if (!valid) {
        await recordFailure(
          requestId,
          invitation,
          status === "expired" ? "expired_or_invalid" : "invalid"
        );
      }
      return {
        valid,
        status,
        email: invitation.emailNormalized ?? null,
        expiresAt: invitation.expiresAt ?? null,
      };
    },

    async claimForRedemption({ token, requestId, idempotencyKeyHash = null }) {
      if (!isInvitationToken(token)) {
        throw new InvitationServiceError(
          404,
          "INVITATION_NOT_FOUND",
          "Invitation is not available."
        );
      }
      const invitation = await repository.findByTokenHash(
        hashInvitationToken(token)
      );
      if (!invitation) {
        throw new InvitationServiceError(
          404,
          "INVITATION_NOT_FOUND",
          "Invitation is not available."
        );
      }
      const startedAt = now();
      if (
        invitation.status === "pending" &&
        invitation.expiresAt instanceof Date &&
        invitation.expiresAt.getTime() <= startedAt.getTime()
      ) {
        await expireInvitation(invitation, requestId);
        throw new InvitationServiceError(
          404,
          "INVITATION_NOT_FOUND",
          "Invitation is not available."
        );
      }
      const redemptionId = randomUUID();
      const leaseExpiresAt = new Date(startedAt.getTime() + redemptionLeaseMs);
      const claimed = await repository.transition({
        id: invitation._id,
        from: "pending",
        to: "redeeming",
        expectedVersion: invitation.stateVersion,
        now: startedAt,
        fields: {
          redemptionId,
          redeemingAt: startedAt,
          redemptionLeaseExpiresAt: leaseExpiresAt,
          redemptionIdempotencyKeyHash: idempotencyKeyHash,
          redemptionRequestId: requestId ?? null,
        },
      });
      if (!claimed) {
        throw new InvitationServiceError(
          404,
          "INVITATION_NOT_FOUND",
          "Invitation is not available."
        );
      }
      return {
        invitation: safeInvitation(claimed),
        redemptionId,
        requestId,
        leaseExpiresAt,
      };
    },

    async finishRedemption({ id, redemptionId, requestId, userId }) {
      const current = await repository.findById(id);
      if (!current) {
        throw new InvitationServiceError(404, "INVITATION_NOT_FOUND", "Invitation was not found.");
      }
      const completedAt = now();
      const consumed = await repository.transition({
        id: current._id,
        from: "redeeming",
        to: "consumed",
        expectedVersion: current.stateVersion,
        now: completedAt,
        redemptionId,
        fields: {
          consumedAt: completedAt,
          redemptionId: null,
          ...(userId
            ? { createdUserId: String(userId), consumedUserId: String(userId) }
            : {}),
        },
      });
      if (!consumed) {
        throw new InvitationServiceError(
          409,
          "INVITATION_STATE_CHANGED",
          "Invitation state changed."
        );
      }
      await recordAudit({
        eventId: `invitation:${consumed._id}:consumed:${consumed.stateVersion}`,
        actorId: null,
        action: "INVITATION_CONSUMED",
        invitationId: consumed._id.toString(),
        assignedRole: consumed.assignedRole,
        createdAt: completedAt,
        requestId,
        outcome: "SUCCESS",
      });
      return safeInvitation(consumed);
    },

    async markRedemptionRecoveryRequired({ id, redemptionId, requestId, reason, userId }) {
      const current = await repository.findById(id);
      if (!current) {
        throw new InvitationServiceError(404, "INVITATION_NOT_FOUND", "Invitation was not found.");
      }
      const recovered = await transitionToRecoveryRequired({
        invitation: current,
        redemptionId,
        requestId,
        reason,
        userId,
      });
      return safeInvitation(recovered);
    },

    async recoverState({ id, to, actorId, requestId, resolution, userId }) {
      requireActor(actorId);
      if (!["consumed", "revoked"].includes(to)) {
        throw new InvitationServiceError(
          400,
          "INVALID_RECOVERY_RESOLUTION",
          "Recovery must resolve to consumed or revoked."
        );
      }
      if (
        (to === "consumed" && resolution !== "account_confirmed") ||
        (to === "revoked" && resolution !== "no_account_created")
      ) {
        throw new InvitationServiceError(
          400,
          "INVALID_RECOVERY_RESOLUTION",
          "Recovery resolution does not match the requested state."
        );
      }
      const current = await repository.findById(id);
      if (!current) {
        throw new InvitationServiceError(404, "INVITATION_NOT_FOUND", "Invitation was not found.");
      }
      const recoveredAt = now();
      const changed = await repository.transition({
        id: current._id,
        from: "recovery_required",
        to,
        expectedVersion: current.stateVersion,
        now: recoveredAt,
        controlledRecovery: true,
        fields: {
          recoveredAt,
          recoveredBy: actorId,
          recoveryResolution: resolution,
          ...(userId ? { createdUserId: String(userId) } : {}),
          ...(to === "consumed" ? { consumedAt: recoveredAt } : { revokedAt: recoveredAt }),
        },
      });
      if (!changed) {
        throw new InvitationServiceError(
          409,
          "INVITATION_STATE_CHANGED",
          "Invitation state changed."
        );
      }
      await recordAudit({
        eventId: `invitation:${changed._id}:recovered:${changed.stateVersion}`,
        actorId,
        action: "INVITATION_STATE_RECOVERED",
        invitationId: changed._id.toString(),
        assignedRole: changed.assignedRole,
        createdAt: recoveredAt,
        requestId,
        outcome: "SUCCESS",
        metadata: { resolution: to },
      });
      return safeInvitation(changed);
    },
  });
}
