import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { createApp } from "../app.js";

const frontendOrigin = "http://localhost:3000";
const hours = 60 * 60 * 1000;
const sessions = new Map([
  [
    "session=admin",
    {
      session: { createdAt: new Date(), expiresAt: new Date(Date.now() + hours).toISOString() },
      user: {
        id: "650000000000000000000101",
        email: "admin@example.test",
        name: "Admin",
        emailVerified: true,
        role: "admin",
      },
    },
  ],
  [
    "session=super",
    {
      session: { createdAt: new Date(), expiresAt: new Date(Date.now() + hours).toISOString() },
      user: {
        id: "650000000000000000000102",
        email: "super@example.test",
        name: "Super",
        emailVerified: true,
        role: "super_admin",
      },
    },
  ],
  [
    "session=user",
    {
      session: { createdAt: new Date(), expiresAt: new Date(Date.now() + hours).toISOString() },
      user: {
        id: "650000000000000000000103",
        email: "user@example.test",
        name: "User",
        emailVerified: true,
        role: "user",
      },
    },
  ],
]);
const calls = [];
const senderIdService = {
  async listSenderIds(payload) {
    calls.push({ method: "listSenderIds", payload });
    return { senderIds: [], summary: { total: 0, pending: 0, approved: 0, rejected: 0 } };
  },
  async createSenderId(payload) {
    calls.push({ method: "createSenderId", payload });
    return { senderId: { id: "650000000000000000000201", name: "GLOBALSMS" }, auditRecorded: true };
  },
  async reviewSenderId(payload) {
    calls.push({ method: "reviewSenderId", payload });
    return { senderId: { id: payload.id, status: "approved" }, auditRecorded: true };
  },
  async deleteSenderId(payload) {
    calls.push({ method: "deleteSenderId", payload });
    return { success: true, deleted: true, senderId: payload.id, auditRecorded: true };
  },
};
let server;
let baseUrl;
const app = createApp({
  authHandler: (_request, response) => response.status(200).end("auth"),
  getSession: async (request) => sessions.get(request.get("cookie")) ?? null,
  frontendOrigin,
  senderIdService,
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

describe("Sender ID route authorization", () => {
  it("allows Admin list/create/delete and rejects User access", async () => {
    const userList = await fetch(`${baseUrl}/api/v1/admin/sender-ids`, {
      headers: { cookie: "session=user" },
    });
    assert.equal(userList.status, 403);
    const userCreate = await fetch(`${baseUrl}/api/v1/admin/sender-ids`, {
      method: "POST",
      headers: { cookie: "session=user", origin: frontendOrigin, "content-type": "application/json" },
      body: JSON.stringify({ name: "GLOBALSMS", country: "Bangladesh" }),
    });
    assert.equal(userCreate.status, 403);

    const list = await fetch(`${baseUrl}/api/v1/admin/sender-ids`, {
      headers: { cookie: "session=admin" },
    });
    assert.equal(list.status, 200);
    const created = await fetch(`${baseUrl}/api/v1/admin/sender-ids`, {
      method: "POST",
      headers: { cookie: "session=admin", origin: frontendOrigin, "content-type": "application/json" },
      body: JSON.stringify({ name: "GLOBALSMS", country: "Bangladesh" }),
    });
    assert.equal(created.status, 201);
    assert.equal(calls.at(-1).payload.actor.id, "650000000000000000000101");
    assert.equal(calls.at(-1).payload.name, "GLOBALSMS");
    assert.equal(calls.at(-1).payload.country, "Bangladesh");

    const deleted = await fetch(`${baseUrl}/api/v1/admin/sender-ids/650000000000000000000201`, {
      method: "DELETE",
      headers: { cookie: "session=admin", origin: frontendOrigin },
    });
    assert.equal(deleted.status, 200);
  });

  it("restricts approve/reject review to Super Admin and requires trusted origin for mutations", async () => {
    const adminReview = await fetch(`${baseUrl}/api/v1/admin/sender-ids/650000000000000000000201/review`, {
      method: "POST",
      headers: { cookie: "session=admin", origin: frontendOrigin, "content-type": "application/json" },
      body: JSON.stringify({ decision: "approve" }),
    });
    assert.equal(adminReview.status, 403);

    const superReview = await fetch(`${baseUrl}/api/v1/admin/sender-ids/650000000000000000000201/review`, {
      method: "POST",
      headers: { cookie: "session=super", origin: frontendOrigin, "content-type": "application/json" },
      body: JSON.stringify({ decision: "approve", reviewNote: "OK" }),
    });
    assert.equal(superReview.status, 200);
    assert.equal(calls.at(-1).method, "reviewSenderId");
    assert.equal(calls.at(-1).payload.actor.role, "super_admin");

    const untrusted = await fetch(`${baseUrl}/api/v1/admin/sender-ids`, {
      method: "POST",
      headers: {
        cookie: "session=admin",
        origin: "https://untrusted.example",
        "content-type": "application/json",
      },
      body: JSON.stringify({ name: "GLOBALSMS", country: "Bangladesh" }),
    });
    assert.equal(untrusted.status, 403);
    assert.equal((await untrusted.json()).error.code, "ORIGIN_NOT_ALLOWED");
  });
});
