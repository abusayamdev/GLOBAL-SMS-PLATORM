import {
  getRolePermissions,
  hasPermission,
  isRole,
} from "./role-permissions.js";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

function respond(response, status, code, message, requestId) {
  return response.status(status).json({
    error: { code, message, requestId },
  });
}

export function requireTrustedOrigin(frontendOrigin) {
  return (request, response, next) => {
    if (SAFE_METHODS.has(request.method)) {
      return next();
    }
    if (request.get("origin") !== frontendOrigin) {
      return respond(
        response,
        403,
        "ORIGIN_NOT_ALLOWED",
        "This request origin is not allowed",
        request.requestId
      );
    }
    return next();
  };
}

export function requireAuthenticated({
  getSession,
  requireEmailVerified = true,
  now = Date.now,
}) {
  if (typeof getSession !== "function") {
    throw new TypeError("requireAuthenticated requires a session resolver");
  }

  return async (request, response, next) => {
    try {
      const session = await getSession(request);
      if (!session?.session || !session?.user) {
        return respond(
          response,
          401,
          "UNAUTHENTICATED",
          "Authentication is required",
          request.requestId
        );
      }
      // Fail closed for missing, malformed, or expired session timestamps,
      // even if a caller-provided resolver returned a stale session object.
      const expiresAtMs = new Date(session.session.expiresAt).getTime();
      if (!Number.isFinite(expiresAtMs) || expiresAtMs <= now()) {
        return respond(
          response,
          401,
          "UNAUTHENTICATED",
          "Session has expired",
          request.requestId
        );
      }
      if (requireEmailVerified && session.user.emailVerified !== true) {
        return respond(
          response,
          403,
          "FORBIDDEN",
          "A verified account is required",
          request.requestId
        );
      }
      if (session.user.banned === true) {
        return respond(
          response,
          403,
          "ACCOUNT_BLOCKED",
          "This account has been blocked",
          request.requestId
        );
      }

      request.authContext = {
        session: session.session,
        user: session.user,
        role: session.user.role,
        permissions: isRole(session.user.role)
          ? getRolePermissions(session.user.role)
          : [],
      };
      return next();
    } catch (error) {
      return next(error);
    }
  };
}

export function requirePermission(permission) {
  return (request, response, next) => {
    const authContext = request.authContext;
    if (!authContext?.session || !authContext?.user) {
      return respond(
        response,
        401,
        "UNAUTHENTICATED",
        "Authentication is required",
        request.requestId
      );
    }
    if (!isRole(authContext.role)) {
      return respond(
        response,
        403,
        "FORBIDDEN",
        "A valid application role is required",
        request.requestId
      );
    }
    if (!hasPermission(authContext.role, permission)) {
      return respond(
        response,
        403,
        "FORBIDDEN",
        "This permission is not granted",
        request.requestId
      );
    }

    return next();
  };
}

export function requireSuperAdmin(request, response, next) {
  const authContext = request.authContext;
  if (!authContext?.session || !authContext?.user) {
    return respond(
      response,
      401,
      "UNAUTHENTICATED",
      "Authentication is required",
      request.requestId
    );
  }
  if (
    authContext.role !== "super_admin" ||
    !hasPermission(authContext.role, "users.manage")
  ) {
    return respond(
      response,
      403,
      "FORBIDDEN",
      "Super Admin access is required",
      request.requestId
    );
  }
  return next();
}

export function requireFreshAuthentication({
  maxAgeSeconds = 5 * 60,
  now = Date.now,
} = {}) {
  return (request, response, next) => {
    const authContext = request.authContext;
    if (!authContext?.session || !authContext?.user) {
      return respond(
        response,
        401,
        "UNAUTHENTICATED",
        "Authentication is required",
        request.requestId
      );
    }
    if (!Number.isFinite(maxAgeSeconds) || maxAgeSeconds <= 0) {
      return respond(
        response,
        403,
        "FRESH_AUTHENTICATION_REQUIRED",
        "Fresh authentication is required",
        request.requestId
      );
    }

    const createdAt = new Date(authContext.session.createdAt).getTime();
    const age = now() - createdAt;
    if (!Number.isFinite(createdAt) || age < 0 || age >= maxAgeSeconds * 1000) {
      return respond(
        response,
        403,
        "FRESH_AUTHENTICATION_REQUIRED",
        "Fresh authentication is required",
        request.requestId
      );
    }
    return next();
  };
}

// Better Auth APIError exposes the numeric HTTP status as `statusCode`
// (its `status` property is the string name, e.g. "BAD_REQUEST"). Accept
// either numeric form; never trust a string status. Unexpected/internal
// errors (no numeric 4xx status) deliberately do not match, so callers can
// propagate them instead of masking them as authentication failures.
export function isClientError(error) {
  const status = Number.isInteger(error?.statusCode)
    ? error.statusCode
    : Number.isInteger(error?.status)
      ? error.status
      : null;
  return status !== null && status >= 400 && status < 500;
}

export function requirePasswordReverification({
  verifyPassword,
  allowedBodyFields,
} = {}) {
  if (
    typeof verifyPassword !== "function" ||
    !Array.isArray(allowedBodyFields) ||
    !allowedBodyFields.includes("currentPassword")
  ) {
    throw new TypeError(
      "requirePasswordReverification requires a verifier and allowed body fields."
    );
  }

  const allowedFields = new Set(allowedBodyFields);
  return async (request, response, next) => {
    const body = request.body;
    if (
      !body ||
      typeof body !== "object" ||
      Array.isArray(body) ||
      Object.keys(body).some((field) => !allowedFields.has(field))
    ) {
      if (body && typeof body === "object") delete body.currentPassword;
      return respond(
        response,
        400,
        "INVALID_REQUEST",
        "Request body is invalid",
        request.requestId
      );
    }

    let password = body.currentPassword;
    delete body.currentPassword;
    if (typeof password !== "string" || password.length === 0 || password.length > 128) {
      password = undefined;
      return respond(
        response,
        400,
        "PASSWORD_REVERIFICATION_REQUIRED",
        "Current password is required",
        request.requestId
      );
    }

    let verified = false;
    try {
      verified = (await verifyPassword(request, password)) === true;
    } catch (error) {
      if (isClientError(error)) {
        verified = false;
      } else {
        return next(error);
      }
    } finally {
      password = undefined;
    }

    if (!verified) {
      return respond(
        response,
        403,
        "PASSWORD_REVERIFICATION_FAILED",
        "Password re-verification failed",
        request.requestId
      );
    }
    return next();
  };
}
