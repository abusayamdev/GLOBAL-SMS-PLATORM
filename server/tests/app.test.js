import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { createApp } from "../app.js";

const frontendOrigin = "http://localhost:3000";
const legacyAdminEmail = "admin@example.test";
const sessions = new Map([
  [
    "session=super-admin",
    {
      session: {
        createdAt: new Date(),
        expiresAt: "2030-01-01T00:00:00.000Z",
      },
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
    "session=legacy-admin",
    {
      session: {
        createdAt: new Date(),
        expiresAt: "2030-01-01T00:00:00.000Z",
      },
      user: {
        id: "admin-id",
        email: legacyAdminEmail,
        emailVerified: true,
        name: "Administrator",
        role: "admin",
      },
    },
  ],
  [
    "session=other-admin",
    {
      session: {
        createdAt: new Date(),
        expiresAt: "2030-01-01T00:00:00.000Z",
      },
      user: {
        id: "other-admin-id",
        email: "other@example.test",
        emailVerified: true,
        name: "Other Admin",
        role: "admin",
      },
    },
  ],
  [
    "session=viewer",
    {
      session: {
        createdAt: new Date(),
        expiresAt: "2030-01-01T00:00:00.000Z",
      },
      user: {
        id: "viewer-id",
        email: "viewer@example.test",
        emailVerified: true,
        name: "Viewer",
        role: "viewer",
      },
    },
  ],
  [
    "session=unverified",
    {
      session: {
        createdAt: new Date(),
        expiresAt: "2030-01-01T00:00:00.000Z",
      },
      user: {
        id: "unverified-id",
        email: legacyAdminEmail,
        emailVerified: false,
        name: "Unverified",
        role: "super_admin",
      },
    },
  ],
  [
    "session=unknown-role",
    {
      session: {
        createdAt: new Date(),
        expiresAt: "2030-01-01T00:00:00.000Z",
      },
      user: {
        id: "unknown-role-id",
        email: legacyAdminEmail,
        emailVerified: true,
        name: "Unknown Role",
        role: "owner",
      },
    },
  ],
  [
    "session=multiple-roles",
    {
      session: {
        createdAt: new Date(),
        expiresAt: "2030-01-01T00:00:00.000Z",
      },
      user: {
        id: "multiple-roles-id",
        email: legacyAdminEmail,
        emailVerified: true,
        name: "Multiple Roles",
        role: "admin,super_admin",
      },
    },
  ],
  [
    "session=banned",
    {
      session: {
        createdAt: new Date(),
        expiresAt: "2030-01-01T00:00:00.000Z",
      },
      user: {
        id: "banned-id",
        email: legacyAdminEmail,
        emailVerified: true,
        name: "Banned",
        role: "super_admin",
        banned: true,
      },
    },
  ],
  [
    "session=missing-role",
    {
      session: {
        createdAt: new Date(),
        expiresAt: "2030-01-01T00:00:00.000Z",
      },
      user: {
        id: "missing-role-id",
        email: legacyAdminEmail,
        emailVerified: true,
        name: "Missing Role",
      },
    },
  ],
]);
let server;
let baseUrl;

const app = createApp({
  authHandler: (_request, response) => response.status(200).end("auth"),
  frontendOrigin,
  legacyAdminEmail,
  getSession: async (request) => sessions.get(request.get("cookie")) ?? null,
});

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

describe("role-aware session authorization", () => {
  it("rejects requests without a valid session", async () => {
    const response = await fetch(`${baseUrl}/api/v1/admin/session`);
    assert.equal(response.status, 401);
  });

  it("returns only safe role and capability data for a Super Admin", async () => {
    const response = await fetch(`${baseUrl}/api/v1/admin/session`, {
      headers: { cookie: "session=super-admin" },
    });
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.deepEqual(body.data.user, {
      id: "super-admin-id",
      email: "super-admin@example.test",
      name: "Super Admin",
      role: "super_admin",
    });
    assert.ok(body.data.permissions.includes("users.manage"));
    assert.equal(body.data.password, undefined);
    assert.equal(body.meta.requestId, response.headers.get("x-request-id"));
  });

  it("retains the legacy email restriction for Admin during migration", async () => {
    const allowed = await fetch(`${baseUrl}/api/v1/admin/session`, {
      headers: { cookie: "session=legacy-admin" },
    });
    const denied = await fetch(`${baseUrl}/api/v1/admin/session`, {
      headers: { cookie: "session=other-admin" },
    });

    assert.equal(allowed.status, 200);
    assert.equal(denied.status, 403);
  });

  it("does not apply the legacy email restriction to Super Admin", async () => {
    const response = await fetch(`${baseUrl}/api/v1/admin/session`, {
      headers: { cookie: "session=super-admin" },
    });
    assert.equal(response.status, 200);
  });

  it("rejects unverified, unknown, multiple, and missing roles", async () => {
    for (const cookie of [
      "session=unverified",
      "session=unknown-role",
      "session=multiple-roles",
      "session=missing-role",
      "session=banned",
    ]) {
      const response = await fetch(`${baseUrl}/api/v1/admin/session`, {
        headers: { cookie },
      });
      assert.equal(response.status, 403);
    }
  });

  it("ignores a client-supplied role when returning capabilities", async () => {
    const response = await fetch(`${baseUrl}/api/v1/admin/session`, {
      headers: {
        cookie: "session=viewer",
        "x-user-role": "super_admin",
      },
    });
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.equal(body.data.user.role, "viewer");
    assert.equal(body.data.permissions.includes("users.manage"), false);
  });
});

describe("auth routing and browser origins", () => {
  it("blocks Better Auth admin-management HTTP routes", async () => {
    for (const endpoint of [
      "/api/auth/admin/create-user",
      "/api/auth/admin/set-role",
    ]) {
      const response = await fetch(`${baseUrl}${endpoint}`, {
        method: "POST",
      });
      assert.equal(response.status, 404);
    }
  });

  it("blocks direct Better Auth public sign-up HTTP calls", async () => {
    for (const endpoint of [
      "/api/auth/sign-up/email",
      "/api/auth/sign-up/email/",
    ]) {
      const response = await fetch(`${baseUrl}${endpoint}`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: frontendOrigin },
        body: JSON.stringify({
          email: "attacker@example.test",
          password: "attacker-password-1",
          name: "Attacker",
          role: "super_admin",
        }),
      });
      assert.equal(response.status, 404);
      const text = await response.text();
      assert.equal(text.includes("auth"), false);
    }
  });

  it("allows credentialed CORS only from the configured frontend", async () => {
    const allowed = await fetch(`${baseUrl}/api/v1/health`, {
      headers: { origin: frontendOrigin },
    });
    const rejected = await fetch(`${baseUrl}/api/v1/health`, {
      headers: { origin: "https://untrusted.example" },
    });

    assert.equal(allowed.headers.get("access-control-allow-origin"), frontendOrigin);
    assert.equal(allowed.headers.get("access-control-allow-credentials"), "true");
    assert.equal(rejected.headers.get("access-control-allow-origin"), null);
  });

  it("adds a server-generated request ID to API responses", async () => {
    const response = await fetch(`${baseUrl}/api/v1/health`);
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.equal(body.meta.requestId, response.headers.get("x-request-id"));
    assert.ok(body.meta.requestId);
  });

  it("rejects cross-origin state-changing admin requests", async () => {
    const response = await fetch(`${baseUrl}/api/v1/admin/session`, {
      method: "POST",
      headers: { origin: "https://untrusted.example" },
    });
    assert.equal(response.status, 403);
  });
});
