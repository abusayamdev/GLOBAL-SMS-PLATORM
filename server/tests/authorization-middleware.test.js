import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  requireAuthenticated,
  requireFreshAuthentication,
  requirePermission,
  requireSuperAdmin,
} from "../auth/authorization-middleware.js";

function createSession(role, overrides = {}) {
  return {
    session: {
      createdAt: new Date(),
      expiresAt: new Date(Date.now() + 60_000),
    },
    user: {
      id: "test-user",
      email: "user@example.test",
      emailVerified: true,
      role,
      ...overrides,
    },
  };
}

async function runMiddlewareChain(middlewares, { session, body = {} } = {}) {
  const request = {
    body,
    requestId: "test-request",
    get: () => undefined,
  };
  const response = {
    statusCode: 200,
    body: undefined,
    status(statusCode) {
      this.statusCode = statusCode;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
  let index = 0;
  const next = async (error) => {
    if (error) throw error;
    const middleware = middlewares[index++];
    if (!middleware) {
      response.reachedHandler = true;
      return;
    }
    return middleware(request, response, next);
  };

  await next();
  return { request, response };
}

describe("centralized authorization middleware", () => {
  it("rejects unauthenticated and unverified sessions", async () => {
    const noSession = await runMiddlewareChain(
      [requireAuthenticated({ getSession: async () => null })],
      {}
    );
    assert.equal(noSession.response.statusCode, 401);

    const unverified = await runMiddlewareChain(
      [
        requireAuthenticated({
          getSession: async () =>
            createSession("super_admin", { emailVerified: false }),
        }),
      ],
      {}
    );
    assert.equal(unverified.response.statusCode, 403);
  });

  it("rejects expired, missing, or malformed session expiry timestamps", async () => {
    const expired = createSession("super_admin");
    expired.session.expiresAt = new Date(Date.now() - 60_000);
    const expiredResult = await runMiddlewareChain(
      [
        requireAuthenticated({ getSession: async () => expired }),
        requirePermission("users.manage"),
      ],
      {}
    );
    assert.equal(expiredResult.response.statusCode, 401);
    assert.equal(expiredResult.response.body.error.code, "UNAUTHENTICATED");
    assert.equal(expiredResult.response.reachedHandler, undefined);

    const missing = createSession("super_admin");
    delete missing.session.expiresAt;
    const missingResult = await runMiddlewareChain(
      [requireAuthenticated({ getSession: async () => missing })],
      {}
    );
    assert.equal(missingResult.response.statusCode, 401);

    const malformed = createSession("super_admin");
    malformed.session.expiresAt = "not-a-date";
    const malformedResult = await runMiddlewareChain(
      [requireAuthenticated({ getSession: async () => malformed })],
      {}
    );
    assert.equal(malformedResult.response.statusCode, 401);
  });

  it("enforces the approved permission matrix for all three roles", async () => {
    const matrix = {
      user: {
        allow: ["dashboard.read", "reports.read"],
        deny: [
          "messages.read",
          "messages.send",
          "contacts.manage",
          "contact_groups.manage",
          "sender_ids.manage",
          "users.manage",
          "roles.assign",

          "settings.manage",
          "audit_logs.read",
        ],
      },
      admin: {
        allow: [
          "dashboard.read",
          "reports.read",
          "messages.send",
          "contacts.manage",
          "contact_groups.manage",
          "sender_ids.manage",
        ],
        deny: [
          "users.manage",
          "roles.assign",

          "settings.manage",
          "audit_logs.read",
        ],
      },
      super_admin: {
        allow: [
          "dashboard.read",
          "reports.read",
          "messages.send",
          "contacts.manage",
          "contact_groups.manage",
          "sender_ids.manage",
          "users.manage",
          "roles.assign",

          "settings.manage",
          "audit_logs.read",
        ],
        deny: [],
      },
    };

    for (const [role, expectations] of Object.entries(matrix)) {
      for (const permission of expectations.allow) {
        const allowed = await runMiddlewareChain(
          [
            requireAuthenticated({ getSession: async () => createSession(role) }),
            requirePermission(permission),
          ],
          {}
        );
        assert.equal(
          allowed.response.reachedHandler,
          true,
          `${role} should be allowed ${permission}`
        );
      }
      for (const permission of expectations.deny) {
        const denied = await runMiddlewareChain(
          [
            requireAuthenticated({ getSession: async () => createSession(role) }),
            requirePermission(permission),
          ],
          {}
        );
        assert.equal(
          denied.response.statusCode,
          403,
          `${role} should be denied ${permission}`
        );
        assert.equal(denied.response.reachedHandler, undefined);
      }
    }
  });

  it("denies missing, unknown, legacy, and multiple roles", async () => {
    for (const role of [
      undefined,
      "owner",
      "operator",
      "viewer",
      "admin,super_admin",
      ["admin"],
    ]) {
      const session = createSession(role);
      if (role === undefined) delete session.user.role;
      const result = await runMiddlewareChain(
        [
          requireAuthenticated({ getSession: async () => session }),
          requirePermission("dashboard.read"),
        ],
        {}
      );
      assert.equal(result.response.statusCode, 403);
    }
  });

  it("ignores client-supplied role fields for privileged authorization", async () => {
    const result = await runMiddlewareChain(
      [
        requireAuthenticated({
          getSession: async () => createSession("user"),
        }),
        requireSuperAdmin,
      ],
      { body: { role: "super_admin" } }
    );
    assert.equal(result.response.statusCode, 403);
    assert.equal(result.response.body.error.code, "FORBIDDEN");
  });

  it("denies Admin privilege escalation and unknown permissions", async () => {
    const adminSession = createSession("admin");
    const escalation = await runMiddlewareChain(
      [
        requireAuthenticated({ getSession: async () => adminSession }),
        requirePermission("roles.assign"),
      ],
      {}
    );
    assert.equal(escalation.response.statusCode, 403);

    const unknownPermission = await runMiddlewareChain(
      [
        requireAuthenticated({
          getSession: async () => createSession("super_admin"),
        }),
        requirePermission("roles.grant-everything"),
      ],
      {}
    );
    assert.equal(unknownPermission.response.statusCode, 403);
  });

  it("authorizes Admin by role only (ADMIN_EMAIL restriction removed) and denies super-admin APIs", async () => {
    const anyAdminEmail = await runMiddlewareChain(
      [
        requireAuthenticated({
          getSession: async () =>
            createSession("admin", { email: "other@example.test" }),
        }),
        requirePermission("dashboard.read"),
      ],
      {}
    );
    assert.equal(anyAdminEmail.response.reachedHandler, true);

    const adminOnSuperAdminApi = await runMiddlewareChain(
      [
        requireAuthenticated({
          getSession: async () =>
            createSession("admin", { email: "admin@example.test" }),
        }),
        requirePermission("users.manage"),
        requireSuperAdmin,
      ],
      {}
    );
    assert.equal(adminOnSuperAdminApi.response.statusCode, 403);

    const adminSettings = await runMiddlewareChain(
      [
        requireAuthenticated({
          getSession: async () => createSession("admin"),
        }),
        requirePermission("settings.manage"),
      ],
      {}
    );
    assert.equal(adminSettings.response.statusCode, 403);

    const userOnAdminPermission = await runMiddlewareChain(
      [
        requireAuthenticated({
          getSession: async () => createSession("user"),
        }),
        requirePermission("messages.send"),
      ],
      {}
    );
    assert.equal(userOnAdminPermission.response.statusCode, 403);

    const superAdmin = await runMiddlewareChain(
      [
        requireAuthenticated({
          getSession: async () =>
            createSession("super_admin", {
              email: "super-admin@example.test",
            }),
        }),
        requirePermission("users.manage"),
        requireSuperAdmin,
      ],
      {}
    );
    assert.equal(superAdmin.response.reachedHandler, true);
  });

  it("requires a fresh session for sensitive operations when composed", async () => {
    const stale = createSession("super_admin");
    stale.session.createdAt = new Date(Date.now() - 10 * 60 * 1000);
    const staleResult = await runMiddlewareChain(
      [
        requireAuthenticated({ getSession: async () => stale }),
        requirePermission("roles.assign"),
        requireFreshAuthentication({ now: Date.now }),
      ],
      {}
    );
    assert.equal(staleResult.response.statusCode, 403);
    assert.equal(
      staleResult.response.body.error.code,
      "FRESH_AUTHENTICATION_REQUIRED"
    );

    const freshResult = await runMiddlewareChain(
      [
        requireAuthenticated({
          getSession: async () => createSession("super_admin"),
        }),
        requirePermission("roles.assign"),
        requireFreshAuthentication({ now: Date.now }),
      ],
      {}
    );
    assert.equal(freshResult.response.reachedHandler, true);
  });
});
