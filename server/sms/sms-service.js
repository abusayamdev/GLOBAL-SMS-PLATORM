import { randomUUID } from "node:crypto";
import { ObjectId } from "mongodb";
import {
  analyzeSmsText,
  SMS_MAX_TEXT_LENGTH,
  SmsProviderError,
} from "./sms-provider.js";

// Owner-scoped SMS service. Validates E.164 recipients and GSM/UCS-2 segments,
// requires an approved Sender ID available to the actor, supports idempotent
// submissions, records the full status lifecycle in MongoDB, and delegates
// actual delivery to a provider-independent adapter (mock by default; Twilio
// when explicitly configured). Message text/recipient are never written to
// audit events or logs.

const SEND_BODY_FIELDS = Object.freeze([
  "recipient",
  "senderIdId",
  "text",
  "idempotencyKey",
]);
const ALLOWED_STATUSES = new Set([
  "PENDING_SUBMISSION",
  "PROVIDER_ACCEPTED",
  "DELIVERED",
  "FAILED",
  "UNKNOWN",
]);
const E164_PATTERN = /^\+[1-9]\d{7,14}$/;

export class SmsError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = "SmsError";
    this.status = status;
    this.code = code;
    this.expose = status === 503;
  }
}

function safeId(value) {
  return value === undefined || value === null ? "" : String(value);
}

function toIso(value) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isFinite(date.getTime()) ? date.toISOString() : null;
}

function nowDate(now) {
  const value = now();
  return value instanceof Date ? value : new Date(value);
}

function requireOwner(actor) {
  const ownerUserId = safeId(actor?.id ?? actor?._id);
  if (!ownerUserId) {
    throw new SmsError(401, "UNAUTHENTICATED", "Authentication is required.");
  }
  return ownerUserId;
}

function requirePlainBody(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new SmsError(400, "INVALID_REQUEST", "SMS request body is invalid.");
  }
  const keys = Object.keys(body);
  if (keys.some((key) => !SEND_BODY_FIELDS.includes(key))) {
    throw new SmsError(
      400,
      "INVALID_REQUEST",
      "SMS request body contains unsupported fields.",
    );
  }
}

function parseSenderId(value) {
  if (typeof value !== "string" || !/^[a-f0-9]{24}$/i.test(value)) {
    throw new SmsError(400, "INVALID_SENDER_ID", "Choose a valid Sender ID.");
  }
  return new ObjectId(value);
}

function parseMessageId(value) {
  if (typeof value !== "string" || !/^[a-f0-9]{24}$/i.test(value)) {
    throw new SmsError(
      400,
      "INVALID_MESSAGE_ID",
      "A valid message id is required.",
    );
  }
  return new ObjectId(value);
}

function normalizeRecipient(value) {
  if (typeof value !== "string") {
    throw new SmsError(
      400,
      "INVALID_RECIPIENT",
      "Enter a valid recipient number in international E.164 format, for example +8801711000001.",
    );
  }
  const cleaned = value.trim().replace(/[\s().-]/g, "");
  if (!E164_PATTERN.test(cleaned)) {
    throw new SmsError(
      400,
      "INVALID_RECIPIENT",
      "Enter a valid recipient number in international E.164 format, for example +8801711000001.",
    );
  }
  return cleaned;
}

function normalizeText(value) {
  if (typeof value !== "string") {
    throw new SmsError(
      400,
      "INVALID_MESSAGE_TEXT",
      `Enter a message between 1 and ${SMS_MAX_TEXT_LENGTH} characters.`,
    );
  }
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value)) {
    throw new SmsError(
      400,
      "INVALID_MESSAGE_TEXT",
      "Message contains unsupported characters.",
    );
  }
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > SMS_MAX_TEXT_LENGTH) {
    throw new SmsError(
      400,
      "INVALID_MESSAGE_TEXT",
      `Enter a message between 1 and ${SMS_MAX_TEXT_LENGTH} characters.`,
    );
  }
  return trimmed;
}

