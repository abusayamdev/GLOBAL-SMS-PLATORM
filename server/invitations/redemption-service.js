import { createHash } from "node:crypto";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "../auth/config.js";
import { emailAdapterIsConfigured } from "../auth/email-verification.js";
import { runWithSignupContext } from "../auth/signup-gate.js";
import {
  InvitationServiceError,
  REDEMPTION_LEASE_MS,
} from "./service.js";
import { hashInvitationToken, isInvitationToken } from "./token.js";

// Invitation redemption orchestrates: validate -> reserve (pending ->
// redeeming) -> create the Better Auth account inside the fail-closed signup
// gate -> dispatch email verification -> consume (redeeming -> consumed).
// Any uncertain outcome lands in recovery_required; no other transition is
// attempted and no session is ever issued here (Better Auth is configured
// with autoSignIn:false and requireEmailVerification:true, and this service
// never forwards Better Auth response headers/cookies to the client).

function error(status, code, message) {
  return new InvitationServiceError(status, code, message);
}

function hashIdempotencyKey(key) {
  return createHash("sha256").update(key, "utf8").digest("hex");
}

function validateIdempotencyKey(value) {
  if (
    typeof value !== "string" ||
    value.length < 16 ||
    value.length > 128 ||
    !/^[A-Za-z0-9._~:-]+$/.test(value)
  ) {
    throw error(
      400,
      "INVALID_IDEMPOTENCY_KEY",
      "A valid Idempotency-Key header is required."
    );
  }
  return value;
}

function unavailable(message = "Account setup is temporarily unavailable.") {
  return error(503, "ACCOUNT_SETUP_UNAVAILABLE", message);
}

function recoveryRequiredError(marked) {
  return error(
    marked ? 409 : 503,
    "RECOVERY_REQUIRED",
    "Account setup could not be completed. Please contact an administrator."
  );
}

export function createTrustedAuthHeaders(trustedOrigin) {
  return new Headers({
    origin: trustedOrigin,
    host: new URL(trustedOrigin).host,
  });
}

