import { ObjectId } from "mongodb";
import {
  createImgbbImageHost,
  ImageHostingError,
} from "../sender-ids/image-hosting.js";

// Self-service account settings service (Phase 3 account settings).
// Every operation is owner-scoped to the authenticated Better Auth user from
// the server session; no client-supplied user id is accepted. Profile name and
// password changes go through Better Auth server APIs so credentials and
// sessions stay Better Auth-compatible, while profile notes/preferences are
// stored on the same Better Auth `user` document. Session tokens are never
// returned: the API exposes only an opaque session id plus timestamps/device
// metadata, and revocation looks up the token server-side.
//
// Supported operations:
// - getAccountOverview: safe profile, preferences and active sessions
// - updateProfile: name via Better Auth updateUser + profileNote via MongoDB
// - updatePreferences: notification/timezone preferences on the user document
// - changePassword: Better Auth changePassword (current + new password)
// - uploadAvatar/removeAvatar: ImgBB-hosted profile photo saved in Better Auth
//   user.image (only the safe hosted URL; image bytes/API key are never stored)
// - revokeSession: revoke one other active session owned by the current user
// - revokeOtherSessions: Better Auth revokeOtherSessions for all other devices

export class AccountSettingsError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = "AccountSettingsError";
    this.status = status;
    this.code = code;
    // Only explicit 503s are safe to expose through the generic Express error
    // handler; 4xx errors are exposed automatically and 5xx stay generic.
    this.expose = status === 503;
  }
}

const ALLOWED_TIMEZONES = Object.freeze([
  "UTC",
  "Asia/Dhaka",
  "Europe/London",
]);

const DEFAULT_PREFERENCES = Object.freeze({
  reportNotifications: true,
  securityReminders: true,
  productAnnouncements: false,
  timezone: "UTC",
});

const PROFILE_BODY_FIELDS = Object.freeze(["name", "profileNote"]);
const AVATAR_BODY_FIELDS = Object.freeze(["imageDataUrl"]);
const PREFERENCES_BODY_FIELDS = Object.freeze([
  "reportNotifications",
  "securityReminders",
  "productAnnouncements",
  "timezone",
]);
const PASSWORD_BODY_FIELDS = Object.freeze(["currentPassword", "newPassword"]);

const PASSWORD_MIN_LENGTH = 8;
const PASSWORD_MAX_LENGTH = 128;
const NAME_MAX_LENGTH = 100;
const PROFILE_NOTE_MAX_LENGTH = 300;
const USER_AGENT_MAX_LENGTH = 512;

function safeId(value) {
  return value === undefined || value === null ? "" : String(value);
}

function toIso(value) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isFinite(date.getTime()) ? date.toISOString() : null;
}

function dateMs(value) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  const time = date.getTime();
  return Number.isFinite(time) ? time : null;
}

function parseObjectId(value, code, message) {
  if (typeof value !== "string" || !/^[a-f0-9]{24}$/i.test(value)) {
    throw new AccountSettingsError(400, code, message);
  }
  return new ObjectId(value);
}

function requirePlainBody(body, allowedFields, code, message) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new AccountSettingsError(400, code, message);
  }
  const keys = Object.keys(body);
  if (keys.some((key) => !allowedFields.includes(key))) {
    throw new AccountSettingsError(400, "INVALID_REQUEST", "Request body contains unsupported fields.");
  }
  return keys;
}

function requireActorScope(actor) {
  const rawId = safeId(actor?.id ?? actor?._id);
  const objectId = parseObjectId(
    rawId,
    "INVALID_ACCOUNT_ID",
    "Authentication is required."
  );
  return {
    id: rawId,
    objectId,
    userIdFilter: { $in: [objectId, rawId] },
  };
}

function normalizeName(value) {
  if (typeof value !== "string") {
    throw new AccountSettingsError(
      400,
      "INVALID_NAME",
      "Name must be 1 to 100 characters."
    );
  }
  const trimmed = value.trim();
  if (
    !trimmed ||
    trimmed.length > NAME_MAX_LENGTH ||
    /[\u0000-\u001f\u007f]/.test(trimmed)
  ) {
    throw new AccountSettingsError(
      400,
      "INVALID_NAME",
      "Name must be 1 to 100 characters."
    );
  }
  return trimmed;
}

