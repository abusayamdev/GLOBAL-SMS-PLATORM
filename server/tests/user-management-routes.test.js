import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { createApp } from "../app.js";

const frontendOrigin = "http://localhost:3000";
const now = new Date();
const future = new Date(Date.now() + 60 * 60 * 1000).toISOString();
const sessions = new Map([
  [
    "session=super-admin",
    {
      session: { createdAt: now, expiresAt: future },
      user: {
        id: "650000000000000000000001",
        email: "super@example.test",
        emailVerified: true,
        name: "Super Admin",
        role: "super_admin",
      },
    },
  ],
  [
    "session=admin",
    {
      session: { createdAt: now, expiresAt: future },
      user: {
        id: "650000000000000000000002",
        email: "admin@example.test",
        emailVerified: true,
        name: "Admin",
        role: "admin",
      },
    },
  ],
  [
    "session=user",
    {
      session: { createdAt: now, expiresAt: future },
      user: {
        id: "650000000000000000000003",
        email: "user@example.test",
        emailVerified: true,
        name: "User",
        role: "user",
      },
    },
  ],
]);
const calls = [];
const userManagement = {
  async listUsers() {
    calls.push({ method: "listUsers" });
    return { users: [], summary: { total: 0 } };
  },
  async blockUser(payload) {
    calls.push({ method: "blockUser", payload });
    return { success: true, changed: true, userId: payload.targetId };
  },
  async unblockUser(payload) {
    calls.push({ method: "unblockUser", payload });
    return { success: true, changed: true, userId: payload.targetId };
  },
  async deleteUser(payload) {
    calls.push({ method: "deleteUser", payload });
    return { success: true, deleted: true, userId: payload.targetId };
  },
  async changeRole(payload) {
    calls.push({ method: "changeRole", payload });
    return { success: true, changed: true, userId: payload.targetId, role: payload.role };
  },
  async listAuditEvents() {
    calls.push({ method: "listAuditEvents" });
    return [];
  },
};
let server;
let baseUrl;
const app = createApp({
  authHandler: (_request, response) => response.status(200).end("auth"),
  getSession: async (request) => sessions.get(request.get("cookie")) ?? null,
  frontendOrigin,
  userManagement,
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

describe("Super Admin user-management routes authorization", () => {
  it("requires authentication and denies Admin/User roles", async () => {
    const unauthenticated = await fetch(`${baseUrl}/api/v1/admin/users`);
    assert.equal(unauthenticated.status, 401);

    for (const cookie of ["session=admin", "session=user"]) {
      const list = await fetch(`${baseUrl}/api/v1/admin/users`, {
        headers: { cookie },
      });
      assert.equal(list.status, 403);
      const block = await fetch(
        `${baseUrl}/api/v1/admin/users/650000000000000000000004/block`,
        {
          method: "POST",
          headers: {
            cookie,
            origin: frontendOrigin,
            "content-type": "application/json",
          },
          body: JSON.stringify({ reason: "test" }),
        }
      );
      assert.equal(block.status, 403);
      const remove = await fetch(
        `${baseUrl}/api/v1/admin/users/650000000000000000000004`,
        {
          method: "DELETE",
          headers: { cookie, origin: frontendOrigin },
        }
      );
      assert.equal(remove.status, 403);
    }
    assert.equal(calls.length, 0);
  });

  it("allows Super Admin list, block, unblock, and delete with trusted origin", async () => {
    const headers = {
      cookie: "session=super-admin",
      origin: frontendOrigin,
      "content-type": "application/json",
    };
    const list = await fetch(`${baseUrl}/api/v1/admin/users`, {
      headers: { cookie: "session=super-admin" },
    });
    assert.equal(list.status, 200);
    const listBody = await list.json();
    assert.deepEqual(listBody.data, { users: [], summary: { total: 0 } });
    assert.ok(listBody.meta.requestId);

    const block = await fetch(
      `${baseUrl}/api/v1/admin/users/650000000000000000000004/block`,
      {
        method: "POST",
        headers,
        body: JSON.stringify({ reason: "Spam" }),
      }
    );
    assert.equal(block.status, 200);
    const blockBody = await block.json();
    assert.equal(blockBody.data.success, true);
    assert.equal(calls.at(-1).payload.actor.id, "650000000000000000000001");
    assert.equal(calls.at(-1).payload.reason, "Spam");
    assert.ok(calls.at(-1).payload.headers instanceof Headers);

    const unblock = await fetch(
      `${baseUrl}/api/v1/admin/users/650000000000000000000004/unblock`,
      {
        method: "POST",
        headers,
        body: "{}",
      }
    );
    assert.equal(unblock.status, 200);

    const remove = await fetch(
      `${baseUrl}/api/v1/admin/users/650000000000000000000004`,
      {
        method: "DELETE",
        headers: { cookie: "session=super-admin", origin: frontendOrigin },
      }
    );
    assert.equal(remove.status, 200);
    assert.equal((await remove.json()).data.deleted, true);
    assert.equal(calls.at(-1).method, "deleteUser");

    const role = await fetch(
      `${baseUrl}/api/v1/admin/users/650000000000000000000004/role`,
      {
        method: "POST",
        headers,
        body: JSON.stringify({ role: "admin" }),
      }
    );
    assert.equal(role.status, 200);
    assert.equal((await role.json()).data.role, "admin");
    assert.equal(calls.at(-1).method, "changeRole");

    const audit = await fetch(`${baseUrl}/api/v1/admin/audit-logs`, {
      headers: { cookie: "session=super-admin" },
    });
    assert.equal(audit.status, 200);
    assert.deepEqual((await audit.json()).data, { events: [] });
    assert.equal(calls.at(-1).method, "listAuditEvents");
  });

  it("rejects state-changing user-management requests with untrusted origin", async () => {
    const response = await fetch(
      `${baseUrl}/api/v1/admin/users/650000000000000000000004/block`,
      {
        method: "POST",
        headers: {
          cookie: "session=super-admin",
          origin: "https://untrusted.example",
          "content-type": "application/json",
        },
        body: JSON.stringify({ reason: "test" }),
      }
    );
    assert.equal(response.status, 403);
    assert.equal((await response.json()).error.code, "ORIGIN_NOT_ALLOWED");
  });
});