export function createRedemptionService({
  invitationService,
  repository,
  userRepository,
  authApi,
  emailVerificationAdapter,
  trustedOrigin,
  redemptionLeaseMs = REDEMPTION_LEASE_MS,
  now = () => new Date(),
  logger = console,
  runSignup = runWithSignupContext,
  ensureDatabaseReady = null,
}) {
  if (
    !invitationService ||
    typeof invitationService.claimForRedemption !== "function" ||
    typeof invitationService.finishRedemption !== "function" ||
    typeof invitationService.markRedemptionRecoveryRequired !== "function" ||
    typeof invitationService.validate !== "function" ||
    !repository ||
    typeof repository.findByTokenHash !== "function" ||
    typeof repository.findById !== "function" ||
    typeof repository.setRedemptionCreatedUser !== "function" ||
    !userRepository ||
    typeof userRepository.findByEmail !== "function" ||
    typeof userRepository.findById !== "function" ||
    !authApi ||
    typeof authApi.signUpEmail !== "function" ||
    typeof authApi.sendVerificationEmail !== "function" ||
    typeof trustedOrigin !== "string" ||
    (ensureDatabaseReady !== null && typeof ensureDatabaseReady !== "function")
  ) {
    throw new TypeError("Redemption service requires complete dependencies.");
  }

  function leaseExpired(invitation, at = now()) {
    const lease =
      invitation?.redemptionLeaseExpiresAt instanceof Date
        ? invitation.redemptionLeaseExpiresAt
        : invitation?.redeemingAt instanceof Date
          ? new Date(invitation.redeemingAt.getTime() + redemptionLeaseMs)
          : null;
    return Boolean(lease && lease.getTime() <= at.getTime());
  }

  function successResult(email, idempotentReplay = false) {
    return {
      status: "verification_pending",
      email,
      emailVerified: false,
      ...(idempotentReplay ? { idempotentReplay: true } : {}),
    };
  }

  async function tryMarkRecovery({ id, redemptionId, requestId, reason, userId }) {
    try {
      return await invitationService.markRedemptionRecoveryRequired({
        id,
        redemptionId,
        requestId,
        reason,
        userId,
      });
    } catch {
      try {
        logger.error?.({
          requestId,
          invitationId: String(id),
          event: "redemption_recovery_mark_failed",
        });
      } catch {}
      return null;
    }
  }

  // Returns a success result for an idempotent replay, throws a mapped error
  // for every other non-pending state, and returns null for pending.
  async function replayOrThrow(invitation, { idempotencyKeyHash, requestId }) {
    switch (invitation.status) {
      case "pending":
        return null;
      case "consumed":
        if (
          idempotencyKeyHash &&
          invitation.redemptionIdempotencyKeyHash === idempotencyKeyHash &&
          invitation.createdUserId
        ) {
          return successResult(invitation.emailNormalized, true);
        }
        throw error(
          409,
          "INVITATION_ALREADY_USED",
          "This invitation has already been used."
        );
      case "revoked":
        throw error(
          409,
          "INVITATION_REVOKED",
          "This invitation is no longer valid."
        );
      case "expired":
        throw error(409, "INVITATION_EXPIRED", "This invitation has expired.");
      case "recovery_required":
        throw recoveryRequiredError(true);
      case "redeeming": {
        if (leaseExpired(invitation)) {
          await tryMarkRecovery({
            id: invitation._id,
            redemptionId: invitation.redemptionId,
            requestId,
            reason: "account_creation_uncertain",
          });
          throw recoveryRequiredError(true);
        }
        throw error(
          409,
          "INVITATION_IN_PROGRESS",
          "This invitation is already being used. If you just submitted, retry shortly with the same submission."
        );
      }
      default:
        throw error(404, "INVITATION_NOT_FOUND", "Invitation is not available.");
    }
  }

  async function redeem({ token, name, password, requestId, idempotencyKey }) {
    const key = validateIdempotencyKey(idempotencyKey);
    const idempotencyKeyHash = hashIdempotencyKey(key);

    if (
      typeof name !== "string" ||
      name.trim().length === 0 ||
      name.trim().length > 100
    ) {
      throw error(400, "INVALID_NAME", "Name must be 1 to 100 characters.");
    }
    const normalizedName = name.trim();
    if (
      typeof password !== "string" ||
      password.length < PASSWORD_MIN_LENGTH ||
      password.length > PASSWORD_MAX_LENGTH
    ) {
      throw error(
        400,
        "INVALID_PASSWORD",
        `Password must be ${PASSWORD_MIN_LENGTH} to ${PASSWORD_MAX_LENGTH} characters.`
      );
    }

    if (!emailAdapterIsConfigured(emailVerificationAdapter)) {
      throw error(
        503,
        "EMAIL_VERIFICATION_NOT_CONFIGURED",
        "Account setup is temporarily unavailable."
      );
    }

    if (ensureDatabaseReady) {
      try {
        await ensureDatabaseReady();
      } catch {
        throw error(
          503,
          "DATABASE_NOT_READY",
          "Account setup is temporarily unavailable."
        );
      }
    }

    if (!isInvitationToken(token)) {
      throw error(404, "INVITATION_NOT_FOUND", "Invitation is not available.");
    }

    let invitation;
    try {
      invitation = await repository.findByTokenHash(hashInvitationToken(token));
    } catch {
      throw unavailable();
    }
    if (!invitation) {
      throw error(404, "INVITATION_NOT_FOUND", "Invitation is not available.");
    }

    const checkedAt = now();
    if (
      invitation.status === "pending" &&
      invitation.expiresAt instanceof Date &&
      invitation.expiresAt.getTime() <= checkedAt.getTime()
    ) {
      await invitationService.validate({ token, requestId });
      throw error(409, "INVITATION_EXPIRED", "This invitation has expired.");
    }
    if (invitation.status !== "pending") {
      const replay = await replayOrThrow(invitation, {
        idempotencyKeyHash,
        requestId,
      });
      if (replay) return replay;
      // replayOrThrow returns null only for pending; unreachable guard.
      throw error(404, "INVITATION_NOT_FOUND", "Invitation is not available.");
    }

    const email = invitation.emailNormalized;

    // Pre-reservation checks: duplicate account and creator authority. These
    // reads never consume the invitation.
    let existingUser;
    let creator;
    try {
      existingUser = await userRepository.findByEmail(email);
      creator = await userRepository.findById(invitation.createdBy);
    } catch {
      throw unavailable();
    }
    if (existingUser) {
      throw error(
        409,
        "EMAIL_ALREADY_REGISTERED",
        "An account already exists for the invited email address."
      );
    }
    if (
      !creator ||
      creator.role !== "super_admin" ||
      creator.emailVerified !== true ||
      creator.banned === true
    ) {
      throw error(
        403,
        "INVITATION_NOT_GRANTABLE",
        "This invitation cannot be redeemed."
      );
    }

    let claim;
    try {
      claim = await invitationService.claimForRedemption({
        token,
        requestId,
        idempotencyKeyHash,
      });
    } catch (claimError) {
      if (claimError?.code === "INVITATION_NOT_FOUND") {
        let fresh = null;
        try {
          fresh = await repository.findByTokenHash(hashInvitationToken(token));
        } catch {}
        if (fresh && fresh.status !== "pending") {
          const replay = await replayOrThrow(fresh, {
            idempotencyKeyHash,
            requestId,
          });
          if (replay) return replay;
        }
      }
      throw claimError;
    }

    const claimedId = claim.invitation.id;
    const redemptionId = claim.redemptionId;
    const role = claim.invitation.assignedRole;
    const redeemingAt =
      claim.invitation.redeemingAt instanceof Date
        ? claim.invitation.redeemingAt
        : now();
    const leaseExpiresAt =
      claim.leaseExpiresAt ??
      claim.invitation.redemptionLeaseExpiresAt ??
      null;

    // Step 4: create the account through Better Auth's documented server
    // sign-up API, inside the signup-gate context. Better Auth hashes the
    // password, enforces its configured policy, and (autoSignIn:false +
    // requireEmailVerification:true) creates no session.
    let signUpResult = null;
    try {
      signUpResult = await runSignup(
        {
          invitationId: String(claimedId),
          redemptionId,
          emailNormalized: email,
          role,
          leaseExpiresAt,
        },
        () =>
          authApi.signUpEmail({
            body: { name: normalizedName, email, password },
            headers: createTrustedAuthHeaders(trustedOrigin),
          })
      );
    } catch {
      // The outcome is established below by reading the user collection;
      // an HTTP-layer error alone never proves whether a write occurred.
      signUpResult = null;
    }

    let createdUser = null;
    let lookupFailed = false;
    const returnedUser = signUpResult?.user ?? null;

    if (returnedUser?.id && !signUpResult?.token) {
      try {
        createdUser = await userRepository.findById(returnedUser.id);
      } catch {
        lookupFailed = true;
      }
    }

    if (!createdUser && !lookupFailed) {
      // A sign-up error (or a synthetic duplicate response from Better Auth)
      // does not prove whether a user record was written. Look the account
      // up before deciding; never assume from the HTTP outcome.
      let byEmail = null;
      try {
        byEmail = await userRepository.findByEmail(email);
      } catch {
        lookupFailed = true;
      }
      if (byEmail && !lookupFailed) {
        const createdDuringRedemption =
          byEmail.createdAt instanceof Date &&
          byEmail.createdAt.getTime() >= redeemingAt.getTime() - 5000;
        if (
          createdDuringRedemption &&
          byEmail.email === email &&
          byEmail.role === role
        ) {
          createdUser = byEmail;
        } else {
          const marked = await tryMarkRecovery({
            id: claimedId,
            redemptionId,
            requestId,
            reason: "account_creation_uncertain",
            userId: byEmail.id,
          });
          throw recoveryRequiredError(Boolean(marked));
        }
      }
    }

    if (!createdUser) {
      const marked = await tryMarkRecovery({
        id: claimedId,
        redemptionId,
        requestId,
        reason: "account_creation_failed",
        userId: returnedUser?.id ?? null,
      });
      throw recoveryRequiredError(Boolean(marked));
    }

    if (
      signUpResult?.token ||
      createdUser.email !== email ||
      createdUser.role !== role ||
      createdUser.banned === true
    ) {
      const marked = await tryMarkRecovery({
        id: claimedId,
        redemptionId,
        requestId,
        reason: "account_creation_uncertain",
        userId: createdUser.id,
      });
      throw recoveryRequiredError(Boolean(marked));
    }

    // Record the created user ID while still redeeming, so a later crash
    // leaves reconcilable evidence.
    try {
      await repository.setRedemptionCreatedUser({
        id: claimedId,
        redemptionId,
        userId: createdUser.id,
        now: now(),
      });
    } catch {
      try {
        logger.error?.({
          requestId,
          invitationId: String(claimedId),
          event: "redemption_created_user_record_failed",
        });
      } catch {}
    }

    // Dispatch email verification through Better Auth's documented server
    // API (sendOnSignUp is disabled so delivery success is observable here).
    if (createdUser.emailVerified !== true) {
      try {
        await authApi.sendVerificationEmail({
          body: { email },
          headers: createTrustedAuthHeaders(trustedOrigin),
        });
      } catch {
        const marked = await tryMarkRecovery({
          id: claimedId,
          redemptionId,
          requestId,
          reason: "verification_delivery_failed",
          userId: createdUser.id,
        });
        throw recoveryRequiredError(Boolean(marked));
      }
    }

    // Step 5: consume the invitation exactly once.
    try {
      await invitationService.finishRedemption({
        id: claimedId,
        redemptionId,
        requestId,
        userId: createdUser.id,
      });
    } catch {
      let fresh = null;
      try {
        fresh = await repository.findById(claimedId);
      } catch {}
      if (fresh?.status === "consumed") {
        // The consumption transition committed; only its audit write may
        // have failed. The account and verification dispatch are complete,
        // so report success and leave the audit gap for reconciliation.
        try {
          logger.error?.({
            requestId,
            invitationId: String(claimedId),
            event: "redemption_consumed_audit_failed",
          });
        } catch {}
        return successResult(email);
      }
      const marked = await tryMarkRecovery({
        id: claimedId,
        redemptionId,
        requestId,
        reason: "account_creation_uncertain",
        userId: createdUser.id,
      });
      throw recoveryRequiredError(Boolean(marked));
    }

    return successResult(email);
  }

  return Object.freeze({ redeem });
}

