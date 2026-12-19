import { ObjectId } from "mongodb";
import {
  createImgbbImageHost,
  ImageHostingError,
} from "./image-hosting.js";

// Owner-scoped Sender ID requests service.
// - Admin/Super Admin with sender_ids.manage can submit/list their own requests.
// - Super Admin review (approve/reject) is a separate route guard and audit
//   action; Admin can delete their own non-approved request if needed.
// - Evidence images are uploaded to ImgBB by the server adapter and only the
//   safe hosted URLs are stored in MongoDB (never the API key or image bytes).

export class SenderIdError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = "SenderIdError";
    this.status = status;
    this.code = code;
    this.expose = status === 503;
  }
}

const SENDER_NAME_PATTERN = /^[A-Za-z0-9 ]{1,11}$/;
const COUNTRY_PATTERN = /^[\p{L} .'-]{2,80}$/u;

function safeId(value) {
  return value === undefined || value === null ? "" : String(value);
}

function toIso(value) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isFinite(date.getTime()) ? date.toISOString() : null;
}

function parseTargetId(targetId) {
  if (typeof targetId !== "string" || !/^[a-f0-9]{24}$/i.test(targetId)) {
    throw new SenderIdError(400, "INVALID_SENDER_ID", "A valid Sender ID record id is required.");
  }
  return new ObjectId(targetId);
}

function normalizeSenderName(value) {
  if (typeof value !== "string") {
    throw new SenderIdError(
      400,
      "INVALID_SENDER_NAME",
      "Enter a Sender ID of 1 to 11 letters, numbers or spaces."
    );
  }
  const trimmed = value.trim().replace(/\s+/g, " ").toUpperCase();
  if (!trimmed || !SENDER_NAME_PATTERN.test(trimmed)) {
    throw new SenderIdError(
      400,
      "INVALID_SENDER_NAME",
      "Enter a Sender ID of 1 to 11 letters, numbers or spaces."
    );
  }
  return trimmed;
}

function normalizeCountry(value) {
  if (typeof value !== "string") {
    throw new SenderIdError(400, "INVALID_COUNTRY", "Enter a destination country.");
  }
  const trimmed = value.trim();
  if (!COUNTRY_PATTERN.test(trimmed)) {
    throw new SenderIdError(400, "INVALID_COUNTRY", "Enter a destination country.");
  }
  return trimmed;
}

function normalizeReviewNote(value, decision) {
  if (value !== undefined && value !== null && typeof value !== "string") {
    throw new SenderIdError(400, "INVALID_REVIEW_NOTE", "Review note must be text.");
  }
  const trimmed = typeof value === "string" ? value.trim() : "";
  if (trimmed.length > 300) {
    throw new SenderIdError(400, "INVALID_REVIEW_NOTE", "Review note must be 300 characters or fewer.");
  }
  if (decision === "reject" && !trimmed) {
    return "Rejected by Super Admin";
  }
  return trimmed || null;
}

function serializeSenderId(document) {
  return {
    id: safeId(document._id),
    name: typeof document.name === "string" ? document.name : "",
    country: typeof document.country === "string" ? document.country : "",
    status: typeof document.status === "string" ? document.status : "pending",
    ownerUserId: safeId(document.ownerUserId),
    ownerName: document.ownerName ?? "",
    ownerEmail: document.ownerEmail ?? "",
    evidenceImage:
      document.evidenceImage && typeof document.evidenceImage === "object"
        ? {
            url: document.evidenceImage.url ?? null,
            displayUrl:
              document.evidenceImage.displayUrl ?? document.evidenceImage.url ?? null,
            thumbUrl:
              document.evidenceImage.thumbUrl ?? document.evidenceImage.url ?? null,
            hostedBy: document.evidenceImage.hostedBy ?? "imgbb",
            uploadedAt: toIso(document.evidenceImage.uploadedAt),
          }
        : null,
    reviewNote: document.reviewNote ?? null,
    reviewedBy: document.reviewedBy ?? null,
    reviewedByEmail: document.reviewedByEmail ?? null,
    reviewedAt: toIso(document.reviewedAt),
    createdAt: toIso(document.createdAt),
    updatedAt: toIso(document.updatedAt),
  };
}

