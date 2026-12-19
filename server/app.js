import cors from "cors";
import { randomUUID } from "node:crypto";
import express from "express";
import {
  requireAuthenticated,
  requirePermission,
  requireTrustedOrigin,
} from "./auth/authorization-middleware.js";
import { getRolePermissions } from "./auth/role-permissions.js";
import {
  createAdminInvitationRouter,
  createPublicInvitationRouter,
} from "./invitations/routes.js";

export function createApp({
  authHandler,
  getSession,
  frontendOrigin,
  invitationService,
  verifyPassword,
  invitationRateLimiters,
  redemptionService,
  recoveryService,
  requireEmailVerified = true,
}) {
  if (
    typeof authHandler !== "function" ||
    typeof getSession !== "function" ||
    !frontendOrigin
  ) {
    throw new TypeError("createApp requires configured authentication dependencies");
  }
  const invitationDependencies = [
    invitationService,
    verifyPassword,
    invitationRateLimiters,
  ];
  if (
    invitationDependencies.some(Boolean) &&
    (typeof verifyPassword !== "function" ||
      !invitationService ||
      typeof invitationRateLimiters?.read !== "function" ||
      typeof invitationRateLimiters?.sensitive !== "function" ||
      typeof invitationRateLimiters?.validate !== "function" ||
      (redemptionService && typeof invitationRateLimiters?.signup !== "function") ||
      (invitationRateLimiters?.validateToken !== undefined &&
        typeof invitationRateLimiters.validateToken !== "function") ||
      (invitationRateLimiters?.signupToken !== undefined &&
        typeof invitationRateLimiters.signupToken !== "function") ||
      (recoveryService && typeof recoveryService.reconcile !== "function"))
  ) {
    throw new TypeError("createApp requires complete invitation dependencies");
  }

  const app = express();
  app.disable("x-powered-by");
  app.use((request, response, next) => {
    request.requestId = randomUUID();
    response.setHeader("X-Request-Id", request.requestId);
    next();
  });
  app.use(
    cors({
      origin: (origin, callback) => {
        callback(null, origin === frontendOrigin ? origin : false);
      },
      credentials: true,
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization", "Idempotency-Key"],
      exposedHeaders: ["X-Request-Id"],
    })
  );

  const blockedAdminPluginRoute = (_request, response) => {
    response.status(404).json({
      error: {
        code: "NOT_FOUND",
        message: "Route not found",
        requestId: _request.requestId,
      },
    });
  };
  app.all("/api/auth/admin", blockedAdminPluginRoute);
  app.all("/api/auth/admin/*splat", blockedAdminPluginRoute);
  // Public sign-up (Phase 1.1) is served by Better Auth itself; the signup
  // gate hooks force the default "user" role and reject privileged input
  // fields on this endpoint. Admin plugin routes remain blocked above.
  app.all("/api/auth/*splat", authHandler);

  app.use(express.json({ limit: "100kb" }));

  app.get("/api/v1/health", (_request, response) => {
    response.status(200).json({
      data: {
        status: "ok",
      },
      meta: {
        requestId: _request.requestId,
      },
    });
  });

  const adminRouter = express.Router();
  adminRouter.use(requireTrustedOrigin(frontendOrigin));
  adminRouter.get(
    "/session",
    requireAuthenticated({ getSession, requireEmailVerified }),
    requirePermission("dashboard.read"),
    (request, response) => {
      const { session, user, role } = request.authContext;
      response.status(200).json({
        data: {
          user: {
            id: user.id,
            email: user.email,
            name: user.name,
            role,
          },
          permissions: getRolePermissions(role),
          expiresAt: session.expiresAt,
        },
        meta: {
          requestId: request.requestId,
        },
      });
    }
  );
  if (invitationService) {
    adminRouter.use(
      "/invitations",
      createAdminInvitationRouter({
        getSession,
        service: invitationService,
        verifyPassword,
        rateLimiters: {
          read: invitationRateLimiters.read,
          sensitive: invitationRateLimiters.sensitive,
        },
        recoveryService,
        requireEmailVerified,
      })
    );
    app.use(
      "/api/v1/invitations",
      createPublicInvitationRouter({
        service: invitationService,
        rateLimiter: invitationRateLimiters.validate,
        frontendOrigin,
        redemptionService,
        redemptionRateLimiter: invitationRateLimiters.signup,
        validateTokenRateLimiter: invitationRateLimiters.validateToken ?? null,
        redeemTokenRateLimiter: invitationRateLimiters.signupToken ?? null,
      })
    );
  }
  app.use("/api/v1/admin", adminRouter);

  app.use((_request, response) => {
    response.status(404).json({
      error: {
        code: "NOT_FOUND",
        message: "Route not found",
        requestId: _request.requestId,
      },
    });
  });

  app.use((error, _request, response, _next) => {
    // Database connectivity failures become a controlled, generic 503 —
    // never a 500 with driver detail, and never confused with auth errors
    // (which carry numeric 4xx statuses on our own error types).
    const isDatabaseError =
      typeof error?.name === "string" && error.name.startsWith("Mongo");
    if (isDatabaseError) {
      response.setHeader("Retry-After", "5");
      return response.status(503).json({
        error: {
          code: "SERVICE_UNAVAILABLE",
          message: "Service temporarily unavailable",
          requestId: _request.requestId,
        },
      });
    }
    const exposedClientStatus =
      Number.isInteger(error.status) &&
      error.status >= 400 &&
      error.status < 500;
    const exposedUnavailable =
      error.status === 503 && error.expose === true;
    const status = exposedClientStatus || exposedUnavailable
      ? error.status
      : 500;
    if (status === 503 && !response.getHeader("Retry-After")) {
      response.setHeader("Retry-After", "5");
    }
    return response.status(status).json({
      error: {
        code:
          status === 500
            ? "INTERNAL_ERROR"
            : error.code ?? "REQUEST_ERROR",
        message:
          status === 500 ? "An unexpected error occurred" : error.message,
        requestId: _request.requestId,
      },
    });
  });

  return app;
}
