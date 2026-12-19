import cors from "cors";
import { randomUUID } from "node:crypto";
import express from "express";
import { fromNodeHeaders } from "better-auth/node";
import {
  requireAuthenticated,
  requirePermission,
  requireSuperAdmin,
  requireTrustedOrigin,
} from "./auth/authorization-middleware.js";
import { getRolePermissions } from "./auth/role-permissions.js";

export function createApp({
  authHandler,
  getSession,
  frontendOrigin,
  requireEmailVerified = true,
  signupReadiness = null,
  userManagement = null,
}) {
  if (
    typeof authHandler !== "function" ||
    typeof getSession !== "function" ||
    !frontendOrigin ||
    (signupReadiness !== null && typeof signupReadiness !== "function") ||
    (userManagement !== null &&
      (typeof userManagement !== "object" ||
        typeof userManagement.listUsers !== "function" ||
        typeof userManagement.blockUser !== "function" ||
        typeof userManagement.unblockUser !== "function" ||
        typeof userManagement.deleteUser !== "function" ||
        typeof userManagement.changeRole !== "function" ||
        typeof userManagement.listAuditEvents !== "function"))
  ) {
    throw new TypeError("createApp requires configured authentication dependencies");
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
  // Public sign-up is served by Better Auth itself; the signup gate hooks
  // force the default "user" role and reject privileged input fields. When
  // database readiness is configured, sign-up is gated on the unique
  // user.email index being present. Admin plugin routes remain blocked above.
  const signupReadinessGate = async (request, response, next) => {
    if (!signupReadiness) return next();
    try {
      await signupReadiness();
      return next();
    } catch {
      response.setHeader("Retry-After", "5");
      return response.status(503).json({
        error: {
          code: "SERVICE_UNAVAILABLE",
          message: "Service temporarily unavailable",
          requestId: request.requestId,
        },
      });
    }
  };
  app.post("/api/auth/sign-up/email", signupReadinessGate, authHandler);
  app.post("/api/auth/sign-up/email/", signupReadinessGate, authHandler);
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
  if (userManagement) {
    const requireUserManager = [
      requireAuthenticated({ getSession, requireEmailVerified }),
      requirePermission("users.manage"),
      requireSuperAdmin,
    ];

    adminRouter.get("/users", ...requireUserManager, async (request, response, next) => {
      try {
        const data = await userManagement.listUsers();
        response.status(200).json({
          data,
          meta: { requestId: request.requestId },
        });
      } catch (error) {
        next(error);
      }
    });

    adminRouter.post(
      "/users/:userId/role",
      ...requireUserManager,
      async (request, response, next) => {
        try {
          const data = await userManagement.changeRole({
            actor: request.authContext.user,
            targetId: request.params.userId,
            role: request.body?.role,
            headers: fromNodeHeaders(request.headers),
            requestId: request.requestId,
          });
          response.status(200).json({
            data,
            meta: { requestId: request.requestId },
          });
        } catch (error) {
          next(error);
        }
      }
    );

    adminRouter.get(
      "/audit-logs",
      requireAuthenticated({ getSession, requireEmailVerified }),
      requirePermission("audit_logs.read"),
      requireSuperAdmin,
      async (request, response, next) => {
        try {
          const events = await userManagement.listAuditEvents();
          response.status(200).json({
            data: { events },
            meta: { requestId: request.requestId },
          });
        } catch (error) {
          next(error);
        }
      }
    );

    adminRouter.post(
      "/users/:userId/block",
      ...requireUserManager,
      async (request, response, next) => {
        try {
          const data = await userManagement.blockUser({
            actor: request.authContext.user,
            targetId: request.params.userId,
            reason: request.body?.reason,
            headers: fromNodeHeaders(request.headers),
            requestId: request.requestId,
          });
          response.status(200).json({
            data,
            meta: { requestId: request.requestId },
          });
        } catch (error) {
          next(error);
        }
      }
    );

    adminRouter.post(
      "/users/:userId/unblock",
      ...requireUserManager,
      async (request, response, next) => {
        try {
          const data = await userManagement.unblockUser({
            actor: request.authContext.user,
            targetId: request.params.userId,
            headers: fromNodeHeaders(request.headers),
            requestId: request.requestId,
          });
          response.status(200).json({
            data,
            meta: { requestId: request.requestId },
          });
        } catch (error) {
          next(error);
        }
      }
    );

    adminRouter.delete(
      "/users/:userId",
      ...requireUserManager,
      async (request, response, next) => {
        try {
          const data = await userManagement.deleteUser({
            actor: request.authContext.user,
            targetId: request.params.userId,
            headers: fromNodeHeaders(request.headers),
            requestId: request.requestId,
          });
          response.status(200).json({
            data,
            meta: { requestId: request.requestId },
          });
        } catch (error) {
          next(error);
        }
      }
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
