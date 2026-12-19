import { ObjectId } from "mongodb";

// Secure Super Admin user-management service (Phase 2 foundation).
// Reads safe user/session metadata from the approved MongoDB database and uses
// Better Auth's documented Admin server API for block/unblock/delete so
// sessions, credentials, and Better Auth records stay consistent.

const VALID_ROLES = new Set(["user", "admin", "super_admin"]);

export class UserManagementError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = "UserManagementError";
    this.status = status;
    this.code = code;
  }
}

function toIso(value) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isFinite(date.getTime()) ? date.toISOString() : null;
}

function dateMs(value) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  const ms = date.getTime();
  return Number.isFinite(ms) ? ms : null;
}

function safeId(value) {
  return value === undefined || value === null ? "" : String(value);
}

function buildUserFilter(targetId) {
  if (typeof targetId !== "string" || !/^[a-f0-9]{24}$/i.test(targetId)) {
    throw new UserManagementError(400, "INVALID_USER_ID", "A valid user id is required.");
  }
  return { _id: new ObjectId(targetId) };
}

function normalizeApiError(error) {
  const status = Number.isInteger(error?.statusCode)
    ? error.statusCode
    : Number.isInteger(error?.status)
      ? error.status
      : null;
  if (status && status >= 400 && status < 500) {
    return new UserManagementError(
      status,
      status === 404 ? "USER_NOT_FOUND" : status === 403 ? "FORBIDDEN" : "USER_ACTION_FAILED",
      status === 404
        ? "User not found."
        : status === 403
          ? "This user action is not authorized."
          : "Unable to complete this user action."
    );
  }
  return error;
}

