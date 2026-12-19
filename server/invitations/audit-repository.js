import { isRole } from "../auth/role-permissions.js";

const ALLOWED_ACTIONS = new Set([
  "INVITATION_CREATED",
  "INVITATION_RESENT",
  "INVITATION_REVOKED",
  "INVITATION_EXPIRED",
  "INVITATION_CONSUMED",
  "INVITATION_VALIDATION_FAILED",
  "INVITATION_STATE_RECOVERED",
]);

const ALLOWED_OUTCOMES = new Set(["SUCCESS", "REJECTED", "FAILED"]);
const ALLOWED_METADATA = new Set([
  "invalid",
  "expired_or_invalid",
  "revoked_before_one_time_url_delivery",
  "recovery_required",
  "consumed",
  "revoked",
]);

function safeMetadata(metadata = {}) {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) {
    throw new TypeError("Invalid invitation audit metadata.");
  }
  const keys = Object.keys(metadata);
  if (
    keys.length > 1 ||
    keys.some((key) => key !== "reason" && key !== "resolution")
  ) {
    throw new TypeError("Invitation audit metadata contains unsupported fields.");
  }
  const value = metadata.reason ?? metadata.resolution;
  if (value !== undefined && !ALLOWED_METADATA.has(value)) {
    throw new TypeError("Invitation audit metadata contains an unsupported value.");
  }
  return value === undefined ? {} : { [keys[0]]: value };
}

export function createInvitationAuditRepository({ collection }) {
  if (!collection || typeof collection.insertOne !== "function") {
    throw new TypeError("Invitation audit repository requires an audit collection.");
  }

  return Object.freeze({
    async record(event) {
      if (
        typeof event?.eventId !== "string" ||
        !ALLOWED_ACTIONS.has(event.action) ||
        !ALLOWED_OUTCOMES.has(event.outcome) ||
        typeof event.requestId !== "string" ||
        event.requestId.length > 128 ||
        typeof event.eventId !== "string" ||
        event.eventId.length > 300 ||
        !(event.createdAt instanceof Date) ||
        (event.actorId !== undefined &&
          event.actorId !== null &&
          typeof event.actorId !== "string") ||
        (event.invitationId !== undefined &&
          event.invitationId !== null &&
          typeof event.invitationId !== "string") ||
        (event.assignedRole !== undefined &&
          event.assignedRole !== null &&
          !isRole(event.assignedRole))
      ) {
        throw new TypeError("Invalid invitation audit event.");
      }

      const document = {
        _id: event.eventId,
        actorId: event.actorId ?? null,
        action: event.action,
        targetType: "invitation",
        targetId: event.invitationId ?? null,
        assignedRole: event.assignedRole ?? null,
        result: event.outcome,
        requestId: event.requestId,
        metadata: safeMetadata(event.metadata),
        createdAt: event.createdAt,
      };

      try {
        await collection.insertOne(document);
      } catch (error) {
        if (error?.code !== 11000) throw error;
        const existing = await collection.findOne({ _id: event.eventId });
        if (
          existing?.action !== document.action ||
          existing?.result !== document.result ||
          existing?.requestId !== document.requestId
        ) {
          throw new Error("Invitation audit event identifier collision.");
        }
      }
    },
  });
}
