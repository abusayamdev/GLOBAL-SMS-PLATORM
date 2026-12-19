import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { createApp } from "../../app.js";

const frontendOrigin = "http://localhost:3000";
const legacyAdminEmail = "admin@example.test";
const sessions = new Map([
  [
    "session=super-admin",
    {
      session: { createdAt: new Date(), expiresAt: "2030-01-01T00:00:00.000Z" },
      user: {
        id: "super-admin-id",
        email: "super-admin@example.test",
        emailVerified: true,
        name: "Super Admin",
        role: "super_admin",
      },
    },
  ],
  [
    "session=viewer",
    {
      session: { createdAt: new Date(), expiresAt: "2030-01-01T00:00:00.000Z" },
      user: {
        id: "viewer-id",
        email: "viewer@example.test",
        emailVerified: true,
        name: "Viewer",
        role: "viewer",
      },
    },
  ],
]);

const calls = { authHandler: 0, redeem: [], reconcile: [] };
const passThrough = (_request, _response, next) => next();

const app = createApp({
  authHandler: (_request, response) => {
    calls.authHandler += 1;
    response.status(200).end("auth-handler");
  },
  frontendOrigin,
  legacyAdminEmail,
  getSession: async (request) => sessions.get(request.get("cookie")) ?? null,
  invitationService: {
    async validate({ token }) {
      if (token === "valid-token-value") {
        return {
          valid: true,
          status: "pending",
          email: "invited@example.test",
          expiresAt: new Date("2026-12-21T00:00:00.000Z"),
        };
      }
      return { valid: false, status: "expired", email: "invited@example.test", expiresAt: null };
    },
    async list() {
      return { items: [], page: 1, limit: 25, total: 0 };
    },
  },
  verifyPassword: async (_request, password) => password === "correct-password",
  invitationRateLimiters: {
    read: passThrough,
    sensitive: passThrough,
    validate: passThrough,
    signup: passThrough,
  },
  redemptionService: {
    async redeem(input) {
      calls.redeem.push(input);
      return {
        status: "verification_pending",
        email: "invited@example.test",
        emailVerified: false,
      };
    },
  },
  recoveryService: {
    async reconcile(input) {
      calls.reconcile.push(input);
      return { id: input.id, status: "consumed" };
    },
  },
});

let server;
let baseUrl;

before(async () => {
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

function postJson(path, body, headers = {}) {
  return fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin: frontendOrigin,
      ...headers,
    },
    body: JSON.stringify(body),
  });
}

describe("invitation redemption routes", () => {
  it("validates an invitation without exposing its hash and with no-store", async () => {
    const response = await postJson("/api/v1/invitations/validate", {
      token: "valid-token-value",
    });
    assert.equal(response.status, 200);
    assert.match(response.headers.get("cache-control") ?? "", /no-store/);
    const body = await response.json();
    assert.equal(body.data.valid, true);
    assert.equal(body.data.status, "pending");
    assert.equal(body.data.email, "invited@example.test");
    assert.equal(JSON.stringify(body).includes("tokenHash"), false);
  });

  it("redeems with an idempotency key and never echoes secrets", async () => {
    const password = "route-password-1234";
    const response = await postJson(
      "/api/v1/invitations/redeem",
      { token: "valid-token-value", name: "Invited User", password },
      { "idempotency-key": "route-submit-key-0001" }
    );
    assert.equal(response.status, 201);
    assert.match(response.headers.get("cache-control") ?? "", /no-store/);
    const body = await response.json();
    assert.equal(body.data.status, "verification_pending");
    const text = JSON.stringify(body);
    assert.equal(text.includes(password), false);
    assert.equal(text.includes("valid-token-value"), false);
    assert.equal(calls.redeem.length, 1);
    assert.equal(calls.redeem[0].idempotencyKey, "route-submit-key-0001");
    assert.equal(calls.redeem[0].password, password);
  });

  it("rejects role/email tampering fields and missing idempotency keys", async () => {
    const beforeCount = calls.redeem.length;
    for (const body of [
      { token: "valid-token-value", name: "U", password: "x-password-1234", role: "super_admin" },
      { token: "valid-token-value", name: "U", password: "x-password-1234", email: "other@example.test" },
      { token: "valid-token-value", name: "U", password: "x-password-1234", emailVerified: true },
    ]) {
      const response = await postJson("/api/v1/invitations/redeem", body, {
        "idempotency-key": "route-submit-key-0002",
      });
      assert.equal(response.status, 400);
    }
    const missingKey = await postJson("/api/v1/invitations/redeem", {
      token: "valid-token-value",
      name: "U",
      password: "x-password-1234",
    });
    assert.equal(missingKey.status, 400);
    const missingToken = await postJson(
      "/api/v1/invitations/redeem",
      { name: "U", password: "x-password-1234" },
      { "idempotency-key": "route-submit-key-0003" }
    );
    assert.equal(missingToken.status, 400);
    assert.equal(calls.redeem.length, beforeCount);
  });

  it("rejects cross-origin redemption attempts", async () => {
    const response = await fetch(`${baseUrl}/api/v1/invitations/redeem`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "https://untrusted.example",
        "idempotency-key": "route-submit-key-0004",
      },
      body: JSON.stringify({
        token: "valid-token-value",
        name: "U",
        password: "x-password-1234",
      }),
    });
    assert.equal(response.status, 403);
  });

  it("does not forward direct Better Auth sign-up calls to the auth handler", async () => {
    const beforeCount = calls.authHandler;
    const response = await postJson("/api/auth/sign-up/email", {
      email: "attacker@example.test",
      name: "Attacker",
      password: "attacker-password-1",
      role: "super_admin",
    });
    assert.equal(response.status, 404);
    assert.equal(calls.authHandler, beforeCount);
  });

  it("requires Super Admin password reverification for recovery", async () => {
    const viewerResponse = await postJson(
      "/api/v1/admin/invitations/invitation-1/recover",
      { currentPassword: "correct-password" },
      {
        cookie: "session=viewer",
        "idempotency-key": "recover-operation-key-1",
      }
    );
    assert.equal(viewerResponse.status, 403);

    const wrongPassword = await postJson(
      "/api/v1/admin/invitations/invitation-1/recover",
      { currentPassword: "wrong-password" },
      {
        cookie: "session=super-admin",
        "idempotency-key": "recover-operation-key-2",
      }
    );
    assert.equal(wrongPassword.status, 403);

    const ok = await postJson(
      "/api/v1/admin/invitations/invitation-1/recover",
      { currentPassword: "correct-password" },
      {
        cookie: "session=super-admin",
        "idempotency-key": "recover-operation-key-3",
      }
    );
    assert.equal(ok.status, 200);
    const body = await ok.json();
    assert.equal(body.data.status, "consumed");
    assert.deepEqual(calls.reconcile.at(-1), {
      id: "invitation-1",
      actorId: "super-admin-id",
      requestId: body.meta.requestId,
    });
  });
});