function normalizeProfileNote(value) {
  if (typeof value !== "string") {
    throw new AccountSettingsError(
      400,
      "INVALID_PROFILE_NOTE",
      "Short note must be text."
    );
  }
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value)) {
    throw new AccountSettingsError(
      400,
      "INVALID_PROFILE_NOTE",
      "Short note contains unsupported characters."
    );
  }
  const trimmed = value.trim();
  if (trimmed.length > PROFILE_NOTE_MAX_LENGTH) {
    throw new AccountSettingsError(
      400,
      "INVALID_PROFILE_NOTE",
      `Short note must be ${PROFILE_NOTE_MAX_LENGTH} characters or fewer.`
    );
  }
  return trimmed;
}

function normalizePreferences(raw) {
  const source = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  return {
    reportNotifications:
      typeof source.reportNotifications === "boolean"
        ? source.reportNotifications
        : DEFAULT_PREFERENCES.reportNotifications,
    securityReminders:
      typeof source.securityReminders === "boolean"
        ? source.securityReminders
        : DEFAULT_PREFERENCES.securityReminders,
    productAnnouncements:
      typeof source.productAnnouncements === "boolean"
        ? source.productAnnouncements
        : DEFAULT_PREFERENCES.productAnnouncements,
    timezone: ALLOWED_TIMEZONES.includes(source.timezone)
      ? source.timezone
      : DEFAULT_PREFERENCES.timezone,
  };
}

function validatePreferencePatch(body) {
  const keys = requirePlainBody(
    body,
    PREFERENCES_BODY_FIELDS,
    "INVALID_REQUEST",
    "Preferences payload is invalid."
  );
  if (keys.length === 0) {
    throw new AccountSettingsError(
      400,
      "NO_PREFERENCE_FIELDS",
      "Choose at least one preference to save."
    );
  }
  const patch = {};
  for (const key of ["reportNotifications", "securityReminders", "productAnnouncements"]) {
    if (!keys.includes(key)) continue;
    if (typeof body[key] !== "boolean") {
      throw new AccountSettingsError(
        400,
        "INVALID_PREFERENCE",
        "Notification preferences must be true or false."
      );
    }
    patch[key] = body[key];
  }
  if (keys.includes("timezone")) {
    if (typeof body.timezone !== "string" || !ALLOWED_TIMEZONES.includes(body.timezone)) {
      throw new AccountSettingsError(
        400,
        "INVALID_TIMEZONE",
        "Choose a supported timezone."
      );
    }
    patch.timezone = body.timezone;
  }
  return patch;
}

function safeImageUrl(value) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return /^https:\/\//i.test(trimmed) ? trimmed : null;
}

function serializeProfile(user, providers) {
  const role = typeof user.role === "string" ? user.role : "unknown";
  const hasCredentialAccount = providers.includes("credential");
  return {
    id: safeId(user._id),
    name: typeof user.name === "string" ? user.name : "",
    email: typeof user.email === "string" ? user.email : "",
    role,
    image: safeImageUrl(user.image),
    emailVerified: user.emailVerified === true,
    profileNote: typeof user.profileNote === "string" ? user.profileNote : "",
    createdAt: toIso(user.createdAt),
    updatedAt: toIso(user.updatedAt),
    lastLoginAt: toIso(user.lastLoginAt),
    loginCount: Number.isSafeInteger(user.loginCount) ? user.loginCount : null,
    providers,
    hasCredentialAccount,
  };
}

function truncateUserAgent(value) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.length > USER_AGENT_MAX_LENGTH
    ? trimmed.slice(0, USER_AGENT_MAX_LENGTH)
    : trimmed;
}

