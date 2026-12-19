import { ObjectId } from "mongodb";
import { assertInvitationTransition } from "./state-machine.js";

const ACTIVE_STATES = Object.freeze([
  "pending",
  "redeeming",
  "recovery_required",
]);

const SAFE_INVITATION_FIELDS = {
  emailNormalized: 1,
  name: 1,
  assignedRole: 1,
  status: 1,
  stateVersion: 1,
  createdAt: 1,
  updatedAt: 1,
  expiresAt: 1,
  createdBy: 1,
  lastResentAt: 1,
  revokedAt: 1,
  consumedAt: 1,
  recoveryReason: 1,
  createdUserId: 1,
};

function isDuplicateKey(error) {
  return error?.code === 11000;
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function invitationId(value) {
  if (value instanceof ObjectId) return value;
  if (typeof value !== "string" || !/^[a-f\d]{24}$/i.test(value)) {
    return null;
  }
  return new ObjectId(value);
}

function asSafeInvitation(document, now) {
  if (!document) return null;
  const { tokenHash, ...safe } = document;
  if (
    safe.status === "pending" &&
    safe.expiresAt instanceof Date &&
    safe.expiresAt.getTime() <= now.getTime()
  ) {
    safe.status = "expired";
  }
  safe.id = safe._id.toString();
  delete safe._id;
  return safe;
}

export function createInvitationRepository({
  invitations,
  operations,
  rateLimits,
}) {
  if (
    !invitations ||
    !operations ||
    !rateLimits ||
    typeof invitations.createIndex !== "function" ||
    typeof operations.createIndex !== "function" ||
    typeof rateLimits.createIndex !== "function"
  ) {
    throw new TypeError("Invitation repository requires configured MongoDB collections.");
  }

  let indexesReady;

  async function ensureIndexes() {
    if (!indexesReady) {
      indexesReady = Promise.all([
        invitations.createIndex(
          { tokenHash: 1 },
          { unique: true, name: "user_invitations_token_hash_unique" }
        ),
        invitations.createIndex(
          { emailNormalized: 1 },
          {
            unique: true,
            name: "user_invitations_one_active_per_email",
            partialFilterExpression: {
              status: { $in: ACTIVE_STATES },
            },
          }
        ),
        invitations.createIndex(
          { emailNormalized: 1, createdAt: -1 },
          { name: "user_invitations_email_created" }
        ),
        invitations.createIndex(
          { status: 1, expiresAt: 1, updatedAt: 1 },
          { name: "user_invitations_status_expiry" }
        ),
        invitations.createIndex(
          { status: 1, redeemingAt: 1, stateVersion: 1 },
          { name: "user_invitations_redemption_recovery" }
        ),
        invitations.createIndex(
          { redemptionId: 1 },
          {
            unique: true,
            partialFilterExpression: { redemptionId: { $type: "string" } },
            name: "user_invitations_redemption_id_unique",
          }
        ),
        invitations.createIndex(
          { status: 1, redemptionLeaseExpiresAt: 1 },
          { name: "user_invitations_redemption_lease" }
        ),
        operations.createIndex(
          { status: 1, createdAt: 1 },
          { name: "invitation_operations_status_created" }
        ),
        rateLimits.createIndex(
          { expiresAt: 1 },
          {
            expireAfterSeconds: 0,
            name: "invitation_rate_limits_expiry",
          }
        ),
      ]).catch((error) => {
        indexesReady = undefined;
        throw error;
      });
    }
    return indexesReady;
  }

  async function getById(id) {
    const parsedId = invitationId(id);
    if (!parsedId) return null;
    return invitations.findOne({ _id: parsedId });
  }

  return Object.freeze({
    ensureIndexes,

    async insertInvitation(document) {
      await ensureIndexes();
      const result = await invitations.insertOne(document);
      return { ...document, _id: result.insertedId };
    },

    async findActiveByEmail(emailNormalized) {
      await ensureIndexes();
      return invitations.findOne({
        emailNormalized,
        status: { $in: ACTIVE_STATES },
      });
    },

    async findExpiredPendingByEmail(emailNormalized, now) {
      await ensureIndexes();
      return invitations
        .find({
          emailNormalized,
          status: "pending",
          expiresAt: { $lte: now },
        })
        .toArray();
    },

    async findByTokenHash(tokenHash) {
      await ensureIndexes();
      return invitations.findOne({ tokenHash });
    },

    async findByRedemptionId(redemptionId) {
      if (typeof redemptionId !== "string" || redemptionId.length === 0) {
        return null;
      }
      await ensureIndexes();
      return invitations.findOne({ redemptionId });
    },

    async setRedemptionCreatedUser({ id, redemptionId, userId, now }) {
      const parsedId = invitationId(id);
      if (!parsedId || typeof redemptionId !== "string" || !userId) return null;
      await ensureIndexes();
      return invitations.findOneAndUpdate(
        { _id: parsedId, status: "redeeming", redemptionId },
        {
          $set: { createdUserId: String(userId), updatedAt: now },
          $inc: { stateVersion: 1 },
        },
        { returnDocument: "after", includeResultMetadata: false }
      );
    },

    async findById(id) {
      await ensureIndexes();
      return getById(id);
    },

    async list({ page, limit, status, email, createdAfter, createdBefore, now }) {
      await ensureIndexes();
      const filter = {};
      if (email) {
        filter.emailNormalized = {
          $regex: escapeRegex(email),
          $options: "i",
        };
      }
      if (createdAfter || createdBefore) {
        filter.createdAt = {};
        if (createdAfter) filter.createdAt.$gte = createdAfter;
        if (createdBefore) filter.createdAt.$lte = createdBefore;
      }
      if (status === "expired") {
        filter.$or = [
          { status: "expired" },
          { status: "pending", expiresAt: { $lte: now } },
        ];
      } else if (status === "pending") {
        filter.status = "pending";
        filter.expiresAt = { $gt: now };
      } else if (status) {
        filter.status = status;
      }

      const [documents, total] = await Promise.all([
        invitations
          .find(filter, { projection: SAFE_INVITATION_FIELDS })
          .sort({ createdAt: -1, _id: -1 })
          .skip((page - 1) * limit)
          .limit(limit)
          .toArray(),
        invitations.countDocuments(filter),
      ]);

      return {
        items: documents.map((document) => asSafeInvitation(document, now)),
        page,
        limit,
        total,
      };
    },

    async transition({
      id,
      from,
      to,
      expectedVersion,
      now,
      fields = {},
      controlledRecovery = false,
      redemptionId,
    }) {
      assertInvitationTransition(from, to, { controlledRecovery });
      await ensureIndexes();
      const parsedId = invitationId(id);
      if (!parsedId || !Number.isSafeInteger(expectedVersion)) return null;

      const filter = {
        _id: parsedId,
        status: from,
        stateVersion: expectedVersion,
      };
      if (from === "pending" && to === "expired") {
        filter.expiresAt = { $lte: now };
      }
      if (from === "pending" && to === "redeeming") {
        filter.expiresAt = { $gt: now };
      }
      if (redemptionId) filter.redemptionId = redemptionId;

      return invitations.findOneAndUpdate(
        filter,
        {
          $set: { ...fields, status: to, updatedAt: now },
          $inc: { stateVersion: 1 },
        },
        { returnDocument: "after", includeResultMetadata: false }
      );
    },

    async rotatePendingToken({
      id,
      expectedVersion,
      tokenHash,
      expiresAt,
      now,
    }) {
      await ensureIndexes();
      const parsedId = invitationId(id);
      if (!parsedId || !Number.isSafeInteger(expectedVersion)) return null;
      return invitations.findOneAndUpdate(
        {
          _id: parsedId,
          status: "pending",
          stateVersion: expectedVersion,
          expiresAt: { $gt: now },
        },
        {
          $set: {
            tokenHash,
            expiresAt,
            lastResentAt: now,
            updatedAt: now,
          },
          $inc: { stateVersion: 1 },
        },
        { returnDocument: "after", includeResultMetadata: false }
      );
    },

    async beginOperation({ id, actorId, action, createdAt, requestId }) {
      await ensureIndexes();
      try {
        await operations.insertOne({
          _id: id,
          actorId,
          action,
          status: "started",
          requestId,
          createdAt,
          updatedAt: createdAt,
        });
        return true;
      } catch (error) {
        if (isDuplicateKey(error)) return false;
        throw error;
      }
    },

    async completeOperation({ id, invitationId: targetId, completedAt }) {
      await ensureIndexes();
      const result = await operations.updateOne(
        { _id: id, status: "started" },
        {
          $set: {
            status: "completed",
            invitationId: String(targetId),
            completedAt,
            updatedAt: completedAt,
          },
        }
      );
      return result.modifiedCount === 1;
    },

    async failOperation({ id, failedAt, failureCode }) {
      await ensureIndexes();
      await operations.updateOne(
        { _id: id, status: "started" },
        {
          $set: {
            status: "failed",
            failureCode,
            completedAt: failedAt,
            updatedAt: failedAt,
          },
        }
      );
    },

    async consumeRateLimit({ keyHash, bucketStart, expiresAt }) {
      await ensureIndexes();
      await rateLimits.updateOne(
        { _id: keyHash },
        [
          {
            $set: {
              count: {
                $cond: [
                  { $eq: ["$bucketStart", { $literal: bucketStart }] },
                  { $add: [{ $ifNull: ["$count", 0] }, 1] },
                  1,
                ],
              },
              bucketStart: { $literal: bucketStart },
              expiresAt: { $literal: expiresAt },
            },
          },
        ],
        { upsert: true }
      );
      return rateLimits.findOne({ _id: keyHash });
    },
  });
}
