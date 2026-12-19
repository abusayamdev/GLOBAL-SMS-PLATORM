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
  accountService = null,
  contactsService = null,
  smsService = null,
  senderIdService = null,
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
        typeof userManagement.listAuditEvents !== "function")) ||
    (accountService !== null &&
      (typeof accountService !== "object" ||
        typeof accountService.getAccountOverview !== "function" ||
        typeof accountService.updateProfile !== "function" ||
        typeof accountService.updatePreferences !== "function" ||
        typeof accountService.changePassword !== "function" ||
        typeof accountService.uploadAvatar !== "function" ||
        typeof accountService.removeAvatar !== "function" ||
        typeof accountService.revokeSession !== "function" ||
        typeof accountService.revokeOtherSessions !== "function")) ||
    (contactsService !== null &&
      (typeof contactsService !== "object" ||
        typeof contactsService.listContacts !== "function" ||
        typeof contactsService.createContact !== "function" ||
        typeof contactsService.updateContact !== "function" ||
        typeof contactsService.deleteContact !== "function" ||
        typeof contactsService.listContactGroups !== "function" ||
        typeof contactsService.createContactGroup !== "function" ||
        typeof contactsService.updateContactGroup !== "function" ||
        typeof contactsService.deleteContactGroup !== "function")) ||
    (smsService !== null &&
      (typeof smsService !== "object" ||
        typeof smsService.getProviderStatus !== "function" ||
        typeof smsService.sendSms !== "function" ||
        typeof smsService.listMessages !== "function" ||
        typeof smsService.getMessage !== "function")) ||
    (senderIdService !== null &&
      (typeof senderIdService !== "object" ||
        typeof senderIdService.listSenderIds !== "function" ||
        typeof senderIdService.createSenderId !== "function" ||
        typeof senderIdService.reviewSenderId !== "function" ||
        typeof senderIdService.deleteSenderId !== "function"))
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

  const defaultJsonParser = express.json({ limit: "100kb" });
  const imageUploadJsonParser = express.json({ limit: "4mb" });
  app.use((request, response, next) => {
    // Sender ID evidence images and profile avatars are sent as base64 data
    // URLs; only those exact POST endpoints get the larger JSON limit (client
    // validates a 2 MB image; ImgBB receives the bytes server-side).
    if (
      request.method === "POST" &&
      (request.path === "/api/v1/admin/sender-ids" ||
        request.path === "/api/v1/admin/account/avatar")
    ) {
      return imageUploadJsonParser(request, response, next);
    }
    return defaultJsonParser(request, response, next);
  });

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
            image:
              typeof user.image === "string" && /^https:\/\//i.test(user.image)
                ? user.image
                : null,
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
  if (accountService) {
    // Self-service account settings are available to every active role with
    // dashboard.read. Ownership comes only from request.authContext (the
    // verified Better Auth session), never from client input.
    const requireAccountOwner = [
      requireAuthenticated({ getSession, requireEmailVerified }),
      requirePermission("dashboard.read"),
    ];
    const accountContext = (request) => ({
      actor: request.authContext.user,
      currentSessionId: request.authContext.session?.id,
      currentSessionToken: request.authContext.session?.token,
    });

    adminRouter.get(
      "/account",
      ...requireAccountOwner,
      async (request, response, next) => {
        try {
          const data = await accountService.getAccountOverview(
            accountContext(request)
          );
          response.status(200).json({
            data,
            meta: { requestId: request.requestId },
          });
        } catch (error) {
          next(error);
        }
      }
    );

    adminRouter.patch(
      "/account/profile",
      ...requireAccountOwner,
      async (request, response, next) => {
        try {
          const data = await accountService.updateProfile({
            ...accountContext(request),
            body: request.body,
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

    adminRouter.patch(
      "/account/preferences",
      ...requireAccountOwner,
      async (request, response, next) => {
        try {
          const data = await accountService.updatePreferences({
            ...accountContext(request),
            body: request.body,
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
      "/account/password",
      ...requireAccountOwner,
      async (request, response, next) => {
        try {
          const data = await accountService.changePassword({
            ...accountContext(request),
            body: request.body,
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
      "/account/avatar",
      ...requireAccountOwner,
      async (request, response, next) => {
        try {
          const data = await accountService.uploadAvatar({
            ...accountContext(request),
            body: request.body,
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
      "/account/avatar",
      ...requireAccountOwner,
      async (request, response, next) => {
        try {
          const data = await accountService.removeAvatar({
            ...accountContext(request),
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
      "/account/sessions/revoke-others",
      ...requireAccountOwner,
      async (request, response, next) => {
        try {
          const data = await accountService.revokeOtherSessions({
            ...accountContext(request),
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
      "/account/sessions/:sessionId/revoke",
      ...requireAccountOwner,
      async (request, response, next) => {
        try {
          const data = await accountService.revokeSession({
            ...accountContext(request),
            sessionId: request.params.sessionId,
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

  if (contactsService) {
    // Contacts & Contact Groups are owner-scoped to the authenticated actor;
    // Admin has both read/manage permissions, Super Admin has the full matrix,
    // and User receives 403.
    const requireContactsReader = [
      requireAuthenticated({ getSession, requireEmailVerified }),
      requirePermission("contacts.read"),
    ];
    const requireContactsManager = [
      requireAuthenticated({ getSession, requireEmailVerified }),
      requirePermission("contacts.manage"),
    ];
    const requireGroupsReader = [
      requireAuthenticated({ getSession, requireEmailVerified }),
      requirePermission("contact_groups.read"),
    ];
    const requireGroupsManager = [
      requireAuthenticated({ getSession, requireEmailVerified }),
      requirePermission("contact_groups.manage"),
    ];

    adminRouter.get(
      "/contacts",
      ...requireContactsReader,
      async (request, response, next) => {
        try {
          const data = await contactsService.listContacts({
            actor: request.authContext.user,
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
      "/contacts",
      ...requireContactsManager,
      async (request, response, next) => {
        try {
          const data = await contactsService.createContact({
            actor: request.authContext.user,
            body: request.body,
            requestId: request.requestId,
          });
          response.status(201).json({
            data,
            meta: { requestId: request.requestId },
          });
        } catch (error) {
          next(error);
        }
      }
    );

    adminRouter.patch(
      "/contacts/:contactId",
      ...requireContactsManager,
      async (request, response, next) => {
        try {
          const data = await contactsService.updateContact({
            actor: request.authContext.user,
            contactId: request.params.contactId,
            body: request.body,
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
      "/contacts/:contactId",
      ...requireContactsManager,
      async (request, response, next) => {
        try {
          const data = await contactsService.deleteContact({
            actor: request.authContext.user,
            contactId: request.params.contactId,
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
      "/contact-groups",
      ...requireGroupsReader,
      async (request, response, next) => {
        try {
          const data = await contactsService.listContactGroups({
            actor: request.authContext.user,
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
      "/contact-groups",
      ...requireGroupsManager,
      async (request, response, next) => {
        try {
          const data = await contactsService.createContactGroup({
            actor: request.authContext.user,
            body: request.body,
            requestId: request.requestId,
          });
          response.status(201).json({
            data,
            meta: { requestId: request.requestId },
          });
        } catch (error) {
          next(error);
        }
      }
    );

    adminRouter.patch(
      "/contact-groups/:groupId",
      ...requireGroupsManager,
      async (request, response, next) => {
        try {
          const data = await contactsService.updateContactGroup({
            actor: request.authContext.user,
            groupId: request.params.groupId,
            body: request.body,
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
      "/contact-groups/:groupId",
      ...requireGroupsManager,
      async (request, response, next) => {
        try {
          const data = await contactsService.deleteContactGroup({
            actor: request.authContext.user,
            groupId: request.params.groupId,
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

  if (smsService) {
    // SMS send/history is owner-scoped to the authenticated actor. Admin and
    // Super Admin have messages.send/read permissions; User receives 403.
    // Provider status is Super Admin-only (settings.manage + requireSuperAdmin)
    // and never exposes secret values.
    const requireSmsReader = [
      requireAuthenticated({ getSession, requireEmailVerified }),
      requirePermission("messages.read"),
    ];
    const requireSmsSender = [
      requireAuthenticated({ getSession, requireEmailVerified }),
      requirePermission("messages.send"),
    ];
    const requireProviderSettings = [
      requireAuthenticated({ getSession, requireEmailVerified }),
      requirePermission("settings.manage"),
      requireSuperAdmin,
    ];

    adminRouter.get(
      "/sms/provider-status",
      ...requireProviderSettings,
      async (request, response, next) => {
        try {
          const data = smsService.getProviderStatus();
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
      "/sms",
      ...requireSmsReader,
      async (request, response, next) => {
        try {
          const data = await smsService.listMessages({
            actor: request.authContext.user,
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
      "/sms/send",
      ...requireSmsSender,
      async (request, response, next) => {
        try {
          const data = await smsService.sendSms({
            actor: request.authContext.user,
            body: request.body,
            requestId: request.requestId,
          });
          response.status(data.created ? 201 : 200).json({
            data,
            meta: { requestId: request.requestId },
          });
        } catch (error) {
          next(error);
        }
      }
    );

    adminRouter.get(
      "/sms/:messageId",
      ...requireSmsReader,
      async (request, response, next) => {
        try {
          const data = await smsService.getMessage({
            actor: request.authContext.user,
            messageId: request.params.messageId,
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

  if (senderIdService) {
    const requireSenderIdManager = [
      requireAuthenticated({ getSession, requireEmailVerified }),
      requirePermission("sender_ids.manage"),
    ];

    adminRouter.get(
      "/sender-ids",
      ...requireSenderIdManager,
      async (request, response, next) => {
        try {
          const data = await senderIdService.listSenderIds({
            actor: request.authContext.user,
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
      "/sender-ids",
      ...requireSenderIdManager,
      async (request, response, next) => {
        try {
          const data = await senderIdService.createSenderId({
            actor: request.authContext.user,
            name: request.body?.name,
            country: request.body?.country,
            imageDataUrl: request.body?.imageDataUrl,
            requestId: request.requestId,
          });
          response.status(201).json({
            data,
            meta: { requestId: request.requestId },
          });
        } catch (error) {
          next(error);
        }
      }
    );

    adminRouter.post(
      "/sender-ids/:id/review",
      ...requireSenderIdManager,
      requireSuperAdmin,
      async (request, response, next) => {
        try {
          const data = await senderIdService.reviewSenderId({
            actor: request.authContext.user,
            id: request.params.id,
            decision: request.body?.decision,
            reviewNote: request.body?.reviewNote,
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
      "/sender-ids/:id",
      ...requireSenderIdManager,
      async (request, response, next) => {
        try {
          const data = await senderIdService.deleteSenderId({
            actor: request.authContext.user,
            id: request.params.id,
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