export function createAccountSettingsService({
  database,
  auth,
  imageHost = createImgbbImageHost(),
  now = () => new Date(),
} = {}) {
  if (!database?.collection) {
    throw new TypeError("Account settings require a MongoDB database instance.");
  }
  if (!auth?.api) {
    throw new TypeError("Account settings require a Better Auth instance.");
  }
  if (!imageHost || typeof imageHost.uploadDataUrl !== "function") {
    throw new TypeError("Account settings require an image host adapter.");
  }

  const users = database.collection("user");
  const sessions = database.collection("session");
  const accounts = database.collection("account");
  const auditEvents = database.collection("audit_events");

  function nowDate() {
    const value = now();
    return value instanceof Date ? value : new Date(value);
  }

  function isCurrentSession(session, { currentSessionId, currentSessionToken }) {
    const idMatches =
      Boolean(currentSessionId) && safeId(session?._id) === safeId(currentSessionId);
    const tokenMatches =
      Boolean(currentSessionToken) &&
      typeof session?.token === "string" &&
      session.token === currentSessionToken;
    return idMatches || tokenMatches;
  }

  function serializeSession(session, currentRefs, timestamp) {
    return {
      id: safeId(session._id),
      createdAt: toIso(session.createdAt),
      updatedAt: toIso(session.updatedAt),
      expiresAt: toIso(session.expiresAt),
      userAgent: truncateUserAgent(session.userAgent),
      current: isCurrentSession(session, currentRefs),
      active: (dateMs(session.expiresAt) ?? 0) > timestamp,
    };
  }

  async function findUser(scope) {
    const user = await users.findOne({ _id: { $in: [scope.objectId, scope.id] } });
    if (!user) {
      throw new AccountSettingsError(404, "ACCOUNT_NOT_FOUND", "Account not found.");
    }
    return user;
  }

  async function readProviders(scope) {
    const docs = await accounts
      .find(
        { userId: scope.userIdFilter },
        { projection: { providerId: 1 } }
      )
      .toArray();
    const providers = new Set();
    for (const doc of docs) {
      if (typeof doc.providerId === "string" && doc.providerId) {
        providers.add(doc.providerId);
      }
    }
    return [...providers];
  }

  async function readActiveSessionDocs(scope, timestamp) {
    return sessions
      .find(
        {
          userId: scope.userIdFilter,
          expiresAt: { $gt: new Date(timestamp) },
        },
        {
          projection: {
            _id: 1,
            userId: 1,
            createdAt: 1,
            updatedAt: 1,
            expiresAt: 1,
            userAgent: 1,
            token: 1,
          },
        }
      )
      .sort({ createdAt: -1 })
      .toArray();
  }

  async function recordAudit({ actor, action, metadata, requestId }) {
    try {
      await auditEvents.insertOne({
        actorId: safeId(actor?.id ?? actor?._id),
        actorEmail: actor?.email ?? null,
        actorRole: actor?.role ?? null,
        action,
        targetType: "user",
        targetId: safeId(actor?.id ?? actor?._id),
        targetEmail: actor?.email ?? null,
        targetRole: actor?.role ?? null,
        result: "SUCCESS",
        metadata: metadata ?? {},
        requestId: requestId ?? null,
        createdAt: nowDate(),
      });
      return true;
    } catch {
      return false;
    }
  }

  function requireAuthMethod(name) {
    if (typeof auth.api?.[name] !== "function") {
      throw new AccountSettingsError(
        503,
        "ACCOUNT_SETTINGS_UNAVAILABLE",
        "Account settings are temporarily unavailable."
      );
    }
  }

  function normalizeAuthError(error) {
    const statusCode = Number.isInteger(error?.statusCode)
      ? error.statusCode
      : Number.isInteger(error?.status)
        ? error.status
        : null;
    const code = error?.body?.code ?? error?.code ?? null;

    if (code === "INVALID_PASSWORD") {
      return new AccountSettingsError(
        400,
        "CURRENT_PASSWORD_INCORRECT",
        "Current password is incorrect."
      );
    }
    if (code === "CREDENTIAL_ACCOUNT_NOT_FOUND") {
      return new AccountSettingsError(
        400,
        "PASSWORD_NOT_SUPPORTED",
        "This account does not have a password credential to change."
      );
    }
    if (statusCode === 401 || statusCode === 403) {
      return new AccountSettingsError(
        statusCode,
        statusCode === 401 ? "UNAUTHENTICATED" : "FORBIDDEN",
        statusCode === 401
          ? "Authentication is required."
          : "This account action is not authorized."
      );
    }
    if (statusCode !== null && statusCode >= 400 && statusCode < 500) {
      return new AccountSettingsError(
        statusCode,
        "ACCOUNT_ACTION_FAILED",
        "Unable to complete this account action."
      );
    }
    return error;
  }

  async function callAuthApi(call) {
    try {
      return await call();
    } catch (error) {
      throw normalizeAuthError(error);
    }
  }

  async function getAccountOverview({
    actor,
    currentSessionId,
    currentSessionToken,
  }) {
    const scope = requireActorScope(actor);
    const timestamp = nowDate().getTime();
    const [user, providers, activeSessionDocs] = await Promise.all([
      findUser(scope),
      readProviders(scope),
      readActiveSessionDocs(scope, timestamp),
    ]);
    const currentRefs = { currentSessionId, currentSessionToken };
    const serializedSessions = activeSessionDocs.map((session) =>
      serializeSession(session, currentRefs, timestamp)
    );
    return {
      profile: serializeProfile(user, providers),
      preferences: normalizePreferences(user.preferences),
      sessions: {
        total: serializedSessions.length,
        items: serializedSessions,
      },
    };
  }

  async function updateProfile({ actor, body, headers, requestId }) {
    const scope = requireActorScope(actor);
    const keys = requirePlainBody(
      body,
      PROFILE_BODY_FIELDS,
      "INVALID_REQUEST",
      "Profile payload is invalid."
    );
    if (keys.length === 0) {
      throw new AccountSettingsError(
        400,
        "NO_PROFILE_FIELDS",
        "Provide a name or profile note to update."
      );
    }
    const normalizedName = keys.includes("name") ? normalizeName(body.name) : null;
    const normalizedNote = keys.includes("profileNote")
      ? normalizeProfileNote(body.profileNote)
      : null;

    const existing = await findUser(scope);
    const changedFields = [];
    if (normalizedName !== null && normalizedName !== (existing.name ?? "")) {
      requireAuthMethod("updateUser");
      await callAuthApi(() =>
        auth.api.updateUser({
          body: { name: normalizedName },
          headers,
        })
      );
      changedFields.push("name");
    }
    if (
      normalizedNote !== null &&
      normalizedNote !== (typeof existing.profileNote === "string" ? existing.profileNote : "")
    ) {
      changedFields.push("profileNote");
    }

    if (changedFields.length > 0) {
      const setFields = { updatedAt: nowDate() };
      if (normalizedNote !== null) setFields.profileNote = normalizedNote;
      // Better Auth updateUser already persists the name; profileNote is a
      // platform-only field on the same user document and is written directly.
      await users.updateOne(
        { _id: { $in: [scope.objectId, scope.id] } },
        { $set: setFields }
      );
    } else {
      // Re-saving identical values is an idempotent success without writes.
      const providers = await readProviders(scope);
      return {
        profile: serializeProfile(existing, providers),
        preferences: normalizePreferences(existing.preferences),
        changed: false,
        auditRecorded: false,
      };
    }

    const updated = await findUser(scope);
    if (
      (normalizedName !== null && updated.name !== normalizedName) ||
      (normalizedNote !== null &&
        (typeof updated.profileNote === "string" ? updated.profileNote : "") !== normalizedNote)
    ) {
      throw new AccountSettingsError(
        500,
        "PROFILE_UPDATE_FAILED",
        "Profile update could not be verified."
      );
    }
    const providers = await readProviders(scope);
    const auditRecorded = await recordAudit({
      actor,
      action: "ACCOUNT_PROFILE_UPDATED",
      metadata: { changedFields },
      requestId,
    });
    return {
      profile: serializeProfile(updated, providers),
      preferences: normalizePreferences(updated.preferences),
      changed: true,
      auditRecorded,
    };
  }

  async function updatePreferences({ actor, body, requestId }) {
    const scope = requireActorScope(actor);
    const patch = validatePreferencePatch(body);
    const existing = await findUser(scope);
    const nextPreferences = {
      ...normalizePreferences(existing.preferences),
      ...patch,
    };
    const changedFields = Object.keys(patch);
    await users.updateOne(
      { _id: { $in: [scope.objectId, scope.id] } },
      { $set: { preferences: nextPreferences, updatedAt: nowDate() } }
    );
    const updated = await findUser(scope);
    const savedPreferences = normalizePreferences(updated.preferences);
    if (
      changedFields.some(
        (field) => savedPreferences[field] !== nextPreferences[field]
      )
    ) {
      throw new AccountSettingsError(
        500,
        "PREFERENCES_UPDATE_FAILED",
        "Preferences update could not be verified."
      );
    }
    const auditRecorded = await recordAudit({
      actor,
      action: "ACCOUNT_PREFERENCES_UPDATED",
      metadata: { changedFields },
      requestId,
    });
    return {
      preferences: savedPreferences,
      auditRecorded,
    };
  }

  async function changePassword({ actor, body, headers, requestId }) {
    const scope = requireActorScope(actor);
    requirePlainBody(
      body,
      PASSWORD_BODY_FIELDS,
      "INVALID_REQUEST",
      "Password payload is invalid."
    );
    const { currentPassword, newPassword } = body ?? {};
    if (
      typeof currentPassword !== "string" ||
      currentPassword.length === 0 ||
      currentPassword.length > PASSWORD_MAX_LENGTH
    ) {
      throw new AccountSettingsError(
        400,
        "INVALID_CURRENT_PASSWORD",
        "Enter your current password."
      );
    }
    if (
      typeof newPassword !== "string" ||
      newPassword.length < PASSWORD_MIN_LENGTH ||
      newPassword.length > PASSWORD_MAX_LENGTH
    ) {
      throw new AccountSettingsError(
        400,
        "INVALID_NEW_PASSWORD",
        `New password must be ${PASSWORD_MIN_LENGTH} to ${PASSWORD_MAX_LENGTH} characters.`
      );
    }
    if (currentPassword === newPassword) {
      throw new AccountSettingsError(
        400,
        "PASSWORD_UNCHANGED",
        "New password must be different from your current password."
      );
    }
    await findUser(scope);
    requireAuthMethod("changePassword");
    await callAuthApi(() =>
      auth.api.changePassword({
        headers,
        body: {
          currentPassword,
          newPassword,
          // Keep the current browser session cookie intact. Other sessions are
          // revoked explicitly through the active-sessions controls instead.
          revokeOtherSessions: false,
        },
      })
    );
    const auditRecorded = await recordAudit({
      actor,
      action: "ACCOUNT_PASSWORD_CHANGED",
      metadata: { otherSessionsRevoked: false },
      requestId,
    });
    return {
      success: true,
      passwordChanged: true,
      auditRecorded,
    };
  }

  async function uploadAvatar({ actor, body, headers, requestId }) {
    const scope = requireActorScope(actor);
    requirePlainBody(
      body,
      AVATAR_BODY_FIELDS,
      "INVALID_REQUEST",
      "Avatar payload is invalid."
    );
    const imageDataUrl = body?.imageDataUrl;
    if (typeof imageDataUrl !== "string" || imageDataUrl.trim() === "") {
      throw new AccountSettingsError(
        400,
        "INVALID_IMAGE",
        "Choose a valid image file."
      );
    }
    await findUser(scope);
    let hosted;
    try {
      hosted = await imageHost.uploadDataUrl(imageDataUrl, {
        name: `avatar-${scope.id}`,
      });
    } catch (error) {
      if (error instanceof ImageHostingError) {
        throw new AccountSettingsError(error.status, error.code, error.message);
      }
      throw new AccountSettingsError(
        503,
        "IMAGE_UPLOAD_FAILED",
        "Image upload failed. Please try again later."
      );
    }
    const hostedUrl = safeImageUrl(hosted?.url);
    if (!hostedUrl) {
      throw new AccountSettingsError(
        503,
        "IMAGE_UPLOAD_FAILED",
        "Image upload failed. Please try again later."
      );
    }
    requireAuthMethod("updateUser");
    await callAuthApi(() =>
      auth.api.updateUser({
        body: { image: hostedUrl },
        headers,
      })
    );
    const updated = await findUser(scope);
    if (safeImageUrl(updated.image) !== hostedUrl) {
      throw new AccountSettingsError(
        500,
        "AVATAR_UPDATE_FAILED",
        "Profile photo update could not be verified."
      );
    }
    const providers = await readProviders(scope);
    const auditRecorded = await recordAudit({
      actor,
      action: "ACCOUNT_AVATAR_UPDATED",
      metadata: {
        hostedBy: typeof hosted.hostedBy === "string" ? hosted.hostedBy : "imgbb",
        hasImage: true,
      },
      requestId,
    });
    return {
      profile: serializeProfile(updated, providers),
      preferences: normalizePreferences(updated.preferences),
      changed: true,
      auditRecorded,
    };
  }

  async function removeAvatar({ actor, headers, requestId }) {
    const scope = requireActorScope(actor);
    const existing = await findUser(scope);
    const providers = await readProviders(scope);
    if (!safeImageUrl(existing.image)) {
      return {
        profile: serializeProfile(existing, providers),
        preferences: normalizePreferences(existing.preferences),
        changed: false,
        auditRecorded: false,
      };
    }
    requireAuthMethod("updateUser");
    await callAuthApi(() =>
      auth.api.updateUser({
        body: { image: null },
        headers,
      })
    );
    const updated = await findUser(scope);
    if (safeImageUrl(updated.image)) {
      throw new AccountSettingsError(
        500,
        "AVATAR_UPDATE_FAILED",
        "Profile photo removal could not be verified."
      );
    }
    const auditRecorded = await recordAudit({
      actor,
      action: "ACCOUNT_AVATAR_REMOVED",
      metadata: { hasImage: false },
      requestId,
    });
    return {
      profile: serializeProfile(updated, providers),
      preferences: normalizePreferences(updated.preferences),
      changed: true,
      auditRecorded,
    };
  }

  async function revokeSession({
    actor,
    sessionId,
    headers,
    currentSessionId,
    currentSessionToken,
    requestId,
  }) {
    const scope = requireActorScope(actor);
    const objectId = parseObjectId(
      sessionId,
      "INVALID_SESSION_ID",
      "A valid session id is required."
    );
    const timestamp = nowDate().getTime();
    const target = await sessions.findOne({
      _id: objectId,
      userId: scope.userIdFilter,
    });
    if (!target || (dateMs(target.expiresAt) ?? 0) <= timestamp) {
      throw new AccountSettingsError(404, "SESSION_NOT_FOUND", "Active session not found.");
    }
    if (isCurrentSession(target, { currentSessionId, currentSessionToken })) {
      throw new AccountSettingsError(
        400,
        "CANNOT_REVOKE_CURRENT_SESSION",
        "Use Log out to end your current session."
      );
    }
    if (typeof target.token !== "string" || !target.token) {
      throw new AccountSettingsError(
        500,
        "SESSION_REVOKE_FAILED",
        "Session could not be revoked."
      );
    }
    requireAuthMethod("revokeSession");
    await callAuthApi(() =>
      auth.api.revokeSession({
        headers,
        body: { token: target.token },
      })
    );
    const remaining = await sessions.findOne({
      _id: objectId,
      userId: scope.userIdFilter,
    });
    if (remaining) {
      throw new AccountSettingsError(
        500,
        "SESSION_REVOKE_FAILED",
        "Session revocation could not be verified."
      );
    }
    const auditRecorded = await recordAudit({
      actor,
      action: "ACCOUNT_SESSION_REVOKED",
      metadata: { sessionId: safeId(target._id) },
      requestId,
    });
    return {
      success: true,
      revoked: true,
      sessionId: safeId(target._id),
      auditRecorded,
    };
  }

  async function revokeOtherSessions({
    actor,
    headers,
    currentSessionId,
    currentSessionToken,
    requestId,
  }) {
    const scope = requireActorScope(actor);
    const timestamp = nowDate().getTime();
    const currentRefs = { currentSessionId, currentSessionToken };
    const before = await readActiveSessionDocs(scope, timestamp);
    const currentSessions = before.filter((session) =>
      isCurrentSession(session, currentRefs)
    );
    if (currentSessions.length === 0) {
      throw new AccountSettingsError(
        401,
        "UNAUTHENTICATED",
        "Authentication is required."
      );
    }
    const otherBefore = before.filter(
      (session) => !isCurrentSession(session, currentRefs)
    );
    if (otherBefore.length === 0) {
      const auditRecorded = await recordAudit({
        actor,
        action: "ACCOUNT_SESSIONS_REVOKED",
        metadata: { revokedCount: 0 },
        requestId,
      });
      return { success: true, revokedCount: 0, auditRecorded };
    }
    requireAuthMethod("revokeOtherSessions");
    await callAuthApi(() => auth.api.revokeOtherSessions({ headers }));
    const after = await readActiveSessionDocs(scope, nowDate().getTime());
    const remainingOthers = after.filter(
      (session) => !isCurrentSession(session, currentRefs)
    );
    if (remainingOthers.length > 0) {
      throw new AccountSettingsError(
        500,
        "SESSION_REVOKE_FAILED",
        "Other sessions could not be revoked."
      );
    }
    const auditRecorded = await recordAudit({
      actor,
      action: "ACCOUNT_SESSIONS_REVOKED",
      metadata: { revokedCount: otherBefore.length },
      requestId,
    });
    return {
      success: true,
      revokedCount: otherBefore.length,
      auditRecorded,
    };
  }

  return Object.freeze({
    getAccountOverview,
    updateProfile,
    updatePreferences,
    changePassword,
    uploadAvatar,
    removeAvatar,
    revokeSession,
    revokeOtherSessions,
  });
}
