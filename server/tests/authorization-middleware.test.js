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

  it("denies missing, unknown, and multiple roles", async () => {
    for (const role of [undefined, "owner", "admin,super_admin", ["admin"]]) {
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
          getSession: async () => createSession("viewer"),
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

  it("applies the legacy Admin email restriction without restricting Super Admin", async () => {
    const otherAdmin = await runMiddlewareChain(
      [
        requireAuthenticated({
          getSession: async () =>
            createSession("admin", { email: "other@example.test" }),
        }),
        requirePermission("dashboard.read", {
          legacyAdminEmail: "admin@example.test",
        }),
      ],
      {}
    );
    assert.equal(otherAdmin.response.statusCode, 403);

    const superAdmin = await runMiddlewareChain(
      [
        requireAuthenticated({
          getSession: async () =>
            createSession("super_admin", {
              email: "super-admin@example.test",
            }),
        }),
        requirePermission("users.manage", {
          legacyAdminEmail: "admin@example.test",
        }),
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