export function createSenderIdService({
  database,
  imageHost = createImgbbImageHost(),
  now = () => new Date(),
} = {}) {
  if (!database?.collection) {
    throw new TypeError("Sender ID service requires a MongoDB database instance.");
  }
  if (!imageHost || typeof imageHost.uploadDataUrl !== "function") {
    throw new TypeError("Sender ID service requires an image host adapter.");
  }

  const senderIds = database.collection("sender_ids");
  const auditEvents = database.collection("audit_events");
  let indexesPromise = null;

  async function ensureIndexes() {
    if (indexesPromise) return indexesPromise;
    if (typeof senderIds.createIndex !== "function") return undefined;
    indexesPromise = Promise.all([
      senderIds.createIndex(
        { ownerUserId: 1, createdAt: -1 },
        { name: "sender_ids_owner_created_idx" }
      ),
      senderIds.createIndex(
        { status: 1, createdAt: -1 },
        { name: "sender_ids_status_created_idx" }
      ),
    ]).catch((error) => {
      indexesPromise = null;
      throw error;
    });
    return indexesPromise;
  }

  async function recordAudit({ actor, action, target, metadata, requestId }) {
    try {
      await auditEvents.insertOne({
        actorId: safeId(actor?.id ?? actor?._id),
        actorEmail: actor?.email ?? null,
        actorRole: actor?.role ?? null,
        action,
        targetType: "sender_id",
        targetId: safeId(target._id),
        targetEmail: null,
        targetRole: null,
        result: "SUCCESS",
        metadata: metadata ?? {},
        requestId: requestId ?? null,
        createdAt: now(),
      });
      return true;
    } catch {
      return false;
    }
  }

  async function listSenderIds({ actor }) {
    await ensureIndexes();
    const filter =
      actor?.role === "super_admin" ? {} : { ownerUserId: safeId(actor?.id) };
    const docs = await senderIds
      .find(filter)
      .sort({ createdAt: -1 })
      .toArray();
    const serialized = docs.map(serializeSenderId);
    return {
      senderIds: serialized,
      summary: {
        total: serialized.length,
        pending: serialized.filter((item) => item.status === "pending").length,
        approved: serialized.filter((item) => item.status === "approved").length,
        rejected: serialized.filter((item) => item.status === "rejected").length,
      },
    };
  }

  async function createSenderId({
    actor,
    name,
    country,
    imageDataUrl,
    requestId,
  }) {
    await ensureIndexes();
    const normalizedName = normalizeSenderName(name);
    const normalizedCountry = normalizeCountry(country);
    const ownerUserId = safeId(actor?.id ?? actor?._id);
    if (!ownerUserId) {
      throw new SenderIdError(401, "UNAUTHENTICATED", "Authentication is required.");
    }

    const duplicate = await senderIds.findOne({
      ownerUserId,
      name: normalizedName,
      country: normalizedCountry,
      status: { $in: ["pending", "approved"] },
    });
    if (duplicate) {
      throw new SenderIdError(
        409,
        "SENDER_ID_ALREADY_EXISTS",
        "A pending or approved request for this Sender ID and country already exists."
      );
    }

    let evidenceImage = null;
    if (imageDataUrl !== undefined && imageDataUrl !== null && imageDataUrl !== "") {
      try {
        evidenceImage = await imageHost.uploadDataUrl(imageDataUrl, {
          name: `${normalizedName}-${normalizedCountry}`,
        });
      } catch (error) {
        if (error instanceof ImageHostingError) {
          throw new SenderIdError(error.status, error.code, error.message);
        }
        throw new SenderIdError(
          503,
          "IMAGE_UPLOAD_FAILED",
          "Image upload failed. Please try again later."
        );
      }
    }

    const timestamp = now();
    const document = {
      ownerUserId,
      ownerName: typeof actor?.name === "string" ? actor.name : "",
      ownerEmail: typeof actor?.email === "string" ? actor.email : "",
      name: normalizedName,
      country: normalizedCountry,
      status: "pending",
      evidenceImage,
      reviewNote: null,
      reviewedBy: null,
      reviewedByEmail: null,
      reviewedAt: null,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    const result = await senderIds.insertOne(document);
    const created = { ...document, _id: result.insertedId };
    const auditRecorded = await recordAudit({
      actor,
      action: "SENDER_ID_REQUESTED",
      target: created,
      metadata: {
        name: normalizedName,
        country: normalizedCountry,
        hasEvidenceImage: Boolean(evidenceImage),
        evidenceHostedBy: evidenceImage?.hostedBy ?? null,
      },
      requestId,
    });
    return {
      senderId: serializeSenderId(created),
      auditRecorded,
    };
  }

  async function reviewSenderId({
    actor,
    id,
    decision,
    reviewNote,
    requestId,
  }) {
    await ensureIndexes();
    if (actor?.role !== "super_admin") {
      throw new SenderIdError(403, "FORBIDDEN", "Only Super Admin can review Sender IDs.");
    }
    if (decision !== "approve" && decision !== "reject") {
      throw new SenderIdError(
        400,
        "INVALID_DECISION",
        "Decision must be approve or reject."
      );
    }
    const objectId = parseTargetId(id);
    const existing = await senderIds.findOne({ _id: objectId });
    if (!existing) {
      throw new SenderIdError(404, "SENDER_ID_NOT_FOUND", "Sender ID request not found.");
    }
    if (existing.status !== "pending") {
      throw new SenderIdError(
        409,
        "SENDER_ID_ALREADY_REVIEWED",
        "This Sender ID request has already been reviewed."
      );
    }
    const note = normalizeReviewNote(reviewNote, decision);
    const nextStatus = decision === "approve" ? "approved" : "rejected";
    const timestamp = now();
    const update = await senderIds.updateOne(
      { _id: objectId, status: "pending" },
      {
        $set: {
          status: nextStatus,
          reviewNote: note,
          reviewedBy: safeId(actor?.id ?? actor?._id),
          reviewedByEmail: actor?.email ?? null,
          reviewedAt: timestamp,
          updatedAt: timestamp,
        },
      }
    );
    if (update?.modifiedCount !== 1) {
      throw new SenderIdError(
        409,
        "SENDER_ID_ALREADY_REVIEWED",
        "This Sender ID request has already been reviewed."
      );
    }
    const updated = await senderIds.findOne({ _id: objectId });
    const safeTarget = updated ?? existing;
    const auditRecorded = await recordAudit({
      actor,
      action: decision === "approve" ? "SENDER_ID_APPROVED" : "SENDER_ID_REJECTED",
      target: safeTarget,
      metadata: {
        name: safeTarget.name,
        country: safeTarget.country,
        previousStatus: "pending",
        newStatus: nextStatus,
        reviewNote: note,
      },
      requestId,
    });
    return {
      senderId: serializeSenderId(safeTarget),
      auditRecorded,
    };
  }

  async function deleteSenderId({ actor, id, requestId }) {
    await ensureIndexes();
    const objectId = parseTargetId(id);
    const target = await senderIds.findOne({ _id: objectId });
    if (!target) {
      throw new SenderIdError(404, "SENDER_ID_NOT_FOUND", "Sender ID request not found.");
    }
    const actorId = safeId(actor?.id ?? actor?._id);
    const isOwner = safeId(target.ownerUserId) === actorId;
    const isSuperAdmin = actor?.role === "super_admin";
    if (!isOwner && !isSuperAdmin) {
      throw new SenderIdError(403, "FORBIDDEN", "You cannot delete this Sender ID request.");
    }
    if (!isSuperAdmin && target.status === "approved") {
      throw new SenderIdError(
        409,
        "APPROVED_SENDER_ID_CANNOT_BE_DELETED",
        "Approved Sender IDs cannot be deleted by the requester."
      );
    }
    if (typeof senderIds.deleteOne !== "function") {
      throw new SenderIdError(
        503,
        "SENDER_ID_DELETE_UNAVAILABLE",
        "Sender ID deletion is temporarily unavailable."
      );
    }
    await senderIds.deleteOne({ _id: objectId });
    const remaining = await senderIds.findOne({ _id: objectId });
    if (remaining) {
      throw new SenderIdError(
        500,
        "SENDER_ID_DELETE_FAILED",
        "Sender ID deletion could not be verified."
      );
    }
    const auditRecorded = await recordAudit({
      actor,
      action: "SENDER_ID_DELETED",
      target,
      metadata: {
        name: target.name,
        country: target.country,
        status: target.status,
      },
      requestId,
    });
    return { success: true, deleted: true, senderId: safeId(target._id), auditRecorded };
  }

  return Object.freeze({
    listSenderIds,
    createSenderId,
    reviewSenderId,
    deleteSenderId,
  });
}
