import express from "express";
import {
  requireAuthenticated,
  requirePasswordReverification,
  requirePermission,
  requireSuperAdmin,
} from "../auth/authorization-middleware.js";

function noStore(_request, response, next) {
  response.setHeader("Cache-Control", "no-store, private, max-age=0");
  response.setHeader("Pragma", "no-cache");
  return next();
}

function asyncRoute(handler) {
  return (request, response, next) => {
    Promise.resolve(handler(request, response, next)).catch(next);
  };
}

function requireBodyFields(allowedFields) {
  const allowed = new Set(allowedFields);
  return (request, response, next) => {
    const body = request.body;
    if (
      !body ||
      typeof body !== "object" ||
      Array.isArray(body) ||
      Object.keys(body).some((field) => !allowed.has(field))
    ) {
      if (body && typeof body === "object") {
        delete body.currentPassword;
        delete body.password;
        delete body.token;
      }
      return response.status(400).json({
        error: {
          code: "INVALID_REQUEST",
          message: "Request body is invalid.",
          requestId: request.requestId,
        },
      });
    }
    return next();
  };
}

function requirePresentBodyFields(fields) {
  return (request, response, next) => {
    const body = request.body;
    const missing = fields.some(
      (field) => typeof body?.[field] !== "string" || body[field].length === 0
    );
    if (missing) {
      if (body && typeof body === "object") {
        delete body.password;
        delete body.token;
        delete body.currentPassword;
      }
      return response.status(400).json({
        error: {
          code: "INVALID_REQUEST",
          message: "Request body is invalid.",
          requestId: request.requestId,
        },
      });
    }
    return next();
  };
}

function requireIdempotencyKey(request, response, next) {
  const key = request.get("Idempotency-Key");
  if (
    typeof key !== "string" ||
    key.length < 16 ||
    key.length > 128 ||
    !/^[A-Za-z0-9._~:-]+$/.test(key)
  ) {
    return response.status(400).json({
      error: {
        code: "INVALID_IDEMPOTENCY_KEY",
        message: "A valid Idempotency-Key header is required.",
        requestId: request.requestId,
      },
    });
  }
  request.idempotencyKey = key;
  return next();
}

function sendSuccess(request, response, status, data) {
  return response.status(status).json({
    data,
    meta: { requestId: request.requestId },
  });
}

export function createAdminInvitationRouter({
  getSession,
  service,
  verifyPassword,
  rateLimiters,
  recoveryService = null,
  requireEmailVerified = true,
}) {
  if (
    typeof getSession !== "function" ||
    !service ||
    typeof verifyPassword !== "function" ||
    typeof rateLimiters?.read !== "function" ||
    typeof rateLimiters?.sensitive !== "function"
  ) {
    throw new TypeError("Admin invitation router is missing required dependencies.");
  }

  const router = express.Router();
  router.use(noStore);

  const authorize = [
    requireAuthenticated({ getSession, requireEmailVerified }),
    requirePermission("invitations.manage"),
    requireSuperAdmin,
  ];

  router.get(
    "/",
    ...authorize,
    rateLimiters.read,
    asyncRoute(async (request, response) => {
      const result = await service.list(request.query);
      return sendSuccess(request, response, 200, result);
    })
  );

  router.post(
    "/",
    ...authorize,
    rateLimiters.sensitive,
    requireIdempotencyKey,
    requireBodyFields(["email", "name", "assignedRole", "currentPassword"]),
    requirePasswordReverification({
      verifyPassword,
      allowedBodyFields: ["email", "name", "assignedRole", "currentPassword"],
    }),
    asyncRoute(async (request, response) => {
      const result = await service.create({
        email: request.body.email,
        name: request.body.name,
        assignedRole: request.body.assignedRole,
        actorId: request.authContext.user.id,
        requestId: request.requestId,
        idempotencyKey: request.idempotencyKey,
      });
      return sendSuccess(request, response, 201, result);
    })
  );

  router.post(
    "/:id/resend",
    ...authorize,
    rateLimiters.sensitive,
    requireIdempotencyKey,
    requireBodyFields(["currentPassword"]),
    requirePasswordReverification({
      verifyPassword,
      allowedBodyFields: ["currentPassword"],
    }),
    asyncRoute(async (request, response) => {
      const result = await service.resend({
        id: request.params.id,
        actorId: request.authContext.user.id,
        requestId: request.requestId,
        idempotencyKey: request.idempotencyKey,
      });
      return sendSuccess(request, response, 200, result);
    })
  );

  if (recoveryService) {
    router.post(
      "/:id/recover",
      ...authorize,
      rateLimiters.sensitive,
      requireIdempotencyKey,
      requireBodyFields(["currentPassword"]),
      requirePasswordReverification({
        verifyPassword,
        allowedBodyFields: ["currentPassword"],
      }),
      asyncRoute(async (request, response) => {
        const result = await recoveryService.reconcile({
          id: request.params.id,
          actorId: request.authContext.user.id,
          requestId: request.requestId,
        });
        return sendSuccess(request, response, 200, result);
      })
    );
  }

  router.post(
    "/:id/revoke",
    ...authorize,
    rateLimiters.sensitive,
    requireIdempotencyKey,
    requireBodyFields([]),
    asyncRoute(async (request, response) => {
      const result = await service.revoke({
        id: request.params.id,
        actorId: request.authContext.user.id,
        requestId: request.requestId,
        idempotencyKey: request.idempotencyKey,
      });
      return sendSuccess(request, response, 200, result);
    })
  );

  return router;
}

