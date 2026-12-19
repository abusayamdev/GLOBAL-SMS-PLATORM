import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { createApp } from "../../app.js";

const frontendOrigin = "http://localhost:3000";
const sessions = new Map([
  [
    "session=super-admin",
    {
      session: { createdAt: new Date(), expiresAt: new Date(Date.now() + 60_000) },
      user: {
        id: "trusted-super-admin",
        email: "super-admin@example.test",
        emailVerified: true,
        role: "super_admin",
      },
    },
  ],
  [
    "session=admin",
    {
      session: { createdAt: new Date(), expiresAt: new Date(Date.now() + 60_000) },
      user: {
        id: "ordinary-admin",
        email: "admin@example.test",
        emailVerified: true,
        role: "admin",
      },
    },
  ],
  [
    "session=operator",
    {
      session: { createdAt: new Date(), expiresAt: new Date(Date.now() + 60_000) },
      user: {
        id: "operator-user",
        email: "operator@example.test",
        emailVerified: true,
        role: "operator",
      },
    },
  ],
  [
    "session=viewer",
    {
      session: { createdAt: new Date(), expiresAt: new Date(Date.now() + 60_000) },
      user: {
        id: "viewer-user",
        email: "viewer@example.test",
        emailVerified: true,
        role: "viewer",
      },
    },
  ],
]);

let server;
let baseUrl;
let createdBy;
let passwordVerifierCalls;
let publicValidationCalls;

const app = createApp({
  authHandler: (_request, response) => response.status(200).end("auth"),
  getSession: async (request) => sessions.get(request.get("cookie")) ?? null,
  legacyAdminEmail: "admin@example.test",
  frontendOrigin,
  invitationService: {
    async create(input) {
      createdBy = input;
      return {
        invitation: { id: "invitation-id", assignedRole: input.assignedRole },
        invitationUrl: "https://app.example.test/signup#token=one-time-token",
      };
    },
    async list() {
      return { items: [], page: 1, limit: 25, total: 0 };
    },
    async resend(input) {
      createdBy = input;
      return {
        invitation: { id: input.id, assignedRole: "viewer" },
        invitationUrl: "https://app.example.test/signup#token=rotated-token",
      };
    },
    async revoke(input) {
      createdBy = input;
      return { id: input.id, status: "revoked" };
    },
    async validate(input) {
      publicValidationCalls += 1;
      assert.equal(input.token, "unrecognized-token");
      return { valid: false };
    },
  },
  verifyPassword: async (request, password) => {
    passwordVerifierCalls += 1;
    assert.equal(Object.hasOwn(request.body, "currentPassword"), false);
    return password === "correct-password";
  },
  invitationRateLimiters: {
    read: (_request, _response, next) => next(),
    sensitive: (_request, _response, next) => next(),
    validate: (_request, _response, next) => next(),
  },
});

before(async () => {
  passwordVerifierCalls = 0;
  publicValidationCalls = 0;
  await new Promise((resolve) => {
    server = app.listen(0, "127.0.0.1", resolve);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
});

function adminHeaders(cookie, idempotencyKey = "invitation-operation-api-01") {
  return {
    cookie,
    origin: frontendOrigin,
    "content-type": "application/json",
    "idempotency-key": idempotencyKey,
  };
}

describe("invitation API authorization and password re-verification", () => {
  it("allows only Super Admin and derives actor identity from the session", async () => {
    const response = await fetch(`${baseUrl}/api/v1/admin/invitations`, {
      method: "POST",
      headers: adminHeaders("session=super-admin"),
      body: JSON.stringify({
        email: "invitee@example.test",
        assignedRole: "operator",
        currentPassword: "correct-password",
      }),
    });
    const body = await response.json();

    assert.equal(response.status, 201);
    assert.match(response.headers.get("cache-control"), /no-store/);
    assert.equal(createdBy.actorId, "trusted-super-admin");
    assert.equal(createdBy.email, "invitee@example.test");
    assert.equal(body.data.invitationUrl.includes("one-time-token"), true);
    assert.equal(JSON.stringify(body).includes("correct-password"), false);
    assert.equal(JSON.stringify(body).includes("tokenHash"), false);
    assert.equal(passwordVerifierCalls, 1);
  });

  it("rejects client-supplied actor identity fields", async () => {
    const response = await fetch(`${baseUrl}/api/v1/admin/invitations`, {
      method: "POST",
      headers: adminHeaders("session=super-admin", "invitation-operation-api-05"),
      body: JSON.stringify({
        email: "tampered@example.test",
        assignedRole: "viewer",
        actorId: "attacker-controlled",
        currentPassword: "correct-password",
      }),
    });
    assert.equal(response.status, 400);
    assert.equal(passwordVerifierCalls, 1);
  });

  it("rejects Admin, Operator, Viewer, and unauthenticated callers", async () => {
    for (const cookie of [
      "session=admin",
      "session=operator",
      "session=viewer",
      undefined,
    ]) {
      const response = await fetch(`${baseUrl}/api/v1/admin/invitations`, {
        method: "GET",
        headers: cookie ? { cookie } : {},
      });
      assert.equal(response.status, cookie ? 403 : 401);
    }
    assert.equal(passwordVerifierCalls, 1);
  });

  it("rejects incorrect password re-verification before service invocation", async () => {
    const response = await fetch(`${baseUrl}/api/v1/admin/invitations`, {
      method: "POST",
      headers: adminHeaders("session=super-admin", "invitation-operation-api-02"),
      body: JSON.stringify({
        email: "second@example.test",
        assignedRole: "viewer",
        currentPassword: "wrong-password",
      }),
    });
    const body = await response.json();

    assert.equal(response.status, 403);
    assert.equal(body.error.code, "PASSWORD_REVERIFICATION_FAILED");
    assert.equal(passwordVerifierCalls, 2);
    assert.equal(createdBy.email, "invitee@example.test");
  });

  it("requires re-verification on resend and does not require it on revoke", async () => {
    const resend = await fetch(
      `${baseUrl}/api/v1/admin/invitations/invitation-id/resend`,
      {
        method: "POST",
        headers: adminHeaders("session=super-admin", "invitation-operation-api-03"),
        body: JSON.stringify({ currentPassword: "correct-password" }),
      }
    );
    assert.equal(resend.status, 200);
    assert.equal(passwordVerifierCalls, 3);

    const revoked = await fetch(
      `${baseUrl}/api/v1/admin/invitations/invitation-id/revoke`,
      {
        method: "POST",
        headers: adminHeaders("session=super-admin", "invitation-operation-api-04"),
        body: JSON.stringify({}),
      }
    );
    assert.equal(revoked.status, 200);
    assert.equal(passwordVerifierCalls, 3);
  });

  it("validates tokens through a generic no-store public response", async () => {
    const response = await fetch(`${baseUrl}/api/v1/invitations/validate`, {
      method: "POST",
      headers: {
        origin: frontendOrigin,
        "content-type": "application/json",
      },
      body: JSON.stringify({ token: "unrecognized-token" }),
    });
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.match(response.headers.get("cache-control"), /no-store/);
    assert.deepEqual(body.data, { valid: false });
    assert.equal(publicValidationCalls, 1);
  });
});