function normalizeIdempotencyKey(value, idFactory) {
  if (value === undefined || value === null || value === "") {
    return idFactory();
  }
  if (typeof value !== "string") {
    throw new SmsError(
      400,
      "INVALID_IDEMPOTENCY_KEY",
      "Idempotency key must be 1 to 100 letters, numbers, dots, underscores, colons or hyphens.",
    );
  }
  const trimmed = value.trim();
  if (!/^[A-Za-z0-9._:-]{1,100}$/.test(trimmed)) {
    throw new SmsError(
      400,
      "INVALID_IDEMPOTENCY_KEY",
      "Idempotency key must be 1 to 100 letters, numbers, dots, underscores, colons or hyphens.",
    );
  }
  return trimmed;
}

function normalizeProviderResult(result, provider) {
  const status = ALLOWED_STATUSES.has(result?.status)
    ? result.status
    : "UNKNOWN";
  return {
    status,
    providerMessageId:
      typeof result?.providerMessageId === "string" && result.providerMessageId
        ? result.providerMessageId.slice(0, 255)
        : null,
    providerStatus:
      typeof result?.providerStatus === "string" && result.providerStatus
        ? result.providerStatus.slice(0, 64)
        : null,
    providerReasonCode:
      result?.providerReasonCode === undefined ||
      result?.providerReasonCode === null
        ? null
        : String(result.providerReasonCode).slice(0, 64),
    simulated:
      typeof result?.simulated === "boolean"
        ? result.simulated
        : Boolean(provider.simulated),
  };
}

function serializeMessage(document) {
  const provider =
    typeof document.provider === "string" ? document.provider : "mock";
  return {
    id: safeId(document._id),
    senderIdId: document.senderIdId ? safeId(document.senderIdId) : null,
    senderName:
      typeof document.senderName === "string" ? document.senderName : "",
    senderCountry:
      typeof document.senderCountry === "string" ? document.senderCountry : "",
    recipient:
      typeof document.recipientE164 === "string" ? document.recipientE164 : "",
    text: typeof document.text === "string" ? document.text : "",
    encoding:
      typeof document.encoding === "string" ? document.encoding : "GSM-7",
    segmentCount: Number.isSafeInteger(document.segmentCount)
      ? document.segmentCount
      : 1,
    status: typeof document.status === "string" ? document.status : "UNKNOWN",
    provider,
    simulated:
      typeof document.simulated === "boolean"
        ? document.simulated
        : provider === "mock",
    providerMessageId: document.providerMessageId ?? null,
    providerStatus: document.providerStatus ?? null,
    providerReasonCode: document.providerReasonCode ?? null,
    failureCode: document.failureCode ?? null,
    createdAt: toIso(document.createdAt),
    updatedAt: toIso(document.updatedAt),
    providerAcceptedAt: toIso(document.providerAcceptedAt),
    deliveredAt: toIso(document.deliveredAt),
  };
}

