export const INVITATION_STATES = Object.freeze([
  "pending",
  "redeeming",
  "consumed",
  "revoked",
  "expired",
  "recovery_required",
]);

const TRANSITIONS = Object.freeze({
  pending: Object.freeze(["redeeming", "revoked", "expired"]),
  redeeming: Object.freeze(["consumed", "recovery_required"]),
  recovery_required: Object.freeze(["consumed", "revoked"]),
  consumed: Object.freeze([]),
  revoked: Object.freeze([]),
  expired: Object.freeze([]),
});

export class InvalidInvitationTransitionError extends Error {
  constructor(from, to) {
    super(`Invitation cannot transition from ${from} to ${to}.`);
    this.name = "InvalidInvitationTransitionError";
    this.code = "INVALID_INVITATION_TRANSITION";
  }
}

export function assertInvitationTransition(from, to, { controlledRecovery = false } = {}) {
  if (
    !INVITATION_STATES.includes(from) ||
    !INVITATION_STATES.includes(to) ||
    !TRANSITIONS[from].includes(to) ||
    (from === "recovery_required" && !controlledRecovery)
  ) {
    throw new InvalidInvitationTransitionError(from, to);
  }
}

export function getEffectiveInvitationState(invitation, now = new Date()) {
  if (
    invitation?.status === "pending" &&
    invitation.expiresAt instanceof Date &&
    invitation.expiresAt.getTime() <= now.getTime()
  ) {
    return "expired";
  }
  return INVITATION_STATES.includes(invitation?.status)
    ? invitation.status
    : null;
}