export function createUserManagementService({
  database,
  auth,
  now = () => new Date(),
} = {}) {
  if (!database?.collection) {
    throw new TypeError("User management requires a MongoDB database instance.");
  }
  if (!auth?.api) {
    throw new TypeError("User management requires a Better Auth instance.");
  }

  const users = database.collection("user");
  const sessions = database.collection("session");
  const accounts = database.collection("account");
  const auditEvents = database.collection("audit_events");

  async function readSessionSummary(currentTime) {
    const sessionDocs = await sessions
      .find(
        {},
        {
          projection: {
            userId: 1,
            createdAt: 1,
            updatedAt: 1,
            expiresAt: 1,
          },
        }
      )
      .toArray();
    const byUser = new Map();
    for (const session of sessionDocs) {
      const key = safeId(session.userId);
      const current = byUser.get(key) ?? {
        activeSessionCount: 0,
        latestSessionAtMs: null,
        latestSessionExpiresAtMs: null,
      };
      const createdAtMs = dateMs(session.createdAt);
      if (createdAtMs !== null && (current.latestSessionAtMs === null || createdAtMs > current.latestSessionAtMs)) {
        current.latestSessionAtMs = createdAtMs;
      }
      const expiresAtMs = dateMs(session.expiresAt);
      if (expiresAtMs !== null) {
        if (current.latestSessionExpiresAtMs === null || expiresAtMs > current.latestSessionExpiresAtMs) {
          current.latestSessionExpiresAtMs = expiresAtMs;
        }
        if (expiresAtMs > currentTime) current.activeSessionCount += 1;
      }
      byUser.set(key, current);
    }
    return byUser;
  }

  async function readCredentialSummary() {
    const accountDocs = await accounts
      .find({}, { projection: { userId: 1, providerId: 1 } })
      .toArray();
    const byUser = new Map();
    for (const account of accountDocs) {
      const key = safeId(account.userId);
      const providers = byUser.get(key) ?? new Set();
      if (account.providerId) providers.add(String(account.providerId));
      byUser.set(key, providers);
    }
    return byUser;
  }

  function serializeUser(user, sessionSummary, credentialProviders, currentTime) {
    const id = safeId(user._id);
    const latestSessionAtMs = sessionSummary?.latestSessionAtMs ?? null;
    const lastLoginAtMs = dateMs(user.lastLoginAt) ?? latestSessionAtMs;
    const role = typeof user.role === "string" ? user.role : "unknown";
    const banned = user.banned === true;
    const loginCount = Number.isSafeInteger(user.loginCount) ? user.loginCount : null;
    const credentialProvidersList = credentialProviders ? [...credentialProviders] : [];
    return {
      id,
      name: typeof user.name === "string" ? user.name : "",
      email: typeof user.email === "string" ? user.email : "",
      role: VALID_ROLES.has(role) ? role : role || "unknown",
      validRole: VALID_ROLES.has(role),
      status: banned ? "blocked" : "active",
      banned,
      banReason: banned && typeof user.banReason === "string" ? user.banReason : null,
      banExpiresAt: banned ? toIso(user.banExpires) : null,
      emailVerified: user.emailVerified === true,
      createdAt: toIso(user.createdAt),
      updatedAt: toIso(user.updatedAt),
      lastLoginAt: lastLoginAtMs === null ? null : new Date(lastLoginAtMs).toISOString(),
      loginCount,
      activeSessionCount: sessionSummary?.activeSessionCount ?? 0,
      latestSessionAt:
        latestSessionAtMs === null ? null : new Date(latestSessionAtMs).toISOString(),
      latestSessionExpiresAt:
        sessionSummary?.latestSessionExpiresAtMs === null ||
        sessionSummary?.latestSessionExpiresAtMs === undefined
          ? null
          : new Date(sessionSummary.latestSessionExpiresAtMs).toISOString(),
      providers: credentialProvidersList,
      hasCredentialAccount: credentialProvidersList.includes("credential"),
      checkedAt: new Date(currentTime).toISOString(),
    };
  }

  async function listUsers() {
    const currentDate = now();
    const currentTime = currentDate instanceof Date ? currentDate.getTime() : new Date(currentDate).getTime();
    const [userDocs, sessionSummary, credentialSummary] = await Promise.all([
      users
        .find(
          {},
          {
            projection: {
              _id: 1,
              name: 1,
              email: 1,
              role: 1,
              banned: 1,
              banReason: 1,
              banExpires: 1,
              emailVerified: 1,
              createdAt: 1,
              updatedAt: 1,
              lastLoginAt: 1,
              loginCount: 1,
            },
          }
        )
        .sort({ createdAt: -1 })
        .toArray(),
      readSessionSummary(currentTime),
      readCredentialSummary(),
    ]);

    const serialized = userDocs.map((user) => {
      const id = safeId(user._id);
      return serializeUser(
        user,
        sessionSummary.get(id),
        credentialSummary.get(id),
        currentTime
      );
    });

    return {
      users: serialized,
      summary: {
        total: serialized.length,
        active: serialized.filter((user) => user.status === "active").length,
        blocked: serialized.filter((user) => user.status === "blocked").length,
        admins: serialized.filter((user) => user.role === "admin").length,
        superAdmins: serialized.filter((user) => user.role === "super_admin").length,
        users: serialized.filter((user) => user.role === "user").length,
        loggedInUsers: serialized.filter(
          (user) => user.lastLoginAt !== null || user.activeSessionCount > 0
        ).length,
      },
    };
  }

  async function findTargetUser(targetId) {
    const filter = buildUserFilter(targetId);
    const target = await users.findOne(filter);
    if (!target) {
      throw new UserManagementError(404, "USER_NOT_FOUND", "User not found.");
    }
    return target;
  }

  function isSelf(actor, target) {
    const actorId = safeId(actor?.id ?? actor?._id);
    return actorId !== "" && actorId === safeId(target._id);
  }

  async function ensureLastActiveSuperAdminProtected(target, action) {
    if (target.role !== "super_admin" || target.banned === true) return;
    const activeSuperAdminCount = await users.countDocuments({
      role: "super_admin",
      banned: { $ne: true },
    });
    if (activeSuperAdminCount <= 1) {
      throw new UserManagementError(
        409,
        "LAST_SUPER_ADMIN_PROTECTED",
        `Cannot ${action} the last active Super Admin account.`
      );
    }
  }

  function validateBlockReason(reason) {
    if (reason === undefined || reason === null || reason === "") {
      return "Blocked by Super Admin";
    }
    if (typeof reason !== "string") {
      throw new UserManagementError(400, "INVALID_REASON", "Block reason must be text.");
    }
    const trimmed = reason.trim();
    if (trimmed.length > 200) {
      throw new UserManagementError(
        400,
        "INVALID_REASON",
        "Block reason must be 200 characters or fewer."
      );
    }
    return trimmed || "Blocked by Super Admin";
  }

  async function recordAudit({ actor, action, target, metadata, requestId }) {
    try {
      await auditEvents.insertOne({
        actorId: safeId(actor?.id ?? actor?._id),
        actorEmail: actor?.email ?? null,
        actorRole: actor?.role ?? null,
        action,
        targetType: "user",
        targetId: safeId(target._id),
        targetEmail: target.email ?? null,
        targetRole: target.role ?? null,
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

  async function callAdminApi(call) {
    try {
      return await call();
    } catch (error) {
      throw normalizeApiError(error);
    }
  }

  async function blockUser({
    actor,
    targetId,
    reason,
    headers,
    requestId,
  }) {
    const target = await findTargetUser(targetId);
    if (isSelf(actor, target)) {
      throw new UserManagementError(
        400,
        "CANNOT_MODIFY_SELF",
        "You cannot block your own account."
      );
    }
    if (target.banned === true) {
      return {
        success: true,
        changed: false,
        userId: safeId(target._id),
        status: "blocked",
        auditRecorded: false,
      };
    }
    await ensureLastActiveSuperAdminProtected(target, "block");
    const blockReason = validateBlockReason(reason);
    if (typeof auth.api.banUser !== "function") {
      throw new UserManagementError(
        503,
        "USER_MANAGEMENT_UNAVAILABLE",
        "User management is temporarily unavailable."
      );
    }
    await callAdminApi(() =>
      auth.api.banUser({
        body: { userId: safeId(target._id), banReason: blockReason },
        headers,
      })
    );
    const auditRecorded = await recordAudit({
      actor,
      action: "USER_BLOCKED",
      target,
      metadata: { reason: blockReason, sessionsRevoked: true },
      requestId,
    });
    return {
      success: true,
      changed: true,
      userId: safeId(target._id),
      status: "blocked",
      auditRecorded,
    };
  }

  async function unblockUser({ actor, targetId, headers, requestId }) {
    const target = await findTargetUser(targetId);
    if (target.banned !== true) {
      return {
        success: true,
        changed: false,
        userId: safeId(target._id),
        status: "active",
        auditRecorded: false,
      };
    }
    if (typeof auth.api.unbanUser !== "function") {
      throw new UserManagementError(
        503,
        "USER_MANAGEMENT_UNAVAILABLE",
        "User management is temporarily unavailable."
      );
    }
    await callAdminApi(() =>
      auth.api.unbanUser({
        body: { userId: safeId(target._id) },
        headers,
      })
    );
    const auditRecorded = await recordAudit({
      actor,
      action: "USER_UNBLOCKED",
      target,
      metadata: {},
      requestId,
    });
    return {
      success: true,
      changed: true,
      userId: safeId(target._id),
      status: "active",
      auditRecorded,
    };
  }

  async function changeRole({ actor, targetId, role, headers, requestId }) {
    if (role !== "user" && role !== "admin") {
      throw new UserManagementError(
        400,
        "ROLE_CHANGE_NOT_ALLOWED",
        "Role can only be changed between user and admin. Super Admin creation is restricted to the offline bootstrap process."
      );
    }
    const target = await findTargetUser(targetId);
    if (isSelf(actor, target)) {
      throw new UserManagementError(
        400,
        "CANNOT_MODIFY_SELF",
        "You cannot change your own role."
      );
    }
    if (target.role === "super_admin") {
      throw new UserManagementError(
        403,
        "SUPER_ADMIN_PROTECTED",
        "Super Admin role changes are restricted to the offline bootstrap process."
      );
    }
    if (target.role !== "user" && target.role !== "admin") {
      throw new UserManagementError(
        409,
        "INVALID_CURRENT_ROLE",
        "This account has an unsupported current role and cannot be changed here."
      );
    }
    if (target.role === role) {
      return {
        success: true,
        changed: false,
        userId: safeId(target._id),
        role,
        auditRecorded: false,
      };
    }
    const previousRole = target.role;
    if (typeof auth.api.setRole !== "function") {
      throw new UserManagementError(
        503,
        "USER_MANAGEMENT_UNAVAILABLE",
        "User management is temporarily unavailable."
      );
    }
    await callAdminApi(() =>
      auth.api.setRole({
        body: { userId: safeId(target._id), role },
        headers,
      })
    );
    const auditRecorded = await recordAudit({
      actor,
      action: "USER_ROLE_CHANGED",
      target: { ...target, role: previousRole },
      metadata: { previousRole, newRole: role },
      requestId,
    });
    return {
      success: true,
      changed: true,
      userId: safeId(target._id),
      role,
      auditRecorded,
    };
  }

  async function listAuditEvents() {
    const docs = await auditEvents
      .find({})
      .sort({ createdAt: -1 })
      .limit(200)
      .toArray();
    return docs.map((event) => ({
      id: safeId(event._id),
      actorId: event.actorId ?? null,
      actorEmail: event.actorEmail ?? null,
      actorRole: event.actorRole ?? null,
      action: typeof event.action === "string" ? event.action : "UNKNOWN_ACTION",
      targetType: event.targetType ?? null,
      targetId: event.targetId ?? null,
      targetEmail: event.targetEmail ?? null,
      targetRole: event.targetRole ?? null,
      result: typeof event.result === "string" ? event.result : "UNKNOWN",
      metadata:
        event.metadata && typeof event.metadata === "object" ? event.metadata : {},
      requestId: event.requestId ?? null,
      timestamp: toIso(event.createdAt ?? event.timestamp ?? event.updatedAt),
    }));
  }

  async function deleteUser({ actor, targetId, headers, requestId }) {
    const target = await findTargetUser(targetId);
    if (isSelf(actor, target)) {
      throw new UserManagementError(
        400,
        "CANNOT_MODIFY_SELF",
        "You cannot delete your own account."
      );
    }
    await ensureLastActiveSuperAdminProtected(target, "delete");
    if (typeof auth.api.removeUser !== "function") {
      throw new UserManagementError(
        503,
        "USER_MANAGEMENT_UNAVAILABLE",
        "User management is temporarily unavailable."
      );
    }
    await callAdminApi(() =>
      auth.api.removeUser({
        body: { userId: safeId(target._id) },
        headers,
      })
    );
    const remaining = await users.findOne({ _id: target._id });
    if (remaining) {
      throw new UserManagementError(
        500,
        "USER_DELETE_FAILED",
        "User deletion could not be verified."
      );
    }
    const auditRecorded = await recordAudit({
      actor,
      action: "USER_DELETED",
      target,
      metadata: { deletedEmail: target.email ?? null, deletedRole: target.role ?? null },
      requestId,
    });
    return {
      success: true,
      userId: safeId(target._id),
      deleted: true,
      auditRecorded,
    };
  }

  return Object.freeze({
    listUsers,
    blockUser,
    unblockUser,
    deleteUser,
    changeRole,
    listAuditEvents,
  });
}