export function createPublicInvitationRouter({
  service,
  rateLimiter,
  frontendOrigin,
  redemptionService = null,
  redemptionRateLimiter = null,
  validateTokenRateLimiter = null,
  redeemTokenRateLimiter = null,
}) {
  if (
    !service ||
    typeof rateLimiter !== "function" ||
    typeof frontendOrigin !== "string"
  ) {
    throw new TypeError("Public invitation router is missing required dependencies.");
  }
  if (redemptionService && typeof redemptionRateLimiter !== "function") {
    throw new TypeError("Public redemption route requires its rate limiter.");
  }
  if (
    (validateTokenRateLimiter !== null && typeof validateTokenRateLimiter !== "function") ||
    (redeemTokenRateLimiter !== null && typeof redeemTokenRateLimiter !== "function")
  ) {
    throw new TypeError("Public token rate limiters must be functions.");
  }

  const router = express.Router();
  router.use(noStore);
  router.use((request, response, next) => {
    if (request.method !== "POST" || request.get("origin") !== frontendOrigin) {
      return response.status(403).json({
        error: {
          code: "ORIGIN_NOT_ALLOWED",
          message: "This request origin is not allowed.",
          requestId: request.requestId,
        },
      });
    }
    return next();
  });
  router.post(
    "/validate",
    rateLimiter,
    ...(validateTokenRateLimiter ? [validateTokenRateLimiter] : []),
    requireBodyFields(["token"]),
    asyncRoute(async (request, response) => {
      const result = await service.validate({
        token: request.body.token,
        requestId: request.requestId,
      });
      return sendSuccess(request, response, 200, result);
    })
  );

  if (redemptionService) {
    router.post(
      "/redeem",
      redemptionRateLimiter,
      ...(redeemTokenRateLimiter ? [redeemTokenRateLimiter] : []),
      requireIdempotencyKey,
      requireBodyFields(["token", "name", "password"]),
      requirePresentBodyFields(["token", "name", "password"]),
      asyncRoute(async (request, response) => {
        let password = request.body.password;
        delete request.body.password;
        try {
          const result = await redemptionService.redeem({
            token: request.body.token,
            name: request.body.name,
            password,
            requestId: request.requestId,
            idempotencyKey: request.idempotencyKey,
          });
          return sendSuccess(
            request,
            response,
            result.idempotentReplay ? 200 : 201,
            result
          );
        } finally {
          password = null;
          delete request.body.token;
        }
      })
    );
  }
  return router;
}