export function createSmsService({
  database,
  provider,
  now = () => new Date(),
  idFactory = () => randomUUID(),
} = {}) {
  if (!database?.collection) {
    throw new TypeError("SMS service requires a MongoDB database instance.");
  }
  if (
    !provider ||
    typeof provider.send !== "function" ||
    typeof provider.describe !== "function" ||
    typeof provider.isConfigured !== "function"
  ) {
    throw new TypeError("SMS service requires a provider adapter.");
  }

  const messages = database.collection("sms_messages");
  const senderIds = database.collection("sender_ids");
  const auditEvents = database.collection("audit_events");
  let indexesPromise = null;

  async function ensureIndexes() {
    if (indexesPromise) return indexesPromise;
    if (typeof messages.createIndex !== "function") return undefined;
    indexesPromise = Promise.all([
      messages.createIndex(
        { ownerUserId: 1, createdAt: -1 },
        { name: "sms_messages_owner_created_idx" },
      ),
      messages.createIndex(
        { ownerUserId: 1, idempotencyKey: 1 },
        {
          name: "sms_messages_owner_idempotency_uidx",
          unique: true,
          partialFilterExpression: { idempotencyKey: { $type: "string" } },
        },
      ),
      messages.createIndex(
        { provider: 1, providerMessageId: 1 },
        {
          name: "sms_messages_provider_message_uidx",
          unique: true,
          partialFilterExpression: { providerMessageId: { $type: "string" } },
        },
      ),
    ]).catch((error) => {
      indexesPromise = null;
      throw error;
    });
    return indexesPromise;
  }

  async function recordAudit({
    actor,
    action,
    targetId,
    metadata,
    result = "SUCCESS",
    requestId,
  }) {
    try {
      await auditEvents.insertOne({
        actorId: safeId(actor?.id ?? actor?._id),
        actorEmail: actor?.email ?? null,
        actorRole: actor?.role ?? null,
        action,
        targetType: "sms_message",
        targetId: safeId(targetId),
        targetEmail: null,
        targetRole: null,
        result,
        metadata: metadata ?? {},
        requestId: requestId ?? null,
        createdAt: nowDate(now),
      });
      return true;
    } catch {
      return false;
    }
  }

  function getProviderStatus() {
    return provider.describe();
  }

  async function listMessages({ actor }) {
    await ensureIndexes();
    const ownerUserId = requireOwner(actor);
    const docs = await messages
      .find({ ownerUserId })
      .sort({ createdAt: -1 })
      .toArray();
    const serialized = docs.map(serializeMessage);
    return {
      messages: serialized,
      summary: {
        total: serialized.length,
        accepted: serialized.filter(
          (item) => item.status === "PROVIDER_ACCEPTED",
        ).length,
        delivered: serialized.filter((item) => item.status === "DELIVERED")
          .length,
        failed: serialized.filter((item) => item.status === "FAILED").length,
        testMessages: serialized.filter((item) => item.simulated).length,
      },
      provider: {
        name: provider.name,
        mode: provider.mode ?? (provider.live ? "live" : "test"),
        live: Boolean(provider.live),
        simulated: Boolean(provider.simulated),
        configured: provider.isConfigured(),
      },
    };
  }

  async function getMessage({ actor, messageId }) {
    await ensureIndexes();
    const ownerUserId = requireOwner(actor);
    const objectId = parseMessageId(messageId);
    const message = await messages.findOne({
      _id: objectId,
      ownerUserId,
    });
    if (!message) {
      throw new SmsError(
        404,
        "SMS_MESSAGE_NOT_FOUND",
        "SMS message not found.",
      );
    }
    return { message: serializeMessage(message) };
  }

  async function sendSms({ actor, body, requestId }) {
    await ensureIndexes();
    const ownerUserId = requireOwner(actor);
    requirePlainBody(body);
    const recipientE164 = normalizeRecipient(body.recipient);
    const senderObjectId = parseSenderId(body.senderIdId);
    const text = normalizeText(body.text);
    const idempotencyKey = normalizeIdempotencyKey(
      body.idempotencyKey,
      idFactory,
    );

    const existing = await messages.findOne({ ownerUserId, idempotencyKey });
    if (existing) {
      return { message: serializeMessage(existing), created: false };
    }

    if (!provider.isConfigured()) {
      throw new SmsError(
        503,
        "SMS_PROVIDER_NOT_CONFIGURED",
        "SMS provider is not configured.",
      );
    }

    const senderFilter = { _id: senderObjectId, status: "approved" };
    if (actor?.role !== "super_admin") {
      senderFilter.ownerUserId = ownerUserId;
    }
    const sender = await senderIds.findOne(senderFilter);
    if (!sender) {
      throw new SmsError(
        400,
        "SENDER_ID_NOT_AVAILABLE",
        "Choose an approved Sender ID available to your account.",
      );
    }

    const analysis = analyzeSmsText(text);
    const timestamp = nowDate(now);
    const document = {
      ownerUserId,
      idempotencyKey,
      senderIdId: sender._id,
      senderName: typeof sender.name === "string" ? sender.name : "",
      senderCountry: typeof sender.country === "string" ? sender.country : "",
      recipientE164,
      text,
      encoding: analysis.encoding,
      segmentCount: analysis.segmentCount,
      status: "PENDING_SUBMISSION",
      provider: provider.name,
      simulated: Boolean(provider.simulated),
      providerMessageId: null,
      providerStatus: null,
      providerReasonCode: null,
      failureCode: null,
      providerAcceptedAt: null,
      deliveredAt: null,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    let insertedId;
    try {
      const inserted = await messages.insertOne(document);
      insertedId = inserted.insertedId;
    } catch (error) {
      if (error?.code === 11000) {
        const raced = await messages.findOne({ ownerUserId, idempotencyKey });
        if (raced) {
          return { message: serializeMessage(raced), created: false };
        }
      }
      throw error;
    }

    const auditBase = {
      actor,
      targetId: insertedId,
      requestId,
    };
    await recordAudit({
      ...auditBase,
      action: "SMS_SUBMIT",
      metadata: {
        provider: provider.name,
        senderIdId: safeId(sender._id),
        testMode: Boolean(provider.simulated),
      },
    });

    let providerResult;
    try {
      providerResult = await provider.send({
        to: recipientE164,
        text,
        senderIdName: document.senderName,
      });
    } catch (error) {
      const failureCode =
        error instanceof SmsProviderError && typeof error.code === "string"
          ? error.code.slice(0, 64)
          : error?.code && /^[A-Z0-9_]{1,64}$/.test(String(error.code))
            ? String(error.code)
            : "SMS_PROVIDER_FAILED";
      const failedAt = nowDate(now);
      await messages.updateOne(
        { _id: insertedId, ownerUserId },
        {
          $set: {
            status: "FAILED",
            providerStatus: "provider-error",
            failureCode,
            updatedAt: failedAt,
          },
        },
      );
      await recordAudit({
        ...auditBase,
        action: "SMS_FAILED",
        result: "FAILURE",
        metadata: {
          provider: provider.name,
          failureCode,
          testMode: Boolean(provider.simulated),
        },
      });
      throw new SmsError(
        503,
        "SMS_PROVIDER_FAILED",
        error instanceof SmsProviderError &&
          typeof error.message === "string" &&
          error.message
          ? error.message
          : "The SMS provider could not accept this message. Please try again later."
      );
    }

    const normalized = normalizeProviderResult(providerResult, provider);
    const completedAt = nowDate(now);
    const setFields = {
      status: normalized.status,
      providerMessageId: normalized.providerMessageId,
      providerStatus: normalized.providerStatus,
      providerReasonCode: normalized.providerReasonCode,
      simulated: normalized.simulated,
      failureCode: null,
      updatedAt: completedAt,
    };
    if (
      normalized.status === "PROVIDER_ACCEPTED" ||
      normalized.status === "DELIVERED"
    ) {
      setFields.providerAcceptedAt = completedAt;
    }
    if (normalized.status === "DELIVERED") {
      setFields.deliveredAt = completedAt;
    }
    await messages.updateOne(
      { _id: insertedId, ownerUserId },
      { $set: setFields },
    );
    const updated = await messages.findOne({ _id: insertedId, ownerUserId });
    if (!updated) {
      throw new SmsError(
        500,
        "SMS_UPDATE_FAILED",
        "SMS message status could not be verified.",
      );
    }
    await recordAudit({
      ...auditBase,
      action: "SMS_SENT",
      metadata: {
        provider: provider.name,
        status: normalized.status,
        providerMessageId: normalized.providerMessageId,
        testMode: Boolean(provider.simulated),
      },
    });
    return { message: serializeMessage(updated), created: true };
  }

  return Object.freeze({
    getProviderStatus,
    listMessages,
    getMessage,
    sendSms,
  });
}