export function createRecoveryService({
  invitationService,
  repository,
  userRepository,
  authApi,
  emailVerificationAdapter,
  trustedOrigin,
  redemptionLeaseMs = REDEMPTION_LEASE_MS,
  now = () => new Date(),
  logger = console,
  ensureDatabaseReady = null,
}) {
  if (
    !invitationService ||
    typeof invitationService.recoverState !== "function" ||
    typeof invitationService.markRedemptionRecoveryRequired !== "function" ||
    !repository ||
    typeof repository.findById !== "function" ||
    !userRepository ||
    typeof userRepository.findByEmail !== "function" ||
    typeof userRepository.findById !== "function" ||
    !authApi ||
    typeof authApi.sendVerificationEmail !== "function" ||
    typeof trustedOrigin !== "string" ||
    (ensureDatabaseReady !== null && typeof ensureDatabaseReady !== "function")
  ) {
    throw new TypeError("Recovery service requires complete dependencies.");
  }

  function leaseExpired(invitation, at = now()) {
    const lease =
      invitation?.redemptionLeaseExpiresAt instanceof Date
        ? invitation.redemptionLeaseExpiresAt
        : invitation?.redeemingAt instanceof Date
          ? new Date(invitation.redeemingAt.getTime() + redemptionLeaseMs)
          : null;
    return Boolean(lease && lease.getTime() <= at.getTime());
  }

  // Authenticated (Super Admin) reconciliation for invitations stuck in
  // redeeming (expired lease) or recovery_required. It proves account
  // ownership from live user records before resolving: consumed only when
  // the account created during redemption matches the invitation role and
  // email (resending verification first when still unverified); revoked
  // only when no such account exists. It never deletes accounts and never
  // issues sessions.
  async function reconcile({ id, actorId, requestId }) {
    if (typeof actorId !== "string" || actorId.length === 0) {
      throw error(401, "UNAUTHENTICATED", "Authentication is required.");
    }
    if (ensureDatabaseReady) {
      try {
        await ensureDatabaseReady();
      } catch {
        throw error(503, "DATABASE_NOT_READY", "Recovery is temporarily unavailable.");
      }
    }
    let invitation;
    try {
      invitation = await repository.findById(id);
    } catch {
      throw unavailable();
    }
    if (!invitation) {
      throw error(404, "INVITATION_NOT_FOUND", "Invitation was not found.");
    }

    if (invitation.status === "redeeming") {
      if (!leaseExpired(invitation)) {
        throw error(
          409,
          "INVITATION_IN_PROGRESS",
          "This invitation redemption is still in progress."
        );
      }
      invitation = await invitationService.markRedemptionRecoveryRequired({
        id: invitation._id,
        redemptionId: invitation.redemptionId,
        requestId,
        reason: "account_creation_uncertain",
      });
      const fresh = await repository.findById(invitation.id ?? id);
      if (fresh) invitation = fresh;
    }

    if (invitation.status !== "recovery_required") {
      throw error(
        409,
        "INVITATION_STATE_CHANGED",
        "Invitation is not awaiting recovery."
      );
    }

    let account = null;
    try {
      if (invitation.createdUserId) {
        account = await userRepository.findById(invitation.createdUserId);
      }
      if (!account) {
        account = await userRepository.findByEmail(invitation.emailNormalized);
      }
    } catch {
      throw unavailable();
    }

    const recordedUserId = invitation.createdUserId
      ? String(invitation.createdUserId)
      : null;
    const createdDuringRedemption =
      account?.createdAt instanceof Date &&
      invitation.redeemingAt instanceof Date &&
      account.createdAt.getTime() >= invitation.redeemingAt.getTime() - 5000;
    const isRecordedUser = Boolean(account && recordedUserId && account.id === recordedUserId);
    const ours = Boolean(
      account &&
        account.email === invitation.emailNormalized &&
        account.role === invitation.assignedRole &&
        (isRecordedUser ||
          (!recordedUserId && createdDuringRedemption))
    );

    if (
      account &&
      isRecordedUser &&
      (account.email !== invitation.emailNormalized ||
        account.role !== invitation.assignedRole)
    ) {
      throw error(
        409,
        "RECOVERY_ACCOUNT_MISMATCH",
        "The recorded account does not match this invitation; manual investigation is required."
      );
    }

    if (ours) {
      if (account.emailVerified !== true) {
        if (!emailAdapterIsConfigured(emailVerificationAdapter)) {
          throw error(
            503,
            "EMAIL_VERIFICATION_NOT_CONFIGURED",
            "Email verification delivery is not configured."
          );
        }
        try {
          await authApi.sendVerificationEmail({
            body: { email: invitation.emailNormalized },
            headers: createTrustedAuthHeaders(trustedOrigin),
          });
        } catch {
          throw error(
            503,
            "VERIFICATION_DELIVERY_FAILED",
            "Verification email could not be delivered; the invitation remains in recovery."
          );
        }
      }
      return invitationService.recoverState({
        id: invitation._id,
        to: "consumed",
        actorId,
        requestId,
        resolution: "account_confirmed",
        userId: account.id,
      });
    }

    try {
      logger.error?.({
        requestId,
        invitationId: String(invitation._id),
        event: "invitation_recovery_resolved_without_account",
      });
    } catch {}
    return invitationService.recoverState({
      id: invitation._id,
      to: "revoked",
      actorId,
      requestId,
      resolution: "no_account_created",
    });
  }

  return Object.freeze({ reconcile });
}
